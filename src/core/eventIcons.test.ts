import { describe, expect, it } from 'vitest'
import { detectEventIcon, eventIconOf, EVENT_ICON_KEYS, EVENT_ICON_NONE, ICON_BG, pickIconCandidates, resolveEventIcon, suggestEventIcons, type EventIconKey } from './eventIcons'
import { migrate } from './migrate'
import { emptyAppData } from './schema'

describe('detectEventIcon', () => {
  it.each([
    ['起床 運動前先喝水', 'wake'],
    ['早起', 'wake'],
    ['睡覺', 'sleep'],
    ['Bedtime', 'sleep'],
    ['上課：資料結構', 'study'],
    ['讀書會', 'study'],
    ['圖書館念書', 'study'],
    ['Reading', 'study'],
    ['考試', 'study'],
    ['夏威夷度假', 'vacation'],
    ['京都旅行', 'vacation'],
    ['Beach trip', 'vacation'],
    ['搭高鐵回台南', 'car'],
    ['新幹線', 'car'],
    ['Take the train', 'car'],
    ['去機場', 'flight'],
    ['フライト', 'flight'],
    ['Flight to Tokyo', 'flight'],
    ['勉強', 'study'],
    ['週會 開會', 'work'],
    ['Team meeting', 'work'],
    ['仕事', 'work'],
    ['午休', 'sleep'],
    ['Coffee break', 'cafe'],
    ['吃飯', 'meal'],
    ['週末聚餐', 'meal'],
    ['ランチ', 'meal'],
    ['逛百貨公司', 'shopping'],
    ['Grocery shopping', 'shopping'],
    ['健身房', 'exercise'],
    ['散歩', 'exercise'],
    ['慢跑', 'exercise'],
    ['河濱跑步', 'exercise'],
    ['飯後散步', 'exercise'],
    ['公園健走', 'exercise'],
    ['晨跑 5K', 'exercise'],
    ['ジョギング', 'exercise'],
    ['Morning jog', 'exercise'],
    ['看診', 'health'],
    ['Dentist', 'health'],
    ['美容院', 'grooming'],
    ['繳房租', 'finance'],
    ['整理思緒', 'default'],
    ['', 'default'],
  ])('%s → %s', (title, icon) => expect(detectEventIcon(title)).toBe(icon))

  it('同時命中時照優先順序，英文用整個字比對', () => {
    expect(detectEventIcon('午餐會議')).toBe('meal')
    expect(detectEventIcon('Workout')).toBe('exercise')
    expect(detectEventIcon('Team brunch')).toBe('meal')
    expect(detectEventIcon('Breakfast')).toBe('meal')
    expect(detectEventIcon('Ballroom run club')).toBe('exercise')
    // 交通工具優先：出差搭高鐵顯示火車、旅行搭機顯示飛機
    expect(detectEventIcon('搭高鐵出差')).toBe('car')
    expect(detectEventIcon('旅行 搭機')).toBe('flight')
    // booking、bread 不會被當成 book、read
    expect(detectEventIcon('Hotel booking')).toBe('default')
    expect(detectEventIcon('Buy bread')).toBe('default')
  })
})

