import { describe, expect, it } from 'vitest'
import { parseQuickTask } from './quickParse'

// 2026-12-08 是星期二，上午 10 點
const NOW = new Date(2026, 11, 8, 10, 0)
const p = (s: string) => parseQuickTask(s, NOW)

describe('快速新增：從文字認出日期與時間', () => {
  it('繁中：明天下午三點去郵局寄包裹', () => {
    expect(p('明天下午三點去郵局寄包裹')).toEqual({ title: '去郵局寄包裹', date: '2026-12-09', time: '15:00' })
  })
  it('繁中：後天、大後天、今天，時間有半、分、冒號', () => {
    expect(p('後天早上9點半 看牙醫')).toEqual({ title: '看牙醫', date: '2026-12-10', time: '09:30' })
    expect(p('大後天晚上7點15分聚餐')).toEqual({ title: '聚餐', date: '2026-12-11', time: '19:15' })
    expect(p('今天 18:30 健身')).toEqual({ title: '健身', date: '2026-12-08', time: '18:30' })
  })
  it('繁中：星期、下週、M月D日、M/D', () => {
    expect(p('週五交報告')).toEqual({ title: '交報告', date: '2026-12-11' })
    expect(p('星期二繳電話費')).toEqual({ title: '繳電話費', date: '2026-12-08' })
    expect(p('下週一開會 10:00')).toEqual({ title: '開會', date: '2026-12-14', time: '10:00' })
    expect(p('12月25日 買禮物')).toEqual({ title: '買禮物', date: '2026-12-25' })
    expect(p('1/3 回診')).toEqual({ title: '回診', date: '2027-01-03' })
  })
  it('只有時間時排在今天；中午與凌晨換算正確', () => {
    expect(p('中午12點吃飯')).toEqual({ title: '吃飯', date: '2026-12-08', time: '12:00' })
    expect(p('凌晨一點看流星')).toEqual({ title: '看流星', date: '2026-12-08', time: '01:00' })
  })
  it('日文與英文', () => {
    expect(p('明日の午後3時に会議')).toMatchObject({ date: '2026-12-09', time: '15:00' })
    expect(p('金曜日 ジム')).toEqual({ title: 'ジム', date: '2026-12-11' })
    expect(p('call mom tomorrow at 3pm')).toEqual({ title: 'call mom', date: '2026-12-09', time: '15:00' })
    expect(p('next monday dentist')).toEqual({ title: 'dentist', date: '2026-12-14' })
  })
  it('日期時間旁邊的連接詞一起拿掉', () => {
    expect(p('明日の午後3時に会議')).toEqual({ title: '会議', date: '2026-12-09', time: '15:00' })
    expect(p('明天要在下午三點去銀行')).toEqual({ title: '去銀行', date: '2026-12-09', time: '15:00' })
  })
  it('認不出來或可能誤判時原樣當標題', () => {
    expect(p('買牛奶')).toEqual({ title: '買牛奶' })
    expect(p('記住兩點注意事項')).toEqual({ title: '記住兩點注意事項' })
    expect(p('買 5 包衛生紙')).toEqual({ title: '買 5 包衛生紙' })
    expect(p('13/45 不是日期')).toEqual({ title: '13/45 不是日期' })
  })
  it('整句只有日期時間時保留原文，不會變成空白待辦', () => {
    expect(p('明天下午三點')).toEqual({ title: '明天下午三點' })
  })
})
