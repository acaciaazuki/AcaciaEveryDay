import { describe, expect, it } from 'vitest'
import { addDays } from './date'
import { billingPeriod, DEFAULT_CYCLE_START_DAY, normalizeCycleDay, shiftPeriod, type BillingPeriod } from './expenses'
import { periodOf } from './archive'
import { dueDateInPeriod, importedKeys, planImport } from './recurring'
import type { Expense, Recurring } from './schema'

const at = (iso: string) => new Date(`${iso}T12:00`)
const range = (p: BillingPeriod) => [p.start, p.end]

describe('預設每月 10 日（跟改版前完全一樣）', () => {
  it('9 日屬於上一期、10 日開始新的一期', () => {
    expect(range(billingPeriod(at('2026-12-02')))).toEqual(['2026-11-10', '2026-12-09'])
    expect(range(billingPeriod(at('2026-12-09')))).toEqual(['2026-11-10', '2026-12-09'])
    expect(range(billingPeriod(at('2026-12-10')))).toEqual(['2026-12-10', '2027-01-09'])
  })

  it('跨年：12 月 → 1 月', () => {
    expect(range(billingPeriod(at('2026-12-31')))).toEqual(['2026-12-10', '2027-01-09'])
    expect(range(billingPeriod(at('2027-01-09')))).toEqual(['2026-12-10', '2027-01-09'])
    expect(range(billingPeriod(at('2027-01-10')))).toEqual(['2027-01-10', '2027-02-09'])
  })

  it('沒傳參數、傳 10、或傳壞掉的值，結果都一樣，週期物件也不多出欄位', () => {
    for (const day of [undefined, 10, 0, 32, 2.5, Number.NaN]) {
      expect(billingPeriod(at('2026-12-02'), day as number)).toEqual({ start: '2026-11-10', end: '2026-12-09' })
    }
  })
})

describe('設為每月 1 日：自然月', () => {
  it('大月、小月、平年與閏年的 2 月', () => {
    expect(range(billingPeriod(at('2026-01-15'), 1))).toEqual(['2026-01-01', '2026-01-31'])
    expect(range(billingPeriod(at('2026-04-30'), 1))).toEqual(['2026-04-01', '2026-04-30'])
    expect(range(billingPeriod(at('2026-02-01'), 1))).toEqual(['2026-02-01', '2026-02-28'])
    expect(range(billingPeriod(at('2028-02-29'), 1))).toEqual(['2028-02-01', '2028-02-29'])
    expect(range(billingPeriod(at('2026-12-31'), 1))).toEqual(['2026-12-01', '2026-12-31'])
  })
})

describe('設為每月 31 日：沒有 31 日的月份從月底開始', () => {
  it('平年：1/31 → 2/28 → 3/31 → 4/30 依序接續', () => {
    expect(range(billingPeriod(at('2026-01-31'), 31))).toEqual(['2026-01-31', '2026-02-27'])
    expect(range(billingPeriod(at('2026-02-28'), 31))).toEqual(['2026-02-28', '2026-03-30'])
    expect(range(billingPeriod(at('2026-03-31'), 31))).toEqual(['2026-03-31', '2026-04-29'])
    expect(range(billingPeriod(at('2026-04-30'), 31))).toEqual(['2026-04-30', '2026-05-30'])
  })

  it('閏年 2 月從 29 日開始', () => {
    expect(range(billingPeriod(at('2028-02-28'), 31))).toEqual(['2028-01-31', '2028-02-28'])
    expect(range(billingPeriod(at('2028-02-29'), 31))).toEqual(['2028-02-29', '2028-03-30'])
  })

  for (const [label, from, to] of [
    ['平年', '2026-01-01', '2026-05-31'],
    ['閏年', '2028-01-01', '2028-05-31'],
  ] as const) {
    it(`${label} 1 月 → 2 月 → 3 月 → 4 月：每一天都只屬於一期，不漏天、不重疊`, () => {
      let prev: BillingPeriod | null = null
      for (let d: string = from; d <= to; d = addDays(d, 1)) {
        const p = billingPeriod(at(d), 31)
        expect(d >= p.start && d <= p.end, d).toBe(true)
        if (prev && p.start !== prev.start) expect(p.start, `${d} 接續上一期`).toBe(addDays(prev.end, 1))
        prev = p
      }
    })
  }
})

describe('任何結算日都成立的性質', () => {
  it('1–31 日、連續兩年的每一天：落在自己的週期內，週期首尾相接；往前往後推一期也相接', () => {
    for (let day = 1; day <= 31; day++) {
      let prev: BillingPeriod | null = null
      for (let d = '2027-01-01'; d <= '2028-12-31'; d = addDays(d, 1)) {
        const p = billingPeriod(at(d), day)
        if (!(d >= p.start && d <= p.end)) throw new Error(`第 ${day} 日：${d} 不在 ${p.start}–${p.end}`)
        if (prev && p.start !== prev.start && p.start !== addDays(prev.end, 1)) throw new Error(`第 ${day} 日：${prev.end} 與 ${p.start} 沒接上`)
        prev = p
      }
      const p = billingPeriod(at('2027-06-15'), day)
      expect(shiftPeriod(p, 1).start, `第 ${day} 日下一期`).toBe(addDays(p.end, 1))
      expect(shiftPeriod(p, -1).end, `第 ${day} 日上一期`).toBe(addDays(p.start, -1))
      expect(periodOf(p.start, day)).toEqual(p)
    }
  })

  it('結算日只接受 1–31 的整數', () => {
    expect([1, 15, 31].map(normalizeCycleDay)).toEqual([1, 15, 31])
    for (const bad of [0, 32, -1, 2.5, '15', null, undefined, Number.NaN]) expect(normalizeCycleDay(bad)).toBe(DEFAULT_CYCLE_START_DAY)
  })
})

describe('固定支出依自訂結算日帶入', () => {
  const tpl = (day: number): Recurring => ({ id: 'r', name: '手機月費', cat: 'housing', amount: 499, currency: 'TWD', day, note: '', batchMonths: 3, freq: 'monthly', done: false })

  it('扣款日一定落在週期內（包含結算日設在月底、2 月沒有那一天的情況）', () => {
    for (const cycle of [1, 10, 25, 29, 31]) {
      for (let payDay = 1; payDay <= 31; payDay++) {
        let p = billingPeriod(at('2027-12-15'), cycle)
        for (let k = 0; k < 14; k++, p = shiftPeriod(p, 1)) {
          const due = dueDateInPeriod(payDay, p)
          if (due < p.start || due > p.end) throw new Error(`結算 ${cycle} 日、扣款 ${payDay} 日：${due} 不在 ${p.start}–${p.end}`)
        }
      }
    }
  })

  it('改了結算日之後，同一筆扣款不會因為週期開始日變了而重複帶入', () => {
    // 原本 10 日結算：11/10–12/09 這期已帶入 12/05 的扣款
    const imported: Expense = { id: 'e', title: '手機月費', amt: 499, store: '', cat: 'housing', date: '2026-12-05', time: '', done: false, recurringId: 'r', recurringPeriod: '2026-11-10' }
    const already = importedKeys([imported], [])
    // 改成 1 日結算：本期 12/01–12/31，扣款日一樣是 12/05，不再帶入；下兩期照常
    const plan = planImport(tpl(5), billingPeriod(at('2026-12-02'), 1), already)
    expect(plan.map((m) => m.date)).toEqual(['2027-01-05', '2027-02-05'])
  })
})
