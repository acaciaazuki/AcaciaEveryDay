import type { BusyPeriod, CalendarEvent, Settings, Task } from './schema'
import { addDays, daysBetween, toLocalISO } from './date'
import { weekdayOf } from './weekDays'
import { busyTimesOn, coversDay, lastDayOf, spansOn, type Spanning } from './span'
import { scheduledTasksOn } from './tasks'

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

/** 跨過午夜的固定時段（結束早於開始，例如大夜班 22:00–06:00）：從開始延續到隔天的結束時間 */
export const isOvernightBlock = (b: Pick<BusyBlock, 'start' | 'end'>) => b.end < b.start

/**
 * 前一天開始、跨過午夜延續到這一天的固定時段（這一天 00:00 到結束時間那一段）。
 * 依前一天的星期判斷有沒有生效，例如週五 22:00–06:00 的大夜班，週六凌晨會有 00:00–06:00 這段。
 */
export function busyCarryOn(settings: Pick<Settings, 'busyPeriods' | 'workHours'>, iso: string): BusyBlock[] {
  const prevDay = (weekdayOf(iso) + 6) % 7
  return busyPeriodsOf(settings)
    .flatMap((p) => (p.enabled && p.days.includes(prevDay) && p.start && p.end && p.end < p.start ? [{ id: p.id, name: p.name, start: '00:00', end: p.end }] : []))
    .sort((a, b) => a.end.localeCompare(b.end))
}

/**
 * 某一天實際被固定時段佔用的時間（給「留給自己的空檔」扣除用，都在這一天 00:00–24:00 之內）：
 * 這一天開始的時段（跨午夜的算到 24:00），加上前一天跨午夜延續過來的那段
 */
export const busyBlocksWithin = (settings: Pick<Settings, 'busyPeriods' | 'workHours'>, iso: string): { start: string; end: string }[] => [
  ...busyCarryOn(settings, iso).map(({ start, end }) => ({ start, end })),
  ...busyBlocksOn(settings, iso).map((b) => ({ start: b.start, end: isOvernightBlock(b) ? '24:00' : b.end })),
]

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

// ---------- 以「清醒區間」為一天的自由時間（跨午夜行程依實際起訖計算） ----------
//
// 所有時間都換成「從某一天 00:00 起算的分鐘數」：前一天是負數、隔天凌晨超過 1440。
// 一天的範圍是起床到就寢（就寢在隔天凌晨時延伸到隔天），只有這一天開始的行程可以把區間撐開；
// 前一天延續過來的行程不會把今天往前撐到 00:00，前後兩天的區間也不會重疊，同一分鐘只算在一天裡。

type RhythmSettings = Pick<Settings, 'rhythm' | 'busyPeriods' | 'workHours'>

export interface DayTimeInput {
  events: readonly Spanning[]
  tasks: readonly Task[]
  settings: RhythmSettings
}

/** 一段佔用時間（分鐘數，以某一天 00:00 為 0） */
type Span = readonly [number, number]

const DAY = 24 * 60

/** 這一天的起床、就寢（分鐘數；就寢在隔天凌晨時超過 1440） */
function baseWindow(settings: RhythmSettings, iso: string): Span {
  const { wake, sleep } = rhythmOn(settings, iso)
  const lo = toMin(wake)
  return [lo, lo + rhythmLength(wake, sleep)]
}

/**
 * 涵蓋 iso 那一天的每一期有時間的行程，換成 iso 的分鐘數；own 表示這一期是 iso 這天開始的。
 * 整天、只有開始或結束時間、或結束不晚於開始的資料都略過（跟原本一樣不算時數）。
 */
function eventSpansAround(events: readonly Spanning[], iso: string): { span: Span; own: boolean }[] {
  const out: { span: Span; own: boolean }[] = []
  for (const e of events) {
    if (!e.start || !e.end || !e.dateISO || e.dateISO > iso) continue
    const duration = Math.max(0, daysBetween(e.dateISO, lastDayOf(e)))
    for (const { startISO } of spansOn(e, iso)) {
      const a = daysBetween(iso, startISO) * DAY + toMin(e.start)
      const b = (daysBetween(iso, startISO) + duration) * DAY + toMin(e.end)
      if (b > a) out.push({ span: [a, b], own: startISO === iso })
    }
  }
  return out
}

/** 這一天開始的固定時段（d 的分鐘數）；跨午夜的時段延續到隔天，結尾超過 1440 */
function blockSpans(settings: RhythmSettings, d: string): Span[] {
  return busyBlocksOn(settings, d).map((b): Span => [toMin(b.start), toMin(b.end) + (isOvernightBlock(b) ? DAY : 0)])
}

/** 這一天開始、會撐開區間的時段：這天開始的行程、排了時間的待辦、生效的固定時段 */
function ownSpans(input: DayTimeInput, iso: string): Span[] {
  return [
    ...eventSpansAround(input.events, iso).flatMap((x) => (x.own ? [x.span] : [])),
    ...scheduledTasksOn(input.tasks, iso).map(({ start, end }): Span => [toMin(start), toMin(end)]),
    ...blockSpans(input.settings, iso),
  ].filter(([a, b]) => b > a)
}

/**
 * 只依這一天自己的作息與行程撐開、還沒跟前後兩天比較的區間：
 * - 往前：這一天開始、早於起床的時段（但不算落在前一晚作息裡的，例如就寢 01:00 時 00:30 的行程屬於前一晚）
 * - 往後：這一天開始、晚於就寢的時段，以及在作息裡開始、拖過就寢的任何時段（例如就寢 01:00 時 00:30–01:30 的行程）
 */
