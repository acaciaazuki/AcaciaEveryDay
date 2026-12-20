/** 行程的生活小圖示（30 款）。依標題關鍵字自動挑，也可以在行程表單手動指定（或選 'none' 無圖示、輸入自訂 Emoji／Lucide 名稱）。
 * 順序也是選擇器展開後平鋪的順序：作息工作、飲食、外出休閒、居家日常、人情帳務，相關的圖示排在一起 */
export const EVENT_ICON_KEYS = [
  'wake', 'sleep', 'work', 'study', 'meal', 'cafe', 'dessert', 'social',
  'exercise', 'outing', 'vacation', 'flight', 'car', 'camera', 'game',
  'shopping', 'parcel', 'housework', 'plant', 'pet', 'grooming', 'health', 'repair',
  'celebrate', 'gift', 'finance', 'admin', 'phone', 'volunteer', 'default',
] as const
export type EventIconKey = (typeof EVENT_ICON_KEYS)[number]

/** 明確指定「不顯示圖示」時存的值；未設定（undefined）代表依標題關鍵字自動匹配 */
export const EVENT_ICON_NONE = 'none' as const

const EVENT_ICON_SET: ReadonlySet<string> = new Set(EVENT_ICON_KEYS)
export const isEventIconKey = (v: unknown): v is EventIconKey => typeof v === 'string' && EVENT_ICON_SET.has(v)

/** 是否為有效的 Emoji 圖示字串（含 Unicode 圖形符號，且不含一般純英數字串） */
const EMOJI_CHAR_RE = /\p{Extended_Pictographic}|\p{Emoji_Presentation}/u
export const isEmojiIcon = (v: string): boolean => v.length > 0 && v.length <= 16 && EMOJI_CHAR_RE.test(v)

/**
 * 檢查 icon 欄位是否為合法值：
 * 支援 'none'（無圖示）、內建 EventIconKey、已知 Lucide 圖示名稱，或真實 Emoji 字元；
 * 不認得的純英文代碼（例如舊版未知代碼 'unknown-icon'）視為無效並回退為自動關鍵字判斷。
 */
export function isValidEventIcon(v: unknown): v is string {
  if (typeof v !== 'string') return false
  const s = v.trim()
  if (!s || s.length > 32) return false
  return s === EVENT_ICON_NONE || isEventIconKey(s) || normalizeLucideName(s) !== undefined || isEmojiIcon(s)
}

/**
 * 常見 Lucide 圖示名稱對應到內建軟粉彩插畫（支援 kebab-case 與 camelCase）：
 * 匯入或外部設定寫入 Lucide 名稱時，畫面一樣能顯示風格一致的 ACACIA 圖示。
 */
const LUCIDE_ALIASES: Readonly<Record<string, EventIconKey>> = {
  // 已移除的舊內建代碼：舊資料存的照常顯示成合併後的圖示（休息 → 就寢、課本閱讀 → 讀書上課、火車 → 交通）
  rest: 'sleep',
  'book-open': 'study',
  book: 'study',
  library: 'study',
  train: 'car',
  'train-front': 'car',
  'tram-front': 'car',
  bus: 'car',
  'alarm-clock': 'wake',
  alarm: 'wake',
  sun: 'wake',
  sunrise: 'wake',
  moon: 'sleep',
  bed: 'sleep',
  sofa: 'sleep',
  armchair: 'sleep',
  'bed-double': 'sleep',
  coffee: 'cafe',
  'cup-soda': 'cafe',
  'graduation-cap': 'study',
  school: 'study',
  'pencil-ruler': 'study',
  briefcase: 'work',
  'briefcase-business': 'work',
  laptop: 'work',
  handshake: 'volunteer',
  'heart-handshake': 'volunteer',
  star: 'volunteer',
  sparkles: 'celebrate',
  'party-popper': 'celebrate',
  cake: 'celebrate',
  gift: 'gift',
  'cake-slice': 'dessert',
  'ice-cream-cone': 'dessert',
  ticket: 'outing',
  film: 'outing',
  music: 'outing',
  scissors: 'grooming',
  'paw-print': 'pet',
  dog: 'pet',
  cat: 'pet',
  package: 'parcel',
  car: 'car',
  camera: 'camera',
  'gamepad-2': 'game',
  wallet: 'finance',
  landmark: 'finance',
  sprout: 'plant',
  'flower-2': 'plant',
  phone: 'phone',
  video: 'phone',
  wrench: 'repair',
  'clipboard-list': 'admin',
  'file-text': 'admin',
  wine: 'social',
  utensils: 'meal',
  'utensils-crossed': 'meal',
  'shopping-cart': 'shopping',
  'shopping-bag': 'shopping',
  dumbbell: 'exercise',
  footprints: 'exercise',
  bike: 'exercise',
  'heart-pulse': 'health',
  stethoscope: 'health',
  pill: 'health',
  palmtree: 'vacation',
  'tree-palm': 'vacation',
  tent: 'vacation',
  plane: 'flight',
  'plane-takeoff': 'flight',
  calendar: 'default',
  'calendar-days': 'default',
}

