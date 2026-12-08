import 'fake-indexeddb/auto'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { addDays, toLocalISO } from '../core/date'
import { emptyAppData, type Expense, type InventoryItem, type Task } from '../core/schema'
import i18n from '../i18n'
import { useAppStore } from '../store/useAppStore'
import { CalendarPage } from './CalendarPage'
import { InventoryPage } from './InventoryPage'
import { ShoppingPage } from './ShoppingPage'
import { TasksPage } from './TasksPage'
import { TodayPage } from './TodayPage'

const today = () => toLocalISO()
const task = (p: Partial<Task> & { id: string }): Task => ({ title: p.id, loc: '', date: '', time: '', done: false, ...p })
const expense = (p: Partial<Expense> & { id: string }): Expense => ({ title: p.id, amt: 0, store: '', cat: 'food', date: today(), time: '12:00', done: false, ...p })
const wrap = (el: React.ReactElement) => render(<MemoryRouter>{el}</MemoryRouter>)

/** 模擬手機寬度（max-width: 639px 成立） */
function mockPhone(on: boolean) {
  window.matchMedia = vi.fn().mockImplementation((q: string) => ({
    matches: on && q.includes('max-width'),
    media: q,
    addEventListener: () => {},
    removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia
}

describe('深度使用者回饋', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('zh-TW')
    useAppStore.setState({ ...emptyAppData(), subscriptionsSeeded: true, inventorySeeded: true })
  })
  afterEach(() => {
    // jsdom 本來沒有 matchMedia
    delete (window as { matchMedia?: unknown }).matchMedia
  })

  it('已付款（有金額）的記帳在行事曆不劃線、標示已付款；沒金額的打勾才劃掉', () => {
    useAppStore.setState({ shopping: [expense({ id: '晚餐', amt: 350, done: true }), expense({ id: '牛奶', done: true, time: '13:00' })] })
    wrap(<CalendarPage />)
    fireEvent.click(screen.getByRole('gridcell', { name: `${today()}，查看這天的行程` }))
    const dialog = screen.getByRole('dialog')
    const paid = within(dialog).getByText(/晚餐/)
    expect(paid).not.toHaveClass('line-through')
    expect(paid.closest('button')).toHaveTextContent('已付款')
    const bought = within(dialog).getByText('牛奶')
    expect(bought).toHaveClass('line-through')
    expect(bought.closest('button')).toHaveTextContent('已買到')
  })

  it('有日期的待辦出現在行事曆格子與當天清單，可以直接打勾完成', () => {
    useAppStore.setState({ tasks: [task({ id: 'a', title: '寄包裹', date: today(), time: '15:00' }), task({ id: 'b', title: '沒日期的', date: '' }), task({ id: 'c', title: '做完了', date: today(), done: true })] })
    wrap(<CalendarPage />)
    const chip = document.querySelector('[data-calendar-task="a"]')
    expect(chip).toHaveAttribute('href', '/tasks?open=a')
    expect(document.querySelector('[data-calendar-task="b"]')).toBeNull()
    expect(document.querySelector('[data-calendar-task="c"]')).toBeNull()
    fireEvent.click(screen.getByRole('gridcell', { name: `${today()}，查看這天的行程` }))
    const dialog = screen.getByRole('dialog')
    expect(within(dialog).getByText('寄包裹')).toBeInTheDocument()
    expect(within(dialog).getByText(/待辦 · 15:00–15:30/)).toBeInTheDocument()
    fireEvent.click(within(dialog).getByRole('button', { name: '標記為完成：寄包裹' }))
    expect(useAppStore.getState().tasks.find((x) => x.id === 'a')!.done).toBe(true)
  })

  it('手機：點日期不開對話框，當天清單列在月曆下方，可以切換前後一天、左右滑動', () => {
    mockPhone(true)
    useAppStore.setState({ tasks: [task({ id: 'a', title: '明天的事', date: addDays(today(), 1) })] })
    wrap(<CalendarPage />)
    const panel = document.querySelector('[data-day-panel]') as HTMLElement
    expect(panel).toBeInTheDocument()
    expect(within(panel).queryByText('明天的事')).toBeNull()
    fireEvent.click(within(panel).getByRole('button', { name: '後一天' }))
    expect(within(panel).getByText('明天的事')).toBeInTheDocument()
    // 往右滑回到前一天
    fireEvent.touchStart(panel, { touches: [{ clientX: 50, clientY: 100 }] })
    fireEvent.touchEnd(panel, { changedTouches: [{ clientX: 200, clientY: 110 }] })
    expect(within(panel).queryByText('明天的事')).toBeNull()
    fireEvent.click(screen.getByRole('gridcell', { name: `${addDays(today(), 1)}，查看這天的行程` }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(within(panel).getByText('明天的事')).toBeInTheDocument()
  })

  it('稍後辦快速新增認出日期時間，輸入時先提示會排在哪天', () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 11, 8, 10, 0))
    try {
      wrap(<TasksPage />)
      const input = screen.getByLabelText('快速新增待辦')
      fireEvent.change(input, { target: { value: '明天下午三點去郵局寄包裹' } })
      expect(screen.getByText('會排在 12/9 15:00：去郵局寄包裹')).toBeInTheDocument()
      fireEvent.submit(input.closest('form')!)
      expect(useAppStore.getState().tasks[0]).toMatchObject({ title: '去郵局寄包裹', date: '2026-12-09', time: '15:00' })
    } finally {
      vi.useRealTimers()
    }
  })

  it('購物清單可以直接打字加一筆待買', () => {
    wrap(<ShoppingPage />)
    const input = screen.getByLabelText('快速新增待買')
    fireEvent.change(input, { target: { value: '牛奶' } })
    fireEvent.submit(input.closest('form')!)
    expect(useAppStore.getState().shopping[0]).toMatchObject({ title: '牛奶', amt: 0, done: false, date: today(), cat: 'other' })
    expect(input).toHaveValue('')
  })

  it('庫存頁說清楚側邊欄的數字：同一件又要汰換又要補貨只算一次', () => {
    const item = (p: Partial<InventoryItem> & { id: string }): InventoryItem =>
      ({ name: p.id, cat: 'daily', stock: 5, minStock: 1, unit: '個', note: '', ...p }) as InventoryItem
    useAppStore.setState({
      inventory: [
        item({ id: '兩種都要', stock: 0, cycleDays: 30, lastReplaced: addDays(today(), -40) }),
        item({ id: '只缺貨', stock: 0 }),
        item({ id: '沒事' }),
      ],
    })
    wrap(<InventoryPage />)
    expect(document.querySelector('[data-attention-summary]')).toHaveTextContent('共 2 項用品需要注意（側邊欄的數字）。 其中 1 項同時要汰換又要補貨，上面兩格都會算到。')
  })

  it('今天頁的進度條把已經過去的時間也畫出來，跟「還有 N 小時空檔」對得起來', () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 11, 8, 22, 0))
    try {
      wrap(<TodayPage />)
      expect(document.querySelector('[data-rhythm-passed]')).toHaveTextContent('已過 15 小時')
      expect(document.querySelector('[data-rhythm-passed-bar]')).toBeInTheDocument()
    } finally {
      vi.useRealTimers()
    }
  })
})
