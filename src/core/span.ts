import { addDays } from './date'
import type { EventRecurrence } from './schema'
import { formatTime, formatTimeRange } from './time'
import { weekdayOf } from './weekDays'

/**
 * 跨日與跨午夜的行程（含重複週期）。
 *
 * 資料：dateISO 是開始日、endDateISO 是結束日（空字串或沒有表示同一天）；
 * start 是開始日的開始時間、end 是結束日的結束時間；兩個都空是整天。
 * 例如大夜班 12/10 22:30 → 12/11 02:00 存成 dateISO 12/10、endDateISO 12/11、start 22:30、end 02:00。
 *
 * 畫面上每一天顯示「這一天的那一段」（DaySpan）：
 * - single：同一天的行程，時間照原樣
 * - start：第一天，從開始時間到午夜
 * - middle：中間的日子，整天
 * - end：最後一天，從午夜到結束時間
 */
export type SpanPos = 'single' | 'start' | 'middle' | 'end'
export interface DaySpan {
  pos: SpanPos
  /** 這一天這段的開始／結束時間；空字串表示從午夜開始或到午夜結束（整天行程兩個都空） */
  start: string
  end: string
  /** 整個行程是整天行程（沒有時間） */
  allDay: boolean
}

export interface Spanning {
  dateISO: string
  endDateISO?: string
  start: string
  end: string
  recurrence?: EventRecurrence
  /** 每週重複時在哪幾天（見 core/weekDays.ts） */
  weekDays?: readonly number[]
  excludedDates?: readonly string[]
  /** 重複行程的結束日：最後一期最晚在這一天開始 */
  untilISO?: string
}

/** 最後一天：結束日比開始日晚才算跨日 */
export const lastDayOf = (x: Pick<Spanning, 'dateISO' | 'endDateISO'>) => (x.endDateISO && x.endDateISO > x.dateISO ? x.endDateISO : x.dateISO)

export const isMultiDay = (x: Pick<Spanning, 'dateISO' | 'endDateISO'>) => lastDayOf(x) !== x.dateISO

const parseYMD = (iso: string): [number, number, number] => [+iso.slice(0, 4), +iso.slice(5, 7), +iso.slice(8, 10)]

const utcDayNumber = (iso: string) => {
  const [y, m, d] = parseYMD(iso)
  return Math.floor(Date.UTC(y, m - 1, d) / 86_400_000)
}

const daysInMonth = (y: number, m: number) => new Date(y, m, 0).getDate()

/** 判斷某天 candidateISO 是否為重複行程的一期開始日 */
export function matchesEventRecurrence(baseISO: string, candidateISO: string, recurrence: EventRecurrence | undefined, weekDays?: readonly number[]): boolean {
  if (!baseISO || candidateISO < baseISO) return false
  if (candidateISO === baseISO) return true
  if (!recurrence || recurrence === 'none') return false
  if (recurrence === 'daily') return true
  if (recurrence === 'weekly') {
    // 指定了星期幾（例如平日）：那幾天都算；沒指定時跟開始日同一天
    if (weekDays?.length) return weekDays.includes(weekdayOf(candidateISO))
    return (utcDayNumber(candidateISO) - utcDayNumber(baseISO)) % 7 === 0
  }
  const [by, bm, bd] = parseYMD(baseISO)
  const [cy, cm, cd] = parseYMD(candidateISO)
  if (recurrence === 'monthly') {
    return (cy - by) * 12 + (cm - bm) > 0 && cd === Math.min(bd, daysInMonth(cy, cm))
  }
  return cy > by && cm === bm && cd === Math.min(bd, daysInMonth(cy, cm))
}

type Window = { startISO: string; endISO: string }

/**
 * 找出涵蓋 iso 那一天的各期行程區間 [startISO, endISO]，依開始日由晚到早（第一個就是原本的「那一期」）。
 * all 為 false 時找到第一期就停；重複的跨日行程（例如每天 22:00 → 隔天 06:00）同一天可能同時有
 * 「前一期延續過來」與「這一期開始」兩期，all 為 true 時都會列出。略過日期的規則跟原本一樣。
 */
