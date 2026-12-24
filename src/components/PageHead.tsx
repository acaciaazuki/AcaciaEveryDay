import type { ReactNode } from 'react'
import { useSearchOpen } from '../app/searchContext'
import { MobileSearchButton } from './MobileSearchButton'

/** 全站頁面主標題字級：18px（字體規範的頁面主標題 18–20px），跟著設定裡的字體大小縮放 */
export const PAGE_TITLE_SIZE = 'text-[length:calc(18px*var(--fs))]'

/**
 * 頁面標頭：左側操作（start）、標題右側的附加區（aside，例如搜尋框）、右側操作（actions）。
 * - 頁面標題不再顯示在畫面上（側邊欄已標示目前頁面），只留給螢幕閱讀器的 h1（sr-only）
 * - eyebrow 只給有功能的列使用，沒傳就完全不輸出、不留空白
 * - start：放在最左邊的圖示按鈕（例如行事曆的國定假日、最近刪除）
 * - actions 一律靠最右邊
 * - aside：1001px 以上排在左右操作之間、同一行垂直置中，寬度最多 360px（空間不夠時可縮到 240px）；
 *   1000px 以下移到第二行、佔滿整行
 * - 手機版的搜尋圖示鈕排在右側按鈕列的最左邊（主新增按鈕左側，681px 以上隱藏）；沒有 actions 的頁面也會在手機上靠右顯示，
 *   桌面版只剩搜尋鈕時整列隱藏，不留空白
 * - asideFill：aside 內容較多（例如購物頁的本期記帳與預算卡）時使用。1280px 以上撐滿左右操作之間（flex-1、可縮小，
 *   不會擠壓右側按鈕）；1279px 以下移到第二行、佔滿整行
 * - 什麼都沒有（只有標題）時，只輸出隱藏的 h1，不留空白的標頭列
 */
const ASIDE_SEARCH = 'order-last w-full min-[1001px]:order-none min-[1001px]:w-auto min-[1001px]:max-w-[360px] min-[1001px]:min-w-[240px] min-[1001px]:flex-1'
const ASIDE_FILL = 'order-last w-full min-w-0 min-[1280px]:order-none min-[1280px]:w-auto min-[1280px]:flex-1'

export function PageHead({
  eyebrow,
  title,
  start,
  aside,
  asideFill = false,
  actions,
  eyebrowClassName = 'text-[length:calc(11px*var(--fs))]',
}: {
  eyebrow?: ReactNode
  title: string
  start?: ReactNode
  aside?: ReactNode
  asideFill?: boolean
  actions?: ReactNode
  eyebrowClassName?: string
}) {
  const heading = <h1 className={`sr-only font-bold ${PAGE_TITLE_SIZE}`}>{title}</h1>
  const hasSearch = useSearchOpen() !== null
  if (!eyebrow && !start && !aside && !actions) {
    if (!hasSearch) return heading
    // 只有手機搜尋鈕：標題留在外面（桌面版也讀得到），整列只在手機顯示
    return (
      <>
        {heading}
        <div data-page-head className="mt-4 mb-5 flex items-center justify-end min-[681px]:hidden">
          <div data-page-head-actions className="ml-auto flex flex-wrap items-center gap-2">
            <MobileSearchButton />
          </div>
        </div>
      </>
    )
  }
  return (
    <div data-page-head className="mt-4 mb-5 flex flex-wrap items-center justify-between gap-x-3 gap-y-3 min-[681px]:gap-x-6">
      {heading}
      {eyebrow && <div className={`shrink-0 tracking-wide text-muted ${eyebrowClassName}`}>{eyebrow}</div>}
      {start && (
        <div data-page-head-start className="flex flex-wrap items-center gap-2">
          {start}
        </div>
      )}
      {aside && (
        <div data-page-head-aside className={asideFill ? ASIDE_FILL : ASIDE_SEARCH}>
          {aside}
        </div>
      )}
      {(actions || hasSearch) && (
        <div data-page-head-actions className="ml-auto flex flex-wrap items-center gap-2">
          <MobileSearchButton />
          {actions}
        </div>
      )}
    </div>
  )
}
