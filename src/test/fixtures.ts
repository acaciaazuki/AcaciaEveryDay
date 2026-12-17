import { addDays } from '../core/date'
import type { InventoryItem, Subscription } from '../core/schema'
import { addMonths } from '../core/subscriptions'

/**
 * 測試用的固定資料（App 本身已不提供範例資料）：
 * 4 筆用品涵蓋即期、逾期、待補貨；3 筆訂閱的扣款日都在 30 天內。日期相對傳入的今天。
 */
export function fixtureInventory(todayISO: string): InventoryItem[] {
  const base = { expiry: '', openedDate: '', paoMonths: 0, lastReplaced: '', cycleDays: 0, note: '' }
  return [
    { ...base, id: 'inv-sponge', name: '洗碗海綿', unit: '個', cat: 'kitchen', stock: 1, minStock: 2, lastReplaced: addDays(todayISO, -26), cycleDays: 30 },
    { ...base, id: 'inv-toothbrush', name: '牙刷', unit: '支', cat: 'personal', stock: 3, minStock: 1, lastReplaced: addDays(todayISO, -95), cycleDays: 90 },
    { ...base, id: 'inv-tissue', name: '抽取式衛生紙', unit: '包', cat: 'home', stock: 2, minStock: 4 },
    { ...base, id: 'inv-bodywash', name: '沐浴乳', unit: '瓶', cat: 'personal', stock: 2, minStock: 1, openedDate: addDays(addMonths(todayISO, -6), 3), paoMonths: 6, expiry: addMonths(todayISO, 18) },
  ]
}

export function fixtureSubscriptions(todayISO: string, payment = '信用卡'): Subscription[] {
  return [
    { id: 'sub-gemini', name: 'Google Gemini', plan: 'Advanced', cat: 'tools', cycle: 'monthly', amount: 650, currency: 'TWD', nextDate: addDays(todayISO, 5), payment, status: 'active', note: '' },
    { id: 'sub-claude', name: 'Claude', plan: 'Pro', cat: 'work', cycle: 'monthly', amount: 20, currency: 'USD', nextDate: addDays(todayISO, 12), payment, status: 'active', note: '' },
    { id: 'sub-one', name: 'Google One', plan: '2 TB', cat: 'life', cycle: 'yearly', amount: 3300, currency: 'TWD', nextDate: addDays(todayISO, 26), payment, status: 'active', note: '' },
  ]
}
