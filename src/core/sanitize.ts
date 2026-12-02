import type { CalendarEvent } from './schema'

/**
 * 本機資料讀回時的保守清理（zustand persist 讀 IndexedDB／iOS 檔案時不經過 Zod）。
 * 只處理會影響畫面的兩個選用欄位，格式不對時當作沒有，其他欄位（包含使用者自訂的內容與日後新增的欄位）一律原樣保留：
 * - deletedAt 不是有效的毫秒時間：當作沒有刪除（否則行程會同時從行事曆與「最近刪除」消失）
 * - endDateISO 不是 YYYY-MM-DD 或空字串：當作同一天
 * 沒有要清理的時候回傳原本的陣列；不是陣列就原樣回傳（不在這裡猜測或丟掉資料）。
 */
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const validDeletedAt = (v: unknown) => typeof v === 'number' && Number.isInteger(v) && v >= 0
const validEndDate = (v: unknown) => v === '' || (typeof v === 'string' && ISO_DATE.test(v))

export function sanitizeEvents<T>(events: T): T {
  if (!Array.isArray(events)) return events
  let changed = false
  const out = events.map((e: unknown) => {
    if (!isObj(e)) return e
    const badDeleted = 'deletedAt' in e && e.deletedAt !== undefined && !validDeletedAt(e.deletedAt)
    const badEnd = 'endDateISO' in e && e.endDateISO !== undefined && !validEndDate(e.endDateISO)
    if (!badDeleted && !badEnd) return e
    changed = true
    const copy = { ...e }
    if (badDeleted) delete copy.deletedAt
    if (badEnd) delete copy.endDateISO
    return copy as unknown as CalendarEvent
  })
  return (changed ? out : events) as T
}

const TASK_RECURRENCE_SET: ReadonlySet<unknown> = new Set(['none', 'daily', 'weekly', 'monthly'])
const validDuration = (v: unknown) => typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= 24 * 60
const validSubtask = (v: unknown) => isObj(v) && typeof v.id === 'string' && v.id !== '' && typeof v.title === 'string'

/**
 * 待辦的保守清理（跟 sanitizeEvents 一樣只在本機讀回時使用）。只處理新版加的選用欄位，格式不對時當作沒有：
 * - deletedAt 不是有效的毫秒時間：當作沒有刪除（不讓待辦從清單與回收桶同時消失）
 * - durationMinutes 不是 1–1440 的整數：當作沒填（今天頁改用預設 30 分鐘）
 * - recurrence 不認得：當作不重複
 * - subtasks 不是陣列：當作沒有；陣列裡格式不對的細項略過，done 不是布林值時當作未完成
 * - nextId 不是字串：當作沒有
 * 舊資料沒有這些欄位時原樣保留；沒有要清理的時候回傳原本的陣列。
 */
export function sanitizeTasks<T>(tasks: T): T {
  if (!Array.isArray(tasks)) return tasks
  let changed = false
  const out = tasks.map((t: unknown) => {
    if (!isObj(t)) return t
    const copy: Record<string, unknown> = { ...t }
    let dirty = false
    const drop = (k: string) => {
      delete copy[k]
      dirty = true
    }
    if (copy.deletedAt !== undefined && !validDeletedAt(copy.deletedAt)) drop('deletedAt')
    if (copy.durationMinutes !== undefined && !validDuration(copy.durationMinutes)) drop('durationMinutes')
    if (copy.recurrence !== undefined && !TASK_RECURRENCE_SET.has(copy.recurrence)) drop('recurrence')
    if (copy.nextId !== undefined && typeof copy.nextId !== 'string') drop('nextId')
    if (copy.removedSubtasks !== undefined && !(Array.isArray(copy.removedSubtasks) && copy.removedSubtasks.every((x) => typeof x === 'string'))) drop('removedSubtasks')
    if (copy.subtasks !== undefined) {
      if (!Array.isArray(copy.subtasks)) drop('subtasks')
      else {
        const list = copy.subtasks as unknown[]
        const fixed = list.filter(validSubtask).map((s) => {
          const x = s as Record<string, unknown>
          const badDone = typeof x.done !== 'boolean'
          const badT = x.t !== undefined && !validDeletedAt(x.t)
          if (!badDone && !badT) return s
          const copy: Record<string, unknown> = { ...x, ...(badDone && { done: false }) }
          if (badT) delete copy.t
          return copy
        })
        if (fixed.length !== list.length || fixed.some((s, i) => s !== list[i])) {
          copy.subtasks = fixed
          dirty = true
        }
      }
    }
    if (!dirty) return t
    changed = true
    return copy
  })
  return (changed ? out : tasks) as T
}

/**
 * 設定的保守清理（本機讀回時使用，跟 sanitizeEvents 一樣不經過 Zod）：
 * 每月記帳結算起始日不是 1–31 的整數時拿掉（當作預設的 10 日），其他設定原樣保留。
 */
export function sanitizeSettings<T>(settings: T): T {
  if (!isObj(settings) || settings.cycleStartDay === undefined) return settings
  const v = settings.cycleStartDay
  if (typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= 31) return settings
  const copy = { ...settings }
  delete copy.cycleStartDay
  return copy as T
}
