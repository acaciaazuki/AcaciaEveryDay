import { periodOf } from './archive'
import type { ExpenseCategory } from './categories'
import { isValidISODate } from './date'
import { MAX_IMPORT_BYTES, MAX_LIST_ITEMS } from './importGuard'
import type { Archive, Expense, Recurring, Subscription } from './schema'

/**
 * 台灣電子發票 CSV 批次匯入：純前端解析，完全不連網。
 *
 * 支援兩種格式：
 * - 格式 A：財政部電子發票整合服務平台匯出的「|」分隔檔（M 表頭＋D 明細）
 * - 格式 B：一般逗號分隔 CSV（發票存摺、通用載具等匯出），依標題列自動對應欄位
 *
 * 隱私鐵律：載具名稱、載具號碼從頭到尾不解析、不保留；商店統編只留在記憶體裡輔助辨識，
 * 不會出現在任何回傳給畫面寫入資料的物件（InvoiceRow、Expense）裡。
 */

/** 標題與備註的長度上限（字元數） */
export const MAX_STR = { shortText: 60, note: 240 } as const

/** 發票號碼：兩碼大寫英文＋八碼數字 */
export const INVOICE_NO_RE = /^[A-Z]{2}\d{8}$/

/** 發票號碼正規化：去空白與連字號、轉大寫；格式不對回傳 undefined */
export function normalizeInvoiceNo(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined
  const v = raw.replace(/[\s\-－‐_]/g, '').toUpperCase()
  return INVOICE_NO_RE.test(v) ? v : undefined
}

// ───────────────────────── 文字正規化 ─────────────────────────

