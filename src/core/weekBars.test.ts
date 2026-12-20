import { describe, expect, it } from 'vitest'
import { dateRange } from './date'
import type { CalendarEvent } from './schema'
import { indexAgendaByDays } from './shoppingAgenda'
import { isShortOvernight, layoutWeek, type WeekBar } from './weekBars'

const barId = (b: WeekBar) => (b.kind === 'event' ? b.event.id : b.run.id)

const ev = (id: string, x: Partial<CalendarEvent>): CalendarEvent => ({ id, title: id, dateISO: '2026-12-13', start: '', end: '', note: '', ...x })
// 2026-12-13 是星期日：這一週是 12/13–12/19
const week = dateRange('2026-12-13', 7)
const layoutWeekWith = (events: CalendarEvent[], holidays: Parameters<typeof layoutWeek>[3]) => layoutWeek(week, indexAgendaByDays(events, new Map(), week), 3, holidays)
const layout = (events: CalendarEvent[], w: (string | null)[] = week, maxLanes = 3) => layoutWeek(w, indexAgendaByDays(events, new Map(), w.filter((d): d is string => !!d)), maxLanes)

describe('跨日橫條排版', () => {
  it('跨三天的行程畫成一條，標出真正的起訖', () => {
    const { bars, reserved, inBar } = layout([ev('trip', { dateISO: '2026-12-16', endDateISO: '2026-12-18' })])
    expect(bars).toHaveLength(1)
    expect(bars[0]).toMatchObject({ c1: 3, c2: 5, lane: 0, firstISO: '2026-12-16', startsHere: true, endsHere: true })
    expect(reserved).toEqual([0, 0, 0, 1, 1, 1, 0])
    expect(inBar.has('trip')).toBe(true)
  })

  it('跨到下一週：這一週畫到星期六，沒有結束', () => {
    const { bars } = layout([ev('trip', { dateISO: '2026-12-18', endDateISO: '2026-12-21' })])
    expect(bars[0]).toMatchObject({ c1: 5, c2: 6, startsHere: true, endsHere: false })
    const next = layout([ev('trip', { dateISO: '2026-12-18', endDateISO: '2026-12-21' })], dateRange('2026-12-20', 7))
    expect(next.bars[0]).toMatchObject({ c1: 0, c2: 1, firstISO: '2026-12-20', startsHere: false, endsHere: true })
  })

  it('重疊的行程排到不同軌道；不重疊的共用同一條', () => {
    const { bars, reserved } = layout([
      ev('a', { dateISO: '2026-12-14', endDateISO: '2026-12-16' }),
      ev('b', { dateISO: '2026-12-15', endDateISO: '2026-12-17' }),
      ev('c', { dateISO: '2026-12-18', endDateISO: '2026-12-19' }),
    ])
    const lane = Object.fromEntries(bars.map((b) => [barId(b), b.lane]))
    expect(lane).toEqual({ a: 0, b: 1, c: 0 })
    expect(reserved).toEqual([0, 1, 2, 2, 2, 1, 1])
  })

  it('同一天開始的，越長的排越上面', () => {
    const { bars } = layout([ev('short', { dateISO: '2026-12-14', endDateISO: '2026-12-15' }), ev('long', { dateISO: '2026-12-14', endDateISO: '2026-12-18' })])
    expect(bars.find((b) => barId(b) === 'long')?.lane).toBe(0)
    expect(bars.find((b) => barId(b) === 'short')?.lane).toBe(1)
  })

  it('軌道放不下的不畫，記在那幾天的隱藏數', () => {
    const { bars, hiddenAt, reserved } = layout(
      [ev('a', { dateISO: '2026-12-14', endDateISO: '2026-12-15' }), ev('b', { dateISO: '2026-12-14', endDateISO: '2026-12-16' })],
      week,
      1,
    )
    expect(bars.map((b) => barId(b))).toEqual(['b'])
    expect(hiddenAt).toEqual([0, 1, 1, 0, 0, 0, 0])
    expect(reserved).toEqual([0, 1, 1, 1, 0, 0, 0])
  })

  it('月初月底不在本月的空格會切斷橫條', () => {
    const w = [null, null, ...dateRange('2026-12-01', 5)]
    const { bars } = layout([ev('trip', { dateISO: '2026-11-29', endDateISO: '2026-12-02' })], w)
    expect(bars[0]).toMatchObject({ c1: 2, c2: 3, startsHere: false, endsHere: true })
  })

  it('不到 24 小時的跨午夜行程不畫橫條；超過 24 小時的才畫', () => {
    const dinner = ev('dinner', { dateISO: '2026-12-14', endDateISO: '2026-12-15', start: '21:30', end: '00:30' })
    const long = ev('long', { dateISO: '2026-12-14', endDateISO: '2026-12-15', start: '09:00', end: '18:00' })
    expect(isShortOvernight(dinner)).toBe(true)
    expect(isShortOvernight(long)).toBe(false)
    expect(isShortOvernight(ev('trip', { dateISO: '2026-12-14', endDateISO: '2026-12-15' }))).toBe(false)
    const { bars, inBar } = layout([dinner, long])
    expect(bars.map((b) => barId(b))).toEqual(['long'])
    expect(inBar.has('dinner')).toBe(false)
  })

  it('每週重複的兩天行程：每一期各畫一段', () => {
    const { bars } = layout([ev('weekend', { dateISO: '2026-12-05', endDateISO: '2026-12-06', recurrence: 'weekly' })])
    // 12/12（六）–12/13（日）那一期在星期日結束；12/19（六）開始下一期
    expect(bars).toHaveLength(2)
    expect(bars[0]).toMatchObject({ c1: 0, c2: 0, startsHere: false, endsHere: true })
    expect(bars[1]).toMatchObject({ c1: 6, c2: 6, startsHere: true, endsHere: false })
    const daily = layout([ev('d', { dateISO: '2026-12-13', endDateISO: '2026-12-14', start: '20:00', end: '22:00', recurrence: 'daily' })])
    // 每天 20:00 開始、隔天 22:00 結束：每一期都從開始那天起算一段，不會接成一整條
    expect(daily.bars.every((b) => b.startsHere)).toBe(true)
  })

  it('國定假日連假也畫成橫條，排在行程上面；跨週時分段', () => {
    const main = { id: 'TW:2026-12-18', country: 'TW', date: '2026-12-18', name: '某節日', work: false, source: 'official' as const }
    const run = { id: 'TW:2026-12-18', country: 'TW', start: '2026-12-18', end: '2026-12-21', main }
    const { bars, holidayIds, reserved } = layoutWeekWith([ev('trip', { dateISO: '2026-12-17', endDateISO: '2026-12-19' })], [run])
    expect(bars.map((b) => [b.kind, b.lane, b.c1, b.c2, b.startsHere, b.endsHere])).toEqual([
      ['holiday', 0, 5, 6, true, false],
      ['event', 1, 4, 6, true, true],
    ])
    expect([...holidayIds]).toEqual(['TW:2026-12-18', 'TW:2026-12-19'])
    expect(reserved).toEqual([0, 0, 0, 0, 2, 2, 2])
    const next = layoutWeek(dateRange('2026-12-20', 7), new Map(), 3, [run])
    expect(next.bars[0]).toMatchObject({ kind: 'holiday', c1: 0, c2: 1, startsHere: false, endsHere: true })
  })
})
