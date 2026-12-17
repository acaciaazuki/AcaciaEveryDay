import { describe, expect, it } from 'vitest'
import { CARD_PALETTE, isUnsetBg, nearestPaletteEntry, resolvePickedColors, storedBg, storedText } from './cardPalette'
import { readFileSync } from 'node:fs'
import { getContrastRatio, parseHex, rgbToHsl, toHex } from './contrast'

describe('卡片 10 色（深色模式、淺色模式各一套）', () => {
  it('剛好 10 色，key 不重複', () => {
    expect(CARD_PALETTE).toHaveLength(10)
    expect(new Set(CARD_PALETTE.map((e) => e.key)).size).toBe(10)
  })

  it('兩種模式任何底色配任何文字色，對比都 ≥ 4.5（WCAG AA），背景與文字可以自由搭配', () => {
    for (const bg of CARD_PALETTE) {
      for (const text of CARD_PALETTE) {
        expect(getContrastRatio(text.darkText, bg.darkBg), `${text.key} 字 / ${bg.key} 底（深色模式）`).toBeGreaterThanOrEqual(4.5)
        expect(getContrastRatio(text.lightText, bg.lightBg), `${text.key} 字 / ${bg.key} 底（淺色模式）`).toBeGreaterThanOrEqual(4.5)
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
        expect(getContrastRatio(mix(text.darkText, bg.darkBg), bg.darkBg)!, `${text.key} / ${bg.key} 深色`).toBeGreaterThanOrEqual(4.5)
        expect(getContrastRatio(mix(text.lightText, bg.lightBg), bg.lightBg)!, `${text.key} / ${bg.key} 淺色`).toBeGreaterThanOrEqual(4.5)
      }
    }
  })

  it('同一色在兩種模式的底色色相一致，切換外觀時認得出是同一個顏色', () => {
    const hueDist = (a: string, b: string) => {
      const d = Math.abs(rgbToHsl(parseHex(a)!)[0] - rgbToHsl(parseHex(b)!)[0])
      return Math.min(d, 1 - d)
    }
    for (const e of CARD_PALETTE) {
      expect(hueDist(e.darkBg, e.lightBg), e.key).toBeLessThan(0.1)
    }
  })

  it('照設計稿的色碼（只有三個深色底調深到對比達標）', () => {
    const forest = CARD_PALETTE.find((e) => e.key === 'forest')!
    expect(forest).toEqual({ key: 'forest', darkBg: '#2d6a4f', darkText: '#e6f4ea', lightBg: '#e6f4ea', lightText: '#1f3d2e' })
    expect(CARD_PALETTE.map((e) => e.lightBg)).toEqual(['#e6f4ea', '#f0f7ea', '#e8f0fb', '#f6eef9', '#fff7e6', '#e8f1f6', '#e7f6f2', '#f3e8ff', '#fff9e6', '#e8f5f1'])
    expect(CARD_PALETTE.map((e) => e.darkBg)).toEqual(['#2d6a4f', '#506a43', '#2e5b8f', '#6b5ca7', '#8a5e3b', '#3f5d6b', '#416a64', '#5b3b6e', '#785f31', '#2a4d49'])
  })

  it('深色模式是深底淺字，淺色模式是淺底深字；存的值不管哪個模式都一樣', () => {
    expect(resolvePickedColors('#2e5b8f', '#fff6eb', true)).toEqual({ bg: '#2e5b8f', text: '#fff6eb' })
    expect(resolvePickedColors('#2e5b8f', '#fff6eb', false)).toEqual({ bg: '#e8f0fb', text: '#8a5e3b' })
  })

  it('沒選文字色時用跟背景同色系的文字', () => {
    expect(resolvePickedColors('#2d6a4f', undefined, true)).toEqual({ bg: '#2d6a4f', text: '#e6f4ea' })
    expect(resolvePickedColors('#2d6a4f', undefined, false)).toEqual({ bg: '#e6f4ea', text: '#1f3d2e' })
  })

  it('沒選背景色（沒有值、白色、舊版預設薄荷底）時回傳 null，維持各頁預設樣式，文字色也不套用', () => {
    for (const v of [undefined, '', '#ffffff', '#FFF', '#eaf6ef']) {
      expect(isUnsetBg(v)).toBe(true)
      expect(resolvePickedColors(v, '#8f3f3a', false)).toBeNull()
      expect(resolvePickedColors(v, '#8f3f3a', true)).toBeNull()
    }
    expect(isUnsetBg('#2d6a4f')).toBe(false)
  })

  it('每一色的四個色碼與存檔值都對應回自己；同一色碼出現在兩組時以存檔值為準', () => {
    for (const e of CARD_PALETTE) {
      for (const v of [e.darkBg, e.darkText, e.lightBg, e.lightText.toUpperCase()]) {
        // 紫羅蘭的淺色模式文字色 #5b3b6e 剛好是梅紫的存檔底色，以存檔值為準（見下一行）
        if (e.key === 'violet' && v === e.lightText.toUpperCase()) continue
        expect(nearestPaletteEntry(v)).toBe(e)
      }
      expect(nearestPaletteEntry(storedBg(e))).toBe(e)
      expect(nearestPaletteEntry(storedText(e))).toBe(e)
    }
    // #5b3b6e 是梅紫的深色底，也是紫羅蘭的淺色模式文字色
    expect(nearestPaletteEntry('#5b3b6e')?.key).toBe('plum')
  })

  it('上一版 10 色存過的顏色對應到同名的新色，切換配色不會讓使用者的選擇跑掉', () => {
    const legacy: [string, string][] = [
      ['#2f5d4a', 'forest'], ['#d5efe1', 'forest'],
      ['#285a62', 'teal'], ['#2d5480', 'ocean'],
      ['#363f73', 'ocean'], ['#54428a', 'violet'],
      ['#723a68', 'plum'], ['#85362f', 'amber'],
      ['#7f4a1a', 'amber'], ['#fbe6d0', 'amber'],
      ['#575320', 'olive'], ['#f1edc6', 'olive'],
      ['#434f5b', 'slate'],
    ]
    for (const [v, key] of legacy) expect(nearestPaletteEntry(v)?.key, v).toBe(key)
  })

  it('更早的舊版色票與自訂顏色依色相找最接近的色系，灰色系歸到石板藍', () => {
    expect(nearestPaletteEntry('#ebe6f6')?.key).toBe('violet') // 舊版薰衣草
    expect(nearestPaletteEntry('#2c5e66')?.key).toBe('teal') // 舊版青碧
    expect(nearestPaletteEntry('#555555')?.key).toBe('slate')
    expect(nearestPaletteEntry('#f2f2f2')?.key).toBe('slate')
    expect(nearestPaletteEntry(undefined)).toBeUndefined()
  })
})
