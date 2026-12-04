import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { Button } from './Button'

export interface MenuItem {
  key: string
  label: ReactNode
  onSelect: () => void
}

/**
 * 工具列用的小型下拉選單：按鈕 + role="menu" 的選項清單。
 * 點外面、按 Esc 或選了選項就關閉；上下方向鍵在選項間移動，Home／End 跳到頭尾。
 */
export function MenuButton({
  label,
  items,
  ariaLabel,
  align = 'end',
  className = '',
  caret = false,
}: {
  label: ReactNode
  items: MenuItem[]
  /** 按鈕只放圖示（例如「⋯」）時給螢幕閱讀器的名稱 */
  ariaLabel?: string
  align?: 'start' | 'end'
  className?: string
  /** 文字後面加一個小小的向下箭頭，提示會展開選單 */
  caret?: boolean
}) {
  const [open, setOpen] = useState(false)
  const wrapRef = useRef<HTMLDivElement>(null)
  const btnRef = useRef<HTMLButtonElement>(null)
  const menuId = useId()

  useEffect(() => {
    if (!open) return
    const onDown = (e: PointerEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', onDown)
    // 開啟後焦點移到第一個選項
    wrapRef.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus()
    return () => document.removeEventListener('pointerdown', onDown)
  }, [open])

  const close = (refocus: boolean) => {
    setOpen(false)
    if (refocus) btnRef.current?.focus()
  }

  const onMenuKey = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const list = [...(wrapRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])]
    const i = list.indexOf(document.activeElement as HTMLElement)
    const go = (n: number) => {
      e.preventDefault()
      list[(n + list.length) % list.length]?.focus()
    }
    if (e.key === 'ArrowDown') go(i + 1)
    else if (e.key === 'ArrowUp') go(i - 1)
    else if (e.key === 'Home') go(0)
    else if (e.key === 'End') go(list.length - 1)
    else if (e.key === 'Escape') {
      e.preventDefault()
      close(true)
    } else if (e.key === 'Tab') close(false)
  }

  return (
    <div ref={wrapRef} className="relative">
      <Button
        ref={btnRef}
        variant="ghost"
        size="page"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-label={ariaLabel}
        className={className}
        onClick={() => setOpen((o) => !o)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown' && !open) {
            e.preventDefault()
            setOpen(true)
          }
        }}
      >
        <span className="inline-flex items-center gap-1.5">
          {label}
          {caret && (
            <svg aria-hidden viewBox="0 0 12 12" className="size-[0.8em] opacity-60">
              <path d="M2.5 4.5 6 8l3.5-3.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          )}
        </span>
      </Button>
      {open && (
        <div
          id={menuId}
          role="menu"
          onKeyDown={onMenuKey}
          className={`absolute top-full z-30 mt-1.5 grid min-w-44 gap-0.5 rounded-(--radius-control) border border-line bg-paper p-1 shadow-card ${align === 'end' ? 'right-0' : 'left-0'}`}
        >
          {items.map((it) => (
            <button
              key={it.key}
              type="button"
              role="menuitem"
              tabIndex={-1}
              onClick={() => {
                close(false)
                it.onSelect()
              }}
              className="rounded-lg px-3 py-2.5 text-left text-[length:calc(14px*var(--fs))] font-semibold whitespace-nowrap text-ink hover:bg-sage-light focus:bg-sage-light focus:outline-none"
            >
              {it.label}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
