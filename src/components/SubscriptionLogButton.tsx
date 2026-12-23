import { useTranslation } from 'react-i18next'
import type { Subscription } from '../core/schema'
import { useSubscriptionLog } from '../hooks/useSubscriptionLog'
import { Icon } from './AcaciaIcons'

/** 即將扣款提醒上的按鈕：還沒記帳時是「記進記帳簿」，記過之後變成「已記帳 · 取消」 */
export function SubscriptionLogButton({ sub, date, logged }: { sub: Subscription; date: string; logged: boolean }) {
  const { t } = useTranslation()
  const { record, cancel } = useSubscriptionLog()
  const base = 'inline-flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-1 text-[length:calc(11px*var(--fs))] font-bold whitespace-nowrap text-sage-dark transition hover:border-sage'
  if (!logged)
    return (
      <button type="button" onClick={() => record(sub, date)} className={`${base} border-sage/40 bg-paper hover:bg-sage-light`}>
        {t('subs.recordExpense')}
      </button>
    )
  return (
    <button type="button" data-cancel-sub-log aria-label={t('subs.unrecord', { name: sub.name })} onClick={() => cancel(sub, date)} className={`${base} border-transparent bg-sage-light`}>
      <Icon name="check" className="size-[1.1em]" />
      <span>{t('subs.recordedBadge')}</span>
      <span className="underline underline-offset-2">{t('common.cancel')}</span>
    </button>
  )
}
