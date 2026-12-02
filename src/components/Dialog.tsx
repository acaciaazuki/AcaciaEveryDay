import * as RD from '@radix-ui/react-dialog'
import type { ReactNode } from 'react'
import { useFocusReturn } from '../hooks/useFocusReturn'

export function Dialog({
  open,
  onOpenChange,
  title,
  children,
  wide = false,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
  title: string
  children: ReactNode
  /** 內容較多的面板（例如授權清單）用較寬的版面 */
  wide?: boolean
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
          className={`fixed top-1/2 left-1/2 z-50 dialog-max-h ${wide ? 'w-[min(720px,calc(100vw-32px))]' : 'w-[min(440px,calc(100vw-32px))]'} -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-(--radius-card) bg-elevated p-6 shadow-card`}
        >
          <RD.Title className="mb-4 text-lg font-bold">{title}</RD.Title>
          {children}
        </RD.Content>
      </RD.Portal>
    </RD.Root>
  )
}
