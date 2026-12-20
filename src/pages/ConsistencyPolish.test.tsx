import 'fake-indexeddb/auto'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { CARD_PALETTE } from '../core/cardPalette'
import { emptyAppData } from '../core/schema'
import i18n from '../i18n'
import de from '../i18n/locales/de.json'
import en from '../i18n/locales/en.json'
import fr from '../i18n/locales/fr.json'
import ja from '../i18n/locales/ja.json'
import ko from '../i18n/locales/ko.json'
import zhTW from '../i18n/locales/zh-TW.json'
import { useAppStore } from '../store/useAppStore'
import { ShoppingPage } from './ShoppingPage'

const LOCALES = { 'zh-TW': zhTW, ja, en, ko, fr, de }

describe('名稱一致與記帳清單細節', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('zh-TW')
    useAppStore.setState(emptyAppData())
  })

  it('手機底部導覽的名稱跟側邊欄是同一個詞（可以縮短，但不能換成別的說法）', () => {
    for (const [lng, d] of Object.entries(LOCALES)) {
      for (const key of ['places', 'tasks', 'shopping', 'life'] as const) {
        const short = d.nav.mobile[key].toLowerCase()
        const full = d.nav[key].toLowerCase()
        expect(full.includes(short), `${lng} nav.mobile.${key}「${short}」應該是「${full}」的一部分`).toBe(true)
      }
    }
  })

  it('每個卡片背景色在深色、淺色模式都有六語色名，不會用色碼當名稱', () => {
    for (const [lng, d] of Object.entries(LOCALES)) {
      for (const c of CARD_PALETTE) {
        for (const group of ['palette', 'paletteLight'] as const) {
          const name = (d.colors[group] as Record<string, string>)[c.key]
          expect(name, `${lng} colors.${group}.${c.key}`).toBeTruthy()
          expect(name).not.toMatch(/^#/)
        }
      }
    }
  })

  it('有金額的已付款帳目不劃線；沒金額的打勾項目（購物清單買完）才劃線；沒填商店時不顯示「未指定商店」', () => {
    const d = '2026-12-04'
    // 固定「今天」在帳目當天：不固定的話，實際日期跨到下一個記帳期間後，這兩筆就不在記帳清單裡
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 11, 4, 20, 0))
    try {
      useAppStore.setState({
        shopping: [
          { id: 'a', title: '晚餐', amt: 250, store: '', cat: 'food', date: d, time: '19:00', done: true },
          { id: 'b', title: '牛奶', amt: 0, store: '全聯', cat: 'food', date: d, time: '', done: true },
        ],
      })
      render(<MemoryRouter><ShoppingPage /></MemoryRouter>)
      const list = screen.getByRole('list', { name: '記帳清單' })
      expect(within(list).getByText('晚餐')).not.toHaveClass('line-through')
      expect(within(list).getByText('牛奶')).toHaveClass('line-through')
      expect(within(list).queryByText(/未指定商店/)).not.toBeInTheDocument()
      // 店家放在分類、時間、付款方式之後
      expect(within(list).getByText(/食 · 全聯$/)).toBeInTheDocument()
    } finally {
      vi.useRealTimers()
    }
  })

  it('記帳清單：數量是 1 不顯示「1 ×」、大於 1 才拆單價；已付款的勾勾是灰色，深綠框留給還沒處理的', () => {
    const d = '2026-12-04'
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 11, 4, 20, 0))
    try {
      useAppStore.setState({
        shopping: [
          { id: 'a', title: '機車', amt: 55000, unitPrice: 55000, quantity: 1, store: '', cat: 'transport', date: d, time: '', payment: '現金', done: true },
          { id: 'b', title: '雞蛋', amt: 120, unitPrice: 60, quantity: 2, store: '全聯', cat: 'food', date: d, time: '', done: false },
        ],
      })
      render(<MemoryRouter><ShoppingPage /></MemoryRouter>)
      const list = screen.getByRole('list', { name: '記帳清單' })
      const rowA = list.querySelector('[data-expense-row="a"]')!
      const rowB = list.querySelector('[data-expense-row="b"]')!
      expect(rowA.textContent).not.toMatch(/1 ×/)
      expect(rowA).toHaveTextContent('現金')
      expect(rowB).toHaveTextContent(/2 × NT\$60 · 全聯/)
      const checkA = within(rowA as HTMLElement).getByRole('button', { name: '標記為待購' })
      const checkB = within(rowB as HTMLElement).getAllByRole('button')[0]!
      expect(checkA).not.toHaveClass('bg-sage')
      expect(checkA).toHaveClass('text-muted')
      expect(checkB).toHaveClass('border-sage')
    } finally {
      vi.useRealTimers()
    }
  })

  it('選背景色存的仍是色碼，不會把色名存進資料', async () => {
    render(<MemoryRouter><ShoppingPage /></MemoryRouter>)
    fireEvent.click(screen.getByRole('button', { name: '＋ 新增記帳' }))
    const dialog = await screen.findByRole('dialog', { name: '新增購物記帳' })
    fireEvent.change(within(dialog).getByPlaceholderText('買了什麼？'), { target: { value: '咖啡' } })
    fireEvent.click(within(within(dialog).getByRole('radiogroup', { name: '卡片背景色' })).getByRole('radio', { name: '奶油可可' }))
    fireEvent.click(within(dialog).getByText('儲存'))
    expect(useAppStore.getState().shopping[0]).toMatchObject({ title: '咖啡', bgColor: '#76513b', titleColor: '#fff4e8' })
    expect(useAppStore.getState().shopping[0]).not.toHaveProperty('key')
  })
})
