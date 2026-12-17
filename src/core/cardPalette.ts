import { parseHex, rgbToHsl, toHex } from './contrast'

/**
 * 卡片顏色的 10 色（行程、緩緩、購物記帳、固定支出、最愛地點、防遺漏提醒、訂閱、庫存共用）。
 * 每個顏色有兩套配色，跟著 App 的外觀主題：
 * - 深色模式：沉穩柔和的深色底（darkBg）配淺色字（darkText）
 * - 淺色模式：清爽柔和的淺色底（lightBg）配深色字（lightText）
 * 存檔一律存背景 darkBg、文字 darkText；換模式時自動換成同色系的另一套，不用重選。
 * 兩種模式任何底色配任何文字色，對比都 ≥ 4.5（WCAG AA，測試會檢查）。
 * 色碼照設計稿；只有深色模式的橄欖、青碧、金黃三個底色調深到對比達標（設計稿 #6b8e5a、#4e7f77、#9a7a3f）。
 */
export const CARD_PALETTE = [
  { key: 'forest', darkBg: '#2d6a4f', darkText: '#e6f4ea', lightBg: '#e6f4ea', lightText: '#1f3d2e' }, // 森林綠
  { key: 'olive', darkBg: '#506a43', darkText: '#f0f7ed', lightBg: '#f0f7ea', lightText: '#2e4a3b' }, // 橄欖
  { key: 'ocean', darkBg: '#2e5b8f', darkText: '#eaf2ff', lightBg: '#e8f0fb', lightText: '#2a4b7c' }, // 海洋藍
  { key: 'violet', darkBg: '#6b5ca7', darkText: '#f3efff', lightBg: '#f6eef9', lightText: '#5b3b6e' }, // 紫羅蘭
  { key: 'amber', darkBg: '#8a5e3b', darkText: '#fff6eb', lightBg: '#fff7e6', lightText: '#8a5e3b' }, // 焦糖
  { key: 'slate', darkBg: '#3f5d6b', darkText: '#e8f1f4', lightBg: '#e8f1f6', lightText: '#2f5063' }, // 石板藍
  { key: 'teal', darkBg: '#416a64', darkText: '#e7f6f2', lightBg: '#e7f6f2', lightText: '#2d5f52' }, // 青碧
  { key: 'plum', darkBg: '#5b3b6e', darkText: '#f6e8ff', lightBg: '#f3e8ff', lightText: '#4b2d6b' }, // 梅紫
  { key: 'gold', darkBg: '#785f31', darkText: '#fff9e6', lightBg: '#fff9e6', lightText: '#7a5a2e' }, // 金黃
  { key: 'pine', darkBg: '#2a4d49', darkText: '#e8f5f1', lightBg: '#e8f5f1', lightText: '#2f5b52' }, // 松針綠
] as const
export type CardPaletteEntry = (typeof CARD_PALETTE)[number]

/**
 * 代表「沒選顏色（預設樣式）」的背景值：沒有值、純白，以及舊版新行程的預設薄荷底 #eaf6ef
 * （大部分行程都是這個預設值，不是使用者特地選的，維持預設樣式，不會整個行事曆一起變色）。
 */
const UNSET_BG = new Set(['#ffffff', '#eaf6ef'])

const norm = (v: string | undefined) => {
  const rgb = parseHex(v)
  return rgb ? toHex(rgb) : undefined
}

/** 背景是否沒選顏色（顯示各頁原本的預設樣式） */
export const isUnsetBg = (bgColor: string | undefined) => {
  const h = norm(bgColor)
  return !h || UNSET_BG.has(h)
}

const SLATE = CARD_PALETTE.find((e) => e.key === 'slate')!
const HUED = CARD_PALETTE.filter((e) => e !== SLATE).map((e) => ({ e, h: rgbToHsl(parseHex(e.darkBg)!)[0] }))
/** 完全相同色碼的比對順序：先比存檔用的值，同一個色碼出現在兩組時（例如 #5b3b6e）以存檔值為準 */
const FIELDS = ['darkBg', 'darkText', 'lightBg', 'lightText'] as const

/**
 * 上一版 10 色（深淺兩版）存過的色碼，直接對應到同名（或最接近）的新色，
 * 不靠色相猜（舊橄欖的色相比較接近新的金黃），使用者原本選的顏色不會跑掉。
 */
const LEGACY: Readonly<Record<string, CardPaletteEntry['key']>> = {
  '#2f5d4a': 'forest', '#d5efe1': 'forest',
  '#285a62': 'teal', '#d0edf0': 'teal',
  '#2d5480': 'ocean', '#d9e8fa': 'ocean',
  '#363f73': 'ocean', '#e0e3f9': 'ocean', // 舊靛藍
  '#54428a': 'violet', '#e9e1fa': 'violet',
  '#723a68': 'plum', '#f6dff0': 'plum',
  '#85362f': 'amber', '#fbdfda': 'amber', // 舊磚紅
  '#7f4a1a': 'amber', '#fbe6d0': 'amber',
  '#575320': 'olive', '#f1edc6': 'olive',
  '#434f5b': 'slate', '#e4e9ee': 'slate',
  '#2c5e66': 'teal', // 更早版本的青碧文字色
}

/**
 * 任意顏色對應到 10 色裡最接近的一色：先找完全相同的色碼，
 * 其他（舊版色票、自訂顏色）依色相找最接近的；幾乎沒有顏色的灰色系歸到石板灰。
 */
export function nearestPaletteEntry(color: string | undefined): CardPaletteEntry | undefined {
  const h = norm(color)
  if (!h) return undefined
  for (const f of FIELDS) {
    const exact = CARD_PALETTE.find((e) => e[f] === h)
    if (exact) return exact
  }
  const legacy = LEGACY[h]
  if (legacy) return CARD_PALETTE.find((e) => e.key === legacy)
  const [hue, s] = rgbToHsl(parseHex(h)!)
  if (s < 0.15) return SLATE
  const dist = (a: number) => Math.min(Math.abs(a - hue), 1 - Math.abs(a - hue))
  return HUED.reduce((best, x) => (dist(x.h) < dist(best.h) ? x : best)).e
}

/**
 * 使用者選的卡片顏色在目前主題實際顯示的背景與文字；沒選背景色時回傳 null（呼叫端用各頁的預設樣式）。
 * 沒選文字色時用跟背景同色系的文字。只影響畫面，不改存檔。
 */
export function resolvePickedColors(bgColor: string | undefined, titleColor: string | undefined, dark: boolean): { bg: string; text: string } | null {
  if (isUnsetBg(bgColor)) return null
  const bg = nearestPaletteEntry(bgColor)!
  const text = nearestPaletteEntry(titleColor) ?? bg
  return dark ? { bg: bg.darkBg, text: text.darkText } : { bg: bg.lightBg, text: text.lightText }
}

/** 存檔用的值：背景存 darkBg、文字存 darkText（兩種模式畫面上各自換成對應的配色） */
export const storedBg = (e: CardPaletteEntry) => e.darkBg
export const storedText = (e: CardPaletteEntry) => e.darkText
