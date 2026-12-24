import type { ExpenseCategory } from './categories'
import { addDays } from './date'
import { addTo, toTotals, type Totals } from './totals'
import type { IconName } from './icons'
import type { Archive, Expense, SubCategory, SubCycle, Subscription } from './schema'

/** 每個扣款週期是幾個月 */
export const CYCLE_MONTHS: Record<SubCycle, number> = { monthly: 1, quarterly: 3, yearly: 12 }

/** 即將扣款的觀察範圍（天） */
export const UPCOMING_WINDOWS = [7, 15, 30] as const
export type UpcomingWindow = (typeof UPCOMING_WINDOWS)[number]

/** 分類的粉彩配色與圖示 */
export const SUB_STYLE: Record<SubCategory, { bg: string; fg: string; icon: IconName }> = {
  entertainment: { bg: '#fce4ec', fg: '#ad1457', icon: 'leisure' },
  tools: { bg: '#e3f2fd', fg: '#1565c0', icon: 'settings' },
  work: { bg: '#e8f5e9', fg: '#2e7d32', icon: 'work' },
  learning: { bg: '#f3e5f5', fg: '#6a1b9a', icon: 'education' },
  life: { bg: '#fff3e0', fg: '#ef6c00', icon: 'housing' },
  other: { bg: '#eceff1', fg: '#455a64', icon: 'receipt' },
}

const parse = (iso: string) => iso.split('-').map(Number) as [number, number, number]
const pad = (n: number) => String(n).padStart(2, '0')

/**
 * 以 anchor（YYYY-MM-DD）為基準加 n 個月，日期超過該月天數時取月底。
 * 一律從同一個 anchor 推算，31 號的訂閱不會因為經過 2 月就永遠變成 28 號。
 */
export function addMonths(anchor: string, n: number): string {
  const [y, m, d] = parse(anchor)
  const total = y * 12 + (m - 1) + n
  const ty = Math.floor(total / 12)
  const tm = total - ty * 12
  const last = new Date(ty, tm + 1, 0).getDate()
  return `${ty}-${pad(tm + 1)}-${pad(Math.min(d, last))}`
}

/** 兩個日期相差幾天（b − a） */
export function daysBetween(a: string, b: string): number {
  const [ay, am, ad] = parse(a)
  const [by, bm, bd] = parse(b)
  return Math.round((Date.UTC(by, bm - 1, bd) - Date.UTC(ay, am - 1, ad)) / 86_400_000)
}

const monthIndex = (iso: string) => {
  const [y, m] = parse(iso)
  return y * 12 + m - 1
}

/** [from, to] 區間內所有的扣款日（含頭尾）。沒有設定扣款日的訂閱回傳空陣列 */
export function chargeDates(sub: Pick<Subscription, 'nextDate' | 'cycle'>, from: string, to: string): string[] {
  if (!sub.nextDate || from > to) return []
  const step = CYCLE_MONTHS[sub.cycle]
  // 從 from 所在月份的前一個週期開始找，避免漏掉
  let k = Math.floor((monthIndex(from) - monthIndex(sub.nextDate)) / step) - 1
  const out: string[] = []
  for (;;) {
    const d = addMonths(sub.nextDate, k * step)
    if (d > to) break
    if (d >= from) out.push(d)
    k++
  }
  return out
}

/** 今天（含）之後最近的一次扣款日。儲存的扣款日過了，會依週期自動往後推 */
export function nextCharge(sub: Pick<Subscription, 'nextDate' | 'cycle'>, todayISO: string): string {
  if (!sub.nextDate) return ''
  if (sub.nextDate >= todayISO) return sub.nextDate
  return chargeDates(sub, todayISO, addMonths(todayISO, CYCLE_MONTHS[sub.cycle]))[0] ?? ''
}

export type { Totals } from './totals'

const isActive = (s: Subscription) => s.status === 'active'

/** 本月（日曆月）會扣的總金額，只算使用中的訂閱 */
export function monthTotals(subs: Subscription[], todayISO: string, first = 'TWD'): Totals {
  const start = `${todayISO.slice(0, 7)}-01`
  const end = addDays(addMonths(start, 1), -1)
  const map = new Map<string, number>()
  for (const s of subs.filter(isActive)) {
    const n = chargeDates(s, start, end).length
    if (n) addTo(map, s.currency, s.amount * n)
  }
  return toTotals(map, first)
}

/** 一年預估支出：月繳 × 12、季繳 × 4、年繳 × 1 */
export function yearlyTotals(subs: Subscription[], first = 'TWD'): Totals {
  const map = new Map<string, number>()
  for (const s of subs.filter(isActive)) addTo(map, s.currency, (s.amount * 12) / CYCLE_MONTHS[s.cycle])
  return toTotals(map, first)
}

