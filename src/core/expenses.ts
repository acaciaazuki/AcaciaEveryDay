import type { ExpenseCategory } from './categories'
import type { IconName } from './icons'
import { toLocalISO } from './date'
import { DEFAULT_CURRENCY, type Expense } from './schema'
import { addTo, amountIn, toTotals, type Totals } from './totals'

/** 每月預算的預設值（未自訂時為 20,000；設為 0 代表隱藏預算進度條） */
export const DEFAULT_BUDGET = 20000
export const BUDGET_MAX = 1_000_000_000

/** 正規化每月預算設定：undefined 沿用預設 20,000，0 代表隱藏預算進度條，不合法值回退為預設 */
export function normalizeMonthlyBudget(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > BUDGET_MAX) return DEFAULT_BUDGET
  return Math.round(value * 100) / 100
}

/** 舊版 .cat-* 的配色；文字色在各自底色上都要達到 4.5:1（衣、貸款原本的 #ef6c00 只有 2.8，已調深） */
export const EXPENSE_STYLE: Record<ExpenseCategory, { bg: string; fg: string; icon: IconName }> = {
  food: { bg: '#ffebee', fg: '#c62828', icon: 'food' },
  clothing: { bg: '#fff3e0', fg: '#b35100', icon: 'clothing' },
  housing: { bg: '#e8f5e9', fg: '#2e7d32', icon: 'housing' },
  transport: { bg: '#e3f2fd', fg: '#1565c0', icon: 'transport' },
  education: { bg: '#f3e5f5', fg: '#6a1b9a', icon: 'education' },
  leisure: { bg: '#fce4ec', fg: '#ad1457', icon: 'leisure' },
  stocks: { bg: '#e8f5e9', fg: '#2e7d32', icon: 'stocks' },
  loan: { bg: '#fff3e0', fg: '#b35100', icon: 'loan' },
  insurance: { bg: '#e0f2f1', fg: '#00695c', icon: 'insurance' },
  other: { bg: '#eceff1', fg: '#455a64', icon: 'box' },
}

/**
 * 記帳卡片實際顯示的日間配色：沒自訂背景（或存的是預設白底）用分類底色；
 * 沒自訂文字色（或是舊資料預設的 #263633）用分類文字色。清單卡片與表單的對比提醒共用。
 */
export function expenseCardColors(e: { cat: ExpenseCategory; bgColor?: string; titleColor?: string }) {
  const st = EXPENSE_STYLE[e.cat] ?? EXPENSE_STYLE.other
  const bg = e.bgColor && e.bgColor.toLowerCase() !== '#ffffff' ? e.bgColor : st.bg
  const text = e.titleColor && e.titleColor.toLowerCase() !== '#263633' ? e.titleColor : st.fg
  return { bg, text }
}

export interface BillingPeriod {
  start: string
  end: string
  /**
   * 這個週期用的每月結算起始日（1–31）。月底夾限後 start 不一定等於這一天（例如設 31 日時 2 月從 28 日開始），
   * 往後推算下一期、計算固定支出扣款日時要用原本的設定值。舊程式建立的週期物件沒有這個欄位，當作 10。
   */
  day?: number
}

/** 每月記帳結算起始日的預設值：每月 10 日到次月 9 日（加這個設定之前的固定規則） */
export const DEFAULT_CYCLE_START_DAY = 10

/** 結算起始日只接受 1–31 的整數；缺少、格式壞掉或超出範圍一律用預設的 10 日 */
export function normalizeCycleDay(value: unknown): number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 31 ? value : DEFAULT_CYCLE_START_DAY
}

/** 某個月的天數（month 從 0 開始） */
const daysInMonth = (y: number, month: number) => new Date(y, month + 1, 0).getDate()

/** 某個月的週期起始日：那個月沒有這一天時用月底（設 31 日：2 月是 28 或 29 日、4 月是 30 日） */
export function cycleStartIn(y: number, month: number, day: number): Date {
  return new Date(y, month, Math.min(day, daysInMonth(y, month)))
}

