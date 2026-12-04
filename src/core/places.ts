import { safeExternalUrl } from './safeUrl'
import { distanceMeters, parseCoords, type LatLng } from './reminders'
import type { PlaceCategory } from './categories'
import type { Place } from './schema'

/** 依名稱與 Google Places types 猜分類（沿用舊版規則） */
export function detectPlaceCategory(name = '', types: string[] = []): PlaceCategory {
  const n = name.toLowerCase()
  const t = types.map((x) => x.toLowerCase())
  const has = (...xs: string[]) => t.some((x) => xs.includes(x))

  if (has('doctor', 'dentist', 'hospital', 'clinic', 'physiotherapist', 'health', 'pharmacy', 'medical_lab') || /診所|醫院|牙醫|眼科|身心|中醫|皮膚科|耳鼻喉|婦產|小兒|藥局|復健/.test(n)) return 'clinic'
  if (has('cafe') || /咖啡|cafe|coffee|星巴克|路易莎|cama/.test(n)) return 'cafe'
  if (has('bakery') || /甜點|蛋糕|烘焙|冰品|豆花|甜品|鬆餅|千層/.test(n)) return 'dessert'
  if (/飲料|茶|手搖|50嵐|迷客夏|清心|麻古|得正|五桐號|可不可|鶴茶樓|一沐日/.test(n)) return 'drinks'
  if (has('restaurant', 'food', 'meal_takeaway', 'meal_delivery') || /餐廳|麵|飯|鍋|食堂|小吃|燒肉|壽司|拉麵|早午餐|牛排|居酒屋|料理|水餃|便當/.test(n)) return 'restaurant'
  if (has('convenience_store') || /超商|7-11|全家|萊爾富|ok超商|便利商店/.test(n)) return 'convenience'
  if (has('book_store', 'library') || /書局|書店|誠品|金石堂|墊腳石|圖書館/.test(n)) return 'bookstore'
  if (has('clothing_store', 'shoe_store') || /服飾|衣|穿搭|uniqlo|\bgu\b|zara|net/.test(n)) return 'clothing'
  if (has('park') || /公園|綠地|步道|森林/.test(n)) return 'park'
  if (has('tourist_attraction', 'museum', 'art_gallery', 'amusement_park') || /景點|園區|老街|博物館|美術館|農場/.test(n)) return 'attraction'
  if (has('school', 'university', 'primary_school', 'secondary_school') || /學校|大學|國小|國中|高中|幼稚園/.test(n)) return 'school'
  if (has('supermarket', 'grocery_or_supermarket', 'market') || /市場|夜市|超市|全聯|家樂福|好市多|黃昏市場/.test(n)) return 'market'
  return 'other'
}

/** Google Places API (New) 回傳的地點（只列出用得到的欄位） */
export interface PlaceResult {
  displayName?: string | { text?: string }
  formattedAddress?: string
  types?: string[]
  regularOpeningHours?: { weekdayDescriptions?: string[] }
  googleMapsUri?: string
  rating?: number
  userRatingCount?: number
  nationalPhoneNumber?: string
  editorialSummary?: string | { text?: string }
  /** 座標：搜尋服務有回傳時才有（取決於服務端要求的欄位） */
  location?: { latitude?: number; longitude?: number }
}

