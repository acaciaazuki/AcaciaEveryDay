import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import de from '../i18n/locales/de.json'
import en from '../i18n/locales/en.json'
import fr from '../i18n/locales/fr.json'
import ja from '../i18n/locales/ja.json'
import ko from '../i18n/locales/ko.json'
import zhTW from '../i18n/locales/zh-TW.json'
import { appDataSchema, emptyAppData, type InventoryItem } from '../core/schema'
import { keptInLedger, parseAmount, suggestedRestockQty } from '../core/shoppingBridge'
import { useAppStore } from './useAppStore'

const TODAY = '2026-12-20'
const st = () => useAppStore.getState()

const item = (patch: Partial<InventoryItem> = {}): InventoryItem => ({
  id: 'inv1',
  name: '洗碗精',
  cat: 'kitchen',
  unit: '瓶',
  stock: 0,
  minStock: 2,
  lastReplaced: '',
  cycleDays: 0,
  expiry: '',
  openedDate: '',
  paoMonths: 0,
  note: '',
  ...patch,
})

/** 庫存加入購物清單，回傳那一筆待買的 id */
const addFromInventory = (id = 'inv1') => {
  st().addInventoryToShopping(id, TODAY, '10:00')
  return st().shopping.find((e) => e.sourceInventoryId === id && !e.done)!.id
}
const activeOf = (id = 'inv1') => st().shopping.filter((e) => e.sourceInventoryId === id && !e.done)

