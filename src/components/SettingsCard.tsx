import type { ReactNode, Ref } from 'react'

const CARD = 'scroll-mt-4 rounded-(--radius-card) border border-line bg-paper shadow-card'
/** 收合時的那一行；拿掉瀏覽器預設的三角形，改用右邊的箭頭 */
const SUMMARY = 'flex min-h-13 cursor-pointer list-none items-center gap-2 rounded-(--radius-card) py-3 pl-5 select-none [&::-webkit-details-marker]:hidden'
const TITLE = 'flex min-w-0 items-center gap-1.5 font-bold'

function Chevron() {
  return (
    <span aria-hidden className="shrink-0 text-lg leading-none text-muted transition-transform group-open/card:rotate-90">
      ›
    </span>
  )
}

/**
 * 設定頁的收合卡片：平常只佔一行（標題＋目前的設定），點一下展開。
 * 用原生 <details>：鍵盤和螢幕閱讀器直接支援，收起來時表單裡打到一半的內容還在。
 */
export function SettingsCard({ title, value, icon, id, ref, children }: { title: string; value?: ReactNode; icon?: ReactNode; id?: string; ref?: Ref<HTMLDetailsElement>; children: ReactNode }) {
  return (
    <details id={id} ref={ref} data-settings-card className={`group/card ${CARD}`}>
      <summary className={`${SUMMARY} pr-5`}>
        {icon}
        <h3 className={TITLE}>{title}</h3>
        <span data-settings-value className="ml-auto min-w-0 truncate pl-2 text-right text-[length:calc(13px*var(--fs))] text-muted">
          {value}
        </span>
        <Chevron />
      </summary>
      <div className="px-5 pt-1 pb-5">{children}</div>
    </details>
  )
}

/** 只有一個開關的設定：開關直接放在那一行，點標題才展開說明 */
export function SettingsToggleRow({
  title,
  icon,
  help,
  checked,
  toggleLabel,
  testId,
  onChange,
}: {
  title: string
  icon: ReactNode
  help: string
  checked: boolean
  toggleLabel: string
  testId: string
  onChange: (on: boolean) => void
}) {
  return (
    <section className={`relative ${CARD}`}>
      <details data-settings-card className="group/card">
        <summary className={`${SUMMARY} pr-20`}>
          <h3 className={TITLE}>
            {icon} {title}
          </h3>
          <Chevron />
        </summary>
        <p className="px-5 pb-4 text-xs leading-relaxed text-muted">{help}</p>
      </details>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={toggleLabel}
        data-testid={testId}
        onClick={() => onChange(!checked)}
        className={`tap-target absolute top-3 right-5 h-7 w-12 rounded-full transition-colors ${checked ? 'bg-sage' : 'bg-[color:var(--hc-bg-d5ddd9)]'}`}
      >
        <span aria-hidden className={`absolute top-1 left-1 size-5 rounded-full bg-white shadow transition-transform ${checked ? 'translate-x-5' : ''}`} />
      </button>
    </section>
  )
}
