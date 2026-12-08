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

  it('頂部工具列：標題與其他頁 PageHead 主標題同字級，按鈕用較大的字級（跟著字體設定縮放）', () => {
    renderPage()
    expect(screen.getByRole('heading', { level: 1, name: '行事曆' })).toHaveClass('text-[length:calc(13px*var(--fs))]')
    for (const name of ['批次', '更多操作', '＋ 新增行程']) expect(screen.getByRole('button', { name })).toHaveClass('px-5', 'py-3', 'text-[length:calc(14px*var(--fs))]', 'whitespace-nowrap')
  })

  it('國定假日、最近刪除收進「⋯ 更多」；批次新增與批次管理合成「批次」選單', () => {
    renderPage()
    for (const name of ['國定假日', '最近刪除', '批次新增', '批次管理']) expect(screen.queryByRole('button', { name })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: '更多操作' }))
    expect(screen.getAllByRole('menuitem').map((x) => x.textContent)).toEqual(['國定假日', '最近刪除'])
    fireEvent.keyDown(screen.getByRole('menu'), { key: 'Escape' })
    expect(screen.queryByRole('menu')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: '批次' }))
    expect(screen.getAllByRole('menuitem').map((x) => x.textContent)).toEqual(['批次新增', '批次管理'])
    fireEvent.click(screen.getByRole('menuitem', { name: '批次管理' }))
    expect(screen.getByRole('button', { name: '完成', pressed: true })).toBeInTheDocument()
  })

  it('平板與桌面滿版、手機讓出下方當日清單：週列依當月週數平均分配高度，格子內容不撐開列高', () => {
    renderPage()
    const grid = screen.getByRole('grid')
    const now = new Date()
    const offset = new Date(now.getFullYear(), now.getMonth(), 1).getDay()
    const days = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate()
    expect(grid).toHaveAttribute('data-weeks', String(Math.ceil((offset + days) / 7)))
    expect(grid.style.getPropertyValue('--weeks')).toBe(String(Math.ceil((offset + days) / 7)))
    // 手機、平板、桌面都撐滿：不分寬度都是 flex-1，週列 1fr 平均分配
    expect(grid).toHaveClass('flex-1', 'grid-rows-[auto_repeat(var(--weeks),minmax(var(--row-min),1fr))]')
    // 每列最小高度：手機 3.25rem、平板 5rem、桌面 4.5rem
    expect(grid).toHaveClass('[--row-min:3.25rem]', 'min-[640px]:[--row-min:5rem]', 'min-[1001px]:[--row-min:4.5rem]!')
    // 平板以上月曆卡片撐滿；手機不撐滿，月曆下方要放選中那天的清單
    expect(grid.closest('section')).toHaveClass('flex', 'sm:flex-1', 'min-h-0')
    expect(grid.closest('section')).not.toHaveClass('flex-1')
    expect(grid.closest('section')!.parentElement).toHaveClass('flex', 'flex-1', 'min-h-0', 'flex-col')
    for (const cell of screen.getAllByRole('gridcell')) {
      expect(cell).toHaveClass('[contain:size]', 'min-h-0')
      // 不再用固定的最小高度（原本手機 min-h-20、平板 sm:min-h-36）
      expect(cell).not.toHaveClass('min-h-20', 'sm:min-h-36')
    }
  })
})
