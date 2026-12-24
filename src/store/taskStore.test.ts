import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { emptyAppData, type Task } from '../core/schema'
import { TRASH_RETENTION_MS } from '../core/trash'
import { useAppStore, type AppState } from './useAppStore'

const st = () => useAppStore.getState()
const task = (p: Partial<Task> & { id: string }): Task => ({ title: p.id, loc: '', date: '', time: '', done: false, ...p })

describe('待辦的 store 動作', () => {
  beforeEach(() => useAppStore.setState({ ...emptyAppData(), syncMeta: undefined }))

  it('移到回收桶是一般修改（同步記修改時間，不留刪除標記）；永久刪除才留刪除標記', () => {
    useAppStore.setState({ tasks: [task({ id: 'a' }), task({ id: 'b' })] })
    st().removeTask('a')
    expect(st().tasks).toHaveLength(2)
    expect(st().syncMeta!.t['tasks:a']).toBeGreaterThan(0)
    expect(st().syncMeta!.del).not.toHaveProperty('tasks:a')
    st().restoreTask('a')
    expect(st().tasks[0].deletedAt).toBeUndefined()
    st().discardTask('b')
    expect(st().syncMeta!.del['tasks:b']).toBeGreaterThan(0)
  })

  it('purgeTrash 同時清理行程與待辦，回傳總筆數', () => {
    const now = Date.now()
    useAppStore.setState({
      events: [{ id: 'e', title: '舊行程', dateISO: '2026-01-01', start: '', end: '', note: '', deletedAt: now - TRASH_RETENTION_MS }],
      tasks: [task({ id: 'old', deletedAt: now - TRASH_RETENTION_MS }), task({ id: 'new', deletedAt: now }), task({ id: 'live' })],
    })
    expect(st().purgeTrash(now)).toBe(2)
    expect(st().events).toHaveLength(0)
    expect(st().tasks.map((t) => t.id)).toEqual(['new', 'live'])
    expect(st().purgeTrash(now)).toBe(0)
  })

  it('逾期批次重排回傳處理筆數；沒有逾期時不改資料', () => {
    useAppStore.setState({ tasks: [task({ id: 'a', date: '2026-11-01' }), task({ id: 'b', date: '2026-11-02' }), task({ id: 'c', date: '2026-12-01' })] })
    expect(st().rescheduleOverdue('unscheduled', '2026-11-29', ['a'])).toBe(1)
    expect(st().rescheduleOverdue('today', '2026-11-29')).toBe(1)
    const before = st().tasks
    expect(st().rescheduleOverdue('today', '2026-11-29')).toBe(0)
    expect(st().tasks).toBe(before)
  })

  it('重複任務反覆勾選／取消勾選：下一期只會建立一筆', () => {
    useAppStore.setState({ tasks: [task({ id: 'r', title: '倒垃圾', date: '2026-11-29', recurrence: 'daily' })] })
    const first = st().toggleTask('r', '2026-11-29')
    expect(first?.date).toBe('2026-11-30')
    for (let i = 0; i < 3; i++) {
      expect(st().toggleTask('r', '2026-11-29')).toBeUndefined() // 取消勾選
      expect(st().toggleTask('r', '2026-11-29')).toBeUndefined() // 再次勾選：下一期已存在，不重複建立
    }
    expect(st().tasks.filter((t) => t.title === '倒垃圾' && t.date === '2026-11-30')).toHaveLength(1)
    expect(st().tasks).toHaveLength(2)
    expect(st().tasks.find((t) => t.id === 'r')).toMatchObject({ done: true, nextId: first!.id })
  })

  it('勾選細項只改那一個細項', () => {
    useAppStore.setState({ tasks: [task({ id: 'a', subtasks: [{ id: 's1', title: 'x', done: false }, { id: 's2', title: 'y', done: false }] })] })
    st().toggleSubtask('a', 's2')
    expect(st().tasks[0].subtasks!.map((s) => s.done)).toEqual([false, true])
  })

  it('本機資料讀回時（hydration）修正壞掉的新欄位，舊格式的待辦原樣保留', () => {
    const merge = useAppStore.persist.getOptions().merge!
    const old = { id: 'old', title: '舊', loc: '', date: '', time: '', done: false }
    const out = merge({ tasks: [old, { ...old, id: 'bad', deletedAt: 'x', subtasks: 5, recurrence: 'fortnightly' }] }, st()) as AppState
    expect(out.tasks[0]).toBe(old)
    expect(out.tasks[1]).toEqual({ ...old, id: 'bad' })
  })
})
