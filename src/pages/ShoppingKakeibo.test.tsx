import 'fake-indexeddb/auto'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import i18n from '../i18n'
import { ShoppingCard } from '../components/ShoppingAgenda'
import { addDays } from '../core/date'
import { billingPeriod, displayTime, groupExpensesByDay } from '../core/expenses'
import { agendaOn, indexByDate, shoppingEntries } from '../core/shoppingAgenda'
import { emptyAppData, type Expense } from '../core/schema'
import { useAppStore } from '../store/useAppStore'
import { ShoppingPage } from './ShoppingPage'

const ex = (id: string, patch: Partial<Expense> = {}): Expense => ({ id, title: id, amt: 100, store: '', cat: 'food', date: '2026-12-17', time: '', done: false, ...patch })
const page = () => render(<MemoryRouter><ShoppingPage /></MemoryRouter>)

describe('家計簿：依日期分組與日內順序', () => {
  it('日期新到舊、沒有日期的放最後；同一天依時間，再依上班 → 一般 → 下班', () => {
    // 清單資料是新記的在前：下班那筆先被記進來也一樣排在上班後面
    const days = groupExpensesByDay([
      ex('搭計程車上班', { cat: 'transport', time: '12:00' }),
      ex('午餐', { time: '12:00' }),
      ex('搭計程車下班', { cat: 'transport', time: '12:00' }),
      ex('昨天的早餐', { date: '2026-12-16', time: '08:00' }),
      ex('沒日期', { date: '' }),
    ])
    expect(days.map((d) => d.date)).toEqual(['2026-12-17', '2026-12-16', ''])
    expect(days[0]!.expenses.map((e) => e.title)).toEqual(['搭計程車上班', '午餐', '搭計程車下班'])
  })

  it('時間不同時照時間先後', () => {
    const [day] = groupExpensesByDay([ex('晚上加油', { time: '19:30' }), ex('早上咖啡', { time: '08:10' })])
    expect(day!.expenses.map((e) => e.title)).toEqual(['早上咖啡', '晚上加油'])
  })

  it('系統預設補上的 12:00、00:00 不顯示，使用者指定的時段照常顯示', () => {
    expect(displayTime('12:00')).toBe('')
    expect(displayTime('00:00')).toBe('')
    expect(displayTime('')).toBe('')
    expect(displayTime('13:30')).toBe('13:30')
  })

  it('行事曆同一時間的兩筆記帳也依上班 → 下班排序', () => {
    const byDate = indexByDate(shoppingEntries([ex('搭計程車下班', { cat: 'transport' }), ex('搭計程車上班', { cat: 'transport' })], []))
    expect(agendaOn([], byDate, '2026-12-17').map((i) => i.id)).toEqual(['shop-搭計程車上班', 'shop-搭計程車下班'])
  })
})

describe('家計簿：每日收據小卡與預排橫幅', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('zh-TW')
    useAppStore.setState(emptyAppData())
    // 固定在本期中間，今天之後還有幾天屬於本期
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(`${billingPeriod(new Date(2026, 11, 17)).start.slice(0, 8)}17T19:00`))
  })
  afterEach(() => vi.useRealTimers())

  it('日卡頂部顯示日期與當日小計；帳目內不重複年月日、不顯示預設 12:00，次要資訊是中性灰的「分類 · 付款方式」', () => {
    useAppStore.setState({
      shopping: [
        ex('搭計程車上班', { cat: 'transport', amt: 130, time: '12:00', payment: '現金' }),
        ex('搭計程車下班', { cat: 'transport', amt: 140, time: '12:00', payment: '現金' }),
        ex('買郵票', { amt: 20, time: '13:30', cat: 'other' }),
      ],
    })
    page()
    const day = document.querySelector('[data-expense-day="2026-12-17"]') as HTMLElement
    expect(within(day).getByRole('heading').textContent).toBe('12月17日 週四 · 今天')
    expect(day.querySelector('[data-day-subtotal]')).toHaveTextContent('當日小計 NT$290')
    expect(day).not.toHaveTextContent('2026-12-17')
    expect(day).not.toHaveTextContent('12:00')
    expect(day).toHaveTextContent('13:30')
    const taxi = within(day).getByText('搭計程車上班').closest('li') as HTMLElement
    expect(taxi).toHaveTextContent('行 · 現金')
    expect(taxi.querySelector('small')).toHaveClass('text-muted')
    // 交通的列左側是交通圖示徽章
    expect(taxi.querySelector('[data-expense-badge] [data-icon-name="transport"]')).not.toBeNull()
    expect([...day.querySelectorAll('[data-expense-row] strong')].map((x) => x.textContent)).toEqual(['搭計程車上班', '搭計程車下班', '買郵票'])
  })

  it('「全部」檢視收合今天之後的預排款項；「待買」檢視完整展開', () => {
    const today = '2026-12-17'
    useAppStore.setState({
      shopping: [ex('今天午餐', { date: today }), ex('明天午餐', { date: addDays(today, 1), recurringId: 'r' }), ex('後天加油', { date: addDays(today, 2), amt: 500 })],
    })
    page()
    const soon = screen.getByRole('button', { name: /即將到來的預排支出/ })
    expect(soon).toHaveTextContent('共 2 筆 · 預估 NT$600')
    expect(soon).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByText('明天午餐')).toBeNull()
    expect(screen.getByRole('list', { name: '記帳清單' })).toHaveTextContent('今天午餐')
    fireEvent.click(soon)
    expect(within(screen.getByRole('list', { name: '即將到來的預排支出' })).getByText('明天午餐')).toBeInTheDocument()
    fireEvent.click(soon)

    fireEvent.click(screen.getByRole('button', { name: '待買' }))
    expect(screen.queryByRole('button', { name: /即將到來的預排支出/ })).toBeNull()
    const list = screen.getByRole('list', { name: '記帳清單' })
    expect(list.querySelectorAll('[data-expense-row]')).toHaveLength(3)
    expect(within(list).getByText('明天午餐').closest('li')).toHaveTextContent('食 · 固定')
  })
})

describe('行事曆：記帳標籤依分類顯示', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('zh-TW')
  })
  it('交通類的記帳顯示「行」與交通圖示，不再是「購物」與購物車', () => {
    render(
      <MemoryRouter>
        <ShoppingCard entry={{ id: 't', archived: false, expense: ex('搭計程車下班', { cat: 'transport', amt: 140 }) }} onOpen={() => {}} />
      </MemoryRouter>,
    )
    const tag = document.querySelector('[data-entry-tag]') as HTMLElement
    expect(tag).toHaveTextContent('行')
    expect(tag).not.toHaveTextContent('購物')
  })
  it('「其他」分類沒有自訂名稱時維持「購物」', () => {
    render(
      <MemoryRouter>
        <ShoppingCard entry={{ id: 'o', archived: false, expense: ex('衛生紙', { cat: 'other' }) }} onOpen={() => {}} />
      </MemoryRouter>,
    )
    expect(document.querySelector('[data-entry-tag]')).toHaveTextContent('購物')
  })
})
