import { Icon } from './AcaciaIcons'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from './Button'
import { Dialog } from './Dialog'
import { cleanLegacyCloudFiles, deleteCloudDataAndDisconnect, signOutAndClearDevice } from '../store/deleteAllData'
import { useSyncStore } from '../store/useSyncStore'
import { accountInitial } from '../core/accountHash'
import { TIME_24 } from '../core/time'
import { isNativeApp } from '../adapters/kv'
import { preloadGis } from '../adapters/googleAuth'

/**
 * 側欄底部與設定頁的同步狀態與登入按鈕。
 * 側欄（showHelp 為 false）精簡顯示：同步狀態本身就是「立即同步」按鈕，沒有登出按鈕（避免誤按）；
 * 登出與雲端資料管理只放在設定頁的帳號區（showHelp）。
 * iOS App 目前不支援 Google 登入（Google 不允許在 App 內嵌的網頁做 OAuth）：不顯示登入按鈕，改成說明只有本機與 iCloud 備份有效。
 */
export function SyncPanel({ showHelp = false }: { showHelp?: boolean }) {
  const { t, i18n } = useTranslation()
  const { status, profile, token, lastSyncedAt, connect, reauthorize, resume, disconnect, push } = useSyncStore()
  const signedIn = status !== 'signedOut' && status !== 'connecting'
  const hasCloudToken = token !== null
  const native = isNativeApp()
  const [askSignOut, setAskSignOut] = useState(false)
  const [cloudBusy, setCloudBusy] = useState(false)
  const [cloudMsg, setCloudMsg] = useState('')
  const initial = signedIn ? accountInitial(profile?.name) : null
  // 保持登入：有權杖或正等著按「繼續同步」時，名字旁顯示小標記
  const asleep = status === 'standby' || status === 'resume'
  const keeping = !native && (hasCloudToken || asleep)

  // 保持登入中：先載入 Google 登入程式，按「繼續同步」時才能立刻開啟 Google 視窗（不會被當成彈出廣告擋下）
  useEffect(() => {
    if (asleep) preloadGis()
  }, [asleep])
  // 側欄：已登入且可正常同步時，狀態文字可以點擊立即同步
  // 保持登入待命中（沒有權杖、也沒有待上傳的修改）也一樣：點一下就重新取得權杖並同步
  const canSyncNow = !showHelp && !native && ((hasCloudToken && (status === 'synced' || status === 'syncing')) || status === 'standby')
  const syncingNow = status === 'syncing'

  const statusText = {
    signedOut: native ? t('sync.nativeStatus') : t('sync.localOnly'),
    connecting: t('sync.connecting'),
    syncing: t('sync.syncing'),
    synced: t('sync.synced', { time: lastSyncedAt ? new Intl.DateTimeFormat(i18n.resolvedLanguage, TIME_24).format(lastSyncedAt) : '' }),
    error: t('sync.error'),
    needsPermission: t('sync.needsPermission'),
    accountChoice: t('sync.accountChoice'),
    standby: t('sync.standby'),
    resume: t('sync.resume'),
  }[status]

  const onCleanLegacy = async () => {
    setCloudBusy(true)
    setCloudMsg('')
    try {
      const { deleted } = await cleanLegacyCloudFiles()
      setCloudMsg(deleted > 0 ? t('sync.cloudManage.legacyDone', { count: deleted }) : t('sync.cloudManage.legacyEmpty'))
    } catch (e) {
      console.error('清理舊版雲端檔失敗', e)
      setCloudMsg(t('sync.cloudManage.fail'))
    } finally {
      setCloudBusy(false)
    }
  }

  const onClearCloudKeepLocal = async () => {
    if (!window.confirm(t('sync.cloudManage.clearConfirm'))) return
    setCloudBusy(true)
    setCloudMsg('')
    try {
      await deleteCloudDataAndDisconnect()
      setCloudMsg(t('sync.cloudManage.clearDone'))
    } catch (e) {
      console.error('清除雲端副本失敗', e)
      setCloudMsg(t('sync.cloudManage.fail'))
    } finally {
      setCloudBusy(false)
    }
  }

  return (
    <div className="grid gap-3">
      <div className="flex items-center gap-3">
        <div className="grid size-9 shrink-0 place-items-center overflow-hidden rounded-full bg-mint text-lg">
          {initial ? (
            <span aria-hidden data-testid="account-initial" className="text-[length:calc(13px*var(--fs))] font-extrabold text-sage-dark select-none">
              {initial}
            </span>
          ) : (
            <Icon name="user" className="size-[70%] text-[color:var(--hc-text-5f7a70)]" />
          )}
        </div>
        <div className="min-w-0">
          <div className="flex min-w-0 items-center gap-1.5">
            <strong className="block truncate text-[length:calc(13px*var(--fs))]">{signedIn ? profile?.name || t('sync.user') : t('sync.guest')}</strong>
            {keeping && (
              <span
                data-keep-signed-in
                title={t('sync.keepSignedInHint')}
                className="shrink-0 rounded-full bg-sage-light px-1.5 py-px text-[length:calc(10px*var(--fs))] font-bold whitespace-nowrap text-sage-dark"
              >
                {t('sync.keepSignedIn')}
              </span>
            )}
          </div>
          {canSyncNow ? (
            <button
              type="button"
              data-sync-now
              disabled={syncingNow}
              onClick={() => void (status === 'standby' ? resume() : push())}
              title={t('sync.syncNowHint')}
              // 側欄只有 240px：狀態文字可以換行，不截斷成「雲端可…」；「立即同步」不夠放時整個移到下一行
              className="group flex max-w-full flex-wrap items-center gap-x-1 gap-y-0.5 rounded text-left text-[length:calc(11px*var(--fs))] leading-snug text-muted hover:text-sage-dark disabled:cursor-wait"
            >
              <Icon name="recurring" className={`size-[1.2em] shrink-0 ${syncingNow ? 'animate-spin text-sage' : ''}`} />
              <span role="status" className="min-w-0 break-words">
                {statusText}
              </span>
              {!syncingNow && <span className="shrink-0 font-bold whitespace-nowrap text-sage group-hover:text-sage-dark">· {t('sync.syncNow')}</span>}
            </button>
          ) : (
            <small role="status" className="block text-[length:calc(11px*var(--fs))] text-muted">
              {statusText}
            </small>
          )}
        </div>
      </div>
      {showHelp && !native && <p className="text-xs leading-relaxed text-muted">{t('sync.help')}</p>}
      {status === 'needsPermission' && (
        <p role="alert" className="rounded-(--radius-control) bg-sage-light px-3 py-2 text-[length:calc(11px*var(--fs))] leading-relaxed text-sage-dark">
          {t('sync.needsPermissionHelp')}
        </p>
      )}
      {status === 'resume' && showHelp && (
        <p role="note" data-resume-help className="rounded-(--radius-control) bg-sage-light px-3 py-2 text-[length:calc(11px*var(--fs))] leading-relaxed text-sage-dark">
          {t('sync.resumeHelp')}
        </p>
      )}
      {native ? (
        <p role="note" data-native-sync-notice className="rounded-(--radius-control) bg-sage-light px-3 py-2 text-[length:calc(11px*var(--fs))] leading-relaxed text-sage-dark">
          {t('sync.nativeNotice')}
        </p>
      ) : (
        // 側欄已同步時沒有任何按鈕：empty:hidden 讓空的這一列不佔間距
        <div className="flex gap-2 empty:hidden">
          {signedIn ? (
            <>
              {status === 'needsPermission' && (
                <button type="button" onClick={() => void reauthorize()} className="flex-1 rounded-(--radius-control) bg-sage px-3 py-2 text-xs font-bold text-on-sage">
                  {t('sync.grantPermission')}
                </button>
              )}
              {(status === 'resume' || (status === 'standby' && showHelp)) && (
                <button type="button" data-resume-sync onClick={() => void resume()} className="flex-1 rounded-(--radius-control) bg-sage px-3 py-2 text-xs font-bold text-on-sage">
                  {t('sync.resumeAction')}
                </button>
              )}
              {status === 'error' && (
                <button type="button" onClick={() => void push()} className="flex-1 rounded-(--radius-control) bg-sage px-3 py-2 text-xs font-bold text-on-sage">
                  {t('sync.retry')}
                </button>
              )}
              {/* 登出只放在設定頁帳號區，側欄不放，避免誤按 */}
              {showHelp && (
                <button
                  type="button"
                  disabled={cloudBusy}
                  onClick={() => setAskSignOut(true)}
                  className="flex-1 rounded-(--radius-control) border border-line bg-paper px-3 py-2 text-xs font-bold text-muted hover:bg-oat disabled:opacity-60"
                >
                  {t('sync.signOut')}
                </button>
              )}
            </>
          ) : (
            <button
              type="button"
              disabled={status === 'connecting'}
              onClick={() => void connect(true)}
              className="flex-1 rounded-(--radius-control) bg-sage-light px-3 py-2 text-xs font-bold text-sage-dark hover:bg-mint disabled:opacity-60"
            >
              {t('sync.signIn')}
            </button>
          )}
        </div>
      )}
      {showHelp && !native && hasCloudToken && (
        <div className="mt-1 grid gap-2.5 border-t border-line pt-3">
          <div className="grid gap-1">
            <h3 className="text-xs font-bold">{t('sync.cloudManage.title')}</h3>
            <p className="text-[length:calc(11px*var(--fs))] leading-relaxed text-muted">{t('sync.cloudManage.help')}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="ghost" data-testid="clean-legacy-cloud" disabled={cloudBusy} onClick={() => void onCleanLegacy()}>
              {t('sync.cloudManage.cleanLegacy')}
            </Button>
            <Button variant="danger" data-testid="clear-cloud-keep-local" disabled={cloudBusy} onClick={() => void onClearCloudKeepLocal()}>
              {cloudBusy ? t('sync.cloudManage.clearing') : t('sync.cloudManage.clearKeepLocal')}
            </Button>
          </div>
        </div>
      )}
      {showHelp && cloudMsg && (
        <p role="status" className="text-xs text-sage-dark">
          {cloudMsg}
        </p>
      )}
      {askSignOut && <SignOutDialog synced={status === 'synced'} onClose={() => setAskSignOut(false)} onKeepData={() => void disconnect()} />}
    </div>
  )
}