/** 從某個月的起始日開始的那一期：結束日是下個月起始日的前一天，所以每一天都只屬於一個週期，不重疊也不漏天 */
function periodFrom(y: number, month: number, day: number): BillingPeriod {
  const start = cycleStartIn(y, month, day)
  const next = cycleStartIn(start.getFullYear(), start.getMonth() + 1, day)
  const end = new Date(next.getFullYear(), next.getMonth(), next.getDate() - 1)
  // 預設的 10 日不記在週期物件上：沒有 day 就是 10 日，預設設定的結果跟加這個功能之前完全一樣
  return { start: toLocalISO(start), end: toLocalISO(end), ...(day !== DEFAULT_CYCLE_START_DAY && { day }) }
}

/**
 * 某一天所在的結算週期：每月 cycleStartDay 日到下個月起始日的前一天。
 * 預設 10 日（10 日到次月 9 日）；設 1 日就是自然月；設 29–31 日時，沒有那一天的月份從月底開始。
 */
export function billingPeriod(now: Date = new Date(), cycleStartDay: number = DEFAULT_CYCLE_START_DAY): BillingPeriod {
  const day = normalizeCycleDay(cycleStartDay)
  const y = now.getFullYear()
  const m = now.getMonth()
  const startThisMonth = cycleStartIn(y, m, day)
  return now.getDate() >= startThisMonth.getDate() ? periodFrom(y, m, day) : periodFrom(y, m - 1, day)
}

/** 往後（或往前）k 個週期：依週期自己的結算日推算（舊的週期物件沒有記錄時當作 10 日） */
export function shiftPeriod(period: BillingPeriod, k: number): BillingPeriod {
  const day = normalizeCycleDay(period.day)
  const [y, m] = period.start.split('-').map(Number) as [number, number]
  return periodFrom(y, m - 1 + k, day)
}

/** 分組用的 key：內建類別用代碼，自訂類別用 "custom:名稱" */
export const categoryKey = (e: Pick<Expense, 'cat' | 'customCat'>): string =>
  e.cat === 'other' && e.customCat ? `custom:${e.customCat}` : e.cat

/**
 * 這一筆的貨幣。舊資料沒有 currency 欄位，當作「設定頁目前的預設貨幣」：
 * 加這個欄位之前，所有記帳都是用預設貨幣顯示，這樣舊資料的畫面不會有任何改變。
 */
export const expenseCurrency = (e: Pick<Expense, 'currency'>, fallback: string = DEFAULT_CURRENCY) => e.currency || fallback

export interface ExpenseSummary {
  /** 預設貨幣的合計，給預算進度條用（預算只跟預設貨幣比，外幣不換算） */
  total: number
  /** 已打勾（已購／已結清）項目的預設貨幣合計 */
  paidTotal: number
  /** 各幣別小計，預設貨幣排第一 */
  totals: Totals
  /** 已打勾（已購）的各幣別小計 */
  paidTotals: Totals
  /** 未打勾（待買預估）的各幣別小計 */
  pendingTotals: Totals
  /** 各類別的各幣別小計，依預設貨幣金額由大到小，再依外幣金額 */
  byCategory: [key: string, totals: Totals][]
}

/** 週期內的記帳依幣別分開加總；金額 0 的項目（只是購物清單）不會多出一個「NT$0」的幣別 */
export function summarize(expenses: Expense[], period: BillingPeriod, fallback: string = DEFAULT_CURRENCY): ExpenseSummary {
  const all = new Map<string, number>()
  const paid = new Map<string, number>()
  const pending = new Map<string, number>()
  const cats = new Map<string, Map<string, number>>()
  for (const e of expenses) {
    if (!e.date || e.date < period.start || e.date > period.end || !e.amt) continue
    const cur = expenseCurrency(e, fallback)
    addTo(all, cur, e.amt)
    addTo(e.done ? paid : pending, cur, e.amt)
    const k = categoryKey(e)
    if (!cats.has(k)) cats.set(k, new Map())
    addTo(cats.get(k)!, cur, e.amt)
  }
  const totals = toTotals(all, fallback)
  const paidTotals = toTotals(paid, fallback)
  const pendingTotals = toTotals(pending, fallback)
  const rest = (t: Totals) => t.reduce((n, [c, v]) => (c === fallback ? n : n + v), 0)
  const byCategory = [...cats.entries()]
    .map(([k, m]): [string, Totals] => [k, toTotals(m, fallback)])
    .sort((a, b) => amountIn(b[1], fallback) - amountIn(a[1], fallback) || rest(b[1]) - rest(a[1]))
  return { total: amountIn(totals, fallback), paidTotal: amountIn(paidTotals, fallback), totals, paidTotals, pendingTotals, byCategory }
}

