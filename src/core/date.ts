/** 以本地時區輸出 YYYY-MM-DD（舊版 toLocalISO 的對應） */
export function toLocalISO(d: Date = new Date()): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

/** 把 YYYY-MM-DD 加減 n 天（以本地時區計算，跨月跨年都正確） */
export function addDays(iso: string, n: number): string {
  const [y, m, d] = iso.split('-').map(Number)
  return toLocalISO(new Date(y, m - 1, d + n))
}

/** 從 startISO 起連續 n 天的日期 */
export const dateRange = (startISO: string, n: number) => Array.from({ length: n }, (_, i) => addDays(startISO, i))

/** YYYY-MM-DD 而且是真的存在的日期（2 月 30 日這種不算） */
export function isValidISODate(iso: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false
  const [y, m, d] = iso.split('-').map(Number) as [number, number, number]
  const dt = new Date(y, m - 1, d)
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d
}

/** 從 fromISO 到 toISO 相差幾天（toISO 較晚為正數；以 UTC 計算，不受夏令時間影響） */
export const daysBetween = (fromISO: string, toISO: string) => Math.round((Date.parse(`${toISO}T00:00Z`) - Date.parse(`${fromISO}T00:00Z`)) / 86_400_000)
