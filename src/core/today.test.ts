import { describe, expect, it } from 'vitest'
import type { CalendarEvent } from './schema'
import { settingsSchema } from './schema'
import { dayRhythm, greetingKey, rhythmLength, rhythmTimes } from './today'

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
