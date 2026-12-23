import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { useAppStore } from '../store/useAppStore'
import {
  buildInvoiceText,
  cancelPairs,
  cleanStore,
  decodeInvoiceBuffer,
  mergeInvoices,
  normalizeInvoiceNo,
  parseInvoiceDate,
  parseInvoiceText,
  planInvoiceImport,
  readInvoiceFiles,
  rowWillApply,
  type PlanContext,
} from './einvoice'
import { applyInvoiceImport, revertInvoiceImport } from './einvoiceApply'
import { sanitizeArchives, sanitizeShopping } from './sanitize'
import { expenseSchema, emptyAppData, type Archive, type Expense, type Recurring, type Subscription } from './schema'
import { searchAll } from './search'

// 全部使用完全匿名的合成資料：假載具 /TEST001、假統編 00000000、假發票號碼

const HEAD = '表頭=M|載具名稱|載具號碼|發票日期|商店統編|商店店名|發票號碼|總金額|發票狀態|\n明細=D|發票號碼|小計|品項名稱|\n'
const M = (date: string, seller: string, no: string, total: number, status = '開立') => `M|手機條碼|/TEST001|${date}|00000000|${seller}|${no}|${total}|${status}|\n`
const D = (no: string, amount: number, name: string) => `D|${no}|${amount}|${name}|\n`
const utf8 = (s: string, bom = false) => {
  const body = new TextEncoder().encode(s)
  if (!bom) return body.buffer
  const out = new Uint8Array(body.length + 3)
  out.set([0xef, 0xbb, 0xbf])
  out.set(body, 3)
  return out.buffer
}

const TODAY = '2026-12-20'
const ctx = (over: Partial<PlanContext> = {}): PlanContext => ({ shopping: [], archives: [], subscriptions: [], recurring: [], todayISO: TODAY, cycleStartDay: 10, ...over })
const exp = (over: Partial<Expense>): Expense => ({ id: 'e1', title: '測試', amt: 0, store: '', cat: 'other', date: '', time: '', done: true, ...over })
const ids = () => {
  let n = 0
  return () => `new-${++n}`
}

describe('電子發票：基本欄位', () => {
  it('發票號碼去空白、連字號並轉大寫，格式不對回傳 undefined', () => {
    expect(normalizeInvoiceNo('ab-1234 5678')).toBe('AB12345678')
    expect(normalizeInvoiceNo('A112345678')).toBeUndefined()
    expect(normalizeInvoiceNo(undefined)).toBeUndefined()
  })

  it('日期支援 YYYYMMDD、斜線、民國年，不存在的日期回傳空字串', () => {
    expect(parseInvoiceDate('20261205')).toBe('2026-12-05')
    expect(parseInvoiceDate('2026/1/5')).toBe('2026-01-05')
    expect(parseInvoiceDate('115/01/05')).toBe('2026-01-05')
    expect(parseInvoiceDate('20260230')).toBe('')
  })
})

