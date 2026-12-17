import 'fake-indexeddb/auto'
import { afterEach, describe, expect, it, vi } from 'vitest'
// @ts-expect-error 產生腳本是純 JS（.mjs）
import { collect } from '../../scripts/generate-licenses.mjs'
import { shouldPrecacheAsset } from '../../scripts/vite-pwa'
import { escapeDriveQuery } from '../adapters/drive'
import { restoreToken } from '../adapters/googleAuth'
import { createNativeKv } from '../adapters/kv/nativeKv'
import { searchPlaces } from '../adapters/placesSearch'
import { fakeFs } from '../test/fakeCapacitor'
import { mergeAppData } from './appMerge'
import { escapeCsvCell, expensesToCsv } from './csv'
import { buildIcs, parseIcs, personalIcsEvents } from './ics'
import { resolveLicenseText, type LicenseTextsBundle } from './licenses'
import { sanitizeInventory, sanitizePlaces, sanitizeReminders, sanitizeShopping, sanitizeSubscriptions } from './sanitize'
import { emptyAppData } from './schema'
import { coversDay, spanOn } from './span'
import { toggleTaskDone } from './tasks'
import textsBundle from '../licenses/texts.json'

describe('授權全文範本去重壓縮', () => {
  it('展開後的每一份授權條文都與原始檔案逐字完全一致', () => {
    const { rawTexts } = collect() as { rawTexts: Record<string, string> }
    const bundle = textsBundle as LicenseTextsBundle
    for (const [id, expected] of Object.entries(rawTexts)) {
      expect(resolveLicenseText(bundle, id), id).toBe(expected)
    }
  })
})

describe('Service Worker 預快取篩選', () => {
  it('核心頁面與主程式預快取，授權全文、非預設語系與各國假日改按需快取', () => {
    expect(shouldPrecacheAsset('assets/index-abc123.js')).toBe(true)
    expect(shouldPrecacheAsset('assets/TasksPage-abc123.js')).toBe(true)
    expect(shouldPrecacheAsset('assets/texts-iVzeHolE.js')).toBe(false)
    expect(shouldPrecacheAsset('assets/LicensesDialog-ByknLyzp.js')).toBe(false)
    expect(shouldPrecacheAsset('assets/ja-D5JUCZTE.js')).toBe(false)
    expect(shouldPrecacheAsset('assets/TW-CKDeY2n6.js')).toBe(false)
    expect(shouldPrecacheAsset('assets/index-abc123.js.map')).toBe(false)
  })

  it('字體分片不預先下載（中文字體切成數百個小檔，只在畫面用到時才下載並寫入快取）', () => {
    expect(shouldPrecacheAsset('assets/acacia-sans-tw-12-400-AbC123.woff2')).toBe(false)
    expect(shouldPrecacheAsset('assets/noto-sans-tc-0-700-normal-XyZ.woff')).toBe(false)
    expect(shouldPrecacheAsset('assets/lxgw-wenkai-tc-latin-400-normal-Qw.woff2')).toBe(false)
    expect(shouldPrecacheAsset('assets/index-abc123.css')).toBe(true)
  })
})

describe('iOS nativeKv 併發寫入排隊與 Drive 查詢跳脫', () => {
  it('同一時間連續呼叫多次 set 不會因搶用 .tmp 暫存檔而失敗或遺失最後一筆', async () => {
    const fs = fakeFs({ renameOverwrites: false })
    const store = createNativeKv('state', fs.api)
    await Promise.all([
      store.set('acacia-next', 'v1'),
      store.set('acacia-next', 'v2'),
      store.set('acacia-next', 'v3'),
      store.set('acacia-next', 'v4'),
    ])
    expect(await store.get('acacia-next')).toBe('v4')
  })

  it('Drive 查詢字串正確跳脫單引號與反斜線', () => {
    expect(escapeDriveQuery("a'b\\c.json")).toBe("a\\'b\\\\c.json")
  })
})

