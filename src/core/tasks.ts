import { addDays, toLocalISO } from './date'
import { isTrashExpired } from './trash'
import { weekdayOf } from './weekDays'
import type { Subtask, Task, TaskRecurrence } from './schema'

/**
 * 緩緩（待辦）的純函式：逾期重排、重複週期、回收桶、今天頁的時間計算。
 * 不依賴 React 與 store，store 的動作與畫面都呼叫這裡，測試也直接測這裡。
 *
 * 回收桶跟行程的「最近刪除」用同一套規則（core/trash.ts）：deletedAt 是毫秒時間，滿 30 天自動永久刪除。
 */

/** 只填了時間、沒填時長的待辦，在今天頁算 30 分鐘 */
export const DEFAULT_TASK_MINUTES = 30
/** 表單提供的預估時長選項（分鐘） */
export const TASK_DURATION_OPTIONS = [15, 30, 45, 60, 90, 120, 180] as const

const validTime = (t: unknown): t is number => typeof t === 'number' && Number.isFinite(t) && t >= 0
const isRepeating = (r: TaskRecurrence | undefined): r is Exclude<TaskRecurrence, 'none'> => r === 'daily' || r === 'weekly' || r === 'monthly' || r === 'yearly'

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

/** 緩緩頁的日期分組（也是顯示順序）：前幾天 → 今天 → 之後 → 不限期 */
export const TASK_DUE_GROUPS = ['earlier', 'today', 'later', 'anytime'] as const
export type TaskDueGroup = (typeof TASK_DUE_GROUPS)[number]

/**
 * 把待完成的緩緩依日期分組，沒有項目的組不回傳。
 * 有日期的組依日期、時間由早到晚（同一天沒填時間的排後面），不限期的維持加入的順序。
 */
export function groupTasksByDue(tasks: readonly Task[], todayISO: string): { group: TaskDueGroup; tasks: Task[] }[] {
  const groupOf = (t: Task): TaskDueGroup => (!t.date ? 'anytime' : t.date < todayISO ? 'earlier' : t.date === todayISO ? 'today' : 'later')
  const key = (t: Task) => `${t.date} ${t.time || '99:99'}`
  return TASK_DUE_GROUPS.map((group) => {
    const list = tasks.filter((t) => groupOf(t) === group)
    if (group !== 'anytime') list.sort((a, b) => key(a).localeCompare(key(b)))
    return { group, tasks: list }
  }).filter((g) => g.tasks.length > 0)
}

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
export function nextOccurrence(baseISO: string, recurrence: TaskRecurrence | undefined, todayISO: string, weekDays?: readonly number[]): string | null {
  if (!isRepeating(recurrence)) return null
  const base = baseISO || todayISO
  if (recurrence === 'weekly' && weekDays?.length) {
    // 指定了星期幾：從原本日期的隔天和今天之中較晚的那天起，找第一個符合的星期（一週內一定找得到）
    const from = addDays(base, 1) > todayISO ? addDays(base, 1) : todayISO
    for (let k = 0; k < 7; k++) {
      const date = addDays(from, k)
      if (weekDays.includes(weekdayOf(date))) return date
    }
    return null
  }
  const step = (k: number) =>
    recurrence === 'daily' ? addDays(base, k) : recurrence === 'weekly' ? addDays(base, 7 * k) : addMonthsClamped(base, recurrence === 'yearly' ? 12 * k : k)
  let k = 1
  let next = step(k)
  // 上限避免壞資料造成無窮迴圈（每天重複、日期是很久以前：最多推 40 年）
  while (next < todayISO && k < 15000) next = step(++k)
  return next
}

/** 建立下一期：複製標題、地點、時間、時長、顏色、週期與細項（細項全部改回未完成） */
export function nextTaskOf(task: Task, todayISO: string, makeId: () => string): Task | null {
  const date = nextOccurrence(task.date, task.recurrence, todayISO, task.weekDays)
  if (!date) return null
  const { id: _id, nextId: _next, deletedAt: _del, removedSubtasks: _removed, doneAt: _doneAt, ...rest } = task
  void _doneAt
  void _id
  void _next
  void _del
  void _removed
  return {
    ...rest,
    id: makeId(),
    date,
    done: false,
    // 下一期是新的待辦：細項換新 id、改回未完成，不帶修改時間
    ...(task.subtasks && { subtasks: task.subtasks.map(({ t: _t, ...sub }) => (void _t, { ...sub, id: makeId(), done: false })) }),
  }
}

