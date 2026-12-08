import { useTranslation } from 'react-i18next'
import { Button } from './Button'

/** 範例資料卡片名稱旁的小標籤，讓使用者分得出哪些不是自己加的 */
export function SampleChip() {
  const { t } = useTranslation()
  return <span className="shrink-0 rounded-md bg-[color:var(--hc-bg-f1efe9)] px-1.5 py-0.5 text-[length:calc(10px*var(--fs))] font-bold text-muted no-underline">{t('common.sample')}</span>
}

/** 清單裡有範例資料時，在清單上方提示並提供一鍵清除 */
export function SampleNotice({ count, onClear }: { count: number; onClear: () => void }) {
  const { t } = useTranslation()
  if (count === 0) return null
  return (
    <div role="note" className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-dashed border-line bg-oat px-4 py-2.5 text-[length:calc(13px*var(--fs))] text-muted">
      <span>{t('common.sampleNotice', { count })}</span>
      <Button variant="ghost" onClick={onClear}>
        {t('common.clearSamples')}
      </Button>
    </div>
  )
}
