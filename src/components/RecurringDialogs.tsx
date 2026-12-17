import { useMemo, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { EXPENSE_CATEGORIES } from '../core/categories'
import { EXPENSE_STYLE, expenseCardColors } from '../core/expenses'
import { CardColorPicker } from './CardColorPicker'
import { currencyOptions, currencySymbol, CUSTOM_CURRENCY, formatMoney } from '../core/format'
import { BATCH_COUNT_MAX, BATCH_MONTHS_MAX, batchCountOf, dueInBatch, freqOf, importedKeys, planImport, progressOf, type PlannedMonth } from '../core/recurring'
import { scheduleText } from '../core/recurringText'
import { billingPeriod, type BillingPeriod } from '../core/expenses'
import { toLocalISO } from '../core/date'
import { useCycleStartDay } from '../hooks/useCycleStartDay'
import { useNow } from '../hooks/useNow'
import { RECURRING_FREQS, type Expense, type Recurring, type RecurringFreq } from '../core/schema'
import { useCurrency } from '../hooks/useCurrency'
import { useAppStore, type RecurringInput } from '../store/useAppStore'
import { Icon } from './AcaciaIcons'
import { Button } from './Button'
import { CurrencyPicker } from './CurrencyPicker'
import { Dialog } from './Dialog'
import { Field } from './Field'
import { IconSelect } from './IconSelect'
import { AddModeTabs, type AddExpenseCarry, type AddExpenseMode } from './MultiDayExpenseDialog'
import { useThemedColors } from '../theme/useThemedColors'

const catLabelOf = (t: (k: string) => string, r: Pick<Recurring, 'cat' | 'customCat'>) => (r.cat === 'other' && r.customCat ? r.customCat : t(`expenseCat.${r.cat}`))
const pill = 'inline-flex items-center rounded-full px-2 py-0.5 text-[length:calc(10px*var(--fs))] font-bold'

/** 這次會產生的期數範圍，例如「本次第 3–5 期」 */
const rangeOf = (plan: PlannedMonth[]) => {
  const nums = plan.map((m) => m.installment).filter((n): n is number => n != null)
  return nums.length ? { from: nums[0]!, to: nums[nums.length - 1]! } : null
}

interface Row {
  checked: boolean
  amount: string
}

/**
 * 固定支出：範本清單與批次帶入合併成同一個視窗。
 * - 本期還沒加入的範本預設勾選，按一次「確認加入」就帶入；需要時可直接在列上改這次的金額
 * - 點範本名稱旁的「編輯」改範本；已完成的範本收在最下方
 * - 新增範本走「新增記帳」的「固定週期」分頁（存檔時就會帶入第一批），這裡不再另開一條流程
 */
export function RecurringImportDialog({
  period,
  todayISO,
  onEdit,
  onAdd,
  onClose,
  onImported,
}: {
  period: BillingPeriod
  todayISO: string
  onEdit: (r: Recurring) => void
  onAdd: () => void
  onClose: () => void
  /** later：其中屬於之後各期的筆數（到期才出現在記帳清單） */
  onImported: (count: number, completed: string[], later: number) => void
}) {
  const { t, i18n } = useTranslation()
  const tc = useThemedColors()
  const lng = i18n.resolvedLanguage ?? 'zh-TW'
  const recurring = useAppStore((s) => s.recurring)
  const shopping = useAppStore((s) => s.shopping)
  const archives = useAppStore((s) => s.archives)
  const importRecurring = useAppStore((s) => s.importRecurring)
  const active = useMemo(() => recurring.filter((r) => !r.done).sort((a, b) => a.day - b.day), [recurring])
  const finished = recurring.filter((r) => r.done)
  const keys = useMemo(() => importedKeys(shopping, archives), [shopping, archives])
  // 每個範本這次會產生哪些扣款（依批次次數，略過已加入的）；空的代表都加過了
  const plans = useMemo(() => new Map(active.map((r) => [r.id, planImport(r, period, keys)])), [active, period, keys])
  const planOf = (r: Recurring) => plans.get(r.id) ?? []
  const [rows, setRows] = useState<Record<string, Row>>(() =>
    Object.fromEntries(active.map((r) => [r.id, { checked: planOf(r).length > 0, amount: String(r.amount) }])),
  )
  // 編輯完範本回來時金額跟著範本；新範本預設勾選
  const row = (r: Recurring): Row => rows[r.id] ?? { checked: planOf(r).length > 0, amount: String(r.amount) }
  const setRow = (r: Recurring, patch: Partial<Row>) => setRows((all) => ({ ...all, [r.id]: { ...row(r), ...patch } }))
  const available = active.filter((r) => planOf(r).length > 0)
  const picked = available.filter((r) => row(r).checked)
  const recordCount = picked.reduce((n, r) => n + planOf(r).length, 0)
  const allChecked = available.length > 0 && picked.length === available.length

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const { count, completed, later } = importRecurring(
      picked.map((r) => ({ id: r.id, amount: Number(row(r).amount) || 0, note: r.note })),
      todayISO,
    )
    onImported(count, completed, later)
    onClose()
  }

  const editButton = (r: Recurring) => (
    <button
      type="button"
      onClick={() => onEdit(r)}
      aria-label={t('recurring.editNamed', { name: r.name })}
      className="shrink-0 rounded-full border border-line bg-paper px-2.5 py-0.5 text-[length:calc(11px*var(--fs))] font-bold text-sage-dark hover:border-sage"
    >
      {t('recurring.edit')}
    </button>
  )

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()} title={t('recurring.importTitle')}>
      {recurring.length === 0 ? (
        <div className="grid gap-4">
          <p className="text-sm text-muted">{t('recurring.empty')}</p>
          <div className="flex gap-2">
            <Button variant="ghost" className="ml-auto" onClick={onClose}>
              {t('common.cancel')}
            </Button>
            <Button onClick={onAdd}>{t('recurring.add')}</Button>
          </div>
        </div>
      ) : (
        <form onSubmit={submit} className="grid gap-4">
          <p className="-mt-1 text-[length:calc(12px*var(--fs))] text-muted">{t('recurring.importHint', { start: period.start, end: period.end })}</p>
          {available.length > 1 && (
            <div className="-mt-1 flex">
              <Button
                variant="ghost"
                onClick={() => setRows((all) => ({ ...all, ...Object.fromEntries(available.map((r) => [r.id, { ...row(r), checked: !allChecked }])) }))}
              >
                {allChecked ? t('recurring.selectNone') : t('recurring.selectAll')}
              </Button>
            </div>
          )}
          {active.length > 0 && available.length === 0 && <p className="rounded-xl bg-sage-light px-3 py-2 text-[length:calc(12px*var(--fs))] text-sage-dark">{t('recurring.allAdded')}</p>}
          <ul className="grid gap-2.5">
            {active.map((r) => {
              const st = EXPENSE_STYLE[r.cat]
              const colors = expenseCardColors(r)
              const sc = tc.picked(r.bgColor, r.titleColor) ?? tc.card(colors.bg, colors.text)
              const plan = planOf(r)
              const added = plan.length === 0
              const times = batchCountOf(r)
              const v = row(r)
              const on = !added && v.checked
              const prog = progressOf(r)
              const range = rangeOf(plan)
              const sym = currencySymbol(r.currency, lng)
              return (
                <li key={r.id} className={`rounded-xl border border-l-4 border-line p-3 ${added ? 'opacity-70' : ''}`} {...tc.pickedAttr(r.bgColor, r.titleColor)} style={{ background: sc.bg, color: sc.text, borderLeftColor: tc.fg(st.fg) }}>
                  <div className="flex items-start gap-2.5">
                    <input
                      type="checkbox"
                      className="mt-1 size-4 shrink-0 accent-sage"
                      aria-label={r.name}
                      checked={on}
                      disabled={added}
                      onChange={(e) => setRow(r, { checked: e.target.checked })}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <strong className="text-sm" style={{ color: sc.text }}>
                          {r.name}
                        </strong>
                        {prog && <span className={`${pill} bg-paper text-[color:var(--hc-text-55645d)]`}>{t('recurring.progress', prog)}</span>}
                        {added && <span className={`${pill} bg-sage text-on-sage`}>{t(times > 1 ? 'recurring.addedBatch' : 'recurring.added')}</span>}
                      </div>
                      <small className="mt-0.5 block text-[length:calc(11px*var(--fs))] text-[color:var(--hc-text-55645d)]">
                        <Icon name={st.icon} className="size-[1.5em]" /> {catLabelOf(t, r)} · {scheduleText(r, t, lng)}
                        {times > 1 && ` · ${t('recurring.batchPill', { count: times })}`}
                        {!on && ` · ${formatMoney(r.amount, lng, r.currency)}`}
                      </small>
                      {!added && (
                        <small className="mt-1 block text-[length:calc(11px*var(--fs))] text-sage-dark" data-testid={`plan-${r.id}`}>
                          {plan.length === 1 ? t('recurring.due', { date: plan[0]!.date }) : t('recurring.dueMany', { count: plan.length, dates: plan.map((m) => m.date.slice(5).replace('-', '/')).join('、') })}
                          {range && ` · ${range.from === range.to ? t('recurring.willAddOne', { n: range.from }) : t('recurring.willAddRange', range)}`}
                          {range && prog && range.to === prog.total && ` · ${t('recurring.willFinish')}`}
                        </small>
                      )}
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1.5">
                      {editButton(r)}
                      {on && (
                        <label className="flex items-center gap-1 text-[length:calc(11px*var(--fs))] text-[color:var(--hc-text-55645d)]">
                          <span aria-hidden>{sym}</span>
                          <input
                            aria-label={t('common.withCurrency', { label: t(plan.length > 1 ? 'recurring.amountEach' : 'recurring.amount'), sym })}
                            type="number"
                            inputMode="decimal"
                            min={0}
                            step="any"
                            value={v.amount}
                            onChange={(e) => setRow(r, { amount: e.target.value })}
                            className="w-24 rounded-(--radius-control) border border-line bg-field px-2 py-1 text-right text-sm text-ink tabular-nums outline-none focus:border-sage"
                          />
                        </label>
                      )}
                    </div>
                  </div>
                </li>
              )
            })}
          </ul>
          {finished.length > 0 && (
            <details className="group rounded-xl border border-line" data-recurring-finished>
              <summary className="cursor-pointer list-none px-3 py-2 text-xs font-bold text-muted select-none hover:text-sage-dark [&::-webkit-details-marker]:hidden">
                <span aria-hidden className="mr-1 inline-block transition-transform group-open:rotate-90">›</span>
                {t('recurring.finished', { count: finished.length })}
              </summary>
              <ul className="grid gap-1.5 border-t border-line p-3">
                {finished.map((r) => {
                  const prog = progressOf(r)
                  return (
                    <li key={r.id} className="flex items-center gap-2 text-[length:calc(12px*var(--fs))] text-muted">
                      <span className="min-w-0 flex-1 truncate">
                        {r.name} · {t(prog && prog.paid >= prog.total ? 'recurring.paidOff' : 'recurring.done')}
                      </span>
                      {editButton(r)}
                    </li>
                  )
                })}
              </ul>
            </details>
          )}
          <div className="flex flex-wrap gap-2">
            <Button variant="ghost" onClick={onAdd}>
              {t('recurring.add')}
            </Button>
            <Button variant="ghost" className="ml-auto" onClick={onClose}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" disabled={recordCount === 0}>
              {t('recurring.confirm', { count: recordCount })}
            </Button>
          </div>
        </form>
      )}
    </Dialog>
  )
}

