import { Icon } from '../components/AcaciaIcons'
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '../components/Button'
import { IconButton, PageAddButton } from '../components/IconButton'
import { BatchAddIcon, BatchManageIcon } from '../components/ToolbarIcons'
import { CardColorPicker } from '../components/CardColorPicker'
import { Dialog } from '../components/Dialog'
import { Field } from '../components/Field'
import { TimeField } from '../components/TimeField'
import { CurrencyPicker } from '../components/CurrencyPicker'
import { IconSelect } from '../components/IconSelect'
import { LedgerBook } from '../components/LedgerBook'
import { LastViewedChip } from '../components/LastViewedChip'
import { ExpenseDayCard } from '../components/ExpenseDayCard'
import { ShoppingFollowUpBar } from '../components/ShoppingFollowUpBar'
import { keptInLedger, type FollowUp } from '../core/shoppingBridge'
import { AddModeTabs, FrequentExpenseChips, MultiDayExpenseDialog, PaymentField, StoreField, type AddExpenseCarry, type AddExpenseMode } from '../components/MultiDayExpenseDialog'
import { frequentExpenseInputs, type FrequentExpenseInput } from '../core/multiDayExpenses'
import { SavedPlaceChips } from '../components/SavedPlaceChips'
import { showToast } from '../store/useToastStore'
import { CURRENT_LEDGER, useLastViewed } from '../store/useLastViewed'
import { PageHead } from '../components/PageHead'
import { InvoiceImportDialog } from '../components/LazyDialogs'
import { RecurringFormDialog, RecurringImportDialog, RecurringManageDialog, type RecurringCreated } from '../components/RecurringDialogs'
import { Toast } from '../components/Toast'
import { TotalsText } from '../components/TotalsText'
import { EXPENSE_CATEGORIES } from '../core/categories'
import { periodOf, splitUpcoming, isCarriedOver } from '../core/archive'
import { toLocalISO } from '../core/date'
import { BudgetButton } from '../components/BudgetPicker'
import { CycleDayButton } from '../components/CycleDayPicker'
import { useCycleStartDay } from '../hooks/useCycleStartDay'
import { isOwedPending, largeThreshold, matchesExtraFilter, NO_EXTRA_FILTER, paymentOptions, type ExtraLedgerFilter } from '../core/ledgerFilters'
import { billingPeriod, categoryKey, currencyTotals, expenseCardColors, expenseCurrency, groupExpensesByDay, lineTotal, EXPENSE_STYLE, summarize, type BillingPeriod, type ExpenseDay } from '../core/expenses'
import { currencyOptions, currencySymbol, CUSTOM_CURRENCY, formatCurrency, formatMoney } from '../core/format'
import { useCurrency } from '../hooks/useCurrency'
import type { Expense, Recurring } from '../core/schema'
import type { StockChange } from '../core/inventory'
import { nowHHMM } from '../core/time'
import { useNow } from '../hooks/useNow'
import { useOpenFromUrl } from '../hooks/useOpenFromUrl'
import { useNavigate } from 'react-router'
import { tracksExpiry } from '../core/inventory'
import { copyExpenseToDate } from '../core/expenseCopy'
import { recurringAmountSync } from '../core/recurring'
import { isLatestSubscriptionExpense } from '../core/subscriptions'
import { monthlyBudgetOf, useAppStore } from '../store/useAppStore'
import { useThemedColors } from '../theme/useThemedColors'

type Draft = Omit<Expense, 'id' | 'done'>
/** 記帳明細表：一張白底表格由新到舊往下排，每天一段、每筆一行，日期、品項、金額上下對齊；寬螢幕限制寬度，品項和金額不會隔太遠（不能加 overflow-hidden，日期欄才能固定在上方） */
const DAY_GRID = 'max-w-4xl rounded-2xl border border-receipt-line bg-receipt'
/** 固定支出的彈窗：範本清單兼批次帶入、批次管理、編輯範本（存檔後回到固定支出清單） */
type RecurringView = 'import' | 'manage' | { edit: Recurring }
type EditingTarget =
  | 'new'
  | ({ kind: 'live'; expense: Expense; focusAmount?: boolean } & StepInfo)
  | ({ kind: 'archived'; periodStart: string; expense: Expense } & StepInfo)

/** 從清單點開時才有：那份清單的順序，以及是不是按「上一筆／下一筆」換過來的 */
interface StepInfo {
  ids?: string[]
  stepped?: StepDir
}
type StepDir = 'prev' | 'next'

/** 依 id 找出記帳現在在哪裡（本期清單或某一期歸檔）；已刪除就是 null */
function locateExpense(id: string): EditingTarget | null {
  const { shopping, archives } = useAppStore.getState()
  const live = shopping.find((e) => e.id === id)
  if (live) return { kind: 'live', expense: live }
  for (const a of archives) {
    const expense = a.expenses.find((e) => e.id === id)
    if (expense) return { kind: 'archived', periodStart: a.start, expense }
  }
  return null
}

