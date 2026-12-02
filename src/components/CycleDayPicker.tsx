import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { billingPeriod, DEFAULT_CYCLE_START_DAY } from '../core/expenses'
import { useNow } from '../hooks/useNow'
import { useCycleStartDay } from '../hooks/useCycleStartDay'
import { useAppStore } from '../store/useAppStore'
import { Icon } from './AcaciaIcons'
import { Button } from './Button'
import { Dialog } from './Dialog'

const DAYS = Array.from({ length: 31 }, (_, i) => i + 1)
/** 週期區間的短格式：MM/DD（跟記帳頁標題一樣） */
const short = (iso: string) => iso.slice(5).replace('-', '/')

/**
 * 選擇每月記帳結算起始日（1–31），並即時預覽「選了之後這一期是幾號到幾號」。
 * 只負責選，存不存由使用的地方決定（設定頁直接存、記帳頁按儲存才存）。
 */
export function CycleDayPicker({ value, onChange, id = 'cycle-day' }: { value: number; onChange: (day: number) => void; id?: string }) {
  const { t } = useTranslation()
  const now = useNow()
  const preview = billingPeriod(now, value)
  return (
    <div className="grid gap-2">
      <label htmlFor={id} className="text-xs font-semibold text-muted">
        {t('shopping.cycle.label')}
      </label>
      <select
        id={id}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full min-w-0 rounded-(--radius-control) border border-line bg-oat px-3 py-2.5 text-sm text-ink outline-none focus:border-sage"
      >
        {DAYS.map((d) => (
          <option key={d} value={d}>
            {d === DEFAULT_CYCLE_START_DAY ? t('shopping.cycle.optionDefault', { day: d }) : d === 1 ? t('shopping.cycle.optionMonth', { day: d }) : t('shopping.cycle.option', { day: d })}
          </option>
        ))}
      </select>
      <p data-cycle-preview className="rounded-(--radius-control) bg-sage-light px-3 py-2 text-[length:calc(12px*var(--fs))] font-semibold text-sage-dark tabular-nums">
        {t('shopping.cycle.preview', { start: short(preview.start), end: short(preview.end) })}
      </p>
      <p className="text-[length:calc(11px*var(--fs))] leading-relaxed text-muted">{t('shopping.cycle.hint')}</p>
    </div>
  )
}

/** 記帳頁週期標題旁的小按鈕：打開視窗調整結算日，按儲存才生效 */
export function CycleDayButton() {
  const { t } = useTranslation()
  const current = useCycleStartDay()
  const setCycleStartDay = useAppStore((s) => s.setCycleStartDay)
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState(current)
  return (
    <>
      <button
        type="button"
        aria-label={t('shopping.cycle.edit')}
        title={t('shopping.cycle.edit')}
        onClick={() => {
          setDraft(current)
          setOpen(true)
        }}
        className="tap-target inline-grid size-[1.9em] place-items-center rounded-full text-[color:var(--hc-text-78867f)] hover:bg-sage-light hover:text-sage-dark"
      >
        <Icon name="settings" className="size-[1.4em]" />
      </button>
      {open && (
        <Dialog open onOpenChange={(o) => !o && setOpen(false)} title={t('shopping.cycle.title')}>
          <CycleDayPicker id="cycle-day-dialog" value={draft} onChange={setDraft} />
          <div className="mt-5 flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setOpen(false)}>
              {t('common.cancel')}
            </Button>
            <Button
              onClick={() => {
                setCycleStartDay(draft)
                setOpen(false)
              }}
            >
              {t('common.save')}
            </Button>
          </div>
        </Dialog>
      )}
    </>
  )
}
