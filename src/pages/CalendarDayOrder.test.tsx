import 'fake-indexeddb/auto'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it } from 'vitest'
import i18n from '../i18n'
import { toLocalISO } from '../core/date'
import { emptyAppData } from '../core/schema'
import { useAppStore } from '../store/useAppStore'
import { CalendarPage } from './CalendarPage'

const d = toLocalISO()
const ev = (id: string, title: string, start: string, extra = {}) => ({ id, title, dateISO: d, start, end: start ? start.replace(/^(\d\d)/, (h) => String(Number(h) + 1).padStart(2, '0')) : '', note: '', ...extra })

/** 打開今天的「這一天」對話框，回傳對話框與目前清單的標題順序 */
function openToday() {
  render(<MemoryRouter><CalendarPage /></MemoryRouter>)
  const cell = screen.getAllByRole('gridcell').find((c) => c.getAttribute('aria-selected') === 'true')!
  fireEvent.click(cell)
  return screen.getByRole('dialog')
}
const order = (dialog: HTMLElement) => [...dialog.querySelectorAll('[data-day-item]')].map((li) => li.getAttribute('data-day-item'))

describe('行事曆：置頂與手動排序', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('zh-TW')
    useAppStore.setState(emptyAppData())
    useAppStore.setState({ events: [ev('a', '早餐', '08:00'), ev('b', '開會', '10:00'), ev('c', '晚餐', '19:00')] })
  })

  it('預設依時間排序，上移／下移會記錄當天的順序', () => {
    const dialog = openToday()
    expect(order(dialog)).toEqual(['a', 'b', 'c'])
    // 第一筆不能上移、最後一筆不能下移
    expect(within(dialog).getByRole('button', { name: '上移：早餐' })).toBeDisabled()
    expect(within(dialog).getByRole('button', { name: '下移：晚餐' })).toBeDisabled()

    fireEvent.click(within(dialog).getByRole('button', { name: '上移：晚餐' }))
    expect(order(dialog)).toEqual(['a', 'c', 'b'])
    expect(useAppStore.getState().dayOrders).toEqual([{ date: d, ids: ['a', 'c', 'b'] }])

    fireEvent.click(within(dialog).getByRole('button', { name: '下移：早餐' }))
    expect(order(dialog)).toEqual(['c', 'a', 'b'])
  })

  it('「恢復依時間排序」清除當天的手動順序', () => {
    const dialog = openToday()
    expect(within(dialog).queryByRole('button', { name: '恢復依時間排序' })).not.toBeInTheDocument()
    fireEvent.click(within(dialog).getByRole('button', { name: '上移：開會' }))
    expect(order(dialog)).toEqual(['b', 'a', 'c'])
    fireEvent.click(within(dialog).getByRole('button', { name: '恢復依時間排序' }))
    expect(order(dialog)).toEqual(['a', 'b', 'c'])
    expect(useAppStore.getState().dayOrders).toEqual([])
  })

  it('置頂的行程排最前面並標示，取消置頂後回到原位；置頂存在行程上', () => {
    const dialog = openToday()
    fireEvent.click(within(dialog).getByRole('button', { name: '置頂：晚餐' }))
    expect(order(dialog)).toEqual(['c', 'a', 'b'])
    expect(useAppStore.getState().events.find((e) => e.id === 'c')?.pinned).toBe(true)
    expect(dialog.querySelectorAll('[data-pinned-mark]')).toHaveLength(1)
    // 置頂和未置頂之間不能互換
    expect(within(dialog).getByRole('button', { name: '下移：晚餐' })).toBeDisabled()
    expect(within(dialog).getByRole('button', { name: '上移：早餐' })).toBeDisabled()

    fireEvent.click(within(dialog).getByRole('button', { name: '取消置頂：晚餐' }))
    expect(order(dialog)).toEqual(['a', 'b', 'c'])
    expect(useAppStore.getState().events.find((e) => e.id === 'c')?.pinned).toBeUndefined()
  })

  it('月曆格子也照置頂與手動順序顯示', () => {
    useAppStore.setState({ dayOrders: [{ date: d, ids: ['b', 'c', 'a'] }] })
    render(<MemoryRouter><CalendarPage /></MemoryRouter>)
    const cell = screen.getAllByRole('gridcell').find((c) => c.getAttribute('aria-selected') === 'true')!
    const labels = within(cell).getAllByRole('button').map((b) => b.getAttribute('aria-label') ?? b.textContent)
    expect(labels.findIndex((l) => l?.includes('開會'))).toBeLessThan(labels.findIndex((l) => l?.includes('晚餐')))
    expect(labels.findIndex((l) => l?.includes('晚餐'))).toBeLessThan(labels.findIndex((l) => l?.includes('早餐')))
  })

  it('只有一筆時不顯示上下移按鈕，仍可置頂', () => {
    useAppStore.setState({ events: [ev('a', '早餐', '08:00')] })
    const dialog = openToday()
    expect(within(dialog).queryByRole('button', { name: /上移/ })).not.toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: '置頂：早餐' })).toBeInTheDocument()
  })
})
