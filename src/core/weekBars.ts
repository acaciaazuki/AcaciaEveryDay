import { addDays } from './date'
import type { CalendarEvent } from './schema'
import type { AgendaItem } from './shoppingAgenda'
import { lastDayOf, type SpanPos } from './span'

/**
 * 月曆的跨日橫條：跨好幾天的行程在每一週畫成一條連續的橫條，標題只出現一次，
 * 不再每天各放一個標籤。
 *
 * - 一週一列：行程跨到下一週時，下一週的第一天再畫一段（標題再出現一次）
 * - 同一週有好幾條時依序排到不重疊的「軌道」（lane），越早開始、越長的排越上面
 * - 軌道超過可以顯示的列數時，那幾天改由「還有 X 個」帶過（hiddenAt）
 * - 不到 24 小時的跨午夜行程（例如 21:30–00:30 的聚餐）不畫橫條，
 *   只在開始那天放一般標籤、顯示「21:30–00:30」（見 isShortOvernight）
 */

export interface WeekBar {
  event: CalendarEvent
  /** 這一週裡從第幾欄到第幾欄（0 是星期日） */
  c1: number
  c2: number
  lane: number
  /** 這一段的第一天（點橫條時當作這一期的日期） */
  firstISO: string
  /** 這一段包含整個行程真正的第一天／最後一天（決定圓角與是否顯示開始時間） */
  startsHere: boolean
  endsHere: boolean
}

export interface WeekLayout {
  bars: WeekBar[]
  /** 每一欄要在最上面空出幾列給橫條 */
  reserved: number[]
  /** 每一欄有幾條橫條因為放不下沒有畫出來 */
  hiddenAt: number[]
  /** 已經畫成橫條、格子裡不必再列出的行程 id */
  inBar: Set<string>
}

/** 不到 24 小時的跨午夜行程：有時間、隔天結束、結束時間早於開始時間 */
export function isShortOvernight(e: Pick<CalendarEvent, 'dateISO' | 'endDateISO' | 'start' | 'end'>): boolean {
  return !!e.start && !!e.end && lastDayOf(e) === addDays(e.dateISO, 1) && e.end < e.start
}

/** 要畫成橫條的：跨日（含跨午夜）的個人行程，但不含不到 24 小時的跨午夜行程 */
const barEvent = (it: AgendaItem): CalendarEvent | null =>
  it.kind === 'event' && it.span.pos !== 'single' && !isShortOvernight(it.event) ? it.event : null

/**
 * 排好一週（7 格，月初月底不在本月的格子是 null）的橫條。
 * maxLanes：最多畫幾條軌道（通常是格子放得下的列數減一，留一列給「還有 X 個」）。
 */
export function layoutWeek(week: readonly (string | null)[], agenda: ReadonlyMap<string, readonly AgendaItem[]>, maxLanes: number): WeekLayout {
  type Run = { event: CalendarEvent; c1: number; c2: number; order: number; first: SpanPos; last: SpanPos }
  const runs: Run[] = []
  const open = new Map<string, Run>()
  let order = 0
  week.forEach((iso, col) => {
    const here = new Set<string>()
    for (const it of (iso && agenda.get(iso)) || []) {
      const e = barEvent(it)
      if (!e || it.kind !== 'event' || here.has(e.id)) continue
      here.add(e.id)
      const run = open.get(e.id)
      // 前一欄也有同一個行程就接下去，否則開新的一段
      // （重複的跨日行程：上一期在這一天結束、下一期緊接著開始時，也要分成兩段）
      if (run && run.c2 === col - 1 && run.last !== 'end' && it.span.pos !== 'start') {
        run.c2 = col
        run.last = it.span.pos
      } else {
        const r = { event: e, c1: col, c2: col, order: order++, first: it.span.pos, last: it.span.pos }
        runs.push(r)
        open.set(e.id, r)
      }
    }
  })
  // 越早開始越上面；同一天開始的，越長的越上面；其餘照當天的順序（置頂與手動排序）
  runs.sort((a, b) => a.c1 - b.c1 || b.c2 - b.c1 - (a.c2 - a.c1) || a.order - b.order)

  const used: boolean[][] = []
  const bars: WeekBar[] = []
  const reserved = Array<number>(week.length).fill(0)
  const hiddenAt = Array<number>(week.length).fill(0)
  for (const r of runs) {
    let lane = 0
    while (used[lane]?.slice(r.c1, r.c2 + 1).some(Boolean)) lane++
    if (lane >= maxLanes) {
      for (let c = r.c1; c <= r.c2; c++) hiddenAt[c]!++
      continue
    }
    const row = (used[lane] ??= [])
    for (let c = r.c1; c <= r.c2; c++) {
      row[c] = true
      reserved[c] = Math.max(reserved[c]!, lane + 1)
    }
    bars.push({ event: r.event, c1: r.c1, c2: r.c2, lane, firstISO: week[r.c1]!, startsHere: r.first === 'start', endsHere: r.last === 'end' })
  }
  return { bars, reserved, hiddenAt, inBar: new Set(runs.map((r) => r.event.id)) }
}
