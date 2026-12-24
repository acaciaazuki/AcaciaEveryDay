import { Icon } from './AcaciaIcons'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { ledgerYears } from '../core/archive'
import { EXPENSE_STYLE, expenseCurrency, summarize } from '../core/expenses'
import { formatMoney } from '../core/format'
import { DEFAULT_CURRENCY, type Archive, type Expense } from '../core/schema'
import { mergeTotals } from '../core/totals'
import { TotalsText } from './TotalsText'
import { LastViewedChip } from './LastViewedChip'
import { useLastViewed } from '../store/useLastViewed'
import { Button } from './Button'
import { useThemedColors } from '../theme/useThemedColors'
import { scrollBehavior } from '../core/motion'

/** 年度記帳簿：依年份切換、支援關鍵字跨期搜尋，底下列出每個已結算週期的總額、分類與可點擊修改的明細 */
export function LedgerBook({
  archives,
  lng,
  currency = DEFAULT_CURRENCY,
  currentStart,
  onRestore,
  onEditExpense,
  focusId,
  action,
}: {
  archives: Archive[]
  lng: string
  currency?: string
  currentStart: string
  onRestore: (start: string) => void
  /** ids：點的那一筆所在清單的順序（搜尋時只含符合的），讓編輯框可以換上一筆、下一筆 */
  onEditExpense?: (periodStart: string, expense: Expense, ids: string[]) => void
  focusId?: string | null
  /** 標題旁的按鈕（購物頁放「歸檔本期」：放在年度記帳簿這裡，不會跟預算設定擠在一起誤按） */
  action?: ReactNode
}) {
  const { t } = useTranslation()
  const years = ledgerYears(archives)
  const [picked, setPicked] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const target = focusId ? archives.find((a) => a.expenses.some((e) => e.id === focusId)) : undefined
  const targetYear = target?.start.slice(0, 4)
  const active = years.find((y) => y.year === (targetYear ?? picked)) ?? years[0]
  const root = useRef<HTMLElement>(null)

  // 從搜尋結果或補記上期帳跳進來：展開那一期、捲到那一筆
  useEffect(() => {
    if (!focusId) return
    const row = root.current?.querySelector<HTMLElement>(`[data-expense="${CSS.escape(focusId)}"]`)
    const details = row?.closest('details')
    if (details) details.open = true
    row?.scrollIntoView?.({ block: 'center', behavior: scrollBehavior() })
  }, [focusId, active?.year, archives])

  const catLabel = (e: Pick<Expense, 'cat' | 'customCat'>) => (e.cat === 'other' && e.customCat ? e.customCat : t(`expenseCat.${e.cat}`))
  const keyLabel = (k: string) => (k.startsWith('custom:') ? k.slice(7) : t(`expenseCat.${k}`))
  // 每一筆用自己的幣別；舊資料沒有幣別時用預設貨幣（跟以前顯示的一樣）
  const money = (n: number, cur: string) => formatMoney(n, lng, cur)
  const tc = useThemedColors()
  const lastEntries = useLastViewed((s) => s.entries)
  const lastPeriod = useLastViewed((s) => s.period)
  const markPeriod = useLastViewed((s) => s.markPeriod)

  const searchTokens = query
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
  const isSearching = searchTokens.length > 0

  const displayedPeriods: Archive[] = !isSearching
    ? (active?.periods ?? [])
    : archives.flatMap((a) => {
        const matched = a.expenses.filter((e) => {
          const hay = `${e.title} ${e.store} ${catLabel(e)} ${e.note ?? ''} ${e.date}`.toLowerCase()
          return searchTokens.every((tk) => hay.includes(tk))
        })
        return matched.length > 0 ? [{ ...a, expenses: matched }] : []
      })

  const yearTotals = active ? mergeTotals(active.periods.map((p) => summarize(p.expenses, p, currency).totals), currency) : []
  const searchTotals = isSearching ? mergeTotals(displayedPeriods.map((p) => summarize(p.expenses, p, currency).totals), currency) : []

  return (
    <section ref={root} className="mt-4 rounded-(--radius-card) bg-paper p-5 shadow-card" aria-labelledby="ledger-title">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5">
          <h2 id="ledger-title" className="font-bold">
            {t('shopping.ledger.title')}
          </h2>
          {action}
        </div>
        {archives.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-1.5 rounded-full border border-line bg-field px-3 py-1 text-xs focus-within:border-sage">
              <Icon name="search" className="size-[1.3em] text-muted" />
              <input
                type="search"
                data-testid="ledger-search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t('shopping.ledger.searchPlaceholder')}
                aria-label={t('shopping.ledger.searchPlaceholder')}
                className="w-40 bg-transparent text-xs outline-none sm:w-52"
              />
            </label>
            {!isSearching && years.length > 0 && (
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
        )}
      </div>

      {!active ? (
        <p className="font-wenkai py-4 text-center text-muted">{t('shopping.ledger.empty')}</p>
      ) : isSearching && displayedPeriods.length === 0 ? (
        <p className="py-4 text-center text-muted">{t('shopping.ledger.searchEmpty')}</p>
      ) : (
        <>
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="text-sm font-bold">
              {isSearching
                ? t('shopping.ledger.searchResultTitle', { count: displayedPeriods.reduce((n, p) => n + p.expenses.length, 0) })
                : t('shopping.ledger.yearBook', { year: active.year })}
            </h3>
            <span className="text-xs text-muted">
              {!isSearching && `${t('shopping.ledger.yearSummary', { periods: active.periods.length })} `}
              <b className="inline-flex flex-wrap gap-x-1 text-ink">
                <TotalsText totals={isSearching ? searchTotals : yearTotals} money={money} fallback={currency} />
              </b>
            </span>
          </div>
          <ul className="grid gap-2.5">
            {displayedPeriods.map((p, pi) => {
              const { totals, byCategory } = summarize(p.expenses, p, currency)
              const openByFocus = Boolean(focusId && p.expenses.some((e) => e.id === focusId))
              const rows = [...p.expenses].sort((a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time))
              const ids = rows.map((e) => e.id)
              // 這一期剛剛看到第幾筆；搜尋時編號是搜尋結果的順序，所以不顯示「看到第幾筆」
              const lastNo = ids.indexOf(lastEntries[p.start] ?? '') + 1
              const isLastPeriod = !isSearching && p.start === lastPeriod
              // 外框只留一個：點過別筆之後，搜尋跳來的那一筆就不再標
              const marked = lastNo > 0 ? ids[lastNo - 1] : focusId
              return (
                <li key={p.start} data-ledger-period={p.start} className={`rounded-xl border ${isLastPeriod ? 'border-sage ring-1 ring-sage' : 'border-line'}`}>
                  <details open={isSearching || openByFocus || undefined}>
                    <summary onClick={() => markPeriod(p.start)} className="flex cursor-pointer flex-wrap items-center justify-between gap-2 p-3">
                      <span className="flex flex-wrap items-center gap-2 text-[length:calc(13px*var(--fs))] font-bold">
                        <span aria-hidden data-period-no className={`min-w-[1.5em] text-right font-semibold tabular-nums ${isLastPeriod ? 'text-sage-dark' : 'text-muted'}`}>
                          {pi + 1}
                        </span>
                        <span>{t('shopping.ledger.range', { start: p.start, end: p.end })}</span>
                        {!isSearching && lastNo > 0 ? (
                          <LastViewedChip>{t('shopping.seen.at', { n: lastNo })}</LastViewedChip>
                        ) : (
                          isLastPeriod && <LastViewedChip>{t('shopping.seen.here')}</LastViewedChip>
                        )}
                      </span>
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
                        {rows.map((e, i) => {
                            const last = lastNo === i + 1
                            const rowColors = tc.picked(e.bgColor, e.titleColor) ?? tc.card(EXPENSE_STYLE[e.cat].bg, EXPENSE_STYLE[e.cat].fg)
                            const content = (
                              <>
                                <span aria-hidden data-row-no className={`min-w-[1.5em] shrink-0 text-right text-[length:calc(11px*var(--fs))] tabular-nums ${last ? 'font-bold' : 'opacity-80'}`}>
                                  {i + 1}
                                </span>
                                <span className="min-w-0 flex-1">
                                  <strong>{e.title}</strong>
                                  {last && <LastViewedChip className="ml-2">{t('shopping.seen.here')}</LastViewedChip>}
                                  <small className="block text-[length:calc(11px*var(--fs))] opacity-80">
                                    {e.date} · <Icon name={EXPENSE_STYLE[e.cat].icon} className="size-[1.5em]" /> {catLabel(e)}
                                    {e.unitPrice != null && (e.quantity ?? 1) !== 1 && ` · ${e.quantity} × ${money(e.unitPrice, expenseCurrency(e, currency))}`}
                                    {e.payment && ` · ${e.payment}`}
                                    {e.store && ` · ${e.store}`}
                                    {e.note && ` · ${e.note}`}
                                    {e.owedBy?.trim() && ` · ${t(e.owedSettled ? 'shopping.owed.settled' : 'shopping.owed.pending', { who: e.owedBy.trim() })}`}
                                  </small>
                                </span>
                                <span className="shrink-0 font-bold">{money(e.amt, expenseCurrency(e, currency))}</span>
                              </>
                            )
                            return (
                              <li
                                key={e.id}
                                data-expense={e.id}
                                className={`rounded-lg text-[length:calc(13px*var(--fs))] ${e.id === marked ? 'ring-2 ring-sage' : ''}`}
                                {...tc.pickedAttr(e.bgColor, e.titleColor)}
                                style={{ background: rowColors.bg, color: rowColors.text }}
                              >
                                {onEditExpense ? (
                                  <button
                                    type="button"
                                    data-open-expense
                                    onClick={() => onEditExpense(p.start, e, ids)}
                                    className="flex w-full items-center justify-between gap-3 rounded-lg px-2 py-1.5 text-left transition hover:opacity-90"
                                  >
                                    {content}
                                  </button>
                                ) : (
                                  <div className="flex items-center justify-between gap-3 px-2 py-1.5">{content}</div>
                                )}
                              </li>
                            )
                          })}
                      </ul>
                      {p.start === currentStart && !isSearching && (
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
