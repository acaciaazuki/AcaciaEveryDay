/** 行程的生活小圖示。依標題關鍵字自動挑，也可以在行程表單手動指定（或選 'none' 無圖示、輸入自訂 Emoji／Lucide 名稱） */
export const EVENT_ICON_KEYS = ['wake', 'sleep', 'study', 'work', 'rest', 'volunteer', 'meal', 'shopping', 'exercise', 'health', 'vacation', 'train', 'flight', 'book', 'celebrate', 'default'] as const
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
  'alarm-clock': 'wake',
  alarm: 'wake',
  sun: 'wake',
  sunrise: 'wake',
  moon: 'sleep',
  bed: 'sleep',
  'bed-double': 'sleep',
  coffee: 'rest',
  sofa: 'rest',
  armchair: 'rest',
  'cup-soda': 'rest',
  'graduation-cap': 'study',
  school: 'study',
  'pencil-ruler': 'study',
  'book-open': 'book',
  book: 'book',
  library: 'book',
  briefcase: 'work',
  'briefcase-business': 'work',
  laptop: 'work',
  handshake: 'volunteer',
  'heart-handshake': 'volunteer',
  star: 'volunteer',
  sparkles: 'celebrate',
  'party-popper': 'celebrate',
  cake: 'celebrate',
  gift: 'celebrate',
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
  'train-front': 'train',
  'tram-front': 'train',
  train: 'train',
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
 * 關鍵字（繁中、日文、英文）。順序就是比對優先順序：
 * 像「午餐會議」會先命中用餐，「上班日起床」「上班日午休」會先命中起床／午休，「workout」不會被當成上班。
 */
const KEYWORDS: [Exclude<EventIconKey, 'default'>, string[]][] = [
  ['wake', ['起床', '晨間', '早起', '鬧鐘', '起き', '朝活', 'wake up', 'wake', 'morning routine', 'alarm']],
  ['sleep', ['就寢', '睡覺', '睡前', '晚安', '補眠', '寝る', '就寝', 'おやすみ', 'sleep', 'bedtime', 'bed']],
  // 交通放前面：「搭高鐵去出差」「機場接機」比較想看到交通工具
  ['flight', ['飛機', '機場', '航班', '班機', '登機', '搭機', '接機', '送機', '飛行機', '空港', 'フライト', '搭乗', 'flight', 'airport', 'plane', 'boarding']],
  ['train', ['火車', '高鐵', '台鐵', '捷運', '列車', '電車', '新幹線', '地鐵', '鐵道', '在来線', 'train', 'metro', 'subway', 'mrt', 'railway', 'shinkansen']],
  ['health', ['看診', '醫院', '美容', '牙醫', '診所', '健檢', '打針', '複診', '回診', '拿藥', '病院', '通院', '歯医者', '美容院', 'doctor', 'hospital', 'clinic', 'dentist', 'salon', 'checkup']],
  // 慶祝排在用餐、購物前面：「慶生晚餐」「生日派對採買」比較想看到慶祝
  ['celebrate', ['慶祝', '慶生', '生日', '派對', '紀念日', '週年', '周年', '婚禮', '結婚', '喜酒', '畢業典禮', '尾牙', '誕生日', 'パーティー', '記念日', 'お祝い', '結婚式', '祝賀', 'birthday', 'party', 'anniversary', 'celebrate', 'celebration', 'wedding', 'graduation']],
  ['shopping', ['購物', '買東西', '超市', '採買', '買菜', '買い物', 'スーパー', 'shopping', 'grocery', 'groceries', 'supermarket']],
  ['meal', ['吃飯', '早餐', '午餐', '晚餐', '聚餐', '宵夜', '餐廳', '便當', '食事', '朝食', '昼食', '夕食', 'ランチ', 'ディナー', '飲み会', 'breakfast', 'brunch', 'lunch', 'dinner', 'meal', 'eat']],
  ['exercise', ['運動', '健身', '散步', '跑步', '慢跑', '晨跑', '夜跑', '路跑', '健走', '快走', '瑜珈', '游泳', '重訓', '打球', 'ジム', '散歩', 'ランニング', 'ジョギング', 'ウォーキング', 'ヨガ', 'workout', 'gym', 'running', 'run', 'jogging', 'jog', 'yoga', 'walk', 'exercise']],
  ['vacation', ['度假', '渡假', '旅行', '旅遊', '出遊', '海邊', '沙灘', '放假', '假期', '連假', '露營', 'バカンス', '休暇', '観光', 'ビーチ', 'vacation', 'holiday', 'trip', 'travel', 'beach', 'camping']],
  // 午休、休息、休假排在上班前面：「上班日午休」「特休請假」會顯示休息而非公事包
  ['rest', ['午休', '小睡', '休息', '休假', '請假', '特休', '補休', '放空', '小憩', '咖啡', '下午茶', '昼休み', '休憩', '仮眠', 'カフェ', '有休', 'nap', 'rest', 'break', 'coffee', 'tea', 'day off']],
  // 基金會、志工、活動（排在上學／上班前面，讓「學校志工」「基金會活動」優先顯示志工活動圖示）
  ['volunteer', ['基金會', '志工', '義工', '公益', '社團', '活動', '講座', '工作坊', '研習', '營隊', '服務學習', 'ボランティア', 'イベント', '財団', 'volunteer', 'foundation', 'charity', 'workshop', 'seminar']],
  // 讀書、看書這類「翻書」的行程用課本；去學校上課、期末、考試、繳交維持書包學業圖示
  ['book', ['讀書', '念書', '唸書', '看書', '閱讀', '課本', '圖書館', '自習', '背單字', '読書', '図書館', '教科書', '本を読', 'reading', 'read', 'book', 'library', 'textbook']],
  ['study', ['上學', '上課', '學校', '期末', '期中', '考試', '小考', '模擬考', '繳交', '交作業', '作業', '報告', '專題', '論文', '補習', '選課', '學期', '課程', '授業', '勉強', '学校', '宿題', '期末試験', '提出', 'study', 'class', 'school', 'homework', 'lecture', 'exam', 'midterm', 'final', 'assignment', 'submit']],
  ['work', ['上班', '工作', '會議', '開會', '面試', '出差', '加班', '值班', '輪班', '簡報', '專案', '早會', '週會', '仕事', '会議', '出勤', '残業', 'work', 'meeting', 'office', 'interview', 'shift']],
]

/** 英文關鍵字要整個字比對，避免 brunch 裡的 run、breakfast 裡的 break 誤判 */
const matches = (title: string, kw: string) => (/^[a-z ]+$/.test(kw) ? new RegExp(`(?<![a-z])${kw}(?![a-z])`).test(title) : title.includes(kw))

export function detectEventIcon(title: string): EventIconKey {
  const t = title.toLowerCase()
  for (const [key, words] of KEYWORDS) if (words.some((w) => matches(t, w))) return key
  return 'default'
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

/** 圓形底框的柔和粉彩色 */
export const ICON_BG: Record<EventIconKey, string> = {
  wake: '#fff3c4',
  sleep: '#e9e3fb',
  study: '#dcecf8',
  work: '#fbe5d3',
  rest: '#fdebd4',
  volunteer: '#dff3e6',
  meal: '#ffe6df',
  shopping: '#def3e7',
  exercise: '#e0f1de',
  health: '#fde4e3',
  vacation: '#fff0cc',
  train: '#dcecf8',
  flight: '#e3eefb',
  book: '#fde9d6',
  celebrate: '#fde4f0',
  default: '#eaf6ef',
}
