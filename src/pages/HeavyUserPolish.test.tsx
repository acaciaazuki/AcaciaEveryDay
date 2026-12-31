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
    vi.useRealTimers()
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
    // 完成的也留在月曆上（標成已完成），之後才回顧得到
    expect(document.querySelector('[data-calendar-task="c"]')).toHaveAttribute('data-done')
    fireEvent.click(screen.getByRole('gridcell', { name: `${today()}，查看這天的行程` }))
    const dialog = screen.getByRole('dialog')
    expect(within(dialog).getByText('寄包裹')).toBeInTheDocument()
    expect(within(dialog).getByText(/緩緩 · 15:00–15:30/)).toBeInTheDocument()
    fireEvent.click(within(dialog).getByRole('button', { name: '標記為完成：寄包裹' }))
    expect(useAppStore.getState().tasks.find((x) => x.id === 'a')!.done).toBe(true)
  })

  it('手機：格子直接顯示行程標題，放不下時顯示「+N」；點日期跳出底部面板，可以切換前後一天、左右滑動', () => {
    mockPhone(true)
    // 固定在月中：月底執行時「明天」在下個月，月曆上找不到那一格
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-03-10T12:00:00'))
    const t0 = today()
    useAppStore.setState({
      tasks: [task({ id: 'a', title: '明天的事', date: addDays(t0, 1) })],
      events: Array.from({ length: 8 }, (_, i) => ({ id: `e${i}`, title: `行程${i}`, dateISO: t0, start: `0${i}:00`, end: `0${i}:30`, note: '' })),
    })
    wrap(<CalendarPage />)
    // 月曆下方不再固定顯示當日清單
    expect(document.querySelector('[data-day-panel]')).toBeNull()
    const cell = screen.getByRole('gridcell', { name: `${t0}，查看這天的行程` })
    // 只看手機精簡標籤（jsdom 不套用 CSS，桌面版標籤也在 DOM 裡）
    const phoneChips = (el: HTMLElement) => el.querySelector('[data-phone-chips]') as HTMLElement
    // 測試環境量不到格子高度，維持預設 6 筆，其餘 2 筆折成「+2」
    expect(within(phoneChips(cell)).getByText('行程0')).toBeInTheDocument()
    expect(within(phoneChips(cell)).getByText('行程5')).toBeInTheDocument()
    expect(within(phoneChips(cell)).queryByText('行程6')).toBeNull()
    expect(within(phoneChips(cell)).getByText('+2')).toBeInTheDocument()
    expect(within(phoneChips(screen.getByRole('gridcell', { name: `${addDays(t0, 1)}，查看這天的行程` }))).getByText('明天的事')).toBeInTheDocument()

    fireEvent.click(cell)
    const sheet = screen.getByRole('dialog')
    expect(sheet).toHaveAttribute('data-sheet', 'true')
    expect(within(sheet).getByText('行程7')).toBeInTheDocument()
    expect(within(sheet).getByRole('button', { name: '＋ 在這天新增行程' })).toBeInTheDocument()
    fireEvent.click(within(sheet).getByRole('button', { name: '後一天' }))
    expect(within(sheet).getByText('明天的事')).toBeInTheDocument()
    // 往右滑回到前一天（對話框的捲動鎖定也會讀觸控座標，touches 與 changedTouches 都要給）
    const swipe = sheet.querySelector('[data-day-sheet]') as HTMLElement
    const from = { clientX: 50, clientY: 100 }
    const to = { clientX: 200, clientY: 110 }
    fireEvent.touchStart(swipe, { touches: [from], changedTouches: [from] })
    fireEvent.touchEnd(swipe, { touches: [to], changedTouches: [to] })
    expect(within(sheet).queryByText('明天的事')).toBeNull()
    expect(within(sheet).getByText('行程0')).toBeInTheDocument()
  })

  it('今天頁的快速新增認出日期時間，輸入時先提示會排在哪天', () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 11, 8, 10, 0))
    try {
      wrap(<TodayPage />)
      fireEvent.click(screen.getByText('＋ 新增緩緩'))
      const input = screen.getByLabelText('輸入緩緩事項按 Enter…')
      fireEvent.change(input, { target: { value: '明天下午三點去郵局寄包裹' } })
      expect(screen.getByText('會排在 12/9 15:00：去郵局寄包裹')).toBeInTheDocument()
      fireEvent.submit(input.closest('form')!)
      expect(useAppStore.getState().tasks[0]).toMatchObject({ title: '去郵局寄包裹', date: '2026-12-09', time: '15:00' })
    } finally {
      vi.useRealTimers()
    }
  })

  it('購物清單的新增入口只有右上角的「新增記帳」，記帳清單裡沒有另一個快速新增框', () => {
    wrap(<ShoppingPage />)
    expect(document.querySelector('[data-shopping-quick-add]')).toBeNull()
    expect(screen.queryByPlaceholderText(/要買什麼/)).not.toBeInTheDocument()
    expect(screen.getByText('尚無記帳紀錄')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '＋ 新增記帳' }))
    expect(screen.getByRole('dialog')).toBeInTheDocument()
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
    expect(document.querySelector('[data-attention-summary]')).toHaveTextContent('2 項用品需要注意 · ，有 1 項同時需要汰換與補貨')
    expect(screen.getByRole('button', { name: /^待處理/ })).toHaveTextContent('待處理 2')
    expect(screen.getByRole('button', { name: /^全部用品/ })).toHaveTextContent('全部用品 3')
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
