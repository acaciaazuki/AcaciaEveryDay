import 'fake-indexeddb/auto'
import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it } from 'vitest'
import { addDays, toLocalISO } from '../core/date'
import { emptyAppData, subscriptionSchema, type Expense } from '../core/schema'
import i18n from '../i18n'
import { SubscriptionsPage } from '../pages/SubscriptionsPage'
import { useAppStore } from '../store/useAppStore'
import { useToastStore } from '../store/useToastStore'

const date = addDays(toLocalISO(), 1)
const sub = subscriptionSchema.parse({ id: 's1', name: 'Netflix', amount: 390, nextDate: date })
const renderPage = () =>
  render(
    <MemoryRouter>
      <SubscriptionsPage />
    </MemoryRouter>,
  )
const undo = () => useToastStore.getState().toast!.action!

describe('訂閱即將扣款：取消轉入記帳簿', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('zh-TW')
    useToastStore.getState().clear()
    useAppStore.setState({ ...emptyAppData(), subscriptions: [sub] })
  })

  it('記進記帳簿後可以取消，取消後能再記一次；取消也可以復原', () => {
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: '記進記帳簿' }))
    const created = useAppStore.getState().shopping[0]
    fireEvent.click(screen.getByRole('button', { name: '取消「Netflix」的記帳' }))
    expect(useAppStore.getState().shopping).toEqual([])
    expect(screen.getByRole('button', { name: '記進記帳簿' })).toBeInTheDocument()
    expect(undo().label).toBe('復原')
    undo().onClick()
    expect(useAppStore.getState().shopping).toEqual([created])
  })

  it('剛記進記帳簿時，提示上也能直接取消', () => {
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: '記進記帳簿' }))
    expect(undo().label).toBe('取消')
    undo().onClick()
    expect(useAppStore.getState().shopping).toEqual([])
  })

  it('已經收進歷史歸檔的入帳也能取消並復原，其他帳不受影響', () => {
    const ex = (id: string, p: Partial<Expense> = {}): Expense => ({ id, title: id, amt: 390, store: '', cat: 'leisure', date, time: '', done: true, ...p })
    const archive = { start: date, end: addDays(date, 29), archivedAt: 1, expenses: [ex('晚餐'), ex('訂閱帳', { subscriptionId: 's1' })] }
    useAppStore.setState({ archives: [archive] })
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: '取消「Netflix」的記帳' }))
    expect(useAppStore.getState().archives[0].expenses.map((e) => e.id)).toEqual(['晚餐'])
    undo().onClick()
    expect(useAppStore.getState().archives[0].expenses.map((e) => e.id)).toEqual(['晚餐', '訂閱帳'])
  })
})
