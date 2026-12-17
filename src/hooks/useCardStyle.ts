import { DEFAULT_TEXT_COLOR } from '../core/categories'
import { hex6 } from '../core/contrast'
import { useThemedColors } from '../theme/useThemedColors'

/**
 * 卡片實際的背景色與文字色（深色模式會轉成夜間配色）；沒設定顏色時回傳 undefined，維持原本的樣式。
 * 訂閱、庫存、防遺漏提醒的卡片共用。
 */
export function useCardStyle() {
  const tc = useThemedColors()
  return (x: { bgColor?: string; titleColor?: string }) => {
    if (!x.bgColor && !x.titleColor) return undefined
    const c = tc.card(hex6(x.bgColor, '#ffffff'), hex6(x.titleColor, DEFAULT_TEXT_COLOR))
    return { ...tc.vars(hex6(x.bgColor, '#ffffff')), background: c.bg, color: c.text }
  }
}

/** 自訂顏色卡片上的次要文字：沿用卡片文字色、稍微淡一點（取代 text-muted，深色背景才讀得到） */
export const subtle = (style: { color?: string } | undefined) => (style?.color ? { color: style.color, opacity: 0.78 } : undefined)
