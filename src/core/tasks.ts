import { addDays } from './date'
import { isTrashExpired } from './trash'
import type { Subtask, Task, TaskRecurrence } from './schema'

/**
 * 稍後辦（待辦）的純函式：逾期重排、重複週期、回收桶、今天頁的時間計算。
 * 不依賴 React 與 store，store 的動作與畫面都呼叫這裡，測試也直接測這裡。
 *
 * 回收桶跟行程的「最近刪除」用同一套規則（core/trash.ts）：deletedAt 是毫秒時間，滿 30 天自動永久刪除。
 */

/** 只填了時間、沒填時長的待辦，在今天頁算 30 分鐘 */
export const DEFAULT_TASK_MINUTES = 30
/** 表單提供的預估時長選項（分鐘） */
export const TASK_DURATION_OPTIONS = [15, 30, 45, 60, 90, 120, 180] as const

const validTime = (t: unknown): t is number => typeof t === 'number' && Number.isFinite(t) && t >= 0
const isRepeating = (r: TaskRecurrence | undefined): r is Exclude<TaskRecurrence, 'none'> => r === 'daily' || r === 'weekly' || r === 'monthly'

/** 還沒刪除（不在回收桶）的待辦 */
export const isLiveTask = (t: Pick<Task, 'deletedAt'>) => t.deletedAt === undefined

const liveCache = new WeakMap<readonly Task[], Task[]>()
/** 還沒刪除的待辦（同一份清單回傳同一個陣列，畫面的 memo 與 zustand selector 才不會一直重算） */
export function liveTasks(tasks: readonly Task[]): Task[] {
  let live = liveCache.get(tasks)
  if (!live) {
    live = tasks.some((t) => t.deletedAt !== undefined) ? tasks.filter(isLiveTask) : (tasks as Task[])
    liveCache.set(tasks, live)
  }
  return live
}

/** 還沒完成、也沒刪除的待辦（側邊欄徽章、今天頁的待辦數） */
export const openTasks = (tasks: readonly Task[]) => liveTasks(tasks).filter((t) => !t.done)

/** 逾期：有日期、日期早於今天、還沒完成、沒有刪除 */
export const isOverdue = (t: Task, todayISO: string) => isLiveTask(t) && !t.done && !!t.date && t.date < todayISO

export const overdueTasks = (tasks: readonly Task[], todayISO: string) => tasks.filter((t) => isOverdue(t, todayISO))

/** 把指定的逾期待辦改到今天（保留原本的時間）；不是逾期的略過。沒有變動時回傳原本的陣列 */
export function moveOverdueToToday(tasks: readonly Task[], ids: readonly string[] | null, todayISO: string): readonly Task[] {
  const pick = ids && new Set(ids)
  let changed = false
  const out = tasks.map((t) => {
    if (!isOverdue(t, todayISO) || (pick && !pick.has(t.id))) return t
    changed = true
    return { ...t, date: todayISO }
  })
  return changed ? out : tasks
}

/** 把指定的逾期待辦退回「不限期」：清掉日期與時間，留在待辦清單裡慢慢處理 */
export function unscheduleOverdue(tasks: readonly Task[], ids: readonly string[] | null, todayISO: string): readonly Task[] {
  const pick = ids && new Set(ids)
  let changed = false
  const out = tasks.map((t) => {
    if (!isOverdue(t, todayISO) || (pick && !pick.has(t.id))) return t
    changed = true
    return { ...t, date: '', time: '' }
  })
  return changed ? out : tasks
}

/** 某個月的天數（month 是 1–12） */
const daysInMonth = (y: number, month: number) => new Date(y, month, 0).getDate()