/** 全形英數符號與全形空白轉半形，並收斂多餘空白 */
export function toHalfWidth(s: string): string {
  return s
    .replace(/[\uFF01-\uFF5E]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .replace(/\u3000/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

/** 數字欄位：去千分位、貨幣符號；不是數字回傳 null */
function parseAmount(raw: string | undefined): number | null {
  if (raw === undefined) return null
  const s = toHalfWidth(raw).replace(/,/g, '').replace(/^NT\$|^\$|元$/gi, '').trim()
  if (s === '') return null
  const n = Number(s)
  return Number.isFinite(n) ? n : null
}

/** 日期欄位：YYYYMMDD、YYYY-MM-DD、YYYY/MM/DD，或民國年（113/01/05）；不合法回傳 '' */
export function parseInvoiceDate(raw: string | undefined): string {
  if (!raw) return ''
  const s = toHalfWidth(raw).replace(/\s.*$/, '')
  let y: number, m: number, d: number
  let mt = /^(\d{4})(\d{2})(\d{2})$/.exec(s)
  if (mt) [y, m, d] = [Number(mt[1]), Number(mt[2]), Number(mt[3])]
  else if ((mt = /^(\d{3,4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(s))) {
    y = Number(mt[1])
    if (mt[1].length === 3) y += 1911
    m = Number(mt[2])
    d = Number(mt[3])
  } else if ((mt = /^(\d{3})(\d{2})(\d{2})$/.exec(s))) [y, m, d] = [Number(mt[1]) + 1911, Number(mt[2]), Number(mt[3])]
  else return ''
  const iso = `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
  return isValidISODate(iso) ? iso : ''
}

// ───────────────────────── 編碼偵測 ─────────────────────────

/** 先試 UTF-8（嚴格模式，去掉 BOM），失敗時退回 Big5（財政部舊格式與 Excel 轉存常見） */
export function decodeInvoiceBuffer(buffer: ArrayBuffer): string {
  let text: string
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(buffer)
  } catch {
    text = new TextDecoder('big5').decode(buffer)
  }
  return text.replace(/^\uFEFF/, '')
}

// ───────────────────────── 解析 ─────────────────────────

export type InvoiceStatus = 'valid' | 'voided'

/** 一份檔案裡的一張發票（尚未跨檔合併） */
export interface ParsedInvoice {
  invoiceNo: string
  date: string
  /** 原始賣方名稱 */
  seller: string
  /** 商店統編：只在記憶體裡輔助辨識，絕不寫入資料 */
  sellerTaxId?: string
  /** M 表頭的總金額；一般 CSV 沒有總金額欄位時用明細小計合計 */
  total: number | null
  status: InvoiceStatus
  lines: InvoiceLine[]
  /** 第幾個檔案（從 0 開始）與檔內順序，合併時決定「較後匯入」 */
  file: number
  order: number
}

export interface InvoiceLine {
  name: string
  amount: number
}

const statusOf = (raw: string | undefined): InvoiceStatus => (raw && /作廢|void/i.test(raw) ? 'voided' : 'valid')

/** RFC 4180 CSV：支援雙引號跳脫、欄位內換行 */
export function parseCsvRows(text: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (quoted) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          cell += '"'
          i++
        } else quoted = false
      } else cell += c
      continue
    }
    if (c === '"' && cell === '') quoted = true
    else if (c === ',') {
      row.push(cell)
      cell = ''
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++
      row.push(cell)
      rows.push(row)
      row = []
      cell = ''
      if (rows.length > MAX_LIST_ITEMS) throw new InvoiceParseError('tooManyItems')
    } else cell += c
  }
  if (cell !== '' || row.length > 0) {
    row.push(cell)
    rows.push(row)
  }
  return rows.filter((r) => r.some((x) => x.trim() !== ''))
}

export type InvoiceParseErrorCode = 'tooLarge' | 'tooManyItems' | 'unknownFormat'
export class InvoiceParseError extends Error {
  readonly code: InvoiceParseErrorCode
  constructor(code: InvoiceParseErrorCode) {
    super(code)
    this.name = 'InvoiceParseError'
    this.code = code
  }
}

/** 格式 A：財政部「|」分隔的 M／D 格式 */
function parseMofText(text: string, file: number): ParsedInvoice[] {
  const byNo = new Map<string, ParsedInvoice>()
  const out: ParsedInvoice[] = []
  let order = 0
  const lines = text.split(/\r?\n/)
  if (lines.length > MAX_LIST_ITEMS * 4) throw new InvoiceParseError('tooManyItems')
  const ensure = (no: string) => {
    let inv = byNo.get(no)
    if (!inv) {
      inv = { invoiceNo: no, date: '', seller: '', total: null, status: 'valid', lines: [], file, order: order++ }
      byNo.set(no, inv)
      out.push(inv)
    }
    return inv
  }
  for (const raw of lines) {
    const line = raw.trim()
    if (!line) continue
    // 說明列（表頭=M|…、明細=D|…）與其他非資料列一律略過
    if (!/^[MD]\|/.test(line)) continue
    const f = line.split('|')
    // 去掉尾端的空欄位（行尾的「|」）
    while (f.length > 0 && f[f.length - 1].trim() === '') f.pop()
    if (f[0] === 'M') {
      if (f.length < 8) continue
      // M|載具名稱|載具號碼|發票日期|商店統編|商店店名|發票號碼|總金額|發票狀態
      // 載具名稱、載具號碼（f[1]、f[2]）刻意不讀取。店名可能含「|」：從尾端往回取固定欄位
      const hasStatus = f.length >= 9 && !/^-?[\d,.]+$/.test(f[f.length - 1].trim())
      const status = hasStatus ? f[f.length - 1] : ''
      const totalIdx = hasStatus ? f.length - 2 : f.length - 1
      const no = normalizeInvoiceNo(f[totalIdx - 1])
      if (!no) continue
      const inv = ensure(no)
      inv.date = parseInvoiceDate(f[3]) || inv.date
      const tax = toHalfWidth(f[4] ?? '')
      if (/^\d{8}$/.test(tax)) inv.sellerTaxId = tax
      inv.seller = toHalfWidth(f.slice(5, totalIdx - 1).join('|')) || inv.seller
      const total = parseAmount(f[totalIdx])
      if (total !== null) inv.total = total
      if (statusOf(status) === 'voided') inv.status = 'voided'
    } else {
      // D|發票號碼|小計|品項名稱（品名本身可能含「|」，把第 3 欄起合併還原）
      if (f.length < 4) continue
      const no = normalizeInvoiceNo(f[1])
      const amount = parseAmount(f[2])
      if (!no || amount === null) continue
      ensure(no).lines.push({ name: toHalfWidth(f.slice(3).join('|')), amount })
    }
  }
  return out
}

const HEADER_ALIASES = {
  invoiceNo: ['發票號碼', '發票字軌號碼', '發票字軌'],
  date: ['發票日期', '消費日期', '日期', '開立日期'],
  seller: ['商店店名', '賣方名稱', '商店名稱', '店家名稱', '店家', '店名', '商店'],
  sellerTaxId: ['商店統編', '賣方統編', '統一編號', '統編'],
  total: ['總金額', '發票金額', '發票總金額', '金額'],
  status: ['發票狀態', '狀態'],
  item: ['品項名稱', '品名', '明細', '品項', '消費明細'],
  subtotal: ['小計', '單項金額', '品項金額'],
} as const
type HeaderKey = keyof typeof HEADER_ALIASES

/** 格式 B：一般逗號分隔 CSV，依標題列對應欄位，同一張發票的多列明細合併 */
function parseCommaCsv(text: string, file: number): ParsedInvoice[] {
  const rows = parseCsvRows(text)
  const headerIdx = rows.findIndex((r) => r.some((c) => HEADER_ALIASES.invoiceNo.includes(toHalfWidth(c).replace(/\s/g, '') as never)))
  if (headerIdx < 0) throw new InvoiceParseError('unknownFormat')
  const header = rows[headerIdx].map((c) => toHalfWidth(c).replace(/\s/g, ''))
  const col = {} as Record<HeaderKey, number>
  for (const key of Object.keys(HEADER_ALIASES) as HeaderKey[]) {
    col[key] = -1
    for (const alias of HEADER_ALIASES[key]) {
      const i = header.indexOf(alias)
      if (i >= 0 && !Object.values(col).includes(i)) {
        col[key] = i
        break
      }
    }
  }
  const get = (r: string[], k: HeaderKey) => (col[k] >= 0 ? r[col[k]] : undefined)
  const byNo = new Map<string, ParsedInvoice>()
  const out: ParsedInvoice[] = []
  let order = 0
  for (const r of rows.slice(headerIdx + 1)) {
    const no = normalizeInvoiceNo(get(r, 'invoiceNo'))
    if (!no) continue
    let inv = byNo.get(no)
    if (!inv) {
      inv = { invoiceNo: no, date: '', seller: '', total: null, status: 'valid', lines: [], file, order: order++ }
      byNo.set(no, inv)
      out.push(inv)
    }
    inv.date ||= parseInvoiceDate(get(r, 'date'))
    inv.seller ||= toHalfWidth(get(r, 'seller') ?? '')
    const tax = toHalfWidth(get(r, 'sellerTaxId') ?? '')
    if (/^\d{8}$/.test(tax)) inv.sellerTaxId = tax
    if (inv.total === null) inv.total = parseAmount(get(r, 'total'))
    if (statusOf(get(r, 'status')) === 'voided') inv.status = 'voided'
    const name = toHalfWidth(get(r, 'item') ?? '')
    const sub = parseAmount(get(r, 'subtotal'))
    if (name || sub !== null) inv.lines.push({ name, amount: sub ?? 0 })
  }
  // 沒有總金額欄位：以明細小計合計
  for (const inv of out) if (inv.total === null && inv.lines.length > 0) inv.total = inv.lines.reduce((n, l) => n + l.amount, 0)
  return out
}

/** 判斷格式並解析一份檔案的文字 */
export function parseInvoiceText(text: string, file = 0): ParsedInvoice[] {
  const clean = text.replace(/^\uFEFF/, '')
  if (/^[ \t]*M\|/m.test(clean)) return parseMofText(clean, file)
  return parseCommaCsv(clean, file)
}

export interface InvoiceFileInput {
  name: string
  buffer: ArrayBuffer
}

export interface InvoiceFileResult {
  name: string
  invoices: ParsedInvoice[]
  error?: InvoiceParseErrorCode
}

/** 讀取多個檔案：每個檔案各自解碼與解析，壞掉的檔案不影響其他檔案 */
export async function readInvoiceFiles(files: readonly (File | InvoiceFileInput)[]): Promise<InvoiceFileResult[]> {
  const out: InvoiceFileResult[] = []
  for (const [i, f] of files.entries()) {
    const name = f.name
    try {
      const size = 'buffer' in f ? f.buffer.byteLength : f.size
      if (!Number.isFinite(size) || size > MAX_IMPORT_BYTES) throw new InvoiceParseError('tooLarge')
      const buffer = 'buffer' in f ? f.buffer : await f.arrayBuffer()
      out.push({ name, invoices: parseInvoiceText(decodeInvoiceBuffer(buffer), i) })
    } catch (e) {
      out.push({ name, invoices: [], error: e instanceof InvoiceParseError ? e.code : 'unknownFormat' })
    }
  }
  return out
}

// ───────────────────────── 跨檔合併 ─────────────────────────

export interface MergedInvoices {
  invoices: ParsedInvoice[]
  /** 重複出現在多個檔案（或同檔重複）而被合併掉的張數 */
  overlapCount: number
}

/**
 * 以發票號碼跨檔歸戶。同一張發票在多個檔案出現時，只採用其中一個檔案的那組明細（不相加，避免 ×1 變成 ×2）：
 * 優先取狀態為作廢的版本，其次取明細列數較多的，再其次取較後匯入的。任一檔案標記作廢，合併後一律作廢。
 */
export function mergeInvoices(perFile: readonly ParsedInvoice[][]): MergedInvoices {
  const groups = new Map<string, ParsedInvoice[]>()
  let total = 0
  for (const list of perFile)
    for (const inv of list) {
      total++
      const g = groups.get(inv.invoiceNo)
      if (g) g.push(inv)
      else groups.set(inv.invoiceNo, [inv])
    }
  const invoices: ParsedInvoice[] = []
  for (const g of groups.values()) {
    const pick = [...g].sort(
      (a, b) =>
        Number(b.status === 'voided') - Number(a.status === 'voided') ||
        b.lines.length - a.lines.length ||
        b.file - a.file ||
        b.order - a.order,
    )[0]
    const voided = g.some((x) => x.status === 'voided')
    const withDate = g.find((x) => x.date)
    const withSeller = g.find((x) => x.seller)
    const withTotal = g.find((x) => x.total !== null)
    invoices.push({
      ...pick,
      status: voided ? 'voided' : 'valid',
      date: pick.date || withDate?.date || '',
      seller: pick.seller || withSeller?.seller || '',
      total: pick.total ?? withTotal?.total ?? null,
      lines: [...pick.lines],
    })
  }
  invoices.sort((a, b) => a.date.localeCompare(b.date) || a.invoiceNo.localeCompare(b.invoiceNo))
  return { invoices, overlapCount: total - invoices.length }
}

// ───────────────────────── 店名清洗 ─────────────────────────

/** 商店類型：決定預設分類與「無語意品名」時的命名 */
export type StoreKind = 'cvs' | 'supermarket' | 'restaurant' | 'cafe' | 'clothing' | 'home' | 'drug' | 'telecom' | 'transport' | 'fuel' | 'education' | 'leisure' | 'digital' | 'ecommerce' | 'mall' | 'ticket' | 'unknown'

interface ChainRule {
  match: readonly string[]
  name: string
  kind: StoreKind
  /** 另外需要店名或明細命中的關鍵字（例如同名公司只有加油站才算） */
  require?: RegExp
}

/** 台灣常見連鎖的財稅公司名對照（依序比對，先命中先用） */
const CHAINS: readonly ChainRule[] = [
  // 藥妝要放在統一超商前面（統一生活事業＝康是美）
  { match: ['統一生活事業', '康達盛通生活事業'], name: '康是美', kind: 'drug' },
  { match: ['統一超商'], name: '7-ELEVEN', kind: 'cvs' },
  { match: ['全家便利商店'], name: '全家', kind: 'cvs' },
  { match: ['萊爾富國際', '萊爾富'], name: '萊爾富', kind: 'cvs' },
  { match: ['來來超商'], name: 'OK 超商', kind: 'cvs' },
  { match: ['三商家購'], name: '美廉社', kind: 'supermarket' },
  { match: ['全聯實業', '全聯福利中心'], name: '全聯福利中心', kind: 'supermarket' },
  { match: ['家福股份', '家福'], name: '家樂福', kind: 'supermarket' },
  { match: ['台灣楓康超市', '楓康'], name: '楓康超市', kind: 'supermarket' },
  { match: ['金喜美'], name: '喜美超市', kind: 'supermarket' },
  { match: ['日商樂比亞', '樂比亞'], name: 'LOPIA 樂比亞超市', kind: 'supermarket' },
  { match: ['好市多'], name: 'Costco 好市多', kind: 'supermarket' },
  { match: ['大潤發'], name: '大潤發', kind: 'supermarket' },
  { match: ['台灣屈臣氏', '屈臣氏'], name: '屈臣氏', kind: 'drug' },
  { match: ['寶雅國際', '寶雅'], name: '寶雅', kind: 'drug' },
  { match: ['笑笑笑國際'], name: '光南大批發', kind: 'education' },
  { match: ['台灣大創百貨', '大創'], name: 'DAISO 大創', kind: 'home' },
  { match: ['宜家家居'], name: 'IKEA', kind: 'home' },
  { match: ['台灣無印良品', '無印良品'], name: 'MUJI 無印良品', kind: 'home' },
  { match: ['宜得利家居', '宜得利'], name: 'NITORI 宜得利', kind: 'home' },
  { match: ['特力屋'], name: '特力屋', kind: 'home' },
  { match: ['杏一醫療用品', '杏一'], name: '杏一', kind: 'drug' },
  { match: ['大樹醫藥'], name: '大樹藥局', kind: 'drug' },
  { match: ['諾貝兒寶貝'], name: '丁丁藥局', kind: 'drug' },
  { match: ['和德昌'], name: '麥當勞', kind: 'restaurant' },
  { match: ['安心食品服務'], name: '摩斯漢堡', kind: 'restaurant' },
  { match: ['悠旅生活事業', '統一星巴克'], name: '星巴克', kind: 'cafe' },
  { match: ['富利餐飲'], name: '肯德基/必勝客', kind: 'restaurant' },
  { match: ['美食達人'], name: '85度C', kind: 'cafe' },
  { match: ['路易莎職人咖啡', '路易莎'], name: 'Louisa 路易莎', kind: 'cafe' },
  { match: ['咖碼'], name: 'cama café', kind: 'cafe' },
  { match: ['三商餐飲'], name: '三商餐飲', kind: 'restaurant' },
  { match: ['爭鮮'], name: '爭鮮', kind: 'restaurant' },
  { match: ['台灣壽司郎', '壽司郎'], name: '壽司郎', kind: 'restaurant' },
  { match: ['亞洲藏壽司', '藏壽司'], name: '藏壽司', kind: 'restaurant' },
  { match: ['八方雲集'], name: '八方雲集', kind: 'restaurant' },
  { match: ['揚秦國際'], name: '麥味登', kind: 'restaurant' },
  { match: ['台灣優衣庫'], name: 'UNIQLO', kind: 'clothing' },
  { match: ['台灣極優服飾'], name: 'GU', kind: 'clothing' },
  { match: ['主富服裝'], name: 'NET', kind: 'clothing' },
  { match: ['加州椰子國際'], name: 'CACO', kind: 'clothing' },
  { match: ['米格國際', '橘熊科技'], name: 'OB 嚴選', kind: 'clothing' },
  { match: ['斐優國際'], name: 'VERYYOU', kind: 'clothing' },
  { match: ['台灣迪卡儂', '迪卡儂'], name: '迪卡儂', kind: 'leisure' },
  { match: ['富邦媒體科技'], name: 'momo 購物網', kind: 'ecommerce' },
  { match: ['網路家庭國際資訊'], name: 'PChome 24h', kind: 'ecommerce' },
  { match: ['酷澎'], name: 'Coupang 酷澎', kind: 'ecommerce' },
  { match: ['新加坡商蝦皮娛樂電商', '蝦皮娛樂電商'], name: '蝦皮購物', kind: 'ecommerce' },
  { match: ['新創鑫移動科技'], name: 'LINE GO', kind: 'transport' },
  { match: ['台灣連線'], name: 'LINE', kind: 'digital' },
  { match: ['橘子支行動支付'], name: '橘子支付', kind: 'unknown' },
  { match: ['街口電子支付'], name: '街口支付', kind: 'unknown' },
  { match: ['中華電信'], name: '中華電信', kind: 'telecom' },
  { match: ['遠傳電信'], name: '遠傳電信', kind: 'telecom' },
  { match: ['台灣大哥大'], name: '台灣大哥大', kind: 'telecom' },
  { match: ['日月亭'], name: '日月亭停車場', kind: 'transport' },
  { match: ['台灣中油'], name: '台灣中油', kind: 'fuel' },
  { match: ['台亞石油'], name: '台亞加油站', kind: 'fuel' },
  { match: ['福懋興業'], name: '福懋加油站', kind: 'fuel', require: /加油|汽油|柴油/ },
  { match: ['北基國際'], name: '北基加油站', kind: 'fuel', require: /加油|汽油|柴油/ },
  { match: ['全國加油站'], name: '全國加油站', kind: 'fuel' },
  { match: ['台灣高速鐵路', '台灣高鐵'], name: '台灣高鐵', kind: 'transport' },
  { match: ['國營臺灣鐵路', '臺灣鐵路管理局', '台灣鐵路'], name: '台鐵', kind: 'transport' },
]

/** 跨境電商（英文名稱，不分大小寫） */
const FOREIGN: readonly { re: RegExp; name: string; kind: StoreKind }[] = [
  { re: /\bapple\b/i, name: 'Apple', kind: 'digital' },
  { re: /\bgoogle\b/i, name: 'Google', kind: 'digital' },
  { re: /\bnetflix\b/i, name: 'Netflix', kind: 'digital' },
  { re: /\bspotify\b/i, name: 'Spotify', kind: 'digital' },
  { re: /\bopenai\b/i, name: 'OpenAI', kind: 'digital' },
  { re: /\banthropic\b/i, name: 'Anthropic', kind: 'digital' },
  { re: /\bsteam\b|\bvalve\b/i, name: 'Steam', kind: 'digital' },
]

/** 百貨商場財稅名 → 常用名 */
const MALLS: readonly { match: readonly string[]; name: string }[] = [
  { match: ['上品茂'], name: 'JMall 食尚廣場' },
  { match: ['三中東區啦啦寶都', '啦啦寶都'], name: 'LaLaport' },
  { match: ['中友百貨'], name: '中友百貨' },
  { match: ['新光三越'], name: '新光三越' },
  { match: ['遠東巨城', '遠東巨城購物中心'], name: '遠東巨城' },
  { match: ['遠東百貨'], name: '遠東百貨' },
  { match: ['微風'], name: '微風' },
  { match: ['漢神'], name: '漢神' },
  { match: ['環球購物中心'], name: '環球購物中心' },
]

/** 電子票券與金流發行商 */
const TICKET_ISSUERS: readonly { match: string; fallback: string }[] = [
  { match: '新加坡商宜睿智慧', fallback: '宜睿電子票券' },
  { match: '宜睿', fallback: '宜睿電子票券' },
  { match: '連加網路商業', fallback: 'LINE 禮物' },
  { match: '精誠資訊', fallback: '精誠電子票券' },
  { match: '睿鼎數位', fallback: '12CM 電子票券' },
]

/** 品名常見的連鎖品牌關鍵字（電子票券反查用），後面是標準顯示名稱 */
const BRAND_KEYWORDS: readonly [RegExp, string][] = [
  [/星巴克|starbucks/i, '星巴克'],
  [/麥當勞/, '麥當勞'],
  [/摩斯/, '摩斯漢堡'],
  [/肯德基|kfc/i, '肯德基'],
  [/必勝客/, '必勝客'],
  [/7-?ELEVEN|統一超商|7-11/i, '7-ELEVEN'],
  [/全家/, '全家'],
  [/全聯/, '全聯'],
  [/家樂福/, '家樂福'],
  [/屈臣氏/, '屈臣氏'],
  [/康是美/, '康是美'],
  [/寶雅/, '寶雅'],
  [/路易莎|louisa/i, '路易莎'],
  [/cama/i, 'cama café'],
  [/迷客夏/, '迷客夏'],
  [/50嵐/, '50嵐'],
  [/85度C/i, '85度C'],
]

/** 王品集團子品牌（剝除集團前綴後保留） */
const WOWPRIME_PREFIX = /^王品餐飲(股份)?有限公司/
const WOWPRIME_BRANDS = ['青花驕', '石二鍋', '12MINI', '聚', '享鴨', '西堤', '陶板屋', '肉次方', '和牛涮', '原燒', '藝奇', '夏慕尼', '品田牧場', '王品', '尬鍋', '沐越', '瓦城']

/** 開頭的【品牌】或 [品牌] */
const BRACKET_BRAND = /^[【[]([^】\]]{1,20})[】\]]/

/** 一般店家後綴清理 */
export function stripCompanySuffix(name: string): string {
  const out = name
    .replace(/股份有限公司|有限公司/g, ' ')
    .replace(/第[^\s]{1,8}?分公司/g, ' ')
    .replace(/[台臺]灣分公司/g, ' ')
    .replace(/營業所|門市部/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  return out || name
}

export interface CleanedStore {
  store: string
  kind: StoreKind
  /** 清洗後的明細（例如剝除 -91APP金流、專櫃前綴） */
  lines: InvoiceLine[]
}

/** 財稅公司名白話化、電子票券品牌反查、百貨專櫃提煉 */
export function cleanStore(sellerRaw: string, linesRaw: readonly InvoiceLine[]): CleanedStore {
  const seller = toHalfWidth(sellerRaw)
  let lines = linesRaw.map((l) => ({ ...l, name: toHalfWidth(l.name) }))
  const positive = () => lines.filter((l) => l.amount > 0)

  // 91APP 金流：剝掉品名尾端的金流字樣
  if (seller.includes('九易宇軒')) {
    lines = lines.map((l) => ({ ...l, name: l.name.replace(/\s*-?\s*91APP金流$/i, '').trim() || l.name }))
    const brand = positive().map((l) => BRACKET_BRAND.exec(l.name)?.[1]).find(Boolean)
    return { store: brand ? toHalfWidth(brand) : '91APP 網購', kind: 'ecommerce', lines }
  }

  // 電子票券：從正數明細找出真正的品牌
  const issuer = TICKET_ISSUERS.find((x) => seller.includes(x.match))
  if (issuer) {
    let brand: string | undefined
    for (const l of positive()) {
      const b = BRACKET_BRAND.exec(l.name)?.[1]
      if (b) {
        brand = toHalfWidth(b)
        break
      }
    }
    if (!brand)
      for (const l of positive()) {
        const hit = BRAND_KEYWORDS.find(([re]) => re.test(l.name))
        if (hit) {
          brand = hit[1]
          break
        }
      }
    return { store: brand ? `${brand}（電子票券）` : issuer.fallback, kind: 'ticket', lines }
  }

  // 百貨商場與美食街的店中店
  const mall = MALLS.find((m) => m.match.some((x) => seller.includes(x)))
  if (mall) {
    const first = positive()[0]
    const m = first ? /^([^-\s/｜:：]{2,14})[-:：](.+)$/.exec(first.name) : null
    if (m) {
      const counter = m[1]
      lines = lines.map((l) => {
        const mm = /^([^-\s/｜:：]{2,14})[-:：](.+)$/.exec(l.name)
        return mm && mm[1] === counter ? { ...l, name: mm[2].trim() } : l
      })
      return { store: `${mall.name} · ${counter}`, kind: 'mall', lines }
    }
    return { store: mall.name, kind: 'mall', lines }
  }

  // 王品集團：保留子品牌
  if (WOWPRIME_PREFIX.test(seller)) {
    const rest = seller.replace(WOWPRIME_PREFIX, '').trim()
    const brand = WOWPRIME_BRANDS.find((b) => rest.startsWith(b))
    return { store: brand ?? (stripCompanySuffix(rest) || '王品'), kind: 'restaurant', lines }
  }

  const text = `${seller} ${lines.map((l) => l.name).join(' ')}`
  const chain = CHAINS.find((c) => c.match.some((x) => seller.includes(x)) && (!c.require || c.require.test(text)))
  if (chain) return { store: chain.name, kind: chain.kind, lines }
  const foreign = FOREIGN.find((f) => f.re.test(seller))
  if (foreign) return { store: foreign.name, kind: foreign.kind, lines }

  return { store: stripCompanySuffix(seller), kind: guessKindByName(seller), lines }
}

/** 對照表沒有的在地店家：依店名猜商店類型 */
function guessKindByName(name: string): StoreKind {
  if (/加油站/.test(name)) return 'fuel'
  if (/停車|客運|計程車|租車|捷運|交通/.test(name)) return 'transport'
  if (/超市|量販|市場/.test(name)) return 'supermarket'
  if (/便利商店|超商/.test(name)) return 'cvs'
  if (/咖啡|茶|飲料|手搖/.test(name)) return 'cafe'
  if (/餐|食|小吃|麵|飯|便當|早餐|火鍋|燒肉|牛排|壽司|拉麵|烘焙|麵包|甜點|鍋/.test(name)) return 'restaurant'
  if (/服飾|服裝|衣/.test(name)) return 'clothing'
  if (/書局|書店|文具|補習|教育/.test(name)) return 'education'
  if (/影城|電影|健身|運動|遊樂|KTV/i.test(name)) return 'leisure'
  if (/藥局|藥妝|醫療/.test(name)) return 'drug'
  if (/電信/.test(name)) return 'telecom'
  return 'unknown'
}

// ───────────────────────── 明細降噪與命名 ─────────────────────────

/** 0 元雜訊列（優惠、贈品券、運費、餐具、袋子、點數…） */
const ZERO_NOISE = /折|優惠|促銷|贈品券|運費|紙巾|調味包|餐具|塑膠袋|購物袋|點數|載具/
/** 財稅籠統代稱 */
const GENERIC_NAMES: ReadonlySet<string> = new Set(['商品一批', '商品總價', '商品', '一般商品', '超市商品', '服飾', '飲品', '餐飲', '餐飲費', '3C數位及週邊', '數位商品', '生活用品', '百貨商品'])
const isCodeName = (s: string) => /^\d{6,}$/.test(s) || /^(?=.*\d)[A-Z0-9-]{6,}$/.test(s)
const isPriceName = (s: string) => /^(NT\$|\$)?\s?[\d,]+(\.\d+)?\s?元?$/i.test(s)
/** 品名沒有語意：純貨號、純金額或籠統代稱 */
export const isMeaninglessName = (s: string) => !s || isCodeName(s) || isPriceName(s) || GENERIC_NAMES.has(s.replace(/\s/g, ''))
/** 合併計數時比較用的品名 */
const normName = (s: string) => toHalfWidth(s).toLowerCase().replace(/\s/g, '')

const money = (n: number) => `$${Math.abs(Math.round(n)).toLocaleString('en-US')}`
const truncate = (s: string, max: number) => (s.length > max ? `${s.slice(0, max - 1)}…` : s)
/** 拉丁文字結尾的店名後面接中文詞時補一個空白（NET 服飾、喜美超市採買） */
const joinWord = (store: string, word: string) => (/[A-Za-z0-9)]$/.test(store) ? `${store} ${word}` : `${store}${word}`)

export interface InvoiceText {
  title: string
  note: string
  /** 明細合計（含負數折扣）＞總金額時的差額 */
  pointsDiff: number
  /** 有意義的正數品名（給分類推論） */
  names: string[]
}

/** 同品名一正一負完全相抵的成對移除（刷錯重刷、當場退換） */
export function cancelPairs(lines: readonly InvoiceLine[]): InvoiceLine[] {
  const out = [...lines]
  for (let i = 0; i < out.length; i++) {
    const a = out[i]
    if (a.amount <= 0) continue
    const j = out.findIndex((b, k) => k !== i && b.amount === -a.amount && normName(b.name) === normName(a.name))
    if (j >= 0) {
      out.splice(Math.max(i, j), 1)
      out.splice(Math.min(i, j), 1)
      i = -1
    }
  }
  return out
}

/** 依清洗後的明細組出標題與備註 */
export function buildInvoiceText(store: string, kind: StoreKind, lines: readonly InvoiceLine[], total: number): InvoiceText {
  const sum = lines.reduce((n, l) => n + l.amount, 0)
  const kept = cancelPairs(lines)
  const positives = kept.filter((l) => l.amount > 0)
  const negatives = kept.filter((l) => l.amount < 0)
  const zeros = kept.filter((l) => l.amount === 0 && l.name && !ZERO_NOISE.test(l.name))

  // 正數明細依品名合併計數
  const counted = new Map<string, { name: string; count: number }>()
  for (const l of positives) {
    const k = normName(l.name)
    const g = counted.get(k)
    if (g) g.count++
    else counted.set(k, { name: l.name, count: 1 })
  }
  const groups = [...counted.values()]
  const readable = groups.filter((g) => !isMeaninglessName(g.name))
  const codes = [...new Set(positives.map((l) => l.name).filter(isCodeName))]
  const display = (g: { name: string; count: number }) => (g.count > 1 && !/[x×]\s*\d+$/i.test(g.name) ? `${g.name} ×${g.count}` : g.name)

  let title: string
  const names = readable.map((g) => g.name)
  const restNames: string[] = []
  if (readable.length > 0) {
    const items = readable.map(display)
    if (items.length === 1) title = items[0]
    else if (items.length === 2 && items.join('、').length <= 28) title = items.join('、')
    else {
      title = `${items[0]}、${items[1]} 等 ${items.length} 項`
      restNames.push(...items.slice(2))
    }
  } else {
    // 整張都是貨號、金額或籠統代稱：用店名＋語意類別命名
    const generic = groups.map((g) => g.name.replace(/\s/g, '')).join(' ')
    const pieces = positives.length
    let word: string
    if (kind === 'clothing' || /服飾/.test(generic)) word = pieces >= 2 ? `服飾（${pieces} 件）` : '服飾'
    else if (kind === 'digital' || /數位|3C/.test(generic)) word = '數位商品'
    else if (/餐飲|飲品/.test(generic) || kind === 'restaurant' || kind === 'cafe') word = '用餐'
    else if (kind === 'supermarket' || kind === 'cvs' || /超市/.test(generic)) word = '採買'
    else word = '消費'
    title = joinWord(store || '發票', word)
  }

  const noteParts: string[] = []
  if (restNames.length) noteParts.push(restNames.join('、'))
  if (negatives.length) noteParts.push(`折扣：${negatives.map((l) => `${l.name || '折扣'} -${money(l.amount)}`).join('、')}`)
  const pointsDiff = Math.round(sum) > Math.round(total) ? Math.round(sum) - Math.round(total) : 0
  if (pointsDiff > 0) noteParts.push(`點數/折抵 -${money(pointsDiff)}`)
  if (zeros.length) noteParts.push(`兌換：${zeros.map((l) => l.name).join('、')}`)
  if (codes.length) noteParts.push(`貨號：${codes.join('、')}`)

  return { title: truncate(title, MAX_STR.shortText), note: truncate(noteParts.join('；'), MAX_STR.note), pointsDiff, names }
}

// ───────────────────────── 分類推論 ─────────────────────────

const COMPOSITE: ReadonlySet<StoreKind> = new Set(['cvs', 'supermarket', 'drug', 'ecommerce', 'mall', 'ticket', 'unknown'])
const LINE_RULES: readonly [RegExp, ExpenseCategory][] = [
  [/停車|無鉛汽油|汽油|柴油|加油|乘車|車資|車票|高鐵|台鐵|悠遊卡|一卡通/, 'transport'],
  [/鮮乳|牛奶|咖啡|拿鐵|美式|茶|沙拉|便當|麵包|飯糰|零食|餅乾|飲料|果汁|水果|蔬菜|肉|蛋|吐司|三明治|漢堡|泡麵|優格|豆漿|啤酒|甜點|蛋糕|壽司|餐|堡|冰|奶/, 'food'],
  [/衛生紙|洗衣|清潔|牙膏|牙刷|沐浴|洗髮|垃圾袋|電池|面紙|廚房紙巾|洗碗|拖把|燈泡|保鮮/, 'housing'],
  [/內褲|襪|T恤|外套|褲|鞋|上衣|襯衫|洋裝|裙|帽|內衣|背心|毛衣/i, 'clothing'],
  [/書|文具|筆記本|原子筆|課程|講義|教材|字典/, 'education'],
  [/訂閱|貼圖|電影|門票|遊戲|會員|串流|音樂|主題/, 'leisure'],
]
const KIND_CAT: Record<StoreKind, ExpenseCategory> = {
  cvs: 'food',
  supermarket: 'food',
  restaurant: 'food',
  cafe: 'food',
  clothing: 'clothing',
  home: 'housing',
  drug: 'housing',
  telecom: 'housing',
  transport: 'transport',
  fuel: 'transport',
  education: 'education',
  leisure: 'leisure',
  digital: 'leisure',
  ecommerce: 'other',
  mall: 'food',
  ticket: 'food',
  unknown: 'other',
}

/** 複合通路先看品名關鍵字，再看商店預設分類 */
export function inferCategory(kind: StoreKind, lines: readonly InvoiceLine[]): ExpenseCategory {
  if (COMPOSITE.has(kind)) {
    // 依金額由大到小檢查明細，命中第一個規則就採用
    const sorted = lines.filter((l) => l.amount > 0).sort((a, b) => b.amount - a.amount)
    for (const l of sorted) for (const [re, cat] of LINE_RULES) if (re.test(l.name)) return cat
  }
  return KIND_CAT[kind]
}

// ───────────────────────── 匯入計畫 ─────────────────────────

export type CollisionKind = 'same_day_amount' | 'recurring_period' | 'subscription_logged'
/** 碰撞列的處理方式：略過、只補發票號碼到既有紀錄、仍新增一筆 */
export type CollisionAction = 'skip' | 'attach' | 'add'

export interface InvoiceCollision {
  kind: CollisionKind
  existingId: string
  existingTitle: string
}

/** 預覽清單的一列（只放要寫進記帳的欄位，不含載具與統編） */
export interface InvoiceRow {
  invoiceNo: string
  date: string
  store: string
  title: string
  note: string
  amt: number
  cat: ExpenseCategory
  selected: boolean
  /** 歸到本期清單或某一期的歷史封存 */
  target: { kind: 'current' } | { kind: 'archive'; start: string; end: string }
  subscriptionId?: string
  subscriptionName?: string
  zeroAmount: boolean
  collision?: InvoiceCollision
  action?: CollisionAction
}

export interface VoidedExisting {
  invoiceNo: string
  existingId: string
  title: string
  amt: number
  date: string
  /** 在哪一期的歸檔裡；本期清單沒有 */
  archiveStart?: string
  selected: boolean
}

export interface InvoicePlan {
  rows: InvoiceRow[]
  voidedExisting: VoidedExisting[]
  overlapCount: number
  alreadyImportedCount: number
  skippedVoidCount: number
  /** 沒有日期等必要欄位而無法匯入的張數 */
  invalidCount: number
}

export interface PlanContext {
  shopping: readonly Expense[]
  archives: readonly Archive[]
  subscriptions: readonly Subscription[]
  recurring: readonly Recurring[]
  todayISO: string
  cycleStartDay: number
}

interface Located {
  e: Expense
  archiveStart?: string
}
const allExpenses = (ctx: Pick<PlanContext, 'shopping' | 'archives'>): Located[] => [
  ...ctx.shopping.map((e) => ({ e })),
  ...ctx.archives.flatMap((a) => a.expenses.map((e) => ({ e, archiveStart: a.start }))),
]

/** 名稱拆成比對用的關鍵字（英文小寫、去括號） */
function keywords(name: string): string[] {
  const base = toHalfWidth(name).toLowerCase()
  const parts = base.split(/[\s()（）/·,，、|+-]+/).filter((p) => p.length >= 2)
  const extra: string[] = []
  if (/coupang|酷澎/.test(base)) extra.push('coupang', '酷澎')
  return [...new Set([...parts, ...extra])]
}
const hitsAny = (hay: string, words: readonly string[]) => words.some((w) => hay.includes(w))

/** 從解析結果與現有資料建立預覽清單：去重、作廢沖銷、訂閱配對、碰撞偵測、跨帳期分流 */
export function planInvoiceImport(perFile: readonly ParsedInvoice[][], ctx: PlanContext): InvoicePlan {
  const { invoices, overlapCount } = mergeInvoices(perFile)
  const existing = allExpenses(ctx)
  const byInvoiceNo = new Map<string, Located>()
  for (const x of existing) if (x.e.invoiceNo) byInvoiceNo.set(x.e.invoiceNo, x)
  const current = periodOf(ctx.todayISO, ctx.cycleStartDay)
  const activeSubs = ctx.subscriptions.filter((s) => s.status === 'active')
  const liveRecurring = ctx.recurring.filter((r) => !r.done)

  const rows: InvoiceRow[] = []
  const voidedExisting: VoidedExisting[] = []
  let alreadyImportedCount = 0
  let skippedVoidCount = 0
  let invalidCount = 0

  for (const inv of invoices) {
    const found = byInvoiceNo.get(inv.invoiceNo)
    if (inv.status === 'voided') {
      if (found)
        voidedExisting.push({ invoiceNo: inv.invoiceNo, existingId: found.e.id, title: found.e.title, amt: found.e.amt, date: found.e.date, ...(found.archiveStart && { archiveStart: found.archiveStart }), selected: true })
      else skippedVoidCount++
      continue
    }
    if (found) {
      alreadyImportedCount++
      continue
    }
    if (!inv.date) {
      invalidCount++
      continue
    }
    const amt = Math.max(0, Math.round(inv.total ?? inv.lines.reduce((n, l) => n + l.amount, 0)))
    const cleaned = cleanStore(inv.seller, inv.lines)
    const text = buildInvoiceText(cleaned.store, cleaned.kind, cleaned.lines, amt)
    const cat = inferCategory(cleaned.kind, cleaned.lines)
    const period = periodOf(inv.date, ctx.cycleStartDay)
    const target: InvoiceRow['target'] = period.start >= current.start ? { kind: 'current' } : { kind: 'archive', start: period.start, end: period.end }
    const row: InvoiceRow = {
      invoiceNo: inv.invoiceNo,
      date: inv.date,
      store: cleaned.store,
      title: text.title,
      note: text.note,
      amt,
      cat,
      selected: amt > 0,
      target,
      zeroAmount: amt === 0,
    }
    const hay = `${cleaned.store} ${inv.seller} ${cleaned.lines.map((l) => l.name).join(' ')}`.toLowerCase()
    const inPeriod = (d: string) => d >= period.start && d <= period.end
    const candidates = existing.filter((x) => !x.e.invoiceNo)

    // 訂閱自動配對
    const sub = amt > 0 ? activeSubs.find((s) => Math.round(s.amount) === amt && hitsAny(hay, keywords(s.name))) : undefined
    if (sub) {
      const logged = existing.find((x) => x.e.subscriptionId === sub.id && x.e.date && inPeriod(x.e.date))
      if (logged) {
        row.collision = { kind: 'subscription_logged', existingId: logged.e.id, existingTitle: logged.e.title }
      } else {
        row.subscriptionId = sub.id
        row.subscriptionName = sub.name
        if (cat === 'other' || cat === 'food') row.cat = 'leisure'
      }
    }

    // 同日同金額（手動記過的）
    if (!row.collision) {
      const same = candidates.find((x) => x.e.date === inv.date && Math.round(x.e.amt) === amt)
      if (same) row.collision = { kind: 'same_day_amount', existingId: same.e.id, existingTitle: same.e.title }
    }

    // 固定支出同帳期
    if (!row.collision && amt > 0) {
      const templates = liveRecurring.filter((r) => Math.round(r.amount) === amt && (hitsAny(hay, keywords(r.name)) || (cleaned.kind === 'telecom' && /電信|手機|月租|電話/.test(r.name))))
      const telecomWords = cleaned.kind === 'telecom' ? [...keywords(cleaned.store), '電信', '月租', '電話費', '手機'] : []
      const hit = candidates.find((x) => {
        if (!x.e.date || !inPeriod(x.e.date) || Math.round(x.e.amt) !== amt) return false
        const text2 = `${x.e.title} ${x.e.store}`.toLowerCase()
        if (templates.some((r) => x.e.recurringId === r.id || hitsAny(text2, keywords(r.name)) || x.e.cat === r.cat)) return true
        return telecomWords.length > 0 && hitsAny(text2, telecomWords)
      })
      if (hit) row.collision = { kind: 'recurring_period', existingId: hit.e.id, existingTitle: hit.e.title }
    }

    if (row.collision) {
      row.action = 'skip'
      row.selected = false
    }
    rows.push(row)
  }
  return { rows, voidedExisting, overlapCount, alreadyImportedCount, skippedVoidCount, invalidCount }
}

/** 列是否會被匯入（新增一筆或補發票號碼） */
export const rowWillApply = (r: InvoiceRow) => (r.collision ? r.action !== 'skip' && r.action !== undefined : r.selected)
