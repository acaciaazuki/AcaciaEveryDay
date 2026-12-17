import { parseHex, rgbToHsl, toHex } from './contrast'

/**
 * 卡片顏色的 10 色（行程、緩緩、購物記帳、固定支出、最愛地點、防遺漏提醒、訂閱、庫存共用）。
 * 每個顏色有兩套配色，跟著 App 的外觀主題：
 * - 深色模式：沉穩柔和的深色底（darkBg）配淺色字（darkText）
 * - 淺色模式：清爽柔和的淺色底（lightBg）配深色字（lightText）
 * 存檔一律存背景 darkBg、文字 darkText；換模式時自動換成同色系的另一套，不用重選。
 * 兩種模式任何底色配任何文字色，對比都 ≥ 4.5（WCAG AA，測試會檢查）。
 * 色碼完全照指定的設計（不自行調整）；同一列的深色與淺色配色是同一個顏色，切換外觀時互相對應。
 */
export const CARD_PALETTE = [
  { key: 'forest', darkBg: '#285c48', darkText: '#f0f6ef', lightBg: '#e7f1e8', lightText: '#254536' }, // 森林綠／森林晨光
  { key: 'olive', darkBg: '#526b4a', darkText: '#f3f6e9', lightBg: '#eaf0e1', lightText: '#3c5135' }, // 苔蘚綠／苔蘚晨霧
  { key: 'ocean', darkBg: '#244e70', darkText: '#edf4fa', lightBg: '#e6eff7', lightText: '#294b68' }, // 海岸藍／海岸晨曦
  { key: 'violet', darkBg: '#625477', darkText: '#f4eff8', lightBg: '#eee9f3', lightText: '#514263' }, // 霧灰紫／薰衣草霧
  { key: 'amber', darkBg: '#76513b', darkText: '#fff4e8', lightBg: '#f4eae1', lightText: '#684832' }, // 可可棕／奶油可可
  { key: 'slate', darkBg: '#3e5963', darkText: '#edf4f5', lightBg: '#e7eff0', lightText: '#36525b' }, // 岩石藍灰／岩石薄霧
  { key: 'teal', darkBg: '#3f7067', darkText: '#eaf5f1', lightBg: '#e3f0ec', lightText: '#315b51' }, // 尤加利綠／尤加利葉
  { key: 'plum', darkBg: '#67465f', darkText: '#f7eef5', lightBg: '#f1e8ef', lightText: '#5a3d53' }, // 梅子紫／梅子奶霜
  { key: 'gold', darkBg: '#806638', darkText: '#fff6e4', lightBg: '#f4eedc', lightText: '#66532f' }, // 古金棕／香草金棕
  { key: 'pine', darkBg: '#294d49', darkText: '#eaf4f0', lightBg: '#e4efeb', lightText: '#294d47' }, // 深翡翠／翡翠晨露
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
/** 完全相同色碼的比對順序：先比存檔用的值，同一個色碼出現在兩組時以存檔值為準 */
const FIELDS = ['darkBg', 'darkText', 'lightBg', 'lightText'] as const

/**
 * 之前幾版存過的色碼，直接對應到同一組（同一個 key）的新色，
 * 不靠色相猜（例如舊橄欖的色相比較接近金黃），使用者原本選的顏色不會跑掉。
 */
const LEGACY: Readonly<Record<string, CardPaletteEntry['key']>> = {
  // 上一版（森林系第一版）存的深色模式底色與文字色
  '#2d6a4f': 'forest', '#e6f4ea': 'forest',
  '#506a43': 'olive', '#6b8e5a': 'olive', '#f0f7ed': 'olive',
  '#2e5b8f': 'ocean', '#eaf2ff': 'ocean',
  '#6b5ca7': 'violet', '#f3efff': 'violet',
  '#8a5e3b': 'amber', '#fff6eb': 'amber',
  '#3f5d6b': 'slate', '#e8f1f4': 'slate',
  '#416a64': 'teal', '#4e7f77': 'teal', '#e7f6f2': 'teal',
  '#5b3b6e': 'plum', '#f6e8ff': 'plum',
  '#785f31': 'gold', '#9a7a3f': 'gold', '#fff9e6': 'gold',
  '#2a4d49': 'pine', '#e8f5f1': 'pine',
  // 更早一版（深淺兩版）存的色碼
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
 * 其他（舊版色票、自訂顏色）依色相找最接近的；幾乎沒有顏色的灰色系歸到岩石藍灰（slate）。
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
