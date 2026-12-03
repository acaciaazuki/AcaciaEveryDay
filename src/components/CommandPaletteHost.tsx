import { lazy, Suspense, useEffect, useState } from 'react'

// 搜尋面板（cmdk、搜尋邏輯）不放進首屏：第一次按 ⌘K 或搜尋按鈕時才下載，之後保持掛載（關閉動畫、再次開啟都不用等）
const CommandPalette = lazy(() => import('./CommandPalette'))

/** ⌘K / Ctrl+K 全域搜尋的入口：快捷鍵一直有效，面板本體按需載入 */
export function CommandPaletteHost({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const [wanted, setWanted] = useState(open)
  if (open && !wanted) setWanted(true)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        onOpenChange(!open)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onOpenChange])

  if (!wanted) return null
  // 下載中不顯示任何東西（通常幾十毫秒，避免閃一下）；離線時由 Service Worker 的快取提供
  return (
    <Suspense fallback={null}>
      <CommandPalette open={open} onOpenChange={onOpenChange} />
    </Suspense>
  )
}
