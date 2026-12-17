import { useMemo } from 'react'
import { resolvePickedColors } from '../core/cardPalette'
import { darkenBackground, resolveCardColorsForTheme, themedForeground } from '../core/contrast'
import { useTheme } from './runtime'

/**
 * 依目前主題轉換「資料裡的顏色」（使用者自選的卡片色、分類配色）：
 * 淺色模式原樣回傳（包括沒設定就維持沒設定），日間畫面完全不變；深色模式才轉換。只影響畫面，不改存檔。
 * - card(bg, text)：卡片背景＋文字（對比 ≥ 4.5）
 * - bg(c)：只有底色（圖示底、色塊）
 * - fg(c)：疊在深色卡片上的文字或線條（左側色條、分類字色）
 * - picked(bg, text)：使用者選的卡片顏色（10 色，見 core/cardPalette.ts）在目前主題的樣子；沒選背景色時 null
 * - pick(bg, text, fallbackBg, fallbackText)：同上，沒選背景色時用各頁的預設樣式（照舊依主題轉換）
 * - pickedAttr(bg, text)：選了顏色的卡片加 data-picked，卡片裡的灰色小字改跟著卡片文字色（見 index.css）
 * - accent(bg, text, fallback)：左側色條：選了顏色用卡片文字色，否則照舊用 fg(fallback)
 */
export function useThemedColors() {
  const theme = useTheme()
  return useMemo(
    () => ({
      theme,
      card: (bg: string | undefined, text: string | undefined): { bg: string | undefined; text: string | undefined } =>
        theme === 'light' ? { bg, text } : resolveCardColorsForTheme(bg, text, 'dark'),
      bg: (c: string | undefined) => (theme === 'light' || !c ? c : darkenBackground(c)),
      fg: (c: string | undefined) => (theme === 'light' || !c ? c : themedForeground(c, 'dark')),
      picked: (bg: string | undefined, text: string | undefined) => resolvePickedColors(bg, text, theme !== 'light'),
      pick: (bg: string | undefined, text: string | undefined, fallbackBg = '#ffffff', fallbackText?: string): { bg: string; text: string } => {
        const p = resolvePickedColors(bg, text, theme !== 'light')
        if (p) return p
        const c = theme === 'light' ? { bg: fallbackBg, text: fallbackText ?? '#263633' } : resolveCardColorsForTheme(fallbackBg, fallbackText, 'dark')
        return { bg: c.bg ?? fallbackBg, text: c.text ?? '#263633' }
      },
      pickedAttr: (bg: string | undefined, text: string | undefined) => (resolvePickedColors(bg, text, theme !== 'light') ? { 'data-picked': '' } : {}),
      accent: (bg: string | undefined, text: string | undefined, fallback: string) =>
        resolvePickedColors(bg, text, theme !== 'light')?.text ?? (theme === 'light' ? fallback : themedForeground(fallback, 'dark')),
    }),
    [theme],
  )
}
