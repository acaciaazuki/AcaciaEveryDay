import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { openTasks as openTaskList } from '../core/tasks'
import { useFontScale } from '../hooks/useFontScale'
import { useTranslation } from 'react-i18next'
import { Link, NavLink, Outlet, useLocation, useNavigate, useNavigation } from 'react-router'
import { Icon } from '../components/AcaciaIcons'
import type { IconName } from '../core/icons'
import { BootSplash, BrandLogo } from '../components/BrandMark'
import { CommandPaletteHost } from '../components/CommandPaletteHost'
import { ReminderBanner } from '../components/ReminderBanner'
import { LicensesLink } from '../components/LicensesLink'
import { PrivacyLink } from '../components/PrivacyLink'
import { SyncPanel } from '../components/SyncPanel'
import { useReminderMonitor } from '../hooks/useReminderMonitor'
import { useEventReminderMonitor } from '../hooks/useEventReminderMonitor'
import { useNow } from '../hooks/useNow'
import { toLocalISO } from '../core/date'
import { isDue, isLow } from '../core/inventory'
import { useNavOrder } from '../hooks/useNavOrder'
import { useAppStore } from '../store/useAppStore'
import { Button } from '../components/Button'
import { EventDialog } from '../components/LazyDialogs'
import { GlobalToast } from '../components/GlobalToast'
import { AccountSwitchDialog } from '../components/AccountSwitchDialog'
import { ResumeSyncPrompt } from '../components/ResumeSyncPrompt'
import { useConsentStore } from '../store/useConsentStore'
import { prefetchPages } from './prefetch'
import { pageAddLabelKey, quickAddWhenReady, triggerQuickAdd } from './quickAdd'
import { SearchOpenContext } from './searchContext'

// 同意面板含政策全文與授權清單，只有需要詢問時才下載
const ConsentGate = lazy(() => import('../components/ConsentGate'))

// 電腦版側欄的主導覽：生活頁裡的五項已經列在下方「收集與整理」，一點就到，所以側欄不放「生活」（手機底部導覽才有生活，因為手機沒有側欄）
const MAIN = [
  { to: '/', ico: 'today', key: 'today', end: true },
  { to: '/calendar', ico: 'calendar', key: 'calendar' },
  { to: '/tasks', ico: 'tasks', key: 'tasks' },
] as const satisfies readonly { to: string; ico: IconName; key: string; end?: boolean }[]

/**
 * 手機底部導覽只放四格：今天、行事曆、緩緩、生活。
 * 購物記帳、庫存補給、最愛地點、防遺漏提醒、訂閱續費與設定都收進「生活」頁，在這些頁面時「生活」顯示為選取狀態。
 * 「生活」頁沒有新增按鈕，所以不支援長按／雙擊快速新增。
 */
const MOBILE_TABS = [
  { to: '/', ico: 'today', label: 'nav.today', end: true },
  { to: '/calendar', ico: 'calendar', label: 'nav.calendar' },
  { to: '/tasks', ico: 'tasks', label: 'nav.mobile.tasks' },
  {
    to: '/life',
    ico: 'life',
    label: 'nav.mobile.life',
    noQuickAdd: true,
    alsoActive: ['/shopping', '/inventory', '/places', '/reminders', '/subscriptions', '/settings'],
  },
] as const satisfies readonly { to: string; ico: IconName; label: string; end?: boolean; noQuickAdd?: boolean; alsoActive?: readonly string[] }[]

const linkClass = ({ isActive }: { isActive: boolean }) =>
  `flex w-full items-center gap-3 rounded-(--radius-control) px-3 py-2.5 text-[length:calc(14px*var(--fs))] font-medium transition-colors ${
    isActive ? 'bg-sage-light text-selected' : 'text-muted hover:bg-surface hover:text-ink'
  }`

/**
 * 第一次使用或政策改版時，先顯示同意面板；同意之前不顯示 App，
 * 也不啟動定位等功能（/privacy 網址一樣顯示同意面板，政策全文照樣可以閱讀）。
 */
