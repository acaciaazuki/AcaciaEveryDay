import { describe, expect, it } from 'vitest'
import {
  copyPreviousAmount,
  datesWithSameTitle,
  expandDateRange,
  lastExpenseInput,
  MULTI_DAY_MAX,
  normalizeDates,
  parseAmount,
  planMultiDayExpenses,
  syncAmountRows,
  validateExpenseBatch,
} from './multiDayExpenses'
import type { Expense } from './schema'

const common = { title: '午餐', cat: 'food' as const, currency: 'TWD', payment: '信用卡', note: '公司附近' }
const rows = (pairs: [string, string][]) => pairs.map(([date, amount]) => ({ date, amount }))

describe('多日新增：日期', () => {
  it('日期區間包含開始與結束日', () => {
    expect(expandDateRange('2026-12-01', '2026-12-03')).toEqual(['2026-12-01', '2026-12-02', '2026-12-03'])
  })

  it('可以只留指定的星期（例如只要平日）', () => {
    // 2026-12-05 是星期六、12-06 是星期日
    expect(expandDateRange('2026-12-04', '2026-12-08', [1, 2, 3, 4, 5])).toEqual(['2026-12-04', '2026-12-07', '2026-12-08'])
  })

  it('跨月、跨年也正確', () => {
    expect(expandDateRange('2026-12-30', '2027-01-02')).toEqual(['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02'])
  })

  it('結束早於開始或日期格式不對時沒有任何一天', () => {
    expect(expandDateRange('2026-12-05', '2026-12-01')).toEqual([])
    expect(expandDateRange('2026-02-30', '2026-03-01')).toEqual([])
    expect(expandDateRange('', '2026-03-01')).toEqual([])
  })

  it('區間太長時只展開到上限多一筆，讓畫面能提示「太多了」', () => {
    const r = expandDateRange('2026-01-01', '2026-12-31')
    expect(r).toHaveLength(MULTI_DAY_MAX + 1)
  })

  it('點選的日期去重複、排序，丟掉不存在的日期', () => {
    expect(normalizeDates(['2026-12-03', '2026-12-01', '2026-12-03', '2026-13-01'])).toEqual(['2026-12-01', '2026-12-03'])
  })
})

describe('多日新增：金額', () => {
  it('金額要大於 0，取到小數第 2 位', () => {
    expect(parseAmount('120')).toBe(120)
    expect(parseAmount('12.345')).toBe(12.35)
    expect(parseAmount('0')).toBeNull()
    expect(parseAmount('')).toBeNull()
    expect(parseAmount('abc')).toBeNull()
    expect(parseAmount('-5')).toBeNull()
  })

  it('日期改變時保留已填的金額，新日期帶入預設金額', () => {
    const prev = rows([['2026-12-01', '100'], ['2026-12-02', '150']])
    expect(syncAmountRows(prev, ['2026-12-02', '2026-12-03'], '80')).toEqual(rows([['2026-12-02', '150'], ['2026-12-03', '80']]))
  })

  it('快速複製上一筆金額；第一列或上一列沒填時不變', () => {
    const r = rows([['2026-12-01', '100'], ['2026-12-02', ''], ['2026-12-03', '']])
    expect(copyPreviousAmount(r, 1)[1]!.amount).toBe('100')
    expect(copyPreviousAmount(r, 0)).toEqual(r)
    expect(copyPreviousAmount(r, 2)).toEqual(r)
  })
})