function normalizeLucideName(raw: string): EventIconKey | undefined {
  const kebab = raw
    .trim()
    .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
    .replace(/[_\s]+/g, '-')
    .toLowerCase()
  return LUCIDE_ALIASES[kebab]
}

/**
 * 關鍵字（繁中、日文、英文；一律小寫，比對前標題也會轉小寫）。順序就是比對優先順序：
 * 像「午餐會議」會先命中用餐，「上班日起床」「上班日午休」會先命中起床／午休，「workout」不會被當成上班。
 */
const KEYWORDS: [Exclude<EventIconKey, 'default'>, string[]][] = [
  ['wake', ['起床', '晨間', '早起', '鬧鐘', '起き', '朝活', 'wake up', 'wake', 'morning routine', 'alarm']],
  // 午休、午睡也算就寢，排在上班前面：「上班日午休」顯示就寢而不是公事包
  ['sleep', ['就寢', '睡覺', '睡前', '晚安', '補眠', '午休', '午睡', '寝る', '就寝', 'おやすみ', '昼休み', '仮眠', 'sleep', 'bedtime', 'bed', 'nap']],
  // 交通放前面：「搭高鐵去出差」「出國旅行」「開車接送」比較想看到交通工具
  ['flight', ['飛機', '機場', '航班', '班機', '登機', '搭機', '接機', '送機', '出國', '回國', '航廈', '登機口', '飛行機', '空港', 'フライト', '搭乗', 'flight', 'airport', 'plane', 'boarding']],
  // 「加油」單獨也有打氣的意思，所以只收「加油站」「去加油」
  ['car', ['火車', '高鐵', '台鐵', '捷運', '列車', '電車', '地鐵', '車票', '公車', '客運', '開車', '自駕', '接送', '騎機車', '加油站', '去加油', '洗車', '驗車', '汽車保養', '機車保養', '換機油', '計程車', '叫車', '停車', '55688', '小黃', '新幹線', '在来線', '運転', 'ドライブ', '車検', 'タクシー', 'train', 'metro', 'subway', 'mrt', 'railway', 'shinkansen', 'drive', 'driving', 'car wash', 'taxi', 'uber', 'gas station']],
  // 包裹取貨排在送禮前面：「店到店取貨」「去郵局領包裹」顯示小紙箱
  ['parcel', ['取貨', '領貨', '領包裹', '超商取貨', '蝦皮取貨', '店到店取貨', '7-11取貨', '全家取貨', '包裹領取', '荷物受け取り', '受け取り', 'package pickup', 'parcel pickup', 'pick up package']],
  // 送禮排在寵物前面：「黑貓宅配」顯示送禮而不是寵物
  ['gift', ['寄信', '郵局', '黑貓', '宅配', '店到店', '寄包裹', '寄件', '買禮物', '挑禮物', '送禮', '交換禮物', '伴手禮', '紅包', '喜帖', 'プレゼント', '郵便局', '手土産', 'お土産', 'ギフト', 'gift', 'post office', 'courier']],
  // 寵物排在醫療、美容前面：「動物醫院」「寵物美容」顯示寵物
  ['pet', ['遛狗', '貓咪', '狗狗', '毛孩', '獸醫', '動物醫院', '寵物', '飼料', '貓砂', '蜥蜴', '鸚鵡', '刺蝟', '烏龜', '天竺鼠', '倉鼠', '龍貓', '黃金蟒', 'ペット', '犬の散歩', '動物病院', 'トリミング', 'pet', 'vet', 'dog', 'cat', 'walk the dog']],
  ['health', ['看診', '醫院', '牙醫', '診所', '健檢', '打針', '複診', '回診', '看醫生', '醫生', '醫師', '就醫', '看病', '皮膚科', '骨科', '耳鼻喉科', '家醫科', '換藥', '拿藥', '領藥', '藥局', '慢性病連續處方箋', '慢箋', '連續處方箋', '處方箋', '眼科', '牙科', '外科', '泌尿科', '婦產科', '小兒科', '身心科', '中醫', '做檢查', '抽血', '驗尿', '復健', '物理治療', '急診', '洗牙', '門診', '掛號', '拆線', '早療', '門診開刀', '開刀', '出院', '住院', '免疫風濕科', '病院', '通院', '歯医者', '診察', '健康診断', '薬局', 'リハビリ', 'doctor', 'hospital', 'clinic', 'dentist', 'checkup', 'pharmacy', 'physiotherapy', 'physical therapy']],
  ['grooming', ['剪髮', '染髮', '燙髮', '洗頭', '護髮', '髮廊', '理髮', '美容', '美容院', '美甲', '美睫', '做臉', '護膚', '按摩', 'spa', '雷射', '除毛', '玻尿酸', '肉毒', '紋眉', '繡眉', '美容室', 'ヘアカット', 'ネイル', 'マッサージ', 'エステ', 'haircut', 'salon', 'manicure', 'massage', 'barber']],
  ['admin', ['辦護照', '換護照', '辦簽證', '戶政', '區公所', '駕照', '行照', '簽約', '公證', '申請文件', '保險理賠', '出生證明', '畢業證書', '身分證', '健保卡', '身障手冊', 'パスポート', 'ビザ', '役所', '区役所', '免許', '契約', '書類', 'passport', 'visa', 'paperwork', 'contract', 'insurance claim']],
  // 慶祝排在用餐、購物前面：「慶生晚餐」「生日派對採買」比較想看到慶祝
  ['celebrate', ['慶祝', '慶生', '生日', '派對', '紀念日', '週年', '周年', '婚禮', '結婚', '喜酒', '誕生日', 'パーティー', '記念日', 'お祝い', '結婚式', '祝賀', 'birthday', 'party', 'anniversary', 'celebrate', 'celebration', 'wedding']],
  ['outing', ['看電影', '電影院', '電影', '影城', '威秀', '秀泰', '看展', '展覽', '美術館', '博物館', '舞台劇', '音樂劇', '市集', '賞櫻', '賞花', '賞楓', '野餐', '鋼琴', '練琴', '吉他', '小提琴', '音樂', '演唱會', '音樂會', '唱歌', 'ktv', '映画', '展覧会', 'カラオケ', 'コンサート', 'ライブ', 'ピクニック', '花見', 'movie', 'cinema', 'film', 'exhibition', 'museum', 'picnic', 'concert', 'karaoke', 'piano', 'guitar', 'violin']],
  // 甜點排在咖啡前面：「下午茶」顯示甜點而不是咖啡
  ['dessert', ['下午茶', '雞蛋糕', '車輪餅', '紅豆餅', '霜淇淋', '冰淇淋', '甜點', '甜品', '蛋糕', '烘焙', '麵包店', '買麵包', '泡芙', '布丁', '鬆餅', '可頌', '鯛魚燒', 'スイーツ', 'ケーキ', 'デザート', 'パン屋', 'アフタヌーンティー', 'dessert', 'bakery', 'pastry', 'ice cream', 'afternoon tea', 'cake', 'croissant']],
  ['cafe', ['星巴克', '路易莎', '飲料', '買飲料', '可樂', '果汁', '氣泡水', '烏弄', '花茶', '咖啡', '拿鐵', '美式', '卡布奇諾', '手沖', 'cama', '手搖', '手搖飲', '珍奶', '珍珠奶茶', '奶茶', '50嵐', '五十嵐', '迷客夏', '得正', '一沐日', '清心', '可不可', '春水堂', 'カフェ', 'コーヒー', 'スタバ', 'タピオカ', 'お茶', 'cafe', 'café', 'coffee', 'starbucks', 'louisa', 'latte', 'boba', 'bubble tea', 'tea']],
  ['meal', ['吃飯', '早餐', '午餐', '晚餐', '聚餐', '宵夜', '便當', '羊肉爐', '壽司', '麥當勞', '肯德基', '餐廳', '食堂', '麵攤', '牛肉麵', '乾麵', '牛排', '水餃', '鍋貼', '皮蛋瘦肉粥', '廣東粥', '章魚小丸子', '蚵仔煎', '火鍋', '涮涮鍋', '麻辣鍋', '壽喜燒', '薑母鴨', '燒烤', '燒肉', '烤肉', '串燒', '居酒屋', '羊肉', '雞排', '鹹酥雞', '拉麵', '早午餐', '咖哩', '豬排', '羊排', '熱狗', '魚丸', '魚湯', '烤魚', '生魚片', '鮭魚', '食事', '朝食', '昼食', '夕食', 'ランチ', 'ディナー', '飲み会', '焼肉', 'ラーメン', '寿司', 'breakfast', 'brunch', 'lunch', 'dinner', 'meal', 'eat', 'restaurant', 'sushi', 'ramen', 'hot pot', 'bbq']],
  // 單字的動物名稱容易出現在食物裡（熱狗），所以排在用餐後面：同時有食物詞時先算用餐
  ['pet', ['貓', '狗']],
  ['plant', ['澆水', '澆花', '換盆', '施肥', '花市', '買花', '園藝', '多肉', '換土', '移盆', '修剪', '水やり', '植え替え', 'ガーデニング', '花屋', 'gardening', 'water plants', 'repot', 'plant', 'plants']],
  ['housework', ['打掃', '大掃除', '洗衣服', '晾衣服', '洗被單', '倒垃圾', '資源回收', '換床單', '整理房間', '洗冷氣', '吸地板', '刷馬桶', '洗碗', '掃除', '洗濯', 'ゴミ出し', '片付け', 'cleaning', 'laundry', 'chores', 'housework', 'vacuum', 'trash']],
  // 帳務排在維修前面：「繳水電費」顯示帳務而不是維修
  ['finance', ['繳費', '帳單', '信用卡費', '房租', '繳房租', '水費', '電費', '銀行', '轉帳', '匯款', '報稅', '領錢', '發薪', '貸款', '學貸', '車貸', '保險費', '獎學金', '年終獎金', '補助', '獎金', '支払い', '家賃', '振込', '確定申告', '給料日', 'bill', 'bills', 'rent', 'bank', 'payday', 'tax', 'taxes']],
  ['repair', ['維修', '送修', '修電腦', '修手機', '換電池', '水電', '修繕', '組裝家具', '修冰箱', '修電視', '修洗衣機', '修除濕機', '通水管', '通馬桶', '換燈泡', '換蓮蓬頭', '換水龍頭', '修理', '組み立て', 'repair', 'fix', 'plumber', 'maintenance']],
  ['camera', ['拍照', '外拍', '攝影', '證件照', '寫真', '拍片', '錄影', '剪片', '修圖', '大頭照', '相機', '底片', '照相機', '錄影機', '撮影', '写真', '証明写真', '動画編集', 'photo', 'photos', 'photoshoot', 'photo shoot', 'photography', 'filming']],
  ['game', ['打電動', 'switch', 'ps5', 'steam', '桌遊', '密室逃脫', '麻將', '跳棋', '象棋', '圍棋', 'ゲーム', 'ボードゲーム', '麻雀', '脱出ゲーム', 'game', 'games', 'gaming', 'board game', 'video game', 'escape room', 'mahjong']],
  // 聯絡排在上班前面：「線上會議」顯示視訊而不是公事包
  ['phone', ['打電話', '通話', '視訊', '線上會議', 'google meet', 'zoom', 'teams', '遠端諮詢', '電話', '語音', '連線', 'ビデオ通話', 'オンライン会議', 'phone call', 'video call', 'facetime']],
  ['social', ['約會', '敘舊', '回老家', '回娘家', '探望', '小酌', '酒吧', '同學會', '春酒', '尾牙', '忘年會', 'デート', '同窓会', '帰省', '実家', 'date night', 'catch up', 'reunion', 'hangout', 'drinks']],
  ['shopping', ['購物', '百貨公司', '購物中心', '暢貨中心', '商場', '買い物', 'スーパー', 'shopping', 'grocery', 'groceries', 'supermarket']],
  ['exercise', ['運動', '健身', '散步', '跑步', '慢跑', '晨跑', '夜跑', '路跑', '健走', '快走', '瑜珈', '游泳', '重訓', '打球', '騎自行車', '單車', '腳踏車', '登山', '爬山', '健行', '步道', '百岳', '郊山', '踏青', 'ジム', '散歩', 'ランニング', 'ジョギング', 'ウォーキング', 'ヨガ', 'ハイキング', 'workout', 'gym', 'running', 'run', 'jogging', 'jog', 'yoga', 'walk', 'exercise', 'hiking', 'hike', 'cycling', 'trail']],
  ['vacation', ['度假', '渡假', '旅行', '旅遊', '出遊', '海邊', '沙灘', '放假', '假期', '連假', '露營', '環島', '獨旅', '家族旅行', '蜜月旅行', 'バカンス', '休暇', '観光', 'ビーチ', 'vacation', 'holiday', 'trip', 'travel', 'beach', 'camping']],
  // 基金會、志工、活動（排在上學／上班前面，讓「學校志工」「基金會活動」優先顯示志工活動圖示）
  ['volunteer', ['基金會', '志工', '義工', '公益', '社團', '講座', '工作坊', '研習', '營隊', '服務學習', 'ボランティア', 'イベント', '財団', 'volunteer', 'foundation', 'charity', 'workshop', 'seminar']],
  // 上學、考試、讀書、看書、圖書館都用書包學業圖示
  ['study', ['上學', '上課', '學校', '期末', '期中', '考試', '小考', '模擬考', '期中考', '期末考', '月考', '段考', '進修', '繳交', '交作業', '作業', '報告', '專題', '論文', '補習', '選課', '學期', '課程', '讀書', '念書', '唸書', '看書', '閱讀', '課本', '圖書館', '自習', '背單字', '授業', '勉強', '学校', '宿題', '期末試験', '提出', '読書', '図書館', '教科書', '本を読', 'study', 'class', 'school', 'homework', 'lecture', 'exam', 'midterm', 'final', 'assignment', 'submit', 'reading', 'read', 'book', 'library', 'textbook']],
  ['work', ['上班', '工作', '會議', '開會', '面試', '出差', '加班', '值班', '輪班', '簡報', '專案', '早會', '週會', '仕事', '会議', '出勤', '残業', 'work', 'meeting', 'office', 'interview', 'shift']],
]

