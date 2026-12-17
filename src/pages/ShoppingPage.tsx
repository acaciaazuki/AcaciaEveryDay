import { Icon } from '../components/AcaciaIcons'
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '../components/Button'
import { CardColorPicker } from '../components/CardColorPicker'
import { Dialog } from '../components/Dialog'
import { Field } from '../components/Field'
import { TimeField } from '../components/TimeField'
import { CurrencyPicker } from '../components/CurrencyPicker'
import { IconSelect } from '../components/IconSelect'
import { LedgerBook } from '../components/LedgerBook'
import { AddModeTabs, MultiDayExpenseDialog, PaymentField, type AddExpenseCarry, type AddExpenseMode } from '../components/MultiDayExpenseDialog'
import { lastExpenseInput } from '../core/multiDayExpenses'
import { PageHead } from '../components/PageHead'
import { RecurringFormDialog, RecurringImportDialog, RecurringManageDialog, type RecurringCreated } from '../components/RecurringDialogs'
import { Toast } from '../components/Toast'
import { TotalsText } from '../components/TotalsText'
import { EXPENSE_CATEGORIES } from '../core/categories'
import { periodOf, splitUpcoming } from '../core/archive'
import { toLocalISO } from '../core/date'
import { BudgetButton } from '../components/BudgetPicker'
import { CycleDayButton } from '../components/CycleDayPicker'
import { useCycleStartDay } from '../hooks/useCycleStartDay'
import { billingPeriod, categoryKey, expenseCardColors, expenseCurrency, formatQty, lineTotal, EXPENSE_STYLE, summarize, type BillingPeriod } from '../core/expenses'
import { currencyOptions, currencySymbol, CUSTOM_CURRENCY, formatMoney } from '../core/format'
import { useCurrency } from '../hooks/useCurrency'
import type { Expense, Recurring } from '../core/schema'
import type { StockChange } from '../core/inventory'
import { formatTime, nowHHMM } from '../core/time'
import { useNow } from '../hooks/useNow'
import { useOpenFromUrl } from '../hooks/useOpenFromUrl'
import { monthlyBudgetOf, useAppStore } from '../store/useAppStore'
import { CARD_FRAME, CARD_GRID } from '../components/cardGrid'
import { useThemedColors } from '../theme/useThemedColors'

type Draft = Omit<Expense, 'id' | 'done'>
/** 固定支出的彈窗：範本清單兼批次帶入、批次管理、編輯範本（存檔後回到固定支出清單） */
type RecurringView = 'import' | 'manage' | { edit: Recurring }
type EditingTarget =
  | 'new'
  | { kind: 'live'; expense: Expense; focusAmount?: boolean }
  | { kind: 'archived'; periodStart: string; expense: Expense }