describe('庫存 → 待買 → 記帳簿：單向輕連動', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 11, 20, 9, 0))
    useAppStore.setState({ ...emptyAppData(), syncMeta: undefined, inventory: [item()] })
  })
  afterEach(() => vi.useRealTimers())

  it('1. 同一個用品連按兩次加入待買只會有一筆；那一筆買到或被刪掉後，可以開始新一輪待買', () => {
    expect(st().addInventoryToShopping('inv1', TODAY, '10:00')).toBe(2)
    expect(st().addInventoryToShopping('inv1', TODAY, '10:00')).toBe(0)
    expect(activeOf()).toHaveLength(1)
    expect(activeOf()[0]).toMatchObject({ title: '洗碗精', quantity: 2, amt: 0, cat: 'housing', done: false, sourceInventoryId: 'inv1' })

    // 已經買到（打勾）：再按一次建立新一輪
    st().completeShoppingItem(activeOf()[0]!.id)
    expect(st().addInventoryToShopping('inv1', TODAY, '10:00')).toBe(2)
    expect(activeOf()).toHaveLength(1)
    expect(st().shopping).toHaveLength(2)

    // 那一筆被刪掉：也可以再加
    st().removeExpense(activeOf()[0]!.id)
    expect(activeOf()).toHaveLength(0)
    expect(st().addInventoryToShopping('inv1', TODAY, '10:00')).toBe(2)
    expect(activeOf()).toHaveLength(1)
  })

  it('2. 打勾來自庫存的待買並記帳：金額與預設分類寫進記帳簿、庫存補回並記下單價、這一筆標記已記帳，兩邊的修改時間都更新', () => {
    useAppStore.setState({ inventory: [item({ defaultCategoryId: 'food', targetQuantity: 3 })] })
    const id = addFromInventory()
    expect(st().shopping[0]!.quantity).toBe(3)
    const before = { shop: st().syncMeta!.t[`shopping:${id}`]!, inv: st().syncMeta!.t['inventory:inv1']!, all: st().updatedAt }

    vi.setSystemTime(new Date(2026, 11, 20, 18, 30))
    const follow = st().completeShoppingItem(id)
    expect(follow).toMatchObject({ expenseId: id, inventoryId: 'inv1' })
    expect(st().inventory[0]!.stock).toBe(0)
    const r = st().recordExpenseAndRestock(id, 270, true, TODAY, '18:30')
    expect(r).toEqual({ recorded: true, restocked: 3 })

    const e = st().shopping.find((x) => x.id === id)!
    const inv = st().inventory[0]!
    // (a) 記帳簿這一筆：金額、預設分類、今天
    expect(e).toMatchObject({ amt: 270, cat: 'food', date: TODAY, done: true, sourceInventoryId: 'inv1', quantity: 3, unitPrice: 90 })
    // (b) 庫存補回，記下這次的單價
    expect(inv).toMatchObject({ stock: 3, lastUnitPrice: 90 })
    expect(inv.shoppingId).toBeUndefined()
    // (c) 已記帳記號，之後不會重複記帳
    expect(e.loggedAt).toBeGreaterThan(0)
    // (d) 逐筆同步的修改時間都更新
    expect(st().syncMeta!.t[`shopping:${id}`]).toBeGreaterThan(before.shop)
    expect(st().syncMeta!.t['inventory:inv1']).toBeGreaterThan(before.inv)
    expect(st().updatedAt).toBeGreaterThan(before.all)

    // 下一輪打勾時，金額預先帶入上次的單價 × 數量
    const next = addFromInventory()
    expect(st().completeShoppingItem(next)?.suggestedAmount).toBe(90)
  })

  it('3. 僅補庫存：庫存補回，記帳簿不新增也不寫入金額', () => {
    const id = addFromInventory()
    st().completeShoppingItem(id)
    expect(st().restockOnly(id)).toBe(2)
    expect(st().inventory[0]!.stock).toBe(2)
    expect(st().shopping).toHaveLength(1)
    expect(st().shopping[0]).toMatchObject({ amt: 0, done: true, stockedItemId: 'inv1', stockedQty: 2 })
    expect(st().shopping[0]!.loggedAt).toBeUndefined()
    // 再按一次不會重複補
    expect(st().restockOnly(id)).toBe(0)
    expect(st().inventory[0]!.stock).toBe(2)
  })

  it('4. 一般待買（沒有連動用品）也能順便記一筆，不會出錯', () => {
    const id = st().addExpense({ title: '生日蛋糕', amt: 0, store: '', cat: 'food', date: TODAY, time: '', currency: 'TWD' })
    const follow = st().completeShoppingItem(id)
    expect(follow).toEqual({ expenseId: id })
    expect(() => st().recordExpenseAndRestock(id, 680, true, TODAY)).not.toThrow()
    expect(st().shopping.find((e) => e.id === id)).toMatchObject({ amt: 680, cat: 'food', done: true })
    expect(st().inventory[0]!.stock).toBe(0)
  })

  it('5. 已經記過帳的那一筆再按一次記帳，不會重複記帳或重複補庫存', () => {
    const id = addFromInventory()
    st().completeShoppingItem(id)
    st().recordExpenseAndRestock(id, 120, true, TODAY)
    const again = st().recordExpenseAndRestock(id, 999, true, TODAY)
    expect(again).toEqual({ recorded: false, restocked: 0 })
    expect(st().shopping).toHaveLength(1)
    expect(st().shopping[0]!.amt).toBe(120)
    expect(st().inventory[0]!.stock).toBe(2)
    // 金額必須大於 0
    const other = addFromInventory()
    expect(st().recordExpenseAndRestock(other, 0, true, TODAY).recorded).toBe(false)
    expect(st().recordExpenseAndRestock(other, Number.NaN, true, TODAY).recorded).toBe(false)
  })

  it('6. 取消打勾已記帳的那一筆：金額與已記帳記號完整保留在記帳簿，只有補進的庫存扣回', () => {
    const id = addFromInventory()
    st().completeShoppingItem(id)
    st().recordExpenseAndRestock(id, 150, true, TODAY)
    st().toggleExpense(id)
    const e = st().shopping.find((x) => x.id === id)!
    expect(st().shopping).toHaveLength(1)
    expect(e).toMatchObject({ amt: 150, done: false })
    expect(e.loggedAt).toBeGreaterThan(0)
    expect(keptInLedger(e)).toBe(true)
    expect(st().inventory[0]!.stock).toBe(0)
    // 刪掉用品也不會連帶刪掉記帳
    st().removeInventory('inv1')
    expect(st().shopping.find((x) => x.id === id)).toMatchObject({ amt: 150 })
  })

  it('7. 來源用品在買之前就被刪掉：照樣可以記帳，不會出錯，也不會把用品加回來', () => {
    const id = addFromInventory()
    st().removeInventory('inv1')
    expect(st().inventory).toHaveLength(0)
    const follow = st().completeShoppingItem(id)
    expect(follow).toEqual({ expenseId: id })
    const r = st().recordExpenseAndRestock(id, 89, true, TODAY)
    expect(r).toEqual({ recorded: true, restocked: 0 })
    expect(st().shopping[0]).toMatchObject({ amt: 89, done: true, sourceInventoryId: 'inv1' })
    expect(st().restockOnly(id)).toBe(0)
    expect(st().inventory).toHaveLength(0)
  })

  it('8. 六種語言都有全部的 bridge.* 文案，而且沒有空字串', () => {
    const keys = Object.keys(zhTW.bridge).sort()
    expect(keys).toEqual(['addToShopping', 'alsoRestock', 'amountPlaceholder', 'inShoppingList', 'keepDate', 'keptInLedgerHint', 'movedToday', 'promptLedger', 'recordedBadge', 'restockOnly', 'saveAndRestock', 'saveExpense', 'skip'])
    for (const [code, doc] of Object.entries({ 'zh-TW': zhTW, ja, en, ko, fr, de })) {
      const bridge = (doc as { bridge?: Record<string, string> }).bridge
      expect(bridge, code).toBeDefined()
      expect(Object.keys(bridge!).sort(), code).toEqual(keys)
      for (const k of keys) expect(bridge![k]!.trim(), `${code}:bridge.${k}`).not.toBe('')
    }
  })
})

