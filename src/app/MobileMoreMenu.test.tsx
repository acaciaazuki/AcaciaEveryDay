import 'fake-indexeddb/auto'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it } from 'vitest'
import { emptyAppData } from '../core/schema'
import i18n from '../i18n'
import { useAppStore } from '../store/useAppStore'
import { MobileMoreMenu } from './MobileMoreMenu'

describe('手機底部導覽的「更多」', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('zh-TW')
    useAppStore.setState(emptyAppData())
  })

  it('列出防遺漏、訂閱、庫存與設定（依側邊欄排序），不重複列出底部已有的購物清單', () => {
    useAppStore.setState((s) => ({ settings: { ...s.settings, navOrder: { collect: ['inventory', 'shopping', 'reminders', 'subscriptions'] } } }))
    render(<MemoryRouter><MobileMoreMenu invAlerts={0} /></MemoryRouter>)
    fireEvent.click(screen.getByRole('button', { name: '更多' }))
    const nav = within(screen.getByRole('dialog', { name: '更多功能' })).getByRole('navigation')
    expect(within(nav).getAllByRole('link').map((a) => a.textContent)).toEqual(['庫存與提醒', '防遺漏提醒', '訂閱與續費', '設定'])
  })

  it('在設定頁時「更多」是選取狀態；用品需要注意時有提示', () => {
    render(<MemoryRouter initialEntries={['/settings']}><MobileMoreMenu invAlerts={2} /></MemoryRouter>)
    const btn = screen.getByRole('button', { name: /更多/ })
    expect(btn).toHaveClass('text-sage-dark')
    expect(btn).toHaveTextContent('2 項用品需要注意（汰換、即期或補貨）')
  })
})
