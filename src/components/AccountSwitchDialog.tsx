import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useSyncStore, type AccountChoice } from '../store/useSyncStore'
import { Button } from './Button'
import { Dialog } from './Dialog'

/**
 * 換帳號確認：登入的 Google 帳號跟這台裝置上次同步的不同，而且本機有資料時，同步會先暫停，請使用者選擇：
 * - 改用新帳號的雲端資料：先清掉這台裝置上的舊帳號資料（共用電腦不會把前一個人的行程、記帳混進新帳號）
 * - 把這台裝置目前的資料合併進新帳號（原本離線使用、或刻意搬家）
 * 關掉視窗等於取消登入，不會合併任何資料。
 */
export function AccountSwitchDialog() {
  const { t } = useTranslation()
  const status = useSyncStore((s) => s.status)
  const name = useSyncStore((s) => s.profile?.name)
  const resolve = useSyncStore((s) => s.resolveAccountChoice)
  const [busy, setBusy] = useState(false)
  if (status !== 'accountChoice') return null

  const choose = async (choice: AccountChoice) => {
    setBusy(true)
    try {
      await resolve(choice)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && !busy && void choose('cancel')} title={t('sync.accountSwitch.title')}>
      <p className="mb-4 text-[length:calc(13px*var(--fs))] leading-relaxed text-muted">{t('sync.accountSwitch.intro', { name: name || t('sync.user') })}</p>
      <div className="grid gap-2.5">
        <Button variant="ghost" disabled={busy} className="text-left" onClick={() => void choose('useCloud')}>
          {t('sync.accountSwitch.useCloud')}
          <small className="mt-0.5 block font-normal text-muted">{t('sync.accountSwitch.useCloudHint')}</small>
        </Button>
        <Button variant="ghost" disabled={busy} className="text-left" onClick={() => void choose('merge')}>
          {t('sync.accountSwitch.merge')}
          <small className="mt-0.5 block font-normal text-muted">{t('sync.accountSwitch.mergeHint')}</small>
        </Button>
      </div>
      <div className="mt-4 flex justify-end">
        <Button variant="ghost" disabled={busy} onClick={() => void choose('cancel')}>
          {t('sync.accountSwitch.cancel')}
        </Button>
      </div>
    </Dialog>
  )
}