/** 新增範本後立刻帶入的結果（跟批次加入一樣回報筆數） */
export interface RecurringCreated {
  name: string
  count: number
  completed: string[]
  later: number
}

/**
 * 新增／編輯一個固定支出範本。
 * 從「新增記帳」的「固定週期」分頁打開時（有 onSwitchMode）：上方可以切回單筆或多日，
 * 存檔時預設一併把這一批扣款帶入記帳清單，不用再另外打開批次加入。
 */
export function RecurringFormDialog({
  item,
  onDone,
  carry,
  onSwitchMode,
  onCreated,
}: {
  item: Recurring | null
  onDone: () => void
  /** 從單筆或多日切過來時帶過來的名稱、分類、備註 */
  carry?: AddExpenseCarry
  /** 新增記帳流程才有：切換單筆／多日／固定週期 */
  onSwitchMode?: (mode: AddExpenseMode, carry: AddExpenseCarry) => void
  onCreated?: (created: RecurringCreated) => void
}) {
  const { t, i18n } = useTranslation()
  const lng = i18n.resolvedLanguage ?? 'zh-TW'
  const defaultCurrency = useCurrency()
  const recurring = useAppStore((s) => s.recurring)
  const shopping = useAppStore((s) => s.shopping)
  const addRecurring = useAppStore((s) => s.addRecurring)
  const importRecurring = useAppStore((s) => s.importRecurring)
  const updateRecurring = useAppStore((s) => s.updateRecurring)
  const removeRecurring = useAppStore((s) => s.removeRecurring)
  const options = useMemo(() => currencyOptions([...recurring.map((r) => r.currency), ...shopping.map((e) => e.currency ?? '')]), [recurring, shopping])
  const [curChoice, setCurChoice] = useState(item?.currency ?? defaultCurrency)
  const [customSym, setCustomSym] = useState('')
  const cur = curChoice === CUSTOM_CURRENCY ? customSym.trim() : curChoice
  const sym = cur ? currencySymbol(cur, lng) : '?'
  const [name, setName] = useState(item?.name ?? carry?.title ?? '')
  const [cat, setCat] = useState<Recurring['cat']>(item?.cat ?? carry?.cat ?? 'housing')
  const [customCat, setCustomCat] = useState(item?.customCat ?? carry?.customCat ?? '')
  const [amount, setAmount] = useState(item ? String(item.amount) : '')
  const [day, setDay] = useState(String(item?.day ?? 10))
  const [freq, setFreq] = useState<RecurringFreq>(item ? freqOf(item) : 'monthly')
  const [start, setStart] = useState(() => item?.start ?? toLocalISO())
  const [note, setNote] = useState(item?.note ?? carry?.note ?? '')
  // 新增記帳流程：存檔時一併帶入這一批（預設打開，關掉就只存範本）
  const [importNow, setImportNow] = useState(true)
  const inAddFlow = !item && !!onSwitchMode
  const [hasInst, setHasInst] = useState(Boolean(item?.installments))
  const [total, setTotal] = useState(String(item?.installments?.total ?? 6))
  // 表單上填「已付到第幾期」（0 起），存回去是 next = 已付 + 1
  const [paid, setPaid] = useState(String(item?.installments ? item.installments.next - 1 : 0))
  const [times, setTimes] = useState(String(item ? batchCountOf(item) : 1))
  const [done, setDone] = useState(item?.done ?? false)
  const [colors, setColors] = useState<{ bgColor?: string; titleColor?: string }>({ bgColor: item?.bgColor, titleColor: item?.titleColor })
  const [error, setError] = useState('')
  const countMax = BATCH_COUNT_MAX[freq]
  const cycleDay = useCycleStartDay()
  const now = useNow()
  // 依目前填的頻率與次數，預覽這次批次會加入哪幾天
  const preview = useMemo(() => {
    const n = Number(times)
    if (!Number.isInteger(n) || n < 1 || n > countMax) return null
    if (freq !== 'monthly' && !/^\d{4}-\d{2}-\d{2}$/.test(start)) return null
    const d = Number(day)
    if (freq === 'monthly' && (!Number.isInteger(d) || d < 1 || d > 31)) return null
    const probe = { id: '', name: '', cat: 'other', amount: 0, currency: '', note: '', done: false, day: freq === 'monthly' ? d : 1, freq, start, batchMonths: 1, batchCount: n } satisfies Recurring
    return dueInBatch(probe, billingPeriod(now, cycleDay)).map((x) => x.date)
  }, [times, countMax, freq, start, day, cycleDay, now])

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const n = name.trim()
    if (!n) return setError(t('recurring.form.nameRequired'))
    if (!cur) return setError(t('currency.customRequired'))
    const monthly = freq === 'monthly'
    const startOk = /^\d{4}-\d{2}-\d{2}$/.test(start) && !Number.isNaN(new Date(`${start}T00:00`).getTime())
    if (!monthly && !startOk) return setError(t('recurring.form.startInvalid'))
    // 每月用填的扣款日；以月計算的頻率用首次扣款日的「日」；每週、隔週沿用原本的值（只拿來排序）
    const d = monthly ? Number(day) : freq === 'weekly' || freq === 'biweekly' ? (item?.day ?? 10) : Number(start.slice(8, 10))
    if (!Number.isInteger(d) || d < 1 || d > 31) return setError(t('recurring.form.dayInvalid'))
    const bc = Number(times)
    if (!Number.isInteger(bc) || bc < 1 || bc > countMax) return setError(t('recurring.form.batchInvalid', { max: countMax }))
    const tot = Number(total)
    const pd = Number(paid)
    if (hasInst && (!Number.isInteger(tot) || tot < 1)) return setError(t('recurring.form.totalInvalid'))
    // 已付到第幾期可以是 0（還沒開始付）到總期數（已付清）
    if (hasInst && (!Number.isInteger(pd) || pd < 0 || pd > tot)) return setError(t('recurring.form.paidInvalid'))
    const nx = pd + 1
    const data: RecurringInput = {
      name: n,
      cat,
      customCat: cat === 'other' ? customCat.trim() || undefined : undefined,
      amount: Math.max(0, Number(amount) || 0),
      currency: cur,
      day: d,
      freq,
      start: monthly ? undefined : start,
      batchCount: bc,
      // 舊版 App 只認得 batchMonths（1–12），一起存一份讓它讀得進來
      batchMonths: Math.min(bc, BATCH_MONTHS_MAX),
      note: note.trim(),
      installments: hasInst ? { total: tot, next: nx } : undefined,
      // 分期已經全部帶入完就算完成；手動勾選也可以
      done: done || (hasInst && nx > tot),
      bgColor: colors.bgColor,
      titleColor: colors.titleColor,
    }
    if (item) updateRecurring(item.id, data)
    else {
      const id = addRecurring(data)
      if (inAddFlow) {
        const r = importNow ? importRecurring([{ id, amount: data.amount, note: data.note }], toLocalISO(now)) : { count: 0, completed: [], later: 0 }
        onCreated?.({ name: n, ...r })
      }
    }
    onDone()
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onDone()} title={item ? t('recurring.form.editTitle') : inAddFlow ? t('shopping.form.newTitle') : t('recurring.form.newTitle')}>
      <form onSubmit={submit} className="grid gap-4">
        {inAddFlow && <AddModeTabs value="recurring" onChange={(m) => onSwitchMode!(m, { title: name, cat, customCat, note })} />}
        <Field label={t('recurring.form.name')} placeholder={t('recurring.form.namePlaceholder')} value={name} onChange={(e) => setName(e.target.value)} autoFocus />
        {error && <p className="-mt-2 text-xs text-[color:var(--hc-text-c2583d)]">{error}</p>}
        <IconSelect
          label={t('shopping.form.cat')}
          value={cat}
          options={EXPENSE_CATEGORIES.map((c) => ({ value: c, label: t(`expenseCat.${c}`), icon: EXPENSE_STYLE[c].icon, bg: EXPENSE_STYLE[c].bg }))}
          onChange={setCat}
        />
        {cat === 'other' && <Field label={t('shopping.form.customCat')} placeholder={t('shopping.form.customCatPlaceholder')} value={customCat} onChange={(e) => setCustomCat(e.target.value)} />}
        <div className="grid grid-cols-2 gap-3">
          <Field label={t('common.withCurrency', { label: t('recurring.form.amount'), sym })} type="number" inputMode="decimal" min={0} step="any" placeholder="0" value={amount} onChange={(e) => setAmount(e.target.value)} />
          <CurrencyPicker value={curChoice} custom={customSym} options={options} onChange={setCurChoice} onCustomChange={setCustomSym} />
        </div>
        <div className="grid gap-2">
          <label htmlFor="recurring-freq" className="text-xs font-medium text-muted">
            {t('recurring.form.freq')}
          </label>
          <select
            id="recurring-freq"
            className="w-full min-w-0 rounded-(--radius-control) border border-line bg-field px-3 py-2.5 text-sm text-ink outline-none focus:border-sage"
            value={freq}
            onChange={(e) => {
              const f = e.target.value as RecurringFreq
              setFreq(f)
              // 換頻率時次數超過新上限就自動調低
              if (Number(times) > BATCH_COUNT_MAX[f]) setTimes(String(BATCH_COUNT_MAX[f]))
            }}
          >
            {RECURRING_FREQS.map((f) => (
              <option key={f} value={f}>
                {t(`recurring.freq.${f}`)}
              </option>
            ))}
          </select>
        </div>
        {freq === 'monthly' ? (
          <div className="grid gap-1.5">
            <Field label={t('recurring.form.day')} type="number" inputMode="numeric" min={1} max={31} step={1} value={day} onChange={(e) => setDay(e.target.value)} />
            <p className="text-[length:calc(11px*var(--fs))] text-muted">{t('recurring.form.dayHint')}</p>
          </div>
        ) : (
          <div className="grid gap-1.5">
            <Field label={t('recurring.form.start')} type="date" value={start} onChange={(e) => setStart(e.target.value)} />
            <p className="text-[length:calc(11px*var(--fs))] text-muted">{t('recurring.form.startHint')}</p>
          </div>
        )}
        <div className="grid gap-1.5">
          <Field
            label={t('recurring.form.batchCount')}
            type="number"
            inputMode="numeric"
            min={1}
            max={countMax}
            step={1}
            value={times}
            onChange={(e) => setTimes(e.target.value)}
          />
          <p className="text-[length:calc(11px*var(--fs))] text-muted">{t('recurring.form.batchHint', { max: countMax })}</p>
          {preview && (
            <p className="rounded-xl bg-sage-light px-3 py-2 text-[length:calc(12px*var(--fs))] text-sage-dark" data-testid="batch-preview">
              {t('recurring.form.batchPreview', { count: preview.length, from: preview[0], to: preview[preview.length - 1] })}
            </p>
          )}
          {inAddFlow && (
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" className="size-4 accent-sage" checked={importNow} onChange={(e) => setImportNow(e.target.checked)} />
              {t('recurring.form.importNow')}
            </label>
          )}
        </div>
        <Field label={t('recurring.form.note')} placeholder={t('recurring.form.notePlaceholder')} value={note} onChange={(e) => setNote(e.target.value)} />
        <CardColorPicker
          bgColor={colors.bgColor}
          titleColor={colors.titleColor}
          previewText={name.trim()}
          actual={expenseCardColors({ cat, ...colors })}
          onChange={(p) => setColors((c) => ({ ...c, ...p }))}
        />
        <fieldset className="grid gap-3 rounded-xl border border-line p-3">
          <label className="flex items-center gap-2 text-sm font-semibold">
            <input type="checkbox" className="size-4 accent-sage" checked={hasInst} onChange={(e) => setHasInst(e.target.checked)} />
            {t('recurring.form.installments')}
          </label>
          {hasInst && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <Field label={t('recurring.form.total')} type="number" inputMode="numeric" min={1} step={1} value={total} onChange={(e) => setTotal(e.target.value)} />
                <Field label={t('recurring.form.paid')} type="number" inputMode="numeric" min={0} max={Number(total) || undefined} step={1} value={paid} onChange={(e) => setPaid(e.target.value)} />
              </div>
              <InstallmentStatus total={total} paid={paid} />
              <p className="text-[length:calc(11px*var(--fs))] text-muted">{t('recurring.form.installmentHint')}</p>
            </>
          )}
        </fieldset>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" className="size-4 accent-sage" checked={done} onChange={(e) => setDone(e.target.checked)} />
          {t('recurring.form.done')}
        </label>
        <div className="mt-2 flex gap-2">
          {item && (
            <Button
              variant="danger"
              onClick={() => {
                removeRecurring(item.id)
                onDone()
              }}
            >
              {t('common.delete')}
            </Button>
          )}
          <Button variant="ghost" className="ml-auto" onClick={onDone}>
            {t('common.cancel')}
          </Button>
          <Button type="submit">{t('common.save')}</Button>
        </div>
      </form>
    </Dialog>
  )
}

