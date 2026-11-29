import { Link } from 'react-router'
import { useTranslation } from 'react-i18next'
import { isNativeApp } from '../adapters/kv'
import { Icon } from './AcaciaIcons'
import { useSyncStore, type SyncStatus } from '../store/useSyncStore'

/** 同步狀態 → 徽章文字（tasks.storage.*）：只分「本機」「雲端」「雲端暫停」三種，細節在設定頁看 */
const KEY: Record<SyncStatus, 'local' | 'cloud' | 'paused'> = {
  signedOut: 'local',
  connecting: 'cloud',
  syncing: 'cloud',
  synced: 'cloud',
  error: 'paused',
  needsPermission: 'paused',
}

/**
 * 目前資料存在哪裡：本機離線儲存／已連結雲端同步（iOS App 只存在這台裝置）。
 * 點了前往設定頁（雲端同步、匯出與匯入 JSON 備份都在那裡）。
 */
export function StorageBadge() {
  const { t } = useTranslation()
  const status = useSyncStore((s) => s.status)
  const kind = isNativeApp() ? 'native' : KEY[status]
  const cloud = kind === 'cloud'
  return (
    <Link
      to="/settings"
      data-storage-badge={kind}
      title={t('tasks.storage.hint')}
      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[length:calc(12px*var(--fs))] font-semibold whitespace-nowrap transition-colors ${
        cloud ? 'border-[#cfe3d8] bg-[#eef6f0] text-sage-dark hover:bg-sage-light' : 'border-line bg-paper text-muted hover:bg-oat'
      }`}
    >
      {cloud ? <Icon name="cloud" className="size-[1.5em]" /> : <span aria-hidden className="size-2 rounded-full bg-[#c9c4b6]" />}
      {t(`tasks.storage.${kind}`)}
    </Link>
  )
}
