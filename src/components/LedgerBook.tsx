import { Icon } from './AcaciaIcons'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ledgerYears } from '../core/archive'
import { EXPENSE_STYLE, expenseCurrency, summarize } from '../core/expenses'
import { formatMoney } from '../core/format'
import { DEFAULT_CURRENCY, type Archive, type Expense } from '../core/schema'
import { mergeTotals } from '../core/totals'
import { TotalsText } from './TotalsText'
import { Button } from './Button'
import { useThemedColors } from '../theme/useThemedColors'
import { scrollBehavior } from '../core/motion'

/** 年度記帳本：依年份切換，底下列出每個已結算週期的總額、分類與明細 */
export function LedgerBook({ archives, lng, currency = DEFAULT_CURRENCY, currentStart, onRestore, focusId }: { archives: Archive[]; lng: string; currency?: string; currentStart: string; onRestore: (start: string) => void; focusId?: string | null }) {
  const { t } = useTranslation()
  const years = ledgerYears(archives)
  const [picked, setPicked] = useState<string | null>(null)
  const target = focusId ? archives.find((a) => a.expenses.some((e) => e.id === focusId)) : undefined
  const targetYear = target?.start.slice(0, 4)
  const active = years.find((y) => y.year === (targetYear ?? picked)) ?? years[0]
  const root = useRef<HTMLElement>(null)

  // 從搜尋結果跳進來：展開那一期、捲到那一筆
  useEffect(() => {
    if (!focusId) return
    const row = root.current?.querySelector<HTMLElement>(`[data-expense="${CSS.escape(focusId)}"]`)
    const details = row?.closest('details')
    if (details) details.open = true
    row?.scrollIntoView?.({ block: 'center', behavior: scrollBehavior() })
  }, [focusId, active?.year])

  const catLabel = (e: Pick<Expense, 'cat' | 'customCat'>) => (e.cat === 'other' && e.customCat ? e.customCat : t(`expenseCat.${e.cat}`))
  const keyLabel = (k: string) => (k.startsWith('custom:') ? k.slice(7) : t(`expenseCat.${k}`))
  // 每一筆用自己的幣別；舊資料沒有幣別時用預設貨幣（跟以前顯示的一樣）
  const money = (n: number, cur: string) => formatMoney(n, lng, cur)
  const tc = useThemedColors()
  const yearTotals = active ? mergeTotals(active.periods.map((p) => summarize(p.expenses, p, currency).totals), currency) : []

  return (
    <section ref={root} className="mt-4 rounded-(--radius-card) bg-paper p-5 shadow-card" aria-labelledby="ledger-title">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 id="ledger-title" className="font-bold">
          {t('shopping.ledger.title')}
        </h2>
        {years.length > 0 && (
          <div role="group" aria-label={t('shopping.ledger.year')} className="flex flex-wrap rounded-full bg-oat p-0.5">
            {years.map((y) => (
              <button
                key={y.year}
                type="button"
                aria-pressed={active?.year === y.year}
                onClick={() => setPicked(y.year)}
                className={`rounded-full px-3 py-1 text-xs font-bold transition ${active?.year === y.year ? 'bg-paper text-sage-dark shadow-soft' : 'text-muted hover:text-ink'}`}
              >
                {y.year}
              </button>
            ))}
          </div>
        )}
      </div>

      {!active ? (
        <p className="py-4 text-center text-muted">{t('shopping.ledger.empty')}</p>
      ) : (
        <>
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="text-sm font-bold">{t('shopping.ledger.yearBook', { year: active.year })}</h3>
            <span className="text-xs text-muted">
              {t('shopping.ledger.yearSummary', { periods: active.periods.length })}{' '}
              <b className="inline-flex flex-wrap gap-x-1 text-ink">
                <TotalsText totals={yearTotals} money={money} fallback={currency} />
              </b>
            </span>
          </div>
          <ul className="grid gap-2.5">
            {active.periods.map((p) => {
              const { totals, byCategory } = summarize(p.expenses, p, currency)
              return (
                <li key={p.start} className="rounded-xl border border-line">
                  <details>
                    <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-2 p-3">
                      <span className="text-[length:calc(13px*var(--fs))] font-bold">{t('shopping.ledger.range', { start: p.start, end: p.end })}</span>
                      <span className="flex items-center gap-3 text-xs text-muted">
                        {t('shopping.count', { count: p.expenses.length })}
                        <b className="inline-flex flex-wrap gap-x-1 text-sm text-ink">
                          <TotalsText totals={totals} money={money} fallback={currency} />
                        </b>
                      </span>
                    </summary>
                    <div className="border-t border-line p-3">
                      <div className="mb-3 flex flex-wrap gap-2">
                        {byCategory.map(([k, v]) => (
                          <span key={k} className="rounded-full border border-line bg-[color:var(--hc-bg-f9fbf9)] px-3 py-1.5 text-[length:calc(11px*var(--fs))] font-semibold text-[color:var(--hc-text-55645d)]">
                            {keyLabel(k)}:{' '}
                            <span className="inline-flex flex-wrap gap-x-1">
                              <TotalsText totals={v} money={money} fallback={currency} />
                            </span>
                          </span>
                        ))}
                      </div>
                      <ul className="grid gap-1.5">
                        {[...p.expenses]
                          .sort((a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time))
                          .map((e) => (
                            <li key={e.id} data-expense={e.id} className={`flex items-center justify-between gap-3 rounded-lg px-2 py-1.5 text-[length:calc(13px*var(--fs))] ${e.id === focusId ? 'ring-2 ring-sage' : ''}`} style={(({ bg, text }) => ({ background: bg, color: text }))(tc.card(e.bgColor && e.bgColor !== '#ffffff' ? e.bgColor : EXPENSE_STYLE[e.cat].bg, e.titleColor && e.titleColor !== '#263633' ? e.titleColor : EXPENSE_STYLE[e.cat].fg))}>
                              <span className="min-w-0">
                                <strong>{e.title}</strong>
                                <small className="block text-[length:calc(11px*var(--fs))] opacity-80">
                                  {e.date} · <Icon name={EXPENSE_STYLE[e.cat].icon} className="size-[1.5em]" /> {catLabel(e)}
                                  {e.unitPrice != null && ` · ${e.quantity ?? 1} × ${money(e.unitPrice, expenseCurrency(e, currency))}`}
                                </small>
                              </span>
                              <span className="shrink-0 font-bold">{money(e.amt, expenseCurrency(e, currency))}</span>
                            </li>
                          ))}
                      </ul>
                      {p.start === currentStart && (
                        <Button variant="ghost" className="mt-3" onClick={() => onRestore(p.start)}>
                          {t('shopping.ledger.restore')}
                        </Button>
                      )}
                    </div>
                  </details>
                </li>
              )
            })}
          </ul>
        </>
      )}
    </section>
  )
}