describe('權杖與地點搜尋安全驗證', () => {
  afterEach(() => {
    sessionStorage.clear()
    vi.restoreAllMocks()
  })

  it('sessionStorage 權杖結構損毀或空白時安全丟棄並回傳 null', () => {
    sessionStorage.setItem('acacia_next_g_token', JSON.stringify({ token: '', expiresAt: Date.now() + 999_999 }))
    expect(restoreToken()).toBeNull()
    expect(sessionStorage.getItem('acacia_next_g_token')).toBeNull()
  })

  it('地點搜尋過濾危險協定網址、超出範圍的座標與過長查詢', async () => {
    expect(await searchPlaces('   ')).toEqual([])
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          places: [
            {
              displayName: { text: '森林咖啡' },
              googleMapsUri: 'javascript:alert(1)',
              rating: 4.8,
              location: { latitude: 25.033, longitude: 121.565 },
            },
            {
              displayName: '座標異常店',
              googleMapsUri: 'https://maps.google.com/?cid=1',
              location: { latitude: 999, longitude: 121 },
            },
          ],
        }),
        { status: 200 },
      ),
    )
    const results = await searchPlaces('咖啡')
    expect(results).toHaveLength(2)
    expect(results[0]?.googleMapsUri).toBeUndefined()
    expect(results[0]?.location).toEqual({ latitude: 25.033, longitude: 121.565 })
    expect(results[1]?.googleMapsUri).toBe('https://maps.google.com/?cid=1')
    expect(results[1]?.location?.latitude).toBeUndefined()
  })
})

describe('本機各清單保守清理（sanitize）', () => {
  it('正常資料維持原陣列參照，損毀數值與座標安全修復', () => {
    const cleanShop = [{ id: '1', title: '牛奶', amt: 65, done: false }]
    expect(sanitizeShopping(cleanShop)).toBe(cleanShop)
    expect(sanitizeShopping([{ id: '1', title: '壞金額', amt: Number.NaN, quantity: -2, done: 'yes' }])[0]).toMatchObject({ amt: 0, done: true })

    expect(sanitizeInventory([{ id: 'i1', stock: -3, minStock: 'bad', cycleDays: Number.NaN, paoMonths: -1 }])[0]).toMatchObject({
      stock: 0,
      minStock: 1,
      cycleDays: 0,
      paoMonths: 0,
    })
    expect(sanitizeSubscriptions([{ id: 's1', amount: 'free' }])[0]).toMatchObject({ amount: 0 })
    expect(sanitizePlaces([{ id: 'p1', lat: 120, lng: 121.5 }])[0]).toEqual({ id: 'p1', lng: 121.5 })
    expect(sanitizeReminders([{ id: 'r1', lat: -95, items: 'not-array', customDays: null }])[0]).toEqual({ id: 'r1', items: [], customDays: [] })
  })
})

describe('重複待辦雙裝置離線同步去重', () => {
  it('兩台裝置離線同時勾選同一筆重複待辦完成時，合併後只保留單一下一期，不產生雙胞胎', () => {
    const base = {
      ...emptyAppData(),
      updatedAt: 100,
      tasks: [{ id: 'weekly-1', title: '倒垃圾', loc: '', date: '2026-12-01', time: '', done: false, recurrence: 'weekly' as const }],
      syncMeta: { base: 100, t: {}, del: {} },
    }
    const aDone = toggleTaskDone(base.tasks, 'weekly-1', '2026-12-01', () => 'next-from-phone')
    const bDone = toggleTaskDone(base.tasks, 'weekly-1', '2026-12-01', () => 'next-from-laptop')

    const deviceA = {
      ...base,
      updatedAt: 200,
      tasks: aDone.tasks,
      syncMeta: { base: 100, t: { 'tasks:weekly-1': 200, 'tasks:next-from-phone': 200 }, del: {} },
    }
    const deviceB = {
      ...base,
      updatedAt: 250,
      tasks: bDone.tasks,
      syncMeta: { base: 100, t: { 'tasks:weekly-1': 250, 'tasks:next-from-laptop': 250 }, del: {} },
    }

    const mergedAB = mergeAppData(deviceA, deviceB, 300)
    const mergedBA = mergeAppData(deviceB, deviceA, 300)
    expect(mergedAB.tasks.filter((t) => !t.done).map((t) => t.id)).toEqual(['next-from-laptop'])
    expect(mergedBA.tasks.filter((t) => !t.done).map((t) => t.id)).toEqual(['next-from-laptop'])
    expect(mergedAB.syncMeta?.del['tasks:next-from-phone']).toBe(300)
  })
})

