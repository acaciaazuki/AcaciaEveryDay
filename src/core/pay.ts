import { addDays, daysBetween, toLocalISO } from './date'
import type { CalendarEvent, HolidaySet, PaySetting, Settings } from './schema'
import { coversDay, lastDayOf } from './span'
import { busyPeriodsOf, isOvernightBlock } from './today'
import { weekdayOf } from './weekDays'

/**
 * 本月薪水累積（純函式）。只是依時間估算「到現在賺了多少」，不是薪資單：不含加班費、假日加倍、勞健保扣款。
 * - 月薪・整個月：月薪 × 這個月已經過的時間比例
 * - 月薪・只在上班時間：月薪 × 已上班時間／本月全部上班時間
 * - 時薪：時薪 × 已上班時數（每班扣掉不計薪的休息時間，依比例分攤在整班裡）
 * 上班時間來自固定時段（國定假日當作放假）或行事曆上標記為班次的行程；重疊的部分只算一次。
 */

/** 一段上班時間（毫秒） */
type Interval = [number, number]

export interface PayInput {
  pay: PaySetting
  settings: Pick<Settings, 'busyPeriods' | 'workHours'>
  events: readonly CalendarEvent[]
  /** 放假日（YYYY-MM-DD），固定時段這幾天不算上班 */
  daysOff: ReadonlySet<string>
  now: Date
}

export interface PaySummary {
  /** 到現在賺到的金額 */
  earned: number
  /** 這個月預計總額 */
  expected: number
  /** 已上班的計薪分鐘數 */
  doneMinutes: number
  /** 本月排定的計薪分鐘數 */
  totalMinutes: number
  /** 0–1 */
  progress: number
  /** 現在是不是在累積 */
  working: boolean
  /** 這個月有沒有任何上班時間（月薪・整個月不需要，固定為 true） */
  scheduled: boolean
}

const at = (iso: string, hhmm: string) => new Date(`${iso}T${hhmm}:00`).getTime()

/** 這份薪水設定需不需要上班時間（月薪整個月累積的不需要） */
export const needsSchedule = (pay: Pick<PaySetting, 'type' | 'accrual'>) => pay.type === 'hourly' || pay.accrual === 'work'

/** 上班時間是不是看行事曆上標記的班次（行程表單據此顯示「上班班次」開關） */
export const usesShiftEvents = (pay: PaySetting | undefined) => !!pay && pay.source === 'events' && needsSchedule(pay)

/** 匯入的假日裡，指定國家的放假日（補班日不算放假） */
export function daysOffOf(holidays: readonly HolidaySet[], country: string): Set<string> {
  return new Set(holidays.filter((s) => s.country === country).flatMap((s) => s.days.filter((d) => !d.work).map((d) => d.date)))
}

/** 固定時段在 [fromISO, toISO] 開始的上班時間 */
function periodIntervals({ pay, settings, daysOff }: PayInput, fromISO: string, toISO: string): Interval[] {
  const selected = new Set(pay.periodIds)
  const periods = busyPeriodsOf(settings).filter((p) => p.enabled && selected.has(p.id) && p.start && p.end)
  const out: Interval[] = []
  for (let d = fromISO; d <= toISO; d = addDays(d, 1)) {
    if (daysOff.has(d)) continue
    const weekday = weekdayOf(d)
    for (const p of periods) {
      if (!p.days.includes(weekday)) continue
      const overnight = isOvernightBlock({ start: p.start!, end: p.end! })
      out.push([at(d, p.start!), at(overnight ? addDays(d, 1) : d, p.end!)])
    }
  }
  return out
}

/** 行事曆上標記為班次、在 [fromISO, toISO] 開始的行程（含重複、略過日期與跨日） */
function eventIntervals({ events }: PayInput, fromISO: string, toISO: string): Interval[] {
  const out: Interval[] = []
  for (const e of events) {
    if (!e.shift || e.deletedAt !== undefined || !e.start || !e.end || !e.dateISO || e.dateISO > toISO) continue
    const duration = daysBetween(e.dateISO, lastDayOf(e))
    const repeats = !!e.recurrence && e.recurrence !== 'none'
    // 單次行程直接看開始日；重複行程逐日找每一期的開始日
    const starts: string[] = []
    if (!repeats) {
      if (e.dateISO >= fromISO && coversDay(e, e.dateISO)) starts.push(e.dateISO)
    } else {
      for (let d = fromISO > e.dateISO ? fromISO : e.dateISO; d <= toISO; d = addDays(d, 1)) {
        // 用單日版本判斷「這天是不是某一期的開始」，跨日的前一期延續過來才不會重複算
        if (coversDay({ ...e, endDateISO: '' }, d)) starts.push(d)
      }
    }
    for (const s of starts) out.push([at(s, e.start), at(addDays(s, duration), e.end)])
  }
  return out
}

/** 排序並合併重疊的時段（剛好相接的維持兩段，各自扣休息時間） */
function mergeOverlaps(list: Interval[]): Interval[] {
  const sorted = list.filter(([a, b]) => b > a).sort((x, y) => x[0] - y[0])
  const out: Interval[] = []
  for (const [a, b] of sorted) {
    const last = out[out.length - 1]
    if (last && a < last[1]) last[1] = Math.max(last[1], b)
    else out.push([a, b])
  }
  return out
}

export function paySummary(input: PayInput): PaySummary {
  const { pay, now } = input
  const y = now.getFullYear()
  const m = now.getMonth()
  const first = new Date(y, m, 1).getTime()
  const next = new Date(y, m + 1, 1).getTime()
  const t = now.getTime()

  if (!needsSchedule(pay)) {
    const progress = (t - first) / (next - first)
    return { earned: pay.amount * progress, expected: pay.amount, doneMinutes: 0, totalMinutes: 0, progress, working: true, scheduled: true }
  }

  const firstISO = toLocalISO(new Date(first))
  const lastISO = toLocalISO(new Date(y, m + 1, 0))
  // 從前幾天開始找，上個月跨到這個月的班次才不會漏掉
  const fromISO = addDays(firstISO, -7)
  const raw = pay.source === 'events' ? eventIntervals(input, fromISO, lastISO) : periodIntervals(input, fromISO, lastISO)
  const breakMs = pay.type === 'hourly' ? pay.breakMinutes * 60_000 : 0

  let total = 0
  let done = 0
  let working = false
  // 有班次就算「有上班時間」，即使整班都是休息時間（計薪分鐘為 0）
  let scheduled = false
  for (const [a, b] of mergeOverlaps(raw)) {
    const from = Math.max(a, first)
    const to = Math.min(b, next)
    if (to <= from) continue
    scheduled = true
    const paid = Math.max(0, b - a - breakMs) / (b - a)
    total += (to - from) * paid
    done += Math.min(Math.max(t - from, 0), to - from) * paid
    if (t >= from && t < to) working = true
  }

  const progress = total ? done / total : 0
  const expected = pay.type === 'hourly' ? (pay.amount * total) / 3_600_000 : total ? pay.amount : 0
  const earned = pay.type === 'hourly' ? (pay.amount * done) / 3_600_000 : pay.amount * progress
  return { earned, expected, doneMinutes: done / 60_000, totalMinutes: total / 60_000, progress, working, scheduled }
}
