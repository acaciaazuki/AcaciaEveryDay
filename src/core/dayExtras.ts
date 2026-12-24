import { nextReplace, paoDate, type DueKind } from './inventory'
import { DIARY_MAX, type Archive, type DiaryEntry, type Expense, type InventoryItem, type Subscription } from './schema'
import { chargeDates, isSubscriptionLogged } from './subscriptions'

/** 行事曆上由其他功能即時算出來的項目：訂閱扣款日、用品到期或該更換的日子。不另外存，來源改了就跟著變 */
export type DayExtra = { kind: 'sub'; id: string; sub: Subscription } | { kind: 'inv'; id: string; item: InventoryItem; due: DueKind }

export interface DayExtraInput {
  subscriptions: readonly Subscription[]
  inventory: readonly InventoryItem[]
  shopping: readonly Expense[]
  archives: readonly Archive[]
}

/**
 * [from, to]（含頭尾）每一天的扣款與到期日。
 * - 只列使用中的訂閱，從填寫的扣款日開始；已經記帳的那一次不列（記帳本身就在行事曆上）
 * - 未開封期限只在還有庫存時列；更換日與開封後期限照列
 */
export function dayExtras(data: DayExtraInput, from: string, to: string): Map<string, DayExtra[]> {
  const out = new Map<string, DayExtra[]>()
  const push = (iso: string, x: DayExtra) => {
    if (!iso || iso < from || iso > to) return
    const list = out.get(iso)
    if (list) list.push(x)
    else out.set(iso, [x])
  }
  for (const sub of data.subscriptions) {
    if (sub.status !== 'active' || !sub.nextDate) continue
    for (const date of chargeDates(sub, sub.nextDate > from ? sub.nextDate : from, to)) {
      if (!isSubscriptionLogged(sub.id, date, data.shopping, data.archives)) push(date, { kind: 'sub', id: `sub-${sub.id}`, sub })
    }
  }
  for (const item of data.inventory) {
    push(nextReplace(item), { kind: 'inv', id: `inv-replace-${item.id}`, item, due: 'replace' })
    if (item.stock > 0) push(item.expiry, { kind: 'inv', id: `inv-expiry-${item.id}`, item, due: 'expiry' })
    push(paoDate(item), { kind: 'inv', id: `inv-pao-${item.id}`, item, due: 'pao' })
  }
  return out
}

/** 寫入某一天的日記；清空（只剩空白）就移除那一天。內容沒變時回傳原本的陣列 */
export function writeDiary(diary: readonly DiaryEntry[], date: string, text: string): readonly DiaryEntry[] {
  const value = text.trim() ? text.slice(0, DIARY_MAX) : ''
  const old = diary.find((d) => d.date === date)
  if ((old?.text ?? '') === value) return diary
  if (!value) return diary.filter((d) => d.date !== date)
  return old ? diary.map((d) => (d.date === date ? { ...d, text: value } : d)) : [...diary, { date, text: value }]
}
