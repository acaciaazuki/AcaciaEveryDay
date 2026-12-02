/**
 * 外觀主題（護眼深色模式「Forest Night 森林夜色」）的純函式。
 * 偏好存在 localStorage 的 acacia_theme（純本機的小型偏好設定，不同步、「刪除所有資料」時一起清掉）。
 * public/boot.js 首屏用同樣的規則先套用，避免閃白；改規則時兩邊要一起改（src/app/boot.test.ts 會比對）。
 */
export type ThemePref = 'system' | 'light' | 'dark'
export type Theme = 'light' | 'dark'

export const THEME_KEY = 'acacia_theme'
export const THEME_PREFS: readonly ThemePref[] = ['system', 'light', 'dark']

/** 瀏覽器網址列、PWA 標題列與手機狀態列的顏色：跟頁面底色一致（index.html 與 manifest 靜態檔維持淺色） */
export const THEME_COLOR: Record<Theme, string> = { light: '#f7faf8', dark: '#131917' }

/** 存的值不認得（舊資料、被竄改）時當作跟隨系統 */
export const parseThemePref = (v: unknown): ThemePref => (v === 'light' || v === 'dark' || v === 'system' ? v : 'system')

/** 實際要顯示的主題 */
export const resolveTheme = (pref: ThemePref, systemDark: boolean): Theme => (pref === 'system' ? (systemDark ? 'dark' : 'light') : pref)