/**
 * 勾選／取消勾選一筆待辦。設有重複週期的待辦第一次勾選完成時，自動在清單最前面加上下一期
 * （記下 nextId；取消勾選再勾選，只要下一期還在就不會重複建立）。
 * 回傳新的清單與自動建立的下一期（沒有時為 undefined）。
 */
export function toggleTaskDone(tasks: readonly Task[], id: string, todayISO: string, makeId: () => string, now: number = Date.now()): { tasks: Task[]; created?: Task } {
  const task = tasks.find((t) => t.id === id)
  if (!task) return { tasks: [...tasks] }
  if (task.done)
    return {
      tasks: tasks.map((t) => {
        if (t.id !== id) return t
        const { doneAt: _doneAt, ...rest } = t
        void _doneAt
        return { ...rest, done: false }
      }),
    }

  const existing = task.nextId ? tasks.find((t) => t.id === task.nextId && isLiveTask(t)) : undefined
  const created = existing ? undefined : nextTaskOf(task, todayISO, makeId) ?? undefined
  const updated = tasks.map((t) => (t.id === id ? { ...t, done: true, doneAt: now, ...(created && { nextId: created.id }) } : t))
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

/**
 * 行事曆用：有日期、還沒完成、沒有刪除的待辦，依日期分組；同一天沒排時間的在前，其餘依時間排序。
 */
export function datedTasksByDate(tasks: readonly Task[]): Map<string, Task[]> {
  const out = new Map<string, Task[]>()
  for (const task of tasks) {
    if (!isLiveTask(task) || task.done || !/^\d{4}-\d{2}-\d{2}$/.test(task.date)) continue
    const list = out.get(task.date)
    if (list) list.push(task)
    else out.set(task.date, [task])
  }
  for (const list of out.values()) list.sort((a, b) => (a.time || '').localeCompare(b.time || ''))
  return out
}

/**
 * 行事曆回顧用：已完成（沒有刪除）的緩緩依日期分組。有日期的放在原本排的那一天；
 * 不限期的放在勾選完成的那一天（舊資料沒有完成時間，無法放進行事曆，略過）。
 */
export function doneTasksByDate(tasks: readonly Task[]): Map<string, Task[]> {
  const out = new Map<string, Task[]>()
  for (const task of tasks) {
    if (!isLiveTask(task) || !task.done) continue
    const iso = /^\d{4}-\d{2}-\d{2}$/.test(task.date) ? task.date : task.doneAt ? toLocalISO(new Date(task.doneAt)) : ''
    if (!iso) continue
    const list = out.get(iso)
    if (list) list.push(task)
    else out.set(iso, [task])
  }
  for (const list of out.values()) list.sort((a, b) => (a.time || '').localeCompare(b.time || ''))
  return out
}

/** 「刪掉的細項」最多記幾個（超過就丟掉最舊的；細項 id 是隨機產生的，不會重複使用） */
export const REMOVED_SUBTASKS_MAX = 100

const sameSubtask = (a: Subtask, b: Subtask) => a.title === b.title && a.done === b.done

/**
 * 修改待辦時幫細項蓋時間戳記（store 的 updateTask／toggleSubtask 呼叫）：
 * - 新增或改過（標題、完成）的細項記下修改時間；時間至少比原本的大 1，裝置時鐘倒退也一定算較新的修改
 * - 被刪掉的細項 id 記進 removedSubtasks，合併時不會因為另一台裝置還留著而復活
 * 沒有變動時回傳原本的 next。
 */
export function stampSubtasks(prev: Task, next: Task, now: number): Task {
  const before = new Map((prev.subtasks ?? []).map((s) => [s.id, s]))
  let changed = false
  const subtasks = next.subtasks?.map((s) => {
    const old = before.get(s.id)
    if (old && sameSubtask(old, s)) return old.t === s.t ? s : { ...s, t: old.t }
    changed = true
    return { ...s, t: Math.max(now, (old?.t ?? 0) + 1) }
  })
  const kept = new Set((next.subtasks ?? []).map((s) => s.id))
  const removed = [...before.keys()].filter((id) => !kept.has(id))
  if (!changed && removed.length === 0 && subtasks?.every((s, i) => s === next.subtasks![i])) return next
  const out: Task = { ...next, ...(subtasks && { subtasks }) }
  if (removed.length) out.removedSubtasks = [...new Set([...(prev.removedSubtasks ?? []), ...removed])].slice(-REMOVED_SUBTASKS_MAX)
  return out
}

/**
 * 同一筆待辦在兩台裝置離線期間都被修改時的合併（core/appMerge.ts 呼叫）：
 * 標題、日期等欄位以較新的那一邊（winner）為準；細項則逐項合併，不會因為對方只是改了標題或勾了另一個細項就整批遺失：
 * - 兩邊都有的細項：取修改時間（t）較新的；時間相同時用 winner 的
 * - 只有一邊有的細項：保留（是那一邊新增的），除非任一邊的 removedSubtasks 記著它被刪掉了
 * - 順序：winner 的順序，另一邊才有的接在後面
 * 結果只由 (winner, loser) 決定，兩台裝置各自合併會得到一樣的結果。
 */
export function mergeTaskRecords(winner: Task, loser: Task): Task {
  if (!winner.subtasks && !loser.subtasks && !winner.removedSubtasks && !loser.removedSubtasks) return winner
  const removedList = [...new Set([...(winner.removedSubtasks ?? []), ...(loser.removedSubtasks ?? [])])].slice(-REMOVED_SUBTASKS_MAX)
  const removed = new Set(removedList)
  const theirs = new Map((loser.subtasks ?? []).map((s) => [s.id, s]))
  const mine = new Set((winner.subtasks ?? []).map((s) => s.id))
  const merged: Subtask[] = []
  for (const s of winner.subtasks ?? []) {
    const other = theirs.get(s.id)
    merged.push(other && (other.t ?? 0) > (s.t ?? 0) ? other : s)
  }
  for (const s of loser.subtasks ?? []) if (!mine.has(s.id)) merged.push(s)
  const subtasks = merged.filter((s) => !removed.has(s.id))
  const out: Task = { ...winner }
  if (subtasks.length || winner.subtasks) out.subtasks = subtasks
  if (removedList.length) out.removedSubtasks = removedList
  return out
}

/**
 * 今天、有指定時間、時間已經過了卻還沒完成的待辦（例如 13:30 要買郵票，現在已經 19:00）。
 * 跟「前幾天的事」（isOverdue）分開：只是今天的時段過了，還來得及補辦。
 */
export const isPastTime = (t: Task, todayISO: string, nowHHMM: string) => isLiveTask(t) && !t.done && t.date === todayISO && !!t.time && t.time < nowHHMM

/** 順延用的下一個時段：下一個整點或半點（例如 19:12 → 19:30）；已經過了 23:30 就回傳 null（改到明天比較合理） */
export function nextHalfHour(nowHHMM: string): string | null {
  const [h, m] = nowHHMM.split(':').map(Number)
  const mins = Math.floor(((h ?? 0) * 60 + (m ?? 0)) / 30) * 30 + 30
  if (mins >= 24 * 60) return null
  return `${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`
}

/**
 * 今天頁「順手完成」要列出的待辦：只看未完成（也沒在回收桶）的，依下列順序穩定排序後取前 limit 筆：
 * 1. 今天到期（有填時間的依時間由早到晚排前面，沒填時間的排在今天的最後）
 * 2. 已逾期（依日期由早到晚、同一天依時間）
 * 3. 排了之後的日期（依日期由近到遠、同一天依時間由早到晚）
 * 4. 未排期（維持原本的順序）
 */
export function prioritizeQuickTasks(tasks: readonly Task[], todayISO: string, limit = 5): Task[] {
  const rank = (t: Task) => (t.date === todayISO ? 0 : t.date && t.date < todayISO ? 1 : t.date ? 2 : 3)
  // 沒填時間的排在同一天有時間的後面
  const timeKey = (t: Task) => t.time || '99:99'
  const open = tasks.filter((t) => isLiveTask(t) && !t.done).map((t, i) => ({ t, i, r: rank(t) }))
  open.sort((a, b) => {
    if (a.r !== b.r) return a.r - b.r
    if (a.r === 3) return a.i - b.i
    return a.t.date.localeCompare(b.t.date) || timeKey(a.t).localeCompare(timeKey(b.t)) || a.i - b.i
  })
  return open.slice(0, Math.max(0, limit)).map((x) => x.t)
}
