import 'fake-indexeddb/auto'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { emptyAppData, type CalendarEvent } from '../core/schema'
import i18n from '../i18n'
import { useAppStore } from '../store/useAppStore'
import { TodayPage } from './TodayPage'

// 今天是 2026-12-20（週日）早上 10:00，作息預設 07:00–23:00
const TODAY = '2026-12-20'
const ev = (id: string, extra: Partial<CalendarEvent>): CalendarEvent => ({ id, title: id, dateISO: TODAY, start: '', end: '', note: '', ...extra })
const order = () =>
  [...document.querySelectorAll<HTMLElement>('[data-today-event],[data-today-now]')].map((el) => (el.dataset.todayEvent ? el.querySelector('h3')?.textContent : '現在'))

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 11, 20, 10, 0))
  await i18n.changeLanguage('zh-TW')
  useAppStore.setState(emptyAppData())
})
afterEach(() => vi.useRealTimers())

const renderToday = (events: CalendarEvent[]) => {
  useAppStore.setState({ events })
  render(<MemoryRouter><TodayPage /></MemoryRouter>)
}

describe('今天時間軸：跨午夜行程依實際時間排序與延續標記', () => {
  const carry = ev('昨晚大夜班', { dateISO: '2026-12-19', endDateISO: TODAY, start: '22:30', end: '02:00' })
  const meeting = ev('會議', { start: '09:00', end: '10:00' })
  const tonight = ev('今晚大夜班', { endDateISO: '2026-12-21', start: '22:30', end: '02:00' })

  it('昨晚延續過來的排最上面，時間欄標「昨天」不顯示「整天」，卡片上方標出延續自哪裡', () => {
    renderToday([meeting, carry])
    const card = document.querySelector<HTMLElement>('[data-today-event="昨晚大夜班"]')!
    expect(card.dataset.spanPos).toBe('end')
    expect(card.querySelector('[data-today-span-from]')?.textContent).toBe('延續自 昨天 22:30')
    const row = card.closest('li')!
    expect(row.querySelector('[data-today-time-carry]')?.textContent).toBe('昨天')
    expect(row.textContent).not.toContain('整天')
    expect(order()[0]).toBe('昨晚大夜班')
  })

  it('今晚 22:30 開始的排在早上的會議後面，卡片下方標「延續到明天」；「現在」標記在兩者之間', () => {
    renderToday([tonight, meeting])
    expect(order()).toEqual(['會議', '現在', '今晚大夜班'])
    expect(document.querySelector('[data-today-event="今晚大夜班"] [data-today-span-until]')?.textContent).toBe('延續到明天')
  })

  it('延續段 02:00 結束後的空檔從 07:00 起床算起：到 09:00 的會議是 2 小時，不是 7 小時', () => {
    renderToday([carry, meeting])
    expect(screen.getByText(/留給自己的空檔 · 2h/)).toBeInTheDocument()
    expect(screen.queryByText(/留給自己的空檔 · 7h/)).not.toBeInTheDocument()
  })

  it('每天重複的跨午夜行程：昨晚延續的那段與今晚開始的那段都出現', () => {
    renderToday([ev('夜班', { dateISO: '2026-12-10', endDateISO: '2026-12-11', start: '22:00', end: '06:00', recurrence: 'daily' })])
    expect([...document.querySelectorAll<HTMLElement>('[data-today-event="夜班"]')].map((el) => el.dataset.spanPos)).toEqual(['end', 'start'])
  })
})

describe('晚睡作息：午夜分隔線與隔天凌晨的行程', () => {
  const lateSettings = () => ({ ...emptyAppData().settings, rhythm: { wake: '07:00', sleep: '01:00' } })
  const snack = ev('宵夜', { dateISO: '2026-12-21', start: '00:30', end: '00:50' })
  const call = ev('跟朋友通話', { dateISO: '2026-12-21', start: '00:45', end: '01:30' })
  const tooLate = ev('太晚的行程', { dateISO: '2026-12-21', start: '02:00', end: '03:00' })
  const rows = () =>
    [...document.querySelectorAll<HTMLElement>('[data-today-event],[data-today-now],[data-today-midnight]')].map((el) =>
      el.dataset.todayEvent ? el.querySelector('h3')?.textContent ?? el.textContent : el.hasAttribute('data-today-midnight') ? '午夜' : '現在',
    )

  it('就寢 01:00：明天 01:00 前的行程列在「午夜」分隔線下面，時間欄標「明天」，01:00 之後的不列', () => {
    vi.setSystemTime(new Date(2026, 11, 20, 22, 0))
    useAppStore.setState({ settings: lateSettings() })
    renderToday([ev('會議', { start: '09:00', end: '10:00' }), call, tooLate])
    expect(rows()).toEqual(['會議', '現在', '午夜', '跟朋友通話'])
    const row = document.querySelector('[data-today-event="跟朋友通話"]')!.closest('li')!
    expect(row).toHaveAttribute('data-today-next-day')
    expect(row.querySelector('[data-today-time-carry]')?.textContent).toBe('明天 00:45')
  })

  it('過了午夜（00:40，還算 12/20）：「現在」排在分隔線下面、還沒開始的行程前面', () => {
    vi.setSystemTime(new Date(2026, 11, 21, 0, 40))
    useAppStore.setState({ settings: lateSettings() })
    renderToday([snack, call])
    expect(rows().filter((x) => x !== '宵夜')).toEqual(['午夜', '現在', '跟朋友通話'])
  })

  it('就寢在午夜前時沒有分隔線', () => {
    renderToday([snack])
    expect(document.querySelector('[data-today-midnight]')).toBeNull()
  })
})

describe('跨午夜的固定時段（大夜班 22:00–06:00，每週五）', () => {
  const settings = () => ({ ...emptyAppData().settings, busyPeriods: [{ id: 'n', name: '大夜班', enabled: true, days: [5], start: '22:00', end: '06:00' }] })

  it('週五：時段開始處顯示 22:00–06:00，當天不放結束節點', () => {
    vi.setSystemTime(new Date(2026, 11, 18, 10, 0))
    useAppStore.setState({ settings: settings() })
    renderToday([ev('看牙醫', { dateISO: '2026-12-18', start: '14:00', end: '15:00' })])
    expect(document.querySelector('[data-today-work]')?.textContent).toContain('22:00–06:00')
    expect(document.querySelector('[data-today-work-end]')).toBeNull()
  })

  it('週六：昨晚延續過來的時段在 06:00 放結束節點，之後的空檔從 07:00 起床算起', () => {
    vi.setSystemTime(new Date(2026, 11, 19, 6, 30))
    useAppStore.setState({ settings: settings() })
    renderToday([ev('早午餐', { dateISO: '2026-12-19', start: '10:00', end: '11:00' })])
    const end = document.querySelector<HTMLElement>('[data-today-work-end]')!
    expect(end.textContent).toContain('06:00')
    expect(end.textContent).toContain('大夜班')
    expect(screen.getByText(/留給自己的空檔 · 3h/)).toBeInTheDocument()
  })
})
