import { useState, useSyncExternalStore } from 'react'
import { useTranslation } from 'react-i18next'
import { currentInstallState, promptInstall, subscribeInstall } from '../pwa/install'
import { BrandMark } from './BrandMark'
import { Button } from './Button'

/**
 * 設定頁「安裝到電腦桌面」：溫和、不打擾的安裝入口（不會自己跳出來）。
 * - Chrome／Edge：按鈕直接跳出系統安裝視窗
 * - macOS Safari：提示「分享 → 加入 Dock」；iPhone／iPad：「分享 → 加入主畫面」
 * - 已經在桌面 App 裡：顯示「目前已是桌面應用程式版本」
 * - 不支援安裝的瀏覽器：建議改用 Chrome 或 Edge
 * iOS App（Capacitor）本來就是 App，整個區塊不顯示。
 */
export function InstallAppCard() {
  const { t } = useTranslation()
  const state = useSyncExternalStore(subscribeInstall, currentInstallState, currentInstallState)
  const [busy, setBusy] = useState(false)
  if (state === 'native') return null

  return (
    <section data-install-app={state} className="rounded-(--radius-card) bg-paper p-6 shadow-card">
      <div className="flex items-start gap-3">
        <BrandMark className="mt-0.5 size-9 shrink-0" />
        <div className="min-w-0 flex-1">
          <h2 className="font-bold">{t('install.title')}</h2>
          <p className="mt-1 text-xs leading-relaxed text-muted">{t(state === 'installed' ? 'install.installed' : 'install.intro')}</p>
        </div>
      </div>
      {state === 'prompt' && (
        <Button
          className="mt-4"
          disabled={busy}
          onClick={async () => {
            setBusy(true)
            try {
              await promptInstall()
            } finally {
              setBusy(false)
            }
          }}
        >
          {t('install.button')}
        </Button>
      )}
      {(state === 'safariMac' || state === 'ios' || state === 'unsupported') && (
        <p role="note" className="mt-4 rounded-(--radius-control) bg-sage-light px-3 py-2.5 text-[length:calc(12px*var(--fs))] leading-relaxed text-sage-dark">
          {t(`install.hint.${state}`)}
        </p>
      )}
    </section>
  )
}
