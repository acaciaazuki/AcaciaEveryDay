import { describe, expect, it } from 'vitest'
import { buildImports, dueInBatch, freqOf, importDateKey, nextDueAfter, occurrencesBetween, planImport } from './recurring'
import { scheduleText } from './recurringText'
import { recurringSchema, type Recurring } from './schema'

const period = { start: '2026-11-10', end: '2026-12-09', day: 10 }
const tpl = (id: string, patch: Partial<Recurring> = {}): Recurring => ({ id, name: id, cat: 'housing', amount: 100, currency: 'TWD', day: 10, batchMonths: 1, freq: 'monthly', note: '', done: false, ...patch })

describe('固定支出扣款頻率：推算扣款日', () => {
  it('每週：同一個星期幾，首次扣款日之前不算', () => {
    const r = tpl('w', { freq: 'weekly', start: '2026-11-02' })
    expect(occurrencesBetween(r, '2026-11-10', '2026-12-09')).toEqual(['2026-11-16', '2026-11-23', '2026-11-30', '2026-12-07'])
    expect(occurrencesBetween(tpl('w2', { freq: 'weekly', start: '2026-11-25' }), '2026-11-10', '2026-12-09')).toEqual(['2026-11-25', '2026-12-02', '2026-12-09'])
  })
  it('隔週：每 14 天一次', () => {
    expect(occurrencesBetween(tpl('b', { freq: 'biweekly', start: '2026-11-06' }), '2026-11-10', '2026-12-09')).toEqual(['2026-11-20', '2026-12-04'])
  })
  it('每季、每半年、每兩個月、每年：同一天，該月沒有那天時用月底', () => {
    const q = tpl('q', { freq: 'quarterly', start: '2026-08-31' })
    expect(occurrencesBetween(q, '2026-09-01', '2027-06-30')).toEqual(['2026-11-30', '2027-02-28', '2027-05-31'])
    expect(occurrencesBetween(tpl('s', { freq: 'semiannual', start: '2026-03-15' }), '2026-01-01', '2027-12-31')).toEqual(['2026-03-15', '2026-09-15', '2027-03-15', '2027-09-15'])
    expect(occurrencesBetween(tpl('m2', { freq: 'bimonthly', start: '2026-01-20' }), '2026-11-10', '2027-03-09')).toEqual(['2026-11-20', '2027-01-20'])
    expect(occurrencesBetween(tpl('y', { freq: 'yearly', start: '2024-02-29' }), '2025-01-01', '2028-12-31')).toEqual(['2025-02-28', '2026-02-28', '2027-02-28', '2028-02-29'])
  })
  it('沒有首次扣款日的非每月範本當作每月', () => {
    expect(freqOf(tpl('x', { freq: 'quarterly' }))).toBe('monthly')
  })
  it('舊資料沒有 freq 時預設每月，填錯的值也回到每月', () => {
    const base = { id: 'r', name: 'r', cat: 'housing', amount: 1, currency: 'TWD', day: 5, note: '', done: false }
    expect(recurringSchema.parse(base).freq).toBe('monthly')
    expect(recurringSchema.parse({ ...base, freq: 'daily', start: 'x' })).toMatchObject({ freq: 'monthly', start: undefined })
  })
})

describe('固定支出扣款頻率：批次加入', () => {
  it('每週範本一次加入本期每一週，分別標在所屬週期', () => {
    const r = tpl('w', { freq: 'weekly', start: '2026-11-02', batchMonths: 2 })
    const plan = planImport(r, period, new Set())
    expect(plan.map((m) => m.date)).toEqual(['2026-11-16', '2026-11-23', '2026-11-30', '2026-12-07', '2026-12-14', '2026-12-21', '2026-12-28', '2027-01-04'])
    expect(plan.at(-1)!.period.start).toBe('2026-12-10')
  })
  it('已加入的扣款日會略過，只補還沒加的', () => {
    const r = tpl('w', { freq: 'weekly', start: '2026-11-02' })
    const plan = planImport(r, period, new Set([importDateKey('w', '2026-11-16'), importDateKey('w', '2026-11-23')]))
    expect(plan.map((m) => m.date)).toEqual(['2026-11-30', '2026-12-07'])
  })
  it('每季範本本期沒輪到時不產生，並算出下次扣款日', () => {
    const r = tpl('q', { freq: 'quarterly', start: '2026-10-15' })
    expect(dueInBatch(r, period)).toEqual([])
    expect(planImport(r, period, new Set())).toEqual([])
    expect(nextDueAfter(r, period.end, 10)).toBe('2027-01-15')
  })
  it('分期款每次扣款算一期，付清就停', () => {
    const r = tpl('w', { freq: 'weekly', start: '2026-11-02', installments: { total: 10, next: 8 } })
    const res = buildImports([r], [{ id: 'w', amount: 300, note: '' }], period, new Set())
    expect(res.expenses.map((e) => e.title)).toEqual(['w（8/10）', 'w（9/10）', 'w（10/10）'])
    expect(res.templates[0]).toMatchObject({ done: true, installments: { total: 10, next: 11 } })
  })
})

describe('固定支出扣款頻率：顯示文字', () => {
  const t = ((k: string, o?: Record<string, unknown>) => `${k}:${JSON.stringify(o)}`) as never
  it('每月顯示扣款日，每週顯示星期，每年顯示月/日', () => {
    expect(scheduleText(tpl('m', { day: 5 }), t, 'zh-TW')).toBe('recurring.dayLabel:{"day":5}')
    expect(scheduleText(tpl('w', { freq: 'weekly', start: '2026-11-02' }), t, 'zh-TW')).toBe('recurring.schedule.weekly:{"weekday":"星期一"}')
    expect(scheduleText(tpl('y', { freq: 'yearly', start: '2026-12-15' }), t, 'en')).toBe('recurring.schedule.yearly:{"date":"12/15"}')
    expect(scheduleText(tpl('q', { freq: 'quarterly', start: '2026-10-15' }), t, 'en')).toBe('recurring.schedule.quarterly:{"day":15}')
  })
})
