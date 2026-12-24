import type { TFunction } from 'i18next'
import { useCallback, useId, useRef, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Icon, IconBadge } from '../components/AcaciaIcons'
import { suggestedRestockQty } from '../core/shoppingBridge'
import { Button } from '../components/Button'
import { PageAddButton } from '../components/IconButton'
import { Dialog } from '../components/Dialog'
import { Field } from '../components/Field'
import { IconSelect, type IconOption } from '../components/IconSelect'
import { CustomCatEditor, InvCategoryDialog } from '../components/InvCategoryManager'
import { CardColorPicker } from '../components/CardColorPicker'
import { PageHead } from '../components/PageHead'
import { subtle, useCardStyle } from '../hooks/useCardStyle'
import { Toast } from '../components/Toast'
import { toLocalISO } from '../core/date'
import {
  DUE_SOON_DAYS,
  dueTone,
  isLow,
  isTopPriority,
  matchesQuery,
  nearestDue,
  needsAttention,
  restockQty,
  shoppingLink,
  sortInventory,
  sortInventoryByName,
  tracksExpiry,
  type DueInfo,
  type DueTone,
  UNIT_MAX,
  unitOptions,
} from '../core/inventory'
import { isCustomInvCat } from '../core/invCategories'
import type { InventoryItem } from '../core/schema'
import { useInvCategories } from '../hooks/useInvCategories'
import { useNow } from '../hooks/useNow'
import { useOpenFromUrl } from '../hooks/useOpenFromUrl'
import { useAppStore, type InventoryInput } from '../store/useAppStore'
import { useThemedColors } from '../theme/useThemedColors'

const badge = 'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[length:calc(11px*var(--fs))] font-bold whitespace-nowrap'

/**
 * 狀態標籤配色（顏色只是輔助，標籤一定有文字）：
 * 陶土＝已逾期／3 天內、黃＝7 天內、藍＝還早、薰衣草灰紫＝待補貨、綠＝庫存充足
 */
const TONE: Record<DueTone | 'low' | 'enough', string> = {
  overdue: 'bg-(--inv-urgent-bg) text-(--inv-urgent-text)',
  urgent: 'bg-(--inv-urgent-bg) text-(--inv-urgent-text)',
  soon: 'bg-weekend text-[color:var(--hc-text-7a6232)]',
  ok: 'bg-[color:var(--hc-bg-e0f2fe)] text-[color:var(--hc-text-1d6fa5)]',
  low: 'bg-(--inv-restock-bg) text-(--inv-restock-text)',
  enough: 'bg-(--inv-enough-bg) text-(--inv-enough-text)',
}

/** 用品列內操作按鈕：高度、圓角、字級統一，觸控也夠大（至少 40px 高） */
const actionBtn = 'inline-flex min-h-10 items-center justify-center gap-1 rounded-full px-3 py-1.5 text-[length:calc(12px*var(--fs))] font-bold whitespace-nowrap transition-colors disabled:opacity-40'
const actionGhost = `${actionBtn} border border-line bg-paper text-ink hover:bg-sage-light`
const actionPrimary = `${actionBtn} bg-sage text-on-sage hover:bg-sage-dark`

/**
 * 精簡用品列的欄位：
 * - 窄畫面（手機、平板）：第一行圖示｜名稱與狀態｜庫存，第二行狀態標籤，第三行「使用／補充」，其他操作再下一行
 * - 主內容夠寬（1001px 以上）：圖示｜名稱與狀態｜狀態標籤｜庫存｜使用／補充 排成一列，欄寬固定讓每列對齊；
 *   「今天已更換」「加入購物清單」等只在適用時出現，固定在名稱下方
 */
const ROW_GRID =
  'grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 min-[1001px]:grid-cols-[auto_minmax(0,1fr)_calc(9.5rem*var(--fs))_calc(8.5rem*var(--fs))_auto]'

