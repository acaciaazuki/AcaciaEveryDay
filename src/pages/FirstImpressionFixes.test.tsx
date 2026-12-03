import 'fake-indexeddb/auto'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it } from 'vitest'
import { toLocalISO } from '../core/date'
import { emptyAppData } from '../core/schema'
import i18n from '../i18n'
import { useAppStore } from '../store/useAppStore'
import { ShoppingPage } from './ShoppingPage'
import { TodayPage } from './TodayPage'

const renderIn = (ui: React.ReactNode) => render(<MemoryRouter>{ui}</MemoryRouter>)

async function openNewExpense() {
  fireEvent.click(screen.getByRole('button', { name: '＋ 新增記帳' }))
  return screen.findByRole('dialog', { name: '新增購物記帳' })
}

describe('新使用者第一印象修正', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('zh-TW')
    useAppStore.setState(emptyAppData())
  })

  it('記帳填了金額，預設存成已付款，不會變成紅色的待買', async () => {
    renderIn(<ShoppingPage />)
    const dialog = await openNewExpense()
    fireEvent.change(within(dialog).getByPlaceholderText('買了什麼？'), { target: { value: '午餐' } })
    fireEvent.change(within(dialog).getByLabelText('總金額（NT$）'), { target: { value: '120' } })
    expect(within(dialog).getByRole('radio', { name: '已付款' })).toHaveAttribute('aria-checked', 'true')
    fireEvent.click(within(dialog).getByText('儲存'))
    expect(useAppStore.getState().shopping[0]).toMatchObject({ title: '午餐', amt: 120, done: true })
  })

  it('沒填金額時預設待買（當購物清單用），也可以手動改成已付款', async () => {
    renderIn(<ShoppingPage />)
    let dialog = await openNewExpense()
    fireEvent.change(within(dialog).getByPlaceholderText('買了什麼？'), { target: { value: '牛奶' } })
    expect(within(dialog).getByRole('radio', { name: '待買' })).toHaveAttribute('aria-checked', 'true')
    fireEvent.click(within(dialog).getByText('儲存'))
    expect(useAppStore.getState().shopping[0]).toMatchObject({ title: '牛奶', done: false })

    dialog = await openNewExpense()
    fireEvent.change(within(dialog).getByPlaceholderText('買了什麼？'), { target: { value: '朋友請客' } })
    fireEvent.click(within(dialog).getByRole('radio', { name: '已付款' }))
    fireEvent.click(within(dialog).getByText('儲存'))
    expect(useAppStore.getState().shopping[0]).toMatchObject({ title: '朋友請客', done: true })
  })

  it('有金額但手動選待買時照使用者的選擇；編輯時切換狀態會連動補進庫存', async () => {
    useAppStore.setState({
      inventory: [{ id: 'inv1', name: '衛生紙', cat: 'home', unit: '串', stock: 1, minStock: 3, lastReplaced: '', cycleDays: 0, expiry: '', openedDate: '', paoMonths: 0, note: '' }],
    })
    renderIn(<ShoppingPage />)
    const dialog = await openNewExpense()
    fireEvent.change(within(dialog).getByPlaceholderText('買了什麼？'), { target: { value: '衛生紙' } })
    fireEvent.change(within(dialog).getByLabelText('總金額（NT$）'), { target: { value: '199' } })
    fireEvent.click(within(dialog).getByRole('radio', { name: '待買' }))
    fireEvent.click(within(dialog).getByText('儲存'))
    const saved = useAppStore.getState().shopping[0]
    expect(saved).toMatchObject({ amt: 199, done: false })
    expect(useAppStore.getState().inventory[0].stock).toBe(1)

    fireEvent.click(screen.getByRole('button', { name: /衛生紙/ }))
    const edit = await screen.findByRole('dialog', { name: '編輯記帳' })
    fireEvent.click(within(edit).getByRole('radio', { name: '已付款' }))
    fireEvent.click(within(edit).getByText('儲存'))
    expect(useAppStore.getState().shopping[0].done).toBe(true)
    expect(useAppStore.getState().inventory[0].stock).toBe(2)
  })

  it('還沒設定預算時，說明百分比是用預設預算計算；自己設定後就不再顯示', () => {
    const { unmount } = renderIn(<ShoppingPage />)
    expect(screen.getByText(/目前以預設預算 .*20,000 計算/)).toBeInTheDocument()
    unmount()
    useAppStore.setState((s) => ({ settings: { ...s.settings, monthlyBudget: 15000 } }))
    renderIn(<ShoppingPage />)
    expect(screen.queryByText(/目前以預設預算/)).not.toBeInTheDocument()
  })

  it('首頁「個行程」不把購物記帳算進去；完全沒安排時問候語不會說「你有幾件重要的事」', () => {
    const d = toLocalISO()
    useAppStore.setState({ shopping: [{ id: 's1', title: '午餐', amt: 120, store: '', cat: 'food', date: d, time: '12:00', done: true }] })
    const { unmount } = renderIn(<TodayPage />)
    const summary = screen.getByRole('list', { name: '今天的摘要' })
    expect(within(summary).getAllByRole('listitem')[0]).toHaveTextContent('0個行程')
    expect(screen.getByText('今天還很空，想安排什麼就慢慢加，不安排也很好。')).toBeInTheDocument()
    expect(screen.queryByText('你有幾件重要的事，還有足夠的空檔好好呼吸。')).not.toBeInTheDocument()
    unmount()

    useAppStore.setState({ events: [{ id: 'e1', title: '看牙醫', dateISO: d, start: '09:00', end: '10:00', note: '' }] })
    renderIn(<TodayPage />)
    expect(within(screen.getByRole('list', { name: '今天的摘要' })).getAllByRole('listitem')[0]).toHaveTextContent('1個行程')
    expect(screen.getByText('你有幾件重要的事，還有足夠的空檔好好呼吸。')).toBeInTheDocument()
  })

  it('一整天排得很滿時，問候語提醒留時間喘口氣', () => {
    const d = toLocalISO()
    useAppStore.setState({ events: [{ id: 'e1', title: '展場值班', dateISO: d, start: '07:00', end: '22:30', note: '' }] })
    renderIn(<TodayPage />)
    expect(screen.getByText('今天排得滿滿的，記得在中間留一點時間喝口水、喘口氣。')).toBeInTheDocument()
  })
})