/** 英文關鍵字要整個字比對，避免 brunch 裡的 run、breakfast 裡的 break 誤判 */
const wordRe = (kw: string) => new RegExp(`(?<![a-z])${kw}(?![a-z])`)
const isLatinWord = (kw: string) => /^[a-z ]+$/.test(kw)
const matches = (title: string, kw: string) => (isLatinWord(kw) ? wordRe(kw).test(title) : title.includes(kw))
/** 關鍵字在文字中第一次出現的位置（沒有就回傳 -1） */
const indexOfKeyword = (text: string, kw: string) => (isLatinWord(kw) ? (wordRe(kw).exec(text)?.index ?? -1) : text.indexOf(kw))

export function detectEventIcon(title: string): EventIconKey {
  const t = title.toLowerCase()
  for (const [key, words] of KEYWORDS) if (words.some((w) => matches(t, w))) return key
  return 'default'
}

/**
 * 掃描文字裡所有命中的圖示（不含 'default'），依「在文字中第一次出現的位置」排序，位置相同再看優先順序，
 * 最多回傳 limit 個：像「爬山完吃火鍋」會同時推薦運動與用餐、「去路易莎看書」推薦飲料與學習。
 */
export function suggestEventIcons(text: string, limit = 3): EventIconKey[] {
  const t = text.toLowerCase()
  const hits = new Map<EventIconKey, { key: EventIconKey; at: number; rank: number }>()
  KEYWORDS.forEach(([key, words], rank) => {
    let at = -1
    for (const w of words) {
      const i = indexOfKeyword(t, w)
      if (i >= 0 && (at < 0 || i < at)) at = i
    }
    // 同一個圖示分成兩段時，取最早出現的位置與較高的優先順序
    const prev = hits.get(key)
    if (at >= 0 && (!prev || at < prev.at)) hits.set(key, { key, at, rank: prev ? Math.min(prev.rank, rank) : rank })
  })
  return [...hits.values()]
    .sort((a, b) => a.at - b.at || a.rank - b.rank)
    .slice(0, Math.max(0, limit))
    .map((h) => h.key)
}