export function Layout() {
  const status = useConsentStore((s) => s.status)
  const { t } = useTranslation()
  if (status === 'accepted') return <AppShell />
  // 讀取同意紀錄、或同意面板還在下載時，顯示相思樹載入畫面（和 index.html 的 #boot-splash 同一張圖）
  const splash = <BootSplash label={t('app.loading')} />
  if (status === 'loading') return splash
  return (
    <div className="min-h-dvh bg-oat">
      <Suspense fallback={splash}>
        <ConsentGate />
      </Suspense>
    </div>
  )
}

function AppShell() {
  const { t } = useTranslation()
  // 回收桶裡的待辦不算
  const openTasks = useAppStore((s) => openTaskList(s.tasks).length)
  const todayISO = toLocalISO(useNow())
  // 側邊欄提示：要汰換／即期或待補貨的用品數
  const invLow = useAppStore((s) => s.inventory.filter(isLow).length)
  const invAlerts = useAppStore((s) => s.inventory.filter((x) => isLow(x) || isDue(x, todayISO)).length)
  const collect = useNavOrder('collect')
  const [searchOpen, setSearchOpen] = useState(false)
  // 側邊欄「＋ 新增行程」：任何頁面都能直接新增今天的行程
  const [adding, setAdding] = useState(false)
  useFontScale()
  useReminderMonitor()
  useEventReminderMonitor()
  // 畫面顯示後，閒置時先下載其他頁面的程式，之後切換頁面不用等
  useEffect(() => prefetchPages(), [])
  // 全站單鍵快捷鍵 N：未聚焦輸入框且沒有開啟對話框時，直接觸發當頁右上角的主新增按鈕（例如記帳頁開「＋ 新增記帳」、最愛地點開「＋ 新增地點」）；設定頁等無當頁新增鈕時開「新增行程」
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || e.isComposing) return
      if (e.key !== 'n' && e.key !== 'N') return
      const target = e.target
      if (target instanceof HTMLElement && (target.isContentEditable || /^(?:INPUT|TEXTAREA|SELECT)$/.test(target.tagName) || target.closest('[contenteditable="true"]'))) return
      if (document.querySelector('[role="dialog"]')) return
      e.preventDefault()
      triggerQuickAdd(() => setAdding(true))
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  const { pathname } = useLocation()
  const openSearch = useCallback(() => setSearchOpen(true), [])
  // 底部導覽列長按其他分頁時：先切過去，等那一頁畫好（目前網址已是那一頁）再打開它的新增表單
  const pathRef = useRef(pathname)
  useEffect(() => {
    pathRef.current = pathname
  }, [pathname])
  const navigate = useNavigate()
  const cancelPending = useRef<(() => void) | null>(null)
  useEffect(() => () => cancelPending.current?.(), [])
  const quickAddOn = useCallback(
    (to: string, active: boolean) => {
      cancelPending.current?.()
      if (active) {
        triggerQuickAdd(() => setAdding(true))
        return
      }
      navigate(to)
      cancelPending.current = quickAddWhenReady(() => pathRef.current === to)
    },
    [navigate],
  )
  // 側邊欄主按鈕：有自己新增按鈕的頁面（例如記帳簿）就開那一頁的新增表單，其他頁面開新增行程
  const pageAddKey = pageAddLabelKey(pathname)
  const sidebarAdd = () => {
    cancelPending.current?.()
    if (!pageAddKey) {
      setAdding(true)
      return
    }
    // 頁面程式還在下載、新增按鈕還沒出現時，等它畫好再按，不改開別的表單
    if (!triggerQuickAdd()) {
      const here = pathname
      cancelPending.current = quickAddWhenReady(() => pathRef.current === here)
    }
  }
  // 行事曆撐滿視窗高度、最寬 2000px，月曆才放得下較多行程
  const wide = pathname.startsWith('/calendar')
  // 今天頁（儀表板）跟行事曆一樣最寬 2000px，寬螢幕不會在右邊空一大塊
  const dashboard = pathname === '/'
  // 庫存與提醒頁套用自己的清爽色調（index.css 的 [data-page='inventory']）；其他頁面不受影響
  const inventory = pathname.startsWith('/inventory')
  const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform)

  return (
    <div className={`min-h-dvh ${inventory ? 'bg-oat' : ''}`} data-page={inventory ? 'inventory' : undefined}>
      <PageLoadingBar />
      <aside className={`fixed inset-y-0 left-0 z-10 hidden w-60 flex-col border-r border-line px-4 py-6 min-[681px]:flex ${inventory ? 'bg-(--inv-sidebar)' : 'bg-paper'}`}>
        <BrandLogo name={t('app.name')} className="px-2.5 pb-6" />
        <Button size="page" onClick={sidebarAdd} data-sidebar-add={pageAddKey ?? 'event'} className="mb-3 w-full">
          {t(pageAddKey ?? 'today.addEvent')}
        </Button>
        <button
          type="button"
          onClick={() => setSearchOpen(true)}
          className="mb-4 flex items-center gap-2 rounded-(--radius-control) border border-line bg-field px-3 py-2 text-left text-xs text-muted hover:border-sage"
        >
          <Icon name="search" className="text-sage" />
          <span className="min-w-0 flex-1 truncate">{t('search.button')}</span>
          <kbd className="rounded border border-line bg-paper px-1.5 text-[length:calc(10px*var(--fs))]">{isMac ? '⌘K' : 'Ctrl K'}</kbd>
        </button>
        <nav className="grid gap-1">
          {MAIN.map((n) => (
            <NavLink key={n.to} to={n.to} end={'end' in n} className={linkClass} title={n.key === 'tasks' ? t('nav.tasksHint') : undefined}>
              <Icon name={n.ico} className="size-[1.9em]" />
              {n.key === 'tasks' ? (
                // 「緩緩」保留品牌名稱，下方補一行「待辦清單」讓第一次使用的人一看就懂；只是視覺提示，連結名稱維持「緩緩」
                <span className="flex min-w-0 flex-col leading-tight">
                  {t('nav.tasks')}
                  <span aria-hidden data-nav-hint className="text-[length:calc(10px*var(--fs))] font-medium text-muted">
                    {t('nav.tasksHint')}
                  </span>
                </span>
              ) : (
                t(`nav.${n.key}`)
              )}
              {n.key === 'tasks' && (
                <span className="ml-auto rounded-full bg-[color:var(--hc-bg-f1f4f2)] px-2 py-0.5 text-[length:calc(10px*var(--fs))] font-bold text-[color:var(--hc-text-8c9993)]">{openTasks}</span>
              )}
            </NavLink>
          ))}
        </nav>
        <div className="group/collect flex items-center px-3 pt-4 pb-2">
          <span className="flex-1 text-[length:calc(10px*var(--fs))] font-bold tracking-[1.5px] text-[color:var(--hc-text-a4afaa)] uppercase">{t('nav.sectionCollect')}</span>
          {/* 低調的排序入口：滑過或用 Tab 移到時才明顯 */}
          <Link
            to="/settings#nav-order"
            title={t('settings.navOrder.edit')}
            aria-label={t('settings.navOrder.edit')}
            className="rounded-full px-1.5 text-[length:calc(10px*var(--fs))] font-semibold text-[color:var(--hc-text-c2cbc6)] transition-colors group-hover/collect:text-[color:var(--hc-text-8c9993)] hover:bg-sage-light hover:text-sage-dark focus-visible:text-sage-dark"
          >
            {t('settings.navOrder.editShort')}
          </Link>
        </div>
        <nav className="grid gap-1">
          {collect.map((n) => (
            <NavLink key={n.key} to={n.to} className={linkClass}>
              <Icon name={n.ico} className="size-[1.9em]" />
              {t(`nav.${n.key}`)}
              {n.key === 'inventory' && invAlerts > 0 && (
                <span className="ml-auto rounded-full bg-[color:var(--hc-bg-ffe6d1)] px-2 py-0.5 text-[length:calc(10px*var(--fs))] font-bold text-[color:var(--hc-text-b4532a)]" title={t('inv.navBadgeDetail', { count: invAlerts, low: invLow, due: invAlerts - invLow })}>
                  {invAlerts}
                </span>
              )}
            </NavLink>
          ))}
        </nav>
        <div className="mt-auto grid gap-3">
          <div className="rounded-(--radius-card) border border-line p-3">
            <SyncPanel />
          </div>
        <nav className="grid gap-1">
          <NavLink to="/settings" className={linkClass}>
            <Icon name="settings" className="size-[1.9em]" />
            {t('nav.settings')}
          </NavLink>
        </nav>
        <div className="-mt-2 flex flex-wrap gap-x-3 px-3">
          <PrivacyLink />
          <LicensesLink />
        </div>
        </div>
      </aside>

      {/* 行事曆在所有寬度撐滿視窗高度：main 變成直向 flex、至少一個視窗高（手機的底部內距預留導覽列約 57px 與安全區域，月曆底部距導覽列約 15px；平板與桌面底部留白縮成 24px）；內容放不下時整頁照常捲動 */}
      <main
        className={`mx-auto ${wide ? 'flex min-h-dvh max-w-[2000px] flex-col pb-[calc(72px+env(safe-area-inset-bottom))] min-[681px]:pb-6' : `${dashboard ? 'max-w-[2000px]' : 'max-w-[1400px]'} pb-[calc(88px+env(safe-area-inset-bottom))] min-[681px]:pb-16`} px-3.5 pt-4 min-[681px]:ml-60 min-[681px]:px-6 min-[1001px]:px-9`}
      >
        {/* 手機版搜尋鈕排在各頁頁首（PageHead／TodayHero）的右側按鈕列裡，不再浮動在右上角 */}
        <SearchOpenContext.Provider value={openSearch}>
          <Outlet />
        </SearchOpenContext.Provider>
      </main>
      <CommandPaletteHost open={searchOpen} onOpenChange={setSearchOpen} />
      {adding && <EventDialog event={null} date={todayISO} onClose={() => setAdding(false)} />}
      <ReminderBanner />
      <GlobalToast />
      <AccountSwitchDialog />
      <ResumeSyncPrompt />

      <nav className="fixed inset-x-0 bottom-0 z-30 flex justify-around border-t border-line bg-paper px-3 pt-2 pb-[calc(8px+env(safe-area-inset-bottom))] shadow-[0_-4px_20px_#29483a08] min-[681px]:hidden">
        {MOBILE_TABS.map((n) => (
          <MobileTabLink
            key={n.to}
            to={n.to}
            end={'end' in n}
            ico={n.ico}
            label={t(n.label)}
            pathname={pathname}
            onQuickAdd={'noQuickAdd' in n ? undefined : quickAddOn}
            alsoActive={'alsoActive' in n ? n.alsoActive : undefined}
            alert={n.to === '/life' && invAlerts > 0 ? t('inv.navBadge', { count: invAlerts }) : undefined}
          />
        ))}
      </nav>
    </div>
  )
}

