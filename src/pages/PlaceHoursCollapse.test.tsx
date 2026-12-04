import 'fake-indexeddb/auto'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import i18n from '../i18n'
import { emptyAppData, type Place } from '../core/schema'
import { useAppStore } from '../store/useAppStore'
import { PlacesPage } from './PlacesPage'

const WEEK = ['星期一: 08:30 – 22:00', '星期二: 08:30 – 22:00', '星期三: 08:30 – 22:00', '星期四: 08:30 – 22:00', '星期五: 08:30 – 22:00', '星期六: 休息', '星期日: 休息'].join('\n')
const place = (id: string, patch: Partial<Place> = {}): Place => ({ id, name: id, cat: 'other', address: '', hours: '', note: '', url: '', ...patch })
const cardOf = (name: string) => screen.getByText(name).closest('li') as HTMLElement

describe('最愛地點營業時間收合', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('zh-TW')
    // 2026-12-07 是星期一，上午 10 點
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 11, 7, 10, 0))
    useAppStore.setState({ ...emptyAppData(), places: [place('早餐店', { hours: WEEK }), place('巷口小店', { hours: '24 小時營業' })] })
  })
  afterEach(() => vi.useRealTimers())

  it('卡片只顯示今天一行（營業狀態＋今日時段），點「看七天」才展開整週', () => {
    render(<MemoryRouter><PlacesPage /></MemoryRouter>)
    const card = cardOf('早餐店')
    expect(within(card).getByText('營業中')).toBeInTheDocument()
    expect(within(card).getByText('今日 08:30 – 22:00')).toBeInTheDocument()
    expect(within(card).queryByText(/星期六: 休息/)).toBeNull()
    const toggle = within(card).getByRole('button', { name: '看七天' })
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    fireEvent.click(toggle)
    expect(within(card).getByText(/星期六: 休息/)).toBeInTheDocument()
    fireEvent.click(within(card).getByRole('button', { name: '收合' }))
    expect(within(card).queryByText(/星期六: 休息/)).toBeNull()
  })

  it('只有一行的自由文字直接顯示，不出現展開按鈕', () => {
    render(<MemoryRouter><PlacesPage /></MemoryRouter>)
    const card = cardOf('巷口小店')
    expect(within(card).getByText('24 小時營業')).toBeInTheDocument()
    expect(within(card).queryByRole('button', { name: '看七天' })).toBeNull()
  })

  it('七天時段都一樣時只顯示今天一行，不出現展開按鈕', () => {
    useAppStore.setState({ places: [place('全天藥局', { hours: ['星期一', '星期二', '星期三', '星期四', '星期五', '星期六', '星期日'].map((d) => `${d}: 24 小時營業`).join('\n') })] })
    render(<MemoryRouter><PlacesPage /></MemoryRouter>)
    const card = cardOf('全天藥局')
    expect(within(card).getByText('今日 24 小時營業')).toBeInTheDocument()
    expect(within(card).queryByRole('button', { name: '看七天' })).toBeNull()
  })
})
