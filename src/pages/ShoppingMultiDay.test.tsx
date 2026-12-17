import 'fake-indexeddb/auto'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it } from 'vitest'
import { addDays, toLocalISO } from '../core/date'
import { emptyAppData, type Expense } from '../core/schema'
import i18n from '../i18n'
import { useAppStore } from '../store/useAppStore'
import { ShoppingPage } from './ShoppingPage'

// 用今天起的日期：都在本期或之後，不會被自動歸檔進年度記帳本
const today = toLocalISO()
const d1 = today
const d2 = addDays(today, 1)
const d3 = addDays(today, 2)

const renderPage = () => render(<MemoryRouter><ShoppingPage /></MemoryRouter>)

/** 打開新增記帳並切到「多日」 */
async function openMulti() {
  fireEvent.click(screen.getByRole('button', { name: '＋ 新增記帳' }))
  let dialog = await screen.findByRole('dialog', { name: '新增購物記帳' })
  fireEvent.click(within(dialog).getByRole('button', { name: '多日' }))
  dialog = await screen.findByRole('dialog', { name: '新增購物記帳' })
  expect(dialog.querySelector('[data-multi-day-form]')).not.toBeNull()
  return dialog
}

/** 用日期區間選 d1–d3（每天） */
function pickRange(dialog: HTMLElement) {
  fireEvent.click(within(dialog).getByRole('button', { name: '日期區間' }))
  fireEvent.change(within(dialog).getByLabelText('開始日期'), { target: { value: d1 } })
  fireEvent.change(within(dialog).getByLabelText('結束日期'), { target: { value: d3 } })
}

