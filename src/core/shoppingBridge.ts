import { inventoryFor, invToExpense, restocked } from './inventory'
import type { Expense, InventoryItem } from './schema'

/**
 * 庫存 → 購物清單 → 記帳簿的單向輕連動（純函式，store 用它算新狀態）。
 *
 * ACACIA 的購物清單與記帳簿是同一份資料（`shopping`）：還沒打勾的是待買，打勾就是已買／已付款。
 * 所以「記一筆」不是另外建立帳目，而是把金額寫回同一筆並記下 loggedAt；
 * 取消打勾只會把狀態改回待買，金額與 loggedAt 一律保留，不會讓已記的帳消失。
 *
 * 單向原則：記帳的這一筆只記著來源用品（sourceInventoryId）備查，
 * 用品被刪掉不影響這一筆；這一筆被刪掉也不會動到用品，更不會把已刪除的用品加回來。
 */
export interface BridgeState {
  shopping: Expense[]
  inventory: InventoryItem[]
}

/** 這一筆購買記錄的數量；沒填或不合理時當 1 */
const qtyOf = (e: Pick<Expense, 'quantity'>) => (e.quantity && e.quantity > 0 ? e.quantity : 1)

/** 金額取到小數第二位，避免 0.1 + 0.2 這類浮點誤差留在資料裡 */
const round2 = (n: number) => Math.round(n * 100) / 100

/** 建議補貨數量：補到常備目標存量（沒設定時用安全庫存量），至少 1 */
export const suggestedRestockQty = (x: Pick<InventoryItem, 'stock' | 'minStock' | 'targetQuantity'>) =>
  Math.max(1, Math.ceil((x.targetQuantity ?? x.minStock) - x.stock))

/** 記帳時要用的支出分類：用品設定的預設分類優先，否則依用品分類自動對應 */
export const expenseCategoryFor = (x: Pick<InventoryItem, 'cat' | 'defaultCategoryId'>) => x.defaultCategoryId ?? invToExpense(x.cat)

/**
 * 購物清單上這一筆對應的庫存用品（必須還在庫存裡）：
 * 先看這一筆記著的來源用品，再退回舊的對應方式（用品的 shoppingId 或同名比對）。
 * 來源用品已被刪掉時回傳 undefined，不會猜到別的用品上
 */
export function linkedInventory(e: Expense, inventory: InventoryItem[]): InventoryItem | undefined {
  if (e.sourceInventoryId) return inventory.find((x) => x.id === e.sourceInventoryId)
  return inventoryFor(e, inventory)
}

/** 這個用品目前還沒買的那一筆（同一個用品同時只會有一筆待買） */
export function activeShoppingFor(item: Pick<InventoryItem, 'id' | 'shoppingId'>, shopping: Expense[]): Expense | undefined {
  return shopping.find((e) => !e.done && (e.sourceInventoryId === item.id || (!!item.shoppingId && e.id === item.shoppingId)))
}

export interface AddToShoppingOptions {
  id: string
  todayISO: string
  time: string
  currency: string
}

/**
 * 庫存 → 待買（冪等）：已經有還沒買的那一筆就直接回傳它，不重複加入；
 * 之前那一筆已買到（打勾）或被刪掉了，才建立新的一輪待買。
 */
export function addInventoryToShopping(
  state: BridgeState,
  inventoryId: string,
  opts: AddToShoppingOptions,
): { state: BridgeState; expense?: Expense; created: boolean } {
  const item = state.inventory.find((x) => x.id === inventoryId)
  if (!item) return { state, created: false }
  const existing = activeShoppingFor(item, state.shopping)
  if (existing) return { state, expense: existing, created: false }
  const expense: Expense = {
    id: opts.id,
    title: item.name,
    amt: 0,
    store: '',
    cat: expenseCategoryFor(item),
    quantity: suggestedRestockQty(item),
    // 先記下當下的預設貨幣，之後改預設貨幣也不會讓這一筆跟著變
    currency: opts.currency,
    date: opts.todayISO,
    time: opts.time,
    done: false,
    sourceInventoryId: item.id,
  }
  return {
    state: {
      shopping: [expense, ...state.shopping],
      inventory: state.inventory.map((x) => (x.id === item.id ? { ...x, shoppingId: expense.id } : x)),
    },
    expense,
    created: true,
  }
}

export interface FollowUp {
  expenseId: string
  /** 對得到、還在庫存裡的用品；沒有就不提供補庫存 */
  inventoryId?: string
  /** 預先帶入的金額：已經填過的金額，或用品上次記下的單價 × 數量 */
  suggestedAmount?: number
  /** 打勾時把日期改成今天的話，這裡是原本排的日期（提示裡可以改回去） */
  movedFrom?: string
}

/**
 * 打勾時日期要不要改成今天：沒打勾的是待買，買到的那天才是消費日（新增時有金額的記帳本來就會打勾，不會走到這裡）。
 * 固定支出與訂閱有自己的扣款日、已經用收尾小條記過帳的有自己的日期，都不動。
 */
export const boughtToday = (e: Expense, todayISO: string) => !!e.date && e.date !== todayISO && !e.recurringId && !e.subscriptionId && e.loggedAt == null

