import 'fake-indexeddb/auto'
import { render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it } from 'vitest'
import { addDays, toLocalISO } from '../core/date'
import { emptyAppData, type CalendarEvent, type Expense, type InventoryItem, type Subscription, type Task } from '../core/schema'
import { spanDayIndex } from '../core/span'
import { todayAlso } from '../core/todayAlso'
import i18n from '../i18n'
import { useAppStore } from '../store/useAppStore'
import { LifePage } from './LifePage'
import { TodayPage } from './TodayPage'

const today = () => toLocalISO()
const task = (p: Partial<Task> & { id: string }): Task => ({ title: p.id, loc: '', date: '', time: '', done: false, ...p })
const sub = (p: Partial<Subscription> & { id: string }): Subscription => ({
  name: p.id,
  plan: '',
  cat: 'other',
  cycle: 'monthly',
  amount: 149,
  currency: 'TWD',
  nextDate: today(),
  payment: '',
  status: 'active',
  note: '',
  ...p,
})
const inv = (p: Partial<InventoryItem> & { id: string }): InventoryItem => ({
  name: p.id,
  unit: '',
  cat: 'home',
  stock: 2,
  minStock: 1,
  lastReplaced: '',
  cycleDays: 0,
  expiry: '',
  openedDate: '',
  paoMonths: 0,
  note: '',
  ...p,
})
const ev = (id: string, extra: Partial<CalendarEvent> = {}): CalendarEvent => ({ id, title: id, dateISO: today(), start: '10:00', end: '11:00', note: '', ...extra })
const empty = { tasks: [], subscriptions: [], inventory: [], shopping: [], archives: [] }

beforeEach(async () => {
  await i18n.changeLanguage('zh-TW')
  useAppStore.setState(emptyAppData())
})

describe('todayAlso：時間軸最上方「今天也要留意」的資料', () => {
  it('緩緩：只列這天沒排時間的；看今天時之前日期沒完成的也列（日期早的在前），完成、刪除與有排時間的不列', () => {
    const d = today()
    const tasks = [
      task({ id: '今天', date: d }),
      task({ id: '有時間', date: d, time: '09:00' }),
      task({ id: '完成了', date: d, done: true }),
      task({ id: '刪掉了', date: d, deletedAt: 1 }),
      task({ id: '前天', date: addDays(d, -2) }),
      task({ id: '大前天', date: addDays(d, -3), time: '08:00' }),
      task({ id: '明天', date: addDays(d, 1) }),
      task({ id: '未排期' }),
    ]
    const r = todayAlso({ ...empty, tasks }, d, d)
    expect(r.items.map((x) => (x.kind === 'task' ? `${x.task.id}${x.earlier ? '（之前）' : ''}` : x.kind))).toEqual(['今天', '大前天（之前）', '前天（之前）'])
    // 看明天：只列明天的，不列之前的
    const tomorrow = todayAlso({ ...empty, tasks }, addDays(d, 1), d)
    expect(tomorrow.items.map((x) => x.id)).toEqual(['also-task-明天'])
  })

  it('緩緩超過上限時收進「還有 N 個」', () => {
    const d = today()
    const tasks = Array.from({ length: 6 }, (_, i) => task({ id: `t${i}`, date: d }))
    const r = todayAlso({ ...empty, tasks }, d, d)
    expect(r.items).toHaveLength(4)
    expect(r.moreTasks).toBe(2)
  })

  it('訂閱：這天扣款的使用中訂閱，已記進記帳簿的標示已記帳；暫停的不列', () => {
    const d = today()
    const shopping: Expense[] = [{ id: 'e1', title: 'Spotify', amt: 149, store: '', cat: 'other', currency: 'TWD', date: d, time: '', done: true, subscriptionId: 'spotify' }]
    const r = todayAlso({ ...empty, shopping, subscriptions: [sub({ id: 'spotify' }), sub({ id: 'netflix' }), sub({ id: '暫停', status: 'paused' }), sub({ id: '下週', nextDate: addDays(d, 7) })] }, d, d)
    expect(r.items.map((x) => (x.kind === 'sub' ? `${x.sub.id}:${x.logged}` : x.kind))).toEqual(['netflix:false', 'spotify:true'])
  })

  it('庫存：只有看今天時才列，到期日近的在前、只是庫存不足的在後', () => {
    const d = today()
    const inventory = [inv({ id: '衛生紙', stock: 0, minStock: 2 }), inv({ id: '牛奶', expiry: addDays(d, 3) }), inv({ id: '充足' }), inv({ id: '優格', expiry: d })]
    const r = todayAlso({ ...empty, inventory }, d, d)
    expect(r.items.map((x) => x.id)).toEqual(['also-inv-優格', 'also-inv-牛奶', 'also-inv-衛生紙'])
    expect(todayAlso({ ...empty, inventory }, addDays(d, 1), d).items).toEqual([])
  })
})

