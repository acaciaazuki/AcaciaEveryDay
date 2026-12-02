import { describe, expect, it } from 'vitest'
import { mergeAppData, trackChanges } from './appMerge'
import { migrate } from './migrate'
import { sanitizeSettings } from './sanitize'
import { emptyAppData, SCHEMA_VERSION, type AppData } from './schema'
import { normalizeCycleDay } from './expenses'

const base = (settings: Record<string, unknown>) => ({ ...emptyAppData(), schemaVersion: SCHEMA_VERSION, updatedAt: 1, settings: { fontSize: 'md', currency: 'TWD', ...settings } })

describe('每月結算日：舊資料相容', () => {
  it('舊備份、本機資料或雲端檔沒有這個欄位：當作 10 日', () => {
    const data = migrate(base({}))
    expect(data.settings.cycleStartDay).toBeUndefined()
    expect(normalizeCycleDay(data.settings.cycleStartDay)).toBe(10)
    // 舊版單檔網站的資料也一樣
    expect(normalizeCycleDay(migrate({ events: [] }).settings.cycleStartDay)).toBe(10)
  })

  it('格式壞掉（不是整數、超出 1–31、字串）：當作沒設定，其他資料照常讀入', () => {
    for (const bad of [0, 32, 2.5, '15', -3, null]) {
      const data = migrate({ ...base({ cycleStartDay: bad }), tasks: [{ id: 't', title: '照常讀入', loc: '', date: '', time: '', done: false }] })
      expect(data.settings.cycleStartDay, String(bad)).toBeUndefined()
      expect(data.tasks[0].title).toBe('照常讀入')
      expect(sanitizeSettings({ currency: 'TWD', cycleStartDay: bad })).toEqual({ currency: 'TWD' })
    }
    const ok = { currency: 'TWD', cycleStartDay: 25 }
    expect(sanitizeSettings(ok)).toBe(ok)
  })

  it('JSON 匯出再匯入：保留自訂的結算日', () => {
    const exported = JSON.parse(JSON.stringify(base({ cycleStartDay: 25 })))
    expect(migrate(exported).settings.cycleStartDay).toBe(25)
  })
})

describe('每月結算日：雙端同步取較新的設定', () => {
  const withMeta = (cycleStartDay: number | undefined, t: number): AppData =>
    ({ ...base(cycleStartDay ? { cycleStartDay } : {}), updatedAt: t, syncMeta: { base: 0, t: { 'settings:cycleStartDay': t }, del: {} } }) as AppData

  it('較新的那一邊勝出（兩邊合併結果一致）；改回預設 10 日（拿掉欄位）也算一次修改，不會被舊的自訂值洗回去', () => {
    const now = Date.now()
    const laptop = withMeta(25, 2000)
    const phone = withMeta(5, 1000)
    expect(mergeAppData(laptop, phone, now).settings.cycleStartDay).toBe(25)
    expect(mergeAppData(phone, laptop, now).settings.cycleStartDay).toBe(25)
    const backToDefault = withMeta(undefined, 3000)
    expect(mergeAppData(backToDefault, laptop, now).settings.cycleStartDay).toBeUndefined()
    expect(mergeAppData(laptop, backToDefault, now).settings.cycleStartDay).toBeUndefined()
  })

  it('修改時會記下這個設定的修改時間（同步與跨視窗合併用）', () => {
    const prev = { ...base({}), syncMeta: { base: 0, t: {}, del: {} } } as AppData
    const next = { ...prev, settings: { ...prev.settings, cycleStartDay: 1 } }
    expect(trackChanges(prev, next, 5000).t['settings:cycleStartDay']).toBe(5000)
  })
})
