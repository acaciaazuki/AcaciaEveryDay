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

// ---------- 深色模式：渲染時轉換使用者的卡片顏色（不改存檔） ----------

type Theme = 'light' | 'dark'

/** 深色模式的卡片表面與主要文字（跟 src/index.css 的 Forest Night 色票一致） */
export const DARK_SURFACE = '#1b2421'
export const DARK_INK = '#e4ece9'
export const DARK_ELEVATED = '#232f2b'
/** 背景相對亮度超過這個值，就當作「淺色卡片」轉成深色 */
export const LIGHT_BG_LUMINANCE = 0.35

/**
 * 8 組柔和色票的夜間版本（手工調校）：保留色相讓使用者認得出是哪一組，低明度背景配柔和的淺色字。
 * key 是日間的背景色（存檔裡的值），對比都在 4.5 以上（測試會檢查）。
 */
export const DARK_PALETTE: Readonly<Record<string, { bg: string; txt: string }>> = {
  '#e6efe9': { bg: '#22332c', txt: '#cfe5da' }, // 鼠尾草晨霧
  '#f6f1e7': { bg: '#2f2a22', txt: '#eadfca' }, // 燕麥暖白
  '#dff2e9': { bg: '#1f3a31', txt: '#c6ecdc' }, // 薄荷微風
  '#fde9d9': { bg: '#3a2a20', txt: '#f4d2b8' }, // 杏桃暖陽
  '#e3ebf1': { bg: '#23303a', txt: '#cddcea' }, // 迷迭香霧藍
  '#ece8f1': { bg: '#2c2836', txt: '#ddd5ec' }, // 薰衣草灰
  '#f3e3df': { bg: '#382826', txt: '#f0d2cb' }, // 玫瑰焙茶
  '#2f4f43': { bg: '#2f4f43', txt: '#f1f7f2' }, // 松針深綠（本來就是深色）
}

/**
 * 亮色系卡片背景（日間色碼 → 夜間配的深色字）：深色模式不壓暗，維持淺色卡片，
 * 讓使用者在夜間畫面也能選到一眼就看得到的顏色。文字一律用深色（對比 ≥ 4.5，測試會檢查）。
 */
export const KEEP_LIGHT_BG: Readonly<Record<string, string>> = {
  '#fbe9a6': '#5c4a10', // 檸檬黃
  '#f9cdc4': '#7d2f25', // 珊瑚粉
  '#c6eadb': '#1e5a44', // 薄荷冰
  '#cfe0f6': '#24456f', // 矢車菊藍
  '#e4d6f3': '#4b3478', // 蘭花紫
}
/** 深色模式淺色卡片上的次要文字（取代 text-muted 的淺灰）：在 5 個亮色系背景上對比都 ≥ 4.5 */
export const ON_LIGHT_MUTED = '#4f5b57'

function rgbToHsl([r, g, b]: RGB): [number, number, number] {
  const [R, G, B] = [r / 255, g / 255, b / 255]
  const max = Math.max(R, G, B)
  const min = Math.min(R, G, B)
  const l = (max + min) / 2
  if (max === min) return [0, 0, l]
  const d = max - min
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
  const h = max === R ? (G - B) / d + (G < B ? 6 : 0) : max === G ? (B - R) / d + 2 : (R - G) / d + 4
  return [h / 6, s, l]
}

function hslToRgb(h: number, s: number, l: number): RGB {
  if (s === 0) return [l * 255, l * 255, l * 255]
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s
  const p = 2 * l - q
  const hue = (t: number) => {
    const x = t < 0 ? t + 1 : t > 1 ? t - 1 : t
    if (x < 1 / 6) return p + (q - p) * 6 * x
    if (x < 1 / 2) return q
    if (x < 2 / 3) return p + (q - p) * (2 / 3 - x) * 6
    return p
  }
  return [hue(h + 1 / 3) * 255, hue(h) * 255, hue(h - 1 / 3) * 255]
}

const luminanceOf = (hex: string) => {
  const rgb = parseHex(hex)
  return rgb ? relativeLuminance(rgb) : 0
}

/** 淺色背景轉成深色表面：保留色相、降低飽和度，明度壓到深色區間；幾乎沒有顏色的白、灰用深色卡片表面 */
export function darkenBackground(hex: string): string {
  const rgb = parseHex(hex)
  if (!rgb || relativeLuminance(rgb) <= LIGHT_BG_LUMINANCE) return rgb ? toHex(rgb) : DARK_SURFACE
  const [h, s, l] = rgbToHsl(rgb)
  if (s < 0.08) return DARK_SURFACE
  // 帶一點點顏色的近白（例如今天頁沒設定顏色時的 #f6f5f0）：當作中性，用浮層表面色，不要轉成看起來像特地選的顏色
  if (s < 0.3 && l > 0.92) return DARK_ELEVATED
  return toHex(hslToRgb(h, Math.min(s, 0.5) * 0.55, Math.min(0.26, Math.max(0.13, 0.13 + (1 - l) * 0.5))))
}

