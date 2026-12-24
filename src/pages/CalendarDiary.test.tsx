import 'fake-indexeddb/auto'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it } from 'vitest'
import { toLocalISO } from '../core/date'
import { emptyAppData } from '../core/schema'
import '../i18n'
import { useAppStore } from '../store/useAppStore'
import { CalendarPage } from './CalendarPage'

const today = toLocalISO()
const open = () => {
  render(
    <MemoryRouter initialEntries={['/calendar']}>
      <CalendarPage />
    </MemoryRouter>,
  )
  fireEvent.click(screen.getAllByRole('gridcell').find((c) => c.getAttribute('aria-selected') === 'true')!)
  return screen.getByRole('dialog')
}

beforeEach(() => useAppStore.setState(emptyAppData()))

describe('行事曆：這一天的回顧', () => {
  it('列出完成的緩緩、扣款、到期與當天記帳合計', () => {
    useAppStore.setState({
      tasks: [{ id: 't', title: '寄信', loc: '', date: today, time: '', done: true }],
      subscriptions: [{ id: 's', name: '影音', plan: '', cat: 'life', cycle: 'monthly', amount: 390, currency: 'TWD', nextDate: today, payment: '', status: 'active', note: '' }],
      inventory: [{ id: 'i', name: '牛奶', cat: 'chilled', unit: '瓶', stock: 1, minStock: 1, lastReplaced: '', cycleDays: 0, expiry: today, openedDate: '', paoMonths: 0, note: '' }],
      shopping: [
        { id: 'a', title: '午餐', amt: 120, store: '', cat: 'food', date: today, time: '', done: true },
        { id: 'b', title: '捷運', amt: 35, store: '', cat: 'transport', date: today, time: '', done: true },
      ],
    })
    const dialog = open()
    expect(within(dialog).getByRole('button', { name: '標記為未完成：寄信' })).toBeInTheDocument()
    expect(dialog.querySelector('[data-day-extra="sub-s"]')).toHaveTextContent('扣款 NT$390')
    expect(dialog.querySelector('[data-day-extra="inv-expiry-i"]')).toHaveTextContent('到期')
    expect(dialog.querySelector('[data-day-total]')).toHaveTextContent('NT$155')
  })

  it('日記離開輸入框就儲存，月曆那一天出現標記', () => {
    const dialog = open()
    const box = within(dialog).getByPlaceholderText('這天發生了什麼？')
    fireEvent.change(box, { target: { value: '和朋友吃飯' } })
    fireEvent.blur(box)
    expect(useAppStore.getState().diary).toEqual([{ date: today, text: '和朋友吃飯' }])
    expect(document.querySelector('[data-diary-mark]')).not.toBeNull()
  })

  it('修改重複行程時先問範圍，只改這次不動整個系列', () => {
    useAppStore.setState({ events: [{ id: 'w', title: '站會', dateISO: '2026-01-01', start: '09:00', end: '09:30', note: '', recurrence: 'daily' }] })
    const dialog = open()
    fireEvent.click(within(dialog).getByRole('button', { name: /^站會/ }))
    fireEvent.change(screen.getByLabelText('要做什麼？'), { target: { value: '站會改線上' } })
    fireEvent.click(screen.getByRole('button', { name: '儲存' }))
    expect(useAppStore.getState().events).toHaveLength(1)
    fireEvent.click(screen.getByRole('button', { name: `只改 ${today.slice(5).replace('-', '/')} 這次` }))
    const [series, single] = useAppStore.getState().events
    expect(series).toMatchObject({ id: 'w', title: '站會', dateISO: '2026-01-01', excludedDates: [today] })
    expect(single).toMatchObject({ title: '站會改線上', dateISO: today })
    expect(single!.recurrence).toBeUndefined()
  })
})
