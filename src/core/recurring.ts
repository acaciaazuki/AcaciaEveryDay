import { periodOf } from './archive'
import { toLocalISO } from './date'
import { normalizeCycleDay, shiftPeriod, type BillingPeriod } from './expenses'
import { newId, type Archive, type Expense, type Recurring, type RecurringFreq } from './schema'

/** 舊欄位 batchMonths 的上限（舊版 App 的資料格式只接受 1–12） */
export const BATCH_MONTHS_MAX = 12

/**
 * 扣款日落在本期的哪一天（週期的結算起始日記在 period.day，舊的週期物件沒有時當作 10 日）：
 * 扣款日大於等於結算起始日的，在週期開始的那個月；小於的在下個月。
 * 那個月沒有這一天（例如 2 月 31 日）時用月底；結算起始日設在月底附近時，結果超出週期就夾在週期的頭尾，一定落在週期內。
 */
export function dueDateInPeriod(day: number, period: BillingPeriod): string {
  const cycleDay = normalizeCycleDay(period.day)
  const [y, m] = period.start.split('-').map(Number) as [number, number]
  const month = day >= cycleDay ? m - 1 : m // Date 的月份從 0 開始
  const last = new Date(y, month + 1, 0).getDate()
  const date = toLocalISO(new Date(y, month, Math.min(day, last)))
  return date < period.start ? period.start : date > period.end ? period.end : date
}

export { shiftPeriod }

/** 「範本 id＋週期開始日」的識別字串，用來判斷某個月份是否已加入 */
export const importKey = (recurringId: string, periodStart: string) => `${recurringId}@${periodStart}`
/** 「範本 id＋扣款日」：改過結算日之後週期開始日會變，用扣款日再擋一次，同一筆扣款不會重複帶入 */
export const importDateKey = (recurringId: string, date: string) => `${recurringId}#${date}`

/** 所有已經帶入過的「範本＋週期」與「範本＋扣款日」（記帳清單與歸檔都算，所以歸檔後也不會重複帶入） */
export function importedKeys(shopping: Expense[], archives: Archive[]): Set<string> {
  const keys = new Set<string>()
  const scan = (list: Expense[]) => {
    for (const e of list) {
      if (!e.recurringId) continue
      if (e.recurringPeriod) keys.add(importKey(e.recurringId, e.recurringPeriod))
      if (e.date) keys.add(importDateKey(e.recurringId, e.date))
    }
  }
  scan(shopping)
  for (const a of archives) scan(a.expenses)
  return keys
}

/** 本期已經帶入過的範本 id：帶入時記的週期是本期，或扣款日落在本期內（改過結算日也認得出來） */
export function importedInPeriod(period: BillingPeriod, shopping: Expense[], archives: Archive[]): Set<string> {
  const ids = new Set<string>()
  const scan = (list: Expense[]) => {
    for (const e of list) {
      if (!e.recurringId) continue
      if (e.recurringPeriod === period.start || (e.date && e.date >= period.start && e.date <= period.end)) ids.add(e.recurringId)
    }
  }
  scan(shopping)
  for (const a of archives) scan(a.expenses)
  return ids
}

/**
 * 一次批次最多加幾次扣款，依頻率而定：每週 52、隔週 26、每月 12（約一年份）；
 * 每兩個月、每季、每半年、每年是 12、8、4、2（約兩年份）
 */
export const BATCH_COUNT_MAX: Record<RecurringFreq, number> = { weekly: 52, biweekly: 26, monthly: 12, bimonthly: 12, quarterly: 8, semiannual: 4, yearly: 2 }

/**
 * 一次批次加幾次扣款：優先用 batchCount，沒有時沿用舊的 batchMonths（每月時月數就是次數），
 * 亂填或超過該頻率上限的一律收斂到 1–上限
 */
export const batchCountOf = (r: Pick<Recurring, 'batchMonths' | 'batchCount' | 'freq' | 'start'>) =>
  Math.min(BATCH_COUNT_MAX[freqOf(r)], Math.max(1, Math.floor(Number(r.batchCount ?? r.batchMonths) || 1)))

/** 分期進度：已付到第 paid 期／共 total 期（paid = next − 1） */
export const progressOf = (r: Pick<Recurring, 'installments'>) =>
  r.installments && { paid: Math.min(r.installments.total, Math.max(0, r.installments.next - 1)), total: r.installments.total }

