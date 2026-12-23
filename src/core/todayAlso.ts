import { isLow, nearestDue, needsAttention, type DueInfo } from './inventory'
import type { Archive, Expense, InventoryItem, Subscription, Task } from './schema'
import { chargeDates, isSubscriptionLogged } from './subscriptions'
import { isLiveTask } from './tasks'

/**
 * 今天頁時間軸最上方的「今天也要留意」：把散在其他功能、沒有時間點的事一起列出來，
 * 一打開就知道這一天還有什麼（純函式，不依賴 React）。
 * - 緩緩：日期是這一天、沒排時間、還沒完成的；看今天時，之前日期沒完成的也一起列（標成「之前排的」，不用紅字催促）
 * - 訂閱：這一天會扣款的使用中訂閱，已經記進記帳簿的標示「已記帳」
 * - 庫存：只有看今天時才列，要補貨或 7 天內到期／該汰換的用品
 * 有排時間的緩緩已經在時間軸上，這裡不重複。
 */
export type TodayAlsoItem =
  | { kind: 'task'; id: string; task: Task; earlier: boolean }
  | { kind: 'sub'; id: string; sub: Subscription; date: string; logged: boolean }
  | { kind: 'inv'; id: string; item: InventoryItem; low: boolean; due: DueInfo | null }

export interface TodayAlsoInput {
  tasks: readonly Task[]
  subscriptions: readonly Subscription[]
  inventory: readonly InventoryItem[]
  shopping: readonly Expense[]
  archives: readonly Archive[]
}

export interface TodayAlso {
  items: TodayAlsoItem[]
  /** 放不下、沒列出來的緩緩數 */
  moreTasks: number
  /** 放不下、沒列出來的用品數 */
  moreInv: number
}

export const TODAY_ALSO_TASK_LIMIT = 4
export const TODAY_ALSO_INV_LIMIT = 3

export function todayAlso(data: TodayAlsoInput, viewISO: string, todayISO: string, taskLimit = TODAY_ALSO_TASK_LIMIT, invLimit = TODAY_ALSO_INV_LIMIT): TodayAlso {
  const isToday = viewISO === todayISO
  const open = data.tasks.filter((t) => isLiveTask(t) && !t.done && t.date)
  const onDay = open.filter((t) => t.date === viewISO && !t.time)
  // 之前日期沒完成的：日期早的排前面（依原本順序穩定排序）
  const earlier = isToday ? open.map((t, i) => ({ t, i })).filter(({ t }) => t.date < todayISO).sort((a, b) => a.t.date.localeCompare(b.t.date) || a.i - b.i).map(({ t }) => t) : []
  const taskItems: TodayAlsoItem[] = [
    ...onDay.map((task) => ({ kind: 'task' as const, id: `also-task-${task.id}`, task, earlier: false })),
    ...earlier.map((task) => ({ kind: 'task' as const, id: `also-task-${task.id}`, task, earlier: true })),
  ]

  const subItems: TodayAlsoItem[] = data.subscriptions
    .filter((s) => s.status === 'active' && chargeDates(s, viewISO, viewISO).length > 0)
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((sub) => ({ kind: 'sub' as const, id: `also-sub-${sub.id}`, sub, date: viewISO, logged: isSubscriptionLogged(sub.id, viewISO, data.shopping, data.archives) }))

  const invAll = isToday
    ? data.inventory
        .filter((x) => needsAttention(x, todayISO))
        .map((item) => ({ item, due: nearestDue(item, todayISO) }))
        // 到期日近的排前面，只是庫存不足（沒有到期日或還很久）的排後面
        .sort((a, b) => (a.due && a.due.daysLeft <= 7 ? a.due.daysLeft : 99) - (b.due && b.due.daysLeft <= 7 ? b.due.daysLeft : 99) || a.item.name.localeCompare(b.item.name))
    : []
  const invItems: TodayAlsoItem[] = invAll.slice(0, invLimit).map(({ item, due }) => ({
    kind: 'inv' as const,
    id: `also-inv-${item.id}`,
    item,
    low: isLow(item),
    due: due && due.daysLeft <= 7 ? due : null,
  }))

  return {
    items: [...taskItems.slice(0, taskLimit), ...subItems, ...invItems],
    moreTasks: Math.max(0, taskItems.length - taskLimit),
    moreInv: Math.max(0, invAll.length - invLimit),
  }
}
