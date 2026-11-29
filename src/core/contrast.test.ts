import { describe, expect, it } from 'vitest'
import { TASK_PALETTES, THEME_COLORS } from './categories'
import { getContrastRatio, isReadable, MIN_CONTRAST, parseHex, suggestTextColor } from './contrast'

describe('WCAG 對比度', () => {
  it('黑白是 21:1、同色是 1:1，順序不影響結果', () => {
    expect(getContrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 5)
    expect(getContrastRatio('#ffffff', '#000')).toBeCloseTo(21, 5)
    expect(getContrastRatio('#527b67', '#527b67')).toBeCloseTo(1, 5)
  })

  it('跟 WCAG 已知的參考值一致', () => {
    // #777 疊白底約 4.48，剛好不到 AA；#767676 約 4.54，剛好達標
    expect(getContrastRatio('#777777', '#ffffff')!).toBeCloseTo(4.48, 2)
    expect(getContrastRatio('#767676', '#ffffff')!).toBeCloseTo(4.54, 2)
    expect(isReadable('#777777', '#ffffff')).toBe(false)
    expect(isReadable('#767676', '#ffffff')).toBe(true)
  })

  it('色碼格式不對時回傳 null，當作可讀（不打擾使用者）', () => {
    expect(parseHex('nope')).toBeNull()
    expect(parseHex('#abc')).toEqual([0xaa, 0xbb, 0xcc])
    expect(getContrastRatio(undefined, '#ffffff')).toBeNull()
    expect(isReadable('red', '#ffffff')).toBe(true)
  })

  it('自動調整：淺色背景把文字調深、深色背景把文字調淺，調整後一定達標', () => {
    const cases: [string, string][] = [
      ['#a8c8b8', '#ffffff'],
      ['#dff2e9', '#f7faf8'],
      ['#7fb69c', '#dff2e9'],
      ['#2f4f43', '#263633'],
      ['#ffd27a', '#fff8e8'],
    ]
    for (const [text, bg] of cases) {
      const fixed = suggestTextColor(text, bg)
      expect(getContrastRatio(fixed, bg)!, `${text} on ${bg} → ${fixed}`).toBeGreaterThanOrEqual(MIN_CONTRAST)
    }
    const onLight = parseHex(suggestTextColor('#a8c8b8', '#ffffff'))!
    expect(onLight.reduce((a, b) => a + b)).toBeLessThan(0xa8 + 0xc8 + 0xb8)
    const onDark = parseHex(suggestTextColor('#2f4f43', '#263633'))!
    expect(onDark.reduce((a, b) => a + b)).toBeGreaterThan(0x2f + 0x4f + 0x43)
  })

  it('已經夠清楚的顏色不改；色相盡量保留（綠色調深後仍偏綠）', () => {
    expect(suggestTextColor('#263633', '#ffffff')).toBe('#263633')
    const [r, g, b] = parseHex(suggestTextColor('#7fb69c', '#ffffff'))!
    expect(g).toBeGreaterThan(r)
    expect(g).toBeGreaterThan(b)
  })

  it('8 組柔和色票組都達到 4.5:1，名稱不重複', () => {
    expect(TASK_PALETTES).toHaveLength(8)
    expect(new Set(TASK_PALETTES.map((p) => p.key)).size).toBe(8)
    for (const p of TASK_PALETTES) expect(getContrastRatio(p.txt, p.bg)!, p.key).toBeGreaterThanOrEqual(MIN_CONTRAST)
  })

  it('跟既有卡片色票的檢查結果一致', () => {
    for (const c of THEME_COLORS.slice(6)) expect(isReadable(c.txt, c.bg), c.bg).toBe(true)
  })
})
