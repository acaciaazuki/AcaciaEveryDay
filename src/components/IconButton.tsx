import type { ButtonHTMLAttributes, ReactNode, Ref } from 'react'
import type { IconName } from '../core/icons'
import { Icon } from './AcaciaIcons'
import { PlusIcon } from './ToolbarIcons'

/**
 * 頁面右上角（與左上角）的圖示按鈕：只放圖示，滑鼠移過去或用鍵盤移到上面時，下方浮出文字說明。
 * - label 給螢幕閱讀器當按鈕名稱；tip 是浮出說明的文字（沒傳就用 label 去掉開頭的「＋」）
 * - hint 是說明下方的小字（例如新增按鈕的快捷鍵）
 * - variant="add"：圓形主色按鈕，裡面只有「＋」（各頁的新增按鈕）
 * - variant="iconAdd"：圓形淡綠按鈕，放該頁側邊欄的圖示＋右下角小「＋」（各頁的新增按鈕：行事曆、緩緩、記帳簿、庫存補給、最愛地點、防遺漏提醒、訂閱續費），稍大一點並加陰影，一看就知道可以按
 * - caption 是圖示下方一直看得到的短文字（例如「批次新增」）：手機沒有滑過說明，只看圖示猜不出用途時使用
 * - 手機上（680px 以下）有 caption 的按鈕窄一點、字小一級，讓行事曆上方五顆按鈕和搜尋在 360px 寬時仍排成一行
 * - 尺寸跟著「設定 → 字體大小」的 --fs 縮放，最小 44px 好點按
 * - 不用原生 title，避免瀏覽器的說明框跟自訂說明重複出現
 */
type Variant = 'ghost' | 'add' | 'iconAdd'
const styles: Record<Variant, string> = {
  ghost: 'rounded-(--radius-control) border border-line bg-paper text-sage-dark hover:bg-sage-light aria-pressed:border-sage aria-pressed:bg-sage-light',
  add: 'rounded-full border border-transparent bg-sage text-on-sage shadow-[0_4px_12px_#527b6726] hover:bg-sage-dark',
  iconAdd: 'rounded-full border-[1.5px] border-sage bg-sage-light text-sage-dark shadow-[0_3px_10px_#4774614a] hover:bg-mint hover:shadow-[0_5px_14px_#47746157]',
}
const TIP_ALIGN = {
  center: 'left-1/2 -translate-x-1/2',
  start: 'left-0',
  end: 'right-0',
} as const

/** 去掉按鈕文字開頭的「＋」或「+」（例如「＋ 新增行程」→「新增行程」），給浮出說明用 */
function stripPlus(label: string) {
  return label.replace(/^[＋+]\s*/, '')
}

export function IconButton({
  label,
  tip,
  hint,
  caption,
  variant = 'ghost',
  tipAlign = 'center',
  tipWide = false,
  small = false,
  className = '',
  children,
  ...props
}: Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'title'> & {
  label: string
  tip?: string
  hint?: string | string[]
  /** 圖示下方的短文字；完整名稱仍由 label 提供 */
  caption?: string
  /** 說明較長時允許換行 */
  tipWide?: boolean
  /** 小一號的圓形按鈕（放在提示列裡，例如開啟通知） */
  small?: boolean
  variant?: Variant
  tipAlign?: keyof typeof TIP_ALIGN
  children: ReactNode
  ref?: Ref<HTMLButtonElement>
}) {
  return (
    <button
      type="button"
      aria-label={label}
      data-icon-button={variant}
      className={`group relative inline-grid ${variant === 'iconAdd' ? 'size-[calc(58px*var(--fs))] min-h-11 min-w-11' : small ? 'size-[calc(36px*var(--fs))] min-h-9 min-w-9' : caption ? 'min-h-[calc(56px*var(--fs))] min-w-[calc(50px*var(--fs))] content-center gap-0.5 px-0.5 min-[681px]:min-w-[calc(56px*var(--fs))] min-[681px]:px-1' : 'size-[calc(46px*var(--fs))] min-h-11 min-w-11'} shrink-0 place-items-center transition-colors disabled:opacity-50 ${styles[variant]} ${small ? 'rounded-full!' : ''} ${className}`}
      {...props}
    >
      {children}
      {caption && (
        <span aria-hidden="true" data-icon-caption className="text-[length:calc(11px*var(--fs))] leading-tight font-semibold whitespace-nowrap min-[681px]:text-[length:calc(12px*var(--fs))]">
          {caption}
        </span>
      )}
      <IconTip text={tip ?? stripPlus(label)} hint={hint} align={tipAlign} wide={tipWide} />
    </button>
  )
}

/**
 * 各頁右上角的新增按鈕：滑過顯示「新增○○」與快捷鍵說明。
 * - 沒傳 icon：圓形主色、只有「＋」
 * - 傳 icon：圓形淡綠，放該頁側邊欄的圖示＋右下角小「＋」
 * 保留 data-quick-add 與 aria-keyshortcuts="n"，鍵盤按 N 一樣會觸發。
 */
export function PageAddButton({ label, hint, icon, ...props }: Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'title' | 'children'> & { label: string; hint?: string; icon?: IconName }) {
  return (
    <IconButton variant={icon ? 'iconAdd' : 'add'} label={label} hint={hint} tipAlign="end" data-quick-add aria-keyshortcuts="n" {...props}>
      {icon ? (
        <span data-add-icon={icon} className="relative inline-block size-[calc(32px*var(--fs))]">
          <Icon name={icon} className="size-full" />
          <span aria-hidden="true" className="absolute -right-1 -bottom-0.5 grid size-[calc(15px*var(--fs))] place-items-center rounded-full bg-sage text-on-sage ring-2 ring-sage-light">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3.6} strokeLinecap="round" className="size-[70%]" focusable="false">
              <path d="M12 5v14M5 12h14" />
            </svg>
          </span>
        </span>
      ) : (
        <PlusIcon />
      )}
    </IconButton>
  )
}

/**
 * 圖示按鈕的浮出說明：放在 group relative 的元素裡，滑鼠移過去或用鍵盤移到上面時顯示。
 * aria-hidden：按鈕名稱已經由 aria-label 提供，避免螢幕閱讀器重複念。
 */
export function IconTip({ text, hint, align = 'center', wide = false }: { text: string; hint?: string | string[]; align?: keyof typeof TIP_ALIGN; /** 說明較長時允許換行，最寬 16rem */ wide?: boolean }) {
  return (
    <span
      aria-hidden="true"
      data-icon-tip
      className={`pointer-events-none absolute top-[calc(100%+8px)] z-30 rounded-lg bg-ink px-2.5 py-1.5 text-center text-[length:calc(12px*var(--fs))] leading-snug font-medium text-paper opacity-0 shadow-soft transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100 ${wide ? 'w-max max-w-[16rem] whitespace-normal' : 'whitespace-nowrap'} ${TIP_ALIGN[align]}`}
    >
      {text}
      {(Array.isArray(hint) ? hint : hint ? [hint] : []).map((h) => (
        <span key={h} className="mt-0.5 block text-[length:calc(11px*var(--fs))] font-normal opacity-80">
          {h}
        </span>
      ))}
    </span>
  )
}
