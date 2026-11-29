/**
 * WCAG 2.x 的相對亮度與對比度（https://www.w3.org/TR/WCAG21/#dfn-contrast-ratio）。
 * 待辦卡片可以自訂文字色與背景色，對比不足 4.5:1（一般文字 AA 標準）時提示並提供一鍵修正。
 */

/** 一般文字的最低對比（WCAG AA） */
export const MIN_CONTRAST = 4.5

type RGB = [number, number, number]

/** 解析 #rgb、#rrggbb（大小寫皆可）；格式不對回傳 null */
export function parseHex(hex: string | undefined): RGB | null {
  if (!hex) return null
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex.trim())
  if (!m) return null
  const h = m[1].length === 3 ? [...m[1]].map((c) => c + c).join('') : m[1]
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) as RGB
}

const toHex = (rgb: RGB) => `#${rgb.map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')).join('')}`

/** 相對亮度（0 黑 – 1 白） */
export function relativeLuminance(rgb: RGB): number {
  const [r, g, b] = rgb.map((v) => {
    const c = v / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/** 兩個顏色的對比度（1 – 21）；任一個格式不對時回傳 null（不提示） */
export function getContrastRatio(a: string | undefined, b: string | undefined): number | null {
  const x = parseHex(a)
  const y = parseHex(b)
  if (!x || !y) return null
  const [hi, lo] = [relativeLuminance(x), relativeLuminance(y)].sort((p, q) => q - p)
  return (hi + 0.05) / (lo + 0.05)
}

/** 對比是否足夠閱讀；無法判斷（格式不對）時當作足夠，不打擾使用者 */
export const isReadable = (text: string | undefined, bg: string | undefined, min = MIN_CONTRAST) => (getContrastRatio(text, bg) ?? min) >= min

const mix = (from: RGB, to: RGB, t: number): RGB => [0, 1, 2].map((i) => from[i] + (to[i] - from[i]) * t) as RGB

/**
 * 「自動調整文字深淺」：保留文字原本的色相，往黑（淺色背景）或往白（深色背景）一點一點調，
 * 調到對比剛好達標為止；兩個方向都試，取改動最少的那個。都不行時用深墨綠或白色。
 */
export function suggestTextColor(text: string | undefined, bg: string, min = MIN_CONTRAST): string {
  const base = parseHex(text) ?? parseHex('#263633')!
  const back = parseHex(bg)
  if (!back) return toHex(base)
  if ((getContrastRatio(toHex(base), bg) ?? 0) >= min) return toHex(base)
  const tryToward = (target: RGB) => {
    for (let step = 1; step <= 20; step++) {
      const c = toHex(mix(base, target, step / 20))
      if ((getContrastRatio(c, bg) ?? 0) >= min) return { c, step }
    }
    return null
  }
  const dark = tryToward([0, 0, 0])
  const light = tryToward([255, 255, 255])
  const best = [dark, light].filter((x) => x !== null).sort((p, q) => p.step - q.step)[0]
  if (best) return best.c
  return (getContrastRatio('#263633', bg) ?? 0) >= (getContrastRatio('#ffffff', bg) ?? 0) ? '#263633' : '#ffffff'
}
