import 'fake-indexeddb/auto'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it } from 'vitest'
import i18n from '../i18n'
import { toLocalISO } from '../core/date'
import { emptyAppData, type InventoryItem } from '../core/schema'
import { useAppStore } from '../store/useAppStore'
import { ShoppingPage } from './ShoppingPage'

const inv = (p: Partial<InventoryItem> = {}): InventoryItem => ({
  id: 'i1',
  name: '衛生紙',
  cat: 'home',
  unit: '包',
  stock: 1,
  minStock: 4,
  lastReplaced: '',
  cycleDays: 0,
  expiry: '',
  openedDate: '',
  paoMonths: 0,
  note: '',
  ...p,
})

const renderPage = () => render(<MemoryRouter><ShoppingPage /></MemoryRouter>)
const bar = () => screen.getByRole('group', { name: /順便記一筆/ })

describe('購物清單打勾後的行內收尾小條', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('zh-TW')
    useAppStore.setState({ ...emptyAppData(), inventory: [inv({ lastUnitPrice: 45 })] })
    useAppStore.getState().addInventoryToShopping('i1', toLocalISO(), '10:00')
  })

  it('預先帶入上次的單價 × 數量；取消「同步補回庫存」時只記帳、不補庫存', () => {
    renderPage()
    fireEvent.click(screen.getByLabelText('標記為已購'))
    const amount = within(bar()).getByLabelText('輸入金額')
    expect(amount).toHaveValue('135')
    fireEvent.click(within(bar()).getByRole('checkbox', { name: '同步補回庫存' }))
    fireEvent.click(within(bar()).getByRole('button', { name: '記帳' }))
    expect(useAppStore.getState().shopping[0]).toMatchObject({ amt: 135, done: true })
    expect(useAppStore.getState().inventory[0]!.stock).toBe(1)
  })

  it('僅補庫存：庫存補回、金額維持 0，並提示補進的數量', () => {
    renderPage()
    fireEvent.click(screen.getByLabelText('標記為已購'))
    fireEvent.click(within(bar()).getByRole('button', { name: '僅補庫存' }))
    expect(useAppStore.getState().inventory[0]!.stock).toBe(4)
    expect(useAppStore.getState().shopping[0]!.amt).toBe(0)
    expect(screen.getByRole('status')).toHaveTextContent('已補進庫存：衛生紙 +3 包')
  })

  it('按 Escape 略過：維持已買、不記帳也不補庫存', () => {
    renderPage()
    fireEvent.click(screen.getByLabelText('標記為已購'))
    fireEvent.keyDown(within(bar()).getByLabelText('輸入金額'), { key: 'Escape' })
    const { shopping, inventory } = useAppStore.getState()
    expect(shopping[0]).toMatchObject({ done: true, amt: 0 })
    expect(inventory[0]!.stock).toBe(1)
    expect(inventory[0]!.shoppingId).toBe(shopping[0]!.id)
  })

  it('取消打勾已記帳的那一筆：帳目保留，並提示已記帳目仍保留於家計簿', () => {
    renderPage()
    fireEvent.click(screen.getByLabelText('標記為已購'))
    fireEvent.click(within(bar()).getByRole('button', { name: '記帳並補庫存' }))
    fireEvent.click(screen.getByLabelText('標記為待購'))
    expect(useAppStore.getState().shopping[0]).toMatchObject({ amt: 135, done: false })
    expect(screen.getByRole('status')).toHaveTextContent('已記帳目仍保留於家計簿')
  })
})
