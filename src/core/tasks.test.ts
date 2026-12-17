import { describe, expect, it } from 'vitest'
import { migrate } from './migrate'
import { emptyAppData, SCHEMA_VERSION, type Task } from './schema'
import {
  addMonthsClamped,
  cleanSubtasks,
  liveTasks,
  moveOverdueToToday,
  nextOccurrence,
  openTasks,
  overdueTasks,
  purgeExpiredDeletedTasks,
  restoreTasks,
  scheduledTasksOn,
  softDeleteTasks,
  subtaskProgress,
  taskSpan,
  toggleTaskDone,
  trashedTasks,
  unscheduleOverdue,
} from './tasks'
import { dayRhythm } from './today'
import { TRASH_RETENTION_MS } from './trash'

const TODAY = '2026-11-29'
const task = (p: Partial<Task> & { id: string }): Task => ({ title: p.id, loc: '', date: '', time: '', done: false, ...p })
let seq = 0
const makeId = () => `new-${++seq}`

describe('逾期待辦的溫柔重排', () => {
  const list = [
    task({ id: 'late', date: '2026-11-27', time: '09:00' }),
    task({ id: 'late2', date: '2026-10-01' }),
    task({ id: 'today', date: TODAY }),
    task({ id: 'future', date: '2026-12-03' }),
    task({ id: 'noDate' }),
    task({ id: 'lateDone', date: '2026-11-20', done: true }),
    task({ id: 'lateDeleted', date: '2026-11-20', deletedAt: 1 }),
  ]

  it('只有「日期早於今天、還沒完成、沒有刪除」的算逾期', () => {
    expect(overdueTasks(list, TODAY).map((t) => t.id)).toEqual(['late', 'late2'])
  })

  it('全部移到今天：日期改成今天、保留原本的時間，其他待辦不動（同一個物件）', () => {
    const out = moveOverdueToToday(list, null, TODAY)
    expect(out.find((t) => t.id === 'late')).toMatchObject({ date: TODAY, time: '09:00' })
    expect(out.find((t) => t.id === 'late2')!.date).toBe(TODAY)
    for (const id of ['today', 'future', 'noDate', 'lateDone', 'lateDeleted']) expect(out.find((t) => t.id === id)).toBe(list.find((t) => t.id === id))
    expect(overdueTasks(out, TODAY)).toHaveLength(0)
  })

  it('只移指定的一筆（卡片上的「改到今天」）', () => {
    const out = moveOverdueToToday(list, ['late2'], TODAY)
    expect(out.find((t) => t.id === 'late2')!.date).toBe(TODAY)
    expect(out.find((t) => t.id === 'late')!.date).toBe('2026-11-27')
  })

  it('退回不限期：清掉日期與時間，仍留在待辦清單', () => {
    const out = unscheduleOverdue(list, null, TODAY)
    expect(out.find((t) => t.id === 'late')).toMatchObject({ date: '', time: '', done: false })
    expect(out.find((t) => t.id === 'late2')).toMatchObject({ date: '', time: '' })
    expect(openTasks(out).map((t) => t.id)).toContain('late')
  })

  it('沒有逾期的待辦時回傳原本的陣列（不會多記一次修改）', () => {
    const clean = [task({ id: 'a', date: TODAY })]
    expect(moveOverdueToToday(clean, null, TODAY)).toBe(clean)
    expect(unscheduleOverdue(clean, null, TODAY)).toBe(clean)
  })
})

