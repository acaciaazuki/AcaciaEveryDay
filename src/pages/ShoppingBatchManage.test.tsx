import 'fake-indexeddb/auto'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it } from 'vitest'
import i18n from '../i18n'
import { rollbackInstallments } from '../core/recurring'
import { emptyAppData, type Expense, type Recurring } from '../core/schema'
import { useAppStore } from '../store/useAppStore'
import { ShoppingPage } from './ShoppingPage'

const tpl = (id: string, patch: Partial<Recurring> = {}): Recurring => ({ id, name: id, cat: 'housing', amount: 1000, currency: 'TWD', day: 15, batchMonths: 1, freq: 'monthly', note: '', done: false, ...patch })
const page = () => render(<MemoryRouter><ShoppingPage /></MemoryRouter>)
const importAll = () => {
  fireEvent.click(screen.getByRole('button', { name: /批次加入固定支出/ }))
  fireEvent.click(within(screen.getByRole('dialog')).getByText(/^確認加入/))
}
const openManage = () => {
  fireEvent.click(screen.getByRole('button', { name: /批次管理支出/ }))
  return screen.getByRole('dialog', { name: '批次管理支出' })
}

describe('批次管理支出：分期期數退回', () => {
  const inst = (n: number): Expense => ({ id: `e${n}`, title: '', amt: 1, store: '', cat: 'loan', date: '2026-12-01', time: '', done: false, recurringId: 'r', installment: n })
  const r = tpl('r', { installments: { total: 12, next: 6 } })
  it('刪到最新的連續幾期時退回到最早被刪的那期', () => {
    expect(rollbackInstallments([r], [inst(5), inst(4), inst(2)])[0]!.installments).toEqual({ total: 12, next: 4 })
  })
  it('只刪中間某一期時維持原狀', () => {
    expect(rollbackInstallments([r], [inst(3)])[0]).toBe(r)
  })
  it('付清的範本被刪掉最後一期時取消完成', () => {
    const paid = tpl('r', { installments: { total: 5, next: 6 }, done: true })
    expect(rollbackInstallments([paid], [inst(5)])[0]).toMatchObject({ done: false, installments: { next: 5 } })
  })
})

describe('ShoppingPage：批次管理支出', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('zh-TW')
    useAppStore.setState(emptyAppData())
  })

  it('沒有批次加入的款項時不顯示入口', () => {
    page()
    expect(screen.queryByRole('button', { name: /批次管理支出/ })).toBeNull()
  })

  it('一次修改同一個範本的所有款項（含之後各期），留空的欄位不改', () => {
    useAppStore.setState({ recurring: [tpl('房租', { amount: 12000, batchMonths: 3 }), tpl('網路', { amount: 699, note: '光世代' })] })
    page()
    importAll()
    const dialog = openManage()
    const rent = within(dialog).getByRole('region', { name: '房租' })
    expect(within(rent).getAllByText('之後各期')).toHaveLength(2)
    fireEvent.click(within(dialog).getByLabelText('全選「房租」'))
    expect(within(dialog).getByText('已選 3 筆')).toBeInTheDocument()
    fireEvent.click(within(dialog).getByText('套用修改（3 筆）'))
    expect(within(dialog).getByText('請填寫要修改的金額或備註')).toBeInTheDocument()
    fireEvent.change(within(dialog).getByLabelText('新金額'), { target: { value: '12500' } })
    fireEvent.click(within(dialog).getByText('套用修改（3 筆）'))
    const { shopping } = useAppStore.getState()
    expect(shopping.filter((e) => e.recurringId === '房租').map((e) => e.amt)).toEqual([12500, 12500, 12500])
    expect(shopping.find((e) => e.recurringId === '網路')).toMatchObject({ amt: 699, note: '光世代' })
    expect(screen.getByText('已修改 3 筆支出')).toBeInTheDocument()
  })

  it('勾選後刪除要再確認；刪掉最新的分期款會退回期數，可以重新批次加入', () => {
    useAppStore.setState({ recurring: [tpl('手機分期', { cat: 'loan', batchMonths: 3, installments: { total: 6, next: 1 } })] })
    page()
    importAll()
    expect(useAppStore.getState().recurring[0]!.installments).toEqual({ total: 6, next: 4 })
    const dialog = openManage()
    const boxes = within(within(dialog).getByRole('region', { name: '手機分期' })).getAllByRole('checkbox')
    // 第 1 個是全選，之後依日期排序：第 1、2、3 期
    fireEvent.click(boxes[2]!)
    fireEvent.click(boxes[3]!)
    fireEvent.click(within(dialog).getByText('刪除所選（2 筆）'))
    expect(useAppStore.getState().shopping).toHaveLength(3)
    fireEvent.click(within(within(dialog).getByRole('alert')).getByText('刪除'))
    const st = useAppStore.getState()
    expect(st.shopping.map((e) => e.installment)).toEqual([1])
    expect(st.recurring[0]!.installments).toEqual({ total: 6, next: 2 })
    expect(screen.getByText('已刪除 2 筆支出')).toBeInTheDocument()
  })

  it('全部刪光後顯示空白說明', () => {
    useAppStore.setState({ recurring: [tpl('房租')] })
    page()
    importAll()
    const dialog = openManage()
    fireEvent.click(within(dialog).getByLabelText('全選「房租」'))
    fireEvent.click(within(dialog).getByText('刪除所選（1 筆）'))
    fireEvent.click(within(within(dialog).getByRole('alert')).getByText('刪除'))
    expect(within(dialog).getByText(/目前沒有批次加入的支出/)).toBeInTheDocument()
  })
})
