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

  it('完全照指定的色碼，深色與淺色兩套依相同順序對應', () => {
    expect(CARD_PALETTE.map((e) => [e.darkBg, e.darkText])).toEqual([
      ['#285c48', '#f0f6ef'], ['#526b4a', '#f3f6e9'], ['#244e70', '#edf4fa'], ['#625477', '#f4eff8'], ['#76513b', '#fff4e8'],
      ['#3e5963', '#edf4f5'], ['#3f7067', '#eaf5f1'], ['#67465f', '#f7eef5'], ['#806638', '#fff6e4'], ['#294d49', '#eaf4f0'],
    ])
    expect(CARD_PALETTE.map((e) => [e.lightBg, e.lightText])).toEqual([
      ['#e7f1e8', '#254536'], ['#eaf0e1', '#3c5135'], ['#e6eff7', '#294b68'], ['#eee9f3', '#514263'], ['#f4eae1', '#684832'],
      ['#e7eff0', '#36525b'], ['#e3f0ec', '#315b51'], ['#f1e8ef', '#5a3d53'], ['#f4eedc', '#66532f'], ['#e4efeb', '#294d47'],
    ])
  })

  it('深色模式是深底淺字，淺色模式是淺底深字；存的值不管哪個模式都一樣', () => {
    expect(resolvePickedColors('#244e70', '#fff4e8', true)).toEqual({ bg: '#244e70', text: '#fff4e8' })
    expect(resolvePickedColors('#244e70', '#fff4e8', false)).toEqual({ bg: '#e6eff7', text: '#684832' })
  })

  it('沒選文字色時用跟背景同色系的文字', () => {
    expect(resolvePickedColors('#285c48', undefined, true)).toEqual({ bg: '#285c48', text: '#f0f6ef' })
    expect(resolvePickedColors('#285c48', undefined, false)).toEqual({ bg: '#e7f1e8', text: '#254536' })
  })

  it('沒選背景色（沒有值、白色、舊版預設薄荷底）時回傳 null，維持各頁預設樣式，文字色也不套用', () => {
    for (const v of [undefined, '', '#ffffff', '#FFF', '#eaf6ef']) {
      expect(isUnsetBg(v)).toBe(true)
      expect(resolvePickedColors(v, '#8f3f3a', false)).toBeNull()
      expect(resolvePickedColors(v, '#8f3f3a', true)).toBeNull()
    }
    expect(isUnsetBg('#285c48')).toBe(false)
  })

  it('每一色的四個色碼與存檔值都對應回自己', () => {
    for (const e of CARD_PALETTE) {
      for (const v of [e.darkBg, e.darkText, e.lightBg, e.lightText.toUpperCase()]) expect(nearestPaletteEntry(v), v).toBe(e)
      expect(nearestPaletteEntry(storedBg(e))).toBe(e)
      expect(nearestPaletteEntry(storedText(e))).toBe(e)
    }
  })

  it('上一版（森林系第一版）存過的顏色對應到同一組，既有行程的顏色不會跑掉', () => {
    const prev: [string, string][] = [
      ['#2d6a4f', 'forest'], ['#e6f4ea', 'forest'], ['#506a43', 'olive'], ['#f0f7ed', 'olive'],
      ['#2e5b8f', 'ocean'], ['#eaf2ff', 'ocean'], ['#6b5ca7', 'violet'], ['#f3efff', 'violet'],
      ['#8a5e3b', 'amber'], ['#fff6eb', 'amber'], ['#3f5d6b', 'slate'], ['#e8f1f4', 'slate'],
      ['#416a64', 'teal'], ['#e7f6f2', 'teal'], ['#5b3b6e', 'plum'], ['#f6e8ff', 'plum'],
      ['#785f31', 'gold'], ['#fff9e6', 'gold'], ['#2a4d49', 'pine'], ['#e8f5f1', 'pine'],
    ]
    for (const [v, key] of prev) expect(nearestPaletteEntry(v)?.key, v).toBe(key)
  })

  it('更早一版（深淺兩版）存過的顏色也對應到同名的色系', () => {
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

  it('更早的舊版色票與自訂顏色依色相找最接近的色系，灰色系歸到岩石藍灰', () => {
    expect(nearestPaletteEntry('#ebe6f6')?.key).toBe('violet') // 舊版薰衣草
    expect(nearestPaletteEntry('#2c5e66')?.key).toBe('teal') // 舊版青碧
    expect(nearestPaletteEntry('#555555')?.key).toBe('slate')
    expect(nearestPaletteEntry('#f2f2f2')?.key).toBe('slate')
    expect(nearestPaletteEntry(undefined)).toBeUndefined()
  })
})
