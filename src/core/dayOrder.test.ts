import { describe, expect, it } from 'vitest'
import { applyDayOrder, moveInDay, type OrderableItem } from './dayOrder'

const ev = (id: string, pinned?: boolean): OrderableItem => ({ id, kind: 'event', event: { pinned } })
const shop = (id: string): OrderableItem => ({ id, kind: 'shopping' })
const ids = (xs: OrderableItem[]) => xs.map((x) => x.id)

describe('applyDayOrder', () => {
  it('沒有置頂也沒有記錄時維持原本的時間順序（回傳同一個陣列）', () => {
    const items = [ev('a'), ev('b')]
    expect(applyDayOrder(items)).toBe(items)
    expect(applyDayOrder(items, [])).toBe(items)
  })

  it('置頂的行程排最前面，其餘維持時間順序', () => {
    expect(ids(applyDayOrder([ev('a'), ev('b'), ev('c', true)]))).toEqual(['c', 'a', 'b'])
  })

  it('依當天記錄的順序排列，不在記錄裡的項目依時間接在後面', () => {
    const items = [ev('a'), shop('shop-1'), ev('b'), ev('new')]
    expect(ids(applyDayOrder(items, ['b', 'shop-1', 'a']))).toEqual(['b', 'shop-1', 'a', 'new'])
  })

  it('置頂優先於記錄的順序；已刪除的 id 不影響結果', () => {
    expect(ids(applyDayOrder([ev('a'), ev('b'), ev('c', true)], ['gone', 'b', 'a', 'c']))).toEqual(['c', 'b', 'a'])
  })

  it('不修改傳入的陣列', () => {
    const items = [ev('a'), ev('b', true)]
    applyDayOrder(items)
    expect(ids(items)).toEqual(['a', 'b'])
  })
})

describe('moveInDay', () => {
  it('上移、下移回傳交換後的完整順序', () => {
    const items = [ev('a'), shop('shop-1'), ev('b')]
    expect(moveInDay(items, 'b', -1)).toEqual(['a', 'b', 'shop-1'])
    expect(moveInDay(items, 'a', 1)).toEqual(['shop-1', 'a', 'b'])
  })

  it('到頂、到底或跨過置頂分界時不能移動', () => {
    const items = [ev('p', true), ev('a'), ev('b')]
    expect(moveInDay(items, 'p', -1)).toBeNull()
    expect(moveInDay(items, 'b', 1)).toBeNull()
    expect(moveInDay(items, 'a', -1)).toBeNull()
    expect(moveInDay(items, 'missing', 1)).toBeNull()
  })
})
