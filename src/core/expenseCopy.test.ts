import { describe, expect, it } from 'vitest'
import { copyExpenseToDate } from './expenseCopy'
import type { Expense } from './schema'

describe('複製記帳到今天', () => {
  it('沿用品名、金額、付款方式與時間，日期改成今天，連動資料都不帶', () => {
    const e: Expense = {
      id: 'a',
      title: '搭計程車上班',
      amt: 130,
      store: '',
      cat: 'transport',
      date: '2026-12-15',
      time: '08:10',
      done: true,
      payment: '現金',
      recurringId: 'r1',
      recurringPeriod: '2026-12-10',
      subscriptionId: 's1',
      stockedItemId: 'i1',
      stockedQty: 1,
      invoiceNo: 'AB12345678',
      loggedAt: 1,
      owedBy: '小惠姊',
      owedSettled: true,
    }
    const copy = copyExpenseToDate(e, '2026-12-22')
    expect(copy).toMatchObject({ title: '搭計程車上班', amt: 130, cat: 'transport', time: '08:10', payment: '現金', date: '2026-12-22', owedBy: '小惠姊' })
    for (const k of ['id', 'done', 'recurringId', 'recurringPeriod', 'subscriptionId', 'stockedItemId', 'stockedQty', 'invoiceNo', 'loggedAt', 'owedSettled']) {
      expect(copy, k).not.toHaveProperty(k)
    }
  })
})
