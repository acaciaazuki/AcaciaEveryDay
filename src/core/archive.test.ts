import { describe, expect, it } from 'vitest'
import { archiveCurrent, archiveEnded, ledgerYears, periodOf, restoreArchive, splitUpcoming } from './archive'
import { migrate } from './migrate'
import { emptyAppData, type Expense } from './schema'

const ex = (id: string, date: string, amt = 100): Expense => ({ id, title: id, amt, store: '', cat: 'food', date, time: '12:00', done: false })

describe('periodOf', () => {
  it('每月 10 日到次月 9 日，跨年週期以開始日為準', () => {
    expect(periodOf('2026-11-21')).toEqual({ start: '2026-11-10', end: '2026-12-09' })
    expect(periodOf('2026-12-09')).toEqual({ start: '2026-11-10', end: '2026-12-09' })
    expect(periodOf('2026-12-10')).toEqual({ start: '2026-12-10', end: '2027-01-09' })
    expect(periodOf('2027-01-05')).toEqual({ start: '2026-12-10', end: '2027-01-09' })
  })
})

describe('archiveEnded', () => {
  const list = [ex('a', '2026-10-15'), ex('b', '2026-11-12'), ex('c', '2026-12-20'), ex('d', ''), ex('e', '2027-01-05')]

  it('新週期開始後，只歸檔已結束的週期，本期、未來與沒日期的留在清單', () => {
    // 今天是 2026-12-10：11/10–12/09 剛結束
    const r = archiveEnded(list, [], '2026-12-10', 1)
    expect(r.count).toBe(2)
    expect(r.shopping.map((e) => e.id)).toEqual(['c', 'd', 'e'])
    expect(r.archives.map((a) => a.start)).toEqual(['2026-11-10', '2026-10-10'])
    expect(r.archives[0]).toMatchObject({ start: '2026-11-10', end: '2026-12-09' })
    expect(r.archives[0].expenses.map((e) => e.id)).toEqual(['b'])
  })

  it('週期還沒結束、或沒有可歸檔的記帳時不產生空白歸檔', () => {
    const r = archiveEnded([ex('x', '2026-11-12')], [], '2026-12-09', 1)
    expect(r.count).toBe(0)
    expect(r.archives).toEqual([])
    expect(archiveEnded([], [], '2026-12-10', 1).archives).toEqual([])
  })

  it('同一期再歸檔時併進既有那一期，不重複', () => {
    const first = archiveEnded([ex('b', '2026-11-12')], [], '2026-12-10', 1)
    const second = archiveEnded([ex('b', '2026-11-12', 999), ex('z', '2026-11-30')], first.archives, '2026-12-20', 2)
    expect(second.archives).toHaveLength(1)
    expect(second.archives[0].expenses.map((e) => [e.id, e.amt])).toEqual([['b', 999], ['z', 100]])
  })
})

describe('archiveCurrent / restoreArchive', () => {
  it('立即歸檔只收本期，之後可還原', () => {
    const list = [ex('a', '2026-11-12'), ex('b', '2026-11-30'), ex('old', '2026-10-01'), ex('future', '2026-12-20')]
    const r = archiveCurrent(list, [], '2026-11-21', 5)
    expect(r.count).toBe(2)
    expect(r.shopping.map((e) => e.id)).toEqual(['old', 'future'])
    expect(r.archives[0]).toMatchObject({ start: '2026-11-10', end: '2026-12-09', archivedAt: 5 })

    const back = restoreArchive(r.shopping, r.archives, '2026-11-10')
    expect(back.archives).toEqual([])
    expect(back.shopping.map((e) => e.id).sort()).toEqual(['a', 'b', 'future', 'old'])
  })
})

describe('ledgerYears', () => {
  it('依週期開始日分年，跨年週期歸開始那一年', () => {
    const mk = (start: string, end: string) => ({ start, end, archivedAt: 0, expenses: [] })
    const years = ledgerYears([mk('2026-11-10', '2026-12-09'), mk('2026-12-10', '2027-01-09'), mk('2027-01-10', '2027-02-09'), mk('2026-10-10', '2026-11-09')])
    expect(years.map((y) => y.year)).toEqual(['2027', '2026'])
    expect(years[1].periods.map((p) => p.start)).toEqual(['2026-12-10', '2026-11-10', '2026-10-10'])
    expect(years[0].periods.map((p) => p.start)).toEqual(['2027-01-10'])
  })
})

describe('資料相容', () => {
  it('沒有 archives 欄位的 v2 資料讀進來補空陣列', () => {
    const { archives: _drop, ...old } = emptyAppData()
    void _drop
    expect(migrate(old).archives).toEqual([])
  })
  it('有歸檔的資料原樣保留', () => {
    const data = { ...emptyAppData(), archives: [{ start: '2026-11-10', end: '2026-12-09', archivedAt: 3, expenses: [ex('a', '2026-11-12')] }] }
    expect(migrate(JSON.parse(JSON.stringify(data))).archives).toEqual(data.archives)
  })
})

describe('splitUpcoming：記帳清單只放本期，之後各期到期才出現', () => {
  const current = periodOf('2026-11-21')

  it('本期、更早還沒歸檔的與沒日期的留在清單；之後的依週期分組、由近到遠，組內依日期排序', () => {
    const list = [ex('本期', '2026-11-15'), ex('三期後', '2027-02-11'), ex('舊的', '2026-10-01'), ex('沒日期', ''), ex('下期晚', '2026-12-28'), ex('下期早', '2026-12-10'), ex('本期最後一天', '2026-12-09')]
    const { visible, upcoming } = splitUpcoming(list, current)
    expect(visible.map((e) => e.id)).toEqual(['本期', '舊的', '沒日期', '本期最後一天'])
    expect(upcoming.map((g) => [g.period.start, g.period.end, g.expenses.map((e) => e.id)])).toEqual([
      ['2026-12-10', '2027-01-09', ['下期早', '下期晚']],
      ['2027-02-10', '2027-03-09', ['三期後']],
    ])
  })

  it('到了下一期，原本排定的那一期就整組回到清單', () => {
    const list = [ex('本期', '2026-11-15'), ex('下期', '2026-12-15'), ex('下下期', '2027-01-15')]
    const next = splitUpcoming(list, periodOf('2026-12-10'))
    expect(next.visible.map((e) => e.id)).toEqual(['本期', '下期'])
    expect(next.upcoming.map((g) => g.period.start)).toEqual(['2027-01-10'])
  })

  it('依設定的結算起始日分組（例如每月 1 日）', () => {
    const p = periodOf('2026-11-21', 1)
    const { visible, upcoming } = splitUpcoming([ex('a', '2026-11-30'), ex('b', '2026-12-01'), ex('c', '2027-01-31')], p)
    expect(visible.map((e) => e.id)).toEqual(['a'])
    expect(upcoming.map((g) => [g.period.start, g.period.end])).toEqual([
      ['2026-12-01', '2026-12-31'],
      ['2027-01-01', '2027-01-31'],
    ])
  })
})