export interface PlannedMonth {
  period: BillingPeriod
  date: string
  /** 分期款的第幾期；不是分期就沒有 */
  installment?: number
}

/** 以月計算的頻率：隔幾個月扣一次 */
const MONTH_STEP: Partial<Record<RecurringFreq, number>> = { bimonthly: 2, quarterly: 3, semiannual: 6, yearly: 12 }
/** 以週計算的頻率：隔幾天扣一次 */
const DAY_STEP: Partial<Record<RecurringFreq, number>> = { weekly: 7, biweekly: 14 }

const parseISO = (iso: string) => new Date(`${iso}T00:00`)
const addDaysISO = (iso: string, n: number) => {
  const d = parseISO(iso)
  d.setDate(d.getDate() + n)
  return toLocalISO(d)
}
/** 某年某月（月份可超出 0–11）的第 day 天；那個月沒有這一天時用月底 */
const monthDay = (y: number, m: number, day: number) => toLocalISO(new Date(y, m, Math.min(day, new Date(y, m + 1, 0).getDate())))

/** 實際使用的頻率：每月以外的頻率沒有有效的首次扣款日時，當作每月（用 day）計算 */
export const freqOf = (r: Pick<Recurring, 'freq' | 'start'>): RecurringFreq => (r.freq && r.freq !== 'monthly' && r.start ? r.freq : 'monthly')

/** 每月以外的頻率：從 from（含）起的接下來 count 次扣款日 */
export function nextOccurrences(r: Pick<Recurring, 'freq' | 'start'>, from: string, count: number): string[] {
  const freq = freqOf(r)
  const start = r.start!
  const out: string[] = []
  const days = DAY_STEP[freq]
  if (days) {
    const gap = Math.round((parseISO(from).getTime() - parseISO(start).getTime()) / 86_400_000)
    let date = addDaysISO(start, Math.max(0, Math.ceil(gap / days)) * days)
    for (; out.length < count; date = addDaysISO(date, days)) out.push(date)
    return out
  }
  const months = MONTH_STEP[freq]
  if (!months) return out
  const [y, m, d] = start.split('-').map(Number) as [number, number, number]
  // 最多算 100 年，避免首次扣款日填得很早時跑不完
  for (let k = 0; k < 1200 && out.length < count; k++) {
    const date = monthDay(y, m - 1 + k * months, d)
    if (date >= from) out.push(date)
  }
  return out
}

/**
 * 這次批次涵蓋的扣款（不管有沒有加入過）：從本期起往後數 batchCount 次。
 * 每月是連續 batchCount 個週期各一次；其他頻率依首次扣款日推算，本期還沒輪到時從下一次開始算
 */
export function dueInBatch(r: Recurring, period: BillingPeriod): { period: BillingPeriod; date: string }[] {
  const count = batchCountOf(r)
  if (freqOf(r) === 'monthly') return Array.from({ length: count }, (_, k) => shiftPeriod(period, k)).map((p) => ({ period: p, date: dueDateInPeriod(r.day, p) }))
  const cycleDay = normalizeCycleDay(period.day)
  return nextOccurrences(r, period.start, count).map((date) => ({ period: periodOf(date, cycleDay), date }))
}

/**
 * 這個範本這次批次會產生哪些扣款：從本期起往後數 batchCount 次扣款各一筆，
 * 略過已加入的（每月：同一個週期或同一個扣款日；其他頻率：同一個扣款日）；分期款從 next 起依序編號，超過總期數就不再產生。
 */
export function planImport(r: Recurring, period: BillingPeriod, already: Set<string>): PlannedMonth[] {
  if (r.done) return []
  const inst = r.installments
  const monthly = freqOf(r) === 'monthly'
  const out: PlannedMonth[] = []
  for (const { period: p, date } of dueInBatch(r, period)) {
    if ((monthly && already.has(importKey(r.id, p.start))) || already.has(importDateKey(r.id, date))) continue
    const installment = inst ? inst.next + out.length : undefined
    if (inst && installment! > inst.total) break
    out.push({ period: p, date, installment })
  }
  return out
}

export interface ImportPick {
  id: string
  /** 每一期的金額（可在帶入前微調，不會改到範本） */
  amount: number
  note: string
}

export interface ImportResult {
  expenses: Expense[]
  templates: Recurring[]
  /** 這次帶入後剛好付完最後一期、自動標記完成的範本 */
  completed: Recurring[]
}

