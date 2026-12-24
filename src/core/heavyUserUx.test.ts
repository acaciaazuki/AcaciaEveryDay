import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { daysBetween, isValidISODate } from './date'
import { frequentExpenseInputs, frequentStores, lastExpenseInput } from './multiDayExpenses'
import { emptyAppData, type Expense, type InventoryItem, type Recurring, type Task } from './schema'
import { taskDraftToEvent, taskToEventNote } from './taskConvert'
import { prioritizeQuickTasks } from './tasks'
import { shiftEndTime } from './time'
import { useAppStore } from '../store/useAppStore'

const ex = (id: string, title: string, date: string, extra: Partial<Expense> = {}): Expense => ({ id, title, amt: 0, store: '', cat: 'food', currency: 'TWD', date, time: '12:00', done: true, ...extra })

describe('常記品項 Top 10（frequentExpenseInputs）', () => {
  it('依出現次數由高到低排序；次數相同時最近記過的排前面；只取前 10 名', () => {
    const list = [
      ex('a1', '午餐', '2026-11-01'),
      ex('a2', '午餐', '2026-11-02'),
      ex('b1', '咖啡', '2026-11-03'),
      ex('c1', '早餐', '2026-11-05'),
      ...Array.from({ length: 12 }, (_, i) => ex(`z${i}`, `雜項${i}`, `2026-10-${String(i + 1).padStart(2, '0')}`)),
    ]
    const top = frequentExpenseInputs(list, [])
    expect(top).toHaveLength(10)
    expect(top.map((x) => x.title).slice(0, 3)).toEqual(['午餐', '早餐', '咖啡'])
    expect(top[0]!.count).toBe(2)
  })

  it('排除固定支出、訂閱入帳與空白品名，並把歸檔裡的記帳一起算進去', () => {
    const top = frequentExpenseInputs(
      [ex('r', '房租', '2026-11-05', { recurringId: 'x' }), ex('s', '影音', '2026-11-01', { subscriptionId: 'y' }), ex('e', '   ', '2026-11-02')],
      [{ start: '2026-10-10', end: '2026-11-09', archivedAt: 1, expenses: [ex('h1', '停車費', '2026-10-20'), ex('h2', '停車費 ', '2026-10-21')] }],
    )
    expect(top).toEqual([expect.objectContaining({ title: '停車費', count: 2 })])
  })

  it('各欄位取眾數（平手取最近一次）：分類含自訂分類、大於 0 的金額、幣別、付款方式與商店', () => {
    const top = frequentExpenseInputs([
      ex('1', '停車費', '2026-11-18', { amt: 60, cat: 'transport', payment: '悠遊卡', store: '市府停車場', currency: 'TWD' }),
      ex('2', '停車費', '2026-11-20', { amt: 60, cat: 'transport', payment: '悠遊卡', store: '市府停車場', currency: 'TWD' }),
      ex('3', '停車費', '2026-11-25', { amt: 40, cat: 'other', customCat: '車', payment: '現金', store: '路邊', currency: 'JPY' }),
      ex('4', '停車費', '2026-11-26', { amt: 0, cat: 'other', customCat: '車', payment: '', store: '' }),
    ])
    // 分類平手（transport 2、other/車 2）取最近一次的 other/車
    expect(top[0]).toEqual({ title: '停車費', cat: 'other', customCat: '車', amt: 60, currency: 'TWD', payment: '悠遊卡', store: '市府停車場', count: 4 })
  })

  it('歷史都是 0 元的待買項目時金額為 0，沒有付款方式與商店時不帶這兩個欄位', () => {
    const top = frequentExpenseInputs([ex('1', '衛生紙', '2026-11-01'), ex('2', '衛生紙', '2026-11-02')])
    expect(top[0]).toEqual({ title: '衛生紙', cat: 'food', amt: 0, currency: 'TWD', count: 2 })
  })

  it('保留 lastExpenseInput 匯出（向下相容）', () => {
    expect(lastExpenseInput([ex('1', '晚餐', '2026-11-01', { amt: 100 })])?.title).toBe('晚餐')
  })

  it('商店建議依出現次數由高到低，最多 20 筆', () => {
    const list = [ex('1', 'a', '2026-11-01', { store: '全聯' }), ex('2', 'b', '2026-11-02', { store: '全聯' }), ex('3', 'c', '2026-11-03', { store: '7-11' }), ex('4', 'd', '2026-11-03', { store: '  ' })]
    expect(frequentStores(list, [])).toEqual(['全聯', '7-11'])
    expect(frequentStores(Array.from({ length: 30 }, (_, i) => ex(`${i}`, 'x', '2026-11-01', { store: `店${i}` })), []).length).toBe(20)
  })
})

