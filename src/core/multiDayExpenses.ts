import type { ExpenseCategory } from './categories'
import { addDays } from './date'
import { expenseSchema, type Archive, type Expense } from './schema'
import { weekdayOf } from './weekDays'

/**
 * 多日新增：一次選好幾個日期，替每一天各建立一筆「獨立」的記帳。
 *
 * 跟「固定支出」（core/recurring.ts）是兩件事：
 * - 這裡建立的記帳沒有 recurringId，也不會建立任何範本或排程，存檔後就跟手動一筆一筆記的一模一樣
 * - 每一筆都有自己的 id、日期、金額、分類與付款方式，編輯其中一筆不會連動其他天
 */

/** 一次最多建立幾筆（約三個月每天一筆），避免日期區間設錯時一口氣塞進幾百筆 */
export const MULTI_DAY_MAX = 92

const ISO = /^\d{4}-\d{2}-\d{2}$/
/** YYYY-MM-DD 而且是真的存在的日期（2 月 30 日這種不算） */
function isValidISO(iso: string): boolean {
  if (!ISO.test(iso)) return false
  const [y, m, d] = iso.split('-').map(Number) as [number, number, number]
  const dt = new Date(y, m - 1, d)
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d
}

/**
 * 日期區間展開成每一天（含開始與結束日），只留指定的星期（0 = 星期日 … 6 = 星期六，沒給或空陣列＝每天）。
 * 結束早於開始、格式不對時回傳空陣列；超過 limit 筆時只回傳前 limit + 1 筆，讓呼叫端可以判斷「太多了」又不會卡住。
 */
export function expandDateRange(startISO: string, endISO: string, weekDays?: readonly number[], limit = MULTI_DAY_MAX): string[] {
  if (!isValidISO(startISO) || !isValidISO(endISO) || endISO < startISO) return []
  const days = weekDays && weekDays.length > 0 ? new Set(weekDays) : null
  const out: string[] = []
  for (let d = startISO; d <= endISO; d = addDays(d, 1)) {
    if (!days || days.has(weekdayOf(d))) out.push(d)
    if (out.length > limit) break
  }
  return out
}

/** 去掉重複與格式不對的日期，由早到晚排序 */
export const normalizeDates = (dates: Iterable<string>): string[] => [...new Set([...dates].filter(isValidISO))].sort()

/** 金額輸入（字串）轉成數字：取到小數第 2 位；空白、不是數字或小於等於 0 時回傳 null */
export function parseAmount(raw: string): number | null {
  if (raw.trim() === '') return null
  const n = Number(raw)
  if (!Number.isFinite(n) || n <= 0) return null
  return Math.round(n * 100) / 100
}

/** 「每筆金額不同」模式的一列：日期與金額（字串，輸入時才不會被數字格式打斷） */
export interface AmountRow {
  date: string
  amount: string
}

/**
 * 日期清單改變時重建金額對照表：已經填過的日期保留原本的金額，新加入的日期帶入 fallback（例如「每筆相同」時填的金額）。
 */
export function syncAmountRows(rows: readonly AmountRow[], dates: readonly string[], fallback = ''): AmountRow[] {
  const prev = new Map(rows.map((r) => [r.date, r.amount]))
  return dates.map((date) => ({ date, amount: prev.get(date) ?? fallback }))
}

/** 把第 index 列的金額改成上一列的金額（第一列或上一列沒填時不變） */
export function copyPreviousAmount(rows: readonly AmountRow[], index: number): AmountRow[] {
  if (index <= 0 || index >= rows.length) return [...rows]
  const prev = rows[index - 1]!.amount
  if (prev.trim() === '') return [...rows]
  return rows.map((r, i) => (i === index ? { ...r, amount: prev } : r))
}

/** 多日新增表單的共同欄位（每一筆都套用同一份） */
export interface MultiDayCommon {
  title: string
  cat: ExpenseCategory
  customCat?: string
  currency: string
  payment?: string
  note?: string
}

export type MultiDayError = 'titleRequired' | 'datesRequired' | 'tooMany' | 'amountRequired' | 'invalid'

export type MultiDayPlan =
  | { ok: true; items: Omit<Expense, 'id'>[]; total: number }
  | { ok: false; error: MultiDayError; /** amountRequired 時是哪幾天沒填好 */ dates?: string[] }

