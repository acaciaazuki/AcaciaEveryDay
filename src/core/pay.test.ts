import { describe, expect, it } from 'vitest'
import { babyAge } from './babyAge'
import { daysOffOf, paySummary, type PayInput } from './pay'
import { paySchema, settingsSchema, type CalendarEvent, type PaySetting } from './schema'

const pay = (patch: Partial<PaySetting>): PaySetting => paySchema.parse({ type: 'hourly', amount: 200, ...patch })
/** 2026 年 3 月：3/2 是星期一 */
const NOW = new Date('2026-03-10T12:00:00')
const work = { busyPeriods: [{ id: 'w', name: '上班', enabled: true, days: [1, 2, 3, 4, 5], start: '09:00', end: '17:00' }] }
const shift = (patch: Partial<CalendarEvent>): CalendarEvent => ({ id: 'e', title: '班', dateISO: '2026-03-02', start: '09:00', end: '17:00', note: '', shift: true, ...patch })
const input = (patch: Partial<PayInput>): PayInput => ({ pay: pay({ source: 'events' }), settings: {}, events: [], daysOff: new Set(), now: NOW, ...patch })

describe('本月薪水累積', () => {
  it('月薪・整個月：依時間比例，跟上班時間無關', () => {
    const r = paySummary(input({ pay: pay({ type: 'monthly', amount: 31000 }), now: new Date('2026-03-16T12:00:00') }))
    expect(r.earned).toBeCloseTo(15500, 0)
    expect(r.expected).toBe(31000)
  })

  it('月薪・只在上班時間：已上班時間占本月上班時間的比例，放假日不算', () => {
    const r = paySummary(input({ pay: pay({ type: 'monthly', amount: 22000, accrual: 'work', periodIds: ['w'] }), settings: work }))
    // 3 月有 22 個週間日；3/2–3/9 上完 6 天，3/10 上了 3 小時
    expect(r.doneMinutes).toBe(6 * 480 + 180)
    expect(r.totalMinutes).toBe(22 * 480)
    expect(r.earned).toBeCloseTo(6375, 5)
    expect(r.working).toBe(true)
    const off = paySummary(input({ pay: pay({ type: 'monthly', amount: 22000, accrual: 'work', periodIds: ['w'] }), settings: work, daysOff: new Set(['2026-03-02']) }))
    expect(off.totalMinutes).toBe(21 * 480)
  })

  it('時薪・行事曆班次：每班扣休息時間，只算有標記、沒刪除的行程', () => {
    const r = paySummary(
      input({
        pay: pay({ source: 'events', breakMinutes: 60 }),
        events: [shift({ id: 'a' }), shift({ id: 'b', dateISO: '2026-03-20' }), shift({ id: 'c', dateISO: '2026-03-03', shift: undefined }), shift({ id: 'd', dateISO: '2026-03-04', deletedAt: 1 })],
      }),
    )
    expect(r.doneMinutes).toBeCloseTo(420, 5)
    expect(r.totalMinutes).toBeCloseTo(840, 5)
    expect(r.earned).toBeCloseTo(1400, 5)
    expect(r.expected).toBeCloseTo(2800, 5)
  })

  it('班次比休息時間短時薪水是 0，但仍算有班次', () => {
    const r = paySummary(input({ pay: pay({ source: 'events', breakMinutes: 60 }), events: [shift({ end: '10:00' })] }))
    expect(r).toMatchObject({ scheduled: true, earned: 0, totalMinutes: 0, progress: 0 })
  })

  it('跨午夜的班次跨月時，只算落在本月的部分', () => {
    const r = paySummary(input({ events: [shift({ dateISO: '2026-02-28', endDateISO: '2026-03-01', start: '22:00', end: '06:00' })] }))
    expect(r.doneMinutes).toBe(360)
  })

  it('重複的大夜班：略過的那天不算，前一期延續過來不重複算', () => {
    const r = paySummary(input({ events: [shift({ dateISO: '2026-03-02', endDateISO: '2026-03-03', start: '22:00', end: '06:00', recurrence: 'daily', untilISO: '2026-03-05', excludedDates: ['2026-03-04'] })] }))
    expect(r.totalMinutes).toBe(3 * 480)
  })

  it('重疊的班次只算一次', () => {
    const r = paySummary(input({ events: [shift({ id: 'a' }), shift({ id: 'b', start: '12:00', end: '18:00' })] }))
    expect(r.totalMinutes).toBe(540)
  })

  it('停用或沒選到的固定時段不算', () => {
    const r = paySummary(input({ pay: pay({ periodIds: ['x'] }), settings: work }))
    expect(r.scheduled).toBe(false)
    expect(r.earned).toBe(0)
  })

  it('放假日只看指定國家，補班日不算放假', () => {
    const set = (country: string, date: string, isWork?: boolean) => ({ country, year: 2026, source: 'official' as const, importedAt: 0, days: [{ date, name: 'x', ...(isWork && { work: true }) }] })
    expect([...daysOffOf([set('TW', '2026-03-02'), set('JP', '2026-03-03'), set('TW', '2026-03-07', true)], 'TW')]).toEqual(['2026-03-02'])
  })
})

describe('寶寶月齡', () => {
  it('幾個月又幾天；31 號出生遇到小月算月底', () => {
    expect(babyAge('2025-07-15', '2026-03-27')).toMatchObject({ months: 8, days: 12 })
    expect(babyAge('2026-01-31', '2026-02-28')).toMatchObject({ months: 1, days: 0 })
    expect(babyAge('2026-01-31', '2026-03-30')).toMatchObject({ months: 1, days: 30 })
  })

  it('滿歲那天與距離下一次滿歲的天數', () => {
    expect(babyAge('2025-03-10', '2026-03-10')).toMatchObject({ months: 12, days: 0, birthday: true, toBirthday: 365 })
    expect(babyAge('2026-03-10', '2026-03-10')).toMatchObject({ months: 0, days: 0, birthday: false })
  })

  it('生日在未來時不顯示', () => {
    expect(babyAge('2026-04-01', '2026-03-10')).toBeNull()
  })
})

describe('薪水與寶寶設定的相容性', () => {
  it('格式壞掉的薪水設定當作沒設定，壞掉的寶寶只略過那一位', () => {
    const r = settingsSchema.parse({ pay: { type: 'weekly', amount: 1 }, babies: [{ id: 'a', name: '小豆', birth: '2025-01-01' }, { id: 'b', name: 'x', birth: 'bad' }] })
    expect(r.pay).toBeUndefined()
    expect(r.babies).toEqual([{ id: 'a', name: '小豆', birth: '2025-01-01' }])
  })
})
