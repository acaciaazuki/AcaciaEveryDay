import type { Archive, CalendarEvent, Expense } from './schema'
import { coversDay, spanOn, spansOn, type DaySpan } from './span'
import { dayPartRank } from './expenses'

/**
 * 購物記帳 → 行事曆的單向唯讀連動。
 *
 * 行事曆不另存一份行程副本：每次畫面計算某天的行程時，才把記帳（含已歸檔的）
 * 依日期與時間映射進來。記帳本是唯一的資料來源，在購物清單修改或刪除後，
 * 行事曆下次算出來的清單自然就跟著變，不會有兩份資料脫鉤。
 */
export interface ShoppingEntry {
  /** 記帳 id，跟購物清單同一個，前往編輯時用 ?open=<id> */
  id: string
  expense: Expense
  /** 已收進年度記帳本：一樣顯示，但只能查看 */
  archived: boolean
}

/**
 * 行事曆上的一列：一般行程或連動的購物記帳。
 * span：跨日（含跨午夜）的行程在這一天顯示的那一段（見 core/span.ts）；start 是這一段的開始時間，用來排序。
 */
export type AgendaItem = { kind: 'event'; id: string; start: string; span: DaySpan; event: CalendarEvent; segStartISO?: string } | { kind: 'shopping'; id: string; start: string; entry: ShoppingEntry }

/** 目前的購物清單加上所有歸檔裡的記帳；沒有日期的記帳無法放進行事曆，略過 */
export function shoppingEntries(shopping: Expense[], archives: Archive[]): ShoppingEntry[] {
  const out: ShoppingEntry[] = []
  for (const e of shopping) if (e.date) out.push({ id: e.id, expense: e, archived: false })
  for (const a of archives) for (const e of a.expenses) if (e.date) out.push({ id: e.id, expense: e, archived: true })
  return out
}

/** 依日期分組，月曆一次要查 30 多天，先建索引比每格都掃一次快 */
export function indexByDate(entries: ShoppingEntry[]): Map<string, ShoppingEntry[]> {
  const map = new Map<string, ShoppingEntry[]>()
  for (const x of entries) {
    const list = map.get(x.expense.date)
    if (list) list.push(x)
    else map.set(x.expense.date, [x])
  }
  return map
}

const RANK = { event: 0, shopping: 1 } as const
const rank = (i: AgendaItem) => RANK[i.kind]
// 跨日行程排在最前面、依開始日排：月曆上相鄰幾天的橫條才會盡量在同一列接起來
const multi = (i: AgendaItem) => (i.kind === 'event' && i.span.pos !== 'single' ? 0 : 1)
const firstDay = (i: AgendaItem) => (i.kind === 'event' ? i.event.dateISO : '')
// 同一時間的兩筆記帳（例如都沒填時間）依「上班 → 一般 → 下班」排，避免下班的計程車排在上班前面
const part = (i: AgendaItem) => (i.kind === 'shopping' ? dayPartRank(i.entry.expense.title) : 1)
// 同一個重複跨午夜行程在同一天的兩段：前一期延續過來的那段排在這一期開始的那段前面
const POS_RANK = { end: 0, middle: 1, start: 2, single: 3 } as const
const sameEventPos = (a: AgendaItem, b: AgendaItem) =>
  a.kind === 'event' && b.kind === 'event' && a.event.id === b.event.id ? POS_RANK[a.span.pos] - POS_RANK[b.span.pos] : 0
const sortAgenda = (items: AgendaItem[]) =>
  items.sort(
    (a, b) =>
      multi(a) - multi(b) ||
      (multi(a) === 0 ? firstDay(a).localeCompare(firstDay(b)) || sameEventPos(a, b) || a.id.localeCompare(b.id) : 0) ||
      a.start.localeCompare(b.start) ||
      rank(a) - rank(b) ||
      part(a) - part(b),
  )

