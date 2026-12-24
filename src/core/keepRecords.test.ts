import { describe, expect, it } from 'vitest'
import { archiveEnded } from './archive'
import { dayExtras, writeDiary } from './dayExtras'
import { isDue, nearestDue, restocked } from './inventory'
import { paymentOf } from './ledgerFilters'
import { sanitizeDiary, sanitizeTasks } from './sanitize'
import type { Expense, InventoryItem, Subscription, Task } from './schema'
import { completeShoppingItem, restockOnly } from './shoppingBridge'
import { subscriptionToExpense } from './subscriptions'
import { doneTasksByDate, toggleTaskDone } from './tasks'

const ex = (id: string, p: Partial<Expense> = {}): Expense => ({ id, title: id, amt: 0, store: '', cat: 'other', date: '2026-12-05', time: '', done: false, ...p })
const milk: InventoryItem = { id: 'i', name: '牛奶', cat: 'chilled', unit: '瓶', stock: 0, minStock: 1, lastReplaced: '', cycleDays: 0, expiry: '2026-12-20', openedDate: '', paoMonths: 0, note: '' }
const sub: Subscription = { id: 's', name: '影音', plan: '', cat: 'life', cycle: 'monthly', amount: 390, currency: 'TWD', nextDate: '2026-12-24', payment: '信用卡', status: 'active', note: '' }

describe('換期時不弄丟還沒處理完的記帳', () => {
  it('待買與還沒收回的代墊留在清單；已購、已結清與固定支出照常歸檔', () => {
    const r = archiveEnded(
      [ex('待買'), ex('代墊', { done: true, amt: 500, owedBy: '小惠' }), ex('已結清', { done: true, owedBy: '小惠', owedSettled: true }), ex('已購', { done: true }), ex('房租', { recurringId: 'r' })],
      [],
      '2026-12-10',
      1,
    )
    expect(r.shopping.map((e) => e.id)).toEqual(['待買', '代墊'])
    expect(r.archives[0]!.expenses.map((e) => e.id)).toEqual(['已結清', '已購', '房租'])
  })
})

describe('買到的那天才是消費日', () => {
  const run = (e: Expense) => completeShoppingItem({ shopping: [e], inventory: [] }, e.id, '2026-12-24')
  it('待買打勾時日期改成今天，並記下原本的日期', () => {
    const r = run(ex('牙膏'))
    expect(r.state.shopping[0]).toMatchObject({ done: true, date: '2026-12-24' })
    expect(r.followUp?.movedFrom).toBe('2026-12-05')
  })
  it('固定支出與已經記過帳的不動日期', () => {
    expect(run(ex('房租', { recurringId: 'r' })).state.shopping[0]!.date).toBe('2026-12-05')
    expect(run(ex('記過', { loggedAt: 1 })).state.shopping[0]!.date).toBe('2026-12-05')
  })
})

describe('庫存與期限', () => {
  it('用完之後不再提醒到期；補貨沒填新期限時清掉舊的，還有剩的維持', () => {
    expect(isDue(milk, '2026-12-24')).toBe(false)
    expect(isDue({ ...milk, stock: 1 }, '2026-12-24')).toBe(true)
    expect(restocked(milk, 2)).toMatchObject({ stock: 2, expiry: '' })
    expect(restocked({ ...milk, stock: 1 }, 2)).toMatchObject({ stock: 3, expiry: '2026-12-20' })
  })
  it('從購物清單補貨時寫入新的有效期限', () => {
    const r = restockOnly({ shopping: [ex('牛奶', { done: true, sourceInventoryId: 'i' })], inventory: [milk] }, '牛奶', '2027-01-05')
    expect(r.state.inventory[0]).toMatchObject({ stock: 1, expiry: '2027-01-05' })
    expect(nearestDue(r.state.inventory[0]!, '2026-12-24')?.daysLeft).toBe(12)
  })
})

describe('訂閱記帳的付款方式', () => {
  it('寫進付款方式欄位；以前存在備註的也認得', () => {
    expect(subscriptionToExpense(sub, '2026-12-24')).toMatchObject({ payment: '信用卡' })
    expect(paymentOf({ subscriptionId: 's', note: '信用卡' })).toBe('信用卡')
    expect(paymentOf({ note: '給媽媽' })).toBe('')
  })
})

describe('行事曆回顧', () => {
  it('完成的緩緩：有日期的留在那一天，不限期的放在完成那天；取消勾選時清掉完成時間', () => {
    const at = new Date(2026, 11, 24, 10).getTime()
    const base: Task = { id: 'a', title: 'a', loc: '', date: '2026-12-22', time: '', done: false }
    const one = toggleTaskDone([base], 'a', '2026-12-24', () => 'n', at).tasks
    const two = toggleTaskDone([{ ...base, id: 'b', date: '' }], 'b', '2026-12-24', () => 'n', at).tasks
    const map = doneTasksByDate([...one, ...two])
    expect(map.get('2026-12-22')?.map((t) => t.id)).toEqual(['a'])
    expect(map.get('2026-12-24')?.map((t) => t.id)).toEqual(['b'])
    expect(toggleTaskDone(two, 'b', '2026-12-24', () => 'n').tasks[0]).not.toHaveProperty('doneAt')
  })

  it('扣款日與到期日：記過帳的扣款、用完的用品與開始訂閱之前不列', () => {
    const data = { subscriptions: [sub], inventory: [{ ...milk, stock: 1, expiry: '2027-01-03' }, { ...milk, id: 'z', stock: 0, expiry: '2027-01-03' }], shopping: [ex('x', { subscriptionId: 's', date: '2026-12-24' })], archives: [] }
    const map = dayExtras(data, '2026-11-01', '2027-01-31')
    expect([...map.entries()].map(([d, l]) => [d, l.map((x) => x.id)])).toEqual([
      ['2027-01-24', ['sub-s']],
      ['2027-01-03', ['inv-expiry-i']],
    ])
  })

  it('日記一天一篇：清空就移除，內容沒變時回傳原本的陣列；壞掉的紀錄略過', () => {
    const a = writeDiary([], '2026-12-24', '聖誕夜')
    expect(a).toEqual([{ date: '2026-12-24', text: '聖誕夜' }])
    expect(writeDiary(a, '2026-12-24', '聖誕夜')).toBe(a)
    expect(writeDiary(a, '2026-12-24', '  ')).toEqual([])
    expect(sanitizeDiary([{ date: 'x', text: 'a' }, { date: '2026-12-24', text: 'b' }])).toEqual([{ date: '2026-12-24', text: 'b' }])
  })

  it('每年重複的緩緩重新打開 App 後仍然重複', () => {
    const t = [{ id: 'y', title: '健檢', loc: '', date: '2026-12-24', time: '', done: false, recurrence: 'yearly' }]
    expect(sanitizeTasks(t)).toBe(t)
  })
})
