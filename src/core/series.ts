import { addDays } from './date'
import type { CalendarEvent } from './schema'
import { matchesEventRecurrence, shiftEndDate } from './span'
import { weekDaysToSave } from './weekDays'

/**
 * 重複行程的修改範圍（純函式）。原則：過去的紀錄不會因為改了之後的安排而消失。
 * - one：只改這一次。原系列略過這一天，另外建立一筆單次行程
 * - following：這次和之後都改。原系列停在這一期的前一天，從這一期起建立新的系列
 * - all：整個系列（含過去）。只換名稱、時間、顏色這類內容，日期不動
 */
export type SeriesScope = 'one' | 'following' | 'all'
type Draft = Omit<CalendarEvent, 'id'>

export const isSeries = (e: Pick<CalendarEvent, 'recurrence'>) => !!e.recurrence && e.recurrence !== 'none'

const sameList = (a: readonly number[] | undefined, b: readonly number[] | undefined) => (a ?? []).join() === (b ?? []).join()

/**
 * 表單的內容可以套用到哪些範圍。draft 的日期是「這一期」的日期（occurrenceISO 是原本的開始日）。
 * - 改了日期：不能套用整個系列（過去的紀錄會跟著搬走）
 * - 改了重複方式：只能從這次開始（過去照原本的方式留著）
 * - 只改了重複的結束日：是整個系列的設定，不能只改這次
 */
export function seriesScopes(original: CalendarEvent, draft: Draft, occurrenceISO: string): SeriesScope[] {
  // 表單以這一期的日期整理星期清單，原本的也要用同一天整理才能比較
  const ruleChanged = (draft.recurrence ?? 'none') !== (original.recurrence ?? 'none') || !sameList(draft.weekDays, weekDaysToSave(original.recurrence, original.weekDays, occurrenceISO))
  const dateChanged = draft.dateISO !== occurrenceISO
  const untilChanged = (draft.untilISO ?? '') !== (original.untilISO ?? '')
  if (ruleChanged) return ['following']
  if (untilChanged) return dateChanged ? ['following'] : ['following', 'all']
  return dateChanged ? ['one', 'following'] : ['one', 'following', 'all']
}

/** 套用修改，回傳新的行程清單。找不到原本的行程時不動 */
export function editSeries(events: readonly CalendarEvent[], id: string, occurrenceISO: string, draft: Draft, scope: SeriesScope, makeId: () => string): CalendarEvent[] {
  const original = events.find((e) => e.id === id)
  if (!original) return [...events]
  const replace = (e: CalendarEvent, added?: CalendarEvent) => [...events.map((x) => (x.id === id ? e : x)), ...(added ? [added] : [])]
  if (scope === 'all') {
    // 日期維持系列原本的開始日；跨日的天數照表單
    return replace({ ...original, ...draft, id, dateISO: original.dateISO, endDateISO: shiftEndDate(draft.dateISO, original.dateISO, draft.endDateISO ?? ''), excludedDates: original.excludedDates, recurrence: original.recurrence, weekDays: original.weekDays })
  }
  if (scope === 'one') {
    const single: CalendarEvent = { ...draft, id: makeId() }
    delete single.recurrence
    delete single.weekDays
    delete single.untilISO
    delete single.excludedDates
    return replace({ ...original, excludedDates: [...new Set([...(original.excludedDates ?? []), occurrenceISO])].sort() }, single)
  }
  const next: CalendarEvent = { ...draft, id: makeId() }
  const kept = original.excludedDates?.filter((d) => d >= occurrenceISO)
  if (kept?.length && isSeries(next)) next.excludedDates = kept
  else delete next.excludedDates
  // 從第一期就開始改：前面沒有過去的紀錄，直接換成新的內容
  if (occurrenceISO <= original.dateISO) return replace({ ...next, id })
  return replace({ ...original, untilISO: addDays(occurrenceISO, -1) }, next)
}

/** 從這一期起不再重複：過去的紀錄留著。這一期就是第一期時回傳 null（應該改用刪除） */
export const endSeriesBefore = (e: CalendarEvent, occurrenceISO: string): CalendarEvent | null => (occurrenceISO > e.dateISO ? { ...e, untilISO: addDays(occurrenceISO, -1) } : null)

/** 從搜尋打開重複行程時當作要改哪一期：今天或之後最近的一期；都沒有時用第一期 */
export function upcomingOccurrence(e: CalendarEvent, todayISO: string): string {
  if (!isSeries(e) || e.dateISO >= todayISO) return e.dateISO
  for (let k = 0; k <= 366; k++) {
    const d = addDays(todayISO, k)
    if (e.untilISO && e.untilISO >= e.dateISO && d > e.untilISO) break
    if (matchesEventRecurrence(e.dateISO, d, e.recurrence, e.weekDays) && !e.excludedDates?.includes(d)) return d
  }
  return e.dateISO
}