/** 搜尋結果的座標；沒有或不合理時回傳 null */
export function resultCoords(p: PlaceResult): { lat: number; lng: number } | null {
  const lat = p.location?.latitude
  const lng = p.location?.longitude
  if (typeof lat !== 'number' || typeof lng !== 'number' || !Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return null
  return { lat, lng }
}

const text = (v: string | { text?: string } | undefined) => (typeof v === 'string' ? v : (v?.text ?? ''))
export const placeName = (p: PlaceResult) => text(p.displayName)

/** 產生筆記時用的文字，由畫面依語系傳入 */
export interface PlaceNoteLabels {
  closedDays: (days: string) => string
  noClosedDays: string
  noHours: string
  rating: (rating: number, count?: number) => string
  phone: (phone: string) => string
  clinicTip: string
  intro: (s: string) => string
  highlights: (s: string) => string
}

export function formatOpeningHours(lines: string[], l: PlaceNoteLabels): string {
  if (!lines.length) return l.noHours
  const closed = lines.filter((x) => /休息|公休|休診|closed|定休/i.test(x)).map((x) => x.split(/[:：]/)[0].trim()).filter(Boolean)
  return [closed.length ? l.closedDays(closed.join('、')) : l.noClosedDays, ...lines].join('\n')
}

const FOOD: PlaceCategory[] = ['restaurant', 'dessert', 'cafe', 'drinks', 'market']

export function buildPlaceNote(p: PlaceResult, cat: PlaceCategory, l: PlaceNoteLabels): string {
  const out: string[] = []
  const editorial = text(p.editorialSummary)
  if (p.rating) out.push(l.rating(p.rating, p.userRatingCount))
  if (p.nationalPhoneNumber) out.push(l.phone(p.nationalPhoneNumber))
  if (cat === 'clinic') {
    out.push(l.clinicTip)
    if (editorial) out.push(l.intro(editorial))
  } else if (FOOD.includes(cat)) {
    if (editorial) out.push(l.highlights(editorial))
  } else if (editorial) out.push(l.intro(editorial))
  return out.join('\n')
}

/**
 * 舊版筆記裡「網友推薦」段落的標題（六種語言，舊版開頭可能還有 Emoji）。
 * 新版已不再抓網友評論，這些段落只在顯示時濾掉（見 cleanPlaceText）。
 */
export const LEGACY_REVIEW_LABELS = ['網友推薦', '口コミより', 'From reviews', '방문자 추천', 'D’après les avis', 'Aus Bewertungen'] as const

/** 行首的 Emoji（含變體選擇字元、零寬連接字元）與後面的空白 */
const LEADING_EMOJI = /^(?:\p{Extended_Pictographic}|\p{Emoji_Modifier}|\uFE0F|\u200D)+\s*/u
/** 舊版自動產生的「標籤：內容」格式：標籤最多 20 個字，後面接全形或半形冒號 */
const LABEL_LINE = /^[^\n:：]{1,20}\s?[:：]/
const QUOTE_LINE = /^「.*」$/

/**
 * 顯示最愛地點的筆記、營業時間前先整理舊資料（不改動存檔）：
 * - 拿掉「網友推薦：」標題行，以及緊接在後面、用「」括起來的評論行
 * - 舊版自動產生的「Emoji 標籤：內容」去掉開頭的 Emoji（例如舊版的評價、電話、公休時間）
 * - 其他內容（使用者自己寫的備註、Google 評價、聯絡電話、簡介、看診提醒）原樣保留
 */
export function cleanPlaceText(value: string): string {
  if (!value) return value
  const out: string[] = []
  let inReviews = false
  for (const raw of value.split('\n')) {
    const stripped = raw.replace(LEADING_EMOJI, '')
    const line = stripped !== raw && LABEL_LINE.test(stripped) ? stripped : raw
    const trimmed = line.trim()
    if (LEGACY_REVIEW_LABELS.some((label) => new RegExp(`^${label}\\s?[:：]\\s*$`).test(stripped.trim()))) {
      inReviews = true
      continue
    }
    if (inReviews && QUOTE_LINE.test(trimmed)) continue
    inReviews = false
    out.push(line)
  }
  return out.join('\n').trim()
}

/**
 * 地點的導航網址：使用者填的網址只接受 http／https（javascript: 等危險網址改用 Google 地圖搜尋），
 * 沒填時用名稱＋地址搜尋 Google 地圖
 */
export const mapsUrl = (p: { url?: string; name: string; address?: string }) =>
  safeExternalUrl(p.url) ?? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${p.name} ${p.address ?? ''}`.trim())}`

export type LocalPlaceParseResult =
  | {
      kind: 'parsed'
      name?: string
      coords?: LatLng
      url?: string
    }
  | {
      kind: 'shortUrl'
      url: string
    }

function isGoogleMapsUrl(u: URL): boolean {
  const h = u.hostname.toLowerCase()
  if (h === 'maps.app.goo.gl') return true
  if ((h === 'goo.gl' || h === 'www.goo.gl') && u.pathname.startsWith('/maps')) return true
  if (/^(?:www\.|maps\.)?google\.[a-z.]{2,6}$/.test(h)) {
    return h.startsWith('maps.') || u.pathname.startsWith('/maps')
  }
  return false
}

function decodeSegment(raw: string): string {
  const plusReplaced = raw.replace(/\+/g, ' ')
  try {
    return decodeURIComponent(plusReplaced).trim()
  } catch {
    return plusReplaced.trim()
  }
}

function cleanCandidateName(s: string | undefined): string | undefined {
  if (!s) return undefined
  const t = s.replace(/\s+/g, ' ').trim()
  if (!t || parseCoords(t) !== null || /^\d+°\d+/.test(t)) return undefined
  return t.slice(0, 120)
}

function extractExactCoords(text: string): LatLng | undefined {
  let lastPin: LatLng | undefined
  const pinRe = /!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/g
  for (let m = pinRe.exec(text); m !== null; m = pinRe.exec(text)) {
    const lat = Number(m[1])
    const lng = Number(m[2])
    if (Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180) {
      lastPin = { lat, lng }
    }
  }
  return lastPin ?? parseCoords(text) ?? undefined
}

/**
 * 純本機解析使用者貼上的 Google 地圖網址、分享文字或經緯度座標（零網路連線）：
 * - 完整 Google Maps 網址（/maps/place/店名/@... 或 ?query=...）：拆出店名、精確地標座標（優先取 !3d!4d）與連結
 * - 手機 App「分享 → 複製」文字（例如「春水堂創始店 https://maps.app.goo.gl/xxx」）：拆出前綴店名與連結
 * - 純短網址（maps.app.goo.gl/xxx）：保留連結並回傳 shortUrl，提示補填店名（不把網址當關鍵字送往外部搜尋）
 * - 純經緯度座標（25.0330, 121.5654）：直接帶入座標
 * 一般關鍵字（如「小日子」）回傳 null，交由線上搜尋或純本機提示處理。
 */
export function parseGoogleMapsInput(rawInput: string): LocalPlaceParseResult | null {
  const trimmed = rawInput.trim()
  if (!trimmed) return null

  const urlMatch = /https?:\/\/[^\s<>"]+/.exec(trimmed)
  if (urlMatch) {
    const safe = safeExternalUrl(urlMatch[0])
    if (safe) {
      const u = new URL(safe)
      if (isGoogleMapsUrl(u)) {
        const coords = extractExactCoords(safe)
        let name: string | undefined
        const placeSeg = /\/maps\/place\/([^/?#]+)/.exec(u.pathname)
        if (placeSeg?.[1]) name = cleanCandidateName(decodeSegment(placeSeg[1]))
        if (!name) {
          const searchSeg = /\/maps\/search\/([^/?#@]+)/.exec(u.pathname)
          if (searchSeg?.[1]) name = cleanCandidateName(decodeSegment(searchSeg[1]))
        }
        if (!name) {
          const qParam = u.searchParams.get('query') ?? u.searchParams.get('q')
          if (qParam) name = cleanCandidateName(qParam.trim())
        }
        if (!name) {
          const beforeUrl = trimmed
            .slice(0, urlMatch.index)
            .split('\n')
            .map((l) => l.trim())
            .filter(Boolean)[0]
          name = cleanCandidateName(beforeUrl)
        }
        if (name || coords) {
          return { kind: 'parsed', ...(name && { name }), ...(coords && { coords }), url: safe }
        }
        return { kind: 'shortUrl', url: safe }
      }
    }
  }

  // 純經緯度字串（不含網址）：直接在本機解析座標，不送出外部搜尋
  if (!trimmed.includes('://')) {
    const coords = parseCoords(trimmed)
    if (coords) return { kind: 'parsed', coords }
  }

  return null
}

const normCompact = (s: string) =>
  s
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\s\-_·・,，.。/／|｜'"「」『』]+/g, '')

const stripBranchParens = (s: string) =>
  normCompact(s.replace(/[（(【[][^）)】\]]*[）)】\]]/g, ''))

const normAddress = (s: string) =>
  s
    .normalize('NFKC')
    .toLowerCase()
    .replace(/^(\d{3,6})/, '')
    .replace(/台/g, '臺')
    .replace(/[\s,，.。\-之號樓fF]+/g, '')

/**
 * 新增最愛地點時的「重複收藏防呆」：比對名稱（含忽略括號分店補充文字）、正規化地址或 40 公尺內極近座標，
 * 找出已經收藏過的高度相似地點，供表單溫和提示並一鍵切換成編輯舊卡片。
 */
export function findSimilarPlaces(
  draft: { name?: string; address?: string; lat?: number; lng?: number },
  places: readonly Place[],
  excludeId?: string,
): Place[] {
  const full = normCompact(draft.name ?? '')
  const base = stripBranchParens(draft.name ?? '')
  const addr = normAddress(draft.address ?? '')
  const hasDraftCoords = typeof draft.lat === 'number' && typeof draft.lng === 'number'
  if (full.length < 2 && addr.length < 6 && !hasDraftCoords) return []

  return places.filter((p) => {
    if (excludeId && p.id === excludeId) return false
    const pFull = normCompact(p.name)
    const pBase = stripBranchParens(p.name)
    if (full.length >= 2 && pFull && (full === pFull || (base.length >= 2 && pBase.length >= 2 && base === pBase))) {
      return true
    }
    const pAddr = normAddress(p.address)
    if (addr.length >= 6 && pAddr.length >= 6 && addr === pAddr) return true
    if (hasDraftCoords && typeof p.lat === 'number' && typeof p.lng === 'number') {
      if (distanceMeters({ lat: draft.lat!, lng: draft.lng! }, { lat: p.lat, lng: p.lng }) <= 35) return true
    }
    return false
  })
}