const hhmm = (d: Date) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`

type InvView = 'pending' | 'all'
type InvSort = 'urgency' | 'name'

export function InventoryPage() {
  const { t, i18n } = useTranslation()
  const items = useAppStore((s) => s.inventory)
  const shopping = useAppStore((s) => s.shopping)
  const [editing, setEditing] = useState<InventoryItem | 'new' | null>(null)
  // 預設只看「待處理」；切換檢視只改變清單呈現，不動任何資料
  const [view, setView] = useState<InvView>('pending')
  const [sort, setSort] = useState<InvSort>('urgency')
  const [query, setQuery] = useState('')
  const [catFilter, setCatFilter] = useState('all')
  // 使用者手動收合過的分類；沒動過的預設展開（待處理檢視中每個分類都有待處理用品，所以初次進入全部展開）
  const [openCats, setOpenCats] = useState<Record<string, boolean>>({})
  const [managing, setManaging] = useState(false)
  const cats = useInvCategories()
  const [toast, setToast] = useState<{ message: string; action?: ToastAction } | null>(null)
  // 連點「使用／補充」時合併成同一則提示：記住第一次點之前的庫存與目前用品，提示消失（或換成其他提示）就重新計算
  const stockMerge = useRef<{ id: string; base: number; expiry: string } | null>(null)
  // 剛補貨、正在問新的有效期限的用品；問完之前即使不需要處理也留在清單上
  const [askExpiry, setAskExpiry] = useState<string | null>(null)
  const clearToast = useCallback(() => {
    stockMerge.current = null
    setToast(null)
  }, [])
  const showToast = useCallback((message: string, action?: ToastAction) => {
    stockMerge.current = null
    setToast({ message, ...(action && { action }) })
  }, [])
  const onStock = useCallback(
    (id: string, delta: number) => {
      const st = useAppStore.getState()
      const cur = st.inventory.find((x) => x.id === id)
      if (!cur) return
      const merge = stockMerge.current?.id === id ? stockMerge.current : { id, base: cur.stock, expiry: cur.expiry }
      st.adjustStock(id, delta)
      if (delta > 0 && tracksExpiry(cur)) setAskExpiry(id)
      const after = useAppStore.getState().inventory.find((x) => x.id === id)?.stock ?? cur.stock
      const total = after - merge.base
      const unit = cur.unit || t('inv.defaultUnit')
      const message =
        total < 0
          ? t('inv.toast.stockUsed', { name: cur.name, count: -total, stock: after, unit })
          : total > 0
            ? t('inv.toast.stockAdded', { name: cur.name, count: total, stock: after, unit })
            : t('inv.toast.stockSame', { name: cur.name, stock: after, unit })
      setToast({ message, action: { label: t('trash.undo'), onClick: () => {
        useAppStore.getState().updateInventory(id, { stock: merge.base, expiry: merge.expiry })
        setAskExpiry(null)
      } } })
      stockMerge.current = merge
    },
    [t],
  )
  const uid = useId()
  useOpenFromUrl(items, setEditing)

  const lng = i18n.resolvedLanguage ?? 'zh-TW'
  const now = useNow()
  const todayISO = toLocalISO(now)

  const catLabel = (x: InventoryItem) => cats.labelOf(x.cat)
  const pending = items.filter((x) => needsAttention(x, todayISO))
  const inView = view === 'pending' ? items.filter((x) => needsAttention(x, todayISO) || x.id === askExpiry) : items
  // 分類篩選：下拉選單列出所有分類（含自訂、依使用者排序）與目前檢視中各分類的用品數；選的分類被刪掉時回到全部
  const catCounts = new Map<string, number>()
  for (const x of inView) {
    const k = cats.of(x.cat).key
    catCounts.set(k, (catCounts.get(k) ?? 0) + 1)
  }
  const activeCat = catFilter !== 'all' && cats.list.some((c) => c.key === catFilter) ? catFilter : 'all'
  const catOptions: IconOption<string>[] = [
    { value: 'all', label: t('inv.list.allCats'), icon: 'tag', bg: '#eaf6ef', meta: String(inView.length) },
    ...cats.list.map((c) => ({ value: c.key, label: c.label, icon: c.icon, bg: c.bg, meta: String(catCounts.get(c.key) ?? 0) })),
  ]
  // 側邊欄徽章算的是「需要注意的用品」件數（同一件又要汰換又要補貨只算一次），這裡說清楚兩者的關係
  const both = items.filter((x) => isTopPriority(x, todayISO)).length
  const sorted = sort === 'urgency' ? sortInventory(inView, todayISO) : sortInventoryByName(inView)
  const shown = sorted.filter((x) => (activeCat === 'all' || cats.of(x.cat).key === activeCat) && matchesQuery(x, query, catLabel(x)))

  // 依分類分組：最急迫優先時，分類依組內最急的用品排列；依名稱排序時沿用使用者設定的分類順序。沒有符合項目的分類不顯示
  const groupMap = new Map<string, InventoryItem[]>()
  for (const x of shown) {
    const k = cats.of(x.cat).key
    const g = groupMap.get(k)
    if (g) g.push(x)
    else groupMap.set(k, [x])
  }
  const catOrder = cats.list.map((c) => c.key)
  const groups = [...groupMap.entries()]
    .map(([key, list]) => ({ key, list, pendingCount: list.filter((x) => needsAttention(x, todayISO)).length }))
    .sort((a, b) => (sort === 'urgency' ? 0 : catOrder.indexOf(a.key) - catOrder.indexOf(b.key)))
  const isOpen = (key: string) => openCats[key] ?? true
  const toggleCat = (key: string, open: boolean) => setOpenCats((cur) => ({ ...cur, [key]: !open }))
  // 不是今年的日期寫出年份，免得把後年到期看成今年
  const dateLabel = (iso: string) =>
    new Intl.DateTimeFormat(lng, { ...(iso.slice(0, 4) !== todayISO.slice(0, 4) && { year: 'numeric' }), month: 'short', day: 'numeric' }).format(new Date(`${iso}T00:00`))
  const listTitle = view === 'pending' ? t('inv.list.pendingTitle') : t('inv.view.all')

  // 新增或編輯後，用品若不需要處理，在「待處理」檢視中會看不到：提示收進了「全部用品」，並可一鍵切換
  const onSaved = (data: InventoryInput) => {
    if (view !== 'pending' || needsAttention({ ...data, id: '' }, todayISO)) return
    setToast({ message: t('inv.toast.movedToAll', { name: data.name }), action: { label: t('inv.list.showAll'), onClick: () => setView('all') } })
  }

  const addButton = (
    <PageAddButton icon="inventory" label={t('inv.add')} hint={t('common.quickAddShortcut')} onClick={() => setEditing('new')} />
  )

  return (
    <>
      <PageHead title={t('inv.title')} actions={addButton} />

      {/* A. 摘要區：說明＋「待處理／全部用品」切換 */}
      <section aria-labelledby={`${uid}-view`} className="mb-5 rounded-[20px] bg-mint p-5 min-[681px]:px-6">
        <h2 id={`${uid}-view`} className="font-wenkai mb-1 text-[length:calc(17px*var(--fs))] font-bold">
          {t('inv.view.title')}
        </h2>
        <p className="mb-4 text-[length:calc(13px*var(--fs))] text-muted">{t('inv.view.text')}</p>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
          {/* 切換鈕用 aria-pressed 讓螢幕閱讀器知道目前選的是哪一個檢視 */}
          <div role="group" aria-label={t('inv.view.group')} className="flex flex-wrap gap-2">
            {(['pending', 'all'] as const).map((v) => (
              <button
                key={v}
                type="button"
                aria-pressed={view === v}
                onClick={() => setView(v)}
                className={`inline-flex min-h-11 min-w-[8.5rem] items-center justify-center gap-2 rounded-(--radius-control) border px-4 text-[length:calc(14px*var(--fs))] font-bold transition-colors ${view === v ? 'border-sage bg-sage text-on-sage' : 'border-line bg-paper text-ink hover:bg-sage-light'}`}
              >
                {t(`inv.view.${v}`)}{' '}
                <span className="tabular-nums">{v === 'pending' ? pending.length : items.length}</span>
              </button>
            ))}
          </div>
          {pending.length > 0 && (
            <p data-attention-summary className="text-[length:calc(12px*var(--fs))] text-muted min-[681px]:ml-auto">
              <b className="font-bold text-ink">{t('inv.board.attention', { count: pending.length })}</b>
              {both > 0 && (
                <>
                  <span aria-hidden> · </span>
                  <span className="sr-only">，</span>
                  {t('inv.board.both', { count: both })}
                </>
              )}
            </p>
          )}
        </div>
      </section>

      {/* B. 清單：標題與排序、搜尋與分類篩選、依分類分組的精簡用品列 */}
      <section aria-labelledby={`${uid}-list`} className="rounded-[20px] border border-line bg-paper p-4 shadow-card min-[681px]:p-6">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 id={`${uid}-list`} className="text-[length:calc(16px*var(--fs))] font-bold">
            {listTitle}
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex min-h-10 items-center gap-1.5 text-[length:calc(13px*var(--fs))] text-muted">
              <span>{t('inv.list.sort')}</span>
              <select value={sort} onChange={(e) => setSort(e.target.value as InvSort)} className="min-h-10 rounded-(--radius-control) border border-line bg-field px-2.5 text-[length:calc(13px*var(--fs))] font-semibold text-ink outline-none focus:border-sage">
                <option value="urgency">{t('inv.list.sortUrgency')}</option>
                <option value="name">{t('inv.list.sortName')}</option>
              </select>
            </label>
            <Button variant="ghost" className="inline-flex min-h-10 items-center gap-1 px-3! py-1.5!" onClick={() => setManaging(true)}>
              <Icon name="tag" className="size-[1.3em]" />
              {t('inv.cats.manage')}
            </Button>
          </div>
        </div>

        {/* 搜尋（桌面版取得較多寬度）與分類篩選同一列；手機上下排列，控件不會太窄 */}
        <div className="mb-4 flex flex-col gap-2.5 min-[681px]:flex-row min-[681px]:items-center min-[681px]:gap-3">
          <label className="flex min-h-10 min-w-0 items-center gap-2 rounded-full border border-line bg-field px-3.5 py-1.5 focus-within:border-sage min-[681px]:flex-1">
            <Icon name="search" className="text-sage" />
            <input
              type="search"
              aria-label={t('inv.list.search')}
              placeholder={t('inv.list.searchPlaceholder')}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="min-w-0 flex-1 bg-transparent text-sm outline-none"
            />
          </label>
          <div className="w-full min-[681px]:w-60">
            <IconSelect compact hideLabel label={t('inv.list.catFilter')} value={activeCat} options={catOptions} onChange={setCatFilter} />
          </div>
        </div>

        {items.length === 0 ? (
          <div className="grid justify-items-center gap-3 py-8 text-center">
            <p className="font-wenkai text-muted">{t('inv.list.empty')}</p>
            <button type="button" className={actionPrimary} onClick={() => setEditing('new')}>
              <Icon name="plus" className="size-[1.2em]" />
              {t('inv.list.addFirst')}
            </button>
          </div>
        ) : view === 'pending' && pending.length === 0 ? (
          <div data-pending-empty className="grid justify-items-center gap-2 rounded-xl border border-dashed border-line px-4 py-8 text-center">
            <p className="font-wenkai text-[length:calc(15px*var(--fs))] font-bold text-ink">{t('inv.list.pendingEmpty')}</p>
            <p className="text-[length:calc(12px*var(--fs))] text-muted">{t('inv.list.pendingEmptyHint', { count: items.length })}</p>
            <button type="button" className={`${actionGhost} mt-1`} onClick={() => setView('all')}>
              {t('inv.list.showAll')}
            </button>
          </div>
        ) : shown.length === 0 ? (
          <p className="rounded-xl border border-dashed border-line py-8 text-center text-[length:calc(13px*var(--fs))] text-muted">{t('inv.list.noMatch')}</p>
        ) : (
          <ul className="grid gap-3" aria-label={t('inv.list.title')}>
            {groups.map(({ key, list, pendingCount }) => {
              const open = isOpen(key)
              const c = cats.of(key)
              const panelId = `${uid}-cat-${key}`
              return (
                <li key={key} data-inv-group={key} className="grid gap-2">
                  <h3>
                    <button
                      type="button"
                      aria-expanded={open}
                      aria-controls={panelId}
                      onClick={() => toggleCat(key, open)}
                      className="flex min-h-11 w-full items-center gap-2 rounded-xl bg-surface px-3 text-left transition-colors hover:bg-sage-light"
                    >
                      <Chevron open={open} />
                      <span className="text-[length:calc(15px*var(--fs))] font-bold text-ink">{c.label}</span>
                      {pendingCount > 0 && (
                        <span aria-hidden className={`${badge} bg-(--inv-urgent-bg) text-(--inv-urgent-text) tabular-nums`}>
                          {pendingCount}
                        </span>
                      )}
                      <span className="ml-auto text-right text-[length:calc(12px*var(--fs))] text-muted">
                        {pendingCount > 0 && t('inv.list.groupPending', { count: pendingCount })}
                        {pendingCount > 0 && view === 'all' && ' · '}
                        {(view === 'all' || pendingCount === 0) && t('inv.list.count', { count: list.length })}
                      </span>
                    </button>
                  </h3>
                  {/* 收合只是不顯示，用品與提醒狀態都不受影響 */}
                  <ul id={panelId} hidden={!open} aria-label={c.label} className="grid gap-2">
                    {open &&
                      list.map((x) => (
                        <ItemRow key={x.id} item={x} todayISO={todayISO} time={hhmm(now)} link={shoppingLink(x, shopping)} dateLabel={dateLabel} onEdit={() => setEditing(x)} onToast={showToast} onStock={onStock} asking={askExpiry === x.id} onAsk={setAskExpiry} />
                      ))}
                  </ul>
                </li>
              )
            })}
          </ul>
        )}

        {items.length > 0 && (
          <p className="mt-4 border-t border-line pt-3 text-center text-[length:calc(12px*var(--fs))] text-muted">
            {view === 'pending' ? t('inv.list.footPending') : t('inv.list.footAll')}
          </p>
        )}
      </section>

      {editing && <ItemDialog key={editing === 'new' ? 'new' : editing.id} item={editing === 'new' ? null : editing} todayISO={todayISO} onSaved={onSaved} onClose={() => setEditing(null)} />}
      {managing && <InvCategoryDialog onClose={() => setManaging(false)} />}
      {toast && <Toast message={toast.message} action={toast.action} duration={toast.action ? 6000 : 2600} onDone={clearToast} />}
    </>
  )
}

type ToastAction = { label: string; onClick: () => void }

/** 分類標題的展開／收合箭頭（狀態另由 aria-expanded 告知螢幕閱讀器） */
function Chevron({ open }: { open: boolean }) {
  return (
    <svg aria-hidden viewBox="0 0 16 16" className={`size-[calc(14px*var(--fs))] shrink-0 text-muted transition-transform ${open ? '' : '-rotate-90'}`} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 6l4 4 4-4" />
    </svg>
  )
}

/** 期限文字：已逾期 N 天／今天到期／還有 N 天 */
const dueText = (t: TFunction, d: DueInfo) => (d.daysLeft < 0 ? t('inv.due.overdue', { count: -d.daysLeft }) : d.daysLeft === 0 ? t('inv.due.today') : t('inv.due.inDays', { count: d.daysLeft }))

/** 期限標籤：更換逾期＝需汰換、其他期限逾期＝已過期、今天到期、7 天內＝即將到期（詳細天數寫在狀態行） */
function dueBadgeText(t: TFunction, d: DueInfo) {
  if (d.daysLeft < 0) return d.kind === 'replace' ? t('inv.badge.replace') : t('inv.badge.expired')
  return d.daysLeft === 0 ? t('inv.due.today') : t('inv.due.soon')
}

function ItemRow({
  item: x,
  todayISO,
  time,
  link,
  dateLabel,
  onEdit,
  onToast,
  onStock,
  asking,
  onAsk,
}: {
  item: InventoryItem
  todayISO: string
  time: string
  link: ReturnType<typeof shoppingLink>
  dateLabel: (iso: string) => string
  onEdit: () => void
  onToast: (msg: string, action?: ToastAction) => void
  /** 使用（-1）／補充（+1）：由頁面合併連點的提示並提供復原 */
  onStock: (id: string, delta: number) => void
  /** 正在問這個用品新的有效期限 */
  asking: boolean
  onAsk: (id: string | null) => void
}) {
  const { t } = useTranslation()
  const updateInventory = useAppStore((s) => s.updateInventory)
  const markReplaced = useAppStore((s) => s.markReplaced)
  const addToShopping = useAppStore((s) => s.addInventoryToShopping)
  const restockFromShopping = useAppStore((s) => s.restockFromShopping)
  const st = useInvCategories().of(x.cat)
  const tc = useThemedColors()
  const low = isLow(x)
  const near = nearestDue(x, todayISO)
  const due = near != null && near.daysLeft <= DUE_SOON_DAYS
  const top = due && low
  const unit = x.unit || t('inv.defaultUnit')
  // 自訂卡片顏色：整列換色，裡面自帶淺色底的小區塊與按鈕維持原本的文字色（text-ink），才不會淺底配淺字
  const cs = useCardStyle()(x)
  // 一行簡短狀態：最近的期限（文字寫出天數與是哪一種期限）＋低於安全庫存
  const status: string[] = []
  if (near) {
    const what = near.kind === 'replace' ? `${t('inv.due.replace')} · ${t('inv.due.everyDays', { count: x.cycleDays })}` : t(`inv.due.${near.kind}`)
    status.push(due ? `${dueText(t, near)} · ${what}` : `${what} · ${dateLabel(near.date)} · ${dueText(t, near)}`)
  }
  if (low) status.push(t('inv.row.low', { count: restockQty(x), unit }))
  // 側邊色條：急迫（逾期／3 天內）陶土、7 天內暖黃、待補貨灰紫，其餘用分類色
  const accent = top || (due && near!.daysLeft <= 3) ? 'var(--inv-urgent)' : due ? 'var(--hc-bg-f0b766)' : low ? 'var(--inv-restock)' : tc.fg(st.fg)
  const extra = x.cycleDays > 0 || link.state !== 'none' || low

  return (
    <li data-top-priority={top || undefined} className={`${ROW_GRID} rounded-xl border border-l-4 border-line bg-paper px-3 py-2.5 transition-colors`} style={{ ...cs, borderLeftColor: accent }}>
      <IconBadge name={st.icon} bg={st.bg} className="size-[calc(36px*var(--fs))]!" />

      {/* 名稱（點了編輯）、分類與備註、一行狀態 */}
      <button type="button" className="min-w-0 text-left" onClick={onEdit}>
        <span className="flex min-w-0 flex-wrap items-baseline gap-x-2">
          <strong className="truncate text-[length:calc(15px*var(--fs))]">{x.name}</strong>
          <small className="truncate text-[length:calc(12px*var(--fs))] text-muted" style={subtle(cs)}>
            {[st.label, x.note].filter(Boolean).join(' · ')}
          </small>
        </span>
        {status.length > 0 && (
          <span data-inv-status className="mt-0.5 block text-[length:calc(12px*var(--fs))] text-muted" style={subtle(cs)}>
            {status.join(' · ')}
          </span>
        )}
      </button>

      {/* 庫存：窄畫面在第一行右側，寬畫面在標籤之後 */}
      <div className="text-right text-[length:calc(12px*var(--fs))] whitespace-nowrap min-[1001px]:col-start-4 min-[1001px]:row-start-1">
        <span className={low ? 'text-(--inv-restock-text)' : 'text-muted'}>
          {t('inv.stock.label')}
          <b className={`mx-1 text-[length:calc(16px*var(--fs))] tabular-nums ${low ? 'text-(--inv-restock-text)' : 'text-ink'}`}>{x.stock}</b>
          {unit}
        </span>
        <span className="block text-[length:calc(11px*var(--fs))] text-muted" style={subtle(cs)}>
          {t('inv.stock.min', { count: x.minStock, unit })}
        </span>
      </div>

      {/* 狀態標籤：一定有文字，期限與庫存兩種狀態都會標出 */}
      <div className="col-span-2 col-start-2 flex flex-wrap gap-1 min-[1001px]:col-span-1 min-[1001px]:col-start-3 min-[1001px]:row-start-1">
        {top && <span className={`${badge} bg-(--inv-urgent-text) text-paper`}>{t('inv.badge.top')}</span>}
        {due && <span className={`${badge} ${TONE[dueTone(near!.daysLeft)]}`}>{dueBadgeText(t, near!)}</span>}
        {low && <span className={`${badge} ${TONE.low}`}>{t('inv.badge.low')}</span>}
        {!due && !low && <span className={`${badge} ${TONE.enough}`}>{t('inv.badge.enough')}</span>}
      </div>

      {/* 常用操作：使用／補充 */}
      <div className="col-span-full grid grid-cols-2 gap-2 min-[1001px]:col-span-1 min-[1001px]:col-start-5 min-[1001px]:row-start-1 min-[1001px]:flex">
        <button type="button" aria-label={t('inv.stock.useAria', { name: x.name })} disabled={x.stock <= 0} onClick={() => onStock(x.id, -1)} className={actionGhost}>
          <Icon name="minus" className="size-[1.2em]" />
          {t('inv.stock.use')}
        </button>
        <button type="button" aria-label={t('inv.stock.addAria', { name: x.name })} onClick={() => onStock(x.id, 1)} className={actionGhost}>
          <Icon name="plus" className="size-[1.2em]" />
          {t('inv.stock.add')}
        </button>
      </div>

      {asking && <NewExpiry item={x} onDone={() => onAsk(null)} />}

      {/* 其他操作：只在適用的用品上出現，位置固定在名稱下方（窄畫面在最後一行） */}
      {extra && (
        <div className="col-span-full flex flex-wrap gap-2 min-[1001px]:col-span-4 min-[1001px]:col-start-2 min-[1001px]:-mt-1 min-[1001px]:[&>*]:min-h-9">
          {x.cycleDays > 0 && (
            <button
              type="button"
              className={actionGhost}
              onClick={() => {
                // 有開封後保存期限的用品：換新的同時開封日也改成今天；提示裡可以改回原本的開封日
                const r = markReplaced(x.id, todayISO)
                const usedText = r?.used ? t('inv.toast.usedOne', { stock: x.stock - r.used, unit }) : ''
                const opened = r?.prevOpenedDate
                if (opened !== undefined)
                  onToast([t('inv.toast.replacedOpened', { name: x.name }), usedText].filter(Boolean).join(' · '), {
                    label: t('inv.toast.keepOpened'),
                    onClick: () => updateInventory(x.id, { openedDate: opened }),
                  })
                else if (r)
                  onToast([t('inv.toast.replaced', { name: x.name }), usedText].filter(Boolean).join(' · '), {
                    label: t('trash.undo'),
                    onClick: () => updateInventory(x.id, r.prev),
                  })
              }}
            >
              {t('inv.action.replaced')}
            </button>
          )}
          {link.state === 'bought' ? (
            <button
              type="button"
              className={actionPrimary}
              onClick={() => {
                const n = restockFromShopping(x.id)
                if (n > 0 && tracksExpiry(x)) onAsk(x.id)
                onToast(t('inv.toast.restocked', { name: x.name, count: n, unit }))
              }}
            >
              {t('inv.action.restock', { count: link.expense.quantity ?? 1, unit })}
            </button>
          ) : link.state === 'pending' ? (
            <span data-in-shopping className={`${actionBtn} bg-sage-light text-sage-dark`} aria-live="polite">
              <Icon name="check" className="size-[1.2em]" />
              {t('bridge.inShoppingList')}
              <span className="font-medium tabular-nums">
                {link.expense.quantity ?? 1} {unit}
              </span>
            </span>
          ) : (
            low && (
              <button
                type="button"
                className={actionPrimary}
                onClick={() => {
                  const n = addToShopping(x.id, todayISO, time)
                  if (n > 0) onToast(t('inv.toast.added', { name: x.name, count: n, unit }))
                }}
              >
                {t('bridge.addToShopping')}
                <span className="font-medium tabular-nums">
                  {suggestedRestockQty(x)} {unit}
                </span>
              </button>
            )
          )}
        </div>
      )}
    </li>
  )
}

/** 補貨後在那一列下方問新的有效期限：不填就維持目前的 */
function NewExpiry({ item, onDone }: { item: InventoryItem; onDone: () => void }) {
  const { t } = useTranslation()
  const updateInventory = useAppStore((s) => s.updateInventory)
  const [date, setDate] = useState('')
  return (
    <div data-ask-expiry role="group" aria-label={t('inv.newExpiry.label')} className="col-span-full grid gap-2 rounded-xl border border-line bg-sage-light/45 p-3 text-ink">
      <label className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[length:calc(13px*var(--fs))] font-semibold">
        {t('inv.newExpiry.label')}
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="min-h-11 rounded-(--radius-control) border border-line bg-field px-2 text-[length:calc(14px*var(--fs))] font-normal text-ink outline-none focus:border-sage" />
      </label>
      <p className="text-[length:calc(12px*var(--fs))] text-muted">{t('inv.newExpiry.hint')}</p>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={!date}
          className={actionPrimary}
          onClick={() => {
            updateInventory(item.id, { expiry: date })
            onDone()
          }}
        >
          {t('inv.newExpiry.save')}
        </button>
        <button type="button" className={actionGhost} onClick={onDone}>
          {t('inv.newExpiry.skip')}
        </button>
      </div>
    </div>
  )
}

const num = (s: string, fallback = 0) => {
  const n = Number(s)
  return Number.isFinite(n) && n >= 0 ? n : fallback
}

function ItemDialog({ item, todayISO, onSaved, onClose }: { item: InventoryItem | null; todayISO: string; onSaved?: (data: InventoryInput) => void; onClose: () => void }) {
  const { t } = useTranslation()
  const addInventory = useAppStore((s) => s.addInventory)
  const updateInventory = useAppStore((s) => s.updateInventory)
  const removeInventory = useAppStore((s) => s.removeInventory)
  const cats = useInvCategories()
  const [managing, setManaging] = useState(false)
  const uid = useId()
  const [draft, setDraft] = useState<InventoryInput>(
    () => (item ? { ...item, cat: cats.of(item.cat).key } : null) ?? { name: '', cat: 'home', unit: '', stock: 1, minStock: 1, lastReplaced: todayISO, cycleDays: 0, expiry: '', openedDate: '', paoMonths: 0, note: '' },
  )
  // 數字欄位用字串存，輸入時才不會被打斷
  const [nums, setNums] = useState(() => ({
    stock: String(draft.stock),
    minStock: String(draft.minStock),
    cycleDays: draft.cycleDays ? String(draft.cycleDays) : '',
    paoMonths: draft.paoMonths ? String(draft.paoMonths) : '',
  }))
  // 單位：內建建議＋用過的自訂單位；選「其他…」時出現輸入框
  const allItems = useAppStore((s) => s.inventory)
  const [units] = useState(() => unitOptions(t('inv.unitSuggest').split('|'), allItems, item?.unit))
  const [customUnit, setCustomUnit] = useState(false)
  const [error, setError] = useState('')
  const set = (patch: Partial<InventoryInput>) => setDraft((d) => ({ ...d, ...patch }))
  const setNum = (k: keyof typeof nums, v: string) => setNums((n) => ({ ...n, [k]: v }))

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const name = draft.name.trim()
    if (!name) return setError(t('inv.form.nameRequired'))
    const data: InventoryInput = {
      ...draft,
      name,
      // 編輯中分類被刪掉時改存「其他」
      cat: cats.of(draft.cat).key,
      unit: draft.unit.trim(),
      note: draft.note.trim(),
      stock: num(nums.stock),
      minStock: num(nums.minStock),
      cycleDays: Math.round(num(nums.cycleDays)),
      paoMonths: Math.round(num(nums.paoMonths)),
    }
    if (item) updateInventory(item.id, data)
    else addInventory(data)
    onSaved?.(data)
    onClose()
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()} title={item ? t('inv.form.editTitle') : t('inv.form.newTitle')}>
      <form onSubmit={submit} className="grid gap-4">
        <Field label={t('inv.form.name')} placeholder={t('inv.form.namePlaceholder')} value={draft.name} onChange={(e) => set({ name: e.target.value })} autoFocus />
        {error && <p className="-mt-2 text-xs text-[color:var(--hc-text-c2583d)]">{error}</p>}
        <div className="grid gap-2">
          <IconSelect label={t('inv.form.cat')} value={cats.of(draft.cat).key} options={cats.list.map((c) => ({ value: c.key, label: c.label, icon: c.icon, bg: c.bg }))} onChange={(cat) => set({ cat })} />
          {/* 選「其他」（或自訂分類）時可以自己新增、刪除分類 */}
          {(draft.cat === 'other' || isCustomInvCat(draft.cat)) && (
            <CustomCatEditor onAdded={(cat) => set({ cat })} onRemoved={(id) => setDraft((d) => (d.cat === id ? { ...d, cat: 'other' } : d))} />
          )}
          <button type="button" onClick={() => setManaging(true)} className="w-fit text-[length:calc(12px*var(--fs))] font-semibold text-sage-dark underline-offset-2 hover:underline">
            {t('inv.cats.manageLink')}
          </button>
        </div>

        <fieldset className="grid gap-3 rounded-(--radius-control) border border-line p-3">
          <legend className="px-1 text-xs font-bold text-sage-dark">{t('inv.form.stockSection')}</legend>
          <div className="grid grid-cols-3 gap-3">
            <Field label={t('inv.form.stock')} type="number" inputMode="decimal" min={0} step="any" value={nums.stock} onChange={(e) => setNum('stock', e.target.value)} />
            <Field label={t('inv.form.minStock')} type="number" inputMode="decimal" min={0} step="any" value={nums.minStock} onChange={(e) => setNum('minStock', e.target.value)} />
            <UnitSelect value={draft.unit} custom={customUnit} options={units} onPick={(unit) => (setCustomUnit(false), set({ unit }))} onCustom={() => (setCustomUnit(true), set({ unit: '' }))} />
          </div>
          {customUnit && (
            <Field label={t('inv.form.customUnit')} placeholder={t('inv.form.customUnitPlaceholder')} maxLength={UNIT_MAX} value={draft.unit} onChange={(e) => set({ unit: e.target.value })} autoFocus />
          )}
          <p className="-mt-1 text-[length:calc(11px*var(--fs))] text-muted">{t('inv.form.minStockHint')}</p>
        </fieldset>

        <fieldset className="grid gap-3 rounded-(--radius-control) border border-line p-3">
          <legend className="px-1 text-xs font-bold text-sage-dark">{t('inv.form.cycleSection')}</legend>
          <div className="grid grid-cols-2 gap-3">
            <Field label={t('inv.form.lastReplaced')} type="date" value={draft.lastReplaced} onChange={(e) => set({ lastReplaced: e.target.value })} />
            <Field label={t('inv.form.cycleDays')} type="number" inputMode="numeric" min={0} placeholder={t('inv.form.cyclePlaceholder')} list={`${uid}-cycle`} value={nums.cycleDays} onChange={(e) => setNum('cycleDays', e.target.value)} />
          </div>
          <datalist id={`${uid}-cycle`}>
            {[30, 60, 90, 180].map((d) => (
              <option key={d} value={d} />
            ))}
          </datalist>
        </fieldset>

        <fieldset className="grid gap-3 rounded-(--radius-control) border border-line p-3">
          <legend className="px-1 text-xs font-bold text-sage-dark">{t('inv.form.expirySection')}</legend>
          <Field label={t('inv.form.expiry')} type="date" value={draft.expiry} onChange={(e) => set({ expiry: e.target.value })} />
          <div className="grid grid-cols-2 gap-3">
            <Field label={t('inv.form.openedDate')} type="date" value={draft.openedDate} onChange={(e) => set({ openedDate: e.target.value })} />
            <Field label={t('inv.form.paoMonths')} type="number" inputMode="numeric" min={0} placeholder={t('inv.form.paoPlaceholder')} list={`${uid}-pao`} value={nums.paoMonths} onChange={(e) => setNum('paoMonths', e.target.value)} />
          </div>
          <datalist id={`${uid}-pao`}>
            {[3, 6, 12, 24].map((m) => (
              <option key={m} value={m} />
            ))}
          </datalist>
        </fieldset>

        <Field label={t('inv.form.note')} value={draft.note} onChange={(e) => set({ note: e.target.value })} />
        <CardColorPicker bgColor={draft.bgColor} titleColor={draft.titleColor} previewText={draft.name} onChange={set} />
        <div className="mt-2 flex gap-2">
          {item && (
            <Button
              variant="danger"
              onClick={() => {
                if (!window.confirm(t('inv.form.deleteConfirm', { name: item.name }))) return
                removeInventory(item.id)
                onClose()
              }}
            >
              {t('common.delete')}
            </Button>
          )}
          <Button variant="ghost" className="ml-auto" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button type="submit">{t('common.save')}</Button>
        </div>
      </form>
      {managing && <InvCategoryDialog onClose={() => setManaging(false)} />}
    </Dialog>
  )
}

const CUSTOM_UNIT = '__custom__'
const selectClass = 'w-full min-w-0 rounded-(--radius-control) border border-line bg-field px-3 py-2.5 text-sm font-normal text-ink outline-none focus:border-sage'

/** 單位下拉選單：常用單位、用過的自訂單位，最後一項「其他…」（自行輸入） */
function UnitSelect({ value, custom, options, onPick, onCustom }: { value: string; custom: boolean; options: string[]; onPick: (unit: string) => void; onCustom: () => void }) {
  const { t } = useTranslation()
  const shown = custom ? CUSTOM_UNIT : value.trim() || t('inv.defaultUnit')
  const list = options.includes(shown) || shown === CUSTOM_UNIT ? options : [...options, shown]
  return (
    <label className="grid min-w-0 gap-1.5 text-xs font-medium text-muted">
      {t('inv.form.unit')}
      <select className={selectClass} value={shown} onChange={(e) => (e.target.value === CUSTOM_UNIT ? onCustom() : onPick(e.target.value))}>
        {list.map((u) => (
          <option key={u} value={u}>
            {u}
          </option>
        ))}
        <option value={CUSTOM_UNIT}>{t('inv.form.customUnitOption')}</option>
      </select>
    </label>
  )
}
