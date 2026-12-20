import { describe, expect, it } from 'vitest'
import { indexHolidays, type HolidayEntry } from './holidays'
import { holidayRuns, mainHoliday } from './holidayRuns'
import type { HolidayDay } from './schema'

const idx = (days: HolidayDay[], country = 'TW') => indexHolidays([{ country, year: 2027, source: 'official', importedAt: 0, days }])
const entry = (name: string, date = '2027-01-01'): HolidayEntry => ({ id: date, country: 'TW', date, name, work: false, source: 'official' })

describe('國定假日連假', () => {
  it('春節：連續的放假日接成一段，名稱取主要節日', () => {
    const runs = holidayRuns(
      idx([
        { date: '2027-02-04', name: '小年夜' },
        { date: '2027-02-05', name: '農曆除夕' },
        { date: '2027-02-06', name: '春節' },
        { date: '2027-02-07', name: '春節' },
        { date: '2027-02-08', name: '春節' },
        { date: '2027-02-09', name: '補假' },
        { date: '2027-02-10', name: '補假' },
      ]),
      '2027-02-01',
      '2027-02-28',
    )
    expect(runs).toHaveLength(1)
    expect(runs[0]).toMatchObject({ start: '2027-02-04', end: '2027-02-10' })
    expect(runs[0]!.main.name).toBe('春節')
  })

  it('連同相鄰的週末：228 星期日放假、星期一補假，從星期六開始算', () => {
    // 2027-02-28 是星期日
    const runs = holidayRuns(idx([{ date: '2027-02-28', name: '和平紀念日' }, { date: '2027-03-01', name: '補假' }]), '2027-02-01', '2027-03-31')
    expect(runs[0]).toMatchObject({ start: '2027-02-27', end: '2027-03-01' })
    expect(runs[0]!.main.name).toBe('和平紀念日')
  })

  it('星期五放假接週末是三天連假；平日單獨一天不算', () => {
    // 2027-04-02 是星期五；2027-01-01 也是星期五；2027-06-09 是星期三
    const runs = holidayRuns(idx([{ date: '2027-04-02', name: '兒童節' }, { date: '2027-06-09', name: '端午節' }]), '2027-01-01', '2027-12-31')
    expect(runs.map((r) => [r.start, r.end])).toEqual([['2027-04-02', '2027-04-04']])
  })

  it('補班日會切斷連假', () => {
    // 2027-02-06（六）補班：前面的星期五放假不會接到星期日
    const runs = holidayRuns(
      idx([
        { date: '2027-02-05', name: '某節日' },
        { date: '2027-02-06', name: '補行上班', work: true },
      ]),
      '2027-02-01',
      '2027-02-28',
    )
    expect(runs).toHaveLength(0)
  })

  it('只回傳和查詢範圍重疊的；各國分開計算', () => {
    const sets = [
      { country: 'TW', year: 2027, source: 'official' as const, importedAt: 0, days: [{ date: '2027-04-02', name: '兒童節' }] },
      { country: 'JP', year: 2027, source: 'rules' as const, importedAt: 0, days: [{ date: '2027-05-03', name: '憲法記念日' }, { date: '2027-05-04', name: 'みどりの日' }, { date: '2027-05-05', name: 'こどもの日' }] },
    ]
    const runs = holidayRuns(indexHolidays(sets), '2027-05-01', '2027-05-31')
    expect(runs).toHaveLength(1)
    // 5/1（六）、5/2（日）接 5/3–5/5
    expect(runs[0]).toMatchObject({ country: 'JP', start: '2027-05-01', end: '2027-05-05' })
  })

  it('主要節日：排除補假、substitute day、前一天後一天這類名稱', () => {
    expect(mainHoliday([entry('설날 전날'), entry('설날'), entry('설날 다음 날')]).name).toBe('설날')
    expect(mainHoliday([entry('Christmas Day'), entry('Boxing Day'), entry('Boxing Day (substitute day)')]).name).toBe('Christmas Day')
    expect(mainHoliday([entry('補假')]).name).toBe('補假')
  })
})