/** 從 baseISO 往後 n 個月的同一天；那個月沒有這一天時用月底（1/31 → 2/28 → 3/31，不會越推越早） */
export function addMonthsClamped(baseISO: string, n: number): string {
  const [y, m, d] = baseISO.split('-').map(Number)
  const total = y * 12 + (m - 1) + n
  const ny = Math.floor(total / 12)
  const nm = (total % 12) + 1
  const day = Math.min(d, daysInMonth(ny, nm))
  return `${ny}-${String(nm).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

/**
 * 下一期的日期：從原本的預定日期依週期往後推，推到「今天或之後」為止（逾期很久才完成時不會一次補出好幾期）。
 * 原本沒有日期時從今天開始推。不重複時回傳 null。
 */
export function nextOccurrence(baseISO: string, recurrence: TaskRecurrence | undefined, todayISO: string): string | null {
  if (!isRepeating(recurrence)) return null
  const base = baseISO || todayISO
  const step = (k: number) => (recurrence === 'daily' ? addDays(base, k) : recurrence === 'weekly' ? addDays(base, 7 * k) : addMonthsClamped(base, k))
  let k = 1
  let next = step(k)
  // 上限避免壞資料造成無窮迴圈（每天重複、日期是很久以前：最多推 40 年）
  while (next < todayISO && k < 15000) next = step(++k)
  return next
}

/** 建立下一期：複製標題、地點、時間、時長、顏色、週期與細項（細項全部改回未完成） */
export function nextTaskOf(task: Task, todayISO: string, makeId: () => string): Task | null {
  const date = nextOccurrence(task.date, task.recurrence, todayISO)
  if (!date) return null
  const { id: _id, nextId: _next, deletedAt: _del, ...rest } = task
  void _id
  void _next
  void _del
  return {
    ...rest,
    id: makeId(),
    date,
    done: false,
    ...(task.subtasks && { subtasks: task.subtasks.map((s) => ({ ...s, id: makeId(), done: false })) }),
  }
}

/**
 * 勾選／取消勾選一筆待辦。設有重複週期的待辦第一次勾選完成時，自動在清單最前面加上下一期
 * （記下 nextId；取消勾選再勾選，只要下一期還在就不會重複建立）。
 * 回傳新的清單與自動建立的下一期（沒有時為 undefined）。
 */
export function toggleTaskDone(tasks: readonly Task[], id: string, todayISO: string, makeId: () => string): { tasks: Task[]; created?: Task } {
  const task = tasks.find((t) => t.id === id)
  if (!task) return { tasks: [...tasks] }
  if (task.done) return { tasks: tasks.map((t) => (t.id === id ? { ...t, done: false } : t)) }

  const existing = task.nextId ? tasks.find((t) => t.id === task.nextId && isLiveTask(t)) : undefined
  const created = existing ? undefined : nextTaskOf(task, todayISO, makeId) ?? undefined
  const updated = tasks.map((t) => (t.id === id ? { ...t, done: true, ...(created && { nextId: created.id }) } : t))
  return created ? { tasks: [created, ...updated], created } : { tasks: updated }
}

/** 移到回收桶：記下刪除時間（已經在回收桶的不改時間） */
export function softDeleteTasks(tasks: readonly Task[], ids: readonly string[], at: number): Task[] {
  const drop = new Set(ids)
  return tasks.map((t) => (drop.has(t.id) && t.deletedAt === undefined ? { ...t, deletedAt: at } : t))
}

/** 從回收桶復原：清掉刪除時間 */
export function restoreTasks(tasks: readonly Task[], ids: readonly string[]): Task[] {
  const back = new Set(ids)
  return tasks.map((t) => {
    if (!back.has(t.id) || t.deletedAt === undefined) return t
    const { deletedAt: _d, ...rest } = t
    void _d
    return rest
  })
}

/** 清掉回收桶裡滿 30 天的待辦；沒有要清的時候回傳原本的陣列。刪除時間格式壞掉時不刪（保守） */
export function purgeExpiredDeletedTasks(tasks: readonly Task[], now: number): readonly Task[] {
  return tasks.some((t) => isTrashExpired(t.deletedAt, now)) ? tasks.filter((t) => !isTrashExpired(t.deletedAt, now)) : tasks
}

/** 回收桶清單：新刪除的在前面 */
export function trashedTasks(tasks: readonly Task[]): (Task & { deletedAt: number })[] {
  return tasks.filter((t): t is Task & { deletedAt: number } => validTime(t.deletedAt)).sort((a, b) => b.deletedAt - a.deletedAt)
}

/** 細項進度；沒有細項時回傳 null */
export function subtaskProgress(task: Pick<Task, 'subtasks'>): { done: number; total: number } | null {
  const list = task.subtasks ?? []
  if (list.length === 0) return null
  return { done: list.filter((s) => s.done).length, total: list.length }
}

/** 只保留有標題的細項（表單儲存時用）；全部空白時回傳 undefined，資料裡就不會留下空欄位 */
export function cleanSubtasks(list: readonly Subtask[] | undefined): Subtask[] | undefined {
  const out = (list ?? []).map((s) => ({ ...s, title: s.title.trim() })).filter((s) => s.title)
  return out.length ? out : undefined
}

const toMin = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5))
const toHHMM = (min: number) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`
const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/

/** 待辦在今天頁佔用的時段：開始時間＋預估時長（沒填時 30 分鐘），超過午夜的部分算到 24:00 為止 */
export function taskSpan(task: Pick<Task, 'time' | 'durationMinutes'>): { start: string; end: string } | null {
  if (!task.time || !HHMM.test(task.time)) return null
  const d = task.durationMinutes
  const minutes = typeof d === 'number' && Number.isFinite(d) && d > 0 ? Math.round(d) : DEFAULT_TASK_MINUTES
  const start = toMin(task.time)
  return { start: task.time, end: toHHMM(Math.min(start + minutes, 24 * 60)) }
}

export interface ScheduledTask {
  task: Task
  start: string
  end: string
}

/**
 * 某天排了時間的待辦（今天頁時間軸與自由時間用）：日期是這一天、有時間、還沒完成、沒有刪除。
 * 跟行程的時段一起交給 dayRhythm 計算，重疊的部分只算一次，不會跟行程重複扣除。
 */
export function scheduledTasksOn(tasks: readonly Task[], iso: string): ScheduledTask[] {
  const out: ScheduledTask[] = []
  for (const task of tasks) {
    if (!isLiveTask(task) || task.done || task.date !== iso) continue
    const span = taskSpan(task)
    if (span) out.push({ task, ...span })
  }
  return out.sort((a, b) => a.start.localeCompare(b.start))
}