describe('電子發票：編碼偵測與兩種格式', () => {
  it('UTF-8（含 BOM）直接解碼並去掉 BOM', () => {
    const text = decodeInvoiceBuffer(utf8(HEAD + M('20261205', '測試小吃店', 'AB12345678', 120), true))
    expect(text.startsWith('表頭')).toBe(true)
  })

  it('UTF-8 解碼失敗時退回 Big5', () => {
    // 「M|手機條碼|/TEST001|20251120|00000000|測試小吃店|CD12345678|120|開立|」與一列明細「牛肉麵」的 Big5 位元組
    const big5 = new Uint8Array([
      77, 124, 164, 226, 190, 247, 177, 248, 189, 88, 124, 47, 84, 69, 83, 84, 48, 48, 49, 124, 50, 48, 50, 53, 49, 49, 50, 48, 124, 48, 48, 48, 48, 48, 48, 48, 48, 124, 180, 250, 184, 213, 164, 112, 166, 89, 169, 177, 124, 67,
      68, 49, 50, 51, 52, 53, 54, 55, 56, 124, 49, 50, 48, 124, 182, 125, 165, 223, 124, 10, 68, 124, 67, 68, 49, 50, 51, 52, 53, 54, 55, 56, 124, 49, 50, 48, 124, 164, 251, 166, 215, 196, 209, 124, 10,
    ])
    const [inv] = parseInvoiceText(decodeInvoiceBuffer(big5.buffer))
    expect(inv).toMatchObject({ invoiceNo: 'CD12345678', date: '2025-11-20', seller: '測試小吃店', total: 120, status: 'valid' })
    expect(inv.lines).toEqual([{ name: '牛肉麵', amount: 120 }])
  })

  it('財政部 M／D 格式：略過說明列、品名含「|」時合併還原、負數小計保留', () => {
    const text = HEAD + M('20261205', '測試商店', 'AB-12345678', 95) + D('AB12345678', 100, '甲|乙組合') + D('AB12345678', -5, '折價')
    const [inv] = parseInvoiceText(text)
    expect(inv.invoiceNo).toBe('AB12345678')
    expect(inv.lines).toEqual([
      { name: '甲|乙組合', amount: 100 },
      { name: '折價', amount: -5 },
    ])
    // 載具號碼不會出現在解析結果裡
    expect(JSON.stringify(inv)).not.toContain('TEST001')
  })

  it('一般逗號 CSV：雙引號跳脫、依標題列對應欄位、同張發票多列明細合併', () => {
    const csv = '發票號碼,發票日期,商店店名,總金額,發票狀態,品項名稱,小計\n' + 'EF12345678,2026/12/11,"測試, 商行",150,開立,"他說""好""的蛋糕",100\n' + 'EF12345678,2026/12/11,"測試, 商行",150,開立,紅茶,50\n'
    const [inv] = parseInvoiceText(csv)
    expect(inv).toMatchObject({ invoiceNo: 'EF12345678', date: '2026-12-11', seller: '測試, 商行', total: 150 })
    expect(inv.lines.map((l) => l.name)).toEqual(['他說"好"的蛋糕', '紅茶'])
  })

  it('readInvoiceFiles 逐檔解析，認不出的檔案只標記錯誤', async () => {
    const r = await readInvoiceFiles([
      { name: 'a.csv', buffer: utf8(HEAD + M('20261205', '測試商店', 'AB12345678', 10) + D('AB12345678', 10, '筆')) },
      { name: 'b.csv', buffer: utf8('隨便,欄位\n1,2\n') },
    ])
    expect(r[0].invoices).toHaveLength(1)
    expect(r[1]).toMatchObject({ invoices: [], error: 'unknownFormat' })
  })
})

describe('電子發票：跨檔去重與作廢', () => {
  const monthly = HEAD + M('20261205', '測試商店', 'AB12345678', 60) + D('AB12345678', 60, '便當') + M('20261206', '測試商店', 'AB12345679', 30) + D('AB12345679', 30, '紅茶')
  const bimonthly = HEAD + M('20261205', '測試商店', 'AB12345678', 60, '作廢') + D('AB12345678', 60, '便當') + M('20261206', '測試商店', 'AB12345679', 30) + D('AB12345679', 30, '紅茶')

  it('重疊檔案的明細不會相加，數量維持 ×1', () => {
    const { invoices, overlapCount } = mergeInvoices([parseInvoiceText(monthly, 0), parseInvoiceText(monthly, 1)])
    expect(overlapCount).toBe(2)
    expect(invoices.find((x) => x.invoiceNo === 'AB12345679')!.lines).toHaveLength(1)
  })

  it('單月檔開立＋雙月檔作廢：作廢勝出，記帳簿已有時列入待沖銷', () => {
    const plan = planInvoiceImport([parseInvoiceText(monthly, 0), parseInvoiceText(bimonthly, 1)], ctx({ shopping: [exp({ id: 'old', invoiceNo: 'AB12345678', amt: 60, date: '2026-12-05' })] }))
    expect(plan.voidedExisting).toEqual([expect.objectContaining({ invoiceNo: 'AB12345678', existingId: 'old', selected: true })])
    expect(plan.rows.map((r) => r.invoiceNo)).toEqual(['AB12345679'])
    expect(plan.rows[0].title).toBe('紅茶')
  })

  it('作廢但記帳簿沒有：直接略過；已匯入過的有效發票：略過（重複上傳冪等）', () => {
    const plan = planInvoiceImport([parseInvoiceText(bimonthly)], ctx({ archives: [{ start: '2026-11-10', end: '2026-12-09', archivedAt: 0, expenses: [exp({ id: 'x', invoiceNo: 'AB12345679' })] }] }))
    expect(plan.skippedVoidCount).toBe(1)
    expect(plan.alreadyImportedCount).toBe(1)
    expect(plan.rows).toHaveLength(0)
  })
})

