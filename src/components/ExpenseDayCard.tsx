import { Fragment, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Icon } from './AcaciaIcons'
import { TotalsText } from './TotalsText'
import { currencyTotals, displayTime, EXPENSE_STYLE, expenseCurrency, formatQty, type ExpenseDay } from '../core/expenses'
import type { Expense } from '../core/schema'
import { formatTime } from '../core/time'
import { useThemedColors } from '../theme/useThemedColors'

/**
 * 家計簿風格的「每日收據小卡」：白底、極淡暖灰細框、圓角。
 * 頂部是淡米灰的日期標題列（日期、星期、今天，右側當日小計），下面同一天的帳目用 1px 細線分隔。
 * 分類顏色只點綴在每一列左側的粉彩圖示徽章上；使用者自訂的卡片顏色也只套在徽章，整列維持白底。
 */
export function ExpenseDayCard({
  day,
  todayISO,
  lng,
  currency,
  money,
  onToggle,
  onEdit,
  renderAfter,
}: {
  day: ExpenseDay
  todayISO: string
  lng: string
  currency: string
  money: (n: number, cur: string) => string
  onToggle: (e: Expense) => void
  onEdit: (e: Expense) => void
  /** 某一筆下方要額外顯示的內容（例如打勾後的收尾小條）；沒有就不顯示 */
  renderAfter?: (e: Expense) => ReactNode
}) {
  const { t } = useTranslation()
  const subtotal = currencyTotals(day.expenses, currency)
  // 「12月17日 週四」：日期與星期分開格式化再用空白接起來，各語系都留一點呼吸空間
  const date = day.date ? new Date(`${day.date}T00:00`) : null
  const label = date
    ? `${new Intl.DateTimeFormat(lng, { month: 'long', day: 'numeric' }).format(date)} ${new Intl.DateTimeFormat(lng, { weekday: 'short' }).format(date)}`
    : t('shopping.day.noDate')
  const isToday = day.date === todayISO
  return (
    <section
      data-expense-day={day.date}
      aria-label={label}
      className="overflow-hidden rounded-2xl border border-receipt-line bg-receipt"
    >
      <header className="flex items-baseline justify-between gap-3 bg-receipt-head px-4 py-2">
        <h3 className="text-[length:calc(12px*var(--fs))] font-bold text-[color:var(--hc-text-55645d)]">
          {label}
          {isToday && <span className="font-semibold text-sage-dark"> · {t('nav.today')}</span>}
        </h3>
        {subtotal.length > 0 && (
          <span data-day-subtotal className="inline-flex flex-wrap justify-end gap-x-1 text-[length:calc(11px*var(--fs))] font-medium text-muted tabular-nums">
            {t('shopping.day.subtotal')} <TotalsText totals={subtotal} money={money} fallback={currency} />
          </span>
        )}
      </header>
      <ul className="divide-y divide-receipt-line">
        {day.expenses.map((s) => {
          const after = renderAfter?.(s)
          return (
            <Fragment key={s.id}>
              <ExpenseRow expense={s} currency={currency} money={money} onToggle={onToggle} onEdit={onEdit} />
              {after && <li data-expense-after={s.id}>{after}</li>}
            </Fragment>
          )
        })}
      </ul>
    </section>
  )
}

function ExpenseRow({
  expense: s,
  currency,
  money,
  onToggle,
  onEdit,
}: {
  expense: Expense
  currency: string
  money: (n: number, cur: string) => string
  onToggle: (e: Expense) => void
  onEdit: (e: Expense) => void
}) {
  const { t } = useTranslation()
  const tc = useThemedColors()
  const st = EXPENSE_STYLE[s.cat] ?? EXPENSE_STYLE.other
  const cur = expenseCurrency(s, currency)
  // 使用者明確選過卡片顏色時，顏色只套在左側徽章；否則用分類的粉彩底色＋同色系深一階的圖示
  const badge = tc.picked(s.bgColor, s.titleColor) ?? tc.card(st.bg, st.fg)
  const catLabel = s.cat === 'other' && s.customCat ? s.customCat : t(`expenseCat.${s.cat}`)
  // 沒金額的打勾＝購物清單買完了，劃掉；有金額的已付款是帳目，只淡化、不劃線，免得看起來像作廢
  const crossed = s.done && s.amt === 0
  const time = displayTime(s.time)
  // 每一筆的說明固定同一個順序：分類 · 時間 · 數量 · 固定 · 付款方式 · 店家／地點 · 備註，掃過去欄位才會對齊；
  // 數量是 1 時不顯示「1 × 單價」（金額已經在右邊），數量大於 1 才拆成「數量 × 單價」
  const qty = s.quantity ?? 1
  const meta = [
    catLabel,
    time && formatTime(time),
    qty !== 1 ? (s.unitPrice != null ? `${formatQty(s.quantity)} × ${money(s.unitPrice, cur)}` : t('shopping.qtyOnly', { count: qty })) : '',
    s.recurringId ? t('shopping.recurringTag') : '',
    s.payment,
    s.store,
    s.note,
  ].filter(Boolean)
  return (
    <li data-expense-row={s.id} data-done={s.done || undefined} className={`flex items-center gap-3 px-3 py-2.5 transition-colors ${s.done ? 'bg-receipt-head/60' : ''}`}>
      <button
        type="button"
        aria-label={s.done ? t('shopping.markUndone') : t('shopping.markDone')}
        aria-pressed={s.done}
        onClick={() => onToggle(s)}
        className={`tap-target grid size-5 shrink-0 place-items-center rounded-full border text-[length:calc(10px*var(--fs))] transition ${
          s.done ? 'border-[color:var(--hc-line-cfd8d3)] bg-receipt text-muted hover:border-sage' : 'border-sage bg-receipt hover:bg-sage/10'
        }`}
      >
        {/* 已完成／已付款的勾勾用低對比的灰色，深綠色框留給還沒處理的那幾筆，一眼就看得出哪裡漏了 */}
        {s.done && <Icon name="check" className="size-[1.3em]" />}
      </button>
      <button type="button" className={`flex min-w-0 flex-1 items-center gap-3 text-left ${s.done ? 'opacity-65' : ''}`} onClick={() => onEdit(s)}>
        <span
          data-expense-badge
          {...tc.pickedAttr(s.bgColor, s.titleColor)}
          className="grid size-[calc(36px*var(--fs))] shrink-0 place-items-center rounded-xl"
          style={{ background: badge.bg, color: badge.text }}
        >
          <Icon name={st.icon} className="size-[62%]" />
        </span>
        <span className="min-w-0 flex-1">
          <strong className={`block truncate text-sm font-semibold text-ink ${crossed ? 'line-through' : ''}`}>{s.title}</strong>
          {meta.length > 0 && (
            <small className="mt-0.5 block truncate text-[length:calc(11px*var(--fs))] text-muted" title={s.recurringId ? t('search.badge.recurring') : undefined}>
              {meta.join(' · ')}
            </small>
          )}
        </span>
      </button>
      <span className={`shrink-0 text-right text-sm font-bold text-ink tabular-nums ${s.done ? 'opacity-65' : ''}`}>{money(s.amt, cur)}</span>
    </li>
  )
}