/** 表單裡即時顯示的分期進度；填錯時不顯示（送出時再提示），付清時提醒會標記完成 */
function InstallmentStatus({ total, paid }: { total: string; paid: string }) {
  const { t } = useTranslation()
  const tot = Number(total)
  const pd = Number(paid)
  if (!Number.isInteger(tot) || tot < 1 || !Number.isInteger(pd) || pd < 0 || pd > tot) return null
  const left = tot - pd
  return (
    <p className="rounded-xl bg-sage-light px-3 py-2 text-[length:calc(12px*var(--fs))] text-sage-dark" data-testid="installment-status">
      {t('recurring.progress', { paid: pd, total: tot })} · {left === 0 ? t('recurring.form.paidOffHint') : t('recurring.form.leftHint', { count: left })}
    </p>
  )
}

/**
 * 批次管理已加入的固定支出：依範本分組列出還沒歸檔的款項（含之後各期），
 * 勾選後可以一起修改金額、備註，或一起刪除（刪到最新的分期款時期數會退回，之後可以重新批次加入）。
 */
export function RecurringManageDialog({ period, onClose, onDone }: { period: BillingPeriod; onClose: () => void; onDone: (message: string) => void }) {
  const { t, i18n } = useTranslation()
  const tc = useThemedColors()
  const lng = i18n.resolvedLanguage ?? 'zh-TW'
  const shopping = useAppStore((s) => s.shopping)
  const recurring = useAppStore((s) => s.recurring)
  const updateExpenses = useAppStore((s) => s.updateExpenses)
  const removeExpenses = useAppStore((s) => s.removeExpenses)
  const groups = useMemo(() => {
    const byId = new Map<string, Expense[]>()
    for (const e of shopping) {
      if (!e.recurringId) continue
      byId.set(e.recurringId, [...(byId.get(e.recurringId) ?? []), e])
    }
    const tplOf = new Map(recurring.map((r) => [r.id, r]))
    return [...byId].map(([id, list]) => ({
      id,
      tpl: tplOf.get(id),
      list: list.sort((a, b) => a.date.localeCompare(b.date) || (a.installment ?? 0) - (b.installment ?? 0)),
    }))
  }, [shopping, recurring])
  const [picked, setPicked] = useState<Set<string>>(() => new Set())
  const [amount, setAmount] = useState('')
  const [note, setNote] = useState('')
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [error, setError] = useState('')
  // 資料同步或其他視窗刪掉的款項不算在已選裡
  const live = new Set(groups.flatMap((g) => g.list.map((e) => e.id)))
  const ids = [...picked].filter((id) => live.has(id))
  const toggle = (list: string[], on: boolean) =>
    setPicked((cur) => {
      const next = new Set(cur)
      for (const id of list) {
        if (on) next.add(id)
        else next.delete(id)
      }
      return next
    })

  const apply = (e: FormEvent) => {
    e.preventDefault()
    const patch: { amt?: number; note?: string } = {}
    if (amount.trim()) {
      const n = Number(amount)
      if (!Number.isFinite(n) || n < 0) return setError(t('recurring.manageBatch.amountInvalid'))
      patch.amt = Math.round(n * 100) / 100
    }
    if (note.trim()) patch.note = note.trim()
    if (!('amt' in patch) && !('note' in patch)) return setError(t('recurring.manageBatch.nothing'))
    updateExpenses(ids, patch)
    onDone(t('recurring.manageBatch.updated', { count: ids.length }))
    setPicked(new Set())
    setAmount('')
    setNote('')
    setError('')
  }

  const remove = () => {
    removeExpenses(ids)
    onDone(t('recurring.manageBatch.deleted', { count: ids.length }))
    setPicked(new Set())
    setConfirmDelete(false)
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()} title={t('recurring.manageBatch.title')}>
      {groups.length === 0 ? (
        <div className="grid gap-4">
          <p className="text-sm text-muted">{t('recurring.manageBatch.empty')}</p>
          <div className="flex">
            <Button variant="ghost" className="ml-auto" onClick={onClose}>
              {t('recurring.manageBatch.close')}
            </Button>
          </div>
        </div>
      ) : (
        <form onSubmit={apply} className="grid gap-4">
          <p className="-mt-1 text-[length:calc(12px*var(--fs))] text-muted">{t('recurring.manageBatch.hint')}</p>
          <div className="grid gap-3">
            {groups.map((g) => {
              const first = g.list[0]!
              const st = EXPENSE_STYLE[first.cat]
              const sc = tc.card(st.bg, st.fg)
              const gids = g.list.map((e) => e.id)
              const all = gids.every((id) => picked.has(id))
              const name = g.tpl?.name ?? first.title
              return (
                <section key={g.id} aria-label={name} data-manage-group className="rounded-xl border border-l-4 border-line p-3" style={{ background: sc.bg, borderLeftColor: tc.fg(st.fg) }}>
                  <label className="flex cursor-pointer items-center gap-2.5">
                    <input type="checkbox" className="size-4 shrink-0 accent-sage" checked={all} onChange={(e) => toggle(gids, e.target.checked)} aria-label={t('recurring.manageBatch.selectGroup', { name })} />
                    <strong className="min-w-0 flex-1 text-sm" style={{ color: sc.text }}>
                      {name}
                    </strong>
                    <small className="shrink-0 text-[length:calc(11px*var(--fs))] text-[color:var(--hc-text-55645d)]">
                      {g.tpl ? scheduleText(g.tpl, t, lng) : t('recurring.manageBatch.noTemplate')} · {t('recurring.manageBatch.count', { count: g.list.length })}
                    </small>
                  </label>
                  <ul className="mt-2 grid gap-1 pl-6.5">
                    {g.list.map((e) => (
                      <li key={e.id}>
                        <label className="flex cursor-pointer items-center gap-2.5 text-[length:calc(12px*var(--fs))]">
                          <input type="checkbox" className="size-4 shrink-0 accent-sage" checked={picked.has(e.id)} onChange={(ev) => toggle([e.id], ev.target.checked)} />
                          <span className="min-w-0 flex-1 tabular-nums">
                            {e.date}
                            {e.installment != null && g.tpl?.installments && ` · ${t('recurring.manageBatch.installment', { n: e.installment, total: g.tpl.installments.total })}`}
                            {e.date > period.end && <span className={`${pill} ml-1.5 bg-paper text-[color:var(--hc-text-55645d)]`}>{t('recurring.manageBatch.later')}</span>}
                            {e.done && <span className={`${pill} ml-1.5 bg-sage text-on-sage`}>{t('recurring.manageBatch.paid')}</span>}
                            {e.note && <span className="block truncate text-[length:calc(11px*var(--fs))] text-[color:var(--hc-text-55645d)]">{e.note}</span>}
                          </span>
                          <span className="shrink-0 font-bold">{formatMoney(e.amt, lng, e.currency ?? g.tpl?.currency)}</span>
                        </label>
                      </li>
                    ))}
                  </ul>
                </section>
              )
            })}
          </div>
          <fieldset className="grid gap-3 rounded-xl border border-line p-3" disabled={ids.length === 0}>
            <legend className="px-1 text-sm font-semibold">{t('recurring.manageBatch.selected', { count: ids.length })}</legend>
            <div className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-2">
              <Field label={t('recurring.manageBatch.amount')} type="number" inputMode="decimal" min={0} step="any" value={amount} onChange={(e) => setAmount(e.target.value)} />
              <Field label={t('recurring.manageBatch.note')} value={note} onChange={(e) => setNote(e.target.value)} />
            </div>
            <p className="text-[length:calc(11px*var(--fs))] text-muted">{t('recurring.manageBatch.keepHint')}</p>
            {error && <p className="text-xs text-[color:var(--hc-text-c2583d)]">{error}</p>}
            {confirmDelete ? (
              <div className="grid gap-2 rounded-xl bg-[color:var(--hc-bg-f9f8f4)] p-3" role="alert">
                <p className="text-sm">{t('recurring.manageBatch.confirmDelete', { count: ids.length })}</p>
                <div className="flex gap-2">
                  <Button variant="ghost" className="ml-auto" onClick={() => setConfirmDelete(false)}>
                    {t('common.cancel')}
                  </Button>
                  <Button variant="danger" onClick={remove}>
                    {t('common.delete')}
                  </Button>
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap gap-2">
                <Button variant="danger" onClick={() => setConfirmDelete(true)}>
                  {t('recurring.manageBatch.delete', { count: ids.length })}
                </Button>
                <Button type="submit" className="ml-auto">
                  {t('recurring.manageBatch.apply', { count: ids.length })}
                </Button>
              </div>
            )}
          </fieldset>
          <div className="flex">
            <Button variant="ghost" className="ml-auto" onClick={onClose}>
              {t('recurring.manageBatch.close')}
            </Button>
          </div>
        </form>
      )}
    </Dialog>
  )
}