/**
 * 依表單內容產生要建立的記帳（還沒寫進資料）：預覽與實際新增共用，保證「看到的就是會建立的」。
 * 每一天一筆、金額各自獨立；有金額就是已付款（跟單筆新增「填了金額會自動當作已付款」一致）。
 * 不帶 recurringId、subscriptionId，也不會連動庫存，存進去就是一般的手動記帳。
 */
export function planMultiDayExpenses(common: MultiDayCommon, rows: readonly AmountRow[]): MultiDayPlan {
  const title = common.title.trim()
  if (!title) return { ok: false, error: 'titleRequired' }
  const seen = new Set<string>()
  const clean = rows.filter((r) => isValidISO(r.date) && !seen.has(r.date) && seen.add(r.date)).sort((a, b) => a.date.localeCompare(b.date))
  if (clean.length === 0) return { ok: false, error: 'datesRequired' }
  if (clean.length > MULTI_DAY_MAX) return { ok: false, error: 'tooMany' }
  const missing = clean.filter((r) => parseAmount(r.amount) == null).map((r) => r.date)
  if (missing.length > 0) return { ok: false, error: 'amountRequired', dates: missing }
  const currency = common.currency.trim()
  if (!currency) return { ok: false, error: 'invalid' }
  const customCat = common.cat === 'other' ? common.customCat?.trim() || undefined : undefined
  const payment = common.payment?.trim() || undefined
  const note = common.note?.trim() || undefined
  const items = clean.map((r): Omit<Expense, 'id'> => {
    const amt = parseAmount(r.amount)!
    return {
      title,
      amt,
      store: '',
      cat: common.cat,
      ...(customCat && { customCat }),
      currency,
      date: r.date,
      time: '',
      done: amt > 0,
      bgColor: '#ffffff',
      ...(payment && { payment }),
      ...(note && { note }),
    }
  })
  const total = Math.round(items.reduce((n, e) => n + e.amt, 0) * 100) / 100
  return { ok: true, items, total }
}

/**
 * 寫進資料前再檢查一次每一筆（id 已補上）：任何一筆不合格就整批不寫入，回傳 false，
 * 不會出現「只新增了一部分卻沒有提示」的情況。
 */
export function validateExpenseBatch(items: readonly Expense[]): boolean {
  if (items.length === 0 || items.length > MULTI_DAY_MAX) return false
  const ids = new Set<string>()
  for (const e of items) {
    if (ids.has(e.id)) return false
    ids.add(e.id)
    if (!expenseSchema.safeParse(e).success) return false
    if (!e.title.trim() || !isValidISO(e.date) || !Number.isFinite(e.amt) || e.amt < 0) return false
  }
  return true
}

/** 這些日期裡，已經有同名記帳的是哪幾天（預覽時提醒，避免不小心記兩次；不會阻擋新增） */
export function datesWithSameTitle(expenses: readonly Expense[], archives: readonly Archive[], title: string, dates: readonly string[]): string[] {
  const name = title.trim()
  if (!name || dates.length === 0) return []
  const want = new Set(dates)
  const hit = new Set<string>()
  for (const e of [...expenses, ...archives.flatMap((a) => a.expenses)]) if (e.title.trim() === name && want.has(e.date)) hit.add(e.date)
  return [...hit].sort()
}

/** 「沿用上次」可以帶入的欄位：不含日期，日期一律由使用者重新確認 */
export interface LastExpenseInput {
  title: string
  cat: ExpenseCategory
  customCat?: string
  payment?: string
  amt: number
  currency?: string
}

/**
 * 上一次手動新增的記帳（給「沿用上次」）：新增的記帳放在清單最前面，所以取第一筆手動記的；
 * 固定支出、訂閱入帳這類自動帶入的不算「上次輸入」。記帳清單是空的（例如剛歸檔）時，從最近一期歸檔找日期最晚的一筆。
 */
export function lastExpenseInput(shopping: readonly Expense[], archives: readonly Archive[] = []): LastExpenseInput | null {
  const manual = (e: Expense) => !e.recurringId && !e.subscriptionId && e.title.trim() !== ''
  let found = shopping.find(manual)
  if (!found) {
    const latest = [...archives].sort((a, b) => b.start.localeCompare(a.start))[0]
    found = latest?.expenses.filter(manual).sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time))[0]
  }
  if (!found) return null
  return {
    title: found.title,
    cat: found.cat,
    ...(found.customCat && { customCat: found.customCat }),
    ...(found.payment && { payment: found.payment }),
    amt: found.amt,
    ...(found.currency && { currency: found.currency }),
  }
}