/**
 * 把勾選的範本寫成記帳：每個範本依自己的批次月數，從本期起連續產生，已加入的月份略過。
 * 分期款依序編號，帶入後 next 前進，最後一期帶入後自動標記完成。
 */
export function buildImports(templates: Recurring[], picks: ImportPick[], period: BillingPeriod, already: Set<string>, time = '12:00'): ImportResult {
  const byId = new Map(templates.map((r) => [r.id, r]))
  const expenses: Expense[] = []
  const bumped = new Map<string, Recurring>()
  const completed: Recurring[] = []
  for (const p of picks) {
    const r = byId.get(p.id)
    if (!r || bumped.has(r.id)) continue
    const plan = planImport(r, period, already)
    if (plan.length === 0) continue
    const inst = r.installments
    const note = p.note.trim()
    const amt = Number.isFinite(p.amount) && p.amount > 0 ? Math.round(p.amount * 100) / 100 : 0
    for (const m of plan) {
      expenses.push({
        id: newId(),
        title: inst ? `${r.name}（${m.installment}/${inst.total}）` : r.name,
        amt,
        store: '',
        cat: r.cat,
        customCat: r.cat === 'other' ? r.customCat || undefined : undefined,
        currency: r.currency,
        date: m.date,
        time,
        // 跟一般記帳一樣先是未勾選，實際扣款後可以自己打勾
        done: false,
        note: note || undefined,
        // 範本有自訂卡片顏色時，帶入的記帳沿用
        ...(r.bgColor ? { bgColor: r.bgColor } : {}),
        ...(r.titleColor ? { titleColor: r.titleColor } : {}),
        recurringId: r.id,
        recurringPeriod: m.period.start,
        installment: m.installment,
      })
    }
    if (inst) {
      const next = inst.next + plan.length
      const done = next > inst.total
      const updated = { ...r, installments: { ...inst, next }, done }
      bumped.set(r.id, updated)
      if (done) completed.push(updated)
    } else {
      bumped.set(r.id, r)
    }
  }
  return { expenses, templates: templates.map((r) => bumped.get(r.id) ?? r), completed }
}

/**
 * 刪掉帶入的分期記帳時，如果刪到的包含最近一次帶入的那期，就把範本的期數往回退：
 * 從最新一期往前，連續被刪掉的都退回去，讓使用者重新帶入時期數不會跳號。
 * 只刪中間某一期（後面還有）時維持原狀；範本已刪的也不處理。
 */
export function rollbackInstallments(templates: Recurring[], removed: Expense[]): Recurring[] {
  const gone = new Map<string, Set<number>>()
  for (const e of removed) {
    if (!e.recurringId || e.installment == null) continue
    const set = gone.get(e.recurringId) ?? new Set<number>()
    set.add(e.installment)
    gone.set(e.recurringId, set)
  }
  if (gone.size === 0) return templates
  return templates.map((r) => {
    const set = gone.get(r.id)
    if (!set || !r.installments) return r
    let next = r.installments.next
    while (next > 1 && set.has(next - 1)) next--
    return next === r.installments.next ? r : { ...r, installments: { ...r.installments, next }, done: false }
  })
}

/** 刪掉一筆帶入的分期記帳（見 rollbackInstallments） */
export const rollbackInstallment = (templates: Recurring[], removed: Expense): Recurring[] => rollbackInstallments(templates, [removed])

/**
 * 在記帳簿改了固定支出帶入的那一筆金額時，可以一併更新的內容。
 * - later：已經先加入、日期更晚、還沒付款，而且金額還是原本金額的各期（自己改過金額的不動）
 * - isLatest：這一筆之後沒有已付款或已經到期的帳。更正更早的舊帳時是 false，不該預設改掉現在的金額
 */
export function recurringAmountSync(expense: Expense, template: Recurring, shopping: readonly Expense[], archives: readonly Archive[], todayISO: string): { later: Expense[]; isLatest: boolean } {
  const isLater = (e: Expense) => e.id !== expense.id && e.recurringId === template.id && e.date > expense.date
  const laterLive = shopping.filter(isLater)
  return {
    later: laterLive.filter((e) => !e.done && e.unitPrice == null && e.currency === template.currency && (e.amt === template.amount || e.amt === expense.amt)),
    isLatest: !laterLive.some((e) => e.done || e.date <= todayISO) && !archives.some((a) => a.expenses.some(isLater)),
  }
}
