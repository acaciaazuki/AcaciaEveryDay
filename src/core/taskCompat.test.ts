import { describe, expect, it } from 'vitest'
import { mergeAppData } from './appMerge'
import { migrate } from './migrate'
import { sanitizeTasks } from './sanitize'
import { emptyAppData, SCHEMA_VERSION, type AppData, type Task } from './schema'

const base = (tasks: unknown[]) => ({ ...emptyAppData(), schemaVersion: SCHEMA_VERSION, updatedAt: 1, tasks })

describe('待辦新欄位的向後相容', () => {
  it('舊版單檔網站（v1）的待辦遷移後沒有任何新欄位', () => {
    const data = migrate({ tasks: [{ id: 1, title: '舊', loc: '', date: '2020-01-01', time: '', done: false }] })
    expect(data.tasks[0]).toMatchObject({ id: '1', title: '舊', done: false })
    expect(data.tasks[0].subtasks).toBeUndefined()
    expect(data.tasks[0].deletedAt).toBeUndefined()
  })

  it('新欄位完整讀回；格式壞掉的新欄位當作沒有，不讓整份資料讀取失敗', () => {
    const data = migrate(
      base([
        { id: 'ok', title: '好', loc: '', date: '', time: '', done: false, durationMinutes: 45, recurrence: 'weekly', subtasks: [{ id: 's', title: '細項', done: true }], deletedAt: 123, nextId: 'n' },
        { id: 'bad', title: '壞', loc: '', date: '', time: '', done: false, durationMinutes: -3, recurrence: 'yearly', subtasks: 'x', deletedAt: 'yesterday' },
      ]),
    )
    expect(data.tasks[0]).toMatchObject({ durationMinutes: 45, recurrence: 'weekly', subtasks: [{ id: 's', title: '細項', done: true }], deletedAt: 123, nextId: 'n' })
    const bad = data.tasks[1]
    expect([bad.durationMinutes, bad.recurrence, bad.subtasks, bad.deletedAt]).toEqual([undefined, undefined, undefined, undefined])
    expect(bad.title).toBe('壞')
  })

  it('匯出 JSON 再匯入：細項、重複、時長、回收桶都保留', () => {
    const t: Task = { id: 'a', title: '整理書桌', loc: '', date: '2026-11-29', time: '20:00', done: false, durationMinutes: 30, recurrence: 'monthly', subtasks: [{ id: 's1', title: '抽屜', done: false }] }
    const gone: Task = { id: 'b', title: '刪掉的', loc: '', date: '', time: '', done: false, deletedAt: 1_700_000_000_000 }
    const exported = JSON.parse(JSON.stringify(base([t, gone])))
    expect(migrate(exported).tasks).toEqual([t, gone])
  })

  it('本機讀回（不經過 Zod）時清理壞掉的新欄位，其他欄位與未知欄位原樣保留', () => {
    const ok = { id: 'ok', title: '好', subtasks: [{ id: 's', title: 'x', done: false }] }
    const list = [
      ok,
      { id: 'b', title: '壞', deletedAt: -1, durationMinutes: 0, recurrence: 'hourly', nextId: 3, future: 'keep', subtasks: [{ id: 's', title: 'a' }, { title: 'no id' }, 'junk'] },
      { id: 'c', subtasks: 'nope' },
    ]
    const out = sanitizeTasks(list) as Record<string, unknown>[]
    expect(out[0]).toBe(ok)
    expect(out[1]).toEqual({ id: 'b', title: '壞', future: 'keep', subtasks: [{ id: 's', title: 'a', done: false }] })
    expect(out[2]).toEqual({ id: 'c' })
    const clean = [ok]
    expect(sanitizeTasks(clean)).toBe(clean)
    expect(sanitizeTasks('x')).toBe('x')
  })

  it('同步：一台裝置移到回收桶、另一台離線改標題，以較新的修改為準（軟刪除是一般的修改，不是刪除標記）', () => {
    const t: Task = { id: 'a', title: '原本', loc: '', date: '', time: '', done: false }
    const phone: AppData = { ...base([{ ...t, deletedAt: 2000 }]), updatedAt: 2000, syncMeta: { base: 0, t: { 'tasks:a': 2000 }, del: {} } } as AppData
    const laptop: AppData = { ...base([{ ...t, title: '改過' }]), updatedAt: 1500, syncMeta: { base: 0, t: { 'tasks:a': 1500 }, del: {} } } as AppData
    const merged = mergeAppData(laptop, phone, 3000)
    expect(merged.tasks[0]).toMatchObject({ title: '原本', deletedAt: 2000 })
    expect(merged.syncMeta!.del).toEqual({})
  })

  describe('細項時間戳（subtasks[].t）與 removedSubtasks：舊資料安全降級', () => {
    const oldTask = { id: 'o', title: '舊版的待辦', loc: '', date: '', time: '', done: false, subtasks: [{ id: 's1', title: '舊細項', done: true }] }

    it('舊版備份或雲端檔沒有這兩個欄位：照常讀入，不補空欄位', () => {
      const t = migrate(base([oldTask])).tasks[0]
      expect(t.subtasks).toEqual([{ id: 's1', title: '舊細項', done: true }])
      expect(t.subtasks![0].t).toBeUndefined()
      expect(t.removedSubtasks).toBeUndefined()
    })

    it('格式壞掉時當作沒有，不讓整份資料讀取失敗（雲端與匯入走 Zod，本機讀回走 sanitize）', () => {
      const bad = { ...oldTask, removedSubtasks: 'oops', subtasks: [{ id: 's1', title: '舊細項', done: true, t: -5 }, { id: 's2', title: '時間是字串', done: false, t: 'x' }] }
      const parsed = migrate(base([bad])).tasks[0]
      expect(parsed.removedSubtasks).toBeUndefined()
      expect(parsed.subtasks!.map((s) => s.t)).toEqual([undefined, undefined])
      const local = (sanitizeTasks([bad]) as Record<string, unknown>[])[0]
      expect(local.removedSubtasks).toBeUndefined()
      expect((local.subtasks as Record<string, unknown>[]).map((s) => s.t)).toEqual([undefined, undefined])
      expect((sanitizeTasks([{ ...oldTask, removedSubtasks: ['s9', 3] }]) as Record<string, unknown>[])[0].removedSubtasks).toBeUndefined()
    })

    it('新舊格式混合的兩台裝置也能合併：舊版那邊的細項沒有時間戳時當作 0', () => {
      const now = Date.now()
      const oldDevice: AppData = { ...base([oldTask]), updatedAt: 100, syncMeta: { base: 0, t: { 'tasks:o': 100 }, del: {} } } as AppData
      const newDevice: AppData = {
        ...base([{ ...oldTask, title: '新版改名', subtasks: [{ id: 's1', title: '舊細項', done: true }, { id: 's2', title: '新版加的', done: false, t: 200 }], removedSubtasks: ['gone'] }]),
        updatedAt: 200,
        syncMeta: { base: 0, t: { 'tasks:o': 200 }, del: {} },
      } as AppData
      for (const merged of [mergeAppData(oldDevice, newDevice, now), mergeAppData(newDevice, oldDevice, now)]) {
        expect(merged.tasks[0].title).toBe('新版改名')
        expect(merged.tasks[0].subtasks!.map((s) => s.title)).toEqual(['舊細項', '新版加的'])
      }
    })
  })
})
