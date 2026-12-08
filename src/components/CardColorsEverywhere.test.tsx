import 'fake-indexeddb/auto'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { emptyAppData } from '../core/schema'
import i18n from '../i18n'
import { PlacesPage } from '../pages/PlacesPage'
import { ShoppingPage } from '../pages/ShoppingPage'
import { useAppStore } from '../store/useAppStore'
import { BatchEventsDialog } from './BatchEventsDialog'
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