describe('購物記帳：多日新增', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('zh-TW')
    useAppStore.setState(emptyAppData())
  })

  it('新增介面提供單筆、多日、固定週期三種方式', async () => {
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: '＋ 新增記帳' }))
    const dialog = await screen.findByRole('dialog', { name: '新增購物記帳' })
    const group = within(dialog).getByRole('group', { name: '新增方式' })
    expect(within(group).getAllByRole('button').map((b) => b.textContent)).toEqual(['單筆', '多日', '固定週期'])
    expect(within(group).getByRole('button', { name: '單筆' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('固定週期分頁是固定支出範本表單，跟多日新增是不同功能，但留在同一個視窗、可以切回來', async () => {
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: '＋ 新增記帳' }))
    const dialog = await screen.findByRole('dialog', { name: '新增購物記帳' })
    fireEvent.click(within(dialog).getByRole('button', { name: '固定週期' }))
    const recurring = await screen.findByRole('dialog', { name: '新增購物記帳' })
    expect(document.querySelector('[data-multi-day-form]')).toBeNull()
    expect(within(recurring).getByLabelText('扣款頻率')).toBeInTheDocument()
    fireEvent.click(within(recurring).getByRole('button', { name: '多日' }))
    expect(document.querySelector('[data-multi-day-form]')).not.toBeNull()
  })

  it('每筆金額相同：預覽顯示筆數與總金額，確認後每天各建立一筆獨立記帳', async () => {
    renderPage()
    const dialog = await openMulti()
    fireEvent.change(within(dialog).getByLabelText('支出名稱'), { target: { value: '午餐' } })
    pickRange(dialog)
    fireEvent.change(within(dialog).getByLabelText('每筆金額（NT$）'), { target: { value: '120' } })
    fireEvent.click(within(dialog).getByText('付款方式與備註'))
    fireEvent.change(within(dialog).getByLabelText('付款方式'), { target: { value: '信用卡' } })
    expect(dialog.querySelector('[data-multi-summary]')!.textContent).toMatch(/將建立 3 筆 · 合計 \$?.*360/)

    fireEvent.click(within(dialog).getByRole('button', { name: '預覽 3 筆' }))
    const preview = await screen.findByRole('dialog', { name: '確認新增 3 筆支出' })
    expect(within(preview).getByRole('list', { name: '即將建立的支出' }).children).toHaveLength(3)
    expect(preview.querySelector('[data-multi-total]')!.textContent).toMatch(/共 3 筆.*360/)
    // 還沒按確認之前不會寫入任何資料
    expect(useAppStore.getState().shopping).toHaveLength(0)

    fireEvent.click(within(preview).getByRole('button', { name: '確認新增 3 筆' }))
    const { shopping, recurring } = useAppStore.getState()
    expect(shopping).toHaveLength(3)
    expect(recurring).toHaveLength(0)
    expect(shopping.map((e) => e.date).sort()).toEqual([d1, d2, d3])
    for (const e of shopping) {
      expect(e).toMatchObject({ title: '午餐', amt: 120, cat: 'food', payment: '信用卡', done: true })
      expect(e.recurringId).toBeUndefined()
    }
    expect(screen.getByText('已新增 3 筆「午餐」')).toBeInTheDocument()
  })

  it('每筆金額不同：每天可以單獨改金額、快速複製上一筆，並顯示預估總金額', async () => {
    renderPage()
    const dialog = await openMulti()
    fireEvent.change(within(dialog).getByLabelText('支出名稱'), { target: { value: '停車費' } })
    pickRange(dialog)
    fireEvent.change(within(dialog).getByLabelText('每筆金額（NT$）'), { target: { value: '100' } })
    fireEvent.click(within(dialog).getByRole('button', { name: '每筆不同' }))

    const inputs = within(dialog).getAllByLabelText(/的金額$/) as HTMLInputElement[]
    expect(inputs.map((x) => x.value)).toEqual(['100', '100', '100'])
    fireEvent.change(inputs[1]!, { target: { value: '150' } })
    const copyButtons = within(dialog).getAllByRole('button', { name: /沿用上一筆金額$/ })
    expect(copyButtons[0]).toBeDisabled()
    fireEvent.click(copyButtons[2]!)
    expect((within(dialog).getAllByLabelText(/的金額$/) as HTMLInputElement[]).map((x) => x.value)).toEqual(['100', '150', '150'])
    expect(dialog.querySelector('[data-multi-summary]')!.textContent).toMatch(/合計 .*400/)

    fireEvent.click(within(dialog).getByRole('button', { name: '預覽 3 筆' }))
    fireEvent.click(within(await screen.findByRole('dialog', { name: '確認新增 3 筆支出' })).getByRole('button', { name: '確認新增 3 筆' }))
    const byDate = Object.fromEntries(useAppStore.getState().shopping.map((e) => [e.date, e.amt]))
    expect(byDate).toEqual({ [d1]: 100, [d2]: 150, [d3]: 150 })
  })

  it('某一天金額沒填時不能預覽，並指出是哪一天', async () => {
    renderPage()
    const dialog = await openMulti()
    fireEvent.change(within(dialog).getByLabelText('支出名稱'), { target: { value: '午餐' } })
    pickRange(dialog)
    fireEvent.click(within(dialog).getByRole('button', { name: '每筆不同' }))
    const inputs = within(dialog).getAllByLabelText(/的金額$/)
    fireEvent.change(inputs[0]!, { target: { value: '90' } })
    fireEvent.change(inputs[2]!, { target: { value: '90' } })
    fireEvent.click(within(dialog).getByRole('button', { name: '預覽 3 筆' }))
    expect(within(dialog).getByRole('alert').textContent).toMatch(/金額還沒填好/)
    expect(screen.queryByRole('dialog', { name: /確認新增/ })).toBeNull()
    expect(useAppStore.getState().shopping).toHaveLength(0)
  })

  it('確認按鈕連點也只會新增一次', async () => {
    renderPage()
    const dialog = await openMulti()
    fireEvent.change(within(dialog).getByLabelText('支出名稱'), { target: { value: '午餐' } })
    pickRange(dialog)
    fireEvent.change(within(dialog).getByLabelText('每筆金額（NT$）'), { target: { value: '90' } })
    fireEvent.click(within(dialog).getByRole('button', { name: '預覽 3 筆' }))
    const preview = await screen.findByRole('dialog', { name: '確認新增 3 筆支出' })
    const confirm = within(preview).getByRole('button', { name: '確認新增 3 筆' })
    act(() => {
      confirm.click()
      confirm.click()
      confirm.click()
    })
    expect(useAppStore.getState().shopping).toHaveLength(3)
  })

  it('預覽時提醒已經有同名記帳的日期（不阻擋新增）', async () => {
    useAppStore.setState({ shopping: [{ id: 'old', title: '午餐', amt: 90, store: '', cat: 'food', date: d2, time: '', done: true }] })
    renderPage()
    const dialog = await openMulti()
    fireEvent.change(within(dialog).getByLabelText('支出名稱'), { target: { value: '午餐' } })
    pickRange(dialog)
    fireEvent.change(within(dialog).getByLabelText('每筆金額（NT$）'), { target: { value: '90' } })
    fireEvent.click(within(dialog).getByRole('button', { name: '預覽 3 筆' }))
    const preview = await screen.findByRole('dialog', { name: '確認新增 3 筆支出' })
    expect(preview.querySelector('[data-same-title-warn]')).not.toBeNull()
    fireEvent.click(within(preview).getByRole('button', { name: '確認新增 3 筆' }))
    expect(useAppStore.getState().shopping).toHaveLength(4)
  })

  it('新增後在清單上編輯其中一筆，其他日期的紀錄不變', async () => {
    renderPage()
    const dialog = await openMulti()
    fireEvent.change(within(dialog).getByLabelText('支出名稱'), { target: { value: '午餐' } })
    pickRange(dialog)
    fireEvent.change(within(dialog).getByLabelText('每筆金額（NT$）'), { target: { value: '90' } })
    fireEvent.click(within(dialog).getByRole('button', { name: '預覽 3 筆' }))
    fireEvent.click(within(await screen.findByRole('dialog', { name: '確認新增 3 筆支出' })).getByRole('button', { name: '確認新增 3 筆' }))

    const target = useAppStore.getState().shopping.find((e) => e.date === d2)!
    // 明天的那一筆在「全部」檢視收在頂部「即將到來的預排支出」橫幅裡，展開後一樣是每日收據小卡
    const soon = screen.getByRole('button', { name: /即將到來的預排支出/ })
    expect(soon).toHaveAttribute('aria-expanded', 'false')
    expect(soon).toHaveTextContent('共 2 筆')
    expect(document.querySelector(`[data-expense-day="${d2}"]`)).toBeNull()
    fireEvent.click(soon)
    // 卡片內不再重複印日期：從那一天的日卡裡找
    const day = document.querySelector(`[data-expense-day="${d2}"]`) as HTMLElement
    const card = within(day).getByRole('button', { name: /午餐/ })
    fireEvent.click(card)
    const edit = await screen.findByRole('dialog', { name: '編輯記帳' })
    // 編輯畫面沒有新增方式切換，就是一般的單筆編輯
    expect(within(edit).queryByRole('group', { name: '新增方式' })).toBeNull()
    fireEvent.change(within(edit).getByLabelText('總金額（NT$）'), { target: { value: '300' } })
    fireEvent.click(within(edit).getByRole('button', { name: '儲存' }))

    const after = useAppStore.getState().shopping
    expect(after.find((e) => e.id === target.id)!.amt).toBe(300)
    expect(after.filter((e) => e.id !== target.id).map((e) => e.amt)).toEqual([90, 90])
  })

  it('復原可以一次刪掉剛才多日新增的紀錄', async () => {
    renderPage()
    const dialog = await openMulti()
    fireEvent.change(within(dialog).getByLabelText('支出名稱'), { target: { value: '午餐' } })
    pickRange(dialog)
    fireEvent.change(within(dialog).getByLabelText('每筆金額（NT$）'), { target: { value: '90' } })
    fireEvent.click(within(dialog).getByRole('button', { name: '預覽 3 筆' }))
    fireEvent.click(within(await screen.findByRole('dialog', { name: '確認新增 3 筆支出' })).getByRole('button', { name: '確認新增 3 筆' }))
    expect(useAppStore.getState().shopping).toHaveLength(3)
    fireEvent.click(screen.getByRole('button', { name: '復原' }))
    expect(useAppStore.getState().shopping).toHaveLength(0)
  })
})

