import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { toLocalISO } from '../core/date'
import { currencySymbol } from '../core/format'
import { needsSchedule } from '../core/pay'
import { BABY_NAME_MAX, MAX_BABIES, newId, PAY_AMOUNT_MAX, PAY_BREAK_MAX, type Baby, type PaySetting } from '../core/schema'
import { formatTimeRange } from '../core/time'
import { busyPeriodsOf } from '../core/today'
import { WEEK_ORDER } from '../core/weekDays'
import { useCurrency } from '../hooks/useCurrency'
import { useAppStore } from '../store/useAppStore'
import { Button } from './Button'
import { Field } from './Field'
import { RhythmDialog } from './LazyDialogs'
import { weekdayLabels } from './reminderText'
import { SettingsCard } from './SettingsCard'

const help = 'text-xs leading-relaxed text-muted'
const errorText = 'text-xs text-[color:var(--hc-text-c2583d)]'

/** 二選一的按鈕組 */
function Choice<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: readonly (readonly [T, string])[]; onChange: (v: T) => void }) {
  return (
    <div className="grid gap-1.5 text-xs font-medium text-muted">
      {label}
      <div role="radiogroup" aria-label={label} className="grid gap-2 min-[520px]:grid-cols-2">
        {options.map(([key, text]) => (
          <button
            key={key}
            type="button"
            role="radio"
            aria-checked={value === key}
            onClick={() => onChange(key)}
            className={`rounded-(--radius-control) border px-3 py-2.5 text-left text-[length:calc(13px*var(--fs))] font-bold transition-colors ${value === key ? 'border-sage bg-sage-light text-selected' : 'border-line bg-surface text-ink hover:border-sage/45'}`}
          >
            {text}
          </button>
        ))}
      </div>
    </div>
  )
}

/** 設定頁「薪水累積」 */
export function PaySettingsPanel() {
  const { t } = useTranslation()
  const pay = useAppStore((s) => s.settings.pay)
  const [msg, setMsg] = useState('')
  return (
    <SettingsCard id="pay" title={t('pay.settings.title')} value={pay ? t(pay.type === 'hourly' ? 'pay.settings.hourly' : 'pay.settings.monthly') : t('settings.summary.off')}>
      <p className={`mb-4 ${help}`}>{t('pay.settings.help')}</p>
      {/* 同步或匯入改了設定時重新帶入表單 */}
      <PayForm key={JSON.stringify(pay ?? null)} pay={pay} onDone={setMsg} />
      {msg && (
        <p role="status" className="mt-3 text-xs text-sage-dark">
          {msg}
        </p>
      )}
    </SettingsCard>
  )
}

