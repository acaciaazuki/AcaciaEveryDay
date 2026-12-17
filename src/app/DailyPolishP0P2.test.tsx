import 'fake-indexeddb/auto'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { createMemoryRouter, MemoryRouter, RouterProvider } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import i18n from '../i18n'
import { addDays } from '../core/date'
import { emptyAppData, type InventoryItem, type Task } from '../core/schema'
import { isPastTime, nextHalfHour } from '../core/tasks'
import { TasksPage } from '../pages/TasksPage'
import { TodayPage } from '../pages/TodayPage'
import { useAppStore } from '../store/useAppStore'
import { useConsentStore } from '../store/useConsentStore'
import { Layout } from './Layout'

const TODAY = '2026-12-17'
const task = (patch: Partial<Task> = {}): Task => ({ id: 'stamp', title: '買郵票', loc: '', date: TODAY, time: '13:30', done: false, ...patch }) as Task
const item = (id: string, patch: Partial<InventoryItem>): InventoryItem => ({
  id,
  name: id,
  cat: 'home',
  unit: '個',
  stock: 5,
  minStock: 1,
  lastReplaced: '',
  cycleDays: 0,
  expiry: '',
  openedDate: '',
  paoMonths: 0,
  note: '',
  ...patch,
})

function renderLayout() {
  const router = createMemoryRouter([{ path: '/', Component: Layout, children: [{ path: 'tasks', element: <p>內容</p> }] }], { initialEntries: ['/tasks'] })
  render(<RouterProvider router={router} />)
  return screen.getByRole('complementary')
}

beforeEach(async () => {
  await i18n.changeLanguage('zh-TW')
  useAppStore.setState(emptyAppData())
  useConsentStore.setState({ status: 'accepted', record: null, pending: [] })
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(`${TODAY}T19:12`))
})
afterEach(() => vi.useRealTimers())

describe('P0：帶時間的待辦過了指定時間', () => {
  it('今天 13:30 的待辦到了 19:12 還沒完成，算是已過指定時間；前幾天或沒填時間的不算', () => {
    expect(isPastTime(task(), TODAY, '19:12')).toBe(true)
    expect(isPastTime(task(), TODAY, '13:00')).toBe(false)
    expect(isPastTime(task({ time: '' }), TODAY, '19:12')).toBe(false)
    expect(isPastTime(task({ done: true }), TODAY, '19:12')).toBe(false)
    expect(isPastTime(task({ date: addDays(TODAY, -1) }), TODAY, '19:12')).toBe(false)
  })

  it('順延到下一個整點或半點，太晚就不提供', () => {
    expect(nextHalfHour('19:12')).toBe('19:30')
    expect(nextHalfHour('19:30')).toBe('20:00')
    expect(nextHalfHour('23:40')).toBeNull()
  })

  it('緩緩清單標上「已過指定時間」，一鍵順延後提示消失', () => {
    useAppStore.setState({ tasks: [task()] })
    render(<MemoryRouter><TasksPage /></MemoryRouter>)
    const card = document.querySelector('[data-task="stamp"]') as HTMLElement
    expect(within(card).getByText('已過指定時間')).toBeInTheDocument()
    fireEvent.click(within(card).getByRole('button', { name: '順延到 19:30' }))
    expect(useAppStore.getState().tasks[0]!.time).toBe('19:30')
    expect(document.querySelector('[data-task="stamp"] [data-past-time]')).toBeNull()
  })
})

describe('P0：側邊欄底部雲端同步狀態', () => {
  it('同步狀態文字可以換行，不會被截斷', () => {
    const aside = renderLayout()
    const status = within(aside).getByRole('status')
    expect(status).not.toHaveClass('truncate')
  })
})

describe('P1：側邊欄搜尋框、緩緩提示與庫存數字', () => {
  it('搜尋框提示文字精簡到能完整顯示', () => {
    const aside = renderLayout()
    expect(within(aside).getByRole('button', { name: /搜尋 ACACIA…/ })).toBeInTheDocument()
  })

  it('「緩緩」保留名稱，下方加上「待辦清單」提示，連結名稱不變', () => {
    const aside = renderLayout()
    const link = within(aside).getByRole('link', { name: /^緩緩/ })
    expect(link).toHaveAttribute('title', '待辦清單')
    expect(link.querySelector('[data-nav-hint]')).toHaveTextContent('待辦清單')
  })

  it('順手完成的缺貨提醒交代側邊欄數字的組成（庫存不足＋即將到期）', () => {
    useAppStore.setState({
      inventory: [
        item('牙膏', { stock: 0, minStock: 1 }),
        item('洗碗精', { stock: 0, minStock: 2 }),
        item('牙刷', { lastReplaced: addDays(TODAY, -88), cycleDays: 90 }),
      ],
    })
    const aside = renderLayout()
    const badge = within(aside).getByTitle('3 項用品需要注意：庫存不足 2 項、即將到期或該汰換 1 項')
    expect(badge).toHaveTextContent('3')
    render(<MemoryRouter><TodayPage /></MemoryRouter>)
    const alert = document.querySelector('[data-inv-alert]') as HTMLElement
    expect(alert).toHaveTextContent('2 項用品庫存不足')
    expect(alert.querySelector('[data-inv-alert-extra]')).toHaveTextContent('另有 1 項即將到期或該汰換，側邊欄「庫存與提醒」合計 3 項')
  })
})

describe('P2：自由時間的計算基準與新增行程入口', () => {
  it('作息列下方說明剩餘自由時間怎麼算；時間軸底部的新增入口跟主按鈕同名', () => {
    useAppStore.setState({ events: [{ id: 'e', title: '晚餐', dateISO: TODAY, start: '20:00', end: '21:00', note: '' }] })
    render(<MemoryRouter><TodayPage /></MemoryRouter>)
    expect(document.querySelector('[data-rhythm-basis]')?.textContent).toMatch(/^剩餘自由時間＝作息 \d\d:\d\d–\d\d:\d\d 扣掉已安排與已經過去的時間$/)
    expect(screen.queryByRole('button', { name: '＋ 加一個行程' })).toBeNull()
  })
})
