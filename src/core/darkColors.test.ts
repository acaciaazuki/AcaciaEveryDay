import { describe, expect, it } from 'vitest'
import { TASK_PALETTES, TEXT_COLORS, THEME_COLORS } from './categories'
import { DARK_INK, DARK_PALETTE, DARK_SURFACE, getContrastRatio, KEEP_LIGHT_BG, LIGHT_BG_LUMINANCE, MIN_CONTRAST, ON_LIGHT_MUTED, parseHex, relativeLuminance, resolveCardColorsForTheme, themedBackground, themedForeground } from './contrast'

const ratio = (a: string, b: string) => getContrastRatio(a, b)!
const lum = (hex: string) => relativeLuminance(parseHex(hex)!)

/** 固定種子的亂數：每次跑出同一組顏色，失敗時可以重現 */
function rng(seed: number) {
  let x = seed
  return () => ((x = (x * 1103515245 + 12345) % 2 ** 31) / 2 ** 31)
}
const hex = (n: number) => Math.round(n).toString(16).padStart(2, '0')

describe('深色模式的卡片顏色轉換（只影響畫面，不改存檔）', () => {
  it('8 組柔和色票都有手工調校的夜間版本，對比 ≥ 4.5，並保留原本的色相', () => {
    for (const p of TASK_PALETTES) {
      const dark = DARK_PALETTE[p.bg]
      expect(dark, p.key).toBeDefined()
      const r = resolveCardColorsForTheme(p.bg, p.txt, 'dark')
      expect(r).toEqual({ bg: dark.bg, text: dark.txt })
      expect(ratio(r.text, r.bg), p.key).toBeGreaterThanOrEqual(MIN_CONTRAST)
      // 夜間背景是深色（不是只把文字換掉）
      expect(lum(r.bg), p.key).toBeLessThan(0.08)
    }
  })

  it('任意高亮度的自訂淺色（含既有色票、文字色組合與 500 組隨機顏色）轉換後對比都 ≥ 4.5，背景也變成深色', () => {
    const next = rng(20261202)
    const cases: [string, string | undefined][] = []
    // 亮色系（KEEP_LIGHT_BG）刻意維持淺色，另外測
    const darkened = THEME_COLORS.filter((b) => !KEEP_LIGHT_BG[b.bg])
    for (const b of darkened) for (const t of TEXT_COLORS) cases.push([b.bg, t.color])
    for (const b of darkened) cases.push([b.bg, undefined])
    while (cases.length < 700) {
      const bg = `#${hex(150 + next() * 105)}${hex(150 + next() * 105)}${hex(150 + next() * 105)}`
      if (lum(bg) <= LIGHT_BG_LUMINANCE) continue
      const text = `#${hex(next() * 255)}${hex(next() * 255)}${hex(next() * 255)}`
      cases.push([bg, next() < 0.1 ? undefined : text])
    }
    for (const [bg, text] of cases) {
      const r = resolveCardColorsForTheme(bg, text, 'dark')
      expect(ratio(r.text, r.bg), `${bg} / ${text} → ${r.bg} / ${r.text}`).toBeGreaterThanOrEqual(MIN_CONTRAST)
      expect(lum(r.bg), bg).toBeLessThanOrEqual(LIGHT_BG_LUMINANCE)
    }
  })

  it('白色或沒設定的卡片用深色卡片表面；本來就是深色的背景保留，文字不夠清楚時才提亮', () => {
    expect(resolveCardColorsForTheme('#ffffff', undefined, 'dark')).toEqual({ bg: DARK_SURFACE, text: DARK_INK })
    expect(resolveCardColorsForTheme(undefined, undefined, 'dark').bg).toBe(DARK_SURFACE)
    expect(resolveCardColorsForTheme('#203040', '#f0f0f0', 'dark')).toEqual({ bg: '#203040', text: '#f0f0f0' })
    const fixed = resolveCardColorsForTheme('#203040', '#304050', 'dark')
    expect(fixed.bg).toBe('#203040')
    expect(ratio(fixed.text, fixed.bg)).toBeGreaterThanOrEqual(MIN_CONTRAST)
  })

  it('淺色模式原樣使用；轉換是純函式，不會改到傳入的資料', () => {
    const task = Object.freeze({ bgColor: '#fde9d9', titleColor: '#8a4b25' })
    expect(resolveCardColorsForTheme(task.bgColor, task.titleColor, 'light')).toEqual({ bg: '#fde9d9', text: '#8a4b25' })
    // 也可以傳 isDark 布林值
    expect(resolveCardColorsForTheme(task.bgColor, task.titleColor, false)).toEqual({ bg: '#fde9d9', text: '#8a4b25' })
    expect(resolveCardColorsForTheme(task.bgColor, task.titleColor, true)).toEqual(resolveCardColorsForTheme(task.bgColor, task.titleColor, 'dark'))
    resolveCardColorsForTheme(task.bgColor, task.titleColor, 'dark')
    expect(task).toEqual({ bgColor: '#fde9d9', titleColor: '#8a4b25' })
  })

  it('只有底色或只有線條的地方：底色壓暗、色條提亮到在深色卡片上看得見', () => {
    expect(themedBackground('#eaf6ef', 'light')).toBe('#eaf6ef')
    expect(lum(themedBackground('#eaf6ef', 'dark'))).toBeLessThan(0.06)
    expect(themedForeground('#3d876c', 'light')).toBe('#3d876c')
    expect(ratio(themedForeground('#263633', 'dark'), DARK_SURFACE)).toBeGreaterThanOrEqual(3)
  })

  it('亮色系 5 色在深色模式維持淺色背景，文字（預設配色與所有內建文字色）對比都 ≥ 4.5，次要文字色也清楚', () => {
    const keep = THEME_COLORS.filter((b) => KEEP_LIGHT_BG[b.bg])
    expect(keep).toHaveLength(5)
    for (const b of keep) {
      expect(resolveCardColorsForTheme(b.bg, undefined, 'dark')).toEqual({ bg: b.bg, text: KEEP_LIGHT_BG[b.bg] })
      expect(lum(b.bg), b.bg).toBeGreaterThan(LIGHT_BG_LUMINANCE)
      for (const t of [...TEXT_COLORS.map((x) => x.color), b.txt]) {
        const r = resolveCardColorsForTheme(b.bg, t, 'dark')
        expect(r.bg).toBe(b.bg)
        expect(ratio(r.text, r.bg), `${t} on ${b.bg}`).toBeGreaterThanOrEqual(MIN_CONTRAST)
      }
      // 使用者自訂的淺色文字在亮色背景上看不清楚：改用深色字
      expect(resolveCardColorsForTheme(b.bg, '#ffffff', 'dark').text).toBe(KEEP_LIGHT_BG[b.bg])
      expect(ratio(ON_LIGHT_MUTED, b.bg), `muted on ${b.bg}`).toBeGreaterThanOrEqual(MIN_CONTRAST)
    }
  })
})