/**
 * 打勾買到（不自動補庫存）：只把這一筆改成已買，回傳收尾小條需要的資訊。
 * 補庫存交給收尾小條的「記帳並補庫存」或「僅補庫存」；略過時用品維持連結，庫存頁仍可一鍵補進
 */
export function completeShoppingItem(state: BridgeState, expenseId: string, todayISO = ''): { state: BridgeState; followUp?: FollowUp } {
  const e = state.shopping.find((x) => x.id === expenseId)
  if (!e || e.done) return { state }
  const item = linkedInventory(e, state.inventory)
  const suggestedAmount = e.amt > 0 ? e.amt : item?.lastUnitPrice != null && item.lastUnitPrice > 0 ? round2(item.lastUnitPrice * qtyOf(e)) : undefined
  const moved = !!todayISO && boughtToday(e, todayISO)
  return {
    state: { ...state, shopping: state.shopping.map((x) => (x.id === expenseId ? { ...x, done: true, ...(moved && { date: todayISO }) } : x)) },
    followUp: { expenseId, ...(moved && { movedFrom: e.date }), ...(item && { inventoryId: item.id }), ...(suggestedAmount != null && { suggestedAmount }) },
  }
}

/**
 * 把這一筆買到的數量補進對應用品，並記下 stockedItemId／stockedQty（之後取消打勾才扣得回來）。
 * 已經補過、用品不在了，都不動；不會把已刪除的用品加回來
 */
function restock(state: BridgeState, e: Expense, item: InventoryItem | undefined, unitPrice?: number, expiry?: string): { state: BridgeState; qty: number } {
  if (!item || e.stockedItemId) return { state, qty: 0 }
  const qty = qtyOf(e)
  return {
    state: {
      shopping: state.shopping.map((x) => (x.id === e.id ? { ...x, stockedItemId: item.id, stockedQty: qty } : x)),
      inventory: state.inventory.map((x) =>
        x.id === item.id
          ? { ...restocked(x, qty, expiry), shoppingId: x.shoppingId === e.id ? undefined : x.shoppingId, ...(unitPrice != null && { lastUnitPrice: unitPrice }) }
          : x,
      ),
    },
    qty,
  }
}

export interface RecordOptions {
  amount: number
  /** 是否同步補回庫存（只對有連動用品的那一筆有效） */
  restock: boolean
  /** 新買的這一批的有效期限（選填） */
  expiry?: string
  todayISO: string
  time?: string
  now?: number
}

/**
 * 動作 A：順便記一筆（有連動用品且勾選補庫存時，同步補回庫存並記下單價）。
 * - 金額必須大於 0
 * - 已經記過帳（有 loggedAt）的不會再記一次，回傳 recorded: false
 * - 日期改成今天（買到的那天），結算週期由記帳簿依日期自動歸屬
 */
export function recordExpenseAndRestock(state: BridgeState, expenseId: string, opts: RecordOptions): { state: BridgeState; recorded: boolean; restocked: number } {
  const e = state.shopping.find((x) => x.id === expenseId)
  if (!e || !(Number.isFinite(opts.amount) && opts.amount > 0) || e.loggedAt != null) return { state, recorded: false, restocked: 0 }
  const item = linkedInventory(e, state.inventory)
  const amount = round2(opts.amount)
  const qty = qtyOf(e)
  const unitPrice = round2(amount / qty)
  const logged: Expense = {
    ...e,
    amt: amount,
    done: true,
    date: opts.todayISO,
    ...(opts.time && { time: opts.time }),
    ...(item && { cat: expenseCategoryFor(item), sourceInventoryId: e.sourceInventoryId ?? item.id }),
    // 買了好幾個時順便記下單價，記帳簿會顯示「數量 × 單價」
    ...(qty > 1 && { quantity: qty, unitPrice }),
    loggedAt: opts.now ?? Date.now(),
  }
  const next: BridgeState = { ...state, shopping: state.shopping.map((x) => (x.id === expenseId ? logged : x)) }
  if (!opts.restock) return { state: next, recorded: true, restocked: 0 }
  const r = restock(next, logged, item, unitPrice, opts.expiry)
  return { state: r.state, recorded: true, restocked: r.qty }
}

/** 動作 B：僅補回庫存，不記帳。沒有連動用品或已經補過時不動 */
export function restockOnly(state: BridgeState, expenseId: string, expiry?: string): { state: BridgeState; restocked: number } {
  const e = state.shopping.find((x) => x.id === expenseId)
  if (!e) return { state, restocked: 0 }
  const r = restock(state, e, linkedInventory(e, state.inventory), undefined, expiry)
  return { state: r.state, restocked: r.qty }
}

/** 動作 C：直接略過。資料不動，這一筆維持已買，只是收起收尾小條 */
export const skipFollowUp = (state: BridgeState): BridgeState => state

/** 取消打勾後要不要提示「已記帳目仍保留於記帳簿」：記過帳、金額還在 */
export const keptInLedger = (e: Pick<Expense, 'loggedAt' | 'amt'>) => e.loggedAt != null && e.amt > 0

/** 收尾小條的金額輸入：接受全形數字與千分位逗號，必須大於 0，否則回傳 null */
export function parseAmount(raw: string): number | null {
  const text = raw.normalize('NFKC').replace(/,/g, '').trim()
  if (!text) return null
  const n = Number(text)
  return Number.isFinite(n) && n > 0 ? n : null
}