describe('電子發票：店名清洗', () => {
  it('財稅公司名白話化與一般後綴清理', () => {
    expect(cleanStore('統一超商股份有限公司台北測試門市', []).store).toBe('7-ELEVEN')
    expect(cleanStore('統一生活事業股份有限公司', []).store).toBe('康是美')
    expect(cleanStore('ＡＢＣ　小吃店股份有限公司第一分公司', []).store).toBe('ABC 小吃店')
    expect(cleanStore('福懋興業股份有限公司', [{ name: '95無鉛汽油', amount: 500 }]).store).toBe('福懋加油站')
    expect(cleanStore('福懋興業股份有限公司', [{ name: '毛巾', amount: 100 }]).store).toBe('福懋興業')
    expect(cleanStore('王品餐飲股份有限公司青花驕台中公益店', []).store).toBe('青花驕')
  })

  it('百貨專櫃：上品茂＋「左阜右邑-餐飲費」→ JMall 食尚廣場 · 左阜右邑，品名留後半段', () => {
    const r = cleanStore('上品茂股份有限公司', [{ name: '左阜右邑-餐飲費', amount: 280 }])
    expect(r.store).toBe('JMall 食尚廣場 · 左阜右邑')
    expect(r.lines[0].name).toBe('餐飲費')
  })

  it('電子票券反查品牌：括號品牌、常見品牌關鍵字、無法提煉時的預設名', () => {
    expect(cleanStore('新加坡商宜睿智慧股份有限公司台灣分公司', [{ name: '【多那之咖啡】拿鐵兌換券', amount: 90 }]).store).toBe('多那之咖啡（電子票券）')
    expect(cleanStore('精誠資訊股份有限公司', [{ name: '星巴克中杯美式', amount: 85 }]).store).toBe('星巴克（電子票券）')
    expect(cleanStore('連加網路商業股份有限公司', [{ name: '禮物卡', amount: 300 }]).store).toBe('LINE 禮物')
    expect(cleanStore('睿鼎數位股份有限公司', [{ name: '電子票', amount: 100 }]).store).toBe('12CM 電子票券')
  })

  it('91APP 金流：剝掉品名尾端的金流字樣並提煉品牌', () => {
    const r = cleanStore('九易宇軒股份有限公司', [{ name: '【測試品牌】帆布包-91APP金流', amount: 590 }])
    expect(r.store).toBe('測試品牌')
    expect(r.lines[0].name).toBe('【測試品牌】帆布包')
    expect(cleanStore('九易宇軒股份有限公司', [{ name: '帆布包91APP金流', amount: 590 }]).store).toBe('91APP 網購')
  })
})