describe('修改開始時間時自動平移結束時間（shiftEndTime）', () => {
  it('維持原本的時長', () => {
    expect(shiftEndTime('09:00', '14:00', '10:30')).toBe('15:30')
    expect(shiftEndTime('09:00', '08:15', '09:45')).toBe('09:00')
  })
  it('原本跨過午夜也照算時長；推算後超過午夜時繞回隔天的時間', () => {
    expect(shiftEndTime('22:30', '23:00', '01:00')).toBe('01:30')
    expect(shiftEndTime('09:00', '23:30', '10:00')).toBe('00:30')
  })
  it('時長為 0 或時間格式不對時維持原本的結束時間', () => {
    expect(shiftEndTime('09:00', '10:00', '09:00')).toBe('09:00')
    expect(shiftEndTime('', '10:00', '11:00')).toBe('11:00')
    expect(shiftEndTime('09:00', '25:00', '11:00')).toBe('11:00')
  })
})

describe('順手完成的待辦排序（prioritizeQuickTasks）', () => {
  const t = (id: string, date: string, time = '', extra: Partial<Task> = {}): Task => ({ id, title: id, loc: '', date, time, done: false, ...extra })
  const today = '2026-12-20'

  it('今天到期 → 已逾期 → 有排未來日期 → 未排期，各組內依規則穩定排序，取前 5 筆', () => {
    const list = [
      t('none1', ''),
      t('future-far', '2026-12-30'),
      t('today-none', today),
      t('overdue-new', '2026-12-18'),
      t('future-near-late', '2026-12-21', '15:00'),
      t('today-9', today, '09:00'),
      t('future-near-early', '2026-12-21', '08:00'),
      t('overdue-old', '2026-12-01'),
      t('none2', ''),
      t('done', today, '07:00', { done: true }),
      t('trash', today, '07:00', { deletedAt: 1 }),
    ]
    expect(prioritizeQuickTasks(list, today, 20).map((x) => x.id)).toEqual([
      'today-9',
      'today-none',
      'overdue-old',
      'overdue-new',
      'future-near-early',
      'future-near-late',
      'future-far',
      'none1',
      'none2',
    ])
    expect(prioritizeQuickTasks(list, today)).toHaveLength(5)
  })
})

describe('待辦轉行程（taskDraftToEvent）', () => {
  const draft = { title: '看牙醫', loc: '仁愛診所', date: '2026-12-21', time: '23:30', durationMinutes: 60, note: '帶健保卡', titleColor: '#263633', bgColor: '#285c48', recurrence: 'weekly' as const, weekDays: [1, 3] }

  it('有時間時依預估時長算出結束時間，跨過午夜的結束日是隔天；地點、備註與細項合併進備註', () => {
    const ev = taskDraftToEvent({ ...draft, subtasks: [{ id: 's1', title: '掛號', done: true }, { id: 's2', title: '繳費', done: false }] }, '細項', '2026-12-20')
    expect(ev).toEqual({
      title: '看牙醫',
      dateISO: '2026-12-21',
      endDateISO: '2026-12-22',
      start: '23:30',
      end: '00:30',
      note: '仁愛診所 · 帶健保卡 · 細項：[x] 掛號、[ ] 繳費',
      bgColor: '#285c48',
      titleColor: '#263633',
      recurrence: 'weekly',
      weekDays: [1, 3],
    })
  })

  it('沒填時間是整天行程、沒填日期記在今天、沒填時長算 30 分鐘', () => {
    expect(taskDraftToEvent({ ...draft, time: '', date: '', recurrence: undefined }, '細項', '2026-12-20')).toMatchObject({ dateISO: '2026-12-20', start: '', end: '' })
    expect(taskDraftToEvent({ ...draft, time: '10:00', durationMinutes: undefined }, '細項')).toMatchObject({ start: '10:00', end: '10:30' })
    expect(taskToEventNote({ loc: '', note: '', subtasks: [] }, '細項')).toBe('')
  })
})

