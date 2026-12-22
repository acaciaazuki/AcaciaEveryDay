import type { Expense } from './schema'

/**
 * 把某一筆記帳複製成「今天」的一筆（例如每天的通勤計程車）：沿用品名、金額、分類、幣別、付款方式、商店、備註、時間與顏色，
 * 日期改成今天。跟原本那一筆綁在一起的連動資料一律不帶（固定支出範本、分期、訂閱、庫存入庫、電子發票、收尾記帳），
 * 免得複製出來的那一筆被當成同一次扣款或重複入庫；代購對象保留，但一律重新標成待轉帳。
 */
export function copyExpenseToDate(e: Expense, date: string): Omit<Expense, 'id' | 'done'> {
  const {
    id: _id,
    done: _done,
    recurringId: _recurringId,
    recurringPeriod: _recurringPeriod,
    installment: _installment,
    subscriptionId: _subscriptionId,
    stockedItemId: _stockedItemId,
    stockedQty: _stockedQty,
    invoiceNo: _invoiceNo,
    sourceInventoryId: _sourceInventoryId,
    loggedAt: _loggedAt,
    owedSettled: _owedSettled,
    ...rest
  } = e
  return { ...rest, date }
}
