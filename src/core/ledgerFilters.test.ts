import { describe, expect, it } from 'vitest'
import { isOwedPending, isLargeExpense, largeThreshold, matchesExtraFilter, NO_EXTRA_FILTER, paymentOptions } from './ledgerFilters'
import type { Expense } from './schema'

const ex = (p: Partial<Expense>): Expense => ({ id: 'x', title: 't', amt: 100, store: '', cat: 'food', date: '2026-12-15', time: '', done: true, ...p })

describe('記帳篩選', () => {
  it('大額門檻依幣別：新臺幣 10,000、日圓 50,000，沒列到的幣別 500', () => {
    expect(largeThreshold('TWD')).toBe(10_000)
    expect(largeThreshold('JPY')).toBe(50_000)
    expect(largeThreshold('EUR')).toBe(500)
    expect(isLargeExpense(ex({ amt: 55_000 }), 'TWD')).toBe(true)
    expect(isLargeExpense(ex({ amt: 9_999 }), 'TWD')).toBe(false)
    expect(isLargeExpense(ex({ amt: 600, currency: 'EUR' }), 'TWD')).toBe(true)
  })

  it('付款方式選項：用得多的排前面，沒填的不列、前後空白不算不同', () => {
    expect(paymentOptions([ex({ payment: '現金' }), ex({ payment: '信用卡' }), ex({ payment: ' 現金 ' }), ex({}), ex({ payment: '' })])).toEqual(['現金', '信用卡'])
  })

  it('付款方式、不含大額、不含固定支出可以一起用', () => {
    const cash = ex({ payment: '現金' })
    const bike = ex({ payment: '現金', amt: 55_000 })
    const loan = ex({ payment: '銀行轉帳', recurringId: 'r1' })
    expect(matchesExtraFilter(cash, NO_EXTRA_FILTER)).toBe(true)
    expect(matchesExtraFilter(loan, { ...NO_EXTRA_FILTER, payment: '現金' })).toBe(false)
    expect(matchesExtraFilter(bike, { ...NO_EXTRA_FILTER, noLarge: true }, 'TWD')).toBe(false)
    expect(matchesExtraFilter(loan, { ...NO_EXTRA_FILTER, noFixed: true })).toBe(false)
    expect(matchesExtraFilter(cash, { payment: '現金', noLarge: true, noFixed: true, owedOnly: false }, 'TWD')).toBe(true)
  })

  it('待轉帳：有填代購對象而且還沒結清；只看待轉帳時其他的都篩掉', () => {
    expect(isOwedPending(ex({ owedBy: '小惠姊' }))).toBe(true)
    expect(isOwedPending(ex({ owedBy: '小惠姊', owedSettled: true }))).toBe(false)
    expect(isOwedPending(ex({ owedBy: '  ' }))).toBe(false)
    expect(isOwedPending(ex({}))).toBe(false)
    expect(matchesExtraFilter(ex({}), { ...NO_EXTRA_FILTER, owedOnly: true })).toBe(false)
    expect(matchesExtraFilter(ex({ owedBy: '小惠姊' }), { ...NO_EXTRA_FILTER, owedOnly: true })).toBe(true)
  })
})