/** 長按多久算「長按」（毫秒）、手指移動超過幾 px 就取消、雙擊的間隔上限（毫秒） */
export const LONG_PRESS_MS = 420
const LONG_PRESS_MOVE_PX = 10
export const DOUBLE_TAP_MS = 320

/**
 * 手機底部導覽列的分頁連結：一般點按照常切換分頁；另外支援兩個快速新增手勢——
 * - 已在這個分頁時，320ms 內連點兩下：打開當頁的新增表單
 * - 長按約 420ms（手指移動超過 10px 取消）：已在這個分頁就直接打開新增表單；在其他分頁則先切過去，畫面好了再打開
 * 長按觸發時擋掉瀏覽器的長按選單，放開後也不會再當成一般點按。
 */
function MobileTabLink({
  to,
  end,
  ico,
  label,
  pathname,
  onQuickAdd,
  alsoActive,
  alert,
}: {
  to: string
  end?: boolean
  ico: IconName
  label: string
  pathname: string
  /** 沒傳時不支援長按／雙擊快速新增（例如「生活」頁沒有新增按鈕） */
  onQuickAdd?: (to: string, active: boolean) => void
  /** 在這些頁面時也顯示為選取狀態（例如收進「生活」的各功能頁） */
  alsoActive?: readonly string[]
  /** 有傳時在圖示右上角加小圓點，文字給螢幕閱讀器 */
  alert?: string
}) {
  const matches = (p: string) => pathname === p || pathname.startsWith(`${p}/`)
  const active = end ? pathname === to : matches(to) || (alsoActive?.some(matches) ?? false)
  const press = useRef<{ x: number; y: number; timer: ReturnType<typeof setTimeout> } | null>(null)
  const fired = useRef(false)
  const lastTap = useRef(0)
  const cancel = () => {
    if (press.current) clearTimeout(press.current.timer)
    press.current = null
  }
  useEffect(() => cancel, [])
  return (
    <NavLink
      to={to}
      end={end}
      data-mobile-tab={to}
      className={`relative grid min-w-[calc(56px*var(--fs))] touch-manipulation justify-items-center gap-0.5 px-1 text-[length:calc(10px*var(--fs))] font-medium select-none [-webkit-touch-callout:none] ${active ? 'text-selected' : 'text-muted'}`}
      onPointerDown={(e) => {
        fired.current = false
        cancel()
        if (!onQuickAdd) return
        press.current = {
          x: e.clientX ?? 0,
          y: e.clientY ?? 0,
          timer: setTimeout(() => {
            press.current = null
            fired.current = true
            lastTap.current = 0
            onQuickAdd?.(to, active)
          }, LONG_PRESS_MS),
        }
      }}
      onPointerMove={(e) => {
        const p = press.current
        if (p && Math.hypot((e.clientX ?? 0) - p.x, (e.clientY ?? 0) - p.y) > LONG_PRESS_MOVE_PX) cancel()
      }}
      onPointerUp={cancel}
      onPointerCancel={cancel}
      onPointerLeave={cancel}
      onContextMenu={(e) => {
        if (fired.current || press.current) e.preventDefault()
      }}
      onClick={(e) => {
        // 長按已經處理過了：放開時的這一下不再切換分頁
        if (fired.current) {
          e.preventDefault()
          fired.current = false
          return
        }
        const now = Date.now()
        if (onQuickAdd && active && lastTap.current && now - lastTap.current <= DOUBLE_TAP_MS) {
          e.preventDefault()
          lastTap.current = 0
          onQuickAdd(to, true)
          return
        }
        lastTap.current = active ? now : 0
      }}
    >
      <Icon name={ico} className="size-[2.4em]" />
      {label}
      {alert && <span aria-hidden className="absolute top-0 right-2 size-2 rounded-full bg-[color:var(--hc-text-b4532a)]" />}
      {alert && <span className="sr-only">{alert}</span>}
    </NavLink>
  )
}

/**
 * 切換頁面時，新頁面的程式還在下載就在畫面最上方顯示進度條，
 * 讓人知道有按到、正在載入（不然畫面停在原頁，看起來像沒反應）。很快載完時（0.15 秒內）不顯示，避免閃一下。
 */
function PageLoadingBar() {
  const { t } = useTranslation()
  const loading = useNavigation().state === 'loading'
  if (!loading) return null
  return (
    <div role="progressbar" aria-label={t('app.loading')} data-page-loading className="pointer-events-none fixed inset-x-0 top-0 z-[70] h-[3px] overflow-hidden opacity-0 animate-[page-loading-in_0s_150ms_forwards]">
      <div className="h-full w-1/3 rounded-full bg-sage animate-[page-loading_1.1s_ease-in-out_infinite]" />
    </div>
  )
}