describe('重複週期', () => {
  it('每天、每週、每月依原本的預定日期往後推', () => {
    expect(nextOccurrence(TODAY, 'daily', TODAY)).toBe('2026-11-30')
    expect(nextOccurrence(TODAY, 'weekly', TODAY)).toBe('2026-12-06')
    expect(nextOccurrence(TODAY, 'monthly', TODAY)).toBe('2026-12-29')
    expect(nextOccurrence('2026-12-15', 'monthly', TODAY)).toBe('2027-01-15')
  })

  it('每年重複推到明年同一天；2/29 在平年用 2/28，逾期很久才完成時推到今天或之後', () => {
    expect(nextOccurrence(TODAY, 'yearly', TODAY)).toBe('2027-11-29')
    expect(nextOccurrence('2024-02-29', 'yearly', '2024-02-29')).toBe('2025-02-28')
    expect(nextOccurrence('2020-03-01', 'yearly', TODAY)).toBe('2027-03-01')
  })

  it('每月：沒有那一天的月份用月底，之後回到原本的日期（不會越推越早）', () => {
    expect(addMonthsClamped('2027-01-31', 1)).toBe('2027-02-28')
    expect(addMonthsClamped('2028-01-31', 1)).toBe('2028-02-29')
    expect(addMonthsClamped('2027-01-31', 2)).toBe('2027-03-31')
    expect(nextOccurrence('2027-01-31', 'monthly', '2027-01-31')).toBe('2027-02-28')
  })

  it('逾期很久才完成：推到今天或之後，不會一次補出好幾期', () => {
    expect(nextOccurrence('2026-11-20', 'daily', TODAY)).toBe(TODAY)
    expect(nextOccurrence('2026-11-01', 'weekly', TODAY)).toBe('2026-11-29')
    expect(nextOccurrence('2026-11-02', 'weekly', TODAY)).toBe('2026-11-30')
    expect(nextOccurrence('2026-08-31', 'monthly', TODAY)).toBe('2026-11-30')
  })

  it('沒有日期時從今天開始推；不重複或舊資料沒有這個欄位時不建立', () => {
    expect(nextOccurrence('', 'daily', TODAY)).toBe('2026-11-30')
    expect(nextOccurrence(TODAY, 'none', TODAY)).toBeNull()
    expect(nextOccurrence(TODAY, undefined, TODAY)).toBeNull()
  })

  it('完成時建立下一期：複製標題、地點、色彩、時長與細項（細項重置為未完成），原任務標記完成', () => {
    const src = task({
      id: 'water',
      title: '澆花',
      loc: '陽台',
      date: '2026-11-28',
      time: '08:00',
      durationMinutes: 15,
      titleColor: '#2d6a4f',
      bgColor: '#e6efe9',
      recurrence: 'weekly',
      subtasks: [
        { id: 's1', title: '前陽台', done: true },
        { id: 's2', title: '後陽台', done: false },
      ],
    })
    const r = toggleTaskDone([src], 'water', TODAY, makeId)
    expect(r.created).toBeDefined()
    const next = r.created!
    expect(next).toMatchObject({ title: '澆花', loc: '陽台', date: '2026-12-05', time: '08:00', durationMinutes: 15, titleColor: '#2d6a4f', bgColor: '#e6efe9', recurrence: 'weekly', done: false })
    expect(next.id).not.toBe('water')
    expect(next.subtasks!.map((s) => [s.title, s.done])).toEqual([
      ['前陽台', false],
      ['後陽台', false],
    ])
    expect(next.subtasks!.map((s) => s.id)).not.toContain('s1')
    expect(next).not.toHaveProperty('nextId')
    const done = r.tasks.find((t) => t.id === 'water')!
    expect(done).toMatchObject({ done: true, nextId: next.id })
    // 原本的細項不被改動
    expect(done.subtasks![0].done).toBe(true)
    expect(r.tasks[0]).toBe(next)
  })

  it('取消勾選再勾選不會重複建立下一期；下一期被刪除後再完成才重新建立', () => {
    const src = task({ id: 'r', date: TODAY, recurrence: 'daily' })
    const first = toggleTaskDone([src], 'r', TODAY, makeId)
    const undone = toggleTaskDone(first.tasks, 'r', TODAY, makeId)
    expect(undone.created).toBeUndefined()
    expect(undone.tasks.find((t) => t.id === 'r')!.done).toBe(false)
    const again = toggleTaskDone(undone.tasks, 'r', TODAY, makeId)
    expect(again.created).toBeUndefined()
    expect(again.tasks).toHaveLength(2)
    // 下一期被移到回收桶：再完成一次會重新建立
    const trashed = softDeleteTasks(toggleTaskDone(again.tasks, 'r', TODAY, makeId).tasks, [first.created!.id], 1)
    const third = toggleTaskDone(trashed, 'r', TODAY, makeId)
    expect(third.created).toBeDefined()
  })

  it('不重複的待辦只切換完成狀態', () => {
    const r = toggleTaskDone([task({ id: 'once', date: TODAY })], 'once', TODAY, makeId)
    expect(r.created).toBeUndefined()
    expect(r.tasks).toHaveLength(1)
    expect(r.tasks[0].done).toBe(true)
  })
})