function PayForm({ pay, onDone }: { pay: PaySetting | undefined; onDone: (msg: string) => void }) {
  const { t, i18n } = useTranslation()
  const setPay = useAppStore((s) => s.setPay)
  const busyPeriods = useAppStore((s) => s.settings.busyPeriods)
  const workHours = useAppStore((s) => s.settings.workHours)
  const symbol = currencySymbol(useCurrency(), i18n.resolvedLanguage ?? 'zh-TW')
  const all = busyPeriodsOf({ busyPeriods, workHours })
  // 只有啟用中、而且有忙碌時間的組別能當上班時間
  const periods = all.flatMap((p, i) => (p.enabled && p.start && p.end ? [{ ...p, label: p.name || t('rhythm.periodN', { n: i + 1 }) }] : []))
  const [type, setType] = useState<PaySetting['type']>(pay?.type ?? 'monthly')
  const [amount, setAmount] = useState(pay ? String(pay.amount) : '')
  const [accrual, setAccrual] = useState<PaySetting['accrual']>(pay?.accrual ?? 'month')
  const [source, setSource] = useState<PaySetting['source']>(pay?.source ?? 'periods')
  const [picked, setPicked] = useState<string[] | null>(pay?.periodIds.length ? pay.periodIds : null)
  const [breakMinutes, setBreakMinutes] = useState(pay?.breakMinutes ? String(pay.breakMinutes) : '')
  const [error, setError] = useState('')
  const [editingPeriods, setEditingPeriods] = useState(false)
  // 還沒選過、而且只有一組可以選時，直接幫忙選好
  const periodIds = picked ?? (periods.length === 1 ? [periods[0]!.id] : [])
  const scheduled = needsSchedule({ type, accrual })
  const names = weekdayLabels(i18n.resolvedLanguage)

  const submit = (e: FormEvent) => {
    e.preventDefault()
    onDone('')
    const value = Number(amount)
    if (!amount.trim() || !(value > 0) || value > PAY_AMOUNT_MAX) return setError(t('pay.settings.amountRequired'))
    const rest = Number(breakMinutes || 0)
    if (type === 'hourly' && !(Number.isInteger(rest) && rest >= 0 && rest <= PAY_BREAK_MAX)) return setError(t('pay.settings.breakInvalid', { max: PAY_BREAK_MAX }))
    if (scheduled && source === 'periods' && !periods.some((p) => periodIds.includes(p.id))) return setError(t('pay.settings.periodRequired'))
    setError('')
    setPay({ type, amount: value, accrual, source, periodIds, breakMinutes: type === 'hourly' ? rest : 0 })
    onDone(t('pay.settings.saved'))
  }

  return (
    <form onSubmit={submit} noValidate className="grid gap-4">
      <Choice
        label={t('pay.settings.type')}
        value={type}
        options={[
          ['monthly', t('pay.settings.monthly')],
          ['hourly', t('pay.settings.hourly')],
        ]}
        onChange={setType}
      />
      <Field
        label={t(type === 'monthly' ? 'pay.settings.monthlyAmount' : 'pay.settings.hourlyAmount', { symbol })}
        type="number"
        inputMode="decimal"
        min={0}
        step="any"
        value={amount}
        onChange={(e) => setAmount(e.target.value)}
      />
      {type === 'monthly' && (
        <Choice
          label={t('pay.settings.accrual')}
          value={accrual}
          options={[
            ['month', t('pay.settings.accrualMonth')],
            ['work', t('pay.settings.accrualWork')],
          ]}
          onChange={setAccrual}
        />
      )}
      {scheduled && (
        <>
          <Choice
            label={t('pay.settings.source')}
            value={source}
            options={[
              ['periods', t('pay.settings.sourcePeriods')],
              ['events', t('pay.settings.sourceEvents')],
            ]}
            onChange={setSource}
          />
          {source === 'events' ? (
            <p className={help}>{t('pay.settings.sourceEventsHelp')}</p>
          ) : (
            <fieldset className="grid gap-2">
              <legend className="mb-1.5 text-xs font-medium text-muted">{t('pay.settings.periods')}</legend>
              {periods.length === 0 && <p className={help}>{t('pay.settings.noPeriods')}</p>}
              {periods.map((p) => (
                <label key={p.id} className="flex items-start gap-2.5 rounded-(--radius-control) border border-line bg-surface px-3 py-2.5 text-[length:calc(13px*var(--fs))]">
                  <input
                    type="checkbox"
                    className="mt-1 accent-sage"
                    checked={periodIds.includes(p.id)}
                    onChange={(e) => setPicked(e.target.checked ? [...periodIds, p.id] : periodIds.filter((x) => x !== p.id))}
                  />
                  <span className="min-w-0">
                    <b className="block break-words">{p.label}</b>
                    <small className="block text-muted tabular-nums">
                      {WEEK_ORDER.filter((d) => p.days.includes(d))
                        .map((d) => names[d])
                        .join(t('reminders.itemSep'))}{' '}
                      · {formatTimeRange(p.start!, p.end!)}
                    </small>
                  </span>
                </label>
              ))}
              <Button variant="ghost" className="justify-self-start" onClick={() => setEditingPeriods(true)}>
                {t('pay.settings.editPeriods')}
              </Button>
              <p className={help}>{t('pay.settings.periodsHelp')}</p>
            </fieldset>
          )}
          {type === 'hourly' && (
            <Field label={t('pay.settings.break')} type="number" inputMode="numeric" min={0} max={PAY_BREAK_MAX} step={1} value={breakMinutes} placeholder="0" onChange={(e) => setBreakMinutes(e.target.value)} />
          )}
        </>
      )}
      {error && (
        <p role="alert" className={errorText}>
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button type="submit">{t('common.save')}</Button>
        {pay && (
          <Button
            variant="ghost"
            onClick={() => {
              setPay(null)
              onDone(t('pay.settings.removed'))
            }}
          >
            {t('pay.settings.remove')}
          </Button>
        )}
      </div>
      {editingPeriods && <RhythmDialog onClose={() => setEditingPeriods(false)} />}
    </form>
  )
}

/** 設定頁「寶寶月齡」 */
export function BabySettingsPanel() {
  const { t } = useTranslation()
  const babies = useAppStore((s) => s.settings.babies)
  const [msg, setMsg] = useState('')
  const names = babies?.map((b) => b.name || t('baby.unnamed')).join(t('reminders.itemSep'))
  return (
    <SettingsCard id="baby" title={t('baby.settings.title')} value={names || t('settings.summary.empty')}>
      <p className={`mb-4 ${help}`}>{t('baby.settings.help', { max: MAX_BABIES })}</p>
      <BabyForm key={JSON.stringify(babies ?? [])} babies={babies ?? []} onDone={setMsg} />
      {msg && (
        <p role="status" className="mt-3 text-xs text-sage-dark">
          {msg}
        </p>
      )}
    </SettingsCard>
  )
}

const blankBaby = (): Baby => ({ id: newId(), name: '', birth: '' })

function BabyForm({ babies, onDone }: { babies: Baby[]; onDone: (msg: string) => void }) {
  const { t } = useTranslation()
  const setBabies = useAppStore((s) => s.setBabies)
  const [rows, setRows] = useState<Baby[]>(() => (babies.length ? babies : [blankBaby()]))
  const [error, setError] = useState('')
  const today = toLocalISO()
  const patch = (id: string, p: Partial<Baby>) => setRows((list) => list.map((x) => (x.id === id ? { ...x, ...p } : x)))

  const submit = (e: FormEvent) => {
    e.preventDefault()
    onDone('')
    // 稱呼和生日都空白的那一列略過
    const filled = rows.filter((x) => x.name.trim() || x.birth)
    if (filled.some((x) => !x.birth)) return setError(t('baby.settings.birthRequired'))
    if (filled.some((x) => x.birth > today)) return setError(t('baby.settings.birthFuture'))
    setError('')
    setBabies(filled.map((x) => ({ ...x, name: x.name.trim() })))
    onDone(t('baby.settings.saved'))
  }

  return (
    <form onSubmit={submit} noValidate className="grid gap-3">
      {rows.map((b, i) => (
        <div key={b.id} data-baby-row className="grid items-end gap-3 min-[520px]:grid-cols-[1fr_1fr_auto]">
          <Field label={t('baby.settings.name')} placeholder={t('baby.settings.namePlaceholder')} maxLength={BABY_NAME_MAX} value={b.name} onChange={(e) => patch(b.id, { name: e.target.value })} />
          <Field label={t('baby.settings.birth')} type="date" max={today} value={b.birth} onChange={(e) => patch(b.id, { birth: e.target.value })} />
          <Button
            variant="ghost"
            className="justify-self-start"
            aria-label={t('baby.settings.remove', { n: i + 1 })}
            onClick={() => {
              const next = rows.filter((x) => x.id !== b.id)
              setRows(next.length ? next : [blankBaby()])
            }}
          >
            {t('common.delete')}
          </Button>
        </div>
      ))}
      {error && (
        <p role="alert" className={errorText}>
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button type="submit">{t('common.save')}</Button>
        {rows.length < MAX_BABIES && (
          <Button variant="ghost" onClick={() => setRows((list) => [...list, blankBaby()])}>
            {t('baby.settings.add')}
          </Button>
        )}
      </div>
    </form>
  )
}
