import 'fake-indexeddb/auto'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import i18n from '../i18n'
import { emptyAppData } from '../core/schema'
import { useAppStore } from '../store/useAppStore'
import { CalendarPage } from '../pages/CalendarPage'

describe('月曆：國定假日連假橫條', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('zh-TW')
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-15T09:00:00'))
    useAppStore.setState({
      ...emptyAppData(),
      // 12/24（四）、12/25（五）放假，接著週末：12/24–12/27 是一段連假
      holidays: [
        {
          country: 'TW',
          year: 2026,
          source: 'official',
          importedAt: 0,
          days: [
            { date: '2026-12-24', name: '補假' },
            { date: '2026-12-25', name: '行憲紀念日' },
            { date: '2026-12-09', name: '單日節日' },
          ],
        },
      ],
    })
  })
  afterEach(() => vi.useRealTimers())

  const cell = (iso: string) => screen.getByRole('gridcell', { name: new RegExp(iso) })

  it('預設把連假（含相鄰週末）畫成一條橫條，名稱用主要節日；格子裡不再重複列出', () => {
    render(<MemoryRouter><CalendarPage /></MemoryRouter>)
    const bars = document.querySelectorAll<HTMLElement>('[data-holiday-bar]')
    // 12/24–12/26 在這一週，12/27 是下一週的星期日
    expect([...bars].map((b) => [b.textContent, b.style.gridColumn, b.dataset.barStart, b.dataset.barEnd])).toEqual([
      ['行憲紀念日連假', '5 / 8', 'true', 'false'],
      ['行憲紀念日連假', '1 / 2', 'false', 'true'],
    ])
    expect(cell('2026-12-25').querySelector('[data-phone-holiday]')).toBeNull()
    // 單獨一天的假日照樣在格子裡顯示標籤
    expect(cell('2026-12-09').querySelector('[data-phone-holiday]')).not.toBeNull()
  })

  it('設定關掉後改回每天一個假日標籤', () => {
    useAppStore.getState().setHolidayBars(false)
    expect(useAppStore.getState().settings.holidayBars).toBe(false)
    render(<MemoryRouter><CalendarPage /></MemoryRouter>)
    expect(document.querySelector('[data-holiday-bar]')).toBeNull()
    expect(cell('2026-12-25').querySelector('[data-phone-holiday]')).not.toBeNull()
    // 再打開：不另外存 true，回到預設
    useAppStore.getState().setHolidayBars(true)
    expect(useAppStore.getState().settings.holidayBars).toBeUndefined()
  })
})
