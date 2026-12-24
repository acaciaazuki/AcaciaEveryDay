import { describe, expect, it } from 'vitest'
import type { CalendarEvent } from './schema'
import { editSeries, endSeriesBefore, seriesScopes, upcomingOccurrence } from './series'
import { coversDay } from './span'
import { buildIcs, parseIcs, personalIcsEvents } from './ics'

const weekly: CalendarEvent = { id: 'w', title: '讀書會', dateISO: '2026-12-01', start: '19:00', end: '20:00', note: '', recurrence: 'weekly' }
const draftOf = (e: CalendarEvent, patch: Partial<CalendarEvent>) => {
  const { id: _id, ...rest } = e
  void _id
  return { ...rest, ...patch }
}
const on = (events: CalendarEvent[], iso: string) => events.filter((e) => coversDay(e, iso)).map((e) => e.title)

describe('重複行程：改之後的安排，過去的紀錄不會消失', () => {
  it('只改這次：只有那一天換成新的內容，其他日子照舊', () => {
    const out = editSeries([weekly], 'w', '2026-12-15', draftOf(weekly, { dateISO: '2026-12-16', title: '讀書會改期' }), 'one', () => 'n')
    expect(on(out, '2026-12-08')).toEqual(['讀書會'])
    expect(on(out, '2026-12-15')).toEqual([])
    expect(on(out, '2026-12-16')).toEqual(['讀書會改期'])
    expect(on(out, '2026-12-22')).toEqual(['讀書會'])
    expect(out[1]).not.toHaveProperty('recurrence')
  })

  it('這次和之後：原系列停在前一天，新的系列從這次開始', () => {
    const out = editSeries([weekly], 'w', '2026-12-15', draftOf(weekly, { dateISO: '2026-12-16', title: '新讀書會' }), 'following', () => 'n')
    expect(on(out, '2026-12-08')).toEqual(['讀書會'])
    expect(on(out, '2026-12-15')).toEqual([])
    expect(on(out, '2026-12-22')).toEqual([])
    expect(on(out, '2026-12-23')).toEqual(['新讀書會'])
  })

  it('從第一期就開始改：不留下空的舊系列，id 不變', () => {
    const out = editSeries([weekly], 'w', '2026-12-01', draftOf(weekly, { title: '新' }), 'following', () => 'n')
    expect(out).toHaveLength(1)
    expect(out[0]).toMatchObject({ id: 'w', title: '新', dateISO: '2026-12-01' })
  })

  it('整個系列：只換內容，開始日與略過的日期不動', () => {
    const e = { ...weekly, excludedDates: ['2026-12-08'] }
    const out = editSeries([e], 'w', '2026-12-15', draftOf(e, { dateISO: '2026-12-15', title: '改名' }), 'all', () => 'n')
    expect(out).toEqual([{ ...e, title: '改名', endDateISO: '' }])
  })

  it('改日期時不提供「整個系列」；改重複方式時只能從這次開始', () => {
    expect(seriesScopes(weekly, draftOf(weekly, { dateISO: '2026-12-15' }), '2026-12-15')).toEqual(['one', 'following', 'all'])
    expect(seriesScopes(weekly, draftOf(weekly, { dateISO: '2026-12-16' }), '2026-12-15')).toEqual(['one', 'following'])
    expect(seriesScopes(weekly, draftOf(weekly, { dateISO: '2026-12-15', recurrence: 'daily' }), '2026-12-15')).toEqual(['following'])
    expect(seriesScopes(weekly, draftOf(weekly, { dateISO: '2026-12-15', untilISO: '2026-12-31' }), '2026-12-15')).toEqual(['following', 'all'])
  })

  it('從這次起不再重複：之前的留著，之後沒有；第一期時回傳 null', () => {
    const ended = endSeriesBefore(weekly, '2026-12-15')!
    expect(coversDay(ended, '2026-12-08')).toBe(true)
    expect(coversDay(ended, '2026-12-15')).toBe(false)
    expect(endSeriesBefore(weekly, '2026-12-01')).toBeNull()
  })

  it('從搜尋打開時對應到今天或之後最近的一期', () => {
    expect(upcomingOccurrence(weekly, '2026-12-24')).toBe('2026-12-29')
    expect(upcomingOccurrence({ ...weekly, untilISO: '2026-12-10' }, '2026-12-24')).toBe('2026-12-01')
  })

  it('結束日會寫進 .ics 的 UNTIL，匯入後還原', () => {
    const text = buildIcs(personalIcsEvents([{ ...weekly, untilISO: '2026-12-22' }]), { calendarName: 'x' })
    expect(text).toContain('RRULE:FREQ=WEEKLY;UNTIL=20261222T235959')
    expect(parseIcs(text)[0]).toMatchObject({ recurrence: 'weekly', untilISO: '2026-12-22' })
  })
})