describe('多日新增：產生記帳', () => {
  it('每個日期各一筆獨立紀錄，各自保留日期、金額、分類與付款方式，不合併成總額', () => {
    const plan = planMultiDayExpenses(common, rows([['2026-12-03', '120'], ['2026-12-01', '90'], ['2026-12-02', '150']]))
    expect(plan.ok).toBe(true)
    if (!plan.ok) return
    expect(plan.items).toHaveLength(3)
    expect(plan.items.map((x) => [x.date, x.amt])).toEqual([
      ['2026-12-01', 90],
      ['2026-12-02', 150],
      ['2026-12-03', 120],
    ])
    for (const x of plan.items) {
      expect(x).toMatchObject({ title: '午餐', cat: 'food', payment: '信用卡', note: '公司附近', currency: 'TWD', done: true })
      // 不是固定支出：沒有範本 id，也沒有週期
      expect(x.recurringId).toBeUndefined()
      expect(x.recurringPeriod).toBeUndefined()
    }
    expect(plan.total).toBe(360)
  })

  it('同一天只會建立一筆', () => {
    const plan = planMultiDayExpenses(common, rows([['2026-12-01', '90'], ['2026-12-01', '90']]))
    expect(plan.ok && plan.items).toHaveLength(1)
  })

  it('名稱、日期、金額沒填好時回報錯誤，並指出哪幾天的金額有問題', () => {
    expect(planMultiDayExpenses({ ...common, title: '  ' }, rows([['2026-12-01', '1']]))).toEqual({ ok: false, error: 'titleRequired' })
    expect(planMultiDayExpenses(common, [])).toEqual({ ok: false, error: 'datesRequired' })
    expect(planMultiDayExpenses(common, rows([['2026-12-01', '1'], ['2026-12-02', ''], ['2026-12-03', '0']]))).toEqual({
      ok: false,
      error: 'amountRequired',
      dates: ['2026-12-02', '2026-12-03'],
    })
  })

  it('超過上限時不產生', () => {
    const many = Array.from({ length: MULTI_DAY_MAX + 1 }, (_, i) => ({ date: expandDateRange('2026-01-01', '2026-12-31')[i]!, amount: '1' }))
    expect(planMultiDayExpenses(common, many)).toEqual({ ok: false, error: 'tooMany' })
  })

  it('分類是「其他」才保留自訂分類名稱；付款方式、備註留空時不存欄位', () => {
    const plan = planMultiDayExpenses({ ...common, cat: 'other', customCat: ' 寵物 ', payment: ' ', note: '' }, rows([['2026-12-01', '1']]))
    expect(plan.ok && plan.items[0]).toMatchObject({ cat: 'other', customCat: '寵物' })
    expect(plan.ok && 'payment' in plan.items[0]!).toBe(false)
    expect(plan.ok && 'note' in plan.items[0]!).toBe(false)
  })

  it('寫入前整批檢查：任何一筆不合格（或 id 重複）就整批不通過', () => {
    const plan = planMultiDayExpenses(common, rows([['2026-12-01', '90'], ['2026-12-02', '150']]))
    if (!plan.ok) throw new Error('plan')
    const good = plan.items.map((x, i) => ({ ...x, id: `id-${i}` }))
    expect(validateExpenseBatch(good)).toBe(true)
    expect(validateExpenseBatch([good[0]!, { ...good[1]!, id: 'id-0' }])).toBe(false)
    expect(validateExpenseBatch([good[0]!, { ...good[1]!, amt: Number.NaN }])).toBe(false)
    expect(validateExpenseBatch([good[0]!, { ...good[1]!, date: '2026-02-30' }])).toBe(false)
    expect(validateExpenseBatch([])).toBe(false)
  })
})

describe('沿用上次與重複提醒', () => {
  const base: Omit<Expense, 'id' | 'title' | 'amt' | 'date'> = { store: '', cat: 'food', time: '', done: true }

  it('帶入上一次手動記的名稱、分類、付款方式、金額與幣別，不帶日期；固定支出與訂閱入帳不算', () => {
    const shopping: Expense[] = [
      { ...base, id: 'r', title: '房租', amt: 15000, date: '2026-12-10', cat: 'housing', recurringId: 'rec-1' },
      { ...base, id: 's', title: 'Netflix', amt: 390, date: '2026-12-09', subscriptionId: 'sub-1' },
      { ...base, id: 'a', title: '停車費', amt: 60, date: '2026-12-08', cat: 'transport', payment: '悠遊卡', currency: 'TWD' },
    ]
    const last = lastExpenseInput(shopping)
    expect(last).toEqual({ title: '停車費', cat: 'transport', payment: '悠遊卡', amt: 60, currency: 'TWD' })
    expect(last && 'date' in last).toBe(false)
  })

  it('記帳清單是空的時，從最近一期歸檔找；都沒有時回傳 null', () => {
    const archives = [
      { start: '2026-10-10', end: '2026-11-09', archivedAt: 0, expenses: [{ ...base, id: 'x', title: '舊的', amt: 1, date: '2026-10-11' }] },
      {
        start: '2026-11-10',
        end: '2026-12-09',
        archivedAt: 0,
        expenses: [
          { ...base, id: 'y', title: '早餐', amt: 50, date: '2026-11-12' },
          { ...base, id: 'z', title: '晚餐', amt: 200, date: '2026-12-01' },
        ],
      },
    ]
    expect(lastExpenseInput([], archives)?.title).toBe('晚餐')
    expect(lastExpenseInput([], [])).toBeNull()
  })

  it('找出已經有同名記帳的日期（含歷史記帳簿）', () => {
    const shopping: Expense[] = [{ ...base, id: 'a', title: '午餐', amt: 90, date: '2026-12-02' }]
    const archives = [{ start: '2026-11-10', end: '2026-12-09', archivedAt: 0, expenses: [{ ...base, id: 'b', title: '午餐', amt: 90, date: '2026-12-01' }] }]
    expect(datesWithSameTitle(shopping, archives, ' 午餐 ', ['2026-12-01', '2026-12-02', '2026-12-03'])).toEqual(['2026-12-01', '2026-12-02'])
    expect(datesWithSameTitle(shopping, archives, '晚餐', ['2026-12-02'])).toEqual([])
  })
})
