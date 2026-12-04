import { useTranslation } from 'react-i18next'
import { isNativeApp } from '../adapters/kv'
import { useSyncStore } from '../store/useSyncStore'
import { Icon } from './AcaciaIcons'

/**
 * 保持登入中修改了資料時才出現的小提示：修改已先存在這台裝置，按一下「繼續同步」上傳。
 * 單純瀏覽不會出現；按「稍後」就關掉，一段時間內再修改也不再打擾。
 * 放在一般提示（Toast）上方，兩者同時出現時不會疊在一起。
 */
export function ResumeSyncPrompt() {
  const { t } = useTranslation()
  const ask = useSyncStore((s) => s.askResume && s.status === 'resume')
  const resume = useSyncStore((s) => s.resume)
  const dismiss = useSyncStore((s) => s.dismissResume)
  if (!ask || isNativeApp()) return null
  return (
    <div className="pointer-events-none fixed inset-x-3 bottom-[calc(150px+env(safe-area-inset-bottom))] z-[60] grid justify-items-center min-[681px]:bottom-24 min-[681px]:left-60">
      <div
        role="dialog"
        aria-live="polite"
        aria-label={t('sync.resumePrompt')}
        data-resume-prompt
        className="pointer-events-auto flex max-w-md flex-wrap items-center gap-2 rounded-(--radius-card) border border-line bg-paper px-4 py-2.5 text-[length:calc(13px*var(--fs))] font-semibold text-sage-dark shadow-card"
      >
        <span className="grid size-6 shrink-0 place-items-center rounded-full bg-sage-light" aria-hidden>
          <Icon name="cloud" className="size-[1.1em]" />
        </span>
        <span className="min-w-0 flex-1">{t('sync.resumePrompt')}</span>
        <span className="flex shrink-0 gap-1.5">
          <button type="button" onClick={dismiss} className="rounded-full px-3 py-1 text-[length:calc(12px*var(--fs))] font-bold text-muted hover:bg-oat">
            {t('sync.resumeLater')}
          </button>
          <button
            type="button"
            data-resume-sync
            onClick={() => void resume()}
            className="rounded-full bg-sage px-3 py-1 text-[length:calc(12px*var(--fs))] font-bold text-on-sage"
          >
            {t('sync.resumeAction')}
          </button>
        </span>
      </div>
    </div>
  )
}
