/**
 * 時間顯示：全站一律 24 小時制 "HH:mm"（例如 "09:05"、"21:00"），不使用 AM／PM、上午／下午、午前／午後。
 * 資料本來就存 24 小時制，畫面也照原樣顯示，只補零。
 */

/** "HH:mm" → 小時、分鐘；格式不對就回傳 null */
export function parseHHMM(s: string): { h: number; m: number } | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(s)
  if (!m) return null
  const h = Number(m[1])
  const min = Number(m[2])
  return h <= 23 && min <= 59 ? { h, m: min } : null
}

const pad = (n: number) => String(n).padStart(2, '0')

/** "9:05" → "09:05"、"21:00" → "21:00"；空字串或格式不對就原樣回傳 */
export function formatTime(hhmm: string): string {
  const p = parseHHMM(hhmm)
  return p ? `${pad(p.h)}:${pad(p.m)}` : hhmm
}

/** 起訖時間：「09:00–17:30」，只有其中一個時就只顯示那個；兩個都沒有（整天）回傳空字串 */
export function formatTimeRange(start: string, end: string): string {
  return [start, end].filter(Boolean).map(formatTime).join('–')
}

/** 行程沒有開始與結束時間就是「整天」 */
export const isAllDay = (e: { start: string; end: string }) => !e.start && !e.end

/** 小時輸入格的內容 → 0–23，超出範圍或非數字回傳 null */
export function parseHourInput(text: string): number | null {
  if (!/^\d{1,2}$/.test(text)) return null
  const n = Number(text)
  return n <= 23 ? n : null
}

/** 分鐘輸入格的內容 → 0–59，超出範圍或非數字回傳 null */
export function parseMinuteInput(text: string): number | null {
  if (!/^\d{1,2}$/.test(text)) return null
  const n = Number(text)
  return n <= 59 ? n : null
}

/** 小時、分鐘 → "HH:mm" */
export const toHHMM = (h: number, m: number) => `${pad(h)}:${pad(m)}`

/** 現在的時間 "HH:mm"（記帳預設時間用） */
export const nowHHMM = (now = new Date()) => toHHMM(now.getHours(), now.getMinutes())

/**
 * 新增「今天」的行程時預設的時段：從下一個整點或半點開始、一小時後結束（例如 19:12 → 19:30–20:30）。
 * 太晚（結束會跨過午夜）就退回 09:00–10:00，免得預設出跨日行程。
 */
export function defaultEventTimes(now = new Date()): { start: string; end: string } {
  const mins = now.getHours() * 60 + now.getMinutes()
  const start = Math.ceil((mins + 1) / 30) * 30
  if (start + 60 > 24 * 60 - 1) return { start: '09:00', end: '10:00' }
  return { start: toHHMM(Math.floor(start / 60), start % 60), end: toHHMM(Math.floor((start + 60) / 60), start % 60) }
}

/** Intl 顯示時間時一律用 24 小時制（0–23 點） */
export const TIME_24: Intl.DateTimeFormatOptions = { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }

/** 時間戳記顯示成「11月22日 週日 21:30」（備份清單等用） */
export function formatStamp(ts: number, lng?: string): string {
  const d = new Date(ts)
  const date = new Intl.DateTimeFormat(lng, { month: 'short', day: 'numeric', weekday: 'short' }).format(d)
  return `${date} ${toHHMM(d.getHours(), d.getMinutes())}`
}

const toMinutes = (s: string) => {
  const p = parseHHMM(s)
  return p ? p.h * 60 + p.m : null
}

/**
 * 改了開始時間時，維持原本的時長推算新的結束時間（例如 09:00–10:30 改成 14:00 開始 → 14:00–15:30）。
 * 原本跨過午夜（結束時間早於開始時間）也照算時長；三個時間有任何一個格式不對，或原本時長是 0，回傳原本的結束時間。
 */
export function shiftEndTime(prevStart: string, nextStart: string, prevEnd: string): string {
  const s = toMinutes(prevStart)
  const n = toMinutes(nextStart)
  const e = toMinutes(prevEnd)
  if (s == null || n == null || e == null) return prevEnd
  const duration = (((e - s) % 1440) + 1440) % 1440
  if (duration <= 0) return prevEnd
  const next = (n + duration) % 1440
  return toHHMM(Math.floor(next / 60), next % 60)
}
