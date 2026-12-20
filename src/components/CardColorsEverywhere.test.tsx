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
import { RecurringFormDialog, RecurringImportDialog } from './RecurringDialogs'
import { EventDialog } from './EventDialog'

/** 在對話框裡從 10 色選背景色（海岸晨曦）與文字色（奶油可可） */
const pickColors = (dialog: HTMLElement, bg = '海岸晨曦', text = '奶油可可') => {
  fireEvent.click(within(within(dialog).getByRole('radiogroup', { name: '卡片背景色' })).getByRole('radio', { name: bg }))
  fireEvent.click(within(within(dialog).getByRole('radiogroup', { name: '文字顏色' })).getByRole('radio', { name: text }))
}
// 存的一律是淺色模式的值：背景存深色版、文字存淺色版
const OCEAN_DEEP = '#244e70'
const AMBER_PALE = '#fff4e8'

describe('所有卡片顏色設定都只有 10 色可選', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('zh-TW')
    useAppStore.setState(emptyAppData())
  })

  it('購物記帳：選的顏色可以存檔', async () => {
    render(<MemoryRouter><ShoppingPage /></MemoryRouter>)
    fireEvent.click(screen.getByRole('button', { name: '＋ 新增記帳' }))
    const dialog = await screen.findByRole('dialog', { name: '新增購物記帳' })
    fireEvent.change(within(dialog).getByPlaceholderText('買了什麼？'), { target: { value: '晚餐' } })
    pickColors(dialog)
    expect(within(dialog).getByTestId('card-color-preview')).toHaveTextContent('晚餐')
    fireEvent.click(within(dialog).getByRole('button', { name: '儲存' }))
    expect(useAppStore.getState().shopping[0]).toMatchObject({ title: '晚餐', bgColor: OCEAN_DEEP, titleColor: AMBER_PALE })
  })

  it('最愛地點：存檔後卡片套用背景色與文字色（淺色模式是淺底深字）', () => {
    render(<MemoryRouter><PlacesPage /></MemoryRouter>)
    fireEvent.click(screen.getByRole('button', { name: '＋ 新增地點' }))
    const dialog = screen.getByRole('dialog')
    fireEvent.change(within(dialog).getByLabelText('地點名稱'), { target: { value: '咖啡店' } })
    pickColors(dialog)
    fireEvent.click(within(dialog).getByRole('button', { name: '儲存' }))
    expect(useAppStore.getState().places[0]).toMatchObject({ name: '咖啡店', bgColor: OCEAN_DEEP, titleColor: AMBER_PALE })
    const li = screen.getByText('咖啡店').closest('li')!
    expect(li).toHaveStyle({ color: 'rgb(104, 72, 50)' })
    expect(li.getAttribute('style')).toMatch(/background: rgb\(230, 239, 247\)/)
  })

  it('最愛地點：沒選顏色的卡片維持原本的白底', () => {
    useAppStore.setState({ places: [{ id: 'p', name: '書店', cat: 'other', address: '', hours: '', note: '', url: '', bgColor: '#ffffff' }] })
    render(<MemoryRouter><PlacesPage /></MemoryRouter>)
    expect(screen.getByText('書店').closest('li')!.getAttribute('style')).toMatch(/var\(--color-paper\)/)
  })

  it('行程：選的顏色可以存檔，且不會多出第二個預覽', () => {
    render(<EventDialog event={null} date="2026-12-10" onClose={vi.fn()} />)
    const dialog = screen.getByRole('dialog')
    fireEvent.change(within(dialog).getByLabelText('要做什麼？'), { target: { value: '看展' } })
    pickColors(dialog)
    expect(within(dialog).queryByTestId('card-color-preview')).toBeNull()
    fireEvent.click(within(dialog).getByRole('button', { name: '儲存' }))
    expect(useAppStore.getState().events[0]).toMatchObject({ title: '看展', bgColor: OCEAN_DEEP, titleColor: AMBER_PALE })
  })

  it('選回「預設」就是不設定顏色，文字顏色要先選背景色才出現', () => {
    render(<RecurringFormDialog item={null} onDone={vi.fn()} />)
    const dialog = screen.getByRole('dialog')
    expect(within(dialog).getByText('先選卡片背景色，才能選文字顏色。')).toBeInTheDocument()
    expect(within(dialog).queryByRole('radiogroup', { name: '文字顏色' })).toBeNull()
    pickColors(dialog)
    expect(within(dialog).queryByText('先選卡片背景色，才能選文字顏色。')).toBeNull()
    fireEvent.click(within(within(dialog).getByRole('radiogroup', { name: '卡片背景色' })).getByRole('radio', { name: '預設（不設定顏色）' }))
    expect(within(dialog).getByText('先選卡片背景色，才能選文字顏色。')).toBeInTheDocument()
  })
})

