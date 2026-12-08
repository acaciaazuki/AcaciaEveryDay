import { z } from 'zod'
import { isDangerousKey } from '../core/importGuard'
import type { PlaceResult } from '../core/places'
import { safeExternalUrl } from '../core/safeUrl'

/** 舊版的 Cloudflare Worker 代理（Google Places Text Search），可用環境變數覆寫 */
const PROXY_URL = import.meta.env.VITE_PLACES_PROXY_URL?.trim() || 'https://bold-cloud-4bb3.s3311453038.workers.dev'

/** 查詢字數與回應筆數上限、連線逾時毫秒數 */
export const MAX_PLACE_QUERY_LEN = 120
export const MAX_PLACE_RESULTS = 20
export const PLACE_SEARCH_TIMEOUT_MS = 12_000

const localizedTextSchema = z.union([z.string().max(500), z.object({ text: z.string().max(500).optional().catch(undefined) })])

const placeResultSchema = z
  .object({
    displayName: localizedTextSchema.optional().catch(undefined),
    formattedAddress: z.string().max(500).optional().catch(undefined),
    types: z.array(z.string().max(80)).max(30).optional().catch(undefined),
    regularOpeningHours: z
      .object({ weekdayDescriptions: z.array(z.string().max(200)).max(14).optional().catch(undefined) })
      .optional()
      .catch(undefined),
    googleMapsUri: z
      .string()
      .optional()
      .transform((u) => (u ? (safeExternalUrl(u) ?? undefined) : undefined))
      .catch(undefined),
    rating: z.number().min(0).max(5).optional().catch(undefined),
    userRatingCount: z.number().int().min(0).optional().catch(undefined),
    nationalPhoneNumber: z.string().max(60).optional().catch(undefined),
    location: z
      .object({
        latitude: z.number().min(-90).max(90).optional().catch(undefined),
        longitude: z.number().min(-180).max(180).optional().catch(undefined),
      })
      .optional()
      .catch(undefined),
  })
  .strip()

export class PlacesSearchError extends Error {}

/**
 * 429 是哪一種上限：瀏覽器讀不到 Worker 的 Retry-After 標頭，只能看回應的 error 文字。
 * - rateLimit：每分鐘次數（例如 Worker 回 `rate_limited`、「per minute」），等一分鐘就能再搜尋
 * - quota：每日次數（例如 Worker 回 `daily_quota`、「per day」），要明天才能再搜尋
 * - limited：看不出是哪一種，用不指定時間的說法，避免叫使用者白等到明天
 * 先判斷每分鐘：Google 的錯誤文字常寫成「Quota exceeded … per minute」，同時含有 quota 與 minute。
 */
export function classifyLimit(error: unknown): 'rateLimit' | 'quota' | 'limited' {
  const text = typeof error === 'string' ? error : ''
  if (/minute|\brate[ _-]?limit|分鐘/i.test(text)) return 'rateLimit'
  if (/\bday\b|daily|quota|每日|今天|今日/i.test(text)) return 'quota'
  return 'limited'
}

export async function searchPlaces(textQuery: string, signal?: AbortSignal): Promise<PlaceResult[]> {
  const query = textQuery.trim().slice(0, MAX_PLACE_QUERY_LEN)
  if (!query) return []

  const controller = new AbortController()
  let timedOut = false
  const timer = setTimeout(() => {
    timedOut = true
    controller.abort()
  }, PLACE_SEARCH_TIMEOUT_MS)
  const onCallerAbort = () => controller.abort()
  if (signal) {
    if (signal.aborted) {
      clearTimeout(timer)
      throw new DOMException('Aborted', 'AbortError')
    }
    signal.addEventListener('abort', onCallerAbort, { once: true })
  }

  let res: Response
  try {
    res = await fetch(PROXY_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ textQuery: query }),
      signal: controller.signal,
    })
  } catch (e) {
    if (!timedOut && e instanceof DOMException && e.name === 'AbortError') throw e
    throw new PlacesSearchError(timedOut ? 'timeout' : 'network')
  } finally {
    clearTimeout(timer)
    signal?.removeEventListener('abort', onCallerAbort)
  }

  const text = await res.text().catch(() => '')
  let data: { places?: unknown; error?: unknown } = {}
  if (text) {
    try {
      const parsed: unknown = JSON.parse(text, (k, v: unknown) => (isDangerousKey(k) ? undefined : v))
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) data = parsed as { places?: unknown; error?: unknown }
    } catch {
      /* 非 JSON 回應維持空物件 */
    }
  }
  // 429：地點搜尋 Worker 的費用保護上限被擋下（每日次數或同一 IP 的每分鐘次數，見 README「環境變數」）
  if (res.status === 429) throw new PlacesSearchError(classifyLimit(data.error))
  if (!res.ok) throw new PlacesSearchError(typeof data.error === 'string' && data.error ? data.error.slice(0, 200) : `HTTP ${res.status}`)
  if (!Array.isArray(data.places)) return []

  const out: PlaceResult[] = []
  for (const item of data.places.slice(0, MAX_PLACE_RESULTS)) {
    const parsed = placeResultSchema.safeParse(item)
    if (parsed.success) out.push(parsed.data as PlaceResult)
  }
  return out
}