export function ShoppingPage() {
  const { t, i18n } = useTranslation()
  const tc = useThemedColors()
  const shopping = useAppStore((s) => s.shopping)
  const toggleExpense = useAppStore((s) => s.toggleExpense)
  const completeShoppingItem = useAppStore((s) => s.completeShoppingItem)
  const recordExpenseAndRestock = useAppStore((s) => s.recordExpenseAndRestock)
  const restockOnly = useAppStore((s) => s.restockOnly)
  const inventory = useAppStore((s) => s.inventory)
  // 打勾後展開在那一筆下方的收尾小條（同時只開一個）
  const [followUp, setFollowUp] = useState<FollowUp | null>(null)
  const archives = useAppStore((s) => s.archives)
  const archiveShopping = useAppStore((s) => s.archiveShopping)
  const removeExpenses = useAppStore((s) => s.removeExpenses)
  const restoreArchive = useAppStore((s) => s.restoreArchive)
  const [editing, setEditing] = useState<EditingTarget | null>(null)
  const [confirmArchive, setConfirmArchive] = useState(false)
  const [focusId, setFocusId] = useState<string | null>(null)
  const [recView, setRecView] = useState<RecurringView | null>(null)
  const [invoiceOpen, setInvoiceOpen] = useState(false)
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
  const markEntry = useLastViewed((s) => s.markEntry)
  const lastLive = useLastViewed((s) => s.entries[CURRENT_LEDGER])
  // 打開既有的一筆：同時記住「剛剛看到這裡」，關掉後在清單上標出來
  const openExisting = useCallback(
    (target: Exclude<EditingTarget, 'new'>) => {
      markEntry(target.kind === 'archived' ? target.periodStart : CURRENT_LEDGER, target.expense.id)
      setEditing(target)
    },
    [markEntry],
  )
  const openLive = useCallback((expense: Expense, ids?: string[]) => openExisting({ kind: 'live', expense, ids }), [openExisting])
  // 上一筆／下一筆：重新從資料裡找（剛存過的內容才會是新的），中途被刪掉的就跳過
  const stepEditing = (dir: StepDir) => {
    if (!editing || editing === 'new' || !editing.ids) return
    const { ids } = editing
    const d = dir === 'next' ? 1 : -1
    for (let i = ids.indexOf(editing.expense.id) + d; i >= 0 && i < ids.length; i += d) {
      const target = locateExpense(ids[i])
      if (target && target !== 'new') return openExisting({ ...target, ids, stepped: dir })
    }
    setEditing(null)
  }
  const closeEditing = () => {
    // 換過幾筆之後關掉：捲到最後看的那一筆，焦點也放在那裡
    if (editing && editing !== 'new' && editing.stepped) {
      const id = CSS.escape(editing.expense.id)
      setTimeout(() => {
        const row = document.querySelector<HTMLElement>(`[data-expense="${id}"], [data-expense-row="${id}"], [data-upcoming-row="${id}"]`)
        row?.scrollIntoView?.({ block: 'center' })
        row?.querySelector<HTMLElement>('[data-open-expense]')?.focus({ preventScroll: true })
      }, 30)
    }
    setEditing(null)
  }
  useOpenFromUrl(shopping, (e) => openLive(e))
  // 搜尋結果是固定支出範本時，直接打開那個範本的編輯框
  const recurring = useAppStore((s) => s.recurring)
  const openRecurring = useCallback((r: Recurring) => setRecView({ edit: r }), [])
  useOpenFromUrl(recurring, openRecurring, 'recurring')
  // 搜尋結果若是已歸檔的記帳，不開編輯框，改成在年度記帳簿裡展開並標出那一筆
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
  // 週期結束後，上一期的記帳自動收進年度記帳簿（沒有要歸檔的就什麼都不做）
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
  // 付款方式、不含大額、不含固定支出：查帳時抓出這一期真正的日常花費
  const [extra, setExtra] = useState<ExtraLedgerFilter>(NO_EXTRA_FILTER)
  // 本期清單的輕量搜尋：點放大鏡展開，比對品名、商店、備註、付款方式與分類名稱；Esc 收起並清空
  const [searchOpen, setSearchOpen] = useState(false)
  const [query, setQuery] = useState('')
  const closeSearch = () => {
    setSearchOpen(false)
    setQuery('')
  }
  const hasBatch = shopping.some((e) => e.recurringId)
  const settings = useAppStore((s) => s.settings)
  const monthlyBudget = monthlyBudgetOf(settings)
  const showBudget = monthlyBudget > 0
  const onlyPaid = Boolean(settings.budgetOnlyPaid)
  // 不同幣別分開小計、不相加；預算只跟預設貨幣的合計比較
  const { total, paidTotal, totals, paidTotals, pendingTotals, byCategory } = summarize(shopping, period, currency)
  const budgetUsed = onlyPaid ? paidTotal : total
  const hasForeign = totals.some(([c]) => c !== currency)
  // 文字照實顯示（超支時會超過 100%），進度條長度最多填滿
  const percent = showBudget ? (budgetUsed / monthlyBudget) * 100 : 0
  const barPercent = Math.min(percent, 100)
  const over = showBudget && budgetUsed > monthlyBudget
  const hasSplit = paidTotals.length > 0 && pendingTotals.length > 0
  const keyLabel = (k: string) => (k.startsWith('custom:') ? k.slice(7) : t(`expenseCat.${k}`))
  // 若目前選取的分類已不在本期小計裡，自動恢復為不限分類
  const activeCatFilter = catFilter && byCategory.some(([k]) => k === catFilter) ? catFilter : null
  const q = query.trim().toLowerCase()
  const matchesQuery = (s: Expense) =>
    !q || [s.title, s.store, s.note ?? '', s.payment ?? '', keyLabel(categoryKey(s))].some((v) => v.toLowerCase().includes(q))
  const payments = paymentOptions(visible)
  // 選的付款方式這一期已經沒有了，就自動恢復成不限
  const activeExtra: ExtraLedgerFilter = extra.payment !== null && !payments.includes(extra.payment) ? { ...extra, payment: null } : extra
  const hasFixed = visible.some((e) => e.recurringId)
  // 還沒收回的代購／代墊（例如幫小惠姊代買的東西），月底對帳時一眼看到要跟誰收多少
  const owedPending = visible.filter(isOwedPending)
  const updateExpenseInList = useAppStore((s) => s.updateExpense)
  const filteredVisible = visible.filter(
    (s) =>
      (statusFilter === 'all' ? true : statusFilter === 'done' ? s.done : !s.done) &&
      (activeCatFilter === null || categoryKey(s) === activeCatFilter) &&
      matchesExtraFilter(s, activeExtra, currency) &&
      matchesQuery(s),
  )
  const isFiltering = statusFilter !== 'all' || activeCatFilter !== null || !!q || activeExtra.payment !== null || activeExtra.noLarge || activeExtra.noFixed || activeExtra.owedOnly
  const filteredTotals = currencyTotals(filteredVisible, currency)
  // 「全部」檢視時，今天之後才會發生的預排款項（例如固定支出、多日預先排好的午餐與計程車）收進頂部可展開的橫幅；
  // 「待買」「已購」檢視完整展開，方便一次檢視與管理
  const [showSoon, setShowSoon] = useState(false)
  const isSoon = (e: Expense) => statusFilter === 'all' && Boolean(e.date) && e.date > todayISO
  const soonList = filteredVisible.filter(isSoon)
  const soonDays = groupExpensesByDay(soonList).reverse()
  const soonCount = soonList.length
  const soonTotals = currencyTotals(soonList, currency)
  // 之前週期還沒買到、或代墊還沒收回的：單獨一區放在最上面，不會跟本期的帳混在一起
  const isCarried = (e: Expense) => Boolean(e.date) && e.date < period.start && isCarriedOver(e)
  const carriedList = filteredVisible.filter(isCarried)
  const carriedDays = groupExpensesByDay(carriedList)
  const [showCarried, setShowCarried] = useState(true)
  const listDays = groupExpensesByDay(filteredVisible.filter((e) => !isSoon(e) && !isCarried(e)))
  // 編號跟畫面由上到下的順序一致，三個區塊各自從 1 開始
  const [carriedOrder, soonOrder, listOrder] = [carriedDays, soonDays, listDays].map(orderOf)
  const stockToast = (c: StockChange) => {
    const unit = c.item.unit || t('inv.defaultUnit')
    return c.qty > 0 ? t('inv.toast.restocked', { name: c.item.name, count: c.qty, unit }) : t('inv.toast.unstocked', { name: c.item.name, count: -c.qty, unit })
  }
  const handleToggle = (s: Expense) => {
    if (!s.done) {
      // 打勾買到：不跳出視窗，在這一筆下方展開收尾小條（順便記一筆、補庫存、略過）；
      // 庫存改由收尾小條補進，略過時用品維持連結，庫存頁仍可一鍵補進
      const f = completeShoppingItem(s.id, todayISO)
      const needsBar = !!f && (!!f.inventoryId || (s.amt === 0 && !s.recurringId && s.loggedAt == null))
      setFollowUp(needsBar ? f : null)
      // 買到的那天才是消費日：改成今天，並提供改回原本日期的按鈕
      const from = f?.movedFrom
      if (from)
        showMsg(t('bridge.movedToday', { title: s.title }), {
          label: t('bridge.keepDate', { date: from.slice(5).replace('-', '/') }),
          onClick: () => updateExpenseInList(s.id, { date: from }),
        })
      return
    }
    if (followUp?.expenseId === s.id) setFollowUp(null)
    // 取消打勾：之前補進的庫存扣回；已記的帳一律保留在記帳簿，只溫和提示
    const c = toggleExpense(s.id)
    const kept = keptInLedger(s)
    if (c) showMsg(kept ? `${stockToast(c)} · ${t('bridge.keptInLedgerHint')}` : stockToast(c))
    else if (kept) showMsg(t('bridge.keptInLedgerHint'))
  }
  const renderFollowUp = (s: Expense) => {
    if (!followUp || followUp.expenseId !== s.id || !s.done) return null
    const item = followUp.inventoryId ? inventory.find((x) => x.id === followUp.inventoryId) : undefined
    const canRestock = !!item && !s.stockedItemId
    const unit = item?.unit || t('inv.defaultUnit')
    const restockMsg = (count: number) => (item ? t('inv.toast.restocked', { name: item.name, count, unit }) : '')
    return (
      <ShoppingFollowUpBar
        key={s.id}
        title={s.title}
        sym={currencySymbol(expenseCurrency(s, currency), lng)}
        suggestedAmount={followUp.suggestedAmount}
        canRestock={canRestock}
        logged={s.loggedAt != null}
        askExpiry={!!item && tracksExpiry(item)}
        onRecord={(amount, restock, expiry) => {
          const r = recordExpenseAndRestock(s.id, amount, restock, todayISO, nowHHMM(), expiry)
          if (r.restocked > 0) showMsg(restockMsg(r.restocked))
        }}
        onRestockOnly={(expiry) => {
          const n = restockOnly(s.id, expiry)
          if (n > 0) showMsg(restockMsg(n))
        }}
        onSkip={() => undefined}
        onDone={() => setFollowUp((f) => (f?.expenseId === s.id ? null : f))}
      />
    )
  }
  const renderDay = (d: ExpenseDay, order: ListOrder) => (
    <ExpenseDayCard day={d} todayISO={todayISO} lng={lng} currency={currency} money={money} onToggleOwed={(e) => updateExpenseInList(e.id, { owedSettled: !e.owedSettled || undefined })} onToggle={handleToggle} onEdit={(e) => openLive(e, order.ids)} renderAfter={renderFollowUp} numbers={order.numbers} lastId={lastLive} />
  )

  return (
    <>
      {/* 第一列：…… [新增固定支出] [管理固定支出] [＋ 新增記帳]（標題只給螢幕閱讀器） */}
      <PageHead
        title={t('shopping.title')}
        actions={
          <>
            {/* 固定支出拆成兩顆圖示加短文字的按鈕：新增（直接開「固定週期」新增表單）、管理（帶入本期、編輯範本） */}
            <IconButton label={t('recurring.add')} caption={t('recurring.addShort')} onClick={() => openNew('recurring')}>
              <BatchAddIcon />
            </IconButton>
            <IconButton label={t('recurring.manageButton')} caption={t('recurring.manageShort')} onClick={() => setRecView('import')}>
              <BatchManageIcon />
            </IconButton>
            {/* 匯入電子發票 CSV（財政部格式或一般 CSV） */}
            <IconButton label={t('invoice.open')} caption={t('invoice.openShort')} onClick={() => setInvoiceOpen(true)} data-invoice-import>
              <Icon name="receipt" className="size-[calc(24px*var(--fs))]" />
            </IconButton>
            <PageAddButton icon="ledger" label={t('shopping.add')} hint={t('common.quickAddShortcut')} onClick={() => openNew()} />
          </>
        }
      />

      {/* 第二列：本期記帳總額卡、預算進度卡；桌面版雙欄等高並排，手機上下堆疊 */}
      <div data-shopping-summary className="-mt-1 mb-5 grid grid-cols-1 items-stretch gap-3 md:grid-cols-2">
        {/* 本期記帳：週期、總額、已購／待買、分類小計（點選可篩選該分類） */}
        <section aria-labelledby="shopping-period" className="flex min-w-0 flex-col gap-3 rounded-2xl border border-line bg-paper px-4 py-3 shadow-soft">
          <div>
            <div className="flex items-center gap-1">
              <h2 id="shopping-period" className="text-[length:calc(11px*var(--fs))] font-bold whitespace-nowrap text-[color:var(--hc-text-78867f)]">
                {t('shopping.period', { start: period.start.slice(5).replace('-', '/'), end: period.end.slice(5).replace('-', '/') })}
              </h2>
              <CycleDayButton />
            </div>
            <p className={`mt-0.5 flex flex-wrap items-baseline gap-x-1 text-[length:calc(22px*var(--fs))] leading-tight font-extrabold tracking-tight tabular-nums ${over ? 'text-[color:var(--hc-text-c87a68)]' : ''}`} data-testid="period-total">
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
          {byCategory.length > 0 && (
            <ul aria-label={t('shopping.byCategory')} className="flex min-w-0 flex-wrap gap-2">
              {byCategory.map(([k, v]) => {
                const selected = activeCatFilter === k
                const dot = EXPENSE_STYLE[(k.startsWith('custom:') ? 'other' : k) as keyof typeof EXPENSE_STYLE] ?? EXPENSE_STYLE.other
                return (
                  <li key={k}>
                    <button
                      type="button"
                      aria-pressed={selected}
                      onClick={() => setCatFilter((prev) => (prev === k ? null : k))}
                      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[length:calc(11px*var(--fs))] font-semibold whitespace-nowrap transition ${
                        selected
                          ? 'border-sage bg-sage-light text-selected ring-1 ring-sage/25'
                          : 'border-receipt-line bg-receipt text-[color:var(--hc-text-55645d)] hover:border-sage'
                      }`}
                    >
                      <span aria-hidden data-cat-dot className="size-2 shrink-0 rounded-full" style={{ background: tc.fg(dot.fg), opacity: 0.55 }} />
                      {keyLabel(k)}{' '}
                      <span className="inline-flex flex-wrap gap-x-1 font-medium text-muted tabular-nums">
                        <TotalsText totals={v} money={money} fallback={currency} />
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </section>
        {/* 預算進度：百分比、進度條（使用者隱藏預算進度條時，只留設定預算的按鈕）；「歸檔本期」在年度記帳簿標題旁，避免誤按 */}
        <div className="flex min-w-0 items-center gap-3 rounded-2xl border border-line bg-paper px-4 py-3 shadow-soft">
          {showBudget ? (
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1">
                <p className="text-[length:calc(11px*var(--fs))] whitespace-nowrap text-[color:var(--hc-text-7d8882)]">{t('shopping.budget', { percent: percent.toFixed(1) })}</p>
                <BudgetButton />
              </div>
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-[color:var(--hc-bg-eeece6)]" role="progressbar" aria-label={t('shopping.budget', { percent: percent.toFixed(1) })} aria-valuenow={Math.round(barPercent)} aria-valuemin={0} aria-valuemax={100}>
                <div data-over={over || undefined} className={`h-full rounded-full transition-[width] duration-500 ${over ? 'bg-[color:var(--hc-bg-c87a68)]' : 'bg-sage'}`} style={{ width: `${barPercent}%` }} />
              </div>
              {over && (
                <p data-budget-over className="mt-1.5 text-[length:calc(12px*var(--fs))] leading-snug font-bold text-[color:var(--hc-text-c87a68)] tabular-nums">
                  {t('shopping.budgetOver', { amount: money(budgetUsed - monthlyBudget, currency) })}
                </p>
              )}
              {/* 還沒自己設定過預算時，說清楚百分比是跟預設值比，免得不知道 0.6% 從哪來 */}
              {settings.monthlyBudget === undefined && (
                <p data-budget-default-hint className="mt-1.5 text-[length:calc(10px*var(--fs))] leading-snug text-[color:var(--hc-text-9aa59f)]">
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
            {visible.length > 0 && (
              <button
                type="button"
                data-shopping-search-toggle
                aria-label={searchOpen ? t('shopping.search.close') : t('shopping.search.open')}
                title={searchOpen ? t('shopping.search.close') : t('shopping.search.open')}
                aria-expanded={searchOpen}
                onClick={() => (searchOpen ? closeSearch() : setSearchOpen(true))}
                className={`grid size-7 place-items-center rounded-full transition ${searchOpen || q ? 'bg-sage-light text-sage-dark' : 'text-muted hover:bg-oat hover:text-ink'}`}
              >
                <Icon name="search" className="size-[1.3em]" />
              </button>
            )}
            {searchOpen && (
              <div className="flex min-h-7 items-center gap-1 rounded-full border border-line bg-field pr-1 pl-3 focus-within:border-sage">
                <input
                  type="search"
                  data-shopping-search
                  autoFocus
                  aria-label={t('shopping.search.label')}
                  placeholder={t('shopping.search.placeholder')}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key !== 'Escape') return
                    e.preventDefault()
                    closeSearch()
                  }}
                  className="w-36 min-w-0 bg-transparent text-xs outline-none [&::-webkit-search-cancel-button]:hidden"
                />
                {query && (
                  <button type="button" aria-label={t('shopping.search.clear')} onClick={() => setQuery('')} className="grid size-5 place-items-center rounded-full text-muted hover:bg-oat hover:text-ink">
                    <Icon name="close" className="size-[1.1em]" />
                  </button>
                )}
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
            <span className="text-xs text-muted">
              {t('shopping.count', { count: filteredVisible.length })}
              {isFiltering && filteredTotals.length > 0 && (
                <span data-filtered-total>
                  {' · '}
                  {t('shopping.filter.filteredTotal')}{' '}
                  <b className="inline-flex flex-wrap gap-x-1 text-ink">
                    <TotalsText totals={filteredTotals} money={money} fallback={currency} />
                  </b>
                </span>
              )}
            </span>
          </div>
        </div>
        {visible.length > 0 && (
          <div data-ledger-extra-filters className="-mt-1 mb-3 flex flex-wrap items-center gap-2">
            {payments.length > 0 && (
              <label className="inline-flex items-center gap-1.5 rounded-full border border-line bg-field py-0.5 pr-1 pl-3 text-xs focus-within:border-sage">
                <span className="text-muted">{t('shopping.filter.payment')}</span>
                <select
                  data-payment-filter
                  value={activeExtra.payment ?? ''}
                  onChange={(e) => setExtra((f) => ({ ...f, payment: e.target.value || null }))}
                  className="rounded-full bg-transparent py-0.5 font-bold text-ink outline-none"
                >
                  <option value="">{t('shopping.filter.paymentAll')}</option>
                  {payments.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <button
              type="button"
              aria-pressed={activeExtra.noLarge}
              title={t('shopping.filter.noLargeHint', { amount: money(largeThreshold(currency), currency) })}
              onClick={() => setExtra((f) => ({ ...f, noLarge: !f.noLarge }))}
              className={`rounded-full border px-2.5 py-0.5 text-xs font-bold transition ${activeExtra.noLarge ? 'border-sage bg-sage-light text-sage-dark' : 'border-line text-muted hover:text-ink'}`}
            >
              {t('shopping.filter.noLarge', { amount: money(largeThreshold(currency), currency) })}
            </button>
            {owedPending.length > 0 && (
              <button
                type="button"
                data-owed-filter
                aria-pressed={activeExtra.owedOnly}
                onClick={() => setExtra((f) => ({ ...f, owedOnly: !f.owedOnly }))}
                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-bold transition ${activeExtra.owedOnly ? 'border-[color:var(--hc-text-9a6a17)] bg-[color:var(--hc-bg-fff3dc)] text-[color:var(--hc-text-9a6a17)]' : 'border-line text-muted hover:text-ink'}`}
              >
                {t('shopping.filter.owedOnly', { count: owedPending.length })}
                <span className="inline-flex gap-x-1 font-semibold tabular-nums">
                  <TotalsText totals={currencyTotals(owedPending, currency)} money={money} fallback={currency} />
                </span>
              </button>
            )}
            {hasFixed && (
              <button
                type="button"
                aria-pressed={activeExtra.noFixed}
                onClick={() => setExtra((f) => ({ ...f, noFixed: !f.noFixed }))}
                className={`rounded-full border px-2.5 py-0.5 text-xs font-bold transition ${activeExtra.noFixed ? 'border-sage bg-sage-light text-sage-dark' : 'border-line text-muted hover:text-ink'}`}
              >
                {t('shopping.filter.noFixed')}
              </button>
            )}
          </div>
        )}
        {visible.length === 0 ? (
          <p className="font-wenkai py-4 text-center text-muted">{t('shopping.empty')}</p>
        ) : filteredVisible.length === 0 ? (
          <p className="py-4 text-center text-muted">{t('shopping.filter.emptyFiltered')}</p>
        ) : (
          <>
            {carriedDays.length > 0 && (
              <div data-carried className="mb-4 rounded-2xl border border-[color:var(--hc-line-e8dfcc)] bg-[color:var(--hc-bg-f7f2e8)]">
                <button
                  type="button"
                  aria-expanded={showCarried}
                  aria-controls="shopping-carried"
                  onClick={() => setShowCarried((v) => !v)}
                  className="flex min-h-11 w-full flex-wrap items-center gap-x-2 gap-y-0.5 px-4 py-2.5 text-left text-[length:calc(12.5px*var(--fs))] font-bold text-[color:var(--hc-text-7d7462)]"
                >
                  <span>{t('shopping.carried.title', { count: carriedList.length })}</span>
                  <span aria-hidden className={`ml-auto inline-block text-base leading-none transition-transform ${showCarried ? '-rotate-90' : 'rotate-90'}`}>
                    ›
                  </span>
                </button>
                {showCarried && (
                  <div id="shopping-carried" className="px-3 pb-3">
                    <p className="mb-3 px-1 text-[length:calc(12px*var(--fs))] leading-relaxed text-muted">{t('shopping.carried.hint')}</p>
                    <ul className={DAY_GRID} aria-label={t('shopping.carried.title', { count: carriedList.length })}>
                      {carriedDays.map((d) => (
                        <li key={d.date}>{renderDay(d, carriedOrder)}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
            {/* 「全部」檢視：今天之後才會發生的預排款項先收合，避免一打開就被幾十筆未發生的重複項目洗版 */}
            {soonDays.length > 0 && (
              <div data-soon className="mb-4 rounded-2xl border border-[color:var(--hc-line-d9d5ca)] bg-[color:var(--hc-bg-eef1ef)]">
                <button
                  type="button"
                  aria-expanded={showSoon}
                  aria-controls="shopping-soon"
                  onClick={() => setShowSoon((v) => !v)}
                  className="flex w-full flex-wrap items-center gap-x-2 gap-y-0.5 px-4 py-2.5 text-left text-[length:calc(12.5px*var(--fs))] font-bold text-[color:var(--hc-text-55645d)]"
                >
                  <Icon name="recurring" className="size-[1.4em] shrink-0" />
                  <span>{t('shopping.soon.title')}</span>
                  <span className="inline-flex flex-wrap items-baseline gap-x-1 font-medium text-muted tabular-nums">
                    {t('shopping.soon.summary', { count: soonCount })} <TotalsText totals={soonTotals} money={money} fallback={currency} />
                  </span>
                  <span aria-hidden className={`ml-auto inline-block text-base leading-none transition-transform ${showSoon ? '-rotate-90' : 'rotate-90'}`}>
                    ›
                  </span>
                </button>
                {showSoon && (
                  <div id="shopping-soon" className="px-3 pb-3">
                    <p className="mb-3 px-1 text-[length:calc(11px*var(--fs))] leading-relaxed text-muted">{t('shopping.soon.hint')}</p>
                    <ul className={DAY_GRID} aria-label={t('shopping.soon.title')}>
                      {soonDays.map((d) => (
                        <li key={d.date}>{renderDay(d, soonOrder)}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
            {/* 記帳明細表：每筆一行，全部攤開 */}
            {listDays.length > 0 && (
              <ul className={DAY_GRID} aria-label={t('shopping.list')}>
                {listDays.map((d) => (
                  <li key={d.date || 'none'}>{renderDay(d, listOrder)}</li>
                ))}
              </ul>
            )}
          </>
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
                          {g.expenses.map((e, i) => (
                            <li key={e.id} data-upcoming-row={e.id} className={e.id === lastLive ? 'rounded-md ring-2 ring-sage' : undefined}>
                              <button type="button" data-open-expense onClick={() => openLive(e, g.expenses.map((x) => x.id))} className="flex min-h-9 w-full items-center justify-between gap-3 rounded-md px-1 text-left text-sm hover:bg-paper">
                                <span aria-hidden data-row-no className="min-w-[1.5em] shrink-0 text-right text-[length:calc(11px*var(--fs))] text-muted tabular-nums">
                                  {i + 1}
                                </span>
                                <span className="min-w-0 flex-1 truncate">
                                  {e.title}
                                  <small className="ml-2 text-[length:calc(11px*var(--fs))] text-muted tabular-nums">{e.date.slice(5).replace('-', '/')}</small>
                                </span>
                                {e.id === lastLive && <LastViewedChip>{t('shopping.seen.here')}</LastViewedChip>}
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
        onEditExpense={(periodStart, expense, ids) => openExisting({ kind: 'archived', periodStart, expense, ids })}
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
      <InvoiceImportDialog open={invoiceOpen} onOpenChange={setInvoiceOpen} />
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
          onStockChange={(c) => showMsg(stockToast(c))}
          onOpenRecurring={(r) => {
            setEditing(null)
            setRecView({ edit: r })
          }}
          stepIds={editing === 'new' ? undefined : editing.ids}
          stepped={editing === 'new' ? undefined : editing.stepped}
          onStep={stepEditing}
          onClose={closeEditing}
        />
      )}
    </>
  )
}

interface ListOrder {
  ids: string[]
  numbers: Map<string, number>
}
function orderOf(days: ExpenseDay[]): ListOrder {
  const ids = days.flatMap((d) => d.expenses.map((e) => e.id))
  return { ids, numbers: new Map(ids.map((id, i) => [id, i + 1])) }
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
  onOpenRecurring,
  stepIds,
  stepped,
  onStep,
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
  /** 這一筆是從固定支出範本帶入時，跳去修改那個範本 */
  onOpenRecurring?: (r: Recurring) => void
  /** 從清單點開時，那份清單的順序；有兩筆以上才顯示「上一筆／下一筆」 */
  stepIds?: string[]
  stepped?: StepDir
  onStep: (dir: StepDir) => void
  onClose: () => void
}) {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  // 這一筆連動的固定支出範本或訂閱：可以直接點回去改金額或扣款日
  const linkedRecurring = useAppStore((s) => (expense?.recurringId ? s.recurring.find((r) => r.id === expense.recurringId) : undefined))
  const linkedSub = useAppStore((s) => (expense?.subscriptionId ? s.subscriptions.find((x) => x.id === expense.subscriptionId) : undefined))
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
  const updateSubscription = useAppStore((s) => s.updateSubscription)
  const updateRecurring = useAppStore((s) => s.updateRecurring)
  const updateExpenses = useAppStore((s) => s.updateExpenses)
  const removeArchivedExpense = useAppStore((s) => s.removeArchivedExpense)
  const toggleExpense = useAppStore((s) => s.toggleExpense)
  const [draft, setDraft] = useState<Draft>(() => {
    // 新增記帳預設記在「現在」，晚上記的晚餐不會跑到中午
    if (!expense)
      return {
        title: carry?.title ?? '',
        amt: 0,
        store: carry?.store ?? '',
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
      (!!expense && (expense.unitPrice != null || !!expense.store || !!expense.note || !!expense.payment || !!expense.owedBy || (!!expense.bgColor && expense.bgColor !== '#ffffff') || !!expense.titleColor)) ||
      (!expense && !!(carry?.payment || carry?.note || carry?.store)),
  )
  const set = (patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch }))
  // 收起時在標題旁簡短列出已填的內容，不用展開也知道有填
  const moreSummary = [draft.store.trim(), draft.payment?.trim(), draft.note?.trim(), draft.owedBy?.trim() ? t('shopping.owed.forWhom', { who: draft.owedBy.trim() }) : ''].filter(Boolean).join(' · ')
  // 常記品項（只有新增時）：帶入名稱、分類、金額、幣別、付款方式與商店；日期維持今天，由使用者確認，不沿用舊日期
  const frequent = useMemo(() => (expense ? [] : frequentExpenseInputs(shopping, archives, 10)), [expense, shopping, archives])
  const [applied, setApplied] = useState('')
  const pickFrequent = (x: FrequentExpenseInput) => {
    set({ title: x.title, cat: x.cat, customCat: x.customCat ?? '', payment: x.payment, store: x.store ?? '' })
    if (x.amt > 0) {
      setAmt(String(x.amt))
      setUnit('')
    }
    if (x.currency) setCurChoice(x.currency)
    if (x.payment || x.store) setMoreOpen(true)
    setApplied(t('shopping.frequent.applied', { title: x.title }))
    setError('')
  }
  // 複製到今天：每天都一樣的帳（例如通勤計程車）點開舊的那一筆按一下就好；原本已付款的，複製出來也是已付款
  const copyToToday = () => {
    if (!expense) return
    const st = useAppStore.getState()
    const id = st.addExpense(copyExpenseToDate(expense, toLocalISO()))
    if (expense.done) st.toggleExpense(id)
    showToast({
      message: t('shopping.copy.done', { title: expense.title }),
      action: { label: t('trash.undo'), onClick: () => useAppStore.getState().removeExpense(id) },
    })
    onClose()
  }
  // 刪除：不再跳確認視窗，直接刪除並在畫面下方提示「復原」（分期款退回的期數也會一起還原）
  const deleteExpense = () => {
    if (!expense) return
    const st = useAppStore.getState()
    const original =
      (archivedPeriodStart ? st.archives.find((a) => a.start === archivedPeriodStart)?.expenses.find((x) => x.id === expense.id) : st.shopping.find((x) => x.id === expense.id)) ?? expense
    const recurringBefore = original.recurringId ? st.recurring.find((r) => r.id === original.recurringId) : undefined
    if (archivedPeriodStart) removeArchivedExpense(archivedPeriodStart, original.id)
    else removeExpense(original.id)
    showToast({
      message: t('shopping.deleted', { title: original.title }),
      action: {
        label: t('trash.undo'),
        onClick: () => useAppStore.getState().restoreExpense(original, { archivedPeriodStart, recurring: recurringBefore }),
      },
    })
    onClose()
  }
  // 訂閱入帳的這一筆金額跟訂閱不同時，可以一併更新訂閱的金額；幣別不同（例如外幣換算後的實際扣款）或沒填金額時不提供
  const newAmt = Number(amt) || 0
  const canSyncSub = !!expense && !!linkedSub && newAmt > 0 && newAmt !== linkedSub.amount && cur === linkedSub.currency
  // 還沒手動勾選過時：這次改了金額、而且是最近一期才預設勾選，更正舊帳不會把訂閱改回舊價格
  const [syncSubChoice, setSyncSubChoice] = useState<boolean | null>(null)
  const latestSubExpense = useMemo(() => !!expense && isLatestSubscriptionExpense(expense, shopping, archives), [expense, shopping, archives])
  const syncSub = canSyncSub && (syncSubChoice ?? (latestSubExpense && newAmt !== expense.amt))
  // 固定支出帶入的這一筆也一樣，連同已經先加入、還沒付款的之後各期一起更新；範本金額是 0（每期金額不固定）時不預設勾選
  const recurringSync = useMemo(
    () => (expense && linkedRecurring ? recurringAmountSync(expense, linkedRecurring, shopping, archives, toLocalISO()) : null),
    [expense, linkedRecurring, shopping, archives],
  )
  const laterCount = recurringSync?.later.length ?? 0
  const canSyncRecurring =
    !!linkedRecurring && newAmt > 0 && newAmt !== linkedRecurring.amount && cur === linkedRecurring.currency && (!linkedRecurring.done || laterCount > 0)
  const [syncRecurringChoice, setSyncRecurringChoice] = useState<boolean | null>(null)
  const syncRecurring =
    canSyncRecurring && (syncRecurringChoice ?? (!!recurringSync?.isLatest && linkedRecurring.amount > 0 && newAmt !== expense?.amt))
  const pastPeriod = !archivedPeriodStart && draft.date && draft.date < currentPeriod.start ? periodOf(draft.date, cycleDay) : null

  // 有沒有改過：換到別筆之前要先存，按鈕文字也跟著說清楚
  const snapshot = JSON.stringify([draft, qty, unit, amt, curChoice, customSym, paid, syncSubChoice, syncRecurringChoice])
  const [initial] = useState(snapshot)
  const dirty = snapshot !== initial
  const pos = expense && stepIds ? stepIds.indexOf(expense.id) : -1

  /** 存檔；欄位不合格時顯示原因並回傳 false */
  const save = (): boolean => {
    const title = draft.title.trim()
    if (!title) {
      setError(t('shopping.form.titleRequired'))
      return false
    }
    if (!cur) {
      setError(t('currency.customRequired'))
      return false
    }
    const customCat = draft.cat === 'other' ? draft.customCat?.trim() || undefined : undefined
    const quantity = Number(qty)
    const unitPrice = unit.trim() === '' ? undefined : Number(unit)
    const data = {
      ...draft,
      title,
      store: draft.store.trim(),
      note: draft.note?.trim() || undefined,
      payment: draft.payment?.trim() || undefined,
      // 代購／代墊：清掉對象時，已結清的標記也一起清掉
      owedBy: draft.owedBy?.trim() || undefined,
      owedSettled: draft.owedBy?.trim() ? draft.owedSettled || undefined : undefined,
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
    if (syncRecurring && linkedRecurring && recurringSync) {
      const { id: recurringId, name, amount: before } = linkedRecurring
      const { later } = recurringSync
      updateRecurring(recurringId, { amount: newAmt })
      if (later.length > 0) updateExpenses(later.map((x) => x.id), { amt: newAmt })
      showToast({
        message: t('shopping.source.recurringSynced', { name, amount: formatCurrency(newAmt, cur, i18n.resolvedLanguage ?? 'zh-TW') }),
        action: {
          label: t('trash.undo'),
          onClick: () => {
            const st = useAppStore.getState()
            st.updateRecurring(recurringId, { amount: before })
            for (const x of later) st.updateExpenses([x.id], { amt: x.amt })
          },
        },
      })
    }
    if (syncSub && linkedSub) {
      const { id: subId, name, amount: before } = linkedSub
      updateSubscription(subId, { amount: newAmt })
      showToast({
        message: t('shopping.source.subscriptionSynced', { name, amount: formatCurrency(newAmt, cur, i18n.resolvedLanguage ?? 'zh-TW') }),
        action: { label: t('trash.undo'), onClick: () => useAppStore.getState().updateSubscription(subId, { amount: before }) },
      })
    }
    return true
  }
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (save()) onClose()
  }
  const step = (dir: StepDir) => {
    if (!dirty || save()) onStep(dir)
  }
  const canStep = { prev: pos > 0, next: pos >= 0 && !!stepIds && pos < stepIds.length - 1 }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()} title={expense ? t('shopping.form.editTitle') : t('shopping.form.newTitle')}>
      <form onSubmit={submit} className="grid gap-4">
        {pos >= 0 && stepIds && stepIds.length > 1 && (
          <div data-expense-steps className="flex flex-wrap items-center justify-between gap-2">
            <Button variant="ghost" className="min-h-11 px-3!" disabled={!canStep.prev} autoFocus={stepped === 'prev' && canStep.prev} onClick={() => step('prev')}>
              <span aria-hidden>‹ </span>
              {t(dirty ? 'shopping.seen.savePrev' : 'shopping.seen.prev')}
            </Button>
            <span role="status" className="text-xs font-semibold text-muted tabular-nums">
              {t('shopping.seen.position', { n: pos + 1, total: stepIds.length })}
            </span>
            <Button variant="ghost" className="min-h-11 px-3!" disabled={!canStep.next} autoFocus={stepped === 'next' && canStep.next} onClick={() => step('next')}>
              {t(dirty ? 'shopping.seen.saveNext' : 'shopping.seen.next')}
              <span aria-hidden> ›</span>
            </Button>
          </div>
        )}
        {onSwitchMode && (
          <AddModeTabs
            value="single"
            onChange={(m) => onSwitchMode(m, { title: draft.title, cat: draft.cat, customCat: draft.customCat, payment: draft.payment, store: draft.store, note: draft.note })}
          />
        )}
        {!expense && <FrequentExpenseChips items={frequent} onPick={pickFrequent} applied={applied} />}
        <Field label={t('shopping.form.title')} placeholder={t('shopping.form.titlePlaceholder')} value={draft.title} onChange={(e) => set({ title: e.target.value })} autoFocus={!focusAmount && !stepped} />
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
          <div className="grid gap-2">
            <StoreField value={draft.store} onChange={(store) => set({ store })} />
            <SavedPlaceChips selectedName={draft.store} onPick={(store) => set({ store })} />
          </div>
          <PaymentField value={draft.payment ?? ''} onChange={(payment) => set({ payment })} />
          <Field label={t('shopping.form.note')} placeholder={t('shopping.form.notePlaceholder')} value={draft.note ?? ''} onChange={(e) => set({ note: e.target.value })} />
          {/* 幫別人代購或代墊：填了對象，清單上就會標「待轉帳」，收回錢後在清單上點一下或在這裡勾「已結清」 */}
          <div className="grid gap-1.5" data-owed-field>
            <Field label={t('shopping.owed.field')} placeholder={t('shopping.owed.placeholder')} maxLength={40} value={draft.owedBy ?? ''} onChange={(e) => set({ owedBy: e.target.value })} />
            {draft.owedBy?.trim() ? (
              <label className="flex items-center gap-2 text-xs text-ink">
                <input type="checkbox" checked={!!draft.owedSettled} onChange={(e) => set({ owedSettled: e.target.checked })} className="size-4 accent-[color:var(--color-sage)]" />
                {t('shopping.owed.settledCheckbox')}
              </label>
            ) : (
              <p className="text-[length:calc(11px*var(--fs))] text-muted">{t('shopping.owed.hint')}</p>
            )}
          </div>
          <CardColorPicker bgColor={draft.bgColor} titleColor={draft.titleColor} previewText={draft.title.trim()} actual={expenseCardColors(draft)} onChange={set} />
          </div>
        </details>
        {expense && (linkedRecurring || linkedSub) && (
          // 固定支出或訂閱帶入的帳：金額、扣款日要改的話，直接回到原本的設定改，之後每一期都會跟著變
          <div data-expense-source className="flex flex-wrap items-center gap-2 rounded-(--radius-control) bg-sage-light/60 px-3 py-2 text-xs text-sage-dark">
            <span className="min-w-0 flex-1">{t(linkedRecurring ? 'shopping.source.fromRecurring' : 'shopping.source.fromSubscription', { name: linkedRecurring?.name ?? linkedSub?.name ?? '' })}</span>
            {linkedRecurring && onOpenRecurring && (
              <Button variant="ghost" data-open-recurring onClick={() => onOpenRecurring(linkedRecurring)}>
                {t('shopping.source.editRecurring')}
              </Button>
            )}
            {linkedSub && (
              <Button
                variant="ghost"
                data-open-subscription
                onClick={() => {
                  onClose()
                  navigate(`/subscriptions?open=${encodeURIComponent(linkedSub.id)}`)
                }}
              >
                {t('shopping.source.editSubscription')}
              </Button>
            )}
            {canSyncRecurring && linkedRecurring && (
              <label data-sync-recurring className="flex w-full items-center gap-2 text-ink">
                <input type="checkbox" checked={syncRecurring} onChange={(e) => setSyncRecurringChoice(e.target.checked)} className="size-4 shrink-0 accent-[color:var(--color-sage)]" />
                {t(laterCount > 0 ? 'shopping.source.syncRecurringLater' : 'shopping.source.syncRecurring', {
                  n: laterCount,
                  from: formatCurrency(linkedRecurring.amount, cur, i18n.resolvedLanguage ?? 'zh-TW'),
                  to: formatCurrency(newAmt, cur, i18n.resolvedLanguage ?? 'zh-TW'),
                })}
              </label>
            )}
            {canSyncSub && linkedSub && (
              <label data-sync-subscription className="flex w-full items-center gap-2 text-ink">
                <input type="checkbox" checked={syncSub} onChange={(e) => setSyncSubChoice(e.target.checked)} className="size-4 accent-[color:var(--color-sage)]" />
                {t('shopping.source.syncSubscription', {
                  from: formatCurrency(linkedSub.amount, cur, i18n.resolvedLanguage ?? 'zh-TW'),
                  to: formatCurrency(newAmt, cur, i18n.resolvedLanguage ?? 'zh-TW'),
                })}
              </label>
            )}
          </div>
        )}
        <div className="mt-2 flex flex-wrap gap-2">
          {expense && (
            <Button variant="ghost" data-expense-copy onClick={copyToToday}>
              {t('shopping.copy.button')}
            </Button>
          )}
          {expense && (
            <Button variant="danger" data-expense-delete onClick={deleteExpense}>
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