describe('每個選色的地方都沒有自訂選色器，背景與文字各 10 色', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('zh-TW')
    useAppStore.setState({ ...emptyAppData(), subscriptionsSeeded: true, inventorySeeded: true })
  })

  const openFrom = (page: React.ReactElement, button: string | RegExp) => {
    render(<MemoryRouter>{page}</MemoryRouter>)
    fireEvent.click(screen.getByRole('button', { name: button }))
    return screen.getByRole('dialog')
  }
  const expectTenColors = (dialog: HTMLElement) => {
    expect(within(dialog).queryByLabelText('自訂背景色')).toBeNull()
    expect(within(dialog).queryByLabelText('自訂文字色')).toBeNull()
    expect(dialog.querySelector('input[type="color"]')).toBeNull()
    const bg = within(dialog).getByRole('radiogroup', { name: '卡片背景色' })
    // 「預設」＋ 10 色
    expect(within(bg).getAllByRole('radio')).toHaveLength(11)
    pickColors(dialog)
    expect(within(within(dialog).getByRole('radiogroup', { name: '文字顏色' })).getAllByRole('radio')).toHaveLength(10)
  }

  it('緩緩', () => expectTenColors(openFrom(<TasksPage />, '＋ 新增緩緩')))
  it('購物記帳', () => expectTenColors(openFrom(<ShoppingPage />, '＋ 新增記帳')))
  it('最愛地點', () => expectTenColors(openFrom(<PlacesPage />, '＋ 新增地點')))
  it('防遺漏提醒', () => expectTenColors(openFrom(<RemindersPage />, '＋ 新增')))
  it('訂閱', () => expectTenColors(openFrom(<SubscriptionsPage />, '＋ 新增訂閱')))
  it('庫存', () => expectTenColors(openFrom(<InventoryPage />, '＋ 新增用品')))
  it('行程', () => {
    render(<EventDialog event={null} date="2026-12-10" onClose={vi.fn()} />)
    expectTenColors(screen.getByRole('dialog'))
  })
  it('批次新增行程', () => {
    render(<BatchEventsDialog initialYear={2026} initialMonth={11} onClose={vi.fn()} />)
    expectTenColors(screen.getByRole('dialog'))
  })
  it('固定支出', () => {
    render(<RecurringFormDialog item={null} onDone={vi.fn()} />)
    expectTenColors(screen.getByRole('dialog'))
  })

  it('購物記帳沒選背景色時，預覽顯示卡片實際的分類底色', () => {
    const dialog = openFrom(<ShoppingPage />, '＋ 新增記帳')
    expect(within(dialog).getByTestId('card-color-preview')).toHaveStyle({ background: '#ffebee' })
  })
})

describe('固定支出的卡片顏色', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('zh-TW')
    useAppStore.setState(emptyAppData())
  })

  it('選的顏色可以存檔，範本清單卡片套用', () => {
    const onDone = vi.fn()
    const { unmount } = render(<RecurringFormDialog item={null} onDone={onDone} />)
    const dialog = screen.getByRole('dialog')
    fireEvent.change(within(dialog).getByLabelText('項目名稱'), { target: { value: '房租' } })
    pickColors(dialog)
    expect(within(dialog).getByTestId('card-color-preview')).toHaveTextContent('房租')
    fireEvent.click(within(dialog).getByRole('button', { name: '儲存' }))
    expect(useAppStore.getState().recurring[0]).toMatchObject({ name: '房租', bgColor: OCEAN_DEEP, titleColor: AMBER_PALE })
    unmount()

    render(<RecurringImportDialog period={billingPeriod()} todayISO="2026-12-17" onEdit={vi.fn()} onAdd={vi.fn()} onClose={vi.fn()} onImported={vi.fn()} />)
    const card = screen.getByText('房租').closest('li')!
    expect(card).toHaveStyle({ color: 'rgb(104, 72, 50)' })
    expect(card.getAttribute('style')).toMatch(/background: rgb\(230, 239, 247\)/)
  })

  it('沒選顏色時用分類配色；批次帶入的記帳沿用範本選的顏色', () => {
    const tpl: Recurring = { id: 'r', name: '房租', cat: 'housing', amount: 1000, currency: 'TWD', day: 15, freq: 'monthly', note: '', batchMonths: 1, done: false, bgColor: '#2f4f43', titleColor: '#ffffff' }
    const period = billingPeriod(new Date(2026, 11, 8), 10)
    const [e] = buildImports([tpl], [{ id: 'r', amount: 1000, note: '' }], period, new Set()).expenses
    expect(e).toMatchObject({ bgColor: '#2f4f43', titleColor: '#ffffff', recurringId: 'r' })
    const [plain] = buildImports([{ ...tpl, bgColor: undefined, titleColor: undefined }], [{ id: 'r', amount: 1000, note: '' }], period, new Set()).expenses
    expect(plain.bgColor).toBeUndefined()
    expect(plain.titleColor).toBeUndefined()
  })
})
