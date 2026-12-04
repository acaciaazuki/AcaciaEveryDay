import { useTranslation } from 'react-i18next'
import { WEEK_ORDER, weekdayOf } from '../core/weekDays'
import { weekdayLabels } from './reminderText'

/**
 * 每週重複時選「在哪幾天」：星期一排到星期日的切換按鈕。
 * value 沒有時代表跟開始日同一天；至少要留一天，最後一天按不掉。
 */
export function WeekDayPicker({ baseISO, value, onChange }: { baseISO: string; value: readonly number[] | undefined; onChange: (days: number[]) => void }) {
  const { t, i18n } = useTranslation()
  const names = weekdayLabels(i18n.resolvedLanguage)
  const current = value?.length ? value : baseISO ? [weekdayOf(baseISO)] : []
  return (
    <div role="group" aria-label={t('repeat.daysLabel')} data-weekday-picker className="flex flex-wrap gap-1.5">
      {WEEK_ORDER.map((d) => {
        const on = current.includes(d)
        return (
          <button
            key={d}
            type="button"
            aria-pressed={on}
            disabled={on && current.length === 1}
            onClick={() => onChange(on ? current.filter((x) => x !== d) : [...current, d].sort((a, b) => a - b))}
            className={`size-9 rounded-full border text-xs font-bold disabled:cursor-not-allowed ${on ? 'border-sage bg-sage text-on-sage' : 'border-line bg-oat text-muted'}`}
          >
            {names[d]}
          </button>
        )
      })}
    </div>
  )
}
