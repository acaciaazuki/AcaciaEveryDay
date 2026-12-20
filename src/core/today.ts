import type { BusyPeriod, CalendarEvent, Settings } from './schema'
import { weekdayOf } from './weekDays'
import { busyTimesOn, coversDay, type Spanning } from './span'

/** 沒有自訂時的作息：07:00 起床、23:00 就寢 */
export const DEFAULT_WAKE = '07:00'
export const DEFAULT_SLEEP = '23:00'

/** 從設定取出起床與就寢時間，沒設定就用預設值 */
export const rhythmTimes = (settings: Pick<Settings, 'rhythm'>) => ({
  wake: settings.rhythm?.wake ?? DEFAULT_WAKE,
  sleep: settings.rhythm?.sleep ?? DEFAULT_SLEEP,
})

/** 一天裡的固定時段（已依開始時間排序）；name 是使用者取的名稱，留白時為空字串 */
export type BusyBlock = { id: string; name: string; start: string; end: string }

/**
 * 取出使用者的自訂固定時段（最多 3 組）。
 * 還沒用過新版設定、只有舊的 workHours 時，轉成「週一到週五」的第 1 組，舊資料不用遷移
 */
export function busyPeriodsOf(settings: Pick<Settings, 'busyPeriods' | 'workHours'>): BusyPeriod[] {
  if (settings.busyPeriods) return settings.busyPeriods
  const w = settings.workHours
  return w ? [{ id: 'work', name: '', enabled: true, days: [1, 2, 3, 4, 5], start: w.start, end: w.end }] : []
}

/** 某一天生效的固定時段：只算有啟用、且有選到那天星期的組別 */
export function busyBlocksOn(settings: Pick<Settings, 'busyPeriods' | 'workHours'>, iso: string): BusyBlock[] {
  const day = weekdayOf(iso)
  return busyPeriodsOf(settings)
    .flatMap((p) => (p.enabled && p.days.includes(day) && p.start && p.end ? [{ id: p.id, name: p.name, start: p.start, end: p.end }] : []))
    .sort((a, b) => a.start.localeCompare(b.start))
}

/**
 * 某一天的起床與就寢時間：有啟用、選到那天星期、而且設了自己作息的組別優先（多組都有時以排在前面的組別為準），
 * 都沒有就用平常的作息。from 是套用的組別名稱（沒有套用組別時是 undefined，組別沒取名時是空字串）
 */
export function rhythmOn(settings: Pick<Settings, 'rhythm' | 'busyPeriods' | 'workHours'>, iso: string): { wake: string; sleep: string; from?: string } {
  const day = weekdayOf(iso)
  const p = busyPeriodsOf(settings).find((x) => x.enabled && x.days.includes(day) && x.wake && x.sleep)
  return p ? { wake: p.wake!, sleep: p.sleep!, from: p.name } : rhythmTimes(settings)
}

/** 兩個時間（"HH:mm"）之間、扣掉固定時段之後真正空出來的分鐘數（固定時段彼此重疊只扣一次） */
export function freeGap(from: string, to: string, blocks: readonly { start: string; end: string }[]) {
  const a = toMin(from)
  const b = toMin(to)
  if (b <= a) return 0
  let taken = 0
  let cursor = a
  for (const blk of [...blocks].sort((x, y) => x.start.localeCompare(y.start))) {
    const s = Math.max(cursor, toMin(blk.start))
    const e = Math.min(b, toMin(blk.end))
    if (e > s) {
      taken += e - s
      cursor = e
    }
  }
  return b - a - taken
}

/** 作息總長（分鐘）；就寢早於或等於起床時當作睡到隔天 */
export function rhythmLength(wake: string, sleep: string) {
  const d = toMin(sleep) - toMin(wake)
  return d > 0 ? d : d + 24 * 60
}

function toMin(hhmm: string) {
  const [h, m] = hhmm.split(':').map(Number)
  return h * 60 + m
}

const fromMin = (m: number) => {
  // 剛好到當天結束顯示 24:00（跟跨日行程的切段一致），超過才換算成隔天凌晨
  if (m === 24 * 60) return '24:00'
  const x = ((m % 1440) + 1440) % 1440
  return `${String(Math.floor(x / 60)).padStart(2, '0')}:${String(x % 60).padStart(2, '0')}`
}

