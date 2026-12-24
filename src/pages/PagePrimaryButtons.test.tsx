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
import { NAV_SECTIONS } from '../app/navSections'

// 今天頁（手機）的文字按鈕尺寸與字級（字級跟著「設定 → 字體大小」縮放）
const PAGE_ACTION = ['px-5', 'py-3', 'text-[length:calc(14px*var(--fs))]', 'whitespace-nowrap']

// 各頁右上角的新增按鈕：按鈕名稱（給螢幕閱讀器）沿用原本的文字。
// 第四欄有圖示名稱的頁面（記帳簿、庫存補給、最愛地點、防遺漏提醒、訂閱與續費）用「側邊欄圖示＋小＋」的淡綠圓形按鈕，其他頁是只有「＋」的主色圓形按鈕
const PAGES: [string, ComponentType, string, string | null][] = [
  ['行事曆', CalendarPage, '＋ 新增行程', 'calendar'],
  ['最愛地點', PlacesPage, '＋ 新增地點', 'pin'],
  ['緩緩', TasksPage, '＋ 新增緩緩', 'tasks'],
  ['記帳簿', ShoppingPage, '＋ 新增記帳', 'ledger'],
  ['防遺漏提醒', RemindersPage, '＋ 新增', 'reminders'],
  ['庫存與提醒', InventoryPage, '＋ 新增用品', 'inventory'],
  ['訂閱與續費', SubscriptionsPage, '＋ 新增訂閱', 'subscription'],
]

describe('各頁右上角主按鈕', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('zh-TW')
    useAppStore.setState(emptyAppData())
  })

  it.each(PAGES)('%s：右上角的新增按鈕是圓形圖示按鈕，滑過顯示「新增○○」與快捷鍵說明', (_, Page, name, icon) => {
    render(<MemoryRouter><Page /></MemoryRouter>)
    const head = document.querySelector('[data-page-head]')!
    const btn = within(head as HTMLElement).getByRole('button', { name })
    if (icon) {
      // 側邊欄同一個圖示＋右下角小「＋」，稍大一點、淡綠底加陰影
      expect(btn).toHaveAttribute('data-icon-button', 'iconAdd')
      expect(btn).toHaveClass('rounded-full', 'bg-sage-light', 'size-[calc(58px*var(--fs))]')
      expect(btn.querySelector(`[data-add-icon="${icon}"] [data-icon-name="${icon}"]`)).toBeTruthy()
    } else {
      expect(btn).toHaveAttribute('data-icon-button', 'add')
      expect(btn).toHaveClass('rounded-full', 'bg-sage')
      expect(btn.querySelector('[data-toolbar-icon="plus"]')).toBeTruthy()
    }
    expect(btn).toHaveAttribute('data-quick-add')
    expect(btn).toHaveAttribute('aria-keyshortcuts', 'n')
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

  it('記帳簿：固定支出拆成「新增固定支出」「管理固定支出」兩顆圖示按鈕，接著是「匯入電子發票」與記帳簿圖示的新增按鈕', () => {
    render(<MemoryRouter><ShoppingPage /></MemoryRouter>)
    const actions = document.querySelector('[data-page-head-actions]')!
    const buttons = [...actions.querySelectorAll('button')]
    expect(buttons.map((b) => b.getAttribute('aria-label'))).toEqual(['＋ 新增固定支出', '管理固定支出', '匯入電子發票', '＋ 新增記帳'])
    expect(buttons[0].querySelector('[data-toolbar-icon="batch-add"]')).toBeTruthy()
    expect(buttons[0].querySelector('[data-icon-tip]')!.textContent).toBe('新增固定支出')
    expect(buttons[1].querySelector('[data-toolbar-icon="batch-manage"]')).toBeTruthy()
    expect(buttons[1].querySelector('[data-icon-tip]')!.textContent).toBe('管理固定支出')
    expect(buttons[2].querySelector('[data-icon-tip]')!.textContent).toBe('匯入電子發票')
    expect(buttons[3]).toHaveAttribute('data-icon-button', 'iconAdd')
    // 圖示下方的短文字：手機沒有滑過說明，也看得出用途
    expect(buttons.map((b) => b.querySelector('[data-icon-caption]')?.textContent)).toEqual(['新增固定', '管理固定', '電子發票', undefined])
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

  it('防遺漏提醒：定位與通知狀態縮成一條，跟新增按鈕同一列；完整說明收進 i 圖示', () => {
    render(<MemoryRouter><RemindersPage /></MemoryRouter>)
    const head = document.querySelector('[data-page-head]')!
    const status = head.querySelector('[data-page-head-start] [data-reminder-status]') as HTMLElement
    expect(status).toBeTruthy()
    expect(status).toHaveClass('rounded-full')
    // 畫面上是短字，螢幕閱讀器念完整句子
    expect(within(status).getByRole('status')).toHaveTextContent('還沒開始定位')
    expect(within(status).getByRole('status')).toHaveTextContent('還沒開始定位（需要至少一個已啟用、已設定座標的提醒）')
    const info = within(status).getByRole('button', { name: '網頁版需要保持這個頁面開著，才能偵測你到達或離開某個地點。' })
    expect(info.querySelector('[data-toolbar-icon="info"]')).toBeTruthy()
    expect(info.querySelector('[data-icon-tip]')!.textContent).toContain('網頁版需要保持這個頁面開著')
    // 原本整排的提示區塊已拿掉
    expect(document.body.textContent).not.toContain('定位監測中，進出設定的範圍就會提醒網頁版')
    expect(head.querySelector('[data-page-head-actions] [data-add-icon="reminders"]')).toBeTruthy()
  })

  it('訂閱與續費：本月帳單縮成四個小膠囊，跟新增按鈕同一列；控制台標題與標語拿掉', () => {
    render(<MemoryRouter><SubscriptionsPage /></MemoryRouter>)
    const board = document.querySelector('[data-page-head-start] [data-subs-board]') as HTMLElement
    expect(board).toHaveAttribute('aria-label', '本月帳單控制台')
    const chips = [...board.querySelectorAll('[data-stat-chip]')]
    expect(chips.map((c) => c.getAttribute('data-stat-chip'))).toEqual(['card', 'calendar', 'clock', 'subscription'])
    // 畫面上是短名稱，滑過與螢幕閱讀器是完整名稱
    expect(chips[0].querySelector('[data-icon-tip]')!.textContent).toBe('本月支出')
    expect(chips[0]).toHaveTextContent('本月')
    expect(chips[3]).toHaveTextContent('0 個')
    expect(screen.queryByRole('heading', { name: '本月帳單控制台' })).toBeNull()
    expect(document.body.textContent).not.toContain('慢慢整理，就不會被突然的扣款嚇到。')
  })

  it('側邊欄的記帳簿改用記事本＋筆的圖示（購物車圖示留給記帳項目）', () => {
    expect(NAV_SECTIONS.collect.find((n) => n.key === 'shopping')!.ico).toBe('ledger')
  })

  it.each([...PAGES.map(([name, Page]) => [name, Page] as const), ['今天', TodayPage] as const, ['設定', SettingsPage] as const])(
    '%s：頁面標題不顯示在畫面上（只給螢幕閱讀器），今天頁維持大字問候；沒有標語小字',
    (name, Page) => {
      render(<MemoryRouter><Page /></MemoryRouter>)
      const h1 = screen.getByRole('heading', { level: 1 })
      if (name === '今天') {
        // 今天頁的問候是橫幅主角，用大字（30px，桌機 36px），照常顯示；標題上方保留日期切換列
        expect(h1).toHaveClass('text-[length:calc(20px*var(--fs))]')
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
