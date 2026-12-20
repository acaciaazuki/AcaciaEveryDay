import { periodOf } from './archive'
import type { ExpenseCategory } from './categories'
import type { Archive, Expense } from './schema'

/**
 * 把確認後的電子發票寫進記帳（純函式，store 的 importInvoices 呼叫）：
 * - 依每張發票自己的日期分流：本期（或未來）寫進 shopping，過去的帳期寫進對應的歷史封存（沒有那一期就建立）
 * - 碰撞列選「補入既有紀錄」時，只在既有那一筆補上發票號碼，不重複記帳
 * - 確認沖銷的作廢發票，從本期清單或歸檔裡移除
 * 回傳新的 shopping、archives，以及復原需要的資訊（revertInvoiceImport）。
 */

export interface InvoiceAddInput {
  invoiceNo: string
  date: string
  title: string
  store: string
  amt: number
  cat: ExpenseCategory
  note?: string
  subscriptionId?: string
}

export interface InvoiceImportPayload {
  add: InvoiceAddInput[]
  /** 只把發票號碼補進既有紀錄 */
  attach: { invoiceNo: string; existingId: string }[]
  /** 沖銷移除已作廢的既有紀錄 */
  voids: { existingId: string }[]
  /** 預設付款方式（選填） */
  payment?: string
}

export interface InvoiceImportSummary {
  added: number
  current: number
  archived: number
  attached: number
  voided: number
}

/** 復原用：剛新增的 id、補號前的原紀錄、被沖銷的原紀錄與位置、新建立的歸檔期別 */
export interface InvoiceUndoInfo {
  addedIds: string[]
  attachedBefore: { expense: Expense; archiveStart?: string }[]
  voided: { expense: Expense; archiveStart?: string; archive?: { start: string; end: string; archivedAt: number } }[]
}

export interface InvoiceApplyResult {
  shopping: Expense[]
  archives: Archive[]
  summary: InvoiceImportSummary
  undo: InvoiceUndoInfo
}

const sortArchives = (list: Iterable<Archive>) => [...list].sort((a, b) => b.start.localeCompare(a.start))
const byDate = (a: Expense, b: Expense) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time)

export function applyInvoiceImport(
  shopping: readonly Expense[],
  archives: readonly Archive[],
  payload: InvoiceImportPayload,
  opts: { todayISO: string; cycleStartDay: number; now: number; newId: () => string },
): InvoiceApplyResult {
  const current = periodOf(opts.todayISO, opts.cycleStartDay)
  let nextShopping = [...shopping]
  const buckets = new Map(archives.map((a) => [a.start, { ...a, expenses: [...a.expenses] }]))
  const undo: InvoiceUndoInfo = { addedIds: [], attachedBefore: [], voided: [] }
  const summary: InvoiceImportSummary = { added: 0, current: 0, archived: 0, attached: 0, voided: 0 }
  const touched = new Set<string>()
  const payment = payload.payment?.trim()

  // 作廢沖銷
  const voidIds = new Set(payload.voids.map((v) => v.existingId))
  if (voidIds.size > 0) {
    for (const e of nextShopping) if (voidIds.has(e.id)) undo.voided.push({ expense: e })
    nextShopping = nextShopping.filter((e) => !voidIds.has(e.id))
    for (const [start, a] of buckets) {
      const hit = a.expenses.filter((e) => voidIds.has(e.id))
      if (hit.length === 0) continue
      for (const e of hit) undo.voided.push({ expense: e, archiveStart: start, archive: { start: a.start, end: a.end, archivedAt: a.archivedAt } })
      a.expenses = a.expenses.filter((e) => !voidIds.has(e.id))
      touched.add(start)
    }
    summary.voided = undo.voided.length
  }

  // 只補發票號碼
  for (const { invoiceNo, existingId } of payload.attach) {
    const i = nextShopping.findIndex((e) => e.id === existingId)
    if (i >= 0) {
      undo.attachedBefore.push({ expense: nextShopping[i] })
      nextShopping[i] = { ...nextShopping[i], invoiceNo }
      summary.attached++
      continue
    }
    for (const [start, a] of buckets) {
      const j = a.expenses.findIndex((e) => e.id === existingId)
      if (j < 0) continue
      undo.attachedBefore.push({ expense: a.expenses[j], archiveStart: start })
      a.expenses[j] = { ...a.expenses[j], invoiceNo }
      touched.add(start)
      summary.attached++
      break
    }
  }

  // 新增：依各自的日期分流到本期或歷史封存
  const newCurrent: Expense[] = []
  for (const x of payload.add) {
    const expense: Expense = {
      id: opts.newId(),
      title: x.title,
      amt: Math.max(0, Math.round(x.amt)),
      store: x.store,
      cat: x.cat,
      currency: 'TWD',
      date: x.date,
      time: '',
      // 發票代表已經發生的消費
      done: true,
      invoiceNo: x.invoiceNo,
      ...(x.note && { note: x.note }),
      ...(payment && { payment }),
      ...(x.subscriptionId && { subscriptionId: x.subscriptionId }),
    }
    undo.addedIds.push(expense.id)
    summary.added++
    const period = periodOf(x.date, opts.cycleStartDay)
    if (period.start >= current.start) {
      newCurrent.push(expense)
      summary.current++
    } else {
      const bucket = buckets.get(period.start) ?? { start: period.start, end: period.end, archivedAt: opts.now, expenses: [] }
      bucket.expenses.push(expense)
      buckets.set(period.start, bucket)
      touched.add(period.start)
      summary.archived++
    }
  }
  for (const start of touched) buckets.get(start)!.expenses.sort(byDate)
  // 新增的放在清單最前面（跟手動新增一樣）
  nextShopping = [...newCurrent.sort(byDate).reverse(), ...nextShopping]
  const nextArchives = sortArchives([...buckets.values()].filter((a) => a.expenses.length > 0 || !touched.has(a.start)))
  return { shopping: nextShopping, archives: nextArchives, summary, undo }
}

/** 一鍵復原：移除剛匯入的、還原補號前的紀錄、把沖銷掉的放回原位 */
export function revertInvoiceImport(shopping: readonly Expense[], archives: readonly Archive[], undo: InvoiceUndoInfo): { shopping: Expense[]; archives: Archive[] } {
  const added = new Set(undo.addedIds)
  const before = new Map(undo.attachedBefore.map((x) => [x.expense.id, x.expense]))
  const fix = (e: Expense) => before.get(e.id) ?? e
  let nextShopping = shopping.filter((e) => !added.has(e.id)).map(fix)
  const buckets = new Map(archives.map((a) => [a.start, { ...a, expenses: a.expenses.filter((e) => !added.has(e.id)).map(fix) }]))
  for (const v of undo.voided) {
    const exists = nextShopping.some((e) => e.id === v.expense.id) || [...buckets.values()].some((a) => a.expenses.some((e) => e.id === v.expense.id))
    if (exists) continue
    if (!v.archiveStart) {
      nextShopping = [v.expense, ...nextShopping]
      continue
    }
    const b = buckets.get(v.archiveStart) ?? { ...(v.archive ?? { start: v.archiveStart, end: v.archiveStart, archivedAt: 0 }), expenses: [] }
    b.expenses = [...b.expenses, v.expense].sort(byDate)
    buckets.set(v.archiveStart, b)
  }
  return { shopping: nextShopping, archives: sortArchives([...buckets.values()].filter((a) => a.expenses.length > 0)) }
}
