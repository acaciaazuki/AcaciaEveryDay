import { useId, useMemo, useRef, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { EXPENSE_CATEGORIES, type ExpenseCategory } from '../core/categories'
import { monthCells, shiftMonth, weekdayNames } from '../core/calendar'
import { toLocalISO } from '../core/date'
import { EXPENSE_STYLE } from '../core/expenses'
import { currencyOptions, currencySymbol, CUSTOM_CURRENCY, formatMoney } from '../core/format'
import {
  copyPreviousAmount,
  datesWithSameTitle,
  expandDateRange,
  frequentExpenseInputs,
  frequentStores,
  MULTI_DAY_MAX,
  normalizeDates,
  parseAmount,
  planMultiDayExpenses,
  syncAmountRows,
  type AmountRow,
  type FrequentExpenseInput,
  type MultiDayError,
} from '../core/multiDayExpenses'
import { newId } from '../core/schema'
import { useCurrency } from '../hooks/useCurrency'
import { useAppStore } from '../store/useAppStore'
import { Button } from './Button'
import { CurrencyPicker } from './CurrencyPicker'
import { Dialog } from './Dialog'
import { Field } from './Field'
import { IconSelect } from './IconSelect'
import { MonthNav } from './MonthNav'
import { WeekDayPicker } from './WeekDayPicker'

/** 新增記帳的三種方式：單筆、多日（每天各一筆獨立記帳）、固定週期（固定支出範本） */
export type AddExpenseMode = 'single' | 'multi' | 'recurring'

/** 切換新增方式時帶過去的內容，不用重打名稱和分類 */
export interface AddExpenseCarry {
  title?: string
  cat?: ExpenseCategory
  customCat?: string
  payment?: string
  store?: string
  note?: string
}

const ALL_WEEK_DAYS = [0, 1, 2, 3, 4, 5, 6]

/** 新增記帳視窗最上方的「單筆／多日／固定週期」切換，三種方式各自獨立 */
export function AddModeTabs({ value, onChange }: { value: AddExpenseMode; onChange: (mode: AddExpenseMode) => void }) {
  const { t } = useTranslation()
  const modes: AddExpenseMode[] = ['single', 'multi', 'recurring']
  return (
    <div className="grid gap-1.5">
      <div role="group" aria-label={t('shopping.addMode.label')} data-add-mode className="flex rounded-full bg-oat p-0.5">
        {modes.map((m) => (
          <button
            key={m}
            type="button"
            aria-pressed={value === m}
            title={t(`shopping.addMode.${m}Hint`)}
            onClick={() => value !== m && onChange(m)}
            className={`min-h-9 flex-1 rounded-full px-3 text-xs font-bold whitespace-nowrap transition ${value === m ? 'bg-paper text-sage-dark shadow-soft' : 'text-muted hover:text-ink'}`}
          >
            {t(`shopping.addMode.${m}`)}
          </button>
        ))}
      </div>
      <p className="text-[length:calc(11px*var(--fs))] leading-relaxed text-muted">{t(`shopping.addMode.${value}Hint`)}</p>
    </div>
  )
}

/**
 * 新增記帳最上方的「常記品項」膠囊（單筆與多日新增共用）：依歷史出現次數排序，最多 10 顆；
 * 點一下帶入該品項最常用的分類、金額、幣別、付款方式與商店，applied 有值時在下方顯示已帶入的提示。
 */
export function FrequentExpenseChips({ items, onPick, applied }: { items: readonly FrequentExpenseInput[]; onPick: (item: FrequentExpenseInput) => void; applied?: string }) {
  const { t } = useTranslation()
  if (items.length === 0) return null
  return (
    <div data-frequent-expenses className="-mb-1 grid gap-1.5">
      <p className="text-[length:calc(11px*var(--fs))] font-medium text-muted">{t('shopping.frequent.label')}</p>
      <ul aria-label={t('shopping.frequent.label')} className="flex flex-wrap gap-1.5">
        {items.slice(0, 10).map((x) => (
          <li key={x.title} className="min-w-0 max-w-full">
            <button
              type="button"
              data-frequent-chip={x.title}
              aria-label={t('shopping.frequent.chip', { title: x.title, count: x.count })}
              title={t('shopping.frequent.chip', { title: x.title, count: x.count })}
              onClick={() => onPick(x)}
              className="inline-flex min-h-8 max-w-full items-center gap-1 truncate rounded-full border border-line bg-oat px-3 text-xs font-bold text-sage-dark hover:border-sage"
            >
              <span className="truncate">{x.title}</span>
              <small aria-hidden className="shrink-0 font-medium text-muted tabular-nums">×{x.count}</small>
            </button>
          </li>
        ))}
      </ul>
      {applied && (
        <p role="status" className="text-[length:calc(11px*var(--fs))] text-muted">
          {applied}
        </p>
      )}
    </div>
  )
}

/** 商店欄位的下拉建議：記帳裡出現過的商店，依次數多到少最多 20 筆（單筆與多日新增共用） */
export function StoreField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const { t } = useTranslation()
  const shopping = useAppStore((s) => s.shopping)
  const archives = useAppStore((s) => s.archives)
  const listId = `${useId()}-store`
  const stores = useMemo(() => frequentStores(shopping, archives, 20), [shopping, archives])
  return (
    <>
      <Field label={t('shopping.form.store')} placeholder={t('shopping.form.storePlaceholder')} list={listId} value={value} onChange={(e) => onChange(e.target.value)} />
      <datalist id={listId} data-store-suggestions>
        {stores.map((s) => (
          <option key={s} value={s} />
        ))}
      </datalist>
    </>
  )
}

