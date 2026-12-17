import * as RD from '@radix-ui/react-dialog'
import type { ReactNode } from 'react'
import { useFocusReturn } from '../hooks/useFocusReturn'

export function Dialog({
  open,
  onOpenChange,
  title,
  children,
  wide = false,
  sheet = false,
  headerAction,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
  title: string
  children: ReactNode
  /** 內容較多的面板（例如授權清單）用較寬的版面 */
  wide?: boolean
  /** 手機用：從畫面底部彈出的面板（滿版寬、上方圓角），取代置中對話框 */
  sheet?: boolean
  /** 標題右側的小按鈕（例如切換前後一天） */
  headerAction?: ReactNode
}) {
  // Esc 關閉、Tab 在對話框內循環由 Radix 處理；關閉後焦點回到打開它的按鈕
  const focusReturn = useFocusReturn(open)
  return (
    <RD.Root open={open} onOpenChange={onOpenChange}>
      <RD.Portal>
        <RD.Overlay className="fixed inset-0 z-40 bg-[color:var(--hc-bg-26363355)] backdrop-blur-[2px]" />
        <RD.Content
          {...focusReturn}
          aria-describedby={undefined}
          data-sheet={sheet || undefined}
          className={
            sheet
              ? 'fixed inset-x-0 bottom-0 z-50 sheet-max-h overflow-y-auto rounded-t-(--radius-card) bg-elevated px-5 pt-3 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-card'
              : `fixed top-1/2 left-1/2 z-50 dialog-max-h ${wide ? 'w-[min(720px,calc(100vw-32px))]' : 'w-[min(520px,calc(100vw-32px))]'} -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-(--radius-card) border border-line bg-elevated px-6 pb-6 shadow-card`
          }
        >
          {/* 底部面板上方的小橫條：提示這是可以收起的面板 */}
          {sheet && <div aria-hidden className="mx-auto mb-3 h-1 w-10 rounded-full bg-[color:var(--hc-line-cfdcd4)]" />}
          {/* 置中對話框：標題固定在上方，內容超出高度時只有下面的內容捲動，不會失去定位 */}
          <div className={sheet ? 'mb-4 flex items-center gap-2' : 'sticky top-0 z-10 -mx-6 mb-4 flex items-center gap-2 bg-elevated px-6 pt-6 pb-1'}>
            <RD.Title className="min-w-0 flex-1 text-lg font-bold">{title}</RD.Title>
            {headerAction}
          </div>
          {children}
        </RD.Content>
      </RD.Portal>
    </RD.Root>
  )
}