export function ShoppingPage() {
  const { t, i18n } = useTranslation()
  const tc = useThemedColors()
  const shopping = useAppStore((s) => s.shopping)
  const toggleExpense = useAppStore((s) => s.toggleExpense)
  const archives = useAppStore((s) => s.archives)
  const archiveShopping = useAppStore((s) => s.archiveShopping)
  const removeExpenses = useAppStore((s) => s.removeExpenses)
  const restoreArchive = useAppStore((s) => s.restoreArchive)
  const [editing, setEditing] = useState<EditingTarget | null>(null)
  const [confirmArchive, setConfirmArchive] = useState(false)
  const [focusId, setFocusId] = useState<string | null>(null)
  const [recView, setRecView] = useState<RecurringView | null>(null)
  const [toast, setToast] = useState<{ message: string; action?: { label: string; onClick: () => void } } | null>(null)
  const showMsg = useCallback((message: string, action?: { label: string; onClick: () => void }) => setToast({ message, ...(action && { action }) }), [])
  const clearToast = useCallback(() => setToast(null), [])
  // 新增記帳的方式：單筆、多日、固定週期（固定支出範本，存檔時一併帶入第一批）；三個分頁可以隨時互相切換，切換時帶著已填的名稱與分類
  const [addMode, setAddMode] = useState<AddExpenseMode>('single')
  const [carry, setCarry] = useState<AddExpenseCarry | undefined>(undefined)
  const openNew = (mode: AddExpenseMode = 'single') => {
    setAddMode(mode)
    setCarry(undefined)
    setEditing('new')
  }
  const switchAddMode = (mode: AddExpenseMode, next: AddExpenseCarry) => {
    setCarry(next)
    setAddMode(mode)
  }
  // 固定支出帶入後的提示；新增範本時沒有帶入（或都已加入）就只說範本已儲存
  const importedMessage = (count: number, completed: string[], later: number) =>
    [later > 0 ? t('recurring.importedLater', { count, later }) : t('recurring.imported', { count }), ...completed.map((name) => t('recurring.completed', { name }))].join(' ')
  const recurringCreatedMessage = (c: RecurringCreated) => (c.count > 0 ? importedMessage(c.count, c.completed, c.later) : t('recurring.saved', { name: c.name }))
  const openLive = useCallback((expense: Expense) => setEditing({ kind: 'live', expense }), [])
  useOpenFromUrl(shopping, openLive)
  // 搜尋結果是固定支出範本時，直接打開那個範本的編輯框
  const recurring = useAppStore((s) => s.recurring)
  const openRecurring = useCallback((r: Recurring) => setRecView({ edit: r }), [])
  useOpenFromUrl(recurring, openRecurring, 'recurring')
  // 搜尋結果若是已歸檔的記帳，不開編輯框，改成在年度記帳本裡展開並標出那一筆
  const archived = useMemo(() => archives.flatMap((a) => a.expenses), [archives])
  useOpenFromUrl(archived, (e) => setFocusId(e.id))
  const lng = i18n.resolvedLanguage ?? 'zh-TW'
  const currency = useCurrency()
  // 每一筆用自己的幣別顯示；舊資料沒有幣別時用預設貨幣（跟以前一樣）
  const money = (n: number, cur: string) => formatMoney(n, lng, cur)

  const now = useNow()
  // 本期：依設定的每月結算起始日（預設 10 日）
  const cycleDay = useCycleStartDay()
  const period = billingPeriod(now, cycleDay)
  const todayISO = toLocalISO(now)
  // 週期結束後，上一期的記帳自動收進年度記帳本（沒有要歸檔的就什麼都不做）
  useEffect(() => {
    archiveShopping('ended', todayISO)
  }, [shopping, todayISO, archiveShopping])
  const inPeriod = shopping.filter((e) => e.date >= period.start && e.date <= period.end).length
  // 記帳清單只放本期（批次加入的之後各期先收在清單下方，到了那一期才出現）
  const { visible, upcoming } = splitUpcoming(shopping, period)
  const upcomingCount = upcoming.reduce((n, g) => n + g.expenses.length, 0)
  const [showUpcoming, setShowUpcoming] = useState(false)
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'done'>('all')
  const [catFilter, setCatFilter] = useState<string | null>(null)
  const hasBatch = shopping.some((e) => e.recurringId)
  const settings = useAppStore((s) => s.settings)
  const monthlyBudget = monthlyBudgetOf(settings)
  const showBudget = monthlyBudget > 0
  const onlyPaid = Boolean(settings.budgetOnlyPaid)
  // 不同幣別分開小計、不相加；預算只跟預設貨幣的合計比較
  const { total, paidTotal, totals, paidTotals, pendingTotals, byCategory } = summarize(shopping, period, currency)
  const budgetUsed = onlyPaid ? paidTotal : total
  const hasForeign = totals.some(([c]) => c !== currency)
  const percent = showBudget ? Math.min((budgetUsed / monthlyBudget) * 100, 100) : 0
  const over = showBudget && budgetUsed > monthlyBudget
  const hasSplit = paidTotals.length > 0 && pendingTotals.length > 0
  const catLabel = (e: Pick<Expense, 'cat' | 'customCat'>) => (e.cat === 'other' && e.customCat ? e.customCat : t(`expenseCat.${e.cat}`))
  const keyLabel = (k: string) => (k.startsWith('custom:') ? k.slice(7) : t(`expenseCat.${k}`))
  // 若目前選取的分類已不在本期小計裡，自動恢復為不限分類
  const activeCatFilter = catFilter && byCategory.some(([k]) => k === catFilter) ? catFilter : null
  const filteredVisible = visible.filter(
    (s) =>
      (statusFilter === 'all' ? true : statusFilter === 'done' ? s.done : !s.done) &&
      (activeCatFilter === null || categoryKey(s) === activeCatFilter),
  )

  return (
    <>
      {/*
        頂部同一行：[標題] [本期記帳] [預算進度] …… [固定支出] [＋ 新增記帳]
        1280px 以上同一行垂直置中；較窄時本期記帳與預算移到第二行，寬度不夠再各自折行。
      */}
      <PageHead
        title={t('shopping.title')}
        asideFill
        aside={
          <div className="flex flex-wrap items-stretch gap-3">
            {/* 本期記帳：週期、總額、分類小計 */}
            <section aria-labelledby="shopping-period" className="flex min-w-0 flex-[1_1_280px] flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl border border-line bg-paper px-4 py-2.5 shadow-soft">
              <div className="shrink-0">
                <div className="flex items-center gap-1">
                  <h2 id="shopping-period" className="text-[length:calc(11px*var(--fs))] font-bold whitespace-nowrap text-[color:var(--hc-text-78867f)]">
                    {t('shopping.period', { start: period.start.slice(5).replace('-', '/'), end: period.end.slice(5).replace('-', '/') })}
                  </h2>
                  <CycleDayButton />
                </div>
                <p className={`mt-0.5 flex flex-wrap items-baseline gap-x-1 text-[length:calc(20px*var(--fs))] leading-tight font-extrabold tracking-tight tabular-nums ${over ? 'text-[color:var(--hc-text-ef4444)]' : ''}`} data-testid="period-total">
                  <TotalsText totals={totals} money={money} fallback={currency} />
                </p>
                {hasSplit && (
                  <p data-testid="period-split" className="mt-1 flex flex-wrap items-center gap-x-1.5 text-[length:calc(10.5px*var(--fs))] font-medium text-muted tabular-nums">
                    <span>
                      {t('shopping.split.paid')}{' '}
                      <TotalsText totals={paidTotals} money={money} fallback={currency} />
                    </span>
                    <span aria-hidden>·</span>
                    <span>
                      {t('shopping.split.pending')}{' '}
                      <TotalsText totals={pendingTotals} money={money} fallback={currency} />
                    </span>
                  </p>
                )}
              </div>
              {/* 1280px 以上跟標題同一行：分類小計維持單行、可左右捲動，卡片不會被撐高；較窄時有整行可用，照常折行；點選可篩選該分類 */}
              {byCategory.length > 0 && (
                <ul aria-label={t('shopping.byCategory')} className="flex min-w-0 flex-1 flex-wrap gap-1.5 min-[1280px]:flex-nowrap min-[1280px]:overflow-x-auto min-[1280px]:[scrollbar-width:none] min-[1280px]:pr-4 min-[1280px]:[mask-image:linear-gradient(to_right,#000_calc(100%-24px),transparent)]">
                  {byCategory.map(([k, v]) => {
                    const selected = activeCatFilter === k
                    return (
                      <li key={k}>
                        <button
                          type="button"
                          aria-pressed={selected}
                          onClick={() => setCatFilter((prev) => (prev === k ? null : k))}
                          className={`rounded-full border px-2.5 py-1 text-[length:calc(11px*var(--fs))] font-semibold whitespace-nowrap transition ${
                            selected
                              ? 'border-sage bg-sage-light text-selected ring-1 ring-sage/25'
                              : 'border-line bg-[color:var(--hc-bg-f9f8f4)] text-[color:var(--hc-text-55645d)] hover:border-sage'
                          }`}
                        >
                          {keyLabel(k)}:{' '}
                          <span className="inline-flex flex-wrap gap-x-1">
                            <TotalsText totals={v} money={money} fallback={currency} />
                          </span>
                        </button>
                      </li>
                    )
                  })}
                </ul>
              )}
            </section>
            {/* 預算進度：百分比、進度條（使用者隱藏預算進度條時，只留設定預算的按鈕）；「歸檔本期」移到年度記帳本標題旁，避免誤按 */}
            <div className={`flex min-w-0 items-center gap-3 rounded-2xl border border-line bg-paper px-4 py-2.5 shadow-soft ${showBudget ? 'flex-[1_1_230px] min-[1280px]:flex-[0_1_250px]' : 'shrink-0'}`}>
              {showBudget ? (
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1">
                    <p className="text-[length:calc(11px*var(--fs))] whitespace-nowrap text-[color:var(--hc-text-7d8882)]">{t('shopping.budget', { percent: percent.toFixed(1) })}</p>
                    <BudgetButton />
                  </div>
                  <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-[color:var(--hc-bg-eeece6)]" role="progressbar" aria-label={t('shopping.budget', { percent: percent.toFixed(1) })} aria-valuenow={Math.round(percent)} aria-valuemin={0} aria-valuemax={100}>
                    <div className={`h-full rounded-full transition-[width] duration-500 ${over ? 'bg-[color:var(--hc-bg-ef4444)]' : 'bg-sage'}`} style={{ width: `${percent}%` }} />
                  </div>
                  {/* 還沒自己設定過預算時，說清楚百分比是跟預設值比，免得不知道 0.6% 從哪來 */}
                  {settings.monthlyBudget === undefined && (
                    <p data-budget-default-hint className="mt-1 text-[length:calc(10px*var(--fs))] leading-snug text-[color:var(--hc-text-9aa59f)]">
                      {t('shopping.budgetDefaultHint', { amount: money(monthlyBudget, currency) })}
                    </p>
                  )}
                  {hasForeign && <p className="mt-1 text-[length:calc(10px*var(--fs))] leading-snug text-[color:var(--hc-text-9aa59f)]">{t('shopping.budgetOnly', { sym: currencySymbol(currency, lng) })}</p>}
                </div>
              ) : (
                <BudgetButton pill />
              )}
            </div>
          </div>
        }
        actions={
          <>
            <Button variant="ghost" size="page" className="inline-flex items-center gap-1" onClick={() => setRecView('import')}>
              <Icon name="recurring" className="-my-1 size-[1.5em]" />
              {t('recurring.button')}
            </Button>
            <Button size="page" data-quick-add aria-keyshortcuts="n" title={t('common.quickAddShortcut')} onClick={() => openNew()}>{t('shopping.add')}</Button>
          </>
        }
      />

      <section className="rounded-(--radius-card) bg-paper p-5 shadow-card">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="font-bold">{t('shopping.list')}</h2>
            {visible.length > 0 && (
              <div role="group" aria-label={t('shopping.filter.label')} className="flex rounded-full bg-oat p-0.5">
                {(['all', 'pending', 'done'] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    aria-pressed={statusFilter === f}
                    onClick={() => setStatusFilter(f)}
                    className={`rounded-full px-2.5 py-0.5 text-xs font-bold whitespace-nowrap transition ${
                      statusFilter === f ? 'bg-paper text-sage-dark shadow-soft' : 'text-muted hover:text-ink'
                    }`}
                  >
                    {t(`shopping.filter.${f}`)}
                  </button>
                ))}
              </div>
            )}
            {activeCatFilter && (
              <button
                type="button"
                aria-label={t('shopping.filter.clearCategory')}
                onClick={() => setCatFilter(null)}
                className="inline-flex items-center gap-1 rounded-full bg-sage-light px-2.5 py-0.5 text-xs font-bold text-sage-dark hover:bg-mint"
              >
                {keyLabel(activeCatFilter)}
                <Icon name="close" className="size-[1.2em]" />
              </button>
            )}
          </div>
          <div className="flex items-center gap-3">
            {/* 有批次加入的款項時才出現：一起修改或刪除（含之後各期） */}
            {hasBatch && (
              <Button variant="ghost" className="inline-flex items-center gap-1" onClick={() => setRecView('manage')}>
                <Icon name="recurring" className="-my-1 size-[1.4em]" />
                {t('recurring.manageBatch.button')}
              </Button>
            )}
            <span className="text-xs text-muted">{t('shopping.count', { count: filteredVisible.length })}</span>
          </div>
        </div>
        {visible.length === 0 ? (
          <p className="font-wenkai py-4 text-center text-muted">{t('shopping.empty')}</p>
        ) : filteredVisible.length === 0 ? (
          <p className="py-4 text-center text-muted">{t('shopping.filter.emptyFiltered')}</p>
        ) : (
          // 跟「庫存與提醒」的用品清單共用網格：手機 1 欄、一般筆電 2 欄、寬螢幕 3 欄
          <ul className={CARD_GRID} aria-label={t('shopping.list')}>
            {filteredVisible.map((s) => {
              const st = EXPENSE_STYLE[s.cat]
              const cur = expenseCurrency(s, currency)
              const colors = expenseCardColors(s)
              // 沒金額的打勾＝購物清單買完了，變灰劃掉；有金額的已付款是帳目，只淡一點、不劃線，免得看起來像作廢
              const crossed = s.done && s.amt === 0
              return (
                <li
                  key={s.id}
                  className={`flex items-center justify-between gap-3 ${CARD_FRAME} ${crossed ? 'opacity-60 grayscale' : s.done ? 'opacity-80' : ''}`}
                  {...tc.pickedAttr(s.bgColor, s.titleColor)}
                  style={{ ...(({ bg, text }) => ({ background: bg, color: text }))((tc.picked(s.bgColor, s.titleColor) ?? tc.card(colors.bg, colors.text))), borderLeftColor: tc.fg(st.fg) }}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <button
                      type="button"
                      aria-label={s.done ? t('shopping.markUndone') : t('shopping.markDone')}
                      onClick={() => {
                        const wasUndone = !s.done
                        const wasZero = s.amt === 0 && !s.recurringId
                        // 對得到庫存用品時會自動補進（取消打勾則扣回）庫存，用提示告訴使用者；若金額仍為 0，順手附上「填寫金額」按鈕
                        const c = toggleExpense(s.id)
                        const fillAction =
                          wasUndone && wasZero
                            ? {
                                label: t('shopping.promptAmountAction'),
                                onClick: () => {
                                  const latest = useAppStore.getState().shopping.find((x) => x.id === s.id)
                                  if (latest) setEditing({ kind: 'live', expense: latest, focusAmount: true })
                                },
                              }
                            : undefined
                        if (c) {
                          const unit = c.item.unit || t('inv.defaultUnit')
                          showMsg(
                            c.qty > 0 ? t('inv.toast.restocked', { name: c.item.name, count: c.qty, unit }) : t('inv.toast.unstocked', { name: c.item.name, count: -c.qty, unit }),
                            fillAction,
                          )
                        } else if (fillAction) {
                          showMsg(t('shopping.promptAmountToast', { title: s.title }), fillAction)
                        }
                      }}
                      className={`tap-target grid size-5 shrink-0 place-items-center rounded-full border-2 text-[length:calc(10px*var(--fs))] ${s.done ? 'border-[color:var(--hc-line-888)] bg-[color:var(--hc-bg-888)] text-white' : 'border-current'}`}
                    >
                      {s.done && <Icon name="check" className="size-[1.3em]" />}
                    </button>
                    <button type="button" className="min-w-0 text-left" onClick={() => setEditing({ kind: 'live', expense: s })}>
                      <strong className={`text-sm ${crossed ? 'line-through' : ''}`}>
                        {s.title}
                      </strong>
                      <small className="mt-1 block text-[length:calc(11px*var(--fs))] opacity-80">
                        {s.store && `${s.store} · `}<Icon name={st.icon} className="size-[1.5em]" /> {catLabel(s)} · {s.date} {formatTime(s.time)}
                        {s.unitPrice != null && ` · ${formatQty(s.quantity)} × ${money(s.unitPrice, cur)}`}
                        {s.unitPrice == null && s.quantity != null && s.quantity !== 1 && ` · ${t('shopping.qtyOnly', { count: s.quantity })}`}
                        {s.recurringId && (
                          <>
                            {' · '}
                            <Icon name="recurring" className="size-[1.5em]" title={t('search.badge.recurring')} />
                          </>
                        )}
                        {s.payment && ` · ${s.payment}`}
                        {s.note && ` · ${s.note}`}
                      </small>
                    </button>
                  </div>
                  <span className="shrink-0 font-bold">{money(s.amt, cur)}</span>
                </li>
              )
            })}
          </ul>
        )}

        {upcoming.length > 0 && (
          <div data-upcoming className="mt-4 border-t border-line pt-3">
            <button
              type="button"
              aria-expanded={showUpcoming}
              aria-controls="shopping-upcoming"
              onClick={() => setShowUpcoming((v) => !v)}
              className="inline-flex items-center gap-1.5 text-sm font-bold text-muted hover:text-ink"
            >
              <span aria-hidden className={`inline-block transition-transform ${showUpcoming ? 'rotate-90' : ''}`}>
                ›
              </span>
              <Icon name="recurring" className="size-[1.4em]" />
              {t('shopping.upcoming.toggle', { count: upcomingCount })}
            </button>
            {showUpcoming && (
              <div id="shopping-upcoming" className="mt-3 grid gap-3">
                <p className="text-[length:calc(11px*var(--fs))] leading-relaxed text-muted">{t('shopping.upcoming.hint')}</p>
                {/* 每一期一張小卡：期間、該期小計，以及會出現的款項（點了可以先編輯或刪除） */}
                <div className="grid gap-3 min-[900px]:grid-cols-2 min-[1400px]:grid-cols-3">
                  {upcoming.map((g) => {
                    const label = t('shopping.upcoming.period', { start: g.period.start.slice(5).replace('-', '/'), end: g.period.end.slice(5).replace('-', '/') })
                    return (
                      <section key={g.period.start} aria-label={label} data-upcoming-period={g.period.start} className="rounded-(--radius-control) border border-line bg-field/60 px-3 py-2">
                        <div className="flex items-baseline justify-between gap-2 text-xs font-bold text-[color:var(--hc-text-55645d)]">
                          <h3 className="tabular-nums">{label}</h3>
                          <span className="inline-flex flex-wrap justify-end gap-x-1 tabular-nums">
                            <TotalsText totals={summarize(g.expenses, g.period, currency).totals} money={money} fallback={currency} />
                          </span>
                        </div>
                        <ul className="mt-1 grid">
                          {g.expenses.map((e) => (
                            <li key={e.id}>
                              <button type="button" onClick={() => setEditing({ kind: 'live', expense: e })} className="flex min-h-9 w-full items-center justify-between gap-3 rounded-md px-1 text-left text-sm hover:bg-paper">
                                <span className="min-w-0 truncate">
                                  {e.title}
                                  <small className="ml-2 text-[length:calc(11px*var(--fs))] text-muted tabular-nums">{e.date.slice(5).replace('-', '/')}</small>
                                </span>
                                <span className="shrink-0 font-semibold tabular-nums">{money(e.amt, expenseCurrency(e, currency))}</span>
                              </button>
                            </li>
                          ))}
                        </ul>
                      </section>
                    )
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      <LedgerBook
        archives={archives}
        lng={lng}
        currency={currency}
        currentStart={period.start}
        onRestore={restoreArchive}
        onEditExpense={(periodStart, expense) => setEditing({ kind: 'archived', periodStart, expense })}
        focusId={focusId}
        action={
          <Button variant="ghost" className="shrink-0 px-3! py-1! text-xs whitespace-nowrap" disabled={inPeriod === 0} title={inPeriod === 0 ? t('shopping.archive.nothing') : undefined} onClick={() => setConfirmArchive(true)}>
            {t('shopping.archive.button')}
          </Button>
        }
      />

      <Dialog open={confirmArchive} onOpenChange={setConfirmArchive} title={t('shopping.archive.confirmTitle')}>
        <p className="mb-5 text-sm text-muted">{t('shopping.archive.confirmText', { start: period.start, end: period.end, count: inPeriod, year: period.start.slice(0, 4) })}</p>
        <div className="flex gap-2">
          <Button variant="ghost" className="ml-auto" onClick={() => setConfirmArchive(false)}>
            {t('common.cancel')}
          </Button>
          <Button
            onClick={() => {
              archiveShopping('current', todayISO)
              setConfirmArchive(false)
            }}
          >
            {t('shopping.archive.confirm')}
          </Button>
        </div>
      </Dialog>

      {recView === 'import' && (
        <RecurringImportDialog
          period={period}
          todayISO={todayISO}
          onEdit={(r) => setRecView({ edit: r })}
          onAdd={() => {
            setRecView(null)
            openNew('recurring')
          }}
          onClose={() => setRecView(null)}
          onImported={(count, completed, later) =>
            count > 0 &&
            showMsg(importedMessage(count, completed, later))
          }
        />
      )}
      {recView === 'manage' && <RecurringManageDialog period={period} onClose={() => setRecView(null)} onDone={(m) => showMsg(m)} />}
      {recView && typeof recView === 'object' && <RecurringFormDialog key={recView.edit.id} item={recView.edit} onDone={() => setRecView('import')} />}
      {toast && <Toast message={toast.message} action={toast.action} duration={toast.action ? 8000 : 2600} onDone={clearToast} />}

      {editing === 'new' && addMode === 'multi' && (
        <MultiDayExpenseDialog
          carry={carry}
          onSwitchMode={switchAddMode}
          onCreated={({ ids, title, count }) =>
            showMsg(t('shopping.multi.created', { count, title }), {
              label: t('shopping.multi.undo'),
              onClick: () => {
                removeExpenses(ids)
                showMsg(t('shopping.multi.undone', { count }))
              },
            })
          }
          onClose={() => setEditing(null)}
        />
      )}
      {editing === 'new' && addMode === 'recurring' && (
        <RecurringFormDialog
          item={null}
          carry={carry}
          onSwitchMode={switchAddMode}
          onCreated={(c: RecurringCreated) => showMsg(recurringCreatedMessage(c))}
          onDone={() => setEditing(null)}
        />
      )}
      {editing && !(editing === 'new' && addMode !== 'single') && (
        <ExpenseDialog
          key={editing === 'new' ? 'new' : `${editing.kind}:${editing.expense.id}:${editing.kind === 'live' && editing.focusAmount ? 'amt' : 'std'}`}
          carry={editing === 'new' ? carry : undefined}
          onSwitchMode={editing === 'new' ? switchAddMode : undefined}
          expense={editing === 'new' ? null : editing.expense}
          archivedPeriodStart={editing !== 'new' && editing.kind === 'archived' ? editing.periodStart : undefined}
          focusAmount={editing !== 'new' && editing.kind === 'live' ? editing.focusAmount : undefined}
          currentPeriod={period}
          cycleDay={cycleDay}
          onSavedPast={(savedId, pastPeriod) => {
            setFocusId(savedId)
            showMsg(
              t('shopping.form.archivedToPastToast', {
                start: pastPeriod.start.slice(5).replace('-', '/'),
                end: pastPeriod.end.slice(5).replace('-', '/'),
              }),
            )
          }}
          onStockChange={(c) => {
            const unit = c.item.unit || t('inv.defaultUnit')
            showMsg(c.qty > 0 ? t('inv.toast.restocked', { name: c.item.name, count: c.qty, unit }) : t('inv.toast.unstocked', { name: c.item.name, count: -c.qty, unit }))
          }}
          onClose={() => setEditing(null)}
        />
      )}
    </>
  )
}

function ExpenseDialog({
  expense,
  carry,
  onSwitchMode,
  archivedPeriodStart,
  focusAmount = false,
  currentPeriod,
  cycleDay,
  onSavedPast,
  onStockChange,
  onClose,
}: {
  expense: Expense | null
  /** 從多日新增切回來時帶過來的名稱、分類等 */
  carry?: AddExpenseCarry
  /** 新增時才有：切換單筆／多日／固定週期 */
  onSwitchMode?: (mode: AddExpenseMode, carry: AddExpenseCarry) => void
  archivedPeriodStart?: string
  focusAmount?: boolean
  currentPeriod: BillingPeriod
  cycleDay: number
  onSavedPast: (id: string, period: BillingPeriod) => void
  /** 存檔時切換了已付款／待買，且連動到庫存用品時，回報庫存變動讓頁面顯示提示 */
  onStockChange: (change: StockChange) => void
  onClose: () => void
}) {
  const { t, i18n } = useTranslation()
  const defaultCurrency = useCurrency()
  const shopping = useAppStore((s) => s.shopping)
  const archives = useAppStore((s) => s.archives)
  // 選單裡除了常用幣別，也列出曾經用過的其他幣別與自訂符號，方便旅遊時連續記同一種外幣
  const options = useMemo(
    () => currencyOptions([...shopping, ...archives.flatMap((a) => a.expenses)].map((e) => e.currency ?? '')),
    [shopping, archives],
  )
  // 新增時帶入設定頁的預設貨幣；舊資料沒有幣別，也當作預設貨幣（跟原本顯示的一樣）
  const [curChoice, setCurChoice] = useState(expense ? expenseCurrency(expense, defaultCurrency) : defaultCurrency)
  const [customSym, setCustomSym] = useState('')
  const cur = curChoice === CUSTOM_CURRENCY ? customSym.trim() : curChoice
  // 輸入框旁的幣別標籤跟著這一筆選的幣別
  const sym = cur ? currencySymbol(cur, i18n.resolvedLanguage ?? 'zh-TW') : '?'
  const addExpense = useAppStore((s) => s.addExpense)
  const updateExpense = useAppStore((s) => s.updateExpense)
  const removeExpense = useAppStore((s) => s.removeExpense)
  const updateArchivedExpense = useAppStore((s) => s.updateArchivedExpense)
  const removeArchivedExpense = useAppStore((s) => s.removeArchivedExpense)
  const toggleExpense = useAppStore((s) => s.toggleExpense)
  const [draft, setDraft] = useState<Draft>(() => {
    // 新增記帳預設記在「現在」，晚上記的晚餐不會跑到中午
    if (!expense)
      return {
        title: carry?.title ?? '',
        amt: 0,
        store: '',
        cat: carry?.cat ?? 'food',
        customCat: carry?.customCat ?? '',
        date: toLocalISO(),
        time: nowHHMM(),
        bgColor: '#ffffff',
        ...(carry?.payment && { payment: carry.payment }),
        ...(carry?.note && { note: carry.note }),
      }
    const { id: _id, done: _done, ...rest } = expense
    void _id
    void _done
    return rest
  })
  // 數量、單價、總金額都用字串存，輸入時才不會被數字格式打斷
  const [qty, setQty] = useState(expense?.quantity != null ? String(expense.quantity) : '1')
  const [unit, setUnit] = useState(expense?.unitPrice != null ? String(expense.unitPrice) : '')
  const [amt, setAmt] = useState(expense ? (focusAmount && expense.amt === 0 ? '' : String(expense.amt)) : '')
  // 改數量或單價時自動算出總金額；單價是空的就不動總金額
  const onQtyUnit = (nextQty: string, nextUnit: string) => {
    setQty(nextQty)
    setUnit(nextUnit)
    const total = lineTotal(nextQty, nextUnit)
    if (total != null) setAmt(String(total))
  }
  // 已付款／待買：新增時還沒手動選過，就跟著金額自動判斷（填了金額＝已經花掉了，沒填＝當購物清單用）；編輯時沿用原本的狀態
  const [paidChoice, setPaidChoice] = useState<boolean | null>(expense ? expense.done : null)
  const paid = paidChoice ?? Number(amt) > 0
  const [error, setError] = useState('')
  // 「更多選項」：編輯時填過數量單價、商店、備註或改過顏色就預設展開，新增時收起來
  const [moreOpen, setMoreOpen] = useState(
    () =>
      (!!expense && (expense.unitPrice != null || !!expense.store || !!expense.note || !!expense.payment || (!!expense.bgColor && expense.bgColor !== '#ffffff') || !!expense.titleColor)) ||
      (!expense && !!(carry?.payment || carry?.note)),
  )
  const set = (patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch }))
  // 收起時在標題旁簡短列出已填的內容，不用展開也知道有填
  const moreSummary = [draft.store.trim(), draft.payment?.trim(), draft.note?.trim()].filter(Boolean).join(' · ')
  // 沿用上次（只有新增時）：帶入名稱、分類、付款方式與金額；日期維持今天，由使用者確認，不沿用舊日期
  const last = useMemo(() => (expense ? null : lastExpenseInput(shopping, archives)), [expense, shopping, archives])
  const [reused, setReused] = useState(false)
  const reuseLast = () => {
    if (!last) return
    set({ title: last.title, cat: last.cat, customCat: last.customCat ?? '', payment: last.payment })
    if (last.amt > 0) {
      setAmt(String(last.amt))
      setUnit('')
    }
    if (last.currency) setCurChoice(last.currency)
    if (last.payment) setMoreOpen(true)
    setReused(true)
    setError('')
  }
  const pastPeriod = !archivedPeriodStart && draft.date && draft.date < currentPeriod.start ? periodOf(draft.date, cycleDay) : null

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const title = draft.title.trim()
    if (!title) return setError(t('shopping.form.titleRequired'))
    if (!cur) return setError(t('currency.customRequired'))
    const customCat = draft.cat === 'other' ? draft.customCat?.trim() || undefined : undefined
    const quantity = Number(qty)
    const unitPrice = unit.trim() === '' ? undefined : Number(unit)
    const data = {
      ...draft,
      title,
      store: draft.store.trim(),
      note: draft.note?.trim() || undefined,
      payment: draft.payment?.trim() || undefined,
      amt: Number(amt) || 0,
      customCat,
      currency: cur,
      // 有填單價才記錄數量與單價，沒填就維持舊格式
      unitPrice: unitPrice != null && Number.isFinite(unitPrice) ? unitPrice : undefined,
      quantity: unitPrice != null && Number.isFinite(unitPrice) && quantity > 0 ? quantity : undefined,
    }
    // 狀態跟原本不同時走打勾流程，連動庫存用品的補進／扣回跟在清單上打勾完全一樣
    const syncPaid = (id: string, wasDone: boolean) => {
      if (paid === wasDone) return
      const change = toggleExpense(id)
      if (change) onStockChange(change)
    }
    if (archivedPeriodStart && expense) {
      updateArchivedExpense(archivedPeriodStart, expense.id, data)
    } else if (expense) {
      updateExpense(expense.id, data)
      syncPaid(expense.id, expense.done)
      if (data.date && data.date < currentPeriod.start) onSavedPast(expense.id, periodOf(data.date, cycleDay))
    } else {
      const createdId = addExpense(data)
      syncPaid(createdId, false)
      if (data.date && data.date < currentPeriod.start) onSavedPast(createdId, periodOf(data.date, cycleDay))
    }
    onClose()
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()} title={expense ? t('shopping.form.editTitle') : t('shopping.form.newTitle')}>
      <form onSubmit={submit} className="grid gap-4">
        {onSwitchMode && (
          <AddModeTabs
            value="single"
            onChange={(m) => onSwitchMode(m, { title: draft.title, cat: draft.cat, customCat: draft.customCat, payment: draft.payment, note: draft.note })}
          />
        )}
        {last && (
          <div className="-mb-1 flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-reuse-last
              onClick={reuseLast}
              className="inline-flex min-h-8 max-w-full items-center gap-1 truncate rounded-full border border-line bg-oat px-3 text-xs font-bold text-sage-dark hover:border-sage"
            >
              {t('shopping.reuse.button', { title: last.title })}
            </button>
            {reused && <p role="status" className="text-[length:calc(11px*var(--fs))] text-muted">{t('shopping.reuse.applied')}</p>}
          </div>
        )}
        <Field label={t('shopping.form.title')} placeholder={t('shopping.form.titlePlaceholder')} value={draft.title} onChange={(e) => set({ title: e.target.value })} autoFocus={!focusAmount} />
        {error && <p className="-mt-2 text-xs text-[color:var(--hc-text-c2583d)]">{error}</p>}
        <div className="grid grid-cols-2 gap-3">
          <Field
            label={t('common.withCurrency', { label: t('shopping.form.amt'), sym })}
            type="number"
            inputMode="decimal"
            min={0}
            step="any"
            placeholder="0"
            value={amt}
            autoFocus={focusAmount}
            onChange={(e) => {
              // 直接改總金額：單價不再成立，清掉讓兩邊不會互相覆蓋
              setAmt(e.target.value)
              setUnit('')
            }}
          />
          <CurrencyPicker value={curChoice} custom={customSym} options={options} onChange={setCurChoice} onCustomChange={setCustomSym} />
          <p className="col-span-full -mt-1.5 text-[length:calc(11px*var(--fs))] text-muted">{t('shopping.form.amtHint')}</p>
        </div>
        {!archivedPeriodStart && (
          <div className="grid gap-1.5 text-xs font-medium text-muted">
            {t('shopping.form.status')}
            <div role="radiogroup" aria-label={t('shopping.form.status')} className="flex flex-wrap gap-1.5">
              {([true, false] as const).map((v) => {
                const on = paid === v
                return (
                  <button
                    key={String(v)}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    data-paid-choice={v ? 'paid' : 'todo'}
                    onClick={() => setPaidChoice(v)}
                    className={`h-8 rounded-full border px-3 text-xs font-bold transition-colors ${on ? 'border-sage bg-sage-light text-selected' : 'border-line bg-oat text-muted hover:bg-sage-light/60'}`}
                  >
                    {t(v ? 'shopping.form.statusPaid' : 'shopping.form.statusTodo')}
                  </button>
                )
              })}
            </div>
            {paidChoice === null && <p className="font-normal text-[length:calc(11px*var(--fs))]">{t('shopping.form.statusAuto')}</p>}
          </div>
        )}
        <IconSelect
          label={t('shopping.form.cat')}
          value={draft.cat}
          options={EXPENSE_CATEGORIES.map((c) => ({ value: c, label: t(`expenseCat.${c}`), icon: EXPENSE_STYLE[c].icon, bg: EXPENSE_STYLE[c].bg }))}
          onChange={(cat) => set({ cat })}
        />
        {draft.cat === 'other' && (
          <Field label={t('shopping.form.customCat')} placeholder={t('shopping.form.customCatPlaceholder')} value={draft.customCat ?? ''} onChange={(e) => set({ customCat: e.target.value })} />
        )}
        <div className="grid gap-3 min-[30rem]:grid-cols-2">
          <Field label={t('shopping.form.date')} type="date" value={draft.date} onChange={(e) => set({ date: e.target.value })} />
          <TimeField optional label={t('shopping.form.time')} value={draft.time} onChange={(time) => set({ time })} />
        </div>
        {pastPeriod && (
          <p role="status" data-past-period-hint className="-mt-1.5 rounded-(--radius-control) border border-line bg-sage-light/70 px-3 py-2 text-xs leading-relaxed text-sage-dark">
            {t('shopping.form.pastPeriodHint', { start: pastPeriod.start, end: pastPeriod.end })}
          </p>
        )}
        {/* 不常用的欄位收在「更多選項」：一般記一筆只要品名和金額；編輯時有填過這些欄位就自動展開 */}
        <details open={moreOpen} onToggle={(e) => setMoreOpen(e.currentTarget.open)} data-expense-more className="group rounded-(--radius-control) border border-line">
          <summary className="cursor-pointer list-none px-4 py-2.5 text-xs font-bold text-muted select-none hover:text-sage-dark [&::-webkit-details-marker]:hidden">
            <span aria-hidden className="mr-1 inline-block transition-transform group-open:rotate-90">›</span>
            {t('shopping.form.more')}
            {!moreOpen && moreSummary && <span className="ml-1.5 font-normal">{moreSummary}</span>}
          </summary>
          <div className="grid gap-4 border-t border-line px-4 pt-3 pb-4">
          <div className="grid grid-cols-2 gap-3">
            <Field label={t('shopping.form.qty')} type="number" inputMode="decimal" min={0} step="any" value={qty} onChange={(e) => onQtyUnit(e.target.value, unit)} />
            <Field label={t('common.withCurrency', { label: t('shopping.form.unit'), sym })} type="number" inputMode="decimal" min={0} step="any" placeholder="0" value={unit} onChange={(e) => onQtyUnit(qty, e.target.value)} />
          </div>
          <Field label={t('shopping.form.store')} placeholder={t('shopping.form.storePlaceholder')} value={draft.store} onChange={(e) => set({ store: e.target.value })} />
          <PaymentField value={draft.payment ?? ''} onChange={(payment) => set({ payment })} />
          <Field label={t('shopping.form.note')} placeholder={t('shopping.form.notePlaceholder')} value={draft.note ?? ''} onChange={(e) => set({ note: e.target.value })} />
          <CardColorPicker bgColor={draft.bgColor} titleColor={draft.titleColor} previewText={draft.title.trim()} actual={expenseCardColors(draft)} onChange={set} />
          </div>
        </details>
        <div className="mt-2 flex gap-2">
          {expense && (
            <Button
              variant="danger"
              onClick={() => {
                if (archivedPeriodStart) removeArchivedExpense(archivedPeriodStart, expense.id)
                else removeExpense(expense.id)
                onClose()
              }}
            >
              {t('common.delete')}
            </Button>
          )}
          <Button variant="ghost" className="ml-auto" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button type="submit">{t('common.save')}</Button>
        </div>
      </form>
    </Dialog>
  )
}