function windowsOn(x: Pick<Spanning, 'dateISO' | 'endDateISO' | 'recurrence' | 'weekDays' | 'excludedDates' | 'untilISO'>, iso: string, all: boolean): Window[] {
  if (!x.dateISO || iso < x.dateISO) return []
  const excluded = x.excludedDates?.length ? new Set(x.excludedDates) : null
  const last = lastDayOf(x)
  if (!x.recurrence || x.recurrence === 'none') {
    if (excluded && (excluded.has(iso) || excluded.has(x.dateISO))) return []
    return iso <= last ? [{ startISO: x.dateISO, endISO: last }] : []
  }
  const out: Window[] = []
  const durationDays = Math.max(0, Math.min(366, utcDayNumber(last) - utcDayNumber(x.dateISO)))
  for (let offset = 0; offset <= durationDays; offset++) {
    const candidate = offset === 0 ? iso : addDays(iso, -offset)
    if (candidate < x.dateISO) break
    // 系列已經結束：之後不再有新的一期（結束日早於開始日的壞資料當作沒設定）
    if (x.untilISO && x.untilISO >= x.dateISO && candidate > x.untilISO) continue
    if (matchesEventRecurrence(x.dateISO, candidate, x.recurrence, x.weekDays)) {
      if (excluded && (excluded.has(candidate) || excluded.has(iso))) continue
      out.push({ startISO: candidate, endISO: durationDays === 0 ? candidate : addDays(candidate, durationDays) })
      if (!all) break
    }
  }
  return out
}

/** 找出涵蓋 iso 那一天的那一期行程區間 [startISO, endISO]；沒有涵蓋（或該期已請假略過）時回傳 null */
const activeWindowOn = (x: Pick<Spanning, 'dateISO' | 'endDateISO' | 'recurrence' | 'weekDays' | 'excludedDates' | 'untilISO'>, iso: string): Window | null =>
  windowsOn(x, iso, false)[0] ?? null

/** 涵蓋 iso 那一天的那一期是從哪天開始的；沒有涵蓋時回傳 null */
export const occurrenceStartOn = (x: Parameters<typeof activeWindowOn>[0], iso: string): string | null => activeWindowOn(x, iso)?.startISO ?? null

/** 這個行程有沒有涵蓋某一天（支援單次、跨日、重複週期與單次略過日期） */
export const coversDay = (x: Pick<Spanning, 'dateISO' | 'endDateISO' | 'recurrence' | 'weekDays' | 'excludedDates' | 'untilISO'>, iso: string) => activeWindowOn(x, iso) !== null

/**
 * 跨日行程在某一天是「第幾天／共幾天」（今天頁的跨日橫條用）。同一天的行程或那天沒有涵蓋時回傳 null。
 * 重複的跨日行程以涵蓋這一天的那一期計算。
 */
export function spanDayIndex(x: Pick<Spanning, 'dateISO' | 'endDateISO' | 'recurrence' | 'weekDays' | 'excludedDates' | 'untilISO'>, iso: string): { day: number; total: number } | null {
  const win = activeWindowOn(x, iso)
  if (!win || win.endISO === win.startISO) return null
  return { day: utcDayNumber(iso) - utcDayNumber(win.startISO) + 1, total: utcDayNumber(win.endISO) - utcDayNumber(win.startISO) + 1 }
}

const spanOfWindow = (x: Spanning, iso: string, win: Window): DaySpan => {
  const allDay = !x.start && !x.end
  if (win.endISO === win.startISO) return { pos: 'single', start: x.start, end: x.end, allDay }
  if (iso <= win.startISO) return { pos: 'start', start: x.start, end: '', allDay }
  if (iso >= win.endISO) return { pos: 'end', start: '', end: x.end, allDay }
  return { pos: 'middle', start: '', end: '', allDay }
}

/** 某一天要顯示的那一段 */
export function spanOn(x: Spanning, iso: string): DaySpan {
  return spanOfWindow(x, iso, activeWindowOn(x, iso) ?? { startISO: x.dateISO, endISO: lastDayOf(x) })
}

/**
 * 某一天要顯示的所有段落（今天頁時間軸用）：通常只有一段，跟 spanOn 相同；
 * 重複的跨午夜行程在同一天會有兩段：前一期延續過來的那段（pos 'end' 或 'middle'）排在前面，
 * 這一期開始的那段排在後面。primary 標出跟 spanOn 相同的那一段（id 不變，月曆與當天排序沿用）。
 */
