import 'fake-indexeddb/auto'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it } from 'vitest'
import i18n from '../i18n'
import { toLocalISO } from '../core/date'
import { emptyAppData, type Expense } from '../core/schema'
import { useAppStore } from '../store/useAppStore'
import { useLastViewed } from '../store/useLastViewed'
import { ShoppingPage } from './ShoppingPage'

const exp = (id: string, title: string, date: string, extra: Partial<Expense> = {}): Expense => ({ id, title, amt: 100, store: '', cat: 'food', date, time: '', done: true, ...extra })
const setup = () =>
  render(
    <MemoryRouter initialEntries={['/shopping']}>
      <ShoppingPage />
    </MemoryRouter>,
  ).container
const row = (c: HTMLElement, id: string) => c.querySelector<HTMLElement>(`[data-expense="${id}"], [data-expense-row="${id}"]`)!
const open = (c: HTMLElement, id: string) => fireEvent.click(row(c, id).querySelector('[data-open-expense]')!)
const period = (c: HTMLElement, start: string) => c.querySelector<HTMLElement>(`[data-ledger-period="${start}"]`)!

describe('記帳看到哪裡', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('zh-TW')
    useLastViewed.setState({ entries: {}, period: null })
    const today = toLocalISO()
    useAppStore.setState({
      ...emptyAppData(),
      shopping: [exp('n1', '今天的早餐', today, { time: '08:00' }), exp('n2', '今天的午餐', today, { time: '12:00' })],
      archives: [
        { start: '2025-09-10', end: '2025-10-09', archivedAt: 0, expenses: [exp('b', '超市', '2025-09-12'), exp('a', '早餐店', '2025-09-11'), exp('c', '咖啡', '2025-09-13')] },
        { start: '2025-08-10', end: '2025-09-09', archivedAt: 0, expenses: [exp('d', '電影', '2025-08-20')] },
      ],
    })
  })

  it('年度記帳簿每一期和每一筆都有編號，依畫面順序', () => {
    const c = setup()
    expect([...c.querySelectorAll('[data-period-no]')].map((x) => x.textContent)).toEqual(['1', '2'])
    expect(['a', 'b', 'c'].map((id) => row(c, id).querySelector('[data-row-no]')?.textContent)).toEqual(['1', '2', '3'])
    expect(row(c, 'd').querySelector('[data-row-no]')).toHaveTextContent('1')
  })

  it('點過的那一筆與那一期會標出來，每一期各自記得', () => {
    const c = setup()
    expect(c.querySelector('[data-last-viewed]')).toBeNull()
    open(c, 'b')
    fireEvent.click(screen.getByRole('button', { name: '取消' }))
    expect(within(row(c, 'b')).getByText('剛剛看到這裡')).toBeInTheDocument()
    expect(within(period(c, '2025-09-10')).getByText('看到第 2 筆')).toBeInTheDocument()

    open(c, 'd')
    fireEvent.click(screen.getByRole('button', { name: '取消' }))
    expect(within(period(c, '2025-08-10')).getByText('看到第 1 筆')).toBeInTheDocument()
    expect(within(period(c, '2025-09-10')).getByText('看到第 2 筆')).toBeInTheDocument()
    expect(period(c, '2025-08-10')).toHaveClass('ring-1')
    expect(period(c, '2025-09-10')).not.toHaveClass('ring-1')
  })

  it('編輯框可以換上一筆、下一筆，頭尾不能再換', () => {
    const c = setup()
    open(c, 'a')
    expect(screen.getByText('第 1 筆，共 3 筆')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '上一筆' })).toBeDisabled()
    fireEvent.click(screen.getByRole('button', { name: '下一筆' }))
    expect(screen.getByDisplayValue('超市')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '下一筆' }))
    expect(screen.getByDisplayValue('咖啡')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '下一筆' })).toBeDisabled()
    expect(useLastViewed.getState().entries['2025-09-10']).toBe('c')
  })

  it('換筆後焦點留在編輯框的「下一筆」，可以用鍵盤連續換；關閉後回到最後那一筆', async () => {
    const c = setup()
    const button = row(c, 'a').querySelector<HTMLElement>('[data-open-expense]')!
    button.focus()
    fireEvent.click(button)
    fireEvent.click(screen.getByRole('button', { name: '下一筆' }))
    await new Promise((r) => setTimeout(r, 60))
    expect(screen.getByRole('button', { name: '下一筆' })).toHaveFocus()
    fireEvent.click(screen.getByRole('button', { name: '取消' }))
    await new Promise((r) => setTimeout(r, 90))
    expect(row(c, 'b').querySelector('[data-open-expense]')).toHaveFocus()
  })

  it('有修改時按鈕會寫明先儲存，換到下一筆後修改還在', () => {
    const c = setup()
    open(c, 'a')
    fireEvent.change(screen.getByDisplayValue('早餐店'), { target: { value: '早餐店二店' } })
    fireEvent.click(screen.getByRole('button', { name: '儲存並看下一筆' }))
    expect(screen.getByDisplayValue('超市')).toBeInTheDocument()
    const saved = useAppStore.getState().archives.find((a) => a.start === '2025-09-10')!.expenses
    expect(saved.map((e) => e.title).sort()).toEqual(['咖啡', '早餐店二店', '超市'].sort())
  })

  it('品名清空時不換筆，留在原本那一筆並說明原因', () => {
    const c = setup()
    open(c, 'a')
    fireEvent.change(screen.getByDisplayValue('早餐店'), { target: { value: '' } })
    fireEvent.click(screen.getByRole('button', { name: '儲存並看下一筆' }))
    expect(screen.getByText('第 1 筆，共 3 筆')).toBeInTheDocument()
    expect(useAppStore.getState().archives[0].expenses.some((e) => e.title === '早餐店')).toBe(true)
  })

  it('本期清單也有編號、標記與換筆', () => {
    const c = setup()
    expect(['n1', 'n2'].map((id) => row(c, id).querySelector('[data-row-no]')?.textContent)).toEqual(['1', '2'])
    open(c, 'n1')
    fireEvent.click(screen.getByRole('button', { name: '下一筆' }))
    expect(screen.getByDisplayValue('今天的午餐')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '取消' }))
    expect(within(row(c, 'n2')).getByText('剛剛看到這裡')).toBeInTheDocument()
    expect(row(c, 'n1').querySelector('[data-last-viewed]')).toBeNull()
  })
})