/** 文字色提亮到在 bg 上達到 min 對比：保留色相，明度一階一階往上調；都不行時用深色模式的主要文字或白色 */
export function lightenText(text: string | undefined, bg: string, min = MIN_CONTRAST): string {
  const rgb = parseHex(text)
  if (rgb) {
    const [h, s] = rgbToHsl(rgb)
    for (let l = 0.72; l <= 0.97; l += 0.01) {
      const c = toHex(hslToRgb(h, Math.min(s, 0.55), l))
      if ((getContrastRatio(c, bg) ?? 0) >= min) return c
    }
  }
  return (getContrastRatio(DARK_INK, bg) ?? 0) >= min ? DARK_INK : '#ffffff'
}

/**
 * 卡片顏色依主題轉換（行程、待辦、記帳、地點等使用者自選的背景色＋文字色）：
 * - 淺色模式：原樣使用（沒設定時背景白色、文字深墨綠）
 * - 深色模式：8 組柔和色票用手工調校的夜間版本；其他淺色背景（相對亮度 > 0.35）保留色相壓暗，
 *   文字提亮到對比 ≥ 4.5；本來就是深色的背景保留，只在對比不足時調整文字
 * 只影響畫面，存檔與同步的仍是日間的色碼。
 */
export function resolveCardColorsForTheme(bgColor: string | undefined, textColor: string | undefined, theme: Theme | boolean): { bg: string; text: string } {
  // 第三個參數可以傳主題名稱或 isDark（true 為深色）
  const dark = theme === true || theme === 'dark'
  const bg = parseHex(bgColor) ? toHex(parseHex(bgColor)!) : '#ffffff'
  const text = parseHex(textColor) ? toHex(parseHex(textColor)!) : undefined
  if (!dark) return { bg, text: text ?? '#263633' }
  const keepText = KEEP_LIGHT_BG[bg]
  if (keepText) {
    // 亮色系：背景不變；使用者選的文字色夠清楚就沿用（內建文字色都是深色），不夠時用這一色配的深色字
    return { bg, text: text && isReadable(text, bg) ? text : keepText }
  }
  const preset = DARK_PALETTE[bg]
  if (preset) {
    // 文字也是那一組的配色（或沒設定）時用手工版本；使用者另外選了文字色時，提亮那個顏色
    const paired = !text || TASK_PALETTE_TEXT.has(text)
    return { bg: preset.bg, text: paired ? preset.txt : lightenText(text, preset.bg) }
  }
  if (luminanceOf(bg) > LIGHT_BG_LUMINANCE) {
    const dark = darkenBackground(bg)
    return { bg: dark, text: lightenText(text, dark) }
  }
  // 本來就是深色背景：文字夠清楚就不動，不夠時提亮
  return { bg, text: text && isReadable(text, bg) ? text : lightenText(text, bg) }
}

/** 8 組色票的日間文字色（判斷使用者是不是整組套用） */
const TASK_PALETTE_TEXT = new Set(['#2f5d4a', '#5b4a32', '#24584a', '#8a4b25', '#34536b', '#574a6e', '#7a3f35', '#f1f7f2'])

/** 只有底色的地方（分類圖示底、時間軸色塊）：深色模式壓暗 */
export const themedBackground = (hex: string | undefined, theme: Theme, fallback = '#ffffff') =>
  theme === 'light' ? hex || fallback : darkenBackground(hex || fallback)

/** 只有文字或線條、疊在深色卡片上的地方（分類文字色、左側色條）：深色模式提亮到在卡片上清楚可見 */
export const themedForeground = (hex: string | undefined, theme: Theme, fallback = '#263633', min = 3) =>
  theme === 'light' ? hex || fallback : isReadable(hex || fallback, DARK_SURFACE, min) ? hex || fallback : lightenText(hex || fallback, DARK_SURFACE, min)

/** 選色器用的 6 碼色碼（<input type="color"> 只接受這種格式）；格式不對時用預設值 */
export const hex6 = (v: string | undefined, fallback: string) => {
  const rgb = parseHex(v)
  return rgb ? `#${rgb.map((x) => x.toString(16).padStart(2, '0')).join('')}` : fallback
}
