import { periodOf } from './archive'
import { toLocalISO } from './date'
import { normalizeCycleDay } from './expenses'
import type { Archive, Expense } from './schema'

/**
 * 記帳清單與歷史歸檔匯出為標準 CSV（UTF-8 with BOM，Excel／Numbers 直接開啟不會亂碼）。
 * 內建試算表公式注入防護（Formula Injection Defense）：儲存格若以 `=`、`+`、`-`、`@`、Tab 或 CR 開頭，
 * 自動在最前面補單引號 `'`，避免惡意字串在試算表軟體中被當成公式執行。
 */
const FORMULA_PREFIX = /^[=+\-@\t\r]/

export function escapeCsvCell(value: string | number | boolean | null | undefined): string {
  if (value === null || value === undefined) return ''
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : ''
  if (typeof value === 'boolean') return value ? '1' : '0'
  const safe = FORMULA_PREFIX.test(value) ? `'${value}` : value
  if (/[",\r\n]/.test(safe)) return `"${safe.replace(/"/g, '""')}"`
  return safe
}

export interface CsvHeaders {
  period: string
  date: string
  time: string
  title: string
  category: string
  store: string
  quantity: string
  unitPrice: string
  amount: string
  currency: string
  done: string
  note: string
  categoryLabel: (e: Expense) => string
  currentPeriodLabel: string
}

export interface CsvExportOptions {
  /** 今天日期（YYYY-MM-DD）：提供時會依結算起始日自動判斷 shopping 內的未來預定款項或跨期項目並標出實際週期區間 */
  todayISO?: string
  /** 每月結算起始日（1–31，預設 10 日） */
  cycleStartDay?: number
}

export function expensesToCsv(
  shopping: readonly Expense[],
  archives: readonly Archive[],
  defaultCurrency: string,
  headers: CsvHeaders,
  options?: CsvExportOptions,
): string {
  const cycleDay = normalizeCycleDay(options?.cycleStartDay)
  const currentPeriod = options?.todayISO ? periodOf(options.todayISO, cycleDay) : null
  const shoppingPeriodLabel = (e: Expense): string => {
    if (!currentPeriod || !e.date) return headers.currentPeriodLabel
    if (e.date >= currentPeriod.start && e.date <= currentPeriod.end) return headers.currentPeriodLabel
    const p = periodOf(e.date, cycleDay)
    return `${p.start}~${p.end}`
  }

  const rows: (string | number | boolean | undefined)[][] = [
    [
      headers.period,
      headers.date,
      headers.time,
      headers.title,
      headers.category,
      headers.store,
      headers.quantity,
      headers.unitPrice,
      headers.amount,
      headers.currency,
      headers.done,
      headers.note,
    ],
  ]

  const entries: { period: string; expense: Expense }[] = [
    ...shopping.map((expense) => ({ period: shoppingPeriodLabel(expense), expense })),
    ...archives.flatMap((a) => a.expenses.map((expense) => ({ period: `${a.start}~${a.end}`, expense }))),
  ].sort((a, b) => (b.expense.date + b.expense.time).localeCompare(a.expense.date + a.expense.time))

  for (const { period, expense: e } of entries) {
    rows.push([
      period,
      e.date,
      e.time,
      e.title,
      headers.categoryLabel(e),
      e.store,
      e.quantity ?? '',
      e.unitPrice ?? '',
      e.amt,
      e.currency || defaultCurrency,
      e.done,
      e.note ?? '',
    ])
  }

  return '\uFEFF' + rows.map((r) => r.map(escapeCsvCell).join(',')).join('\r\n') + '\r\n'
}

export const csvFileName = (now = new Date()) => `acacia-expenses-${toLocalISO(now)}.csv`
