import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { cachedPolicy, loadPolicy, policyLang, type PolicyDoc } from '../pages/privacy/policy'

/**
 * 目前介面語言的隱私權政策全文：第一次打開時才下載那一份（已載入過就同步回傳，不閃爍）；
 * 載入中回傳 undefined。切換語言時自動換成新語言那一份。
 */
export function usePolicyDoc(): PolicyDoc | undefined {
  const { i18n } = useTranslation()
  const lng = i18n.resolvedLanguage
  const lang = policyLang(lng)
  const [loaded, setLoaded] = useState<{ lang: string; doc: PolicyDoc } | null>(null)
  const doc = cachedPolicy(lng) ?? (loaded?.lang === lang ? loaded.doc : undefined)

  useEffect(() => {
    if (cachedPolicy(lng)) return
    let alive = true
    void loadPolicy(lng)
      .then((d) => alive && setLoaded({ lang, doc: d }))
      .catch(() => {
        // 離線又沒有快取到時，Service Worker 與 boot.js 的動態載入修復會處理；這裡維持載入中
      })
    return () => {
      alive = false
    }
  }, [lng, lang])

  return doc
}
