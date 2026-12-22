import 'fake-indexeddb/auto'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { emptyAppData, type Expense } from '../core/schema'
import i18n from '../i18n'
import { useAppStore } from '../store/useAppStore'
import { ShoppingPage } from './ShoppingPage'

const d = '2026-12-04'
const ex = (id: string, p: Partial<Expense>): Expense => ({ id, title: id, amt: 100, store: '', cat: 'food', date: d, time: '', done: true, ...p })

describe('記帳清單的篩選加強', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('zh-TW')
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 11, 4, 20, 0))
    useAppStore.setState({
      ...emptyAppData(),
      shopping: [
        ex('通勤', { amt: 130, payment: '現金', cat: 'transport' }),
        ex('機車', { amt: 55_000, payment: '現金', cat: 'transport' }),
        ex('晚餐', { amt: 250, payment: 'LINE Pay' }),
        ex('電信月費', { amt: 599, payment: '信用卡', cat: 'housing', recurringId: 'r1' }),
      ],
    })
  })
  afterEach(() => vi.useRealTimers())

  const rows = () => [...screen.getByRole('list', { name: '記帳清單' }).querySelectorAll('[data-expense-row] strong')].map((x) => x.textContent)

  it('付款方式篩選：只列出本期用過的付款方式，選了只看那一種，並顯示篩選後合計', () => {
    render(<MemoryRouter><ShoppingPage /></MemoryRouter>)
    const select = screen.getByRole('combobox', { name: /付款方式/ })
    expect(within(select).getAllByRole('option').map((o) => o.textContent)).toEqual(['全部', '現金', 'LINE Pay', '信用卡'])
    expect(document.querySelector('[data-filtered-total]')).toBeNull()
    fireEvent.change(select, { target: { value: '現金' } })
    expect(rows().sort()).toEqual(['機車', '通勤'].sort())
    expect(document.querySelector('[data-filtered-total]')).toHaveTextContent('篩選後合計 NT$55,130')
  })

  it('不含大額、不含固定支出可以一起用，合計跟著變', () => {
    render(<MemoryRouter><ShoppingPage /></MemoryRouter>)
    fireEvent.click(screen.getByRole('button', { name: /不含大額/ }))
    expect(rows()).not.toContain('機車')
    fireEvent.click(screen.getByRole('button', { name: '不含固定支出' }))
    expect(rows().sort()).toEqual(['晚餐', '通勤'].sort())
    expect(screen.getByRole('button', { name: '不含固定支出' })).toHaveAttribute('aria-pressed', 'true')
    expect(document.querySelector('[data-filtered-total]')).toHaveTextContent('篩選後合計 NT$380')
  })

  it('代購待轉帳：清單上顯示「待轉帳 · 對象」，點一下變成已結清；「待轉帳 N 筆」篩選只看還沒收回的', () => {
    useAppStore.setState({
      shopping: [
        ex('OK繃', { amt: 89, owedBy: '小惠姊' }),
        ex('透氣膠帶', { amt: 129, owedBy: '小惠姊' }),
        ex('晚餐', { amt: 250 }),
      ],
    })
    render(<MemoryRouter><ShoppingPage /></MemoryRouter>)
    const filter = screen.getByRole('button', { name: /待轉帳 2 筆/ })
    expect(filter).toHaveTextContent('NT$218')
    fireEvent.click(filter)
    expect(rows().sort()).toEqual(['OK繃', '透氣膠帶'].sort())
    fireEvent.click(filter)
    const chips = screen.getAllByRole('button', { name: '把 小惠姊 這筆標記為已結清' })
    expect(chips).toHaveLength(2)
    expect(chips[0]).toHaveTextContent('待轉帳 · 小惠姊')
    fireEvent.click(chips[0]!)
    const settled = useAppStore.getState().shopping.filter((x) => x.owedSettled)
    expect(settled).toHaveLength(1)
    expect(screen.getByRole('button', { name: /待轉帳 1 筆/ })).toHaveTextContent('NT$')
    expect(document.querySelectorAll('[data-owed-chip="settled"]')).toHaveLength(1)
  })

  it('編輯視窗可以填代購對象；清掉對象時已結清也一起清掉', async () => {
    useAppStore.setState({ shopping: [ex('OK繃', { amt: 89 })] })
    render(<MemoryRouter><ShoppingPage /></MemoryRouter>)
    fireEvent.click(screen.getByText('OK繃'))
    const dialog = await screen.findByRole('dialog')
    fireEvent.change(within(dialog).getByLabelText('幫誰代購／代墊'), { target: { value: ' 小惠姊 ' } })
    fireEvent.click(within(dialog).getByLabelText('已經收回，已結清'))
    fireEvent.click(within(dialog).getByText('儲存'))
    expect(useAppStore.getState().shopping[0]).toMatchObject({ owedBy: '小惠姊', owedSettled: true })
    fireEvent.click(screen.getByText('OK繃'))
    const again = await screen.findByRole('dialog')
    fireEvent.change(within(again).getByLabelText('幫誰代購／代墊'), { target: { value: '' } })
    fireEvent.click(within(again).getByText('儲存'))
    const saved = useAppStore.getState().shopping[0]!
    expect(saved.owedBy).toBeUndefined()
    expect(saved.owedSettled).toBeUndefined()
  })
})