export function spansOn(x: Spanning, iso: string): { span: DaySpan; startISO: string; primary: boolean }[] {
  const wins = windowsOn(x, iso, true)
  return wins
    .map((win, i) => ({ span: spanOfWindow(x, iso, win), startISO: win.startISO, primary: i === 0 }))
    .reverse()
}

/**
 * 這一段實際佔用的時間（給「今天的節奏」計算佔用時數）：從午夜開始是 00:00、到午夜是 24:00。
 * 整天行程回傳 null（跟原本一樣不算進時數）。
 */
export function busyTimesOn(x: Spanning, iso: string): { start: string; end: string } | null {
  const s = spanOn(x, iso)
  if (s.allDay) return null
  if (s.pos === 'single') return { start: s.start, end: s.end }
  return { start: s.start || '00:00', end: s.end || '24:00' }
}

/**
 * 這一段的時間文字（月曆標籤、清單）：
 * single「09:00–10:00」；start「22:30 →」；end「→ 02:00」；middle 與整天回傳空字串（由畫面顯示「整天」或只顯示標題）。
 */
export function spanTimeText(s: DaySpan): string {
  if (s.allDay) return ''
  if (s.pos === 'single') return formatTimeRange(s.start, s.end)
  if (s.pos === 'start') return s.start ? `${formatTime(s.start)} →` : ''
  if (s.pos === 'end') return s.end ? `→ ${formatTime(s.end)}` : ''
  return ''
}

/** 完整的起訖文字（詳細資料、清單第二行）：跨日時「12/10 22:30 – 12/11 02:00」；同一天就是時間區間 */
export function rangeText(x: Spanning, md: (iso: string) => string): string {
  if (!isMultiDay(x)) return formatTimeRange(x.start, x.end)
  const from = [md(x.dateISO), x.start && formatTime(x.start)].filter(Boolean).join(' ')
  const to = [md(lastDayOf(x)), x.end && formatTime(x.end)].filter(Boolean).join(' ')
  return `${from} – ${to}`
}

// ---------- 行程表單 ----------

/** 開始日期改了：結束日期跟著平移，保持原本的天數（同一天的行程仍是同一天） */
export function shiftEndDate(oldStart: string, newStart: string, endDateISO: string): string {
  if (!endDateISO || endDateISO <= oldStart || !oldStart || !newStart) return ''
  const days = Math.round((Date.parse(`${endDateISO}T00:00Z`) - Date.parse(`${oldStart}T00:00Z`)) / 86_400_000)
  return addDays(newStart, days)
}

export type EndCheck =
  /** 可以儲存；endDateISO 是要存的值（同一天存空字串），overnight 表示自動推到隔天 */
  | { ok: true; endDateISO: string; overnight: boolean }
  | { ok: false; error: 'endBeforeStart' }

/**
 * 儲存前檢查結束日期與時間：
 * - 結束日期早於開始日期：不能存
 * - 同一天、結束時間早於開始時間（例如 22:30～02:00）：視為跨過午夜，結束日期自動改成隔天
 * - 跨日的行程：只要「結束日期＋時間」晚於「開始日期＋時間」就可以
 * - 同一天、結束時間等於開始時間：不能存（長度是零）
 */
export function checkEnd(x: { dateISO: string; endDateISO: string; start: string; end: string }): EndCheck {
  const endDate = x.endDateISO || x.dateISO
  if (endDate < x.dateISO) return { ok: false, error: 'endBeforeStart' }
  const allDay = !x.start && !x.end
  if (allDay || !x.start || !x.end) return { ok: true, endDateISO: endDate > x.dateISO ? endDate : '', overnight: false }
  if (endDate === x.dateISO) {
    if (x.end > x.start) return { ok: true, endDateISO: '', overnight: false }
    if (x.end < x.start) return { ok: true, endDateISO: addDays(x.dateISO, 1), overnight: true }
    return { ok: false, error: 'endBeforeStart' }
  }
  return { ok: true, endDateISO: endDate, overnight: false }
}