describe('購物記帳：沿用上次', () => {
  const lastOne: Expense = { id: 'p', title: '停車費', amt: 60, store: '', cat: 'transport', payment: '悠遊卡', currency: 'TWD', date: '2026-11-20', time: '08:00', done: true }

  beforeEach(async () => {
    await i18n.changeLanguage('zh-TW')
    useAppStore.setState({ ...emptyAppData(), shopping: [lastOne] })
  })

  it('單筆新增：帶入名稱、分類、付款方式與金額，日期維持今天，金額可以修改', async () => {
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: '＋ 新增記帳' }))
    const dialog = await screen.findByRole('dialog', { name: '新增購物記帳' })
    fireEvent.click(within(dialog).getByRole('button', { name: '沿用上次「停車費」' }))
    expect(within(dialog).getByPlaceholderText('買了什麼？')).toHaveValue('停車費')
    expect(within(dialog).getByLabelText('付款方式')).toHaveValue('悠遊卡')
    expect(within(dialog).getByLabelText('日期')).toHaveValue(today)
    const amount = within(dialog).getByLabelText('總金額（NT$）')
    expect(amount).toHaveValue(60)
    fireEvent.change(amount, { target: { value: '80' } })
    fireEvent.click(within(dialog).getByRole('button', { name: '儲存' }))
    const created = useAppStore.getState().shopping.find((e) => e.id !== 'p')!
    expect(created).toMatchObject({ title: '停車費', cat: 'transport', payment: '悠遊卡', amt: 80, date: today })
  })

  it('多日新增：帶入名稱與金額，但不帶日期，要使用者自己選', async () => {
    renderPage()
    const dialog = await openMulti()
    fireEvent.click(within(dialog).getByRole('button', { name: '沿用上次「停車費」' }))
    expect(within(dialog).getByLabelText('支出名稱')).toHaveValue('停車費')
    expect(within(dialog).getByLabelText('每筆金額（NT$）')).toHaveValue(60)
    expect(within(dialog).getByLabelText('付款方式')).toHaveValue('悠遊卡')
    expect(dialog.querySelector('[data-multi-count]')!.textContent).toBe('已選 0 天')
    fireEvent.click(within(dialog).getByRole('button', { name: '預覽 0 筆' }))
    expect(within(dialog).getByRole('alert').textContent).toBe('請至少選一個日期')
  })
})
