/**
 * 隱私權政策（六種語言）：型別、日期與按需載入。
 * 全文分檔：繁中 policy.zh-TW.ts、日文 policy.ja.ts、英文 policy.en.ts、韓法德 policyExtra.ts；
 * 打開政策時才載入目前語言那一份，不放進首屏的打包檔。
 * 內容依程式碼實際行為撰寫：改到儲存、同步、定位或第三方服務時，記得一起更新這裡，並把 src/core/consent.ts 的 PRIVACY_VERSION 改成當天日期
 * （UPDATED_DATE 直接沿用它，使用者也會因此被要求重新同意）。
 * 段落中的網址與 {email} 會自動變成連結。
 */

import { PRIVACY_VERSION } from '../../core/consent'

/** 支援信箱（也可以用環境變數 VITE_SUPPORT_EMAIL 覆寫）；錯誤畫面等首屏元件請直接從 core/contact 引入 */
export { CONTACT_EMAIL } from '../../core/contact'
export const EFFECTIVE_DATE = '2026-11-22'
/** 最後更新日期＝同意紀錄用的政策版本（src/core/consent.ts 的 PRIVACY_VERSION），只要改那裡一處 */
export const UPDATED_DATE = PRIVACY_VERSION

export type PolicyBlock = string | { list: string[] } | { sub: string }
export interface PolicySection {
  id: string
  heading: string
  blocks: PolicyBlock[]
}
export interface PolicyDoc {
  title: string
  eyebrow: string
  dates: { effective: string; updated: string }
  toc: string
  summaryTitle: string
  summary: string[]
  sections: PolicySection[]
}

export type PolicyLang = 'zh-TW' | 'ja' | 'en' | 'ko' | 'fr' | 'de'

/** 依介面語言決定顯示哪一份政策（完整支援六種語言，其他未知語言顯示繁體中文） */
export function policyLang(lng: string | undefined): PolicyLang {
  return lng === 'ja' || lng === 'en' || lng === 'ko' || lng === 'fr' || lng === 'de' ? lng : 'zh-TW'
}

const extra = (lang: 'ko' | 'fr' | 'de') => () => import('./policyExtra').then((m) => ({ default: m[lang] }))
const loaders: Record<PolicyLang, () => Promise<{ default: PolicyDoc }>> = {
  'zh-TW': () => import('./policy.zh-TW'),
  ja: () => import('./policy.ja'),
  en: () => import('./policy.en'),
  ko: extra('ko'),
  fr: extra('fr'),
  de: extra('de'),
}
const loaded = new Map<PolicyLang, PolicyDoc>()

/** 已經載入過的那一份（同步取得，第二次打開不用等）；還沒載入時回傳 undefined */
export const cachedPolicy = (lng: string | undefined): PolicyDoc | undefined => loaded.get(policyLang(lng))

/** 載入目前語言的政策全文（只下載需要的那一份；離線時由 Service Worker 的快取提供） */
export async function loadPolicy(lng: string | undefined): Promise<PolicyDoc> {
  const lang = policyLang(lng)
  const hit = loaded.get(lang)
  if (hit) return hit
  const doc = (await loaders[lang]()).default
  loaded.set(lang, doc)
  return doc
}
