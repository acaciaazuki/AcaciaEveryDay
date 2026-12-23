import { useTranslation } from 'react-i18next'
import { loggedSubscriptionExpense } from '../core/subscriptions'
import type { Subscription } from '../core/schema'
import { useAppStore } from '../store/useAppStore'
import { showToast } from '../store/useToastStore'

/** 訂閱扣款記進記帳簿／取消記帳：兩個動作都有提示，按錯可以馬上反悔 */
export function useSubscriptionLog() {
  const { t } = useTranslation()

  /** 取消記帳：移除記帳簿（或歷史歸檔）裡那一筆，提示可按「復原」原樣放回 */
  const cancel = (sub: Subscription, chargeDate: string) => {
    const st = useAppStore.getState()
    const found = loggedSubscriptionExpense(sub.id, chargeDate, st.shopping, st.archives)
    if (!found) return
    const { expense, archivedPeriodStart } = found
    if (archivedPeriodStart) st.removeArchivedExpense(archivedPeriodStart, expense.id)
    else st.removeExpense(expense.id)
    showToast({
      message: t('subs.unrecordedToast', { name: sub.name, date: chargeDate }),
      action: { label: t('trash.undo'), onClick: () => useAppStore.getState().restoreExpense(expense, { archivedPeriodStart }) },
    })
  }

  const record = (sub: Subscription, chargeDate: string) => {
    if (!useAppStore.getState().recordSubscriptionExpense(sub.id, chargeDate)) return
    showToast({
      message: t('subs.recordedToast', { name: sub.name, date: chargeDate }),
      action: { label: t('common.cancel'), onClick: () => cancel(sub, chargeDate) },
    })
  }

  return { record, cancel }
}