describe('回收桶（軟刪除）與 30 天自動清理', () => {
  const NOW = Date.UTC(2026, 10, 29)
  const DAY = 24 * 60 * 60 * 1000

  it('刪除只記下刪除時間，不會從清單抹除；畫面用的清單不含回收桶', () => {
    const list = [task({ id: 'a' }), task({ id: 'b' })]
    const out = softDeleteTasks(list, ['a'], NOW)
    expect(out).toHaveLength(2)
    expect(out[0].deletedAt).toBe(NOW)
    expect(liveTasks(out).map((t) => t.id)).toEqual(['b'])
    expect(trashedTasks(out).map((t) => t.id)).toEqual(['a'])
    // 已經在回收桶的不改刪除時間
    expect(softDeleteTasks(out, ['a'], NOW + 5)[0].deletedAt).toBe(NOW)
  })

  it('復原：清掉刪除時間，回到清單', () => {
    const out = restoreTasks(softDeleteTasks([task({ id: 'a', title: '寄信' })], ['a'], NOW), ['a'])
    expect(out[0]).not.toHaveProperty('deletedAt')
    expect(liveTasks(out)).toHaveLength(1)
  })

  it('滿 30 天的才永久刪除；未滿與沒刪除的保留', () => {
    const list = [
      task({ id: 'old', deletedAt: NOW - TRASH_RETENTION_MS }),
      task({ id: 'older', deletedAt: NOW - 45 * DAY }),
      task({ id: 'recent', deletedAt: NOW - 29 * DAY }),
      task({ id: 'live' }),
    ]
    expect(purgeExpiredDeletedTasks(list, NOW).map((t) => t.id)).toEqual(['recent', 'live'])
  })

  it('沒有要清的時候回傳原本的陣列；刪除時間格式壞掉時不刪（保守）', () => {
    const list = [task({ id: 'a' }), { ...task({ id: 'bad' }), deletedAt: 'oops' as unknown as number }]
    expect(purgeExpiredDeletedTasks(list, NOW)).toBe(list)
  })

  it('回收桶新刪除的在前面', () => {
    const list = [task({ id: 'x', deletedAt: 10 }), task({ id: 'y', deletedAt: 30 }), task({ id: 'z' })]
    expect(trashedTasks(list).map((t) => t.id)).toEqual(['y', 'x'])
  })
})

describe('細項', () => {
  it('進度：沒有細項時為 null', () => {
    expect(subtaskProgress(task({ id: 'a' }))).toBeNull()
    expect(subtaskProgress(task({ id: 'a', subtasks: [] }))).toBeNull()
    expect(subtaskProgress(task({ id: 'a', subtasks: [{ id: '1', title: 'x', done: true }, { id: '2', title: 'y', done: false }] }))).toEqual({ done: 1, total: 2 })
  })

  it('儲存時去掉空白細項；全部空白時不留欄位', () => {
    expect(cleanSubtasks([{ id: '1', title: '  買菜 ', done: false }, { id: '2', title: '  ', done: true }])).toEqual([{ id: '1', title: '買菜', done: false }])
    expect(cleanSubtasks([{ id: '2', title: '', done: false }])).toBeUndefined()
    expect(cleanSubtasks(undefined)).toBeUndefined()
  })
})

describe('今日待辦納入自由時間', () => {
  it('有時間沒時長算 30 分鐘；有時長照時長；超過午夜算到 24:00', () => {
    expect(taskSpan({ time: '10:00' })).toEqual({ start: '10:00', end: '10:30' })
    expect(taskSpan({ time: '10:00', durationMinutes: 90 })).toEqual({ start: '10:00', end: '11:30' })
    expect(taskSpan({ time: '23:50', durationMinutes: 60 })).toEqual({ start: '23:50', end: '24:00' })
    expect(taskSpan({ time: '' })).toBeNull()
    expect(taskSpan({ time: '9:00' })).toBeNull()
  })

  it('只算這一天、有時間、未完成、未刪除的待辦（舊資料沒有 durationMinutes 也能算）', () => {
    const list = [
      task({ id: 'old', date: TODAY, time: '09:00' }),
      task({ id: 'long', date: TODAY, time: '14:00', durationMinutes: 60 }),
      task({ id: 'noTime', date: TODAY }),
      task({ id: 'done', date: TODAY, time: '11:00', done: true }),
      task({ id: 'deleted', date: TODAY, time: '12:00', deletedAt: 1 }),
      task({ id: 'tomorrow', date: '2026-11-30', time: '09:00' }),
    ]
    expect(scheduledTasksOn(list, TODAY).map((x) => [x.task.id, x.start, x.end])).toEqual([
      ['old', '09:00', '09:30'],
      ['long', '14:00', '15:00'],
    ])
  })

  it('跟行程一起計算時，重疊的時段只扣一次（不會跟行程重複計算）', () => {
    const events = [{ start: '09:00', end: '10:00' }]
    const tasks = scheduledTasksOn([task({ id: 'inside', date: TODAY, time: '09:15' }), task({ id: 'after', date: TODAY, time: '13:00', durationMinutes: 45 })], TODAY)
    const r = dayRhythm([...events, ...tasks.map(({ start, end }) => ({ start, end }))], '07:00', '23:00')
    expect(r.busyMinutes).toBe(60 + 45)
    expect(r.freeMinutes).toBe(16 * 60 - 105)
  })

  it('從雲端或匯入讀進來的舊格式待辦（沒有任何新欄位）照常解析', () => {
    const data = migrate({ ...emptyAppData(), schemaVersion: SCHEMA_VERSION, updatedAt: 1, tasks: [{ id: 'legacy', title: '舊待辦', loc: '', date: TODAY, time: '08:00', done: false }] })
    const t = data.tasks[0]
    expect(t).not.toHaveProperty('subtasks')
    expect(t.durationMinutes).toBeUndefined()
    expect(scheduledTasksOn(data.tasks, TODAY)[0]).toMatchObject({ start: '08:00', end: '08:30' })
  })
})
