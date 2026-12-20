import { fireEvent, render, screen, within } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import '../i18n'
import css from '../index.css?raw'
import { getContrastRatio } from '../core/contrast'
import { EVENT_ICON_KEYS, ICON_BG, resolveEventIcon } from '../core/eventIcons'
import { THEME_KEY } from '../core/theme'
import { EventChipIcon, EventIconBadge, EventIconPicker } from './EventIcon'

/** jsdom 會把行內樣式的 hex 轉成 rgb()，比對前先轉成同一種格式 */
const rgb = (hex: string) => {
  const n = parseInt(hex.slice(1), 16)
  return `rgb(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255})`
}
const STICKER_INK = 'text-[color:var(--icon-sticker-ink)]'

describe('生活小圖示：手帳貼紙鎖定原色', () => {
  beforeEach(() => {
    localStorage.setItem(THEME_KEY, 'dark')
    document.documentElement.dataset.theme = 'dark'
  })
  afterEach(() => {
    localStorage.clear()
    delete document.documentElement.dataset.theme
  })

  it('淺色與深色主題都定義同一個貼紙線色，且在每一款粉彩圓底上都清楚可辨（非文字對比 ≥ 3:1）', () => {
    const defs = [...css.matchAll(/--icon-sticker-ink:\s*([^;]+);/g)].map((m) => m[1].trim())
    expect(defs).toEqual(['#4f6b60', '#4f6b60'])
    for (const k of EVENT_ICON_KEYS) expect(getContrastRatio('#4f6b60', ICON_BG[k])!, k).toBeGreaterThanOrEqual(3)
  })

  it('深色模式下 EventIconBadge 圓底維持 ICON_BG 原色，線條套用 --icon-sticker-ink', () => {
    const { container } = render(<EventIconBadge event={{ title: '吃火鍋' }} />)
    const badge = container.querySelector('[data-icon="meal"]') as HTMLElement
    expect(badge.style.background).toBe(rgb(ICON_BG.meal))
    expect(badge.className).toContain(STICKER_INK)
  })

  it('自訂卡片文字色（磚紅）裡的 EventChipIcon 包一層粉彩貼紙底框，不被卡片文字色染色', () => {
    const { container } = render(
      <span style={{ color: '#b5523b' }}>
        <EventChipIcon icon={resolveEventIcon({ title: '星巴克' })} />
      </span>,
    )
    const chip = container.querySelector('[data-chip-icon="cafe"]') as HTMLElement
    expect(chip).toHaveAttribute('aria-hidden', 'true')
    expect(chip.style.background).toBe(rgb(ICON_BG.cafe))
    expect(chip.className).toContain(STICKER_INK)
    expect(chip.className).toContain('shrink-0')
    expect(chip.querySelector('svg')).toHaveAttribute('data-icon-name', 'cafe')
  })

  it('自訂 Emoji 的膠囊圖示維持原本的文字圖示', () => {
    const { container } = render(<EventChipIcon icon={resolveEventIcon({ title: '小聚', icon: '🎉' })} />)
    expect(container.querySelector('[data-emoji-icon]')).toHaveTextContent('🎉')
    expect(container.querySelector('[data-chip-icon]')).toBeNull()
  })
})

function Harness({ initialTitle = '', defaultExpanded }: { initialTitle?: string; defaultExpanded?: boolean }) {
  const [title, setTitle] = useState(initialTitle)
  const [icon, setIcon] = useState<string | undefined>()
  return (
    <>
      <input aria-label="標題" value={title} onChange={(e) => setTitle(e.target.value)} />
      <output data-testid="value">{icon ?? '(自動)'}</output>
      <EventIconPicker value={icon} onChange={setIcon} title={title} defaultExpanded={defaultExpanded} />
    </>
  )
}

const radios = () => within(screen.getByRole('radiogroup', { name: '圖示' })).getAllByRole('radio')
const radioNames = () => radios().map((r) => r.getAttribute('aria-label') ?? r.textContent)

describe('EventIconPicker：單行智慧膠囊列', () => {
  afterEach(() => localStorage.clear())

  it('收合時只渲染智慧候選列（自動、3 顆候選、無圖示），不顯示分類面板與輸入框', () => {
    render(<Harness />)
    expect(radioNames()).toEqual(['自動', '用餐', '飲料', '運動', '無圖示'])
    expect(screen.getByRole('button', { name: '更多圖示' })).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByLabelText('搜尋圖示')).toBeNull()
    expect(screen.queryByLabelText('自訂 Emoji 或圖示名稱')).toBeNull()
  })

  it('依標題即時切換關聯候選，「自動」膠囊顯示依優先順序配對的圖示名稱', () => {
    render(<Harness />)
    fireEvent.change(screen.getByLabelText('標題'), { target: { value: '爬山完吃火鍋' } })
    expect(radioNames()).toEqual(['自動（用餐）', '運動', '用餐', '飲料', '無圖示'])
    fireEvent.change(screen.getByLabelText('標題'), { target: { value: '去路易莎看書' } })
    expect(radioNames()).toEqual(['自動（飲料）', '飲料', '學習', '用餐', '無圖示'])
  })

  it('點選候選圓鈕會選取並記進最近常用（acacia_recent_event_icons，最多 6 個）', () => {
    render(<Harness initialTitle="爬山" />)
    fireEvent.click(screen.getByRole('radio', { name: '運動' }))
    expect(screen.getByTestId('value')).toHaveTextContent('exercise')
    expect(screen.getByRole('radio', { name: '運動' })).toHaveAttribute('aria-checked', 'true')
    expect(JSON.parse(localStorage.getItem('acacia_recent_event_icons')!)).toEqual(['exercise'])
  })

  it('展開後直接平鋪全部 30 款圖示（沒有搜尋框與分組），選取不在候選裡的圖示會並列顯示在單行列', () => {
    render(<Harness />)
    fireEvent.click(screen.getByRole('button', { name: '更多圖示' }))
    expect(screen.getByRole('button', { name: '收起' })).toHaveAttribute('aria-expanded', 'true')
    expect(screen.queryByRole('searchbox')).toBeNull()
    const all = screen.getByRole('group', { name: '更多圖示' })
    expect(all.querySelectorAll('[data-icon-option]')).toHaveLength(30)
    fireEvent.click(within(all).getByRole('button', { name: '醫療' }))
    expect(screen.getByTestId('value')).toHaveTextContent('health')
    expect(screen.getByRole('radio', { name: '醫療' })).toHaveAttribute('aria-checked', 'true')
  })

  it('defaultExpanded 一開啟就顯示完整分類與自訂輸入框；輸入 Emoji 後單行列出現已選的自訂膠囊', () => {
    render(<Harness defaultExpanded />)
    const input = screen.getByLabelText('自訂 Emoji 或圖示名稱')
    fireEvent.change(input, { target: { value: '🎓' } })
    expect(screen.getByTestId('value')).toHaveTextContent('🎓')
    expect(screen.getByRole('radio', { name: '自訂圖示：🎓' })).toHaveAttribute('aria-checked', 'true')
    fireEvent.click(screen.getByRole('button', { name: '清除' }))
    expect(screen.getByTestId('value')).toHaveTextContent('(自動)')
  })
})
