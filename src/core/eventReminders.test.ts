import { describe, expect, it } from 'vitest'
import { dueEventReminders } from './eventReminders'
import type { CalendarEvent } from './schema'

const ev = (p: Partial<CalendarEvent>): CalendarEvent => ({ id: 'e', title: '看牙醫', dateISO: '2026-12-07', start: '09:00', end: '10:00', note: '', ...p })
const t = (iso: string, hhmm: string) => new Date(`${iso}T${hhmm}:00`)

describe('行程提醒到期判斷', () => {
  it('開始前 10 分鐘：區間跨過 08:50 才提醒，同一段時間只出現一次', () => {
    const e = ev({ remindMinutes: 10 })
    expect(dueEventReminders([e], t('2026-12-07', '08:49'), t('2026-12-07', '08:50'))).toHaveLength(1)
    expect(dueEventReminders([e], t('2026-12-07', '08:50'), t('2026-12-07', '08:51'))).toHaveLength(0)
    expect(dueEventReminders([e], t('2026-12-07', '08:40'), t('2026-12-07', '08:49'))).toHaveLength(0)
  })

  it('沒設提醒、整天行程、已刪除的行程都不提醒', () => {
    const from = t('2026-12-07', '08:00')
    const to = t('2026-12-07', '09:30')
    expect(dueEventReminders([ev({}), ev({ start: '', end: '', remindMinutes: 0 }), ev({ remindMinutes: 0, deletedAt: 1 })], from, to)).toEqual([])
  })

  it('一天前的提醒會在前一天跳出；開始時提醒（0 分鐘）在開始時跳出', () => {
    const [r] = dueEventReminders([ev({ remindMinutes: 1440 })], t('2026-12-06', '08:59'), t('2026-12-06', '09:00'))
    expect(r).toMatchObject({ dateISO: '2026-12-07', minutes: 1440, key: 'e@2026-12-07@1440' })
    expect(dueEventReminders([ev({ remindMinutes: 0 })], t('2026-12-07', '08:59'), t('2026-12-07', '09:00'))).toHaveLength(1)
  })

  it('重複行程每一期都提醒，略過的那一期不提醒', () => {
    const e = ev({ remindMinutes: 5, recurrence: 'weekly', weekDays: [1, 3], excludedDates: ['2026-12-09'] })
    expect(dueEventReminders([e], t('2026-12-14', '08:54'), t('2026-12-14', '08:55'))).toHaveLength(1)
    expect(dueEventReminders([e], t('2026-12-09', '08:54'), t('2026-12-09', '08:55'))).toHaveLength(0)
    expect(dueEventReminders([e], t('2026-12-10', '08:54'), t('2026-12-10', '08:55'))).toHaveLength(0)
  })

  it('錯過超過 10 分鐘的不補提醒（打開 App 時不會一次跳出一堆）', () => {
    const e = ev({ remindMinutes: 0 })
    expect(dueEventReminders([e], t('2026-12-07', '06:00'), t('2026-12-07', '09:05'))).toHaveLength(1)
    expect(dueEventReminders([e], t('2026-12-07', '06:00'), t('2026-12-07', '09:11'))).toHaveLength(0)
  })

  it('跨日行程只在第一天的開始時間提醒', () => {
    const e = ev({ start: '22:00', end: '02:00', endDateISO: '2026-12-08', remindMinutes: 0 })
    expect(dueEventReminders([e], t('2026-12-07', '21:59'), t('2026-12-07', '22:00'))).toHaveLength(1)
    expect(dueEventReminders([e], t('2026-12-08', '21:59'), t('2026-12-08', '22:00'))).toHaveLength(0)
  })
})
