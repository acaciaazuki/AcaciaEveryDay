import { afterEach, describe, expect, it, vi } from 'vitest'
import { DriveError, findFile, isInsufficientPermission } from './drive'

const reply = (status: number, body: unknown) => vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify(body), { status }))

async function errorOf(p: Promise<unknown>) {
  try {
    await p
  } catch (e) {
    return e
  }
  throw new Error('應該要失敗')
}

describe('Drive 403 錯誤分類', () => {
  afterEach(() => vi.restoreAllMocks())

  it('權限不足（舊格式 errors[].reason）判定為需要重新授權', async () => {
    reply(403, { error: { code: 403, errors: [{ domain: 'global', reason: 'insufficientPermissions' }], message: 'Request had insufficient authentication scopes.' } })
    const e = await errorOf(findFile('tok', 'acacia_data_v2.json'))
    expect(e).toBeInstanceOf(DriveError)
    expect(isInsufficientPermission(e)).toBe(true)
  })

  it('權限不足（新格式 details[].reason）也判定為需要重新授權', async () => {
    reply(403, { error: { code: 403, status: 'PERMISSION_DENIED', details: [{ '@type': 'type.googleapis.com/google.rpc.ErrorInfo', reason: 'ACCESS_TOKEN_SCOPE_INSUFFICIENT' }] } })
    expect(isInsufficientPermission(await errorOf(findFile('tok', 'x')))).toBe(true)
  })

  it('Drive API 未啟用（accessNotConfigured）的 403 不算權限不足', async () => {
    reply(403, { error: { code: 403, errors: [{ reason: 'accessNotConfigured' }], details: [{ reason: 'SERVICE_DISABLED' }] } })
    const e = await errorOf(findFile('tok', 'x'))
    expect(isInsufficientPermission(e)).toBe(false)
    expect((e as DriveError).reasons).toEqual(['accessNotConfigured', 'SERVICE_DISABLED'])
  })

  it('錯誤內容不是 JSON 時不會丟出其他例外', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('Forbidden', { status: 403 }))
    const e = await errorOf(findFile('tok', 'x'))
    expect((e as DriveError).status).toBe(403)
    expect(isInsufficientPermission(e)).toBe(false)
  })
})

describe('Drive 版本比對（v3 沒有 etag／If-Match，改用 version 欄位做樂觀鎖）', () => {
  afterEach(() => vi.restoreAllMocks())

  /** 依序回應每一次 fetch，並記下送出的網址與方法 */
  function script(...replies: [number, unknown][]) {
    const calls: { url: string; method: string }[] = []
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      calls.push({ url: String(input), method: init?.method ?? 'GET' })
      const [status, body] = replies.shift() ?? [500, {}]
      return new Response(JSON.stringify(body), { status })
    })
    return calls
  }

  it('下載後雲端版本被別處改過：上傳前就發現，丟出衝突錯誤，不會送出覆蓋', async () => {
    const { download, upload, DriveConflictError } = await import('./drive')
    const calls = script([200, { id: 'f1', version: '5' }], [200, { tasks: [] }], [200, { id: 'f1', version: '6' }])
    await download('tok', 'f1')
    const e = await errorOf(upload('tok', 'f1', 'acacia_data_v2.json', {}))
    expect(e).toBeInstanceOf(DriveConflictError)
    expect((e as DriveError).status).toBe(412)
    expect(calls.some((c) => c.method === 'PATCH')).toBe(false)
  })

  it('版本沒變：送出更新並記下新版本；伺服器回 412 時也當作衝突', async () => {
    const { download, upload, DriveConflictError } = await import('./drive')
    const calls = script([200, { id: 'f2', version: '5' }], [200, {}], [200, { id: 'f2', version: '5' }], [200, { id: 'f2', version: '7' }], [200, { id: 'f2', version: '7' }], [412, { error: { code: 412 } }])
    await download('tok', 'f2')
    expect(await upload('tok', 'f2', 'acacia_data_v2.json', {})).toBe('f2')
    expect(calls[3]).toMatchObject({ method: 'PATCH' })
    expect(calls[3].url).toContain('fields=id,version')
    // 下一次上傳用剛記下的版本 7 比對；伺服器回 412
    expect(await errorOf(upload('tok', 'f2', 'acacia_data_v2.json', {}))).toBeInstanceOf(DriveConflictError)
  })

  it('沒下載過的檔案（自動備份槽，只放最新一份）直接覆蓋，不做版本比對', async () => {
    const { upload } = await import('./drive')
    const calls = script([200, { id: 'backup', version: '9' }], [200, { id: 'backup', version: '10' }])
    await upload('tok', 'backup', 'acacia_backup_v2.json', {})
    await upload('tok', 'backup', 'acacia_backup_v2.json', {})
    expect(calls.map((c) => c.method)).toEqual(['PATCH', 'PATCH'])
  })

  it('雲端出現多份同名同步檔時，回傳最新一份並記下多餘檔案供合併清理', async () => {
    const { findFile, takeDuplicateIds } = await import('./drive')
    script([200, { files: [{ id: 'newest' }, { id: 'dup-1' }, { id: 'dup-2' }] }])
    expect(await findFile('tok', 'acacia_data_v2.json')).toBe('newest')
    expect(takeDuplicateIds('newest')).toEqual(['dup-1', 'dup-2'])
    expect(takeDuplicateIds('newest')).toEqual([])
  })
})
