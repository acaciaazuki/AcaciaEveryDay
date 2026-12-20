import { describe, expect, it } from 'vitest'
import type { CalendarEvent } from './schema'
import { settingsSchema } from './schema'
import { dayRhythm, freeGap, greetingKey, rhythmLength, rhythmTimes, busyBlocksOn, busyPeriodsOf, rhythmOn, remainingFree } from './today'

const ev = (start: string, end: string): CalendarEvent => ({ id: start, title: '', dateISO: '2026-11-21', start, end, note: '' })

describe('dayRhythm', () => {
  it('沒有行程時整段作息都是空檔', () => {
    expect(dayRhythm([])).toEqual({ busyMinutes: 0, freeMinutes: 960, totalMinutes: 960, start: '07:00', end: '23:00', extended: false })
  })
  it('重疊的行程只算一次；早於起床、晚於就寢的行程讓區間跟著延伸', () => {
    const r = dayRhythm([ev('06:00', '08:00'), ev('12:00', '13:30'), ev('13:00', '14:00'), ev('22:30', '23:59')])
    expect(r.busyMinutes).toBe(120 + 120 + 89)
    expect(r).toMatchObject({ start: '06:00', end: '23:59', extended: true, totalMinutes: 17 * 60 + 59 })
  })
  it('05:00 的行程、作息 06:00 起床：從 05:00 起算，不再被切掉', () => {
    const r = dayRhythm([ev('05:00', '06:00'), ev('09:00', '10:00')], '06:00', '23:00')
    expect(r).toMatchObject({ start: '05:00', end: '23:00', extended: true, busyMinutes: 120, totalMinutes: 18 * 60 })
  })
  it('行程都在作息內時不延伸', () => {
    expect(dayRhythm([ev('09:00', '10:00')], '06:00', '23:00')).toMatchObject({ start: '06:00', end: '23:00', extended: false })
  })
  it('忽略沒有時間或結束早於開始的行程', () => {
    expect(dayRhythm([ev('', ''), ev('10:00', '09:00')]).busyMinutes).toBe(0)
  })
})

describe('自訂作息', () => {
  it('沒設定時用預設 07:00–23:00', () => {
    expect(rhythmTimes({})).toEqual({ wake: '07:00', sleep: '23:00' })
    expect(rhythmTimes({ rhythm: { wake: '06:30', sleep: '22:00' } })).toEqual({ wake: '06:30', sleep: '22:00' })
  })
  it('依自訂時間計算', () => {
    expect(dayRhythm([ev('07:00', '08:00')], '06:30', '22:00')).toMatchObject({ busyMinutes: 60, freeMinutes: 870, totalMinutes: 930, extended: false })
  })
  it('就寢在隔天凌晨時，區間延伸到隔天', () => {
    expect(rhythmLength('09:00', '01:00')).toBe(16 * 60)
    const r = dayRhythm([ev('10:00', '11:00'), ev('22:00', '23:59')], '09:00', '01:00')
    expect(r.totalMinutes).toBe(960)
    expect(r.busyMinutes).toBe(60 + 119)
    expect(r).toMatchObject({ start: '09:00', end: '01:00', extended: false })
  })
  it('就寢在隔天凌晨時，當天凌晨的行程最多讓區間延伸到 24 小時', () => {
    const r = dayRhythm([ev('00:30', '02:00')], '09:00', '01:00')
    expect(r.totalMinutes).toBe(24 * 60)
    expect(r.start).toBe('01:00')
    expect(r.busyMinutes).toBe(60)
  })
  it('設定格式不對或起床等於就寢時當作沒設定', () => {
    expect(settingsSchema.parse({ rhythm: { wake: '7:00', sleep: '23:00' } }).rhythm).toBeUndefined()
    expect(settingsSchema.parse({ rhythm: { wake: '08:00', sleep: '08:00' } }).rhythm).toBeUndefined()
    expect(settingsSchema.parse({ rhythm: { wake: '06:00', sleep: '00:30' } }).rhythm).toEqual({ wake: '06:00', sleep: '00:30' })
  })
})

describe('greetingKey', () => {
  it('依時段給問候', () => {
    expect(greetingKey(8)).toBe('morning')
    expect(greetingKey(14)).toBe('afternoon')
    expect(greetingKey(19)).toBe('evening')
    expect(greetingKey(2)).toBe('night')
  })
})

