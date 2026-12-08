import { describe, expect, it } from 'vitest'
import { classifyLimit } from './placesSearch'

describe('classifyLimit：判斷 429 是哪一種搜尋上限', () => {
  it('每分鐘次數：rate_limited、per minute、分鐘', () => {
    expect(classifyLimit('rate_limited')).toBe('rateLimit')
    expect(classifyLimit('Rate limit exceeded')).toBe('rateLimit')
    expect(classifyLimit("Quota exceeded for quota metric 'Requests per minute'")).toBe('rateLimit')
    expect(classifyLimit('每分鐘最多 5 次')).toBe('rateLimit')
  })

  it('每日次數：daily_quota、per day、今天', () => {
    expect(classifyLimit('daily_quota')).toBe('quota')
    expect(classifyLimit('Quota exceeded for quota metric')).toBe('quota')
    expect(classifyLimit('Requests per day exceeded')).toBe('quota')
    expect(classifyLimit('今天的次數已用完')).toBe('quota')
  })

  it('看不出來或不是文字：limited', () => {
    expect(classifyLimit(undefined)).toBe('limited')
    expect(classifyLimit('')).toBe('limited')
    expect(classifyLimit('Too Many Requests')).toBe('limited')
    expect(classifyLimit({ code: 429 })).toBe('limited')
    expect(classifyLimit('generate')).toBe('limited')
  })
})