describe('行事曆重複行程、.ics 匯出入與記帳 CSV 公式防護', () => {
  it('支援每天、每週、每月月底對齊與閏年每年重複行程', () => {
    const monthly = { dateISO: '2027-01-31', start: '10:00', end: '11:00', recurrence: 'monthly' as const }
    expect(coversDay(monthly, '2027-02-28')).toBe(true)
    expect(coversDay(monthly, '2027-02-27')).toBe(false)
    expect(coversDay(monthly, '2027-03-31')).toBe(true)
    expect(spanOn(monthly, '2027-02-28')).toEqual({ pos: 'single', start: '10:00', end: '11:00', allDay: false })

    const leapBirthday = { dateISO: '2024-02-29', start: '', end: '', recurrence: 'yearly' as const }
    expect(coversDay(leapBirthday, '2025-02-28')).toBe(true)
    expect(coversDay(leapBirthday, '2028-02-29')).toBe(true)
  })

  it('.ics 匯出含 RRULE 並可完整匯入還原（含跨日整天、折行與略過已取消行程）', () => {
    const ics = buildIcs(
      personalIcsEvents([
        { id: 'e1', title: '每週讀書會', dateISO: '2026-12-02', start: '19:30', end: '21:00', note: '帶書\n第二行', recurrence: 'weekly' },
        { id: 'e2', title: '三天連假旅行', dateISO: '2026-12-10', endDateISO: '2026-12-12', start: '', end: '', note: '' },
      ]),
      { calendarName: 'ACACIA' },
    )
    expect(ics).toContain('RRULE:FREQ=WEEKLY')
    const withCancelled = ics.replace('END:VCALENDAR', 'BEGIN:VEVENT\r\nDTSTART:20261205T100000\r\nSUMMARY:取消的會議\r\nSTATUS:CANCELLED\r\nEND:VEVENT\r\nEND:VCALENDAR')
    const parsed = parseIcs(withCancelled)
    expect(parsed).toHaveLength(2)
    expect(parsed[0]).toMatchObject({ title: '每週讀書會', dateISO: '2026-12-02', start: '19:30', end: '21:00', note: '帶書\n第二行', recurrence: 'weekly' })
    expect(parsed[1]).toMatchObject({ title: '三天連假旅行', dateISO: '2026-12-10', endDateISO: '2026-12-12', start: '', end: '' })
  })

  it('CSV 匯出加上 UTF-8 BOM 並阻擋試算表公式注入（= + - @）', () => {
    expect(escapeCsvCell('=HYPERLINK("http://evil")')).toBe('\'=HYPERLINK(""http://evil"")"'.startsWith("'") ? '"\'=HYPERLINK(""http://evil"")"' : '')
    expect(escapeCsvCell('+1+1')).toBe("'+1+1")
    expect(escapeCsvCell('@SUM(A1:A2)')).toBe("'@SUM(A1:A2)")
    const csv = expensesToCsv(
      [{ id: '1', title: '=CMD()', amt: 120, store: '全聯', cat: 'food', date: '2026-12-02', time: '18:00', done: true }],
      [],
      'TWD',
      {
        period: '週期',
        date: '日期',
        time: '時間',
        title: '項目',
        category: '分類',
        store: '商店',
        quantity: '數量',
        unitPrice: '單價',
        amount: '總金額',
        currency: '幣別',
        done: '已購買',
        note: '備註',
        categoryLabel: () => '食',
        currentPeriodLabel: '目前清單',
      },
    )
    expect(csv.startsWith('\uFEFF')).toBe(true)
    expect(csv).toContain("'=CMD()")
    expect(csv).toContain('120,TWD,1,')
  })

  it('CSV 匯出遇到批次預先帶入的未來各期款項時，依結算起始日標出各自所屬週期而非一律標為本期', () => {
    const csv = expensesToCsv(
      [
        { id: 'cur', title: '本期電信費', amt: 599, store: '', cat: 'other', date: '2026-12-15', time: '', done: false },
        { id: 'fut', title: '下期電信費', amt: 599, store: '', cat: 'other', date: '2027-01-15', time: '', done: false },
      ],
      [],
      'TWD',
      {
        period: '週期',
        date: '日期',
        time: '時間',
        title: '項目',
        category: '分類',
        store: '商店',
        quantity: '數量',
        unitPrice: '單價',
        amount: '總金額',
        currency: '幣別',
        done: '已購買',
        note: '備註',
        categoryLabel: () => '其他',
        currentPeriodLabel: '本期',
      },
      { todayISO: '2026-12-20', cycleStartDay: 10 },
    )
    expect(csv).toContain('本期,2026-12-15,,本期電信費')
    expect(csv).toContain('2027-01-10~2027-02-09,2027-01-15,,下期電信費')
  })
})
