/**
 * 「每週」重複時，指定在一週的哪幾天（0 = 星期日 … 6 = 星期六）。
 * 行程與待辦共用：存在 weekDays 欄位，只有 recurrence 是 weekly 時才有作用。
 * 沒有這個欄位（舊資料）就是「每週跟開始日同一天」，跟加這個欄位之前一樣。
 */

/** 平日：星期一到星期五 */
export const WEEKDAYS_MON_FRI: readonly number[] = [1, 2, 3, 4, 5]
/** 週末：星期六與星期日 */
export const WEEKENDS_SAT_SUN: readonly number[] = [0, 6]
/** 畫面上的顯示順序：從星期一排到星期日 */
export const WEEK_ORDER: readonly number[] = [1, 2, 3, 4, 5, 6, 0]

/** ISO 日期是星期幾（用 UTC 計算，不受時區與夏令時間影響） */
export function weekdayOf(iso: string): number {
  const [y, m, d] = iso.split('-').map(Number) as [number, number, number]
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay()
}

/** 整理成合法的星期清單：去重、排序、只留 0–6 的整數；整理後是空的就回傳 undefined */
export function normalizeWeekDays(v: unknown): number[] | undefined {
  if (!Array.isArray(v)) return undefined
  const set = new Set(v.filter((x): x is number => Number.isInteger(x) && x >= 0 && x <= 6))
  return set.size ? [...set].sort((a, b) => a - b) : undefined
}

export const isMonFri = (days: readonly number[] | undefined) => !!days && days.length === 5 && WEEKDAYS_MON_FRI.every((d) => days.includes(d))
export const isWeekend = (days: readonly number[] | undefined) => !!days && days.length === 2 && WEEKENDS_SAT_SUN.every((d) => days.includes(d))

/**
 * 存檔用：只剩開始日那一天時不用存（舊版 App 看得懂，結果也一樣），其他情況存整理過的清單。
 * 不是每週重複時一律不存。
 */
export function weekDaysToSave(recurrence: string | undefined, days: readonly number[] | undefined, baseISO: string): number[] | undefined {
  if (recurrence !== 'weekly') return undefined
  const list = normalizeWeekDays(days)
  if (!list) return undefined
  if (baseISO && list.length === 1 && list[0] === weekdayOf(baseISO)) return undefined
  return list
}