describe('eventIconOf / 資料相容', () => {
  it('手動選的圖示優先，沒選就依標題', () => {
    expect(eventIconOf({ title: '午餐' })).toBe('meal')
    expect(eventIconOf({ title: '午餐', icon: 'work' })).toBe('work')
  })
  it('圖示存進資料、舊行程沒有圖示照常讀取', () => {
    const ev = { id: 'a', title: '看展', dateISO: '2026-11-21', start: '10:00', end: '11:00', note: '' }
    const data = migrate(JSON.parse(JSON.stringify({ ...emptyAppData(), events: [{ ...ev, icon: 'rest' }, ev] })))
    expect(data.events[0].icon).toBe('rest')
    expect(data.events[1].icon).toBeUndefined()
    expect(EVENT_ICON_KEYS).toContain('default')
  })
  it('慶祝：生日、派對、紀念日、婚禮（三種語言）', () => {
    for (const title of ['媽媽生日', '慶祝升遷', '週年紀念日', '朋友婚禮', '誕生日パーティー', 'お祝い', 'Birthday party', 'Anniversary dinner', 'wedding'])
      expect(detectEventIcon(title), title).toBe('celebrate')
    // 慶祝排在用餐前面；交通仍然優先
    expect(detectEventIcon('慶生晚餐')).toBe('celebrate')
    expect(detectEventIcon('搭高鐵去喝喜酒')).toBe('car')
    // 英文整個字比對：third-party 以外的 party 才算；departure 不會誤判
    expect(detectEventIcon('departure')).toBe('default')
    expect(EVENT_ICON_KEYS).toContain('celebrate')
  })

  it('支援日常重複排程關鍵字（上班日起床、上班日午休、午睡、上學／期末／繳交、基金會／志工／活動）', () => {
    expect(detectEventIcon('上班日起床')).toBe('wake')
    expect(detectEventIcon('上班日午休')).toBe('sleep')
    expect(detectEventIcon('週五午睡')).toBe('sleep')
    expect(detectEventIcon('上學啊！！！！！')).toBe('study')
    expect(detectEventIcon('期末專題繳交')).toBe('study')
    expect(detectEventIcon('基金會志工服務')).toBe('volunteer')
    expect(detectEventIcon('社團活動')).toBe('volunteer')
  })

  it('resolveEventIcon 支援無圖示、Lucide 圖示名稱、自訂 Emoji，並與 Google Drive 舊資料相容', () => {
    expect(resolveEventIcon({ title: '上學', icon: EVENT_ICON_NONE })).toBeNull()
    expect(resolveEventIcon({ title: '隨意標題', icon: 'graduation-cap' })).toEqual({ kind: 'acacia', key: 'study' })
    expect(resolveEventIcon({ title: '隨意標題', icon: 'briefcase' })).toEqual({ kind: 'acacia', key: 'work' })
    expect(resolveEventIcon({ title: '隨意標題', icon: 'handshake' })).toEqual({ kind: 'acacia', key: 'volunteer' })
    expect(resolveEventIcon({ title: '隨意標題', icon: '📚' })).toEqual({ kind: 'emoji', emoji: '📚' })

    const base = { id: 'e1', title: '上學', dateISO: '2026-12-02', start: '08:00', end: '12:00', note: '' }
    const migrated = migrate({
      ...emptyAppData(),
      events: [
        base,
        { ...base, id: 'e2', icon: '🎓' },
        { ...base, id: 'e3', icon: 'none' },
        { ...base, id: 'e4', icon: 'alarm-clock' },
      ],
    })
    expect(migrated.events.map((e) => e.icon)).toEqual([undefined, '🎓', 'none', 'alarm-clock'])
  })
})

