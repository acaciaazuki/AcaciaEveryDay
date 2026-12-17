import { describe, expect, it } from 'vitest'
import { CARD_PALETTE, isUnsetBg, nearestPaletteEntry, resolvePickedColors } from './cardPalette'
import { readFileSync } from 'node:fs'
import { DARK_SURFACE, getContrastRatio, parseHex, toHex } from './contrast'

describe('卡片 10 色（深淺兩版）', () => {
  it('剛好 10 色，key 不重複', () => {
    expect(CARD_PALETTE).toHaveLength(10)
    expect(new Set(CARD_PALETTE.map((e) => e.key)).size).toBe(10)
  })

  it('任何一個淺色版疊在任何一個深色版上，對比都 ≥ 4.5，背景與文字可以自由搭配', () => {
    for (const bg of CARD_PALETTE) {
      for (const text of CARD_PALETTE) {
        expect(getContrastRatio(text.pale, bg.deep), `${text.key} 字 / ${bg.key} 底（淺色模式）`).toBeGreaterThanOrEqual(4.5)
        expect(getContrastRatio(text.deep, bg.pale), `${text.key} 字 / ${bg.key} 底（深色模式）`).toBeGreaterThanOrEqual(4.5)
      }
    }
  })

  it('卡片裡淡一點的小字（index.css 的 [data-picked] .text-muted）任何搭配對比也 ≥ 4.5', () => {
    const css = readFileSync('src/index.css', 'utf8')
    const opacity = Number(/\[data-picked\] \.text-muted \{[^}]*opacity:\s*([\d.]+)/.exec(css)![1])
    const mix = (fg: string, bg: string) => {
      const a = parseHex(fg)!
      const b = parseHex(bg)!
      return toHex([0, 1, 2].map((i) => a[i] * opacity + b[i] * (1 - opacity)) as [number, number, number])
    }
    for (const bg of CARD_PALETTE) {
      for (const text of CARD_PALETTE) {
        expect(getContrastRatio(mix(text.pale, bg.deep), bg.deep)!).toBeGreaterThanOrEqual(4.5)
        expect(getContrastRatio(mix(text.deep, bg.pale), bg.pale)!).toBeGreaterThanOrEqual(4.5)
      }
    }
  })

  it('淺色卡片在深色畫面、深色卡片在白色畫面都一眼分得出來', () => {
    for (const e of CARD_PALETTE) {
      expect(getContrastRatio(e.pale, DARK_SURFACE)!).toBeGreaterThanOrEqual(7)
      expect(getContrastRatio(e.deep, '#ffffff')!).toBeGreaterThanOrEqual(4.5)
    }
  })

  it('淺色模式是深底淺字，深色模式是淺底深字；存的值不管哪個模式都一樣', () => {
    expect(resolvePickedColors('#2d5480', '#fbe6d0', false)).toEqual({ bg: '#2d5480', text: '#fbe6d0' })
    expect(resolvePickedColors('#2d5480', '#fbe6d0', true)).toEqual({ bg: '#d9e8fa', text: '#7f4a1a' })
  })

  it('沒選文字色時用跟背景同色系的文字', () => {
    expect(resolvePickedColors('#2f5d4a', undefined, false)).toEqual({ bg: '#2f5d4a', text: '#d5efe1' })
    expect(resolvePickedColors('#2f5d4a', undefined, true)).toEqual({ bg: '#d5efe1', text: '#2f5d4a' })
  })

  it('沒選背景色（沒有值、白色、舊版預設薄荷底）時回傳 null，維持各頁預設樣式，文字色也不套用', () => {
    for (const v of [undefined, '', '#ffffff', '#FFF', '#eaf6ef']) {
      expect(isUnsetBg(v)).toBe(true)
      expect(resolvePickedColors(v, '#8f3f3a', false)).toBeNull()
      expect(resolvePickedColors(v, '#8f3f3a', true)).toBeNull()
    }
    expect(isUnsetBg('#2f5d4a')).toBe(false)
  })

  it('舊版色票與自訂顏色對應到最接近的色系，灰色系歸到石板灰', () => {
    expect(nearestPaletteEntry('#fde9d9')?.key).toBe('amber') // 舊版杏桃
    expect(nearestPaletteEntry('#ebe6f6')?.key).toBe('violet') // 舊版薰衣草
    expect(nearestPaletteEntry('#8f3f3a')?.key).toBe('brick') // 舊版磚紅
    expect(nearestPaletteEntry('#2c5e66')?.key).toBe('teal') // 舊版青碧
    expect(nearestPaletteEntry('#555555')?.key).toBe('slate')
    expect(nearestPaletteEntry('#f2f2f2')?.key).toBe('slate')
    expect(nearestPaletteEntry(undefined)).toBeUndefined()
    // 新色票的深淺兩版都對應回自己
    for (const e of CARD_PALETTE) {
      expect(nearestPaletteEntry(e.deep)).toBe(e)
      expect(nearestPaletteEntry(e.pale.toUpperCase())).toBe(e)
    }
  })
})