/** 兩個選項的小切換（日期選法、金額模式共用），樣式跟記帳清單的篩選一致 */
function Segmented<V extends string>({ label, value, options, onChange }: { label: string; value: V; options: { value: V; label: string }[]; onChange: (v: V) => void }) {
  return (
    <div role="group" aria-label={label} className="flex w-fit rounded-full bg-oat p-0.5">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
          className={`min-h-8 rounded-full px-3 text-xs font-bold whitespace-nowrap transition ${value === o.value ? 'bg-paper text-sage-dark shadow-soft' : 'text-muted hover:text-ink'}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

/**
 * 多日新增：一次選好幾個日期，每一天各建立一筆獨立的記帳（不是固定週期，也不會合併成一筆總額）。
 * 流程：填名稱與分類 → 選日期（點選或日期區間＋星期）→ 金額（每筆相同或每筆不同）→ 付款方式與備註 → 預覽 → 確認新增。
 * 防呆：
 * - 預覽與實際新增用同一份計算結果（core/multiDayExpenses.ts 的 planMultiDayExpenses），看到的就是會建立的
 * - 確認按鈕按下後立刻鎖住；每次打開視窗有自己的提交代號，store 也會擋掉同一個代號的重送
 * - 寫入前整批檢查，有任何一筆不合格就一筆都不寫，並在視窗裡顯示錯誤，不會只新增一部分
 */
export function MultiDayExpenseDialog({
  carry,
  onSwitchMode,
  onCreated,
  onClose,
}: {
  carry?: AddExpenseCarry
  onSwitchMode: (mode: AddExpenseMode, carry: AddExpenseCarry) => void
  onCreated: (created: { ids: string[]; title: string; count: number }) => void
  onClose: () => void
}) {
  const { t, i18n } = useTranslation()
  const lng = i18n.resolvedLanguage ?? 'zh-TW'
  const defaultCurrency = useCurrency()
  const shopping = useAppStore((s) => s.shopping)
  const archives = useAppStore((s) => s.archives)
  const addExpenses = useAppStore((s) => s.addExpenses)
  const frequent = useMemo(() => frequentExpenseInputs(shopping, archives, 10), [shopping, archives])
  const options = useMemo(() => currencyOptions([...shopping, ...archives.flatMap((a) => a.expenses)].map((e) => e.currency ?? '')), [shopping, archives])
  // 每次打開視窗一個提交代號：連點或重送時 store 只會新增一次
  const [submitKey] = useState(() => newId())
  const submitting = useRef(false)
  const [busy, setBusy] = useState(false)

  const [title, setTitle] = useState(carry?.title ?? '')
  const [cat, setCat] = useState<ExpenseCategory>(carry?.cat ?? 'food')
  const [customCat, setCustomCat] = useState(carry?.customCat ?? '')
  const [payment, setPayment] = useState(carry?.payment ?? '')
  const [store, setStore] = useState(carry?.store ?? '')
  const [note, setNote] = useState(carry?.note ?? '')
  const [curChoice, setCurChoice] = useState(defaultCurrency)
  const [customSym, setCustomSym] = useState('')
  const cur = curChoice === CUSTOM_CURRENCY ? customSym.trim() : curChoice
  const sym = cur ? currencySymbol(cur, lng) : '?'

  // 日期：點選（可以跨月份）或日期區間＋指定星期
  const today = toLocalISO()
  const [dateMode, setDateMode] = useState<'pick' | 'range'>('pick')
  const [ym, setYm] = useState(() => ({ year: Number(today.slice(0, 4)), month: Number(today.slice(5, 7)) - 1 }))
  const [picked, setPicked] = useState<Set<string>>(() => new Set())
  const [rangeStart, setRangeStart] = useState(today)
  const [rangeEnd, setRangeEnd] = useState('')
  const [weekDays, setWeekDays] = useState<number[]>(ALL_WEEK_DAYS)
  const rangeDates = useMemo(() => (dateMode === 'range' && rangeEnd ? expandDateRange(rangeStart, rangeEnd, weekDays) : []), [dateMode, rangeStart, rangeEnd, weekDays])
  const dates = useMemo(() => (dateMode === 'pick' ? normalizeDates(picked) : rangeDates), [dateMode, picked, rangeDates])
  const rangeInvalid = dateMode === 'range' && !!rangeStart && !!rangeEnd && rangeEnd < rangeStart

  // 金額：每筆相同只填一次；每筆不同是日期與金額對照表，切換時沿用已填的金額
  const [amountMode, setAmountMode] = useState<'same' | 'diff'>('same')
  const [sameAmount, setSameAmount] = useState('')
  const [rowsState, setRowsState] = useState<AmountRow[]>([])
  const rows: AmountRow[] = useMemo(
    () => (amountMode === 'same' ? dates.map((date) => ({ date, amount: sameAmount })) : syncAmountRows(rowsState, dates, sameAmount)),
    [amountMode, dates, sameAmount, rowsState],
  )
  const setRowAmount = (date: string, amount: string) => setRowsState(rows.map((r) => (r.date === date ? { ...r, amount } : r)))
  const estimated = Math.round(rows.reduce((n, r) => n + (parseAmount(r.amount) ?? 0), 0) * 100) / 100

  const [extraOpen, setExtraOpen] = useState(() => !!(carry?.payment || carry?.note || carry?.store))
  const [applied, setApplied] = useState('')
  const [error, setError] = useState('')
  const [step, setStep] = useState<'form' | 'preview'>('form')

  const dateFmt = new Intl.DateTimeFormat(lng, { month: 'numeric', day: 'numeric', weekday: 'short' })
  const fmtDate = (iso: string) => dateFmt.format(new Date(`${iso}T00:00`))
  const money = (n: number) => formatMoney(n, lng, cur || defaultCurrency)
  const catLabel = cat === 'other' && customCat.trim() ? customCat.trim() : t(`expenseCat.${cat}`)
  const common = { title, cat, customCat, currency: cur, payment, store, note }
  const plan = planMultiDayExpenses(common, rows)
  const sameTitle = useMemo(() => (step === 'preview' ? datesWithSameTitle(shopping, archives, title, dates) : []), [step, shopping, archives, title, dates])

  const errorText = (e: MultiDayError, missing?: string[]) => {
    if (e === 'tooMany') return t('shopping.multi.err.tooMany', { max: MULTI_DAY_MAX })
    if (e === 'amountRequired' && missing?.length) return t('shopping.multi.err.amountMissing', { dates: missing.map(fmtDate).join('、') })
    return t(`shopping.multi.err.${e}`)
  }

  const togglePick = (iso: string) =>
    setPicked((prev) => {
      const next = new Set(prev)
      if (next.has(iso)) next.delete(iso)
      else next.add(iso)
      return next
    })

  const switchAmountMode = (m: 'same' | 'diff') => {
    // 從「每筆相同」切到「每筆不同」時，每一天先帶入剛才填的金額，再個別修改
    if (m === 'diff') setRowsState(syncAmountRows(rowsState, dates, sameAmount))
    setAmountMode(m)
  }

  // 常記品項：名稱、分類、每筆金額、幣別、付款方式與商店；日期不沿用，由使用者重新選
  const pickFrequent = (x: FrequentExpenseInput) => {
    setTitle(x.title)
    setCat(x.cat)
    setCustomCat(x.customCat ?? '')
    setPayment(x.payment ?? '')
    setStore(x.store ?? '')
    if (x.payment || x.store) setExtraOpen(true)
    if (x.amt > 0) {
      setSameAmount(String(x.amt))
      setRowsState(rows.map((r) => ({ ...r, amount: String(x.amt) })))
    }
    if (x.currency) setCurChoice(x.currency)
    setApplied(t('shopping.frequent.appliedMulti', { title: x.title }))
    setError('')
  }

  const toPreview = (e: FormEvent) => {
    e.preventDefault()
    if (rangeInvalid) return setError(t('shopping.multi.err.rangeInvalid'))
    if (dateMode === 'range' && rangeDates.length > MULTI_DAY_MAX) return setError(errorText('tooMany'))
    if (!cur) return setError(t('currency.customRequired'))
    if (!plan.ok) return setError(errorText(plan.error, plan.dates))
    setError('')
    setStep('preview')
  }

  const confirm = () => {
    // 已經送出過就不再處理（連點、Enter 連按）
    if (submitting.current || !plan.ok) return
    submitting.current = true
    setBusy(true)
    const r = addExpenses(plan.items, submitKey)
    if (!r.ok) {
      // 整批都沒有寫入：留在預覽畫面讓使用者知道，可以返回修改後再試
      submitting.current = false
      setBusy(false)
      setError(t('shopping.multi.err.invalid'))
      return
    }
    onCreated({ ids: r.ids, title: title.trim(), count: r.ids.length })
    onClose()
  }

  const carryOut = (): AddExpenseCarry => ({ title, cat, customCat, payment, store, note })

  return (
    <Dialog open onOpenChange={(o) => !o && !busy && onClose()} title={step === 'preview' ? t('shopping.multi.previewTitle', { count: dates.length }) : t('shopping.form.newTitle')}>
      {step === 'form' ? (
        <form onSubmit={toPreview} className="grid gap-4" data-multi-day-form>
          <AddModeTabs value="multi" onChange={(m) => onSwitchMode(m, carryOut())} />
          <FrequentExpenseChips items={frequent} onPick={pickFrequent} applied={applied} />
          <Field label={t('shopping.multi.name')} placeholder={t('shopping.multi.namePlaceholder')} value={title} onChange={(e) => setTitle(e.target.value)} autoFocus />
          <IconSelect
            label={t('shopping.form.cat')}
            value={cat}
            options={EXPENSE_CATEGORIES.map((c) => ({ value: c, label: t(`expenseCat.${c}`), icon: EXPENSE_STYLE[c].icon, bg: EXPENSE_STYLE[c].bg }))}
            onChange={setCat}
          />
          {cat === 'other' && <Field label={t('shopping.form.customCat')} placeholder={t('shopping.form.customCatPlaceholder')} value={customCat} onChange={(e) => setCustomCat(e.target.value)} />}

          <fieldset className="grid gap-2.5 rounded-(--radius-control) border border-line p-3" data-multi-dates>
            <legend className="px-1 text-xs font-medium text-muted">{t('shopping.multi.dates')}</legend>
            <Segmented
              label={t('shopping.multi.dates')}
              value={dateMode}
              options={[
                { value: 'pick', label: t('shopping.multi.datesPick') },
                { value: 'range', label: t('shopping.multi.datesRange') },
              ]}
              onChange={setDateMode}
            />
            {dateMode === 'pick' ? (
              <>
                <MonthNav year={ym.year} month={ym.month} onShift={(d) => setYm(shiftMonth(ym.year, ym.month, d))} />
                {/* 手機上手指也好點：每格至少 40px */}
                <div className="grid grid-cols-7 gap-1 text-center">
                  {weekdayNames(lng).map((w, i) => (
                    <span key={i} className="text-[length:calc(10px*var(--fs))] font-bold text-muted">
                      {w}
                    </span>
                  ))}
                  {monthCells(ym.year, ym.month).map((iso, i) =>
                    iso ? (
                      <button
                        key={iso}
                        type="button"
                        aria-pressed={picked.has(iso)}
                        aria-label={iso}
                        onClick={() => togglePick(iso)}
                        className={`mx-auto grid size-10 place-items-center rounded-full text-xs font-semibold ${picked.has(iso) ? 'bg-sage text-on-sage' : iso === today ? 'ring-1 ring-sage hover:bg-sage-light' : 'hover:bg-sage-light'}`}
                      >
                        {Number(iso.slice(8))}
                      </button>
                    ) : (
                      <span key={`pad-${i}`} />
                    ),
                  )}
                </div>
              </>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-3">
                  <Field label={t('shopping.multi.rangeStart')} type="date" value={rangeStart} onChange={(e) => setRangeStart(e.target.value)} />
                  <Field label={t('shopping.multi.rangeEnd')} type="date" min={rangeStart || undefined} value={rangeEnd} onChange={(e) => setRangeEnd(e.target.value)} />
                </div>
                <div className="grid gap-1.5 text-xs font-medium text-muted">
                  {t('shopping.multi.rangeDays')}
                  <WeekDayPicker baseISO={rangeStart} value={weekDays} onChange={setWeekDays} />
                </div>
                {rangeInvalid && <p className="text-xs text-[color:var(--hc-text-c2583d)]">{t('shopping.multi.err.rangeInvalid')}</p>}
              </>
            )}
            <p className="text-[length:calc(11px*var(--fs))] font-semibold text-sage-dark" data-multi-count>
              {rangeDates.length > MULTI_DAY_MAX ? t('shopping.multi.err.tooMany', { max: MULTI_DAY_MAX }) : t('shopping.multi.selected', { count: dates.length })}
            </p>
            {/* 已選日期（含其他月份）依日期排序，可以單獨移除；日期區間只看筆數與下方的對照表 */}
            {dateMode === 'pick' && dates.length > 0 && (
              <ul aria-label={t('shopping.multi.selectedList')} className="flex max-h-28 flex-wrap gap-1.5 overflow-y-auto">
                {dates.map((iso) => {
                  const label = fmtDate(iso)
                  return (
                    <li key={iso} className="inline-flex items-center gap-1 rounded-full bg-sage-light py-0.5 pr-1 pl-2.5 text-[length:calc(11px*var(--fs))] font-semibold text-sage-dark">
                      {label}
                      <button type="button" aria-label={t('shopping.multi.removeDate', { date: label })} onClick={() => togglePick(iso)} className="tap-target grid size-6 place-items-center rounded-full hover:bg-mint">
                        ×
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}
          </fieldset>

          <fieldset className="grid gap-2.5 rounded-(--radius-control) border border-line p-3" data-multi-amounts>
            <legend className="px-1 text-xs font-medium text-muted">{t('shopping.multi.amountMode')}</legend>
            <Segmented
              label={t('shopping.multi.amountMode')}
              value={amountMode}
              options={[
                { value: 'same', label: t('shopping.multi.amountSame') },
                { value: 'diff', label: t('shopping.multi.amountDiff') },
              ]}
              onChange={switchAmountMode}
            />
            <div className="grid grid-cols-2 gap-3">
              {amountMode === 'same' ? (
                <Field
                  label={t('common.withCurrency', { label: t('shopping.multi.amountEach'), sym })}
                  type="number"
                  inputMode="decimal"
                  min={0}
                  step="any"
                  placeholder="0"
                  value={sameAmount}
                  onChange={(e) => setSameAmount(e.target.value)}
                />
              ) : null}
              <CurrencyPicker value={curChoice} custom={customSym} options={options} onChange={setCurChoice} onCustomChange={setCustomSym} />
            </div>
            {amountMode === 'diff' &&
              (rows.length === 0 ? (
                <p className="text-[length:calc(11px*var(--fs))] text-muted">{t('shopping.multi.pickDatesFirst')}</p>
              ) : (
                <ul aria-label={t('shopping.multi.amountDiff')} data-amount-rows className="grid max-h-64 gap-1.5 overflow-y-auto pr-1">
                  {rows.map((r, i) => {
                    const label = fmtDate(r.date)
                    return (
                      <li key={r.date} className="grid grid-cols-[minmax(5.5rem,auto)_1fr_auto] items-center gap-2">
                        <span className="text-xs font-semibold tabular-nums">{label}</span>
                        <input
                          aria-label={t('shopping.multi.amountFor', { date: label })}
                          type="number"
                          inputMode="decimal"
                          min={0}
                          step="any"
                          placeholder="0"
                          value={r.amount}
                          onChange={(e) => setRowAmount(r.date, e.target.value)}
                          className="h-10 w-full min-w-0 rounded-(--radius-control) border border-line bg-oat px-3 text-sm tabular-nums outline-none focus:border-sage"
                        />
                        <button
                          type="button"
                          aria-label={t('shopping.multi.copyPrevLabel', { date: label })}
                          disabled={i === 0 || rows[i - 1]!.amount.trim() === ''}
                          onClick={() => setRowsState(copyPreviousAmount(rows, i))}
                          className="h-10 rounded-full border border-line bg-paper px-3 text-xs font-bold text-sage-dark hover:border-sage disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          {t('shopping.multi.copyPrev')}
                        </button>
                      </li>
                    )
                  })}
                </ul>
              ))}
          </fieldset>

          {/* 付款方式與備註：每一筆都會套用；不常改的欄位收起來，介面不會一次太多 */}
          <details open={extraOpen} onToggle={(e) => setExtraOpen(e.currentTarget.open)} data-multi-extra className="group rounded-(--radius-control) border border-line">
            <summary className="cursor-pointer list-none px-4 py-2.5 text-xs font-bold text-muted select-none hover:text-sage-dark [&::-webkit-details-marker]:hidden">
              <span aria-hidden className="mr-1 inline-block transition-transform group-open:rotate-90">›</span>
              {t('shopping.multi.extra')}
              {!extraOpen && (payment.trim() || store.trim() || note.trim()) && <span className="ml-1.5 font-normal">{[store.trim(), payment.trim(), note.trim()].filter(Boolean).join(' · ')}</span>}
            </summary>
            <div className="grid gap-4 border-t border-line px-4 pt-3 pb-4">
              <StoreField value={store} onChange={setStore} />
              <PaymentField value={payment} onChange={setPayment} />
              <Field label={t('shopping.form.note')} placeholder={t('shopping.form.notePlaceholder')} value={note} onChange={(e) => setNote(e.target.value)} />
            </div>
          </details>

          {/* 新增前就看得到筆數與總金額 */}
          <p role="status" data-multi-summary className="rounded-(--radius-control) bg-sage-light/70 px-3 py-2 text-sm font-bold text-sage-dark tabular-nums">
            {dates.length === 0 ? t('shopping.multi.summaryEmpty') : t('shopping.multi.summary', { count: dates.length, total: money(estimated) })}
          </p>
          {error && <p role="alert" className="-mt-2 text-xs text-[color:var(--hc-text-c2583d)]">{error}</p>}
          <div className="flex gap-2">
            <Button variant="ghost" className="ml-auto" onClick={onClose}>
              {t('common.cancel')}
            </Button>
            <Button type="submit">{t('shopping.multi.preview', { count: dates.length })}</Button>
          </div>
        </form>
      ) : (
        plan.ok && (
          <div className="grid gap-4" data-multi-preview>
            <div className="rounded-(--radius-control) border border-line bg-oat/60 px-4 py-3">
              <p className="font-bold">{title.trim()}</p>
              <p className="mt-0.5 text-xs text-muted">{[catLabel, store.trim(), payment.trim(), note.trim()].filter(Boolean).join(' · ')}</p>
            </div>
            <ul aria-label={t('shopping.multi.previewList')} className="grid max-h-72 divide-y divide-line overflow-y-auto rounded-(--radius-control) border border-line">
              {plan.items.map((x) => (
                <li key={x.date} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
                  <span className="tabular-nums">{fmtDate(x.date)}</span>
                  <span className="font-semibold tabular-nums">{money(x.amt)}</span>
                </li>
              ))}
            </ul>
            <p data-multi-total className="flex items-baseline justify-between gap-3 rounded-(--radius-control) bg-sage-light/70 px-3 py-2 font-extrabold text-sage-dark tabular-nums">
              <span>{t('shopping.multi.totalCount', { count: plan.items.length })}</span>
              <span>{money(plan.total)}</span>
            </p>
            {sameTitle.length > 0 && (
              <p role="note" data-same-title-warn className="rounded-(--radius-control) border border-line px-3 py-2 text-xs leading-relaxed text-[color:var(--hc-text-c2583d)]">
                {t('shopping.multi.sameTitleWarn', { dates: sameTitle.map(fmtDate).join('、') })}
              </p>
            )}
            <p className="text-[length:calc(11px*var(--fs))] leading-relaxed text-muted">{t('shopping.multi.previewHint')}</p>
            {error && <p role="alert" className="text-xs text-[color:var(--hc-text-c2583d)]">{error}</p>}
            <div className="flex gap-2">
              <Button variant="ghost" disabled={busy} onClick={() => {
                  setStep('form')
                  setError('')
                }}>
                {t('shopping.multi.back')}
              </Button>
              <Button className="ml-auto" disabled={busy} aria-busy={busy} onClick={confirm}>
                {t('shopping.multi.confirm', { count: plan.items.length })}
              </Button>
            </div>
          </div>
        )
      )}
    </Dialog>
  )
}

/** 付款方式：自由輸入，下拉建議常見的方式與用過的值（單筆與多日新增共用） */
export function PaymentField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const { t } = useTranslation()
  const shopping = useAppStore((s) => s.shopping)
  const archives = useAppStore((s) => s.archives)
  const listId = `${useId()}-pay`
  const suggestions = useMemo(() => {
    const used = [...shopping, ...archives.flatMap((a) => a.expenses)].map((e) => e.payment?.trim() ?? '').filter(Boolean)
    return [...new Set([...used, ...t('subs.paymentSuggest').split('|')])]
  }, [shopping, archives, t])
  return (
    <>
      <Field label={t('shopping.form.payment')} placeholder={t('shopping.form.paymentPlaceholder')} list={listId} value={value} onChange={(e) => onChange(e.target.value)} />
      <datalist id={listId}>
        {suggestions.map((p) => (
          <option key={p} value={p} />
        ))}
      </datalist>
    </>
  )
}
