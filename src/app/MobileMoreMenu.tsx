import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { NavLink, useLocation } from 'react-router'
import { Icon } from '../components/AcaciaIcons'
import { Dialog } from '../components/Dialog'
import { LicensesLink } from '../components/LicensesLink'
import { PrivacyLink } from '../components/PrivacyLink'
import { useNavOrder } from '../hooks/useNavOrder'

/** 手機底部導覽已經有的項目，「更多」裡不重複列出 */
const IN_BAR = new Set(['shopping'])

/**
 * 手機底部導覽最右邊的「更多」：列出放不進底部導覽的頁面（防遺漏提醒、訂閱、庫存，依使用者在側邊欄排的順序）與設定。
 * 目前在這些頁面時「更多」顯示為選取狀態；用品需要補貨時加一個小圓點提示。
 */
export function MobileMoreMenu({ invAlerts }: { invAlerts: number }) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const { pathname } = useLocation()
  const items = [...useNavOrder('collect').filter((n) => !IN_BAR.has(n.key)), { key: 'settings', to: '/settings', ico: 'settings' as const }]
  const active = items.some((n) => pathname.startsWith(n.to))

  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        data-mobile-more
        onClick={() => setOpen(true)}
        className={`relative grid justify-items-center gap-0.5 px-1 text-[length:calc(10px*var(--fs))] font-semibold ${active ? 'text-sage-dark' : 'text-[color:var(--hc-text-9aa6a0)]'}`}
      >
        <Icon name="more" className="size-[2.4em]" />
        {t('nav.mobile.more')}
        {invAlerts > 0 && <span aria-hidden className="absolute top-0 right-1 size-2 rounded-full bg-[color:var(--hc-text-b4532a)]" />}
        {invAlerts > 0 && <span className="sr-only">{t('inv.navBadge', { count: invAlerts })}</span>}
      </button>
      <Dialog open={open} onOpenChange={setOpen} title={t('nav.mobile.moreTitle')}>
        <nav aria-label={t('nav.mobile.moreTitle')} className="grid gap-1">
          {items.map((n) => (
            <NavLink
              key={n.key}
              to={n.to}
              onClick={() => setOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-(--radius-control) px-3 py-3 text-sm font-semibold ${isActive ? 'bg-sage-light text-sage-dark' : 'text-ink hover:bg-sage-light/60'}`
              }
            >
              <Icon name={n.ico} className="size-[1.9em]" />
              {t(`nav.${n.key}`)}
              {n.key === 'inventory' && invAlerts > 0 && (
                <span className="ml-auto rounded-full bg-[color:var(--hc-bg-ffe6d1)] px-2 py-0.5 text-[length:calc(10px*var(--fs))] font-bold text-[color:var(--hc-text-b4532a)]">
                  {t('inv.navBadge', { count: invAlerts })}
                </span>
              )}
            </NavLink>
          ))}
        </nav>
        <div className="mt-4 flex flex-wrap gap-x-3 border-t border-line px-3 pt-3">
          <PrivacyLink />
          <LicensesLink />
        </div>
      </Dialog>
    </>
  )
}
