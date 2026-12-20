import { describe, expect, it } from 'vitest'
import type { CalendarEvent, Expense } from './schema'
import { agendaOn, indexAgendaByDays, indexByDate, shoppingEntries, shoppingPath } from './shoppingAgenda'

const exp = (p: Partial<Expense>): Expense => ({ id: 'x', title: '鳳梨', amt: 150, store: '第五市場', cat: 'food', date: '2026-11-22', time: '08:00', done: false, ...p })
const ev = (p: Partial<CalendarEvent>): CalendarEvent => ({ id: 'e', title: '上班', dateISO: '2026-11-22', start: '09:00', end: '17:00', note: '', ...p })

describe('購物記帳映射到行事曆', () => {
  it('包含目前清單與歸檔，略過沒有日期的記帳', () => {
    const list = shoppingEntries([exp({ id: 'a' }), exp({ id: 'b', date: '' })], [{ start: '2026-10-10', end: '2026-11-09', archivedAt: 0, expenses: [exp({ id: 'c', date: '2026-10-20' })] }])
    expect(list.map((x) => [x.id, x.archived])).toEqual([
      ['a', false],
      ['c', true],
    ])
  })

  it('跟行程合併並依時間排序，沒有時間的記帳排最前面', () => {
    const byDate = indexByDate(shoppingEntries([exp({ id: 'pm', time: '16:00' }), exp({ id: 'am', time: '08:00' }), exp({ id: 'none', time: '' })], []))
    const items = agendaOn([ev({ id: 'work' }), ev({ id: 'other', dateISO: '2026-11-23' })], byDate, '2026-11-22')
    expect(items.map((i) => (i.kind === 'event' ? i.event.id : i.entry.id))).toEqual(['none', 'am', 'work', 'pm'])
  })

  it('行程與購物 id 相同時不會撞 key；同一時間行程排前面', () => {
    const byDate = indexByDate(shoppingEntries([exp({ id: 'same', time: '09:00' })], []))
    const items = agendaOn([ev({ id: 'same' })], byDate, '2026-11-22')
    expect(items.map((i) => i.kind)).toEqual(['event', 'shopping'])
    expect(new Set(items.map((i) => i.id)).size).toBe(2)
  })

  it('前往購物清單的網址用全域搜尋同一套 ?open=', () => {
    expect(shoppingPath({ id: 'a1', expense: exp({ id: 'a1' }), archived: false })).toBe('/shopping?open=a1')
  })

  it('indexAgendaByDays 批次建立多日索引的結果與逐日呼叫 agendaOn 完全一致（含跨日、週期重複與購物）', () => {
    const events: CalendarEvent[] = [
      ev({ id: 'single-1', dateISO: '2026-11-22', start: '09:00', end: '10:00' }),
      ev({ id: 'allday-1', dateISO: '2026-11-22', start: '', end: '' }),
      ev({ id: 'span-1', dateISO: '2026-11-21', endDateISO: '2026-11-23', start: '22:00', end: '08:00' }),
      ev({ id: 'weekly-1', dateISO: '2026-11-15', start: '07:30', end: '08:00', recurrence: 'weekly' }),
      ev({ id: 'future', dateISO: '2026-12-25', start: '10:00', end: '12:00' }),
    ]
    const byDate = indexByDate(shoppingEntries([exp({ id: 's1', date: '2026-11-22', time: '09:00' }), exp({ id: 's2', date: '2026-11-23', time: '' })], []))
    const days = ['2026-11-20', '2026-11-21', '2026-11-22', '2026-11-23', '2026-11-24']
    const indexed = indexAgendaByDays(events, byDate, days)
    for (const d of days) {
      expect(indexed.get(d) ?? []).toEqual(agendaOn(events, byDate, d))
    }
  })
})

describe('今天頁：重複的跨午夜行程同一天列出兩段', () => {
  const daily = ev({ id: 'night', dateISO: '2026-11-20', endDateISO: '2026-11-21', start: '22:00', end: '06:00', recurrence: 'daily' })

  it('allSegments：延續過來的那段在前，id 加上開始日；原本那段 id 不變', () => {
    const items = agendaOn([daily], new Map(), '2026-11-22', { allSegments: true })
    expect(items.map((i) => [i.id, i.kind === 'event' ? i.span.pos : ''])).toEqual([
      ['night@2026-11-21', 'end'],
      ['night', 'start'],
    ])
  })

  it('沒傳 allSegments（月曆）維持每天一段', () => {
    expect(agendaOn([daily], new Map(), '2026-11-22').map((i) => i.id)).toEqual(['night'])
  })

  it('indexAgendaByDays 傳 allSegments 時跟逐日呼叫 agendaOn 結果一致', () => {
    const days = ['2026-11-20', '2026-11-21', '2026-11-22']
    const indexed = indexAgendaByDays([daily, ev({ id: 'meet', dateISO: '2026-11-22' })], new Map(), days, { allSegments: true })
    for (const d of days) expect(indexed.get(d) ?? []).toEqual(agendaOn([daily, ev({ id: 'meet', dateISO: '2026-11-22' })], new Map(), d, { allSegments: true }))
  })
})
