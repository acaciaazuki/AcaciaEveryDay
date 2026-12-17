import { useEffect, useState, type RefObject } from 'react'

/** 桌面／平板版標籤的寬度，跟 CalendarPage 的 sm: 一致；以下改用手機版精簡標籤（字更小、不顯示時間） */
export const FILL_QUERY = '(min-width: 640px)'
/**
 * 一列標籤與格子外框的高度，用根字級（rem）換算，因為 leading-4、size-6、p-2 都是 rem：
 * - 標籤：行高 1.125rem ＋ 上下 1px 內距 ＋ 3px 間距（標籤之間留一點呼吸空間，不會彼此緊貼）
 * - 外框：日期圓 1.5rem ＋ 間距 0.25rem ＋ 上下內距 1rem ＋ 邊框 2px
 */
export const chipRowPx = (rem: number) => rem * 1.125 + 5
export const cellChromePx = (rem: number) => rem * 2.75 + 2

/**
 * 依格子高度算出放得下幾列標籤（含「還有 X 個」那一列）。
 * 當天的標籤全部放得下就全部顯示；放不下時才讓出最後一列給「還有 X 個」（見 visibleChips）。
 * 很矮的視窗可能是 0，不會把標籤切一半。
 */
export const chipsThatFit = (cellHeight: number, rem = 16) => Math.max(0, Math.floor((cellHeight - cellChromePx(rem)) / chipRowPx(rem)))

/**
 * 手機版精簡標籤：
 * - 標籤：行高 0.875rem ＋ 2px 間距（字級 9px）
 * - 外框：日期圓 1.25rem ＋ 間距 1px ＋ 上下內距 0.25rem ＋ 邊框 2px
 */
export const phoneChipRowPx = (rem: number) => rem * 0.875 + 2
export const phoneCellChromePx = (rem: number) => rem * 1.5 + 3

/** 手機格子放得下幾列標籤（含「+N」那一列），至少 1 列 */
export const phoneChipsThatFit = (cellHeight: number, rem = 16) => Math.max(1, Math.floor((cellHeight - phoneCellChromePx(rem)) / phoneChipRowPx(rem)))

/**
 * 實際顯示幾個標籤：全部放得下就全部顯示；放不下時讓出一列給「還有 X 個／+N」。
 * minShown：手機至少顯示 1 個，避免格子只剩「+N」。
 */
export const visibleChips = (total: number, rows: number, minShown = 0) => (total <= rows ? total : Math.max(minShown, rows - 1))

/**
 * 依日期格子的實際高度決定每天顯示幾個標籤（視窗越高顯示越多）。
 * 手機寬度改用精簡標籤的尺寸計算；量不到高度（測試環境）時維持 fallback。
 * weeks 變了（切換月份）也要重新量：網格總高度不變，ResizeObserver 不會觸發，但每列高度變了。
 */
export function useChipCapacity(grid: RefObject<HTMLElement | null>, fallback: number, weeks: number): number {
  const [capacity, setCapacity] = useState(fallback)
  useEffect(() => {
    const el = grid.current
    if (!el || typeof ResizeObserver === 'undefined' || typeof window.matchMedia !== 'function') return
    const mq = window.matchMedia(FILL_QUERY)
    const measure = () => {
      const cell = el.querySelector<HTMLElement>('[role="gridcell"]')
      const h = cell?.getBoundingClientRect().height ?? 0
      const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16
      setCapacity(h > 0 ? (mq.matches ? chipsThatFit(h, rem) : phoneChipsThatFit(h, rem)) : fallback)
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    mq.addEventListener('change', measure)
    return () => {
      ro.disconnect()
      mq.removeEventListener('change', measure)
    }
  }, [grid, fallback, weeks])
  return capacity
}