/** 數量 × 單價（取到小數第 2 位）；任一欄位空白或不是數字時回傳 null */
export function lineTotal(qty: string, unit: string): number | null {
  if (qty.trim() === '' || unit.trim() === '') return null
  const q = Number(qty)
  const u = Number(unit)
  if (!Number.isFinite(q) || !Number.isFinite(u) || q < 0 || u < 0) return null
  return Math.round(q * u * 100) / 100
}

/** 數量顯示：整數不帶小數點，沒有數量當作 1 */
export const formatQty = (q: number | undefined) => String(q ?? 1)

/**
 * 系統預設補上的時間：固定支出帶入時補 12:00，部分舊資料存 00:00。
 * 這兩個時間在記帳清單上不顯示，免得每一列都印出一樣的「12:00」雜訊（資料本身不變）。
 */
export const isDefaultTime = (time: string) => time === '12:00' || time === '00:00'

/** 清單上要顯示的時間：沒填或是系統預設時間就不顯示 */
export const displayTime = (time: string) => (!time || isDefaultTime(time) ? '' : time)

// 通勤、一天裡的先後關鍵字：時間相同（例如都是固定支出補的 12:00）時，「上班」排在「下班」前面
const DAY_FIRST = /上班|出門|去程|早上|早餐|出勤|行き|출근|\bto work\b|\bmorning\b/i
const DAY_LAST = /下班|回家|回程|晚上|晚餐|退勤|帰り|퇴근|\bhome\b|\bevening\b/i

/** 同一天、同一時間時的先後：上班／早上類 0、一般 1、下班／晚上類 2 */
export function dayPartRank(title: string): number {
  if (DAY_FIRST.test(title)) return 0
  if (DAY_LAST.test(title)) return 2
  return 1
}

/** 每日收據小卡：同一天的記帳 */
export interface ExpenseDay {
  /** YYYY-MM-DD；沒有日期的記帳放在空字串這一組 */
  date: string
  expenses: Expense[]
}

/**
 * 記帳清單依日期分組：日期新到舊，沒有日期的放最後。
 * 同一天內依時間由早到晚；時間相同時依「上班 → 一般 → 下班」，再依先記的在前
 * （清單資料是新記的在前，所以陣列裡越後面的越早記）。
 */
export function groupExpensesByDay(list: Expense[]): ExpenseDay[] {
  const order = new Map(list.map((e, i) => [e.id, i]))
  const byDay = new Map<string, Expense[]>()
  for (const e of list) {
    const key = e.date || ''
    const day = byDay.get(key)
    if (day) day.push(e)
    else byDay.set(key, [e])
  }
  const days = [...byDay.entries()].map(([date, expenses]) => ({
    date,
    expenses: [...expenses].sort(
      (a, b) => a.time.localeCompare(b.time) || dayPartRank(a.title) - dayPartRank(b.title) || (order.get(b.id) ?? 0) - (order.get(a.id) ?? 0),
    ),
  }))
  return days.sort((a, b) => (a.date === '' ? 1 : b.date === '' ? -1 : b.date.localeCompare(a.date)))
}

/** 一組記帳依幣別分開加總（不限週期，給每日小卡的當日小計用）；金額 0 的不計 */
export function currencyTotals(expenses: Expense[], fallback: string = DEFAULT_CURRENCY): Totals {
  const map = new Map<string, number>()
  for (const e of expenses) if (e.amt) addTo(map, expenseCurrency(e, fallback), e.amt)
  return toTotals(map, fallback)
}
