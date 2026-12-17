import { parseHex, rgbToHsl, toHex } from './contrast'

/**
 * 卡片顏色的 10 色（行程、緩緩、購物記帳、固定支出、最愛地點、防遺漏提醒、訂閱、庫存共用）。
 * 每個顏色有深淺兩版，跟 App 的底色相反，卡片才一眼看得到：
 * - 淺色模式：卡片背景用深色版（deep），文字用淺色版（pale）
 * - 深色模式：卡片背景用淺色版（pale），文字用深色版（deep）
 * 存檔一律存「淺色模式看到的值」：背景存 deep、文字存 pale；換模式時自動換成同色系的另一版，不用重選。
 * 任何一個 pale 疊在任何一個 deep 上對比都 ≥ 4.5（測試會檢查），背景與文字可以自由搭配。
 */
export const CARD_PALETTE = [
  { key: 'forest', deep: '#2f5d4a', pale: '#d5efe1' }, // 森林綠
  { key: 'teal', deep: '#285a62', pale: '#d0edf0' }, // 青碧
  { key: 'ocean', deep: '#2d5480', pale: '#d9e8fa' }, // 海洋藍
  { key: 'indigo', deep: '#363f73', pale: '#e0e3f9' }, // 靛藍
  { key: 'violet', deep: '#54428a', pale: '#e9e1fa' }, // 紫羅蘭
  { key: 'plum', deep: '#723a68', pale: '#f6dff0' }, // 梅紫
  { key: 'brick', deep: '#85362f', pale: '#fbdfda' }, // 磚紅
  { key: 'amber', deep: '#7f4a1a', pale: '#fbe6d0' }, // 琥珀
  { key: 'olive', deep: '#575320', pale: '#f1edc6' }, // 橄欖
  { key: 'slate', deep: '#434f5b', pale: '#e4e9ee' }, // 石板灰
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

const SLATE = CARD_PALETTE[CARD_PALETTE.length - 1]
const HUED = CARD_PALETTE.slice(0, -1).map((e) => ({ e, h: rgbToHsl(parseHex(e.deep)!)[0] }))

/**
 * 任意顏色對應到 10 色裡最接近的一色：先找完全相同的深淺版，
 * 其他（舊版色票、自訂顏色）依色相找最接近的；幾乎沒有顏色的灰色系歸到石板灰。
 */
export function nearestPaletteEntry(color: string | undefined): CardPaletteEntry | undefined {
  const h = norm(color)
  if (!h) return undefined
  const exact = CARD_PALETTE.find((e) => e.deep === h || e.pale === h)
  if (exact) return exact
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
  return dark ? { bg: bg.pale, text: text.deep } : { bg: bg.deep, text: text.pale }
}

/** 存檔用的值（淺色模式看到的值）：背景存 deep、文字存 pale */
export const storedBg = (e: CardPaletteEntry) => e.deep
export const storedText = (e: CardPaletteEntry) => e.pale
