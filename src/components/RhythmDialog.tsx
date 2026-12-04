import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { DEFAULT_SLEEP, DEFAULT_WAKE, hours, rhythmLength, rhythmTimes } from '../core/today'
import { formatTime } from '../core/time'
import { useAppStore } from '../store/useAppStore'
import { Button } from './Button'
import { Dialog } from './Dialog'
import { TimeField } from './TimeField'

/** 第一次開啟上班時段時預填的時間 */
const DEFAULT_WORK = { start: '09:00', end: '18:00' }

/** 調整今天頁「節奏」的起床與就寢時間，以及平日固定上班時段（存在設定裡，跟著備份與同步） */
export function RhythmDialog({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation()
  const settings = useAppStore((s) => s.settings)
  const setRhythm = useAppStore((s) => s.setRhythm)
  const setWorkHours = useAppStore((s) => s.setWorkHours)
  const [draft, setDraft] = useState(() => rhythmTimes(settings))
  const [workOn, setWorkOn] = useState(() => !!settings.workHours)
  const [work, setWork] = useState(() => settings.workHours ?? DEFAULT_WORK)
  const [error, setError] = useState('')

  const same = draft.wake === draft.sleep
  const overnight = !same && draft.sleep < draft.wake
  const isDefault = draft.wake === DEFAULT_WAKE && draft.sleep === DEFAULT_SLEEP

  const set = (patch: Partial<typeof draft>) => {
    setDraft((d) => ({ ...d, ...patch }))
    setError('')
  }

  const setWorkField = (patch: Partial<typeof work>) => {
    setWork((w) => ({ ...w, ...patch }))
    setError('')
  }

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!draft.wake || !draft.sleep) return setError(t('rhythm.required'))
    if (same) return setError(t('rhythm.same'))
    if (workOn && (!work.start || !work.end || work.start >= work.end)) return setError(t('rhythm.workInvalid'))
    // 跟預設一樣就不存，之後預設值若調整也能跟著走
    setRhythm(isDefault ? null : draft)
    setWorkHours(workOn ? work : null)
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
        <fieldset className="grid gap-3 rounded-(--radius-control) border border-line px-3.5 pt-2 pb-3.5">
          <legend className="px-1 text-[length:calc(13px*var(--fs))] font-bold">{t('rhythm.workTitle')}</legend>
          <label className="flex items-center gap-2 text-[length:calc(13px*var(--fs))]">
            <input
              type="checkbox"
              checked={workOn}
              onChange={(e) => {
                setWorkOn(e.target.checked)
                setError('')
              }}
              className="size-4 accent-sage"
            />
            {t('rhythm.workToggle')}
          </label>
          {workOn && (
            <div className="grid gap-3 min-[30rem]:grid-cols-2">
              <TimeField label={t('rhythm.workStart')} value={work.start} onChange={(start) => setWorkField({ start })} />
              <TimeField label={t('rhythm.workEnd')} value={work.end} onChange={(end) => setWorkField({ end })} />
            </div>
          )}
          <p className="text-xs leading-relaxed text-muted">{t('rhythm.workHelp')}</p>
        </fieldset>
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