describe('日期工具', () => {
  it('isValidISODate 與 daysBetween', () => {
    expect(isValidISODate('2026-02-30')).toBe(false)
    expect(isValidISODate('2026-12-31')).toBe(true)
    expect(isValidISODate('2026/12/31')).toBe(false)
    expect(daysBetween('2026-12-20', '2027-01-02')).toBe(13)
    expect(daysBetween('2026-12-20', '2026-12-18')).toBe(-2)
  })
})

describe('store：復原刪除的記帳、更換同步開封日、新增回傳 id', () => {
  beforeEach(() => useAppStore.setState(emptyAppData()))

  it('刪除本期記帳後復原：原樣放回清單', () => {
    const e = ex('a', '午餐', '2026-12-20', { amt: 120 })
    useAppStore.setState({ shopping: [e] })
    useAppStore.getState().removeExpense('a')
    expect(useAppStore.getState().shopping).toHaveLength(0)
    useAppStore.getState().restoreExpense(e)
    useAppStore.getState().restoreExpense(e)
    expect(useAppStore.getState().shopping).toEqual([e])
  })

  it('刪除分期款會退回期數，復原時連同期數與完成狀態一起還原', () => {
    const tpl: Recurring = { id: 'phone', name: '手機分期', amount: 1000, currency: 'TWD', cat: 'other', day: 5, freq: 'monthly', note: '', batchMonths: 1, installments: { total: 3, next: 4 }, done: true }
    const e = ex('i3', '手機分期', '2026-12-05', { amt: 1000, recurringId: 'phone', installment: 3 })
    useAppStore.setState({ shopping: [e], recurring: [tpl] })
    useAppStore.getState().removeExpense('i3')
    expect(useAppStore.getState().recurring[0]).toMatchObject({ installments: { next: 3 }, done: false })
    useAppStore.getState().restoreExpense(e, { recurring: tpl })
    expect(useAppStore.getState().recurring[0]).toMatchObject({ installments: { total: 3, next: 4 }, done: true })
    expect(useAppStore.getState().shopping.map((x) => x.id)).toEqual(['i3'])
  })

  it('刪除歸檔裡最後一筆（歸檔被移除）後復原：重新建立那一期的歸檔', () => {
    const e = ex('old', '舊帳', '2026-10-15', { amt: 50 })
    useAppStore.setState({ archives: [{ start: '2026-10-10', end: '2026-11-09', archivedAt: 1, expenses: [e] }] })
    useAppStore.getState().removeArchivedExpense('2026-10-10', 'old')
    expect(useAppStore.getState().archives).toHaveLength(0)
    useAppStore.getState().restoreExpense(e, { archivedPeriodStart: '2026-10-10' })
    expect(useAppStore.getState().archives).toEqual([expect.objectContaining({ start: '2026-10-10', end: '2026-11-09', expenses: [e] })])
    expect(useAppStore.getState().shopping).toHaveLength(0)
  })

  it('有開封後保存期限的用品按「今天已更換」：開封日也改成今天，回傳原本的開封日；沒有時不動開封日', () => {
    const base: InventoryItem = { id: 'brush', name: '牙刷', cat: 'home', unit: '支', stock: 2, minStock: 1, lastReplaced: '2026-09-01', cycleDays: 90, expiry: '', openedDate: '2026-09-01', paoMonths: 6, note: '' }
    useAppStore.setState({ inventory: [base, { ...base, id: 'sponge', paoMonths: 0 }] })
    expect(useAppStore.getState().markReplaced('brush', '2026-12-20')).toEqual({ prevOpenedDate: '2026-09-01', used: 1, prev: { lastReplaced: '2026-09-01', openedDate: '2026-09-01', stock: 2 } })
    expect(useAppStore.getState().markReplaced('sponge', '2026-12-20')?.prevOpenedDate).toBeUndefined()
    const [brush, sponge] = useAppStore.getState().inventory
    // 換上的那一個從庫存扣掉
    expect(brush).toMatchObject({ lastReplaced: '2026-12-20', openedDate: '2026-12-20', stock: 1 })
    expect(sponge).toMatchObject({ lastReplaced: '2026-12-20', openedDate: '2026-09-01' })
  })

  it('addTask 與 addEvent 回傳新建立的 id', () => {
    const tid = useAppStore.getState().addTask({ title: 'x', loc: '', date: '', time: '' })
    const eid = useAppStore.getState().addEvent({ title: 'y', dateISO: '2026-12-20', start: '', end: '', note: '' })
    expect(useAppStore.getState().tasks[0]!.id).toBe(tid)
    expect(useAppStore.getState().events[0]!.id).toBe(eid)
  })
})