export interface UpcomingCharge {
  sub: Subscription
  date: string
  daysLeft: number
}

/** 未來 days 天內（含今天）會扣款的使用中訂閱，依扣款日排序 */
export function upcoming(subs: Subscription[], todayISO: string, days: number): UpcomingCharge[] {
  const until = addDays(todayISO, days)
  return subs
    .filter(isActive)
    .map((sub) => ({ sub, date: nextCharge(sub, todayISO) }))
    .filter((x) => x.date && x.date <= until)
    .map((x) => ({ ...x, daysLeft: daysBetween(todayISO, x.date) }))
    .sort((a, b) => a.date.localeCompare(b.date) || a.sub.name.localeCompare(b.sub.name))
}

export interface MissedCharge {
  sub: Subscription
  date: string
  daysAgo: number
}

/**
 * 跨月未開啟 App 時的防漏補記：找出最近 lookbackDays 天內（不含今天）已經過了扣款日、
 * 但尚未記進購物記帳或歷史歸檔的使用中訂閱扣款，依日期由新到舊排列。
 */
export function missedCharges(
  subs: readonly Subscription[],
  todayISO: string,
  shopping: readonly Expense[],
  archives: readonly Archive[],
  lookbackDays = 62,
): MissedCharge[] {
  if (lookbackDays <= 0) return []
  const from = addDays(todayISO, -lookbackDays)
  const yesterday = addDays(todayISO, -1)
  if (from > yesterday) return []
  const out: MissedCharge[] = []
  for (const sub of subs) {
    if (!isActive(sub) || sub.amount <= 0 || !sub.nextDate || sub.nextDate > yesterday) continue
    const effectiveFrom = sub.nextDate > from ? sub.nextDate : from
    for (const date of chargeDates(sub, effectiveFrom, yesterday)) {
      if (!isSubscriptionLogged(sub.id, date, shopping, archives)) {
        out.push({ sub, date, daysAgo: daysBetween(date, todayISO) })
      }
    }
  }
  return out.sort((a, b) => b.date.localeCompare(a.date) || a.sub.name.localeCompare(b.sub.name))
}

/** 訂閱分類映射到記帳分類 */
const SUB_TO_EXPENSE_CAT: Record<SubCategory, ExpenseCategory> = {
  entertainment: 'leisure',
  learning: 'education',
  life: 'housing',
  tools: 'other',
  work: 'other',
  other: 'other',
}

/** 判斷某筆訂閱在指定扣款日是否已經記進購物記帳或歷史歸檔（防重複入帳） */
export function isSubscriptionLogged(
  subId: string,
  chargeDate: string,
  shopping: readonly Expense[],
  archives: readonly Archive[],
): boolean {
  return !!loggedSubscriptionExpense(subId, chargeDate, shopping, archives)
}

/** 找出某筆訂閱在指定扣款日的入帳；在歷史歸檔裡時一併回傳那一期的開始日 */
export function loggedSubscriptionExpense(
  subId: string,
  chargeDate: string,
  shopping: readonly Expense[],
  archives: readonly Archive[],
): { expense: Expense; archivedPeriodStart?: string } | null {
  if (!subId || !chargeDate) return null
  const match = (e: Expense) => e.subscriptionId === subId && e.date === chargeDate
  const live = shopping.find(match)
  if (live) return { expense: live }
  for (const a of archives) {
    const expense = a.expenses.find(match)
    if (expense) return { expense, archivedPeriodStart: a.start }
  }
  return null
}

/**
 * 這一筆是不是該訂閱目前最近一期的入帳（沒有其他日期更晚的入帳，含歷史歸檔）。
 * 改最近一期的金額通常代表漲價或降價；改更早的帳多半只是更正舊紀錄，不該動到訂閱現在的金額。
 */
export function isLatestSubscriptionExpense(expense: Expense, shopping: readonly Expense[], archives: readonly Archive[]): boolean {
  const later = (e: Expense) => e.id !== expense.id && e.subscriptionId === expense.subscriptionId && e.date > expense.date
  return !!expense.subscriptionId && !shopping.some(later) && !archives.some((a) => a.expenses.some(later))
}

/** 將一筆訂閱轉換成已結清（done: true）的記帳項目 */
export function subscriptionToExpense(sub: Subscription, chargeDate: string): Omit<Expense, 'id'> {
  return {
    title: sub.plan ? `${sub.name}（${sub.plan}）` : sub.name,
    amt: sub.amount,
    store: '',
    cat: SUB_TO_EXPENSE_CAT[sub.cat],
    currency: sub.currency,
    date: chargeDate,
    time: '',
    done: true,
    ...(sub.payment ? { payment: sub.payment } : {}),
    subscriptionId: sub.id,
  }
}

