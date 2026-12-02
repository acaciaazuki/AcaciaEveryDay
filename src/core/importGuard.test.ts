import { describe, expect, it } from 'vitest'
import { ImportGuardError, MAX_IMPORT_BYTES, MAX_LIST_ITEMS, parseImportText, readImportFile, sanitizeImported } from './importGuard'
import { migrate } from './migrate'
import { emptyAppData, SCHEMA_VERSION } from './schema'

const code = (fn: () => unknown) => {
  try {
    fn()
  } catch (e) {
    return e instanceof ImportGuardError ? e.code : 'other'
  }
  return null
}

describe('匯入防護：檔案大小', () => {
  it('超過 10 MB 的檔案不讀內容，直接拒絕', async () => {
    let read = false
    const file = { size: MAX_IMPORT_BYTES + 1, text: async () => ((read = true), '{}') }
    await expect(readImportFile(file)).rejects.toMatchObject({ code: 'tooLarge' })
    expect(read).toBe(false)
  })

  it('剛好 10 MB 以內的正常檔案可以讀', async () => {
    const file = { size: MAX_IMPORT_BYTES, text: async () => '{"a":1}' }
    await expect(readImportFile(file)).resolves.toEqual({ a: 1 })
  })

  it('直接解析文字時也檢查大小（中文字以 UTF-8 位元組計算）', () => {
    expect(code(() => parseImportText('x'.repeat(MAX_IMPORT_BYTES + 1)))).toBe('tooLarge')
    const cjk = `"${'中'.repeat(Math.ceil(MAX_IMPORT_BYTES / 3) + 10)}"`
    expect(code(() => parseImportText(cjk))).toBe('tooLarge')
  })

  it('不是 JSON 時回報 invalidJson', () => {
    expect(code(() => parseImportText('{oops'))).toBe('invalidJson')
  })
})

describe('匯入防護：危險鍵值（prototype pollution）', () => {
  it('JSON 裡的 __proto__、constructor、prototype 都被丟掉，也不會改到 Object 原型', () => {
    const data = parseImportText('{"a":1,"__proto__":{"polluted":true},"nested":{"constructor":{"prototype":{"x":1}},"ok":2},"list":[{"__proto__":{"p":1},"v":3}]}') as Record<string, unknown>
    expect(data).toEqual({ a: 1, nested: { ok: 2 }, list: [{ v: 3 }] })
    expect(Object.prototype.hasOwnProperty.call(data, '__proto__')).toBe(false)
    expect(({} as Record<string, unknown>).polluted).toBeUndefined()
    expect(Object.getPrototypeOf(data)).toBe(Object.prototype)
  })

  it('已經解析好的資料（雲端同步檔）也會清理，且不改動原本的物件', () => {
    const raw = JSON.parse('{"keep":1,"__proto__":{"evil":1},"deep":{"prototype":1,"y":2}}') as Record<string, unknown>
    const clean = sanitizeImported(raw) as Record<string, unknown>
    expect(clean).toEqual({ keep: 1, deep: { y: 2 } })
    expect(Object.keys(raw)).toContain('__proto__')
  })

  it('經過 migrate（匯入、雲端、快照共用）時，記錄型欄位裡的 __proto__ 不會變成物件原型', () => {
    const raw = JSON.parse(
      JSON.stringify({ ...emptyAppData(), schemaVersion: SCHEMA_VERSION, updatedAt: 1, syncMeta: { base: 0, t: { 'tasks:a': 1 }, del: {} } }).replace('"tasks:a":1', '"tasks:a":1,"__proto__":{"isAdmin":true}'),
    ) as unknown
    const data = migrate(raw)
    expect(Object.getPrototypeOf(data.syncMeta!.t)).toBe(Object.prototype)
    expect((data.syncMeta!.t as Record<string, unknown>).isAdmin).toBeUndefined()
    expect(data.syncMeta!.t).toEqual({ 'tasks:a': 1 })
  })
})

describe('匯入防護：筆數與層數上限', () => {
  it(`單一清單超過 ${MAX_LIST_ITEMS} 筆時拒絕；剛好上限可以`, () => {
    expect(code(() => sanitizeImported({ tasks: new Array(MAX_LIST_ITEMS + 1).fill(0) }))).toBe('tooManyItems')
    expect(code(() => sanitizeImported({ tasks: new Array(MAX_LIST_ITEMS).fill(0) }))).toBeNull()
  })

  it('migrate 遇到筆數異常的清單也會拒絕（不覆蓋現有資料）', () => {
    const raw = { ...emptyAppData(), schemaVersion: SCHEMA_VERSION, updatedAt: 1, events: new Array(MAX_LIST_ITEMS + 1).fill({}) }
    expect(() => migrate(raw)).toThrow(ImportGuardError)
  })

  it('巢狀層數異常深的資料拒絕（避免遞迴卡死）', () => {
    expect(code(() => parseImportText('['.repeat(200) + ']'.repeat(200)))).toBe('tooDeep')
  })
})
