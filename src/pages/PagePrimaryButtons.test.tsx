import 'fake-indexeddb/auto'
import { render, screen, within } from '@testing-library/react'
import type { ComponentType } from 'react'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it } from 'vitest'
import i18n from '../i18n'
import { emptyAppData } from '../core/schema'
import { useAppStore } from '../store/useAppStore'
import { SettingsPage } from './SettingsPage'
import { CalendarPage } from './CalendarPage'
import { InventoryPage } from './InventoryPage'
import { PlacesPage } from './PlacesPage'
import { RemindersPage } from './RemindersPage'
import { ShoppingPage } from './ShoppingPage'
import { SubscriptionsPage } from './SubscriptionsPage'
import { TasksPage } from './TasksPage'
import { TodayPage } from './TodayPage'

// 今天頁（手機）的文字按鈕尺寸與字級（字級跟著「設定 → 字體大小」縮放）
const PAGE_ACTION = ['px-5', 'py-3', 'text-[length:calc(14px*var(--fs))]', 'whitespace-nowrap']

// 各頁右上角的新增按鈕：圓形、只有「＋」，按鈕名稱（給螢幕閱讀器）沿用原本的文字
const PAGES: [string, ComponentType, string][] = [
  ['行事曆', CalendarPage, '＋ 新增行程'],
  ['最愛地點', PlacesPage, '＋ 新增地點'],
  ['緩緩', TasksPage, '＋ 新增緩緩'],
  ['購物清單與記帳本', ShoppingPage, '＋ 新增記帳'],
  ['防遺漏提醒', RemindersPage, '＋ 新增'],
  ['庫存與提醒', InventoryPage, '＋ 新增用品'],
  ['訂閱與續費', SubscriptionsPage, '＋ 新增訂閱'],
]

describe('各頁右上角主按鈕', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('zh-TW')
    useAppStore.setState(emptyAppData())
  })

  it.each(PAGES)('%s：右上角的新增按鈕是圓形「＋」，滑過顯示「新增○○」與快捷鍵說明', (_, Page, name) => {
    render(<MemoryRouter><Page /></MemoryRouter>)
    const head = document.querySelector('[data-page-head]')!
    const btn = within(head as HTMLElement).getByRole('button', { name })
    expect(btn).toHaveAttribute('data-icon-button', 'add')
    expect(btn).toHaveAttribute('data-quick-add')
    expect(btn).toHaveAttribute('aria-keyshortcuts', 'n')
    expect(btn).toHaveClass('rounded-full', 'bg-sage')
    expect(btn).not.toHaveAttribute('title')
    // 按鈕上看不到文字，只有圖示；說明在滑過時浮出（去掉開頭的「＋」，下面加快捷鍵）
    const tip = btn.querySelector('[data-icon-tip]')!
    expect(tip).toHaveAttribute('aria-hidden', 'true')
    expect(tip.textContent).toBe(`${name.replace(/^＋\s*/, '')}快捷鍵：按 N 快速新增`)
    // 新增按鈕排在最右邊
    expect(btn.closest('[data-page-head-actions]')).toHaveClass('ml-auto')
  })

  it('今天頁（手機）的新增按鈕維持文字按鈕', () => {
    render(<MemoryRouter><TodayPage /></MemoryRouter>)
    const head = screen.getByRole('heading', { level: 1 }).closest('[data-page-head]')!
    const btn = [...head.querySelectorAll('button')].find((b) => b.textContent?.trim() === '＋ 新增行程')
    expect(btn).toBeTruthy()
    expect(btn).toHaveClass(...PAGE_ACTION)
  })

  it('記帳本：固定支出拆成「新增固定支出」「管理固定支出」兩顆圖示按鈕，旁邊是圓形新增按鈕', () => {
    render(<MemoryRouter><ShoppingPage /></MemoryRouter>)
    const actions = document.querySelector('[data-page-head-actions]')!
    const buttons = [...actions.querySelectorAll('button')]
    expect(buttons.map((b) => b.getAttribute('aria-label'))).toEqual(['＋ 新增固定支出', '管理固定支出', '＋ 新增記帳'])
    expect(buttons[0].querySelector('[data-toolbar-icon="batch-add"]')).toBeTruthy()
    expect(buttons[0].querySelector('[data-icon-tip]')!.textContent).toBe('新增固定支出')
    expect(buttons[1].querySelector('[data-toolbar-icon="batch-manage"]')).toBeTruthy()
    expect(buttons[1].querySelector('[data-icon-tip]')!.textContent).toBe('管理固定支出')
    expect(buttons[2]).toHaveAttribute('data-icon-button', 'add')
  })

  it('緩緩：儲存狀態改成圓形圖示，狀態文字與說明在滑過時浮出', () => {
    render(<MemoryRouter><TasksPage /></MemoryRouter>)
    const badge = document.querySelector('[data-page-head-actions] [data-storage-badge]')!
    expect(badge).toHaveAttribute('aria-label', '本機離線儲存')
    expect(badge).toHaveClass('rounded-full')
    expect(badge).not.toHaveAttribute('title')
    expect(badge.querySelector('[data-icon-tip]')!.textContent).toBe('本機離線儲存目前的資料儲存狀態；點一下前往設定頁管理雲端同步與 JSON 備份')
  })

  it('行事曆主標題與其他頁 PageHead 主標題同樣式', () => {
    const { unmount } = render(<MemoryRouter><PlacesPage /></MemoryRouter>)
    const places = screen.getByRole('heading', { level: 1 }).className
    unmount()
    render(<MemoryRouter><CalendarPage /></MemoryRouter>)
    expect(screen.getByRole('heading', { level: 1 }).className).toBe(places)
  })

  it.each([...PAGES.map(([name, Page]) => [name, Page] as const), ['今天', TodayPage] as const, ['設定', SettingsPage] as const])(
    '%s：頁面標題不顯示在畫面上（只給螢幕閱讀器），今天頁維持大字問候；沒有標語小字',
    (name, Page) => {
      render(<MemoryRouter><Page /></MemoryRouter>)
      const h1 = screen.getByRole('heading', { level: 1 })
      if (name === '今天') {
        // 今天頁的問候是橫幅主角，用大字（30px，桌機 36px），照常顯示；標題上方保留日期切換列
        expect(h1).toHaveClass('text-[length:calc(30px*var(--fs))]')
        expect(h1).not.toHaveClass('sr-only')
        expect(screen.getByRole('button', { name: '往前' })).toBeInTheDocument()
      } else {
        expect(h1).toHaveClass('sr-only')
      }
      for (const tagline of ['把重要的事，放進剛好的位置', '不急，但記得要做', '每月 10 日至次月 9 日結算', '搜尋地點自動抓取資訊'])
        expect(document.body.textContent).not.toContain(tagline)
    },
  )
})
