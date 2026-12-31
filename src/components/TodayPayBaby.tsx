import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { babyAge } from '../core/babyAge'
import { formatCurrency } from '../core/format'
import { daysOffOf, needsSchedule, paySummary } from '../core/pay'
import type { Baby, PaySetting } from '../core/schema'
import { hours } from '../core/today'
import { useCurrency } from '../hooks/useCurrency'
import { useHolidayCountry } from '../hooks/useHolidays'
import { useNow } from '../hooks/useNow'
import { useAppStore } from '../store/useAppStore'
import { Icon } from './AcaciaIcons'

/** 這台裝置上「金額要不要顯示」的偏好；預設隱藏，避免別人在旁邊看到 */
const SHOWN_KEY = 'acaciaPayShown'
const readShown = () => {
  try {
    return localStorage.getItem(SHOWN_KEY) === '1'
  } catch {
    return false
  }
}
const MASK = '•••••'

const link = 'text-[length:calc(14px*var(--fs))] font-semibold text-sage hover:text-sage-dark'
const title = 'flex items-center gap-1.5 text-[length:calc(15px*var(--fs))] font-bold'
const small = 'text-[length:calc(12px*var(--fs))] text-muted tabular-nums'

/** 今天頁「本月已經賺到」：沒有設定薪水時不顯示 */
export function PayCard({ className }: { className: string }) {
  const pay = useAppStore((s) => s.settings.pay)
  return pay ? <PayCardBody pay={pay} className={className} /> : null
}

function PayCardBody({ pay, className }: { pay: PaySetting; className: string }) {
  const { t, i18n } = useTranslation()
  const busyPeriods = useAppStore((s) => s.settings.busyPeriods)
  const workHours = useAppStore((s) => s.settings.workHours)
  const events = useAppStore((s) => s.events)
  const holidays = useAppStore((s) => s.holidays)
  const country = useHolidayCountry()
  const currency = useCurrency()
  const now = useNow()
  const [shown, setShown] = useState(readShown)
  const daysOff = useMemo(() => daysOffOf(holidays, country), [holidays, country])
  const r = paySummary({ pay, settings: { busyPeriods, workHours }, events, daysOff, now })
  const lng = i18n.resolvedLanguage ?? 'zh-TW'
  const money = (n: number) => (shown ? formatCurrency(Math.floor(n * 100) / 100, currency, lng) : MASK)
  const scheduled = needsSchedule(pay)

  const toggle = () => {
    const next = !shown
    setShown(next)
    try {
      localStorage.setItem(SHOWN_KEY, next ? '1' : '0')
    } catch {
      // 不能寫入時只在這次有效
    }
  }

  return (
    <section data-today-pay className={className}>
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className={title}>
          <Icon name="finance" className="text-sage" />
          {t('pay.title')}
        </h2>
        <button type="button" className={link} aria-pressed={shown} onClick={toggle}>
          {shown ? t('pay.hide') : t('pay.show')}
        </button>
      </div>
      <p data-pay-amount className="text-[length:calc(30px*var(--fs))] leading-tight font-extrabold break-all tabular-nums">
        {money(r.earned)}
      </p>
      {r.scheduled ? (
        <>
          <p className={`mt-1 ${small}`}>{!scheduled ? t('pay.accruing') : r.working ? t('pay.working') : t('pay.resting')}</p>
          <div aria-hidden className="mt-3 h-1.5 overflow-hidden rounded-full bg-sage-light">
            <div className="h-full rounded-full bg-sage" style={{ width: `${Math.round(r.progress * 1000) / 10}%` }} />
          </div>
          <p className={`mt-2 ${small}`}>
            {pay.type === 'hourly' ? t('pay.hoursDone', { done: hours(r.doneMinutes), total: hours(r.totalMinutes) }) : t('pay.ofSalary', { percent: Math.floor(r.progress * 100) })}
          </p>
          <p className={small}>{t('pay.expected', { amount: money(r.expected) })}</p>
        </>
      ) : (
        <p data-pay-empty className={`mt-2 ${small}`}>
          {pay.source === 'events' ? t('pay.noShifts') : t('pay.noPeriods')}
        </p>
      )}
      <div className="mt-3 flex items-end justify-between gap-3">
        <p className={small}>{t('pay.note')}</p>
        <Link to="/settings#pay" className={`shrink-0 ${link}`}>
          {t('pay.edit')}
        </Link>
      </div>
    </section>
  )
}

/** 今天頁「寶寶月齡」：沒有填寶寶時不顯示 */
export function BabyCard({ todayISO, className }: { todayISO: string; className: string }) {
  const { t } = useTranslation()
  const babies = useAppStore((s) => s.settings.babies)
  const rows = (babies ?? []).flatMap((b: Baby) => {
    const age = babyAge(b.birth, todayISO)
    return age ? [{ baby: b, age }] : []
  })
  if (rows.length === 0) return null

  return (
    <section data-today-baby className={className}>
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className={title}>
          <Icon name="celebrate" className="text-sage" />
          {t('baby.title')}
        </h2>
        <Link to="/settings#baby" className={link}>
          {t('pay.edit')}
        </Link>
      </div>
      <ul className="grid gap-2.5">
        {rows.map(({ baby, age }) => (
          <li key={baby.id} className="rounded-xl border border-line bg-surface px-3.5 py-2.5">
            <strong className="block text-[length:calc(13px*var(--fs))] font-semibold break-words text-muted">{baby.name || t('baby.unnamed')}</strong>
            <span data-baby-age className="block text-[length:calc(18px*var(--fs))] font-bold tabular-nums">
              {age.days ? t('baby.age', { months: age.months, days: age.days }) : t('baby.ageExact', { months: age.months })}
            </span>
            <small className={`block ${small}`}>{age.birthday ? t('baby.birthday') : t('baby.toBirthday', { days: age.toBirthday })}</small>
          </li>
        ))}
      </ul>
    </section>
  )
}
