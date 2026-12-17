import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { planMultiDayExpenses } from '../core/multiDayExpenses'
import { emptyAppData, type Expense } from '../core/schema'
import { useAppStore } from './useAppStore'

const plan = (pairs: [string, string][]) => {
  const p = planMultiDayExpenses({ title: '午餐', cat: 'food', currency: 'TWD', payment: '信用卡' }, pairs.map(([date, amount]) => ({ date, amount })))
  if (!p.ok) throw new Error(p.error)
  return p.items
}

describe('store：多日新增', () => {
  beforeEach(() => useAppStore.setState(emptyAppData()))

  it('每個日期寫入一筆獨立紀錄，id 都不同，不建立固定支出範本', () => {
    const r = useAppStore.getState().addExpenses(plan([['2026-12-01', '90'], ['2026-12-02', '150'], ['2026-12-03', '120']]), 'key-1')
    expect(r.ok).toBe(true)
    const { shopping, recurring } = useAppStore.getState()
    expect(shopping).toHaveLength(3)
    expect(new Set(shopping.map((e) => e.id)).size).toBe(3)
    expect(recurring).toHaveLength(0)
    expect(shopping.map((e) => [e.date, e.amt, e.payment]).sort()).toEqual([
      ['2026-12-01', 90, '信用卡'],
      ['2026-12-02', 150, '信用卡'],
      ['2026-12-03', 120, '信用卡'],
    ])
    expect(r.ok && r.ids.sort()).toEqual(shopping.map((e) => e.id).sort())
  })

  it('不同金額各自保存，總額不會被合併成單筆', () => {
    useAppStore.getState().addExpenses(plan([['2026-12-01', '80'], ['2026-12-02', '135.5']]), 'key-diff')
    const amounts = useAppStore.getState().shopping.map((e) => e.amt).sort((a, b) => a - b)
    expect(amounts).toEqual([80, 135.5])
    expect(useAppStore.getState().shopping.some((e) => e.amt === 215.5)).toBe(false)
  })

  it('同一個提交代號重送（連點）不會重複建立，回傳第一次的 id', () => {
    const items = plan([['2026-12-01', '90'], ['2026-12-02', '90']])
    const first = useAppStore.getState().addExpenses(items, 'key-dup')
    const second = useAppStore.getState().addExpenses(items, 'key-dup')
    expect(useAppStore.getState().shopping).toHaveLength(2)
    expect(second).toEqual({ ok: true, ids: first.ok ? first.ids : [], duplicate: true })
    // 換一次新表單（新代號）才會再建立
    useAppStore.getState().addExpenses(items, 'key-dup-2')
    expect(useAppStore.getState().shopping).toHaveLength(4)
  })

  it('其中一筆資料有誤時整批都不寫入，並回報失敗（不會只成功一部分）', () => {
    const existing: Expense = { id: 'old', title: '舊的', amt: 10, store: '', cat: 'food', date: '2026-12-01', time: '', done: true }
    useAppStore.setState({ shopping: [existing] })
    const items = plan([['2026-12-01', '90'], ['2026-12-02', '90']])
    const broken = [items[0]!, { ...items[1]!, date: 'not-a-date' }]
    const r = useAppStore.getState().addExpenses(broken, 'key-bad')
    expect(r).toEqual({ ok: false, error: 'invalid' })
    expect(useAppStore.getState().shopping).toEqual([existing])
    // 失敗的代號不會被記住：修正後用同一個代號可以重新送出
    expect(useAppStore.getState().addExpenses(items, 'key-bad').ok).toBe(true)
    expect(useAppStore.getState().shopping).toHaveLength(3)
  })

  it('編輯其中一筆，不會連帶修改其他日期的紀錄', () => {
    const r = useAppStore.getState().addExpenses(plan([['2026-12-01', '90'], ['2026-12-02', '90'], ['2026-12-03', '90']]), 'key-edit')
    if (!r.ok) throw new Error('add')
    const target = useAppStore.getState().shopping.find((e) => e.date === '2026-12-02')!
    useAppStore.getState().updateExpense(target.id, { amt: 200, payment: '現金', title: '午餐（請客）' })
    const after = useAppStore.getState().shopping
    expect(after.find((e) => e.id === target.id)).toMatchObject({ amt: 200, payment: '現金', title: '午餐（請客）' })
    for (const e of after.filter((x) => x.id !== target.id)) expect(e).toMatchObject({ amt: 90, payment: '信用卡', title: '午餐' })
  })

  it('刪除其中一筆只刪那一筆；復原（刪除剛建立的 id）不影響原本的資料', () => {
    const existing: Expense = { id: 'old', title: '舊的', amt: 10, store: '', cat: 'food', date: '2026-12-01', time: '', done: true }
    useAppStore.setState({ shopping: [existing] })
    const r = useAppStore.getState().addExpenses(plan([['2026-12-01', '90'], ['2026-12-02', '90']]), 'key-undo')
    if (!r.ok) throw new Error('add')
    useAppStore.getState().removeExpense(r.ids[0]!)
    expect(useAppStore.getState().shopping).toHaveLength(2)
    useAppStore.getState().removeExpenses(r.ids)
    expect(useAppStore.getState().shopping).toEqual([existing])
  })

  it('付款方式欄位會被同步追蹤（逐筆修改紀錄有更新）', () => {
    const r = useAppStore.getState().addExpenses(plan([['2026-12-01', '90']]), 'key-sync')
    if (!r.ok) throw new Error('add')
    expect(useAppStore.getState().syncMeta?.t[`shopping:${r.ids[0]}`]).toBeGreaterThan(0)
  })
})
