/** 支援信箱（也可以用環境變數 VITE_SUPPORT_EMAIL 覆寫，空白會忽略）。獨立成小模組：錯誤畫面等首屏元件引用它時，不會連帶載入整份隱私權政策 */
export const CONTACT_EMAIL: string = import.meta.env.VITE_SUPPORT_EMAIL?.trim() || 'acacia.qiqi@gmail.com'

/** 發布者名稱：顯示在隱私權政策與授權說明 */
export const PUBLISHER = 'acacia'