describe('30 款生活小圖示：詞庫與優先順序', () => {
  it('共 30 款，每款都有圓底色；休息、課本閱讀、火車已移除', () => {
    expect(EVENT_ICON_KEYS).toHaveLength(30)
    for (const k of EVENT_ICON_KEYS) expect(ICON_BG[k], k).toMatch(/^#[0-9a-f]{6}$/)
    for (const k of ['rest', 'book', 'train']) expect(EVENT_ICON_KEYS as readonly string[]).not.toContain(k)
  })

  it('舊資料存的 rest、book、train 照常顯示成合併後的圖示', () => {
    expect(resolveEventIcon({ title: '', icon: 'rest' })).toEqual({ kind: 'acacia', key: 'sleep' })
    expect(resolveEventIcon({ title: '', icon: 'book' })).toEqual({ kind: 'acacia', key: 'study' })
    expect(resolveEventIcon({ title: '', icon: 'train' })).toEqual({ kind: 'acacia', key: 'car' })
  })

  const expectAll = (titles: string[], icon: EventIconKey) => {
    for (const title of titles) expect(detectEventIcon(title), title).toBe(icon)
  }

  it('就寢：午休、午睡也算', () => expectAll(['睡覺', '午休', '午睡', '補眠'], 'sleep'))
  it('飛機：出國、回國', () => expectAll(['出國', '回國', '去機場'], 'flight'))
  it('交通：火車、捷運、公車、客運、開車、計程車、55688、Uber、小黃', () =>
    expectAll(['搭火車', '坐捷運', '搭公車', '搭客運', '買車票', '開車去接送', '洗車', '叫 55688', 'Uber', '搭小黃', 'Taxi'], 'car'))
  it('寵物：貓、狗與各種小動物', () => expectAll(['遛狗', '餵貓', '帶狗去打預防針', '帶貓咪去動物醫院', '寵物美容', '鸚鵡', '烏龜', '倉鼠', '龍貓', '黃金蟒', '買鳥飼料'], 'pet'))
  it('單字動物名稱遇到食物詞時先算用餐：鮭魚便當、吃熱狗、魚丸湯', () => {
    expectAll(['鮭魚便當', '吃熱狗', '魚丸湯', '烤魚'], 'meal')
    expect(detectEventIcon('鯛魚燒')).toBe('dessert')
    expect(suggestEventIcons('遛狗後吃鮭魚便當')).toEqual(['pet', 'meal'])
  })
  it('醫療看診：看醫生、就醫、慢箋、皮膚科、物理治療', () => expectAll(['看醫生', '就醫', '領慢箋', '皮膚科', '物理治療', '牙醫洗牙'], 'health'))
  it('美容：剪髮、美甲、雷射、除毛、玻尿酸、紋眉', () => expectAll(['剪髮', '美甲', '雷射', '除毛', '玻尿酸', '紋眉', 'SPA'], 'grooming'))
  it('取貨排在送禮前面：店到店取貨、蝦皮取貨 → 包裹；寄包裹、宅配、郵局寄信 → 送禮', () => {
    expectAll(['店到店取貨', '蝦皮取貨', '去郵局領包裹', '7-11取貨'], 'parcel')
    expectAll(['店到店寄包裹', '黑貓宅配', '郵局寄信', '挑禮物', '交換禮物'], 'gift')
  })
  it('證件：護照、簽證、畢業證書、身分證', () => expectAll(['換護照', '辦簽證', '申請畢業證書', '補辦身分證', '健保卡', '換行照'], 'admin'))
  it('慶祝不包含尾牙與畢業：尾牙算社交，畢業不配圖示', () => {
    expectAll(['慶生', '週年紀念日'], 'celebrate')
    expect(detectEventIcon('公司尾牙')).toBe('social')
    expect(detectEventIcon('畢業')).toBe('default')
  })
  it('新增關鍵字：帳務、飛機、醫療、學習、遊戲、用餐', () => {
    expectAll(['領獎學金', '年終獎金', '申請補助', '發獎金'], 'finance')
    expectAll(['到航廈', '登機口集合'], 'flight')
    expectAll(['拆線', '早療', '門診開刀', '出院', '住院', '免疫風濕科'], 'health')
    expectAll(['期中考', '期末考', '月考', '段考', '進修'], 'study')
    expectAll(['下跳棋', '象棋', '圍棋'], 'game')
    expectAll(['皮蛋瘦肉粥', '廣東粥', '章魚小丸子', '蚵仔煎'], 'meal')
  })
  it('刪除的關鍵字不再配對：蛇、魚、鳥、粥、見面、活動、present、pay、call、bar', () => {
    for (const title of ['蛇', '魚', '鳥', '粥', '見面', '活動', 'present', 'pay', 'call', 'bar']) expect(detectEventIcon(title), title).toBe('default')
  })
  it('休閒：看電影、威秀、看展、賞櫻、野餐、演唱會、KTV、鋼琴', () =>
    expectAll(['看電影', '威秀', '看展', '賞櫻', '野餐', '演唱會', '唱 KTV', '鋼琴課', 'Movie night'], 'outing'))
  it('甜點、咖啡、正餐', () => {
    expectAll(['下午茶', '雞蛋糕', '車輪餅', '霜淇淋', 'Afternoon tea'], 'dessert')
    expectAll(['星巴克', '去路易莎', '烏弄', '買氣泡水', '珍奶', 'Coffee with Amy'], 'cafe')
    expectAll(['吃火鍋', '吃燒烤', '羊肉爐', '麻辣鍋聚會', '牛肉麵', 'Sushi dinner'], 'meal')
  })
  it('植栽、家務、帳務、維修', () => {
    expectAll(['澆花', '換土', '移盆'], 'plant')
    expectAll(['大掃除', '晾衣服', '吸地板', '刷馬桶', '洗碗'], 'housework')
    expectAll(['繳水電費', '電費', '學貸', '車貸', '保險費', '繳房租'], 'finance')
    expectAll(['送修手機', '修冰箱', '通水管', '換燈泡', '換水龍頭'], 'repair')
  })
  it('攝影、遊戲、通話、社交、購物、度假、運動', () => {
    expectAll(['拍大頭照', '買相機', '洗底片'], 'camera')
    expectAll(['桌遊', '密室逃脫', 'Switch'], 'game')
    expectAll(['線上會議', '視訊', '語音', 'Zoom'], 'phone')
    expectAll(['同學會', '回娘家', '春酒', '忘年會'], 'social')
    expectAll(['逛百貨公司', '購物中心', '暢貨中心', '商場'], 'shopping')
    expectAll(['環島', '獨旅', '家族旅行', '蜜月旅行'], 'vacation')
    expectAll(['爬山', '登山', '走步道', '騎自行車', 'Hiking'], 'exercise')
  })
  it('讀書上課也包含讀書、看書、圖書館', () => expectAll(['讀書', '看書', '圖書館自習', '背單字', '考試'], 'study'))
  it('「加油」單獨不算交通，避免「期末加油」被誤判', () => {
    expect(detectEventIcon('期末加油')).toBe('study')
    expect(detectEventIcon('去加油')).toBe('car')
  })
  it('Lucide 別名對應到新圖示', () => {
    expect(resolveEventIcon({ title: '', icon: 'coffee' })).toEqual({ kind: 'acacia', key: 'cafe' })
    expect(resolveEventIcon({ title: '', icon: 'gift' })).toEqual({ kind: 'acacia', key: 'gift' })
    expect(resolveEventIcon({ title: '', icon: 'pawPrint' })).toEqual({ kind: 'acacia', key: 'pet' })
    expect(resolveEventIcon({ title: '', icon: 'train-front' })).toEqual({ kind: 'acacia', key: 'car' })
    expect(resolveEventIcon({ title: '', icon: 'graduation-cap' })).toEqual({ kind: 'acacia', key: 'study' })
  })
})

describe('suggestEventIcons', () => {
  it('同一個標題有多個關鍵字時依出現位置推薦多個圖示', () => {
    expect(suggestEventIcons('爬山完吃火鍋')).toEqual(['exercise', 'meal'])
    expect(suggestEventIcons('去路易莎看書')).toEqual(['cafe', 'study'])
    expect(suggestEventIcons('看完電影去星巴克，再吃晚餐')).toEqual(['outing', 'cafe', 'meal'])
  })
  it('去重、最多 limit 個、不含 default', () => {
    expect(suggestEventIcons('火鍋 火鍋 火鍋')).toEqual(['meal'])
    expect(suggestEventIcons('看電影、星巴克、晚餐、爬山', 2)).toEqual(['outing', 'cafe'])
    expect(suggestEventIcons('整理思緒')).toEqual([])
    expect(suggestEventIcons('')).toEqual([])
  })
  it('智慧候選不足 3 顆時依序用最近常用與高頻圖示補滿', () => {
    expect(pickIconCandidates('爬山完吃火鍋', [])).toEqual(['exercise', 'meal', 'cafe'])
    expect(pickIconCandidates('', ['pet', 'meal'])).toEqual(['pet', 'meal', 'cafe'])
    expect(pickIconCandidates('', [])).toEqual(['meal', 'cafe', 'exercise'])
  })
})