/**
 * 登出確認：可以只中斷雲端連結（資料留在這台電腦），或在共用電腦上一併清除這台電腦的所有本機資料。
 * 兩種都會向 Google 撤銷這次的授權；雲端（Drive）上的資料都不會被刪除。
 */
function SignOutDialog({ synced, onClose, onKeepData }: { synced: boolean; onClose: () => void; onKeepData: () => void }) {
  const { t } = useTranslation()
  const [busy, setBusy] = useState(false)
  return (
    <Dialog open onOpenChange={(o) => !o && !busy && onClose()} title={t('sync.signOutTitle')}>
      <p className="mb-4 text-[length:calc(13px*var(--fs))] leading-relaxed text-muted">{t('sync.signOutIntro')}</p>
      <div className="grid gap-2.5">
        <Button
          variant="ghost"
          disabled={busy}
          className="text-left"
          onClick={() => {
            onKeepData()
            onClose()
          }}
        >
          {t('sync.signOutKeep')}
          <small className="mt-0.5 block font-normal text-muted">{t('sync.signOutKeepHint')}</small>
        </Button>
        <Button
          variant="danger"
          disabled={busy}
          className="text-left"
          onClick={async () => {
            if (!window.confirm(t(synced ? 'sync.signOutClearConfirm' : 'sync.signOutClearConfirmUnsynced'))) return
            setBusy(true)
            try {
              await signOutAndClearDevice()
            } finally {
              setBusy(false)
              onClose()
            }
          }}
        >
          {busy ? t('sync.signOutClearing') : t('sync.signOutClear')}
          <small className="mt-0.5 block font-normal text-[color:var(--hc-text-a0594a)]">{t('sync.signOutClearHint')}</small>
        </Button>
      </div>
      <div className="mt-4 flex justify-end">
        <Button variant="ghost" disabled={busy} onClick={onClose}>
          {t('common.cancel')}
        </Button>
      </div>
    </Dialog>
  )
}
