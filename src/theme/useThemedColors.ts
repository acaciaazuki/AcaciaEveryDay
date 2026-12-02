import { useMemo } from 'react'
import { darkenBackground, resolveCardColorsForTheme, themedForeground } from '../core/contrast'
import { useTheme } from './runtime'

/**
 * 依目前主題轉換「資料裡的顏色」（使用者自選的卡片色、分類配色）：
 * 淺色模式原樣回傳（包括沒設定就維持沒設定），日間畫面完全不變；深色模式才轉換。只影響畫面，不改存檔。
 * - card(bg, text)：卡片背景＋文字（對比 ≥ 4.5）
 * - bg(c)：只有底色（圖示底、色塊）
 * - fg(c)：疊在深色卡片上的文字或線條（左側色條、分類字色）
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
    }),
    [theme],
  )
}
