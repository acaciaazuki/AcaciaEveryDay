import { Fragment, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Icon } from './AcaciaIcons'
import { LastViewedChip } from './LastViewedChip'
import { TotalsText } from './TotalsText'
import { currencyTotals, displayTime, EXPENSE_STYLE, expenseCurrency, formatQty, type ExpenseDay } from '../core/expenses'
import type { Expense } from '../core/schema'
import { formatTime } from '../core/time'
import { useThemedColors } from '../theme/useThemedColors'

/**
 * 記帳明細表的「一天」：像對帳單一樣全部攤開，不用點開。
 * 桌面版左邊一欄寫日期、星期與當日小計（只寫一次），右邊每筆一行；窄螢幕改成一條細的日期列放在上面。
 * 往下捲時日期欄固定在畫面上方，看得到現在是哪一天。分類顏色只點綴在每一列的小圖示上。
 */
export function ExpenseDayCard({
  day,
  todayISO,
  lng,
  currency,
  money,
  onToggle,
  onEdit,
  onToggleOwed,
  renderAfter,
  numbers,
  lastId,
}: {
  day: ExpenseDay
  todayISO: string
  lng: string
  currency: string
  money: (n: number, cur: string) => string
  onToggle: (e: Expense) => void
  onEdit: (e: Expense) => void
  /** 代購／代墊的「待轉帳／已結清」小標籤被點時；沒給就只顯示、不能點 */
  onToggleOwed?: (e: Expense) => void
  /** 某一筆下方要額外顯示的內容（例如打勾後的收尾小條）；沒有就不顯示 */
  renderAfter?: (e: Expense) => ReactNode
  /** 每一筆在這份清單裡的編號（跨日連續）；沒給就不顯示 */
  numbers?: ReadonlyMap<string, number>
  /** 剛剛點開看的那一筆 */
  lastId?: string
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
      className="border-b border-receipt-line last:border-b-0 sm:grid sm:grid-cols-[8.5rem_1fr]"
    >
      <header className="sticky top-0 z-[1] flex items-baseline justify-between gap-3 border-b border-receipt-line bg-receipt-head px-3 py-1.5 sm:flex-col sm:items-start sm:justify-start sm:gap-0.5 sm:self-start sm:border-b-0 sm:bg-receipt sm:py-2">
        <h3 className="text-[length:calc(12px*var(--fs))] font-bold text-[color:var(--hc-text-55645d)]">
          {label}
          {isToday && <span className="font-semibold text-sage-dark"> · {t('nav.today')}</span>}
        </h3>
        {subtotal.length > 0 && (
          <span data-day-subtotal className="inline-flex flex-wrap justify-end gap-x-1 text-[length:calc(11px*var(--fs))] font-medium text-muted tabular-nums sm:justify-start">
            {t('shopping.day.subtotal')} <TotalsText totals={subtotal} money={money} fallback={currency} />
          </span>
        )}
      </header>
      <ul className="divide-y divide-receipt-line sm:border-l sm:border-receipt-line">
        {day.expenses.map((s) => {
          const after = renderAfter?.(s)
          return (
            <Fragment key={s.id}>
              <ExpenseRow expense={s} currency={currency} money={money} onToggle={onToggle} onEdit={onEdit} onToggleOwed={onToggleOwed} no={numbers?.get(s.id)} last={s.id === lastId} />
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
  onToggleOwed,
  no,
  last = false,
}: {
  expense: Expense
  currency: string
  money: (n: number, cur: string) => string
  onToggle: (e: Expense) => void
  onEdit: (e: Expense) => void
  onToggleOwed?: (e: Expense) => void
  no?: number
  last?: boolean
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
  const owedBy = s.owedBy?.trim()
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
    <li data-expense-row={s.id} data-done={s.done || undefined} className={`flex items-center gap-2.5 px-3 py-1.5 transition-colors ${s.done ? 'bg-receipt-head/40' : ''} ${last ? 'flex-wrap rounded-lg ring-2 ring-sage ring-inset sm:flex-nowrap' : ''}`}>
      {no != null && (
        <span aria-hidden data-row-no className={`min-w-[1.5em] shrink-0 text-right text-[length:calc(11px*var(--fs))] tabular-nums ${last ? 'font-bold text-sage-dark' : 'text-muted'}`}>
          {no}
        </span>
      )}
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
      <button type="button" data-open-expense className={`flex min-w-0 flex-1 items-center gap-2.5 text-left ${s.done ? 'opacity-65' : ''}`} onClick={() => onEdit(s)}>
        <span
          data-expense-badge
          {...tc.pickedAttr(s.bgColor, s.titleColor)}
          className="grid size-[calc(22px*var(--fs))] shrink-0 place-items-center rounded-md"
          style={{ background: badge.bg, color: badge.text }}
        >
          <Icon name={st.icon} className="size-[70%]" />
        </span>
        {/* 品名和說明擠在同一行，放不下時從說明開始截斷 */}
        <span className="flex min-w-0 flex-1 items-baseline gap-2">
          <strong className={`shrink-0 truncate text-sm font-semibold text-ink max-w-[60%] ${crossed ? 'line-through' : ''}`}>{s.title}</strong>
          {meta.length > 0 && (
            <small className="min-w-0 truncate text-[length:calc(11px*var(--fs))] text-muted" title={s.recurringId ? t('search.badge.recurring') : undefined}>
              {meta.join(' · ')}
            </small>
          )}
        </span>
      </button>
      {/* 手機一行放不下時，標籤換到下一行 */}
      {last && (
        <span className="order-last basis-full pl-[2em] sm:order-none sm:basis-auto sm:pl-0">
          <LastViewedChip>{t('shopping.seen.here')}</LastViewedChip>
        </span>
      )}
      {owedBy && (
        // 代購／代墊：還沒收回是暖色「待轉帳」，收回後變成低調的「已結清」；點一下切換
        <button
          type="button"
          data-owed-chip={s.owedSettled ? 'settled' : 'pending'}
          disabled={!onToggleOwed}
          aria-label={t(s.owedSettled ? 'shopping.owed.markPending' : 'shopping.owed.markSettled', { who: owedBy })}
          title={t(s.owedSettled ? 'shopping.owed.markPending' : 'shopping.owed.markSettled', { who: owedBy })}
          onClick={() => onToggleOwed?.(s)}
          className={`max-w-[9rem] shrink-0 truncate rounded-full border px-2 py-0.5 text-[length:calc(10px*var(--fs))] font-bold transition ${
            s.owedSettled
              ? 'border-line text-muted hover:text-ink'
              : 'border-[color:var(--hc-text-9a6a17)] bg-[color:var(--hc-bg-fff3dc)] text-[color:var(--hc-text-9a6a17)] hover:opacity-90'
          }`}
        >
          {t(s.owedSettled ? 'shopping.owed.settled' : 'shopping.owed.pending', { who: owedBy })}
        </button>
      )}
      <span className={`shrink-0 text-right text-sm font-bold text-ink tabular-nums ${s.done ? 'opacity-65' : ''}`}>{money(s.amt, cur)}</span>
    </li>
  )
}
