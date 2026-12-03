/**
 * 六種語言的政策全文一次全部載入（測試與檢查用：比對各語言結構、內容）。
 * App 畫面請用 ./policy.ts 的 loadPolicy 按需載入，不要引入這個檔案（會把六語全文都打包進去）。
 */
import en from './policy.en'
import ja from './policy.ja'
import zhTW from './policy.zh-TW'
import { de, fr, ko } from './policyExtra'
import { policyLang, type PolicyDoc, type PolicyLang } from './policy'

export const POLICIES: Record<PolicyLang, PolicyDoc> = { 'zh-TW': zhTW, ja, en, ko, fr, de }
export const policyFor = (lng: string | undefined): PolicyDoc => POLICIES[policyLang(lng)]
