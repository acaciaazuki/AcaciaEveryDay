import { useThemedColors } from '../theme/useThemedColors'

/**
 * 卡片實際的背景色與文字色（10 色，深色模式深底淺字、淺色模式淺底深字，見 core/cardPalette.ts）；
 * 沒選背景色時回傳 undefined，維持原本的樣式。
 * 訂閱、庫存、防遺漏提醒的卡片共用。
 */
export function useCardStyle() {
  const tc = useThemedColors()
  return (x: { bgColor?: string; titleColor?: string }) => {
    const c = tc.picked(x.bgColor, x.titleColor)
    return c ? { background: c.bg, color: c.text } : undefined
  }
}

/** 自訂顏色卡片上的次要文字：沿用卡片文字色、稍微淡一點（取代 text-muted，深色背景才讀得到） */
export const subtle = (style: { color?: string } | undefined) => (style?.color ? { color: style.color, opacity: 0.78 } : undefined)
