import type { IconName } from '../core/icons'

export interface NavItem {
  /** 存在設定裡的識別碼，也是翻譯 nav.<key> 的 key；改名會讓使用者的排序失效，請勿隨意更動 */
  key: string
  to: string
  ico: IconName
}

/**
 * 可由使用者排序的側邊欄區塊。區塊名稱是 settings.navOrder 的 key。
 * 之後新增功能只要加進陣列，使用者已存的順序會自動把它補在預設的前一項後面；
 * 其他區塊要開放排序時，在這裡加一個區塊並在 Layout 用 useNavOrder 讀取即可。
 */
export const NAV_SECTIONS = {
  collect: [
    { key: 'shopping', to: '/shopping', ico: 'shopping' },
    { key: 'inventory', to: '/inventory', ico: 'inventory' },
    // 最愛地點排在庫存補給正下方、防遺漏提醒正上方；已自訂過順序的使用者也會插在庫存補給後面（見 applyOrder）
    { key: 'places', to: '/places', ico: 'pin' },
    { key: 'reminders', to: '/reminders', ico: 'reminders' },
    { key: 'subscriptions', to: '/subscriptions', ico: 'subscription' },
  ],
} as const satisfies Record<string, readonly NavItem[]>

export type NavSection = keyof typeof NAV_SECTIONS