describe('電子發票：明細降噪與命名', () => {
  it('同品名一正一負對消，其餘依品名合併計數', () => {
    expect(cancelPairs([{ name: '拿鐵', amount: 60 }, { name: '拿鐵', amount: -60 }, { name: '拿鐵', amount: 60 }])).toEqual([{ name: '拿鐵', amount: 60 }])
    const t = buildInvoiceText('7-ELEVEN', 'cvs', [{ name: '鮮乳', amount: 45 }, { name: '鮮乳', amount: 45 }, { name: '鮮食促', amount: -5 }, { name: '塑膠袋', amount: 0 }], 85)
    expect(t.title).toBe('鮮乳 ×2')
    expect(t.note).toBe('折扣：鮮食促 -$5')
  })

  it('0 元兌換品保留在備註，明細合計大於總金額時附上點數折抵差額', () => {
    const t = buildInvoiceText('摩斯漢堡', 'restaurant', [{ name: '大冰奶', amount: 60 }, { name: '2023摩斯豬排堡', amount: 0 }, { name: '紙巾', amount: 0 }], 40)
    expect(t.title).toBe('大冰奶')
    expect(t.note).toBe('點數/折抵 -$20；兌換：2023摩斯豬排堡')
  })

  it('三項以上顯示「等 N 項」，第三項以後放進備註', () => {
    const t = buildInvoiceText('測試', 'unknown', [{ name: '甲', amount: 1 }, { name: '乙', amount: 1 }, { name: '丙', amount: 1 }], 3)
    expect(t.title).toBe('甲、乙 等 3 項')
    expect(t.note).toBe('丙')
  })

  it('純貨號、純金額與籠統品名改用店名命名，貨號移到備註', () => {
    const net = cleanStore('主富服裝股份有限公司', [{ name: '3048890004', amount: 590 }, { name: '3142510102', amount: 390 }])
    const a = buildInvoiceText(net.store, net.kind, net.lines, 980)
    expect(a.title).toBe('NET 服飾（2 件）')
    expect(a.note).toBe('貨號：3048890004、3142510102')
    const line = cleanStore('台灣連線股份有限公司', [{ name: 'NT$690', amount: 690 }])
    expect(buildInvoiceText(line.store, line.kind, line.lines, 690).title).toBe('LINE 數位商品')
    const kimi = cleanStore('金喜美股份有限公司', [{ name: '商品一批', amount: 300 }])
    expect(buildInvoiceText(kimi.store, kimi.kind, kimi.lines, 300).title).toBe('喜美超市採買')
    expect(buildInvoiceText('UNIQLO', 'clothing', [{ name: '服飾', amount: 790 }], 790).title).toBe('UNIQLO 服飾')
  })

  it('同時有可讀品名與籠統品名時，標題用可讀品名', () => {
    expect(buildInvoiceText('測試', 'unknown', [{ name: '商品', amount: 10 }, { name: '牙刷', amount: 50 }], 60).title).toBe('牙刷')
  })
})

describe('電子發票：分類、訂閱與碰撞', () => {
  const file = (body: string) => [parseInvoiceText(HEAD + body)]

  it('複合通路先看品名，其他依商店預設分類', () => {
    const plan = planInvoiceImport(
      file(
        M('20261211', '統一超商股份有限公司', 'AA00000001', 89) +
          D('AA00000001', 89, '衛生紙') +
          M('20261212', '台灣優衣庫有限公司', 'AA00000002', 590) +
          D('AA00000002', 590, '服飾') +
          M('20261213', '新創鑫移動科技股份有限公司', 'AA00000003', 210) +
          D('AA00000003', 210, '車資'),
      ),
      ctx(),
    )
    expect(plan.rows.map((r) => r.cat)).toEqual(['housing', 'clothing', 'transport'])
  })

  it('訂閱自動綁定；本期已記過的標記碰撞並預設不勾選', () => {
    const sub: Subscription = { id: 's1', name: 'Coupang WOW', plan: '', cat: 'life', cycle: 'monthly', amount: 59, currency: 'TWD', nextDate: '2027-01-15', payment: '', status: 'active', note: '' }
    const body = M('20261215', '酷澎有限公司', 'BB00000001', 59) + D('BB00000001', 59, 'WOW 會員訂閱服務月費')
    const fresh = planInvoiceImport(file(body), ctx({ subscriptions: [sub] }))
    expect(fresh.rows[0]).toMatchObject({ subscriptionId: 's1', subscriptionName: 'Coupang WOW', selected: true })
    const logged = planInvoiceImport(file(body), ctx({ subscriptions: [sub], shopping: [exp({ id: 'paid', subscriptionId: 's1', date: '2026-12-15', amt: 59, title: 'Coupang WOW' })] }))
    expect(logged.rows[0]).toMatchObject({ selected: false, action: 'skip', collision: { kind: 'subscription_logged', existingId: 'paid' } })
    expect(logged.rows[0].subscriptionId).toBeUndefined()
  })

  it('同日同金額與固定支出同帳期的碰撞預設不勾選', () => {
    const rec: Recurring = { id: 'r1', name: '中華電信月租', cat: 'housing', amount: 599, currency: 'TWD', day: 10, freq: 'monthly', note: '', batchMonths: 1, done: false }
    const plan = planInvoiceImport(
      file(M('20261218', '測試早餐店', 'CC00000001', 75) + D('CC00000001', 75, '蛋餅') + M('20261219', '中華電信股份有限公司', 'CC00000002', 599) + D('CC00000002', 599, '月租費')),
      ctx({ recurring: [rec], shopping: [exp({ id: 'm1', title: '早餐', date: '2026-12-18', amt: 75 }), exp({ id: 'm2', title: '中華電信月租', date: '2026-12-12', amt: 599, recurringId: 'r1' })] }),
    )
    expect(plan.rows.map((r) => [r.collision?.kind, r.collision?.existingId, r.selected])).toEqual([
      ['same_day_amount', 'm1', false],
      ['recurring_period', 'm2', false],
    ])
    expect(plan.rows.filter(rowWillApply)).toHaveLength(0)
  })

  it('0 元發票標註並預設不勾選', () => {
    const plan = planInvoiceImport(file(M('20261218', '摩斯漢堡', 'CC00000003', 0) + D('CC00000003', 0, '2023摩斯豬排堡')), ctx())
    expect(plan.rows[0]).toMatchObject({ zeroAmount: true, selected: false })
  })
})

