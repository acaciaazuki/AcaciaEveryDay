import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { BUSY_PERIOD_NAME_MAX, MAX_BUSY_PERIODS, newId, type BusyPeriod } from '../core/schema'
import { busyPeriodsOf, DEFAULT_SLEEP, DEFAULT_WAKE, hours, rhythmLength, rhythmTimes } from '../core/today'
import { formatTime } from '../core/time'
import { WEEK_ORDER } from '../core/weekDays'
import { useAppStore } from '../store/useAppStore'
import { Button } from './Button'
import { Dialog } from './Dialog'
import { weekdayLabels } from './reminderText'
import { TimeField } from './TimeField'

/** 新的一組時段預填的時間；第 1 組預設週一到週五，其他組先不選星期 */
/** 編輯中的一組：忙碌時段與自己的作息各有開關，關閉時欄位內容先留著，不存進設定 */
type DraftPeriod = { id: string; name: string; enabled: boolean; days: number[]; busyOn: boolean; start: string; end: string; ownRhythm: boolean; wake: string; sleep: string }

/** 新的一組預填的內容；第 1 組預設週一到週五，其他組先不選星期 */
const blankPeriod = (n: number, base: { wake: string; sleep: string }): DraftPeriod => ({
  id: newId(),
  name: '',
  enabled: false,
  days: n === 0 ? [1, 2, 3, 4, 5] : [],
  busyOn: true,
  start: '09:00',
  end: '18:00',
  ownRhythm: false,
  wake: base.wake,
  sleep: base.sleep,
})

const toDraft = (p: BusyPeriod, base: { wake: string; sleep: string }): DraftPeriod => ({
  id: p.id,
  name: p.name,
  enabled: p.enabled,
  days: p.days,
  busyOn: !!(p.start && p.end),
  start: p.start ?? '09:00',
  end: p.end ?? '18:00',
  ownRhythm: !!(p.wake && p.sleep),
  wake: p.wake ?? base.wake,
  sleep: p.sleep ?? base.sleep,
})

/** 存檔用：關閉的開關不存對應欄位 */
const fromDraft = (p: DraftPeriod): BusyPeriod => ({
  id: p.id,
  name: p.name.trim(),
  enabled: p.enabled,
  days: p.days,
  ...(p.busyOn && p.start && p.end && p.start !== p.end ? { start: p.start, end: p.end } : {}),
  ...(p.ownRhythm && p.wake && p.sleep && p.wake !== p.sleep ? { wake: p.wake, sleep: p.sleep } : {}),
})

