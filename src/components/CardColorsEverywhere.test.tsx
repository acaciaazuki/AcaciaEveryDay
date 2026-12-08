import 'fake-indexeddb/auto'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { emptyAppData } from '../core/schema'
import i18n from '../i18n'
import { InventoryPage } from '../pages/InventoryPage'
import { PlacesPage } from '../pages/PlacesPage'
import { RemindersPage } from '../pages/RemindersPage'
import { ShoppingPage } from '../pages/ShoppingPage'
import { SubscriptionsPage } from '../pages/SubscriptionsPage'
import { TasksPage } from '../pages/TasksPage'
import { useAppStore } from '../store/useAppStore'
import { billingPeriod } from '../core/expenses'
import { buildImports } from '../core/recurring'
import type { Recurring } from '../core/schema'
import { BatchEventsDialog } from './BatchEventsDialog'
import { RecurringFormDialog, RecurringListDialog } from './RecurringDialogs'
import { EventDialog } from './EventDialog'

/** 在對話框裡用自訂選色器設定背景色與文字色 */
const pickCustom = (dialog: HTMLElement, bg: string, text: string) => {
  fireEvent.change(within(dialog).getByLabelText('自訂背景色'), { target: { value: bg } })
  fireEvent.change(within(dialog).getByLabelText('自訂文字色'), { target: { value: text } })
}

describe('所有卡片顏色設定都能自訂背景色與文字色', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('zh-TW')
    useAppStore.setState(emptyAppData())
  })

  it('購物記帳：自訂顏色可以存檔', async () => {
    render(<MemoryRouter><ShoppingPage /></MemoryRouter>)
    fireEvent.click(screen.getByRole('button', { name: '＋ 新增記帳' }))
    const dialog = await screen.findByRole('dialog', { name: '新增購物記帳' })
    fireEvent.change(within(dialog).getByPlaceholderText('買了什麼？'), { target: { value: '晚餐' } })
    pickCustom(dialog, '#2f4f43', '#ffffff')
    expect(within(dialog).getByTestId('card-color-preview')).toHaveTextContent('晚餐')
    fireEvent.click(within(dialog).getByRole('button', { name: '儲存' }))
    expect(useAppStore.getState().shopping[0]).toMatchObject({ title: '晚餐', bgColor: '#2f4f43', titleColor: '#ffffff' })
  })

  it('最愛地點：新增文字顏色欄位，存檔後卡片套用背景色與文字色', () => {
    render(<MemoryRouter><PlacesPage /></MemoryRouter>)
    fireEvent.click(screen.getByText('＋ 新增地點'))
    const dialog = screen.getByRole('dialog')
    fireEvent.change(within(dialog).getByLabelText('地點名稱'), { target: { value: '咖啡店' } })
    pickCustom(dialog, '#2f4f43', '#ffffff')
    fireEvent.click(within(dialog).getByRole('button', { name: '儲存' }))
    expect(useAppStore.getState().places[0]).toMatchObject({ name: '咖啡店', bgColor: '#2f4f43', titleColor: '#ffffff' })
    const li = screen.getByText('咖啡店').closest('li')!
    expect(li).toHaveStyle({ color: 'rgb(255, 255, 255)' })
    expect(li.getAttribute('style')).toMatch(/background: rgb\(47, 79, 67\)/)
  })

  it('最愛地點：沒自訂顏色的卡片維持原本的白底', () => {
    useAppStore.setState({ places: [{ id: 'p', name: '書店', cat: 'other', address: '', hours: '', note: '', url: '', bgColor: '#ffffff' }] })
    render(<MemoryRouter><PlacesPage /></MemoryRouter>)
    expect(screen.getByText('書店').closest('li')!.getAttribute('style')).toMatch(/var\(--color-paper\)/)
  })

  it('行程：自訂顏色可以存檔，且不會多出第二個預覽', () => {
    render(<EventDialog event={null} date="2026-12-10" onClose={vi.fn()} />)
    const dialog = screen.getByRole('dialog')
    fireEvent.change(within(dialog).getByLabelText('要做什麼？'), { target: { value: '看展' } })
    pickCustom(dialog, '#2f4f43', '#ffffff')
    expect(within(dialog).queryByTestId('card-color-preview')).toBeNull()
    fireEvent.click(within(dialog).getByRole('button', { name: '儲存' }))
    expect(useAppStore.getState().events[0]).toMatchObject({ title: '看展', bgColor: '#2f4f43', titleColor: '#ffffff' })
  })

  it('批次新增行程：也有自訂選色器', () => {
    render(<BatchEventsDialog initialYear={2026} initialMonth={11} onClose={vi.fn()} />)
    const dialog = screen.getByRole('dialog')
    expect(within(dialog).getByLabelText('自訂背景色')).toBeInTheDocument()
    expect(within(dialog).getByLabelText('自訂文字色')).toBeInTheDocument()
  })
})