describe('spanDayIndex：跨日行程是第幾天', () => {
  it('三天的行程第二天是「第 2 天／共 3 天」；同一天的行程回傳 null', () => {
    expect(spanDayIndex({ dateISO: '2026-12-20', endDateISO: '2026-12-22' }, '2026-12-21')).toEqual({ day: 2, total: 3 })
    expect(spanDayIndex({ dateISO: '2026-12-20', endDateISO: '' }, '2026-12-20')).toBeNull()
    expect(spanDayIndex({ dateISO: '2026-12-20', endDateISO: '2026-12-22' }, '2026-12-25')).toBeNull()
  })
})

describe('今天頁：整合的時間軸', () => {
  it('時間軸最上方列出緩緩、今天扣款的訂閱與要留意的庫存，各自標出來自哪個功能', () => {
    const d = today()
    useAppStore.setState({
      tasks: [task({ id: '繳期末作品連結', date: d })],
      subscriptions: [sub({ id: 'sp', name: 'Spotify' })],
      inventory: [inv({ id: 'milk', name: '牛奶', expiry: addDays(d, 3) })],
    })
    render(<MemoryRouter><TodayPage /></MemoryRouter>)
    const list = screen.getByRole('list', { name: '今天也要留意' })
    const rows = within(list).getAllByRole('listitem')
    expect(rows.map((r) => r.getAttribute('data-today-also-item'))).toEqual(['task', 'sub', 'inv'])
    expect(within(rows[0]!).getByText('緩緩')).toBeInTheDocument()
    expect(within(rows[1]!).getByText('訂閱')).toBeInTheDocument()
    expect(within(rows[1]!).getByText(/扣款 .*149/)).toBeInTheDocument()
    expect(within(rows[1]!).getByRole('link')).toHaveAttribute('href', '/subscriptions')
    expect(within(rows[2]!).getByText('庫存')).toBeInTheDocument()
    expect(within(rows[2]!).getByText('3 天後到期')).toBeInTheDocument()
    expect(within(rows[2]!).getByText('3 天')).toBeInTheDocument()
    // 沒有行程也不會顯示「今天還沒有安排」的空白提示
    expect(screen.queryByText('今天還沒有安排，點擊新增 ＋')).not.toBeInTheDocument()
  })

  it('行程卡片標示「行程」；跨日行程畫成整列橫條並寫出第幾天', () => {
    const d = today()
    useAppStore.setState({
      events: [ev('期末報告'), ev('台中三天兩夜', { dateISO: addDays(d, -1), endDateISO: addDays(d, 1), start: '', end: '' })],
    })
    render(<MemoryRouter><TodayPage /></MemoryRouter>)
    const card = document.querySelector<HTMLElement>('[data-today-event="期末報告"]')!
    expect(within(card).getByText('行程')).toHaveAttribute('data-module-tag', 'event')
    const strip = document.querySelector<HTMLElement>('[data-today-multiday="台中三天兩夜"]')!
    expect(strip).toHaveClass('basis-full')
    expect(strip).toHaveTextContent('第 2 天／共 3 天')
  })

  it('什麼都沒有時照舊顯示空白提示，不出現「今天也要留意」', () => {
    render(<MemoryRouter><TodayPage /></MemoryRouter>)
    expect(screen.getByText('今天還沒有安排，點擊新增 ＋')).toBeInTheDocument()
    expect(screen.queryByRole('list', { name: '今天也要留意' })).not.toBeInTheDocument()
  })
})

describe('生活頁', () => {
  it('依側邊欄的順序列出各功能入口與一行現況，最下面有設定', () => {
    const d = today()
    useAppStore.setState((s) => ({
      settings: { ...s.settings, navOrder: { collect: ['inventory', 'shopping', 'places', 'reminders', 'subscriptions'] } },
      inventory: [inv({ id: 'milk', expiry: addDays(d, 2) }), inv({ id: 'ok' })],
      subscriptions: [sub({ id: 'sp', nextDate: addDays(d, 3) }), sub({ id: 'one', nextDate: addDays(d, 20) })],
      places: [],
    }))
    render(<MemoryRouter><LifePage /></MemoryRouter>)
    const cards = [...document.querySelectorAll<HTMLAnchorElement>('[data-life-card]')]
    expect(cards.map((a) => a.getAttribute('href'))).toEqual(['/inventory', '/shopping', '/places', '/reminders', '/subscriptions', '/settings'])
    const summary = (key: string) => document.querySelector(`[data-life-card="${key}"] [data-life-summary]`)!.textContent
    expect(summary('inventory')).toBe('1 樣要留意')
    expect(summary('shopping')).toBe('本期還沒有記帳')
    expect(summary('places')).toBe('還沒有地點')
    expect(summary('reminders')).toBe('還沒有提醒')
    expect(summary('subscriptions')).toBe('7 天內 1 筆扣款')
    expect(screen.getByRole('link', { name: /設定/ })).toHaveAttribute('href', '/settings')
  })
})
