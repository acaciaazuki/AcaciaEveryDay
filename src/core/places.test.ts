import { describe, expect, it } from 'vitest'
import zhTW from '../i18n/locales/zh-TW.json'
import ja from '../i18n/locales/ja.json'
import en from '../i18n/locales/en.json'
import ko from '../i18n/locales/ko.json'
import fr from '../i18n/locales/fr.json'
import de from '../i18n/locales/de.json'
import { buildPlaceNote, cleanPlaceText, detectPlaceCategory, formatOpeningHours, LEGACY_REVIEW_LABELS, mapsUrl, type PlaceNoteLabels } from './places'

const l: PlaceNoteLabels = {
  closedDays: (d) => `公休：${d}`,
  noClosedDays: '無固定公休',
  noHours: '無資料',
  rating: (r, c) => `評價 ${r}（${c}）`,
  phone: (p) => `電話 ${p}`,
  clinicTip: '帶健保卡',
}

describe('detectPlaceCategory', () => {
  it('依名稱與類型判斷', () => {
    expect(detectPlaceCategory('路易莎咖啡')).toBe('cafe')
    expect(detectPlaceCategory('某某牙醫診所')).toBe('clinic')
    expect(detectPlaceCategory('X', ['park'])).toBe('park')
    expect(detectPlaceCategory('一間店')).toBe('other')
  })
})

describe('formatOpeningHours', () => {
  it('找出公休日', () => {
    expect(formatOpeningHours(['星期一: 休息', '星期二: 10:00–18:00'], l)).toBe('公休：星期一\n星期一: 休息\n星期二: 10:00–18:00')
    expect(formatOpeningHours([], l)).toBe('無資料')
  })
})

describe('buildPlaceNote', () => {
  it('只帶入評價與電話，不再寫入簡介與網友推薦評論', () => {
    const result = { rating: 4.5, userRatingCount: 10, nationalPhoneNumber: '04-2229-7991', editorialSummary: { text: '珍珠奶茶創始店' }, reviews: [{ rating: 5, text: { text: '好喝' } }] }
    for (const cat of ['cafe', 'park'] as const) {
      const note = buildPlaceNote(result, cat, l)
      expect(note).toBe('評價 4.5（10）\n電話 04-2229-7991')
      expect(note).not.toContain('珍珠奶茶創始店')
      expect(note).not.toContain('好喝')
    }
  })
  it('診所帶入提醒', () => {
    expect(buildPlaceNote({ nationalPhoneNumber: '02-1234' }, 'clinic', l)).toBe('電話 02-1234\n帶健保卡')
  })
})

describe('mapsUrl', () => {
  it('沒有網址時用名稱搜尋', () => {
    expect(mapsUrl({ name: '春水堂', address: '台中' })).toBe('https://www.google.com/maps/search/?api=1&query=%E6%98%A5%E6%B0%B4%E5%A0%82%20%E5%8F%B0%E4%B8%AD')
  })
})

describe('cleanPlaceText（舊卡片顯示前整理）', () => {
  // 原始碼不放 Emoji：用碼位組出舊版資料裡的圖示
  const e = (...cps: number[]) => String.fromCodePoint(...cps)
  const STAR = e(0x2b50)
  const PHONE = e(0x1f4de)
  const INFO = e(0x2139, 0xfe0f)
  const YUM = e(0x1f60b)
  const HOSPITAL = e(0x1f3e5)
  const NO = e(0x1f6ab)
  const CHECK = e(0x2705)

  it('拿掉網友推薦段落，保留 Google 評價、聯絡電話與簡介', () => {
    const note = ['Google 評價：4.5 顆星（428 則評論）', '聯絡電話：05 536 2505', '網友推薦：', '「芋頭真的有特色，手工製作的Q彈口感」', '「豆花入口即化…」'].join('\n')
    expect(cleanPlaceText(note)).toBe('Google 評價：4.5 顆星（428 則評論）\n聯絡電話：05 536 2505')
  })

  it('舊版 Emoji 格式：去掉開頭圖示、拿掉推薦段落，使用者自己寫的備註原樣保留', () => {
    const note = [
      `${STAR} Google 評價：3.5 顆星（2877 則評論）`,
      `${PHONE} 聯絡電話：04 2359 2525`,
      `${HOSPITAL} 看診提醒：請攜帶健保卡，建議先查看上方門診與休診時間。`,
      `${INFO} 簡介：老字號豆花`,
      `${YUM} 網友推薦：`,
      `「好吃${STAR}${STAR}」`,
      '自己的筆記：週末要排隊',
    ].join('\n')
    expect(cleanPlaceText(note)).toBe(
      ['Google 評價：3.5 顆星（2877 則評論）', '聯絡電話：04 2359 2525', '看診提醒：請攜帶健保卡，建議先查看上方門診與休診時間。', '簡介：老字號豆花', '自己的筆記：週末要排隊'].join('\n'),
    )
  })

  it('營業時間開頭的公休圖示也一起去掉，時段不動', () => {
    expect(cleanPlaceText(`${NO} 公休時間：星期日\n星期一: 11:00–14:00`)).toBe('公休時間：星期日\n星期一: 11:00–14:00')
    expect(cleanPlaceText(`${CHECK} 公休時間：無固定公休（每日營業）`)).toBe('公休時間：無固定公休（每日營業）')
  })

  it('不是「標籤：內容」格式的 Emoji 開頭、以及推薦段落以外的「」文字都保留', () => {
    expect(cleanPlaceText(`${STAR} 超喜歡這家`)).toBe(`${STAR} 超喜歡這家`)
    expect(cleanPlaceText('朋友說「必點蛋餅」')).toBe('朋友說「必點蛋餅」')
    expect(cleanPlaceText('「自己記的引號句子」')).toBe('「自己記的引號句子」')
  })

  it('其他語言的網友推薦段落也會拿掉', () => {
    expect(cleanPlaceText('Google rating: 4.2 (88 reviews)\nFrom reviews:\n「Great coffee」')).toBe('Google rating: 4.2 (88 reviews)')
    expect(cleanPlaceText('Note Google : 4,2\nD’après les avis :\n「Très bon」')).toBe('Note Google : 4,2')
    expect(cleanPlaceText(`${YUM} 口コミより：\n「おいしい」\n電話：03-1234`)).toBe('電話：03-1234')
  })

  it('舊版網友推薦標題涵蓋六種語言曾經用過的文字', () => {
    // 新版已移除 places.note.reviews；這裡固定舊版六語文字，避免日後改動清單時漏掉
    for (const locale of [zhTW, ja, en, ko, fr, de]) expect((locale.places.note as Record<string, string>).reviews).toBeUndefined()
    expect(LEGACY_REVIEW_LABELS).toEqual(['網友推薦', '口コミより', 'From reviews', '방문자 추천', 'D’après les avis', 'Aus Bewertungen'])
  })
})