describe('自訂固定時段', () => {
  it('舊資料的 workHours 轉成週一到週五的第 1 組，只在平日生效', () => {
    const settings = { workHours: { start: '09:00', end: '18:00' } }
    expect(busyPeriodsOf(settings)).toEqual([{ id: 'work', name: '', enabled: true, days: [1, 2, 3, 4, 5], start: '09:00', end: '18:00' }])
    // 2026-12-07 是星期一、12-05 星期六、12-06 星期日
    expect(busyBlocksOn(settings, '2026-12-07')).toEqual([{ id: 'work', name: '', start: '09:00', end: '18:00' }])
    expect(busyBlocksOn(settings, '2026-12-05')).toEqual([])
    expect(busyBlocksOn(settings, '2026-12-06')).toEqual([])
    expect(busyBlocksOn({}, '2026-12-07')).toEqual([])
  })

  it('依每組選的星期與啟用狀態決定當天有哪些時段，新設定優先於舊的 workHours', () => {
    const settings = {
      workHours: { start: '08:00', end: '17:00' },
      busyPeriods: [
        { id: 'a', name: '暑假', enabled: true, days: [0, 6], start: '13:00', end: '15:00' },
        { id: 'b', name: '補習', enabled: true, days: [6], start: '09:00', end: '11:00' },
        { id: 'c', name: '出國旅遊', enabled: false, days: [6], start: '07:00', end: '22:00' },
      ],
    }
    expect(busyBlocksOn(settings, '2026-12-05').map((b) => b.name)).toEqual(['補習', '暑假'])
    expect(busyBlocksOn(settings, '2026-12-06').map((b) => b.name)).toEqual(['暑假'])
    expect(busyBlocksOn(settings, '2026-12-07')).toEqual([])
  })

  it('組別可以只設自己的起床與就寢時間，選到的星期改用組別的作息，多組時以前面的組別為準', () => {
    const settings = {
      rhythm: { wake: '06:00', sleep: '23:00' },
      busyPeriods: [
        { id: 'a', name: '暑假', enabled: true, days: [6], wake: '09:00', sleep: '01:00' },
        { id: 'b', name: '補習', enabled: true, days: [6], start: '13:00', end: '15:00', wake: '07:00', sleep: '22:00' },
        { id: 'c', name: '關閉', enabled: false, days: [0], wake: '10:00', sleep: '23:30' },
      ],
    }
    expect(rhythmOn(settings, '2026-12-05')).toEqual({ wake: '09:00', sleep: '01:00', from: '暑假' })
    expect(rhythmOn(settings, '2026-12-06')).toEqual({ wake: '06:00', sleep: '23:00' })
    // 只設作息的組別沒有忙碌區段
    expect(busyBlocksOn(settings, '2026-12-05').map((b) => b.name)).toEqual(['補習'])
  })

  it('空檔扣掉跟固定時段重疊的部分，多組彼此重疊只扣一次', () => {
    const work = [{ start: '09:00', end: '18:00' }]
    expect(freeGap('08:00', '10:00', work)).toBe(60)
    expect(freeGap('12:00', '14:00', work)).toBe(0)
    expect(freeGap('17:00', '19:00', work)).toBe(60)
    expect(freeGap('08:00', '19:00', [])).toBe(660)
    expect(freeGap('08:00', '20:00', [{ start: '10:00', end: '12:00' }, { start: '11:00', end: '13:00' }, { start: '18:00', end: '19:00' }])).toBe(12 * 60 - 4 * 60)
  })

  it('上班時段跟行程重疊只算一次', () => {
    const r = dayRhythm([{ start: '09:00', end: '18:00' }, { start: '12:00', end: '13:00' }, { start: '17:30', end: '19:00' }], '07:00', '23:00')
    expect(r.busyMinutes).toBe(600)
    expect(r.freeMinutes).toBe(360)
  })

  it('設定格式不對或開始不早於結束時當作沒設定，舊資料不會出錯', () => {
    const parse = (workHours: unknown) => settingsSchema.parse({ workHours }).workHours
    expect(parse({ start: '18:00', end: '09:00' })).toBeUndefined()
    expect(parse({ start: '9:00', end: '18:00' })).toBeUndefined()
    expect(parse('壞掉')).toBeUndefined()
    expect(parse({ start: '08:30', end: '17:30' })).toEqual({ start: '08:30', end: '17:30' })
  })

  it('自訂固定時段：格式不對的組別略過、最多保留 3 組，名稱與星期會整理', () => {
    const parse = (busyPeriods: unknown) => settingsSchema.parse({ busyPeriods }).busyPeriods
    expect(parse('壞掉')).toBeUndefined()
    const ok = (id: string) => ({ id, name: id, enabled: true, days: [5, 1, 1], start: '09:00', end: '10:00' })
    expect(parse([ok('a'), { ...ok('b'), start: '11:00' }, ok('c'), ok('d'), ok('e')])?.map((p) => p.id)).toEqual(['a', 'c', 'd'])
    expect(parse([ok('a')])?.[0].days).toEqual([1, 5])
    expect(parse([{ ...ok('a'), name: '很'.repeat(30) }])?.[0].name).toHaveLength(20)
    // 忙碌時段與作息都是選填，但只填一半或不合理時那一組會被略過
    const bare = { id: 'z', name: '', enabled: true, days: [1] }
    expect(parse([{ ...bare, wake: '07:00', sleep: '23:00' }])).toHaveLength(1)
    expect(parse([{ ...bare, wake: '07:00' }])).toEqual([])
    expect(parse([{ ...bare, wake: '07:00', sleep: '07:00' }])).toEqual([])
    expect(parse([{ ...bare, start: '09:00' }])).toEqual([])
  })
})

describe('remainingFree：今天從現在到就寢還剩的自由時間', () => {
  it('還沒起床：等於整天的空檔', () => {
    expect(remainingFree([], '07:00', '23:00', '06:00')).toBe(16 * 60)
  })
  it('晚上 19:30、沒有行程：只剩到 23:00 的 3.5 小時', () => {
    expect(remainingFree([], '07:00', '23:00', '19:30')).toBe(210)
  })
  it('正在進行中的行程只扣掉還沒過去的那一段', () => {
    // 18:30–20:30 的晚餐，現在 19:30：剩 20:30–23:00 的 2.5 小時
    expect(remainingFree([{ start: '18:30', end: '20:30' }], '07:00', '23:00', '19:30')).toBe(150)
  })
  it('過了就寢時間：0', () => {
    expect(remainingFree([], '07:00', '23:00', '23:30')).toBe(0)
  })
  it('就寢在隔天凌晨（01:00）：晚上 23:00 還剩 2 小時', () => {
    expect(remainingFree([], '07:00', '01:00', '23:00')).toBe(120)
  })
})