export interface AgendaOptions {
  /**
   * 列出重複跨午夜行程在同一天的所有段落（今天頁時間軸用）：例如每天 22:00 → 隔天 06:00，
   * 這一天除了 22:00 開始的那段，也列出前一期延續到 06:00 的那段。
   * 多出來的那段 id 是「行程 id@開始日」，原本那段的 id 不變；月曆維持每天一段（不傳）。
   */
  allSegments?: boolean
}

function eventItems(e: CalendarEvent, iso: string, opts: AgendaOptions): AgendaItem[] {
  if (!opts.allSegments) {
    const span = spanOn(e, iso)
    return [{ kind: 'event', id: e.id, start: span.start, span, event: e }]
  }
  return spansOn(e, iso).map(({ span, startISO, primary }): AgendaItem => ({ kind: 'event', id: primary ? e.id : `${e.id}@${startISO}`, start: span.start, span, event: e, segStartISO: startISO }))
}

/**
 * 某天要顯示的行程與購物記帳，依開始時間排序。
 * 沒有時間的記帳（舊資料或沒填）當作「整天」，跟沒有開始時間的行程一樣排在最前面；
 * 同一時間時依序是一般行程、購物。
 */
export function agendaOn(events: CalendarEvent[], byDate: Map<string, ShoppingEntry[]>, iso: string, opts: AgendaOptions = {}): AgendaItem[] {
  const items: AgendaItem[] = [
    ...events.filter((e) => coversDay(e, iso)).flatMap((e) => eventItems(e, iso, opts)),
    ...(byDate.get(iso) ?? []).map((x): AgendaItem => ({ kind: 'shopping', id: `shop-${x.id}`, start: x.expense.time, entry: x })),
  ]
  return sortAgenda(items)
}

/**
 * 一次為多個日期（例如整個月曆 35–42 格、或今天頁 7／14 天）建立日程索引：
 * - 單日且無重複週期的一般行程（佔批次日常排程 99%）直接以 O(1) 日期雜湊放入對應格子，不必每格重掃全部行程
 * - 跨日與週期重複行程只針對區間內的日期展開
 * 結果與對每一天單獨呼叫 agendaOn 完全一致。
 */
export function indexAgendaByDays(events: readonly CalendarEvent[], byDate: Map<string, ShoppingEntry[]>, days: readonly string[], opts: AgendaOptions = {}): Map<string, AgendaItem[]> {
  const uniqueDays = [...new Set(days.filter(Boolean))]
  const out = new Map<string, AgendaItem[]>()
  if (uniqueDays.length === 0) return out
  const daySet = new Set(uniqueDays)
  let maxDay = uniqueDays[0]!
  for (const d of uniqueDays) if (d > maxDay) maxDay = d

  const push = (iso: string, item: AgendaItem) => {
    const list = out.get(iso)
    if (list) list.push(item)
    else out.set(iso, [item])
  }

  for (const e of events) {
    if (!e.dateISO || e.dateISO > maxDay) continue
    const singleOnce = (!e.endDateISO || e.endDateISO <= e.dateISO) && (!e.recurrence || e.recurrence === 'none') && !e.excludedDates?.length
    if (singleOnce) {
      if (daySet.has(e.dateISO)) {
        const span: DaySpan = { pos: 'single', start: e.start, end: e.end, allDay: !e.start && !e.end }
        push(e.dateISO, { kind: 'event', id: e.id, start: span.start, span, event: e, ...(opts.allSegments ? { segStartISO: e.dateISO } : {}) })
      }
      continue
    }
    for (const iso of uniqueDays) {
      if (iso < e.dateISO || !coversDay(e, iso)) continue
      for (const item of eventItems(e, iso, opts)) push(iso, item)
    }
  }

  for (const iso of uniqueDays) {
    const shops = byDate.get(iso)
    if (shops?.length) {
      for (const x of shops) push(iso, { kind: 'shopping', id: `shop-${x.id}`, start: x.expense.time, entry: x })
    }
    const list = out.get(iso)
    if (list && list.length > 1) sortAgenda(list)
  }
  return out
}

/** 前往購物清單並開啟（或在年度記帳本裡標出）這一筆 */
export const shoppingPath = (x: ShoppingEntry) => `/shopping?open=${encodeURIComponent(x.id)}`
