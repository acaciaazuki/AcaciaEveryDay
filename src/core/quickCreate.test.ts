import { describe, expect, it } from 'vitest'
import { quickCreateInput, quickEventDraft, quickTaskDraft, showQuickCreate, splitAmount } from './quickCreate'

describe('quickCreateInput／showQuickCreate', () => {
  it('以「+」開頭時去掉「+」並強制顯示新增選項（含全形「＋」）', () => {
    expect(quickCreateInput('+午餐 120')).toEqual({ text: '午餐 120', forced: true })
    expect(quickCreateInput('  ＋ 買牛奶 ')).toEqual({ text: '買牛奶', forced: true })
    expect(quickCreateInput('牙醫')).toEqual({ text: '牙醫', forced: false })
  })

  it('沒有搜尋結果或以「+」開頭才顯示；只有「+」不顯示', () => {
    expect(showQuickCreate(quickCreateInput('牙醫'), 0)).toBe(true)
    expect(showQuickCreate(quickCreateInput('牙醫'), 3)).toBe(false)
    expect(showQuickCreate(quickCreateInput('+牙醫'), 3)).toBe(true)
    expect(showQuickCreate(quickCreateInput('+'), 0)).toBe(false)
    expect(showQuickCreate(quickCreateInput('   '), 0)).toBe(false)
  })
})

describe('splitAmount', () => {
  it('把尾端的數字拆成金額', () => {
    expect(splitAmount('午餐 120')).toEqual({ title: '午餐', amount: 120 })
    expect(splitAmount('午餐120')).toEqual({ title: '午餐', amount: 120 })
    expect(splitAmount('咖啡 45.5')).toEqual({ title: '咖啡', amount: 45.5 })
    expect(splitAmount('房租 12,000')).toEqual({ title: '房租', amount: 12000 })
    expect(splitAmount('便當 １２０元')).toEqual({ title: '便當', amount: 120 })
    expect(splitAmount('計程車 $250')).toEqual({ title: '計程車', amount: 250 })
    expect(splitAmount('Lunch NT$ 180')).toEqual({ title: 'Lunch', amount: 180 })
  })

  it('沒有尾端數字、或整段都是數字時不拆', () => {
    expect(splitAmount('買牛奶')).toEqual({ title: '買牛奶' })
    expect(splitAmount('120')).toEqual({ title: '120' })
    expect(splitAmount('7-11 買咖啡')).toEqual({ title: '7-11 買咖啡' })
  })
})

describe('quickTaskDraft／quickEventDraft', () => {
  // 2026-12-20（星期日）上午 10:12
  const now = new Date(2026, 11, 20, 10, 12)

  it('待辦沒寫日期就不排日期；寫了就照寫的排', () => {
    expect(quickTaskDraft('回覆設計師', now)).toEqual({ title: '回覆設計師', date: '', time: '' })
    expect(quickTaskDraft('明天下午三點去郵局', now)).toEqual({ title: '去郵局', date: '2026-12-21', time: '15:00' })
  })

  it('行程預設排今天、從下一個整點或半點開始一小時', () => {
    expect(quickEventDraft('牙醫', now)).toEqual({ title: '牙醫', dateISO: '2026-12-20', endDateISO: '', start: '10:30', end: '11:30' })
  })

  it('行程寫了時間就從那個時間開始一小時；跨過午夜時結束日是隔天', () => {
    expect(quickEventDraft('下午三點開會', now)).toEqual({ title: '開會', dateISO: '2026-12-20', endDateISO: '', start: '15:00', end: '16:00' })
    expect(quickEventDraft('晚上11點半看流星', now)).toMatchObject({ start: '23:30', end: '00:30', endDateISO: '2026-12-21' })
  })
})
