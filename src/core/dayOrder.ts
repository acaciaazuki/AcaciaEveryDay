import type { DayOrder } from './schema'

/** 行事曆當天清單項目需要的最少欄位：id 與（行程才有的）是否置頂 */
export type OrderableItem = { id: string; kind: string; event?: { pinned?: boolean } }

export const isPinned = (item: OrderableItem) => item.kind === 'event' && item.event?.pinned === true

/**
 * 行事曆的預設順序：行程在前、購物記帳在後，各自維持原本的時間順序。
 * 月曆格子只放得下幾筆，記帳排前面會把當天行程擠進「還有 X 個」。
 */
export function eventsFirst<T extends OrderableItem>(items: readonly T[]): T[] {
  return [...items.filter((x) => x.kind === 'event'), ...items.filter((x) => x.kind !== 'event')]
}

/**
 * 依使用者設定排列某一天的清單（只用在行事曆，「今天」頁仍依時間）：
 * 1. 置頂的行程排最前面
 * 2. 同一組（置頂／未置頂）裡依當天記錄的順序 ids
 * 3. 不在 ids 裡的項目（例如之後新增的行程）依傳入的順序排在該組後面
 * 不修改傳入的陣列；沒有置頂也沒有記錄時直接回傳原陣列。
 */
export function applyDayOrder<T extends OrderableItem>(items: T[], ids?: readonly string[]): T[] {
  const hasPin = items.some(isPinned)
  if (!hasPin && (!ids || ids.length === 0)) return items
  const pos = new Map<string, number>()
  ids?.forEach((id, i) => {
    if (!pos.has(id)) pos.set(id, i)
  })
  const unlisted = Number.MAX_SAFE_INTEGER
  return items
    .map((item, index) => ({ item, index, pin: isPinned(item) ? 0 : 1, at: pos.get(item.id) ?? unlisted }))
    .sort((a, b) => a.pin - b.pin || a.at - b.at || a.index - b.index)
    .map((x) => x.item)
}

/**
 * 在當天清單裡把某一項往上（-1）或往下（+1）移一格，回傳新的完整順序；
 * 只跟同一組（置頂／未置頂）的鄰居交換，到頂或到底時回傳 null。
 */
export function moveInDay(items: readonly OrderableItem[], id: string, dir: -1 | 1): string[] | null {
  const i = items.findIndex((x) => x.id === id)
  const j = i + dir
  if (i < 0 || j < 0 || j >= items.length) return null
  if (isPinned(items[i]) !== isPinned(items[j])) return null
  const ids = items.map((x) => x.id)
  ;[ids[i], ids[j]] = [ids[j], ids[i]]
  return ids
}

/** 依日期查某天記錄的順序 */
export const dayOrderMap = (orders: readonly DayOrder[]) => new Map(orders.map((o) => [o.date, o.ids]))