describe('資料向下相容與輔助函式', () => {
  it('舊資料沒有新欄位照樣讀得進來；新欄位格式壞掉時當作沒有，不讓整份資料讀取失敗', () => {
    const old = { ...emptyAppData(), inventory: [item()], shopping: [{ id: 'e1', title: '牙膏', amt: 0, store: '', cat: 'housing', date: TODAY, time: '', done: false }] }
    const parsed = appDataSchema.parse(JSON.parse(JSON.stringify(old)))
    expect(parsed.inventory[0]!.targetQuantity).toBeUndefined()
    expect(parsed.shopping[0]!.sourceInventoryId).toBeUndefined()

    const broken = appDataSchema.parse({
      ...old,
      inventory: [{ ...item(), targetQuantity: 'x', defaultCategoryId: 'nope', lastUnitPrice: -5 }],
      shopping: [{ ...old.shopping[0], sourceInventoryId: '', loggedAt: 'yesterday' }],
    })
    expect(broken.inventory[0]).toMatchObject({ targetQuantity: undefined, defaultCategoryId: undefined, lastUnitPrice: undefined })
    expect(broken.shopping[0]).toMatchObject({ sourceInventoryId: undefined, loggedAt: undefined })
  })

  it('建議補貨量補到常備目標存量，沒設定時用安全庫存，至少 1；金額輸入接受全形數字與千分位', () => {
    expect(suggestedRestockQty({ stock: 1, minStock: 2 })).toBe(1)
    expect(suggestedRestockQty({ stock: 1, minStock: 2, targetQuantity: 6 })).toBe(5)
    expect(suggestedRestockQty({ stock: 9, minStock: 2, targetQuantity: 6 })).toBe(1)
    expect(parseAmount('１，２００')).toBe(1200)
    expect(parseAmount(' 89.5 ')).toBe(89.5)
    expect(parseAmount('0')).toBeNull()
    expect(parseAmount('')).toBeNull()
    expect(parseAmount('abc')).toBeNull()
  })
})
