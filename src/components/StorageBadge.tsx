import { Link } from 'react-router'
import { useTranslation } from 'react-i18next'
import { isNativeApp } from '../adapters/kv'
import { Icon } from './AcaciaIcons'
import { useOnline } from '../hooks/useOnline'
import { useSyncStore, type SyncStatus } from '../store/useSyncStore'

/** 同步狀態 → 徽章文字（tasks.storage.*）：只分「本機」「雲端」「雲端暫停」三種，細節在設定頁看 */
const KEY: Record<SyncStatus, 'local' | 'cloud' | 'paused'> = {
  signedOut: 'local',
  connecting: 'cloud',
  syncing: 'cloud',
  synced: 'cloud',
  error: 'paused',
  needsPermission: 'paused',
  accountChoice: 'paused',
  standby: 'cloud',
  resume: 'paused',
}

/**
 * 目前資料存在哪裡：本機離線儲存／已連結雲端同步（iOS App 只存在這台裝置）。
 * 點了前往設定頁（雲端同步、匯出與匯入 JSON 備份都在那裡）。
 */
export function StorageBadge() {
  const { t } = useTranslation()
  const status = useSyncStore((s) => s.status)
  const signedIn = useSyncStore((s) => s.token !== null)
  const pending = useSyncStore((s) => s.pending)
  const online = useOnline()
  // 已連結雲端但目前離線：有未上傳的修改時顯示「離線編輯中」，恢復連線後會自動先拉取雲端、合併再上傳
  const kind = isNativeApp() ? 'native' : signedIn && !online ? (pending ? 'offlinePending' : 'offline') : KEY[status]
  const cloud = kind === 'cloud'
  const offline = kind === 'offline' || kind === 'offlinePending'
  return (
    <Link
      to="/settings"
      data-storage-badge={kind}
      title={t('tasks.storage.hint')}
      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[length:calc(12px*var(--fs))] font-semibold whitespace-nowrap transition-colors ${
        cloud ? 'border-[color:var(--hc-line-cfe3d8)] bg-[color:var(--hc-bg-eef6f0)] text-sage-dark hover:bg-sage-light' : offline ? 'border-[color:var(--hc-line-e8dfcc)] bg-[color:var(--hc-bg-f7f2e8)] text-[color:var(--hc-text-6f624a)] hover:bg-[color:var(--hc-bg-f1e9d9)]' : 'border-line bg-paper text-muted hover:bg-oat'
      }`}
    >
      {cloud || offline ? <Icon name="cloud" className={`size-[1.5em] ${offline ? 'opacity-60 grayscale' : ''}`} /> : <span aria-hidden className="size-2 rounded-full bg-[color:var(--hc-bg-c9c4b6)]" />}
      {t(`tasks.storage.${kind}`)}
    </Link>
  )
}
