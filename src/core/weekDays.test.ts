import { describe, expect, it } from 'vitest'
import { buildIcs, parseIcs, personalIcsEvents } from './ics'
import { sanitizeEvents, sanitizeTasks } from './sanitize'
import { eventSchema, taskSchema } from './schema'
import { coversDay } from './span'
import { nextOccurrence } from './tasks'
import { normalizeWeekDays, weekDaysToSave, weekdayOf } from './weekDays'

// 2026-12-07 是星期一
const MON = '2026-12-07'

describe('每週重複指定星期幾', () => {
  it('星期幾的計算與整理', () => {
    expect(weekdayOf(MON)).toBe(1)
    expect(weekdayOf('2026-12-13')).toBe(0)
    expect(normalizeWeekDays([5, 1, 1, 9, 2.5, 3])).toEqual([1, 3, 5])
    expect(normalizeWeekDays([])).toBeUndefined()
    expect(normalizeWeekDays('1,2')).toBeUndefined()
  })

  it('只剩開始日那天或不是每週時不存，舊版 App 讀到的結果一樣', () => {
    expect(weekDaysToSave('weekly', [1], MON)).toBeUndefined()
    expect(weekDaysToSave('daily', [1, 2], MON)).toBeUndefined()
    expect(weekDaysToSave('weekly', [5, 1], MON)).toEqual([1, 5])
  })

  it('平日重複的行程：星期一到五都出現，週末不出現', () => {
    const e = { dateISO: MON, start: '09:00', end: '10:00', recurrence: 'weekly' as const, weekDays: [1, 2, 3, 4, 5] }
    for (const d of ['2026-12-07', '2026-12-08', '2026-12-11', '2026-12-14']) expect(coversDay(e, d), d).toBe(true)
    for (const d of ['2026-12-12', '2026-12-13', '2026-12-06']) expect(coversDay(e, d), d).toBe(false)
  })

  it('沒指定星期的每週行程維持舊行為（只有開始日那天）；略過日期照樣有效', () => {
    const e = { dateISO: MON, start: '', end: '', recurrence: 'weekly' as const }
    expect(coversDay(e, '2026-12-14')).toBe(true)
    expect(coversDay(e, '2026-12-08')).toBe(false)
    const skipped = { ...e, weekDays: [1, 3], excludedDates: ['2026-12-09'] }
    expect(coversDay(skipped, '2026-12-09')).toBe(false)
    expect(coversDay(skipped, '2026-12-16')).toBe(true)
  })

  it('待辦的下一期：找下一個指定的星期，逾期很久才完成時從今天起算', () => {
    // 星期五完成 → 下一期是下週一
    expect(nextOccurrence('2026-12-11', 'weekly', '2026-12-11', [1, 2, 3, 4, 5])).toBe('2026-12-14')
    // 星期一 → 星期三
    expect(nextOccurrence(MON, 'weekly', MON, [1, 3])).toBe('2026-12-09')
    // 原本是上個月的，今天星期二 → 今天之後第一個符合的（星期三）
    expect(nextOccurrence('2026-11-02', 'weekly', '2026-12-08', [1, 3])).toBe('2026-12-09')
    // 沒指定星期時照舊每 7 天
    expect(nextOccurrence(MON, 'weekly', MON)).toBe('2026-12-14')
  })

  it('匯出 .ics 帶 BYDAY，匯入時讀回同樣的星期', () => {
    const ics = buildIcs(
      personalIcsEvents([{ id: 'a', title: '晨會', dateISO: MON, start: '09:00', end: '09:30', note: '', recurrence: 'weekly', weekDays: [1, 3, 5] }]),
      { calendarName: 'test' },
    )
    expect(ics).toContain('RRULE:FREQ=WEEKLY;BYDAY=MO,WE,FR')
    expect(parseIcs(ics)[0]).toMatchObject({ recurrence: 'weekly', weekDays: [1, 3, 5] })
  })

  it('匯入「每月第一個星期一」這類看不懂的 BYDAY 時不採用', () => {
    const ics = ['BEGIN:VCALENDAR', 'BEGIN:VEVENT', 'DTSTART:20261207T090000', 'DTEND:20261207T100000', 'RRULE:FREQ=WEEKLY;BYDAY=1MO', 'SUMMARY:x', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n')
    const [e] = parseIcs(ics)
    expect(e.recurrence).toBe('weekly')
    expect(e.weekDays).toBeUndefined()
  })

  it('資料結構與本機清理：壞掉的 weekDays 當作沒有，不影響其他欄位', () => {
    expect(eventSchema.parse({ id: 'a', title: 'x', dateISO: MON, start: '', end: '', weekDays: [9] }).weekDays).toBeUndefined()
    expect(taskSchema.parse({ id: 'a', title: 'x', weekDays: [1, 3] }).weekDays).toEqual([1, 3])
    const [e] = sanitizeEvents([{ id: 'a', title: 'x', recurrence: 'weekly', weekDays: [1, 1] }])
    expect(e).toEqual({ id: 'a', title: 'x', recurrence: 'weekly' })
    const [t] = sanitizeTasks([{ id: 'a', title: 'x', weekDays: 'mon' }])
    expect(t).toEqual({ id: 'a', title: 'x' })
  })
})