describe('電子發票：跨帳期分流與復原', () => {
  const text =
    HEAD +
    M('20261215', '測試小吃店', 'DD00000001', 100) +
    D('DD00000001', 100, '牛肉麵') +
    M('20251103', '測試小吃店', 'DD00000002', 80) +
    D('DD00000002', 80, '餛飩麵') +
    M('20251105', '測試小吃店', 'DD00000003', 50) +
    D('DD00000003', 50, '燙青菜')

  it('本期寫入 shopping，跨年度的歷史發票歸入對應封存期別（不重複建立），並可完整復原', () => {
    const archives: Archive[] = [{ start: '2025-10-10', end: '2025-11-09', archivedAt: 1, expenses: [exp({ id: 'keep', date: '2025-10-20', amt: 10 })] }]
    const shopping = [exp({ id: 'void-me', invoiceNo: 'ZZ00000001', date: '2026-12-11', amt: 30 })]
    const plan = planInvoiceImport([parseInvoiceText(text)], ctx({ shopping, archives }))
    expect(plan.rows.map((r) => (r.target.kind === 'current' ? 'current' : r.target.start))).toEqual(['2025-10-10', '2025-10-10', 'current'])
    const add = plan.rows.map((r) => ({ invoiceNo: r.invoiceNo, date: r.date, title: r.title, store: r.store, amt: r.amt, cat: r.cat }))
    const r = applyInvoiceImport(shopping, archives, { add, attach: [], voids: [{ existingId: 'void-me' }], payment: '信用卡' }, { todayISO: TODAY, cycleStartDay: 10, now: 2, newId: ids() })
    expect(r.summary).toEqual({ added: 3, current: 1, archived: 2, attached: 0, voided: 1 })
    expect(r.shopping.map((e) => e.invoiceNo)).toEqual(['DD00000001'])
    expect(r.archives).toHaveLength(1)
    expect(r.archives[0].expenses.map((e) => e.id)).toEqual(['keep', 'new-1', 'new-2'])
    expect(r.archives[0].archivedAt).toBe(1)
    for (const e of [...r.shopping, ...r.archives[0].expenses.slice(1)]) {
      expect(e).toMatchObject({ done: true, payment: '信用卡', currency: 'TWD' })
      expect(expenseSchema.safeParse(e).success).toBe(true)
      // 輸出的記帳不含載具號碼與統編
      expect(JSON.stringify(e)).not.toMatch(/TEST001|00000000/)
    }
    const back = revertInvoiceImport(r.shopping, r.archives, r.undo)
    expect(back.shopping).toEqual(shopping)
    expect(back.archives).toEqual(archives)
  })

  it('沒有那一期的歸檔時自動建立，復原後移除；補發票號碼的紀錄復原後恢復原狀', () => {
    const shopping = [exp({ id: 'manual', title: '早餐', date: '2026-12-18', amt: 75 })]
    const r = applyInvoiceImport(
      shopping,
      [],
      { add: [{ invoiceNo: 'EE00000001', date: '2024-02-01', title: '舊發票', store: '測試', amt: 10, cat: 'food' }], attach: [{ invoiceNo: 'EE00000002', existingId: 'manual' }], voids: [] },
      { todayISO: TODAY, cycleStartDay: 10, now: 5, newId: ids() },
    )
    expect(r.archives).toEqual([{ start: '2024-01-10', end: '2024-02-09', archivedAt: 5, expenses: [expect.objectContaining({ invoiceNo: 'EE00000001' })] }])
    expect(r.shopping[0].invoiceNo).toBe('EE00000002')
    const back = revertInvoiceImport(r.shopping, r.archives, r.undo)
    expect(back).toEqual({ shopping, archives: [] })
  })
})

