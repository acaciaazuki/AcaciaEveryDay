import { createContext, useContext } from 'react'

/**
 * 開啟全站搜尋的回呼：由 Layout 的 AppShell 提供，PageHead 與 TodayHero 在手機寬度把搜尋圖示鈕排進右側按鈕列。
 * 單獨渲染頁面（沒有 AppShell，例如單元測試）時是 null，就不額外插入搜尋鈕。
 */
export const SearchOpenContext = createContext<(() => void) | null>(null)

export const useSearchOpen = () => useContext(SearchOpenContext)