export type ResolvedEventIcon = { kind: 'acacia'; key: EventIconKey } | { kind: 'emoji'; emoji: string }

/**
 * 解析行程實際要渲染的圖示：
 * - icon === 'none'：明確選擇「無圖示」，回傳 null
 * - 未指定 icon（undefined 或空字串）：依標題關鍵字自動匹配內建圖示
 * - 指定內建 EventIconKey 或 Lucide 別名：回傳對應的內建軟粉彩圖示
 * - 其他字串（例如自訂 Emoji）：原樣以文字圖示渲染
 */
export function resolveEventIcon(e: { title: string; icon?: string }): ResolvedEventIcon | null {
  const raw = e.icon?.trim()
  if (!raw) return { kind: 'acacia', key: detectEventIcon(e.title) }
  if (raw === EVENT_ICON_NONE) return null
  if (isEventIconKey(raw)) return { kind: 'acacia', key: raw }
  const lucide = normalizeLucideName(raw)
  if (lucide) return { kind: 'acacia', key: lucide }
  return { kind: 'emoji', emoji: raw }
}

/** 取得對應的內建圖示代碼（向下相容既有呼叫端；自訂 Emoji 或無圖示時回退至標題自動判斷） */
export function eventIconOf(e: { title: string; icon?: string }): EventIconKey {
  const r = resolveEventIcon(e)
  if (r?.kind === 'acacia') return r.key
  return detectEventIcon(e.title)
}

