import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Icon } from '../components/AcaciaIcons'
import { LicensesLink } from '../components/LicensesLink'
import { PageHead } from '../components/PageHead'
import { PrivacyLink } from '../components/PrivacyLink'
import { TotalsText } from '../components/TotalsText'
import { toLocalISO } from '../core/date'
import { billingPeriod, summarize } from '../core/expenses'
import { formatMoney } from '../core/format'
import { needsAttention } from '../core/inventory'
import { upcoming } from '../core/subscriptions'
import { useCurrency } from '../hooks/useCurrency'
import { useCycleStartDay } from '../hooks/useCycleStartDay'
import { useNavOrder } from '../hooks/useNavOrder'
import { useNow } from '../hooks/useNow'
import { useAppStore } from '../store/useAppStore'

/** 訂閱卡片看幾天內的扣款 */
const SUB_SOON_DAYS = 7

/**
 * 「生活」頁：把購物記帳、庫存補給、最愛地點、防遺漏提醒、訂閱續費收在同一頁，
 * 每個功能一張入口卡，附一行目前狀況（依使用者在側邊欄排的順序）。
 * 手機底部導覽只留「今天、行事曆、緩緩、生活」四格，這些功能和設定都從這裡進入。
 */
export function LifePage() {
  const { t, i18n } = useTranslation()
  const items = useNavOrder('collect')
  const lng = i18n.resolvedLanguage ?? 'zh-TW'
  const now = useNow()
  const todayISO = toLocalISO(now)
  const currency = useCurrency()
  const cycleDay = useCycleStartDay()
  const shopping = useAppStore((s) => s.shopping)
  const inventory = useAppStore((s) => s.inventory)
  const places = useAppStore((s) => s.places.length)
  const reminders = useAppStore((s) => s.reminders.length)
  const subs = useAppStore((s) => s.subscriptions)

  const summary = (key: string): { text: ReactNode; alert?: number } => {
    switch (key) {
      case 'shopping': {
        const { totals } = summarize(shopping, billingPeriod(now, cycleDay), currency)
        if (totals.length === 0) return { text: t('life.shoppingNone') }
        return {
          text: (
            <>
              {t('life.shoppingPeriod')} <TotalsText totals={totals} money={(n, cur) => formatMoney(n, lng, cur)} fallback={currency} />
            </>
          ),
        }
      }
      case 'inventory': {
        if (inventory.length === 0) return { text: t('life.invNone') }
        const n = inventory.filter((x) => needsAttention(x, todayISO)).length
        return n > 0 ? { text: t('life.invAttention', { count: n }), alert: n } : { text: t('life.invOk') }
      }
      case 'places':
        return { text: places > 0 ? t('life.places', { count: places }) : t('life.placesNone') }
      case 'reminders':
        return { text: reminders > 0 ? t('life.reminders', { count: reminders }) : t('life.remindersNone') }
      case 'subscriptions': {
        const active = subs.filter((s) => s.status === 'active').length
        if (active === 0) return { text: t('life.subsNone') }
        const soon = upcoming(subs, todayISO, SUB_SOON_DAYS).length
        return { text: soon > 0 ? t('life.subsSoon', { count: soon, days: SUB_SOON_DAYS }) : t('life.subsActive', { count: active }) }
      }
      default:
        return { text: '' }
    }
  }

  return (
    <div data-life-page className="mx-auto w-full max-w-[960px]">
      <PageHead title={t('nav.life')} />
      <p className="font-wenkai mb-5 text-[length:calc(14px*var(--fs))] text-muted">{t('life.intro')}</p>
      <ul className="grid grid-cols-2 gap-3 min-[681px]:gap-4 min-[1001px]:grid-cols-3">
        {items.map((n) => {
          const { text, alert } = summary(n.key)
          return (
            <li key={n.key}>
              <Link
                to={n.to}
                data-life-card={n.key}
                className="flex h-full flex-col gap-1.5 rounded-(--radius-card) border border-line bg-paper px-4 py-4 shadow-card transition hover:-translate-y-px hover:border-sage min-[681px]:px-5"
              >
                <span className="flex items-start justify-between gap-2">
                  <Icon name={n.ico} className="size-[2.2em]" />
                  {alert ? (
                    <span className="rounded-full bg-[color:var(--hc-bg-ffe6d1)] px-2 py-0.5 text-[length:calc(10px*var(--fs))] font-bold text-[color:var(--hc-text-b4532a)]">
                      {alert}
                    </span>
                  ) : null}
                </span>
                <strong className="text-[length:calc(15px*var(--fs))] font-bold text-ink">{t(`nav.${n.key}`)}</strong>
                <span data-life-summary className="text-[length:calc(12.5px*var(--fs))] text-muted tabular-nums">
                  {text}
                </span>
              </Link>
            </li>
          )
        })}
      </ul>

      <h2 className="mt-8 mb-2 px-1 text-[length:calc(11px*var(--fs))] font-bold tracking-[1.5px] text-[color:var(--hc-text-a4afaa)]">{t('life.other')}</h2>
      <Link
        to="/settings"
        data-life-card="settings"
        className="flex items-center gap-3 rounded-(--radius-card) border border-line bg-paper px-4 py-3.5 shadow-card transition hover:border-sage min-[681px]:px-5"
      >
        <Icon name="settings" className="size-[1.9em]" />
        <span className="flex-1 text-[length:calc(14px*var(--fs))] font-semibold text-ink">{t('nav.settings')}</span>
        <span aria-hidden className="text-muted">›</span>
      </Link>
      <div className="mt-4 flex flex-wrap gap-x-3 px-1">
        <PrivacyLink />
        <LicensesLink />
      </div>
    </div>
  )
}
