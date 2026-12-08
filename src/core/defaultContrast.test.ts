import { describe, expect, it } from 'vitest'
import { DEFAULT_EVENT_TEXT } from './categories'
import { getContrastRatio, MIN_CONTRAST } from './contrast'
import { EXPENSE_STYLE, expenseCardColors } from './expenses'

describe('預設配色本身就要通過對比檢查（不然一打開表單就跳提醒）', () => {
  it.each(Object.entries(EXPENSE_STYLE))('記帳分類 %s 的文字色在底色上達 4.5:1', (_, st) => {
    expect(getContrastRatio(st.fg, st.bg)).toBeGreaterThanOrEqual(MIN_CONTRAST)
  })

  it('新行程預設的森林綠在薄荷底上達 4.5:1', () => {
    expect(getContrastRatio(DEFAULT_EVENT_TEXT, '#eaf6ef')).toBeGreaterThanOrEqual(MIN_CONTRAST)
  })

  it('記帳卡片：白底與舊預設文字色視為沒設定，改用分類配色', () => {
    expect(expenseCardColors({ cat: 'food', bgColor: '#ffffff', titleColor: '#263633' })).toEqual({ bg: '#ffebee', text: '#c62828' })
    expect(expenseCardColors({ cat: 'food', bgColor: '#2f4f43', titleColor: '#ffffff' })).toEqual({ bg: '#2f4f43', text: '#ffffff' })
  })
})
