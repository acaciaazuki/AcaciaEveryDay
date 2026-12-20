import { fireEvent, render, screen, within } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, describe, expect, it } from 'vitest'
import { IconSelect, type IconOption } from './IconSelect'

const options: IconOption<'a' | 'b' | 'c'>[] = [
  { value: 'a', label: '餐廳', icon: 'meal' },
  { value: 'b', label: '咖啡', icon: 'cafe' },
  { value: 'c', label: '公園', icon: 'park' },
]

function Demo({ onValue }: { onValue?: (v: string) => void }) {
  const [v, setV] = useState<'a' | 'b' | 'c'>('a')
  return (
    <IconSelect
      label="分類"
      value={v}
      options={options}
      onChange={(x) => {
        setV(x)
        onValue?.(x)
      }}
    />
  )
}

describe('IconSelect', () => {
  it('收起時顯示已選項目的圖示與名稱；展開後每個選項都有圖示', () => {
    render(<Demo />)
    const box = screen.getByRole('combobox', { name: '分類' })
    expect(box).toHaveTextContent('餐廳')
    expect(box.querySelector('[data-icon-name="meal"]')).not.toBeNull()
    fireEvent.click(box)
    const list = screen.getByRole('listbox')
    const opts = within(list).getAllByRole('option')
    expect(opts).toHaveLength(3)
    expect(opts[1]!.querySelector('[data-icon-name="cafe"]')).not.toBeNull()
    expect(opts[2]!.querySelector('[data-icon-name="park"]')).not.toBeNull()
    expect(opts[0]).toHaveAttribute('aria-selected', 'true')
  })

  it('點選項目會更新並收起，按 Esc 只收選單', () => {
    const seen: string[] = []
    render(<Demo onValue={(v) => seen.push(v)} />)
    const box = screen.getByRole('combobox', { name: '分類' })
    fireEvent.click(box)
    fireEvent.click(screen.getByRole('option', { name: /公園/ }))
    expect(seen).toEqual(['c'])
    expect(box).toHaveTextContent('公園')
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
    fireEvent.click(box)
    fireEvent.keyDown(box, { key: 'Escape' })
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
  })

  it('鍵盤可操作：↓ 移動、Enter 選取', () => {
    const seen: string[] = []
    render(<Demo onValue={(v) => seen.push(v)} />)
    const box = screen.getByRole('combobox', { name: '分類' })
    fireEvent.keyDown(box, { key: 'ArrowDown' })
    fireEvent.keyDown(box, { key: 'ArrowDown' })
    fireEvent.keyDown(box, { key: 'Enter' })
    expect(seen).toEqual(['b'])
    expect(box).toHaveTextContent('咖啡')
  })

  describe('深色模式：手帳貼紙鎖定原色', () => {
    afterEach(() => {
      delete document.documentElement.dataset.theme
    })

    it('圖示底框維持原始粉彩色碼，線色套用 --icon-sticker-ink 不被壓暗染色', () => {
      document.documentElement.dataset.theme = 'dark'
      const colored: IconOption<'x' | 'y'>[] = [
        { value: 'x', label: '咖啡', icon: 'cafe', bg: '#f6e7d8' },
        { value: 'y', label: '其他', icon: 'park' },
      ]
      render(<IconSelect label="分類" value="x" options={colored} onChange={() => {}} />)
      const box = screen.getByRole('combobox', { name: '分類' })
      fireEvent.click(box)
      const opts = within(screen.getByRole('listbox')).getAllByRole('option')
      const chipOf = (el: Element, icon: string) => el.querySelector(`[data-icon-name="${icon}"]`)!.parentElement as HTMLElement
      // jsdom 會把行內樣式的 hex 轉成 rgb()
      expect(chipOf(box, 'cafe').style.background).toBe('rgb(246, 231, 216)')
      expect(chipOf(opts[0]!, 'cafe').style.background).toBe('rgb(246, 231, 216)')
      expect(chipOf(opts[1]!, 'park').style.background).toBe('rgb(234, 246, 239)')
      for (const chip of [chipOf(box, 'cafe'), chipOf(opts[0]!, 'cafe'), chipOf(opts[1]!, 'park')]) {
        expect(chip.className).toContain('text-[color:var(--icon-sticker-ink)]')
        expect(chip.className).not.toContain('--hc-text-')
      }
    })
  })
})