/** 文字和背景太接近時出現提醒，按「自動調整文字深淺」後提醒消失、文字色被改掉 */
const expectContrastGuard = (dialog: HTMLElement) => {
  expect(dialog.querySelector('[data-contrast-warning]')).toBeNull()
  pickCustom(dialog, '#ffffff', '#f2f2f2')
  expect(within(dialog).getByText(/目前文字與背景較接近，閱讀可能吃力/)).toBeInTheDocument()
  fireEvent.click(within(dialog).getByText('✨ 自動調整文字深淺'))
  expect(dialog.querySelector('[data-contrast-warning]')).toBeNull()
  expect(within(dialog).getByLabelText('自訂文字色')).not.toHaveValue('#f2f2f2')
}

describe('所有卡片顏色設定都有對比提醒與一鍵調整', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('zh-TW')
    useAppStore.setState({ ...emptyAppData(), subscriptionsSeeded: true, inventorySeeded: true })
  })

  const openFrom = (page: React.ReactElement, button: string | RegExp) => {
    render(<MemoryRouter>{page}</MemoryRouter>)
    fireEvent.click(screen.getByRole('button', { name: button }))
    return screen.getByRole('dialog')
  }

  it('稍後辦', () => expectContrastGuard(openFrom(<TasksPage />, '＋ 新增待辦')))
  it('購物記帳', () => expectContrastGuard(openFrom(<ShoppingPage />, '＋ 新增記帳')))
  it('最愛地點', () => expectContrastGuard(openFrom(<PlacesPage />, '＋ 新增地點')))
  it('防遺漏提醒', () => expectContrastGuard(openFrom(<RemindersPage />, '＋ 新增')))
  it('訂閱', () => expectContrastGuard(openFrom(<SubscriptionsPage />, '＋ 新增訂閱')))
  it('庫存', () => expectContrastGuard(openFrom(<InventoryPage />, '＋ 新增用品')))
  it('行程', () => {
    render(<EventDialog event={null} date="2026-12-10" onClose={vi.fn()} />)
    expectContrastGuard(screen.getByRole('dialog'))
  })
  it('批次新增行程', () => {
    render(<BatchEventsDialog initialYear={2026} initialMonth={11} onClose={vi.fn()} />)
    expectContrastGuard(screen.getByRole('dialog'))
  })
  it('固定支出', () => {
    render(<RecurringFormDialog item={null} onDone={vi.fn()} />)
    expectContrastGuard(screen.getByRole('dialog'))
  })

  it('購物記帳沒選背景色時，以卡片實際的分類底色判斷對比', () => {
    const dialog = openFrom(<ShoppingPage />, '＋ 新增記帳')
    // 食物分類底色是淺粉紅；只挑一個淺色文字，白底與分類底色都會太接近
    fireEvent.change(within(dialog).getByLabelText('自訂文字色'), { target: { value: '#ffe4e8' } })
    expect(within(dialog).getByTestId('card-color-preview')).toHaveStyle({ background: '#ffebee' })
    expect(dialog.querySelector('[data-contrast-warning]')).not.toBeNull()
  })
})

describe('固定支出的卡片顏色', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('zh-TW')
    useAppStore.setState(emptyAppData())
  })

  it('自訂顏色可以存檔，範本清單卡片套用', () => {
    const onDone = vi.fn()
    const { unmount } = render(<RecurringFormDialog item={null} onDone={onDone} />)
    const dialog = screen.getByRole('dialog')
    fireEvent.change(within(dialog).getByLabelText('項目名稱'), { target: { value: '房租' } })
    pickCustom(dialog, '#2f4f43', '#ffffff')
    expect(within(dialog).getByTestId('card-color-preview')).toHaveTextContent('房租')
    fireEvent.click(within(dialog).getByRole('button', { name: '儲存' }))
    expect(useAppStore.getState().recurring[0]).toMatchObject({ name: '房租', bgColor: '#2f4f43', titleColor: '#ffffff' })
    unmount()

    render(<RecurringListDialog onEdit={vi.fn()} onBack={vi.fn()} onClose={vi.fn()} />)
    const card = screen.getByText('房租').closest('button')!
    expect(card).toHaveStyle({ color: 'rgb(255, 255, 255)' })
    expect(card.getAttribute('style')).toMatch(/background: rgb\(47, 79, 67\)/)
  })

  it('沒自訂顏色時用分類配色；批次帶入的記帳沿用範本的自訂顏色', () => {
    const tpl: Recurring = { id: 'r', name: '房租', cat: 'housing', amount: 1000, currency: 'TWD', day: 15, freq: 'monthly', note: '', batchMonths: 1, done: false, bgColor: '#2f4f43', titleColor: '#ffffff' }
    const period = billingPeriod(new Date(2026, 11, 8), 10)
    const [e] = buildImports([tpl], [{ id: 'r', amount: 1000, note: '' }], period, new Set()).expenses
    expect(e).toMatchObject({ bgColor: '#2f4f43', titleColor: '#ffffff', recurringId: 'r' })
    const [plain] = buildImports([{ ...tpl, bgColor: undefined, titleColor: undefined }], [{ id: 'r', amount: 1000, note: '' }], period, new Set()).expenses
    expect(plain.bgColor).toBeUndefined()
    expect(plain.titleColor).toBeUndefined()
  })
})
