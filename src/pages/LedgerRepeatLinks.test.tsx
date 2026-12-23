import 'fake-indexeddb/auto'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { emptyAppData, recurringSchema, subscriptionSchema, type Expense } from '../core/schema'
import i18n from '../i18n'
import { useAppStore } from '../store/useAppStore'
import { useToastStore } from '../store/useToastStore'
import { ShoppingPage } from './ShoppingPage'

const ex = (id: string, p: Partial<Expense>): Expense => ({ id, title: id, amt: 100, store: '', cat: 'food', date: '2026-12-03', time: '', done: true, ...p })

function renderPage() {
  render(
    <MemoryRouter initialEntries={['/shopping']}>
      <Routes>
        <Route path="/shopping" element={<ShoppingPage />} />
        <Route path="/subscriptions" element={<p data-testid="subs-page">訂閱頁</p>} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('記帳：複製到今天、連回固定支出與訂閱', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('zh-TW')
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 11, 4, 20, 0))
  })
  afterEach(() => vi.useRealTimers())

  it('複製到今天：品名、金額、時間、付款方式照舊，日期改今天、維持已付款，可以復原', async () => {
    useAppStore.setState({ ...emptyAppData(), shopping: [ex('搭計程車上班', { amt: 130, time: '08:10', payment: '現金', cat: 'transport' })] })
    renderPage()
    fireEvent.click(screen.getByText('搭計程車上班'))
    const dialog = await screen.findByRole('dialog')
    fireEvent.click(within(dialog).getByRole('button', { name: '複製到今天' }))
    const list = useAppStore.getState().shopping
    expect(list).toHaveLength(2)
    const copy = list.find((x) => x.date === '2026-12-04')!
    expect(copy).toMatchObject({ title: '搭計程車上班', amt: 130, time: '08:10', payment: '現金', done: true })
    const toast = useToastStore.getState().toast!
    expect(toast.message).toBe('已把「搭計程車上班」複製成今天的一筆')
    toast.action!.onClick()
    expect(useAppStore.getState().shopping).toHaveLength(1)
  })

  it('固定支出帶入的那一筆：可以直接打開那個固定支出範本修改', async () => {
    const r = recurringSchema.parse({ id: 'r1', name: '中華電信月費', amount: 599 })
    useAppStore.setState({ ...emptyAppData(), recurring: [r], shopping: [ex('中華電信月費', { amt: 599, recurringId: 'r1', recurringPeriod: '2026-11-10' })] })
    renderPage()
    fireEvent.click(screen.getByText('中華電信月費'))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText(/從固定支出「中華電信月費」帶入/)).toBeInTheDocument()
    fireEvent.click(within(dialog).getByRole('button', { name: '修改固定支出' }))
    const form = await screen.findByRole('dialog')
    expect(within(form).getByDisplayValue('中華電信月費')).toBeInTheDocument()
  })

  it('訂閱入帳的那一筆：可以直接跳到訂閱續費修改；一般的帳不顯示這一區', async () => {
    const sub = subscriptionSchema.parse({ id: 's1', name: 'Netflix', amount: 390 })
    useAppStore.setState({ ...emptyAppData(), subscriptions: [sub], shopping: [ex('Netflix', { amt: 390, subscriptionId: 's1' }), ex('晚餐', { amt: 250 })] })
    renderPage()
    fireEvent.click(screen.getByText('晚餐'))
    let dialog = await screen.findByRole('dialog')
    expect(dialog.querySelector('[data-expense-source]')).toBeNull()
    fireEvent.click(within(dialog).getByText('取消'))
    fireEvent.click(screen.getByText('Netflix'))
    dialog = await screen.findByRole('dialog')
    fireEvent.click(within(dialog).getByRole('button', { name: '前往訂閱續費' }))
    expect(await screen.findByTestId('subs-page')).toBeInTheDocument()
  })

  const openAndSetAmount = async (title: string, amt: string) => {
    fireEvent.click(screen.getByText(title))
    const dialog = await screen.findByRole('dialog')
    fireEvent.change(within(dialog).getByLabelText(/^總金額/), { target: { value: amt } })
    return dialog
  }
  const setupSub = (shopping: Expense[]) => {
    const sub = subscriptionSchema.parse({ id: 's1', name: 'Netflix', amount: 390, currency: 'TWD' })
    useAppStore.setState({ ...emptyAppData(), subscriptions: [sub], shopping })
    renderPage()
  }
  const subAmount = () => useAppStore.getState().subscriptions[0].amount

  it('改最近一期訂閱入帳的金額：訂閱續費的金額預設跟著改，可以復原', async () => {
    setupSub([ex('Netflix', { amt: 390, currency: 'TWD', subscriptionId: 's1' })])
    const dialog = await openAndSetAmount('Netflix', '450')
    expect(within(dialog).getByRole('checkbox', { name: /同時更新訂閱續費的金額/ })).toBeChecked()
    fireEvent.click(within(dialog).getByRole('button', { name: '儲存' }))
    expect(useAppStore.getState().shopping[0].amt).toBe(450)
    expect(subAmount()).toBe(450)
    useToastStore.getState().toast!.action!.onClick()
    expect(subAmount()).toBe(390)
  })

  it('取消勾選時只改這一筆，不動訂閱', async () => {
    setupSub([ex('Netflix', { amt: 390, currency: 'TWD', subscriptionId: 's1' })])
    const dialog = await openAndSetAmount('Netflix', '450')
    fireEvent.click(within(dialog).getByRole('checkbox', { name: /同時更新訂閱續費的金額/ }))
    fireEvent.click(within(dialog).getByRole('button', { name: '儲存' }))
    expect(useAppStore.getState().shopping[0].amt).toBe(450)
    expect(subAmount()).toBe(390)
  })

  it('更正較早一期的帳預設不勾選；之前已改過金額的帳，重新打開可以補勾更新訂閱', async () => {
    setupSub([
      ex('舊的一期', { amt: 390, currency: 'TWD', subscriptionId: 's1', date: '2026-12-01' }),
      ex('新的一期', { amt: 450, currency: 'TWD', subscriptionId: 's1', date: '2026-12-03' }),
    ])
    let dialog = await openAndSetAmount('舊的一期', '330')
    expect(within(dialog).getByRole('checkbox', { name: /同時更新訂閱續費的金額/ })).not.toBeChecked()
    fireEvent.click(within(dialog).getByRole('button', { name: '儲存' }))
    expect(subAmount()).toBe(390)
    fireEvent.click(screen.getByText('新的一期'))
    dialog = await screen.findByRole('dialog')
    const box = within(dialog).getByRole('checkbox', { name: /同時更新訂閱續費的金額/ })
    expect(box).not.toBeChecked()
    fireEvent.click(box)
    fireEvent.click(within(dialog).getByRole('button', { name: '儲存' }))
    expect(subAmount()).toBe(450)
  })

  it('幣別跟訂閱不同（外幣換算後的實際扣款）時不提供更新', async () => {
    setupSub([ex('Netflix', { amt: 390, currency: 'USD', subscriptionId: 's1' })])
    const dialog = await openAndSetAmount('Netflix', '450')
    expect(dialog.querySelector('[data-sync-subscription]')).toBeNull()
    fireEvent.click(within(dialog).getByRole('button', { name: '儲存' }))
    expect(subAmount()).toBe(390)
  })
})