/** 圓形底框的柔和粉彩色（貼紙原色：深淺色主題都直接使用，不再壓暗） */
export const ICON_BG: Record<EventIconKey, string> = {
  wake: '#fff3c4',
  sleep: '#e9e3fb',
  study: '#dcecf8',
  work: '#fbe5d3',
  volunteer: '#dff3e6',
  meal: '#ffe6df',
  shopping: '#def3e7',
  exercise: '#e0f1de',
  health: '#fde4e3',
  vacation: '#fff0cc',
  flight: '#e3eefb',
  celebrate: '#fde4f0',
  cafe: '#f9efe4',
  dessert: '#fdf0fa',
  outing: '#f1ecfc',
  grooming: '#fcebf2',
  pet: '#fcf0e3',
  parcel: '#fbf2e3',
  gift: '#fff7de',
  housework: '#e8f6fa',
  car: '#e6f0fa',
  camera: '#fdf0e1',
  game: '#fceaf0',
  finance: '#e8f5e6',
  plant: '#eaf6ec',
  phone: '#ebf3fb',
  repair: '#eaeff3',
  admin: '#f8f1e5',
  social: '#fff1e6',
  default: '#eaf6ef',
}

/** 選擇器「最近常用」最多記幾個 */
export const RECENT_ICON_MAX = 6
/** 標題、備註、最近常用都不足 3 顆時，用這幾個高頻圖示補滿 */
const FALLBACK_CANDIDATES: readonly EventIconKey[] = ['meal', 'cafe', 'exercise']

/** 單行智慧候選：先取標題＋備註命中的圖示，不足再依序用最近常用與高頻圖示去重補滿 */
export function pickIconCandidates(text: string, recent: readonly EventIconKey[], count = 3): EventIconKey[] {
  const out = suggestEventIcons(text, count)
  for (const k of [...recent, ...FALLBACK_CANDIDATES]) {
    if (out.length >= count) break
    if (k !== 'default' && !out.includes(k)) out.push(k)
  }
  return out
}
