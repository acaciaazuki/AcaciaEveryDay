import { useTranslation } from 'react-i18next'
import { useSearchOpen } from '../app/searchContext'
import { Icon } from './AcaciaIcons'

/**
 * 手機版的搜尋圖示鈕：排在頁首右側按鈕列裡（681px 以上隱藏，改用側邊欄的搜尋）。
 * 沒有 AppShell 提供開啟搜尋的回呼時（例如單獨渲染頁面的測試）不顯示。
 */
export function MobileSearchButton({ className = '' }: { className?: string }) {
  const { t } = useTranslation()
  const openSearch = useSearchOpen()
  if (!openSearch) return null
  return (
    <button
      type="button"
      data-mobile-search
      aria-label={t('search.button')}
      onClick={openSearch}
      className={`tap-target grid size-9 shrink-0 place-items-center rounded-full border border-line bg-paper text-sage shadow-soft min-[681px]:hidden ${className}`}
    >
      <Icon name="search" className="size-[1.7em]" />
    </button>
  )
}
