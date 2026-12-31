import { useTranslation } from 'react-i18next'

/** 「上班班次」開關：打開的行程才會算進時薪（或只在上班時間累積的月薪） */
export function ShiftToggle({ checked, onChange }: { checked: boolean; onChange: (v: boolean) => void }) {
  const { t } = useTranslation()
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      data-shift-toggle
      onClick={() => onChange(!checked)}
      className={`inline-flex min-h-8 items-center gap-2 justify-self-start rounded-full border px-3 text-xs font-bold transition ${checked ? 'border-sage bg-sage-light text-selected' : 'border-line bg-oat text-muted hover:bg-sage-light'}`}
    >
      <span aria-hidden className={`relative h-4 w-7 shrink-0 rounded-full transition ${checked ? 'bg-sage' : 'bg-[color:var(--hc-bg-cfd8d3)]'}`}>
        <span className={`absolute top-0.5 size-3 rounded-full bg-white shadow-soft transition-all ${checked ? 'left-3.5' : 'left-0.5'}`} />
      </span>
      {t('pay.shiftLabel')}
    </button>
  )
}