/**
 * 計算一天的節奏：作息區間內，行程實際佔用的分鐘數（重疊的行程只算一次）。
 * 舊版用「行程數 × 1.5 小時」估算，這裡改成依起訖時間計算。
 * 就寢時間早於或等於起床時間（例如 01:00）代表睡到隔天：區間延伸到隔天凌晨，
 * 但只計算這一天的行程（隔天凌晨的行程屬於隔天）。
 * 有行程早於起床（例如 05:00 的行程、作息 06:00 起床）或晚於就寢時，區間延伸到行程的起訖，
 * 不再把起床前、就寢後的行程切掉；start／end 是延伸後實際計算的區間，extended 表示有延伸。
 */
export function dayRhythm(events: readonly Pick<CalendarEvent, 'start' | 'end'>[], wake = DEFAULT_WAKE, sleep = DEFAULT_SLEEP) {
  const timed = events
    .filter((e) => e.start && e.end)
    .map((e) => [toMin(e.start), toMin(e.end)] as const)
    // 結束早於或等於開始的資料不算（跨午夜的行程由 busyTimesOnDay 先切成當天那一段）
    .filter(([a, b]) => b > a)
  const wakeMin = toMin(wake)
  const sleepMin = wakeMin + rhythmLength(wake, sleep)
  // 行程最晚只到當天 24:00；就寢在隔天凌晨時區間本來就超過 24:00
  const hi = Math.max(sleepMin, ...timed.map(([, b]) => b))
  // 往前延伸到最早的行程，但整段不超過 24 小時（就寢在隔天凌晨時，當天凌晨那段屬於前一晚）
  const lo = Math.max(Math.min(wakeMin, ...timed.map(([a]) => a)), hi - 24 * 60)
  const spans = timed
    .map(([a, b]) => [Math.max(lo, a), Math.min(hi, b)] as const)
    .filter(([a, b]) => b > a)
    .sort((x, y) => x[0] - y[0])

  let busy = 0
  let curA = -1
  let curB = -1
  for (const [a, b] of spans) {
    if (a > curB) {
      busy += curB - curA
      curA = a
      curB = b
    } else curB = Math.max(curB, b)
  }
  busy += curB - curA

  const total = hi - lo
  return {
    busyMinutes: busy,
    freeMinutes: Math.max(total - busy, 0),
    totalMinutes: total,
    start: fromMin(lo),
    end: fromMin(hi),
    extended: lo !== wakeMin || hi !== sleepMin,
  }
}

/**
 * 今天「從現在到就寢」還剩多少自由時間（分鐘）：把作息開始到現在這一段當作已經過去，
 * 其餘跟 dayRhythm 一樣扣掉行程（重疊只算一次）。現在還沒到起床時間就是整天的空檔，
 * 已經過了就寢時間就是 0。now 是 "HH:mm"。
 */
export function remainingFree(events: readonly Pick<CalendarEvent, 'start' | 'end'>[], wake: string, sleep: string, now: string) {
  const r = dayRhythm(events, wake, sleep)
  const lo = toMin(r.start)
  // 就寢在隔天凌晨時 end 會換算成隔天的時間，用 start＋總長算回當天的分鐘數
  const hi = lo + r.totalMinutes
  const nowMin = toMin(now)
  if (nowMin <= lo) return r.freeMinutes
  if (nowMin >= hi) return 0
  return dayRhythm([...events, { start: r.start, end: now }], wake, sleep).freeMinutes
}

export type GreetingKey ='morning' | 'afternoon' | 'evening' | 'night'
export function greetingKey(hour: number): GreetingKey {
  if (hour >= 5 && hour < 11) return 'morning'
  if (hour >= 11 && hour < 17) return 'afternoon'
  if (hour >= 17 && hour < 22) return 'evening'
  return 'night'
}

/**
 * 某天佔用的時段（給節奏計算）：跨日（含跨午夜）的行程只算這一天的那一段，
 * 第一天算到 24:00、最後一天從 00:00 開始、中間整天；整天行程不算時數（跟原本一樣）。
 */
export const busyTimesOnDay = (items: readonly Spanning[], iso: string) =>
  items.flatMap((x) => (coversDay(x, iso) ? [busyTimesOn(x, iso) ?? { start: '', end: '' }] : [])).sort((a, b) => a.start.localeCompare(b.start))

/** 分鐘轉成「1.5」這種小時數字串 */
export const hours = (min: number) => String(Math.round((min / 60) * 10) / 10)
