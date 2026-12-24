import 'fake-indexeddb/auto'
import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it } from 'vitest'
import i18n from '../i18n'
import { emptyAppData } from '../core/schema'
import { useAppStore } from '../store/useAppStore'
import { CalendarPage } from './CalendarPage'

const renderPage = () => render(<MemoryRouter><CalendarPage /></MemoryRouter>)

describe('行事曆頂部工具列', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('zh-TW')
    useAppStore.setState(emptyAppData())
  })

  it('頂部工具列：不顯示「行事曆」標題（只給螢幕閱讀器）；左邊是國定假日、最近刪除，右邊是批次新增、批次管理、新增行程', () => {
    renderPage()
    expect(screen.getByRole('heading', { level: 1, name: '行事曆' })).toHaveClass('sr-only')
    const start = document.querySelector('[data-page-head-start]')!
    const actions = document.querySelector('[data-page-head-actions]')!
    expect([...start.querySelectorAll('button')].map((b) => b.getAttribute('aria-label'))).toEqual(['國定假日', '最近刪除'])
    expect([...actions.querySelectorAll('button')].map((b) => b.getAttribute('aria-label'))).toEqual(['批次新增', '批次管理', '＋ 新增行程'])
    expect(actions).toHaveClass('ml-auto')
    // 不再有「批次」與「⋯ 更多」下拉選單
    for (const name of ['批次', '更多操作']) expect(screen.queryByRole('button', { name })).toBeNull()
  })

  it('圖示按鈕下方有短文字（手機沒有滑過說明也看得懂），滑過或鍵盤移到上面時顯示完整說明；新增行程維持只有圖示', () => {
    renderPage()
    const expected: [string, string, string][] = [
      ['國定假日', '國定假日', 'holiday'],
      ['最近刪除', '最近刪除', 'recycle-bin'],
      ['批次新增', '批次新增', 'batch-add'],
      ['批次管理', '批次管理', 'batch-manage'],
      ['＋ 新增行程', '新增行程快捷鍵：按 N 快速新增', 'calendar'],
    ]
    for (const [name, tip, icon] of expected) {
      const btn = screen.getByRole('button', { name })
      // 新增行程：側邊欄的行事曆圖示＋右下角小「＋」；其他是工具列圖示
      const iconEl = icon === 'calendar' ? btn.querySelector('[data-add-icon="calendar"] [data-icon-name="calendar"]') : btn.querySelector(`[data-toolbar-icon="${icon}"]`)
      expect(iconEl, name).toBeTruthy()
      const tipEl = btn.querySelector('[data-icon-tip]')!
      expect(tipEl.textContent).toBe(tip)
      expect(tipEl).toHaveClass('opacity-0', 'group-hover:opacity-100', 'group-focus-visible:opacity-100')
      const caption = btn.querySelector('[data-icon-caption]')
      if (icon === 'calendar') expect(caption).toBeNull()
      else expect(caption, name).toHaveTextContent(name)
    }
    expect(screen.getByRole('button', { name: '＋ 新增行程' })).toHaveClass('rounded-full')
  })

  it('國定假日、最近刪除直接打開對話框；批次管理進行中維持按下狀態，再按一次就完成', () => {
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: '國定假日' }))
    expect(screen.getByRole('dialog', { name: '匯入國定假日' })).toBeInTheDocument()
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' })
    fireEvent.click(screen.getByRole('button', { name: '批次管理' }))
    const done = screen.getByRole('button', { name: '完成', pressed: true })
    expect(screen.getByRole('button', { name: '批次新增' })).toBeDisabled()
    fireEvent.click(done)
    expect(screen.getByRole('button', { name: '批次管理', pressed: false })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '批次新增' })).toBeEnabled()
  })

  it('所有寬度都滿版（手機當日行程改用底部面板）：週列依當月週數平均分配高度，格子內容不撐開列高', () => {
    renderPage()
    const grid = screen.getByRole('grid')
    const now = new Date()
    const offset = new Date(now.getFullYear(), now.getMonth(), 1).getDay()
    const days = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate()
    expect(grid).toHaveAttribute('data-weeks', String(Math.ceil((offset + days) / 7)))
    expect(grid.style.getPropertyValue('--weeks')).toBe(String(Math.ceil((offset + days) / 7)))
    // 手機、平板、桌面都撐滿：不分寬度都是 flex-1，週列 1fr 平均分配
    expect(grid).toHaveClass('flex-1', 'grid-rows-[auto_repeat(var(--weeks),minmax(var(--row-min),1fr))]')
    // 每列最小高度：手機 5.5rem（格子直接顯示行程標題）、平板 5rem、桌面 4.5rem
    expect(grid).toHaveClass('[--row-min:5.5rem]', 'min-[640px]:[--row-min:5rem]', 'min-[1001px]:[--row-min:4.5rem]!')
    // 月曆卡片在所有寬度都撐滿，下方不再固定放當日清單
    expect(grid.closest('section')).toHaveClass('flex', 'flex-1', 'min-h-0')
    expect(grid.closest('section')!.parentElement).toHaveClass('flex', 'flex-1', 'min-h-0', 'flex-col')
    for (const cell of screen.getAllByRole('gridcell')) {
      expect(cell).toHaveClass('[contain:size]', 'min-h-0')
      // 不再用固定的最小高度（原本手機 min-h-20、平板 sm:min-h-36）
      expect(cell).not.toHaveClass('min-h-20', 'sm:min-h-36')
    }
  })
})
