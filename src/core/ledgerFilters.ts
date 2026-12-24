import { expenseCurrency } from './expenses'
import { DEFAULT_CURRENCY, type Expense } from './schema'

/**
 * 「不含大額」的門檻：單筆金額達到這個數字就當成一次性大額支出（例如買機車），
 * 篩掉後比較看得出這一期日常花費的水位。依幣別給不同門檻，沒列到的幣別用 500（美元、歐元這類）。
 */
const LARGE_THRESHOLD: Record<string, number> = {
  TWD: 10_000,
  JPY: 50_000,
  KRW: 500_000,
  CNY: 2_000,
  HKD: 3_000,
  THB: 10_000,
  VND: 7_000_000,
  IDR: 5_000_000,
  PHP: 15_000,
  INR: 25_000,
}

export function largeThreshold(currency: string): number {
  return LARGE_THRESHOLD[currency.toUpperCase()] ?? 500
}

export function isLargeExpense(e: Pick<Expense, 'amt' | 'currency'>, fallback: string = DEFAULT_CURRENCY): boolean {
  return e.amt >= largeThreshold(expenseCurrency(e, fallback))
}

/** 這一筆的付款方式。以前從訂閱記的帳把付款方式存在備註，這裡一起認得 */
export const paymentOf = (e: Pick<Expense, 'payment' | 'note' | 'subscriptionId'>): string => e.payment?.trim() || (e.subscriptionId ? (e.note?.trim() ?? '') : '')

/** 本期出現過的付款方式，用得多的排前面（一樣多時照字排）；沒填付款方式的不列 */
export function paymentOptions(list: Pick<Expense, 'payment' | 'note' | 'subscriptionId'>[]): string[] {
  const count = new Map<string, number>()
  for (const e of list) {
    const p = paymentOf(e)
    if (p) count.set(p, (count.get(p) ?? 0) + 1)
  }
  return [...count.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([p]) => p)
}

export interface ExtraLedgerFilter {
  /** 只看這個付款方式；null 是不限 */
  payment: string | null
  /** 不含單筆大額支出 */
  noLarge: boolean
  /** 不含固定支出（從固定支出帶入的款項） */
  noFixed: boolean
  /** 只看還沒收回的代購／代墊（待轉帳） */
  owedOnly: boolean
}

export const NO_EXTRA_FILTER: ExtraLedgerFilter = { payment: null, noLarge: false, noFixed: false, owedOnly: false }

export function matchesExtraFilter(e: Expense, f: ExtraLedgerFilter, fallback: string = DEFAULT_CURRENCY): boolean {
  if (f.payment !== null && paymentOf(e) !== f.payment) return false
  if (f.noLarge && isLargeExpense(e, fallback)) return false
  if (f.noFixed && e.recurringId) return false
  if (f.owedOnly && !isOwedPending(e)) return false
  return true
}

/** 這一筆是代購／代墊，而且還沒收回（待轉帳） */
export function isOwedPending(e: Pick<Expense, 'owedBy' | 'owedSettled'>): boolean {
  return !!e.owedBy?.trim() && !e.owedSettled
}