function stretched(input: DayTimeInput, iso: string): Span {
  const [lo0, hi0] = baseWindow(input.settings, iso)
  const prevSleep = Math.max(0, baseWindow(input.settings, addDays(iso, -1))[1] - DAY)
  const own = ownSpans(input, iso)
  const early = own.flatMap(([a]) => (a >= prevSleep ? [a] : []))
  const overrun = busySpans(input, iso).flatMap(([a, b]) => (a >= lo0 && a < hi0 ? [b] : []))
  return [Math.max(0, Math.min(lo0, ...early)), Math.max(hi0, ...own.map(([, b]) => b), ...overrun)]
}

/**
 * 某一天的清醒區間 [lo, hi]（iso 的分鐘數）：
 * - 起床到就寢；這一天開始的行程早於起床或晚於就寢時撐開（可以跨過午夜）
 * - 不早於前一天區間的結尾、不晚於隔天的起床時間，總長不超過 24 小時
 */
export function dayWindow(input: DayTimeInput, iso: string): { lo: number; hi: number; extended: boolean } {
  const [lo0, hi0] = baseWindow(input.settings, iso)
  const [sLo, sHi] = stretched(input, iso)
  const prevISO = addDays(iso, -1)
  const [, prevHi] = stretched(input, prevISO)
  const prevEnd = Math.min(prevHi, DAY + baseWindow(input.settings, iso)[0]) - DAY
  const lo = Math.max(sLo, prevEnd)
  const nextWake = DAY + baseWindow(input.settings, addDays(iso, 1))[0]
  const hi = Math.max(lo, Math.min(sHi, nextWake, lo + DAY))
  return { lo, hi, extended: lo !== lo0 || hi !== hi0 }
}

/** [from, to] 之間被佔用的分鐘數（重疊只算一次） */
function busyBetween(spans: readonly Span[], from: number, to: number): number {
  const clipped = spans
    .map(([a, b]): Span => [Math.max(a, from), Math.min(b, to)])
    .filter(([a, b]) => b > a)
    .sort((x, y) => x[0] - y[0])
  let busy = 0
  let curA = 0
  let curB = -Infinity
  for (const [a, b] of clipped) {
    if (a > curB) {
      if (curB > curA) busy += curB - curA
      curA = a
      curB = b
    } else curB = Math.max(curB, b)
  }
  if (curB > curA) busy += curB - curA
  return busy
}

/** 可能落在 iso 清醒區間裡的所有佔用時段：這天與隔天的行程（含前一天延續過來的）、待辦、固定時段（含前一天跨午夜延續過來的） */
function busySpans(input: DayTimeInput, iso: string): Span[] {
  const next = addDays(iso, 1)
  const shift = ([a, b]: Span, by: number): Span => [a + by, b + by]
  const fixed = (d: string): Span[] => [
    ...scheduledTasksOn(input.tasks, d).map(({ start, end }): Span => [toMin(start), toMin(end)]),
    ...blockSpans(input.settings, d),
  ]
  const events = eventSpansAround(input.events, iso).map((x) => x.span)
  // 隔天開始的行程（就寢在隔天凌晨時可能落在今天的區間裡）；跨過午夜的那幾期已經在上面
  const nextEvents = eventSpansAround(input.events, next).flatMap((x) => (x.own ? [shift(x.span, DAY)] : []))
  // 前一天開始、跨午夜延續到今天的固定時段（例如昨晚 22:00–06:00 的大夜班）
  const prevBlocks = blockSpans(input.settings, addDays(iso, -1)).flatMap((x) => (x[1] > DAY ? [shift(x, -DAY)] : []))
  return [...events, ...nextEvents, ...prevBlocks, ...fixed(iso), ...fixed(next).map((x) => shift(x, DAY))]
}

/**
 * 某一天的節奏與自由時間（取代頁面上自己組 busy 再呼叫 dayRhythm 的做法）。
 * nowMin 是「現在」換成 iso 的分鐘數（看今天時才傳）：remainingMinutes 只算從現在到區間結尾。
 * 沒有跨日行程、就寢在午夜之前時，結果跟 dayRhythm 相同。
 */
export function dayTime(input: DayTimeInput, iso: string, nowMin?: number) {
  const { lo, hi, extended } = dayWindow(input, iso)
  const spans = busySpans(input, iso)
  const busy = busyBetween(spans, lo, hi)
  const total = hi - lo
  const free = Math.max(total - busy, 0)
  let remaining = free
  if (nowMin !== undefined) {
    const from = Math.min(Math.max(lo, nowMin), hi)
    remaining = Math.max(hi - from - busyBetween(spans, from, hi), 0)
  }
  return { busyMinutes: busy, freeMinutes: free, totalMinutes: total, remainingMinutes: remaining, start: fromMin(lo), end: fromMin(hi), extended, lo, hi }
}

/**
 * 「今天」是哪一天：就寢在隔天凌晨（例如 01:00）時，到就寢時間之前都還算前一天。
 * 回傳日期與「現在」換成那一天的分鐘數（還算前一天時會超過 1440）。只看作息，不看行程。
 */
export function logicalToday(now: Date, settings: RhythmSettings): { iso: string; nowMin: number } {
  const iso = toLocalISO(now)
  const nowMin = now.getHours() * 60 + now.getMinutes()
  const prev = addDays(iso, -1)
  const prevSleep = Math.min(baseWindow(settings, prev)[1], DAY + baseWindow(settings, iso)[0])
  return nowMin + DAY < prevSleep ? { iso: prev, nowMin: nowMin + DAY } : { iso, nowMin }
}