/** 調整今天頁「節奏」的起床與就寢時間，以及最多 3 組自訂固定時段（存在設定裡，跟著備份與同步） */
export function RhythmDialog({ onClose }: { onClose: () => void }) {
  const { t, i18n } = useTranslation()
  const settings = useAppStore((s) => s.settings)
  const setRhythm = useAppStore((s) => s.setRhythm)
  const setBusyPeriods = useAppStore((s) => s.setBusyPeriods)
  const [draft, setDraft] = useState(() => rhythmTimes(settings))
  // 一律顯示 3 組，沒設定的組別用空白預設值補滿
  const [periods, setPeriods] = useState<DraftPeriod[]>(() => {
    const saved = busyPeriodsOf(settings)
    const base = rhythmTimes(settings)
    return Array.from({ length: MAX_BUSY_PERIODS }, (_, n) => (saved[n] ? toDraft(saved[n], base) : blankPeriod(n, base)))
  })
  const [error, setError] = useState('')
  const dayNames = weekdayLabels(i18n.resolvedLanguage)

  const same = draft.wake === draft.sleep
  const overnight = !same && draft.sleep < draft.wake
  const isDefault = draft.wake === DEFAULT_WAKE && draft.sleep === DEFAULT_SLEEP

  const set = (patch: Partial<typeof draft>) => {
    setDraft((d) => ({ ...d, ...patch }))
    setError('')
  }

  const setPeriod = (n: number, patch: Partial<DraftPeriod>) => {
    setPeriods((list) => list.map((p, i) => (i === n ? { ...p, ...patch } : p)))
    setError('')
  }
  const periodLabel = (p: DraftPeriod, n: number) => p.name.trim() || t('rhythm.periodN', { n: n + 1 })

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!draft.wake || !draft.sleep) return setError(t('rhythm.required'))
    if (same) return setError(t('rhythm.same'))
    for (const [n, p] of periods.entries()) {
      if (!p.enabled) continue
      if (p.days.length === 0) return setError(t('rhythm.periodNoDays', { name: periodLabel(p, n) }))
      if (!p.busyOn && !p.ownRhythm) return setError(t('rhythm.periodEmpty', { name: periodLabel(p, n) }))
      if (p.busyOn && (!p.start || !p.end || p.start === p.end)) return setError(t('rhythm.periodInvalid', { name: periodLabel(p, n) }))
      if (p.ownRhythm && (!p.wake || !p.sleep)) return setError(t('rhythm.periodRhythmRequired', { name: periodLabel(p, n) }))
      if (p.ownRhythm && p.wake === p.sleep) return setError(t('rhythm.periodRhythmSame', { name: periodLabel(p, n) }))
    }
    // 跟預設一樣就不存，之後預設值若調整也能跟著走
    setRhythm(isDefault ? null : draft)
    // 有啟用或取過名稱的組別才保留（關閉的組別留著名稱與設定，下次可以直接打開）；完全沒動過的空白組不存
    const keep = periods
      .filter((p) => p.enabled || p.name.trim())
      .map(fromDraft)
      // 關閉的組別若沒有任何可用的設定，存成關閉狀態也不會生效
      .map((p) => (p.start || p.wake ? p : { ...p, enabled: false }))
    setBusyPeriods(keep)
    onClose()
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()} title={t('rhythm.title')}>
      <form onSubmit={submit} className="grid gap-4">
        <p className="text-[length:calc(13px*var(--fs))] text-muted">{t('rhythm.intro')}</p>
        <div className="grid gap-3 min-[30rem]:grid-cols-2">
          <TimeField label={t('rhythm.wake')} value={draft.wake} onChange={(wake) => set({ wake })} />
          <TimeField label={t('rhythm.sleep')} value={draft.sleep} onChange={(sleep) => set({ sleep })} />
        </div>
        <section className="grid gap-3" aria-labelledby="rhythm-periods-title">
          <div className="grid gap-1">
            <h3 id="rhythm-periods-title" className="text-[length:calc(13px*var(--fs))] font-bold">
              {t('rhythm.periodsTitle')}
            </h3>
            <p className="text-xs leading-relaxed text-muted">{t('rhythm.periodsHelp')}</p>
          </div>
          {periods.map((p, n) => {
            const label = periodLabel(p, n)
            return (
              <fieldset key={p.id} data-rhythm-period className="grid min-w-0 gap-3 rounded-(--radius-control) border border-line px-3.5 pt-2 pb-3.5">
                <legend className="px-1 text-[length:calc(13px*var(--fs))] font-bold">{t('rhythm.periodN', { n: n + 1 })}</legend>
                <div className="flex min-w-0 items-center gap-3">
                  <label className="flex shrink-0 items-center gap-2 text-[length:calc(13px*var(--fs))]">
                    <input type="checkbox" checked={p.enabled} onChange={(e) => setPeriod(n, { enabled: e.target.checked })} className="size-4 accent-sage" />
                    {t('rhythm.periodEnable', { n: n + 1 })}
                  </label>
                  <input
                    type="text"
                    value={p.name}
                    maxLength={BUSY_PERIOD_NAME_MAX}
                    aria-label={t('rhythm.periodName', { n: n + 1 })}
                    placeholder={t('rhythm.periodNamePlaceholder')}
                    onChange={(e) => setPeriod(n, { name: e.target.value })}
                    className="w-0 min-w-0 flex-1 rounded-(--radius-control) border border-line bg-oat px-3 py-2 text-[length:calc(14px*var(--fs))]"
                  />
                </div>
                {p.enabled && (
                  <>
                    <div role="group" aria-label={t('rhythm.periodDays', { name: label })} className="flex flex-wrap gap-1.5">
                      {WEEK_ORDER.map((d) => {
                        const on = p.days.includes(d)
                        return (
                          <button
                            key={d}
                            type="button"
                            aria-pressed={on}
                            onClick={() => setPeriod(n, { days: on ? p.days.filter((x) => x !== d) : [...p.days, d].sort((a, b) => a - b) })}
                            className={`size-9 rounded-full border text-xs font-bold ${on ? 'border-sage bg-sage text-on-sage' : 'border-line bg-oat text-muted'}`}
                          >
                            {dayNames[d]}
                          </button>
                        )
                      })}
                    </div>
                    <label className="flex items-center gap-2 text-[length:calc(13px*var(--fs))]">
                      <input type="checkbox" checked={p.busyOn} onChange={(e) => setPeriod(n, { busyOn: e.target.checked })} className="size-4 accent-sage" />
                      {t('rhythm.periodBusy')}
                    </label>
                    {p.busyOn && (
                      <div className="grid gap-3 min-[30rem]:grid-cols-2">
                        <TimeField label={t('rhythm.workStart')} value={p.start} onChange={(start) => setPeriod(n, { start })} />
                        <TimeField label={t('rhythm.workEnd')} value={p.end} onChange={(end) => setPeriod(n, { end })} />
                        {/* 結束早於開始：跨過午夜，延續到隔天（例如大夜班 22:00–06:00） */}
                        {p.start && p.end && p.end < p.start && (
                          <p data-period-overnight className="text-[length:calc(12px*var(--fs))] text-muted min-[30rem]:col-span-2">
                            {t('rhythm.periodOvernight')}
                          </p>
                        )}
                      </div>
                    )}
                    <label className="flex items-center gap-2 text-[length:calc(13px*var(--fs))]">
                      <input type="checkbox" checked={p.ownRhythm} onChange={(e) => setPeriod(n, { ownRhythm: e.target.checked })} className="size-4 accent-sage" />
                      {t('rhythm.periodOwnRhythm')}
                    </label>
                    {p.ownRhythm && (
                      <div className="grid gap-3 min-[30rem]:grid-cols-2">
                        <TimeField label={t('rhythm.wake')} value={p.wake} onChange={(wake) => setPeriod(n, { wake })} />
                        <TimeField label={t('rhythm.sleep')} value={p.sleep} onChange={(sleep) => setPeriod(n, { sleep })} />
                      </div>
                    )}
                  </>
                )}
              </fieldset>
            )
          })}
          <p className="text-xs leading-relaxed text-muted">{t('rhythm.workHelp')}</p>
        </section>
        {error ? (
          <p role="alert" className="-mt-2 text-xs text-[color:var(--hc-text-c2583d)]">
            {error}
          </p>
        ) : (
          draft.wake &&
          draft.sleep &&
          !same && (
            <p className="-mt-2 text-xs text-muted">
              {t('rhythm.length', { h: hours(rhythmLength(draft.wake, draft.sleep)) })}
              {overnight && ` · ${t('rhythm.overnight')}`}
            </p>
          )
        )}
        <div className="mt-2 flex flex-wrap gap-2">
          <Button variant="ghost" disabled={isDefault} onClick={() => set({ wake: DEFAULT_WAKE, sleep: DEFAULT_SLEEP })}>
            {t('rhythm.reset', { range: `${formatTime(DEFAULT_WAKE)}–${formatTime(DEFAULT_SLEEP)}` })}
          </Button>
          <Button variant="ghost" className="ml-auto" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button type="submit">{t('common.save')}</Button>
        </div>
      </form>
    </Dialog>
  )
}