describe('store：importInvoices', () => {
  beforeEach(() => useAppStore.setState(emptyAppData()))

  it('一次原子寫入並回傳 undo，undo 後還原到匯入前', () => {
    const r = useAppStore.getState().importInvoices({ add: [{ invoiceNo: 'FF00000001', date: '2026-12-15', title: '便當', store: '測試', amt: 90, cat: 'food' }], attach: [], voids: [] }, TODAY)
    expect(r).toMatchObject({ added: 1, current: 1, archived: 0 })
    expect(useAppStore.getState().shopping).toHaveLength(1)
    expect(useAppStore.getState().syncMeta?.t[`shopping:${useAppStore.getState().shopping[0].id}`]).toBeTypeOf('number')
    r.undo()
    expect(useAppStore.getState().shopping).toHaveLength(0)
  })
})

describe('發票號碼的清理與搜尋', () => {
  it('sanitizeShopping 正規化合法號碼、移除不合法號碼；歸檔內也會處理', () => {
    const [a, b] = sanitizeShopping([exp({ id: 'a', invoiceNo: ' ab12345678 ' }), exp({ id: 'b', invoiceNo: 'bad' })]) as Expense[]
    expect(a.invoiceNo).toBe('AB12345678')
    expect('invoiceNo' in b).toBe(false)
    const [arch] = sanitizeArchives([{ start: '2026-11-10', end: '2026-12-09', archivedAt: 0, expenses: [exp({ invoiceNo: 'xx' })] }]) as Archive[]
    expect('invoiceNo' in arch.expenses[0]).toBe(false)
    expect(expenseSchema.parse(exp({ invoiceNo: 'nope' })).invoiceNo).toBeUndefined()
  })

  it('全域搜尋可以用發票號碼找到本期與歸檔的記帳', () => {
    const data = {
      events: [],
      tasks: [],
      shopping: [exp({ id: 's', title: '便當', invoiceNo: 'GH12345678', date: '2026-12-15' })],
      archives: [{ start: '2025-10-10', end: '2025-11-09', archivedAt: 0, expenses: [exp({ id: 'a', title: '紅茶', invoiceNo: 'GH12345679', date: '2025-10-15' })] }],
      places: [],
      subscriptions: [],
      inventory: [],
      recurring: [],
    }
    const fmt = { money: (n: number) => String(n), expenseCat: () => '', placeCat: () => '', subCat: () => '', invCat: () => '' }
    const hits = searchAll(data as never, 'gh1234567', 'shopping', fmt as never)
    expect(hits.map((h) => h.id).sort()).toEqual(['a', 's'])
    expect(hits[0].snippet?.field).toBe('invoice')
  })
})
