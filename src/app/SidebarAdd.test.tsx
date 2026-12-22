import 'fake-indexeddb/auto'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { beforeEach, describe, expect, it } from 'vitest'
import { emptyAppData } from '../core/schema'
import i18n from '../i18n'
import { useAppStore } from '../store/useAppStore'
import { useConsentStore } from '../store/useConsentStore'
import { Layout } from './Layout'

const clicked: string[] = []

function renderAt(path: string) {
  const router = createMemoryRouter([{ path: '/', Component: Layout, children: [{ path: 'tasks', element: <p>緩緩內容</p> }, { path: 'life', element: <p>生活內容</p> }, { path: 'shopping', element: <button type="button" data-quick-add onClick={() => clicked.push('記帳')}>＋ 新增記帳</button> }] }], { initialEntries: [path] })
  render(<RouterProvider router={router} />)
  return screen.getByRole('complementary')
}

describe('側邊欄的「＋ 新增行程」主按鈕', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('zh-TW')
    useConsentStore.setState({ status: 'accepted', record: null, pending: [] })
  })

  it('在品牌標誌與搜尋框之間，沒有自己新增按鈕的頁面（例如生活）直接開啟新增行程視窗', async () => {
    const aside = renderAt('/life')
    const btn = within(aside).getByRole('button', { name: '＋ 新增行程' })
    expect(btn).toHaveClass('w-full', 'bg-sage')
    expect(btn.nextElementSibling).toHaveTextContent('搜尋')
    fireEvent.click(btn)
    // 行程對話框按需載入：等它下載完
    expect(await screen.findByRole('dialog')).toBeInTheDocument()
  })

  it('最愛地點排在庫存補給正下方、防遺漏提醒正上方，連結與圖示不變', () => {
    // 沒存過順序時的預設，以及舊版已自訂過順序（沒有最愛地點）的使用者，結果都一樣
    for (const navOrder of [undefined, { collect: ['shopping', 'inventory', 'reminders', 'subscriptions'] }]) {
      useAppStore.setState({ ...emptyAppData(), settings: { ...emptyAppData().settings, navOrder } })
      const { unmount } = render(<RouterProvider router={createMemoryRouter([{ path: '/', Component: Layout, children: [{ path: 'tasks', element: null }] }], { initialEntries: ['/tasks'] })} />)
      const labels = within(screen.getByRole('complementary')).getAllByRole('link').map((a) => a.textContent ?? '')
      const idx = (label: string) => labels.findIndex((l) => l.startsWith(label))
      expect(idx('最愛地點')).toBe(idx('庫存補給') + 1)
      expect(idx('防遺漏提醒')).toBe(idx('最愛地點') + 1)
      unmount()
    }
    const aside = renderAt('/tasks')
    const links = within(aside).getAllByRole('link').map((a) => a.textContent ?? '')
    const at = (label: string) => links.findIndex((l) => l.startsWith(label))
    expect(at('最愛地點')).toBe(at('庫存補給') + 1)
    expect(at('防遺漏提醒')).toBe(at('最愛地點') + 1)
    const places = within(aside).getByRole('link', { name: '最愛地點' })
    expect(places).toHaveAttribute('href', '/places')
    expect(places.querySelector('[data-icon-name="pin"]')).not.toBeNull()
  })

  it('跟著頁面變：在記帳簿顯示「＋ 新增記帳」並按下那一頁的新增按鈕，不開新增行程', () => {
    clicked.length = 0
    const aside = renderAt('/shopping')
    expect(within(aside).queryByRole('button', { name: '＋ 新增行程' })).not.toBeInTheDocument()
    fireEvent.click(within(aside).getByRole('button', { name: '＋ 新增記帳' }))
    expect(clicked).toEqual(['記帳'])
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('在緩緩頁顯示「＋ 新增緩緩」', () => {
    const aside = renderAt('/tasks')
    expect(within(aside).getByRole('button', { name: '＋ 新增緩緩' })).toBeInTheDocument()
  })

  it('電腦版側欄不放「生活」：主導覽是今天、行事曆、緩緩，生活頁的五項直接列在「收集與整理」', () => {
    const aside = renderAt('/tasks')
    expect(within(aside).queryByRole('link', { name: '生活' })).not.toBeInTheDocument()
    expect(within(aside).getByRole('link', { name: '記帳簿' })).toBeInTheDocument()
  })
})
