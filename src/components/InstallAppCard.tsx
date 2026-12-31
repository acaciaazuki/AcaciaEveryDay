import { useTranslation } from 'react-i18next'
import { usePwaInstall } from '../hooks/usePwaInstall'
import { BrandMark } from './BrandMark'
import { Button } from './Button'
import { SettingsCard } from './SettingsCard'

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
  const { state, installing, install } = usePwaInstall()
  if (state === 'native') return null

  return (
    <SettingsCard title={t('install.title')} icon={<BrandMark className="size-6 shrink-0" />}>
      <div data-install-app={state}>
        <p className="text-xs leading-relaxed text-muted">{t(state === 'installed' ? 'install.installed' : 'install.intro')}</p>
      {state === 'prompt' && (
        <Button className="mt-4" disabled={installing} onClick={() => void install()}>
          {t('install.button')}
        </Button>
      )}
      {(state === 'safariMac' || state === 'ios' || state === 'unsupported') && (
        <p role="note" className="mt-4 rounded-(--radius-control) bg-sage-light px-3 py-2.5 text-[length:calc(12px*var(--fs))] leading-relaxed text-sage-dark">
          {t(`install.hint.${state}`)}
        </p>
      )}
      </div>
    </SettingsCard>
  )
}
