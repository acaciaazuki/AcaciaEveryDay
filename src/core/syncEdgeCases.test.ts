import { describe, expect, it } from 'vitest'
import { mergeAppData, trackChanges } from './appMerge'
import { emptyAppData, SCHEMA_VERSION, type AppData, type Subtask, type Task } from './schema'
import { mergeTaskRecords, stampSubtasks } from './tasks'
import { TRASH_RETENTION_MS } from './trash'

const sub = (id: string, title: string, done = false, t?: number): Subtask => ({ id, title, done, ...(t !== undefined && { t }) })
const task = (p: Partial<Task> = {}): Task => ({ id: 'a', title: '大掃除', loc: '', date: '', time: '', done: false, ...p })
const data = (tasks: Task[], t: Record<string, number>, del: Record<string, number> = {}, base = 0): AppData => ({
  ...emptyAppData(),
  schemaVersion: SCHEMA_VERSION,
  updatedAt: Math.max(base, ...Object.values(t), ...Object.values(del)),
  tasks,
  syncMeta: { base, t, del },
})

describe('細項：同一筆待辦離線兩端同時修改，逐項合併', () => {
  it('一邊只改標題、另一邊勾了細項：標題取較新的，勾選也保留', () => {
    const laptop = data([task({ title: '大掃除（改名）', subtasks: [sub('s1', '擦窗', false, 100), sub('s2', '拖地', false, 100)] })], { 'tasks:a': 300 })
    const phone = data([task({ subtasks: [sub('s1', '擦窗', true, 200), sub('s2', '拖地', false, 100)] })], { 'tasks:a': 200 })
    for (const merged of [mergeAppData(laptop, phone, 1000), mergeAppData(phone, laptop, 1000)]) {
      expect(merged.tasks[0].title).toBe('大掃除（改名）')
      expect(merged.tasks[0].subtasks!.map((s) => [s.title, s.done])).toEqual([
        ['擦窗', true],
        ['拖地', false],
      ])
    }
  })

  it('兩邊各自新增細項：都保留（順序以較新的那邊為主）', () => {
    const a = task({ subtasks: [sub('s1', '擦窗', false, 100), sub('n1', '筆電加的', false, 250)] })
    const b = task({ subtasks: [sub('s1', '擦窗', false, 100), sub('n2', '手機加的', false, 260)] })
    expect(mergeTaskRecords(a, b).subtasks!.map((s) => s.title)).toEqual(['擦窗', '筆電加的', '手機加的'])
  })

  it('一邊刪掉的細項不會因為另一邊還留著而復活', () => {
    const before = task({ subtasks: [sub('s1', '擦窗', false, 100), sub('s2', '拖地', false, 100)] })
    const deleted = stampSubtasks(before, { ...before, subtasks: [before.subtasks![0]] }, 500)
    expect(deleted.removedSubtasks).toEqual(['s2'])
    const other = { ...before, title: '大掃除（手機改名，較新）' }
    expect(mergeTaskRecords(other, deleted).subtasks!.map((s) => s.id)).toEqual(['s1'])
    expect(mergeTaskRecords(deleted, other).subtasks!.map((s) => s.id)).toEqual(['s1'])
  })

  it('舊資料（細項沒有修改時間）照樣合併，以較新的整筆為準，不會出錯', () => {
    const a = task({ subtasks: [sub('s1', '擦窗', true)] })
    const b = task({ title: '新標題', subtasks: [sub('s1', '擦窗', false)] })
    expect(mergeTaskRecords(b, a).subtasks![0].done).toBe(false)
  })

  it('蓋時間戳記：只有新增或改過的細項更新時間；時鐘倒退時仍比原本大', () => {
    const before = task({ subtasks: [sub('s1', '擦窗', false, 900), sub('s2', '拖地', false, 100)] })
    const next = stampSubtasks(before, { ...before, subtasks: [sub('s1', '擦窗', true, 900), sub('s2', '拖地', false, 100), sub('s3', '倒垃圾')] }, 500)
    expect(next.subtasks!.map((s) => s.t)).toEqual([901, 100, 500])
  })
})

describe('時鐘偏差：另一台裝置時鐘比較快，這台的新修改仍然勝出', () => {
  it('本機記下的修改時間至少比目前看到的版本大 1', () => {
    // 雲端（時鐘快 1 小時的裝置）寫的時間是 now + 1 小時
    const now = 1_000_000
    const prev = data([task()], { 'tasks:a': now + 3_600_000 })
    const next = { ...prev, tasks: [task({ title: '這台剛改的' })] }
    const meta = trackChanges(prev, next, now)
    expect(meta.t['tasks:a']).toBe(now + 3_600_000 + 1)
    // 跟那台裝置合併時，這台的修改勝出（不會被時鐘快的舊資料蓋掉）
    const merged = mergeAppData({ ...next, syncMeta: meta }, prev, now)
    expect(merged.tasks[0].title).toBe('這台剛改的')
  })
})

describe('超過 30 天離線重連：自動清理不會蓋掉另一台裝置較新的還原', () => {
  const NOW = 10 * TRASH_RETENTION_MS

  it('A 清理滿 30 天的回收桶時用弱刪除標記；B 離線期間還原了它（較新），同步後還原勝出', () => {
    const deletedAt = NOW - TRASH_RETENTION_MS - 1000
    const trashed = task({ deletedAt })
    const a0 = data([trashed], { 'tasks:a': deletedAt })
    const purged = { ...a0, tasks: [] }
    const metaA = trackChanges(a0, purged, NOW, { weakRemoval: () => true })
    expect(metaA.del['tasks:a']).toBe(deletedAt)
    const a = { ...purged, syncMeta: metaA }
    // B 在 A 清理前就離線，並在 deletedAt 之後還原了這筆
    const restoredAt = deletedAt + 5000
    const b = data([task({ title: '大掃除' })], { 'tasks:a': restoredAt })
    for (const merged of [mergeAppData(a, b, NOW), mergeAppData(b, a, NOW)]) expect(merged.tasks.map((t) => t.deletedAt)).toEqual([undefined])
  })

  it('沒有人還原時，清理照樣生效：其他裝置上那筆過期的回收桶紀錄也會被刪掉', () => {
    const deletedAt = NOW - TRASH_RETENTION_MS - 1000
    const a0 = data([task({ deletedAt })], { 'tasks:a': deletedAt })
    const a = { ...a0, tasks: [], syncMeta: trackChanges(a0, { ...a0, tasks: [] }, NOW, { weakRemoval: () => true }) }
    const b = data([task({ deletedAt })], { 'tasks:a': deletedAt })
    expect(mergeAppData(b, a, NOW).tasks).toEqual([])
  })

  it('一般的永久刪除仍是強刪除標記（現在的時間），比之前的修改都新', () => {
    const a0 = data([task()], { 'tasks:a': 500 })
    expect(trackChanges(a0, { ...a0, tasks: [] }, 9000).del['tasks:a']).toBe(9000)
  })
})
