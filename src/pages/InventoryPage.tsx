import { useCallback, useId, useState, type FormEvent, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Icon, IconBadge } from '../components/AcaciaIcons'
import { Button } from '../components/Button'
import { Dialog } from '../components/Dialog'
import { Field } from '../components/Field'
import { IconSelect, type IconOption } from '../components/IconSelect'
import { CustomCatEditor, InvCategoryDialog } from '../components/InvCategoryManager'
import { CardColorPicker } from '../components/CardColorPicker'
import { PageHead } from '../components/PageHead'
import { subtle, useCardStyle } from '../hooks/useCardStyle'
import { Toast } from '../components/Toast'
import { toLocalISO } from '../core/date'
import type { IconName } from '../core/icons'
import {
  DUE_SOON_DAYS,
  dueDates,
  dueTone,
  isDue,
  isLow,
  isTopPriority,
  matchesFilter,
  matchesQuery,
  restockQty,
  shoppingLink,
  sortInventory,
  type DueInfo,
  type DueTone,
  type InvFilter,
  UNIT_MAX,
  unitOptions,
} from '../core/inventory'
import { isCustomInvCat } from '../core/invCategories'
import type { InventoryItem } from '../core/schema'
import { daysBetween } from '../core/subscriptions'
import { useInvCategories } from '../hooks/useInvCategories'
import { useNow } from '../hooks/useNow'
import { useOpenFromUrl } from '../hooks/useOpenFromUrl'
import { useAppStore, type InventoryInput } from '../store/useAppStore'
import { CARD_FRAME } from '../components/cardGrid'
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

/** 用品卡片網格：兩欄、間距一致；主內容不夠寬（手機、平板、窄視窗）時改成單欄 */
const INV_GRID = 'grid gap-3 min-[1001px]:grid-cols-2 min-[1001px]:gap-4'

/** 卡片內操作按鈕：高度、圓角、字級統一，觸控也夠大 */
const actionBtn = 'inline-flex min-h-10 items-center justify-center gap-1 rounded-(--radius-control) px-3 py-1.5 text-[length:calc(12px*var(--fs))] font-bold transition-colors disabled:opacity-40'
const actionGhost = `${actionBtn} border border-line bg-paper text-ink hover:bg-sage-light`
const actionPrimary = `${actionBtn} bg-sage text-on-sage hover:bg-sage-dark`

const hhmm = (d: Date) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`

export function InventoryPage() {
  const { t, i18n } = useTranslation()
  const items = useAppStore((s) => s.inventory)
  const shopping = useAppStore((s) => s.shopping)
  const [editing, setEditing] = useState<InventoryItem | 'new' | null>(null)
  const [filter, setFilter] = useState<InvFilter>('all')
  const [query, setQuery] = useState('')
  const [catFilter, setCatFilter] = useState('all')
  const [managing, setManaging] = useState(false)
  const cats = useInvCategories()
  const [toast, setToast] = useState<string | null>(null)
  const clearToast = useCallback(() => setToast(null), [])
  const uid = useId()
  useOpenFromUrl(items, setEditing)

  const lng = i18n.resolvedLanguage ?? 'zh-TW'
  const now = useNow()
  const todayISO = toLocalISO(now)

  const catLabel = (x: InventoryItem) => cats.labelOf(x.cat)
  // 分類篩選：下拉選單列出所有分類（含自訂、依使用者排序）與各分類的用品數；選的分類被刪掉時回到全部
  const catCounts = new Map<string, number>()
  for (const x of items) {
    const k = cats.of(x.cat).key
    catCounts.set(k, (catCounts.get(k) ?? 0) + 1)
  }
  const activeCat = catFilter !== 'all' && cats.list.some((c) => c.key === catFilter) ? catFilter : 'all'
  const catOptions: IconOption<string>[] = [
    { value: 'all', label: t('inv.list.allCats'), icon: 'tag', bg: '#eaf6ef', meta: String(items.length) },
    ...cats.list.map((c) => ({ value: c.key, label: c.label, icon: c.icon, bg: c.bg, meta: String(catCounts.get(c.key) ?? 0) })),
  ]
  const dueCount = items.filter((x) => isDue(x, todayISO)).length
  const lowCount = items.filter(isLow).length
  // 側邊欄徽章算的是「需要注意的用品」件數（同一件又要汰換又要補貨只算一次），這裡說清楚兩者的關係
  const attention = items.filter((x) => isLow(x) || isDue(x, todayISO)).length
  const both = dueCount + lowCount - attention
  const toggleFilter = (f: InvFilter) => setFilter((cur) => (cur === f ? 'all' : f))
  const countOf = (f: InvFilter) => items.filter((x) => matchesFilter(x, f, todayISO)).length
  const shown = sortInventory(items, todayISO).filter((x) => matchesFilter(x, filter, todayISO) && (activeCat === 'all' || cats.of(x.cat).key === activeCat) && matchesQuery(x, query, catLabel(x)))
  const dateLabel = (iso: string) => new Intl.DateTimeFormat(lng, { month: 'short', day: 'numeric' }).format(new Date(`${iso}T00:00`))

  return (
    <>
      <PageHead title={t('inv.title')} actions={<Button size="page" data-quick-add aria-keyshortcuts="n" title={t('common.quickAddShortcut')} onClick={() => setEditing('new')}>{t('inv.add')}</Button>} />

      {/* A. 提醒摘要：友善短句＋總數說明，下方三張統計卡（也是狀態篩選） */}
      <section aria-labelledby={`${uid}-board`} className="mb-5 rounded-[20px] bg-mint p-5 min-[681px]:p-6">
        <h2 id={`${uid}-board`} className="font-wenkai mb-1 text-[length:calc(17px*var(--fs))] font-bold">
          {t('inv.board.title')}
        </h2>
        <p className="mb-4 text-[length:calc(13px*var(--fs))] text-muted">
          {attention > 0 ? (
            <span data-attention-summary>
              <b className="font-bold text-ink">{t('inv.board.attention', { count: attention })}</b>
              {both > 0 && (
                <>
                  <span aria-hidden> · </span>
                  <span className="sr-only">，</span>
                  {t('inv.board.both', { count: both })}
                </>
              )}
            </span>
          ) : (
            t('inv.board.text')
          )}
        </p>
        <div className="grid grid-cols-2 gap-3 min-[561px]:max-[680px]:grid-cols-3 min-[901px]:grid-cols-3">
          {/* 統計卡就是狀態篩選：點一下只看這一類（亮起），再點一次回到全部 */}
          <Stat icon="clock" bg="#fbe9dc" tone="urgent" label={t('inv.board.due')} value={t('inv.board.unit', { count: dueCount })} active={filter === 'due'} onClick={() => toggleFilter('due')} alert={dueCount > 0} />
          <Stat icon="shopping" bg="#ece7f5" tone="restock" label={t('inv.board.low')} value={t('inv.board.unit', { count: lowCount })} active={filter === 'low'} onClick={() => toggleFilter('low')} alert={lowCount > 0} />
          {/* 總數卡：需要注意的用品（同一件只算一次），細框標示「目前檢視全部」；手機上佔滿整列 */}
          <Stat
            icon="inventory"
            bg="#e5efe4"
            label={t('inv.board.attentionCard')}
            value={t('inv.board.unit', { count: attention })}
            hint={t('inv.board.ofTotal', { count: items.length })}
            active={filter === 'all'}
            onClick={() => setFilter('all')}
            framed
            className="col-span-2 min-[561px]:max-[680px]:col-span-1 min-[901px]:col-span-1"
          />
        </div>
        {/* 重複計算說明緊貼在統計數字下方 */}
        {both > 0 && (
          <p data-overlap-note className="mt-3 text-[length:calc(12px*var(--fs))] leading-relaxed text-muted">
            {t('inv.board.overlap', { sum: dueCount + lowCount, count: attention })}
          </p>
        )}
      </section>

      {/* B. 用品清單：依急迫程度排列 */}
      <section aria-labelledby={`${uid}-list`} className="rounded-[20px] border border-line bg-paper p-4 shadow-card min-[681px]:p-6">
        <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <h2 id={`${uid}-list`} className="text-[length:calc(16px*var(--fs))] font-bold">
              {t('inv.list.priority')}
            </h2>
            <span className="rounded-full bg-mint px-2.5 py-0.5 text-[length:calc(11px*var(--fs))] font-semibold text-selected">{t('inv.list.urgencyTag')}</span>
          </div>
          <Button variant="ghost" className="inline-flex min-h-9 items-center gap-1 px-3! py-1.5!" onClick={() => setManaging(true)}>
            <Icon name="tag" className="size-[1.3em]" />
            {t('inv.cats.manage')}
          </Button>
        </div>
        <p className="mb-4 text-[length:calc(12px*var(--fs))] text-muted">{t('inv.list.sortHint')}</p>

        {/* 搜尋（桌面版取得較多寬度）、分類篩選、用品總數同一列；手機上下排列 */}
        <div className="mb-4 flex flex-col gap-2.5 min-[681px]:flex-row min-[681px]:flex-wrap min-[681px]:items-center min-[681px]:gap-3">
          <label className="flex min-h-10 min-w-0 items-center gap-2 rounded-full border border-line bg-field px-3.5 py-1.5 focus-within:border-sage min-[681px]:min-w-[220px] min-[681px]:flex-1">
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
          <div className="w-full min-[681px]:w-56">
            <IconSelect compact hideLabel label={t('inv.list.catFilter')} value={activeCat} options={catOptions} onChange={setCatFilter} />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {filter !== 'all' && (
              <span data-inv-active-filter className="inline-flex items-center gap-1.5 rounded-full bg-sage-light py-1 pr-1 pl-3 text-xs font-bold text-sage-dark">
                {t(`inv.filter.${filter}`)}
                <span className="opacity-70">{countOf(filter)}</span>
                <button type="button" onClick={() => setFilter('all')} aria-label={t('inv.list.clearFilter')} title={t('inv.list.clearFilter')} className="tap-target grid size-5 place-items-center rounded-full hover:bg-paper">
                  <Icon name="close" className="size-[1.1em]" />
                </button>
              </span>
            )}
            <span className="text-xs whitespace-nowrap text-muted">{t('inv.list.count', { count: items.length })}</span>
          </div>
        </div>

        {items.length === 0 ? (
          <p className="font-wenkai py-6 text-center text-muted">{t('inv.list.empty')}</p>
        ) : shown.length === 0 ? (
          <p className="rounded-xl border border-dashed border-line py-8 text-center text-[length:calc(13px*var(--fs))] text-muted">{t('inv.list.noMatch')}</p>
        ) : (
          <ul className={INV_GRID} aria-label={t('inv.list.title')}>
            {shown.map((x) => (
              <ItemCard key={x.id} item={x} todayISO={todayISO} time={hhmm(now)} link={shoppingLink(x, shopping)} dateLabel={dateLabel} onEdit={() => setEditing(x)} onToast={setToast} />
            ))}
          </ul>
        )}
      </section>

      {editing && <ItemDialog key={editing === 'new' ? 'new' : editing.id} item={editing === 'new' ? null : editing} todayISO={todayISO} onClose={() => setEditing(null)} />}
      {managing && <InvCategoryDialog onClose={() => setManaging(false)} />}
      {toast && <Toast message={toast} onDone={clearToast} />}
    </>
  )
}

function Stat({
  icon,
  bg,
  label,
  value,
  hint,
  onClick,
  alert,
  active,
  tone,
  framed,
  className = '',
}: {
  icon: IconName
  bg: string
  label: string
  value: ReactNode
  hint?: string
  onClick: () => void
  alert?: boolean
  active: boolean
  tone?: 'urgent' | 'restock'
  framed?: boolean
  className?: string
}) {
  const num = alert && tone === 'urgent' ? 'text-(--inv-urgent-text)' : alert && tone === 'restock' ? 'text-(--inv-restock-text)' : 'text-ink'
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`grid min-w-0 content-start gap-1.5 rounded-(--radius-card) border bg-paper p-4 text-left shadow-soft transition hover:-translate-y-px ${active ? 'border-sage ring-1 ring-sage' : framed ? 'border-sage/40' : 'border-transparent'} ${className}`}
    >
      <span className="flex min-w-0 items-center gap-2 text-[length:calc(12px*var(--fs))] font-semibold text-muted">
        <IconBadge name={icon} bg={bg} className="size-[calc(30px*var(--fs))]!" />
        <span className="min-w-0">{label}</span>
      </span>
      <span className={`text-[length:calc(26px*var(--fs))] leading-none font-extrabold tracking-tight tabular-nums ${num}`}>{value}</span>
      {hint && <span className="text-[length:calc(11px*var(--fs))] text-muted">{hint}</span>}
    </button>
  )
}

/** 期限標籤：已逾期 N 天／今天到期／即將到期（7 天內，詳細天數寫在卡片中段）／還有 N 天 */
function DueBadge({ d, short = false }: { d: DueInfo; short?: boolean }) {
  const { t } = useTranslation()
  const text =
    d.daysLeft < 0 ? t('inv.due.overdue', { count: -d.daysLeft }) : d.daysLeft === 0 ? t('inv.due.today') : short && d.daysLeft <= DUE_SOON_DAYS ? t('inv.due.soon') : t('inv.due.inDays', { count: d.daysLeft })
  return <span className={`${badge} ${TONE[dueTone(d.daysLeft)]}`}>{text}</span>
}

function ItemCard({
  item: x,
  todayISO,
  time,
  link,
  dateLabel,
  onEdit,
  onToast,
}: {
  item: InventoryItem
  todayISO: string
  time: string
  link: ReturnType<typeof shoppingLink>
  dateLabel: (iso: string) => string
  onEdit: () => void
  onToast: (msg: string) => void
}) {
  const { t } = useTranslation()
  const adjustStock = useAppStore((s) => s.adjustStock)
  const markReplaced = useAppStore((s) => s.markReplaced)
  const addToShopping = useAppStore((s) => s.addInventoryToShopping)
  const restockFromShopping = useAppStore((s) => s.restockFromShopping)
  const st = useInvCategories().of(x.cat)
  const tc = useThemedColors()
  const low = isLow(x)
  const dues = dueDates(x, todayISO)
  const top = isTopPriority(x, todayISO)
  const unit = x.unit || t('inv.defaultUnit')
  const label = (d: DueInfo) => t(`inv.due.${d.kind}`)
  // 自訂卡片顏色：卡片本身換色，裡面自帶淺色底的小區塊與按鈕維持原本的文字色（text-ink），才不會淺底配淺字
  const cs = useCardStyle()(x)
  const showShopping = link.state !== 'none' || low

  return (
    <li
      data-top-priority={top || undefined}
      className={`flex flex-col gap-3 bg-paper shadow-soft ${CARD_FRAME} ${top ? 'border-(--inv-urgent)/60 ring-1 ring-(--inv-urgent)/25' : ''}`}
      style={{ ...cs, borderLeftColor: top ? 'var(--inv-urgent)' : tc.fg(st.fg) }}
    >
      {/* 上方：圖示、名稱與分類，右側狀態標籤（期限與庫存兩種狀態都顯示） */}
      <div className="flex items-start gap-3">
        <IconBadge name={st.icon} bg={st.bg} />
        <button type="button" className="min-w-0 flex-1 text-left" onClick={onEdit}>
          <strong className="flex min-w-0 items-center gap-1.5 text-[length:calc(15px*var(--fs))]">
            <span className="truncate">{x.name}</span>
          </strong>
          <small className="mt-0.5 block text-[length:calc(12px*var(--fs))] text-muted" style={subtle(cs)}>{[st.label, x.note].filter(Boolean).join(' · ')}</small>
        </button>
        <div className="flex max-w-[55%] shrink-0 flex-wrap justify-end gap-1">
          {top && <span className={`${badge} bg-(--inv-urgent-text) text-paper`}>{t('inv.badge.top')}</span>}
          {dues[0] && dues[0].daysLeft <= DUE_SOON_DAYS && <DueBadge d={dues[0]} short />}
          <span className={`${badge} ${low ? TONE.low : TONE.enough}`}>{low ? t('inv.badge.low') : t('inv.badge.enough')}</span>
        </div>
      </div>

      {/* 中段：更換週期與有效期限 */}
      {dues.length > 0 && (
        <ul className="grid gap-2 rounded-lg bg-surface px-3 py-2.5 text-[length:calc(12px*var(--fs))] text-ink">
          {dues.map((d) => (
            <li key={d.kind} className="grid gap-1.5">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span className="font-semibold">{label(d)}</span>
                <span className="text-muted">
                  {d.kind === 'replace' && t('inv.due.everyDays', { count: x.cycleDays }) + ' · '}
                  {d.kind === 'pao' && t('inv.due.paoDetail', { months: x.paoMonths }) + ' · '}
                  {dateLabel(d.date)}
                </span>
                <span className="ml-auto">
                  <DueBadge d={d} />
                </span>
              </div>
              {d.kind === 'replace' && (
                <div className="h-1 overflow-hidden rounded-full bg-[color:var(--hc-bg-e6ece8)]" role="progressbar" aria-label={t('inv.due.progress', { name: x.name })} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(cyclePercent(x, todayISO))}>
                  <div className={`h-full rounded-full ${d.daysLeft < 0 ? 'bg-(--inv-urgent)' : d.daysLeft <= DUE_SOON_DAYS ? 'bg-[color:var(--hc-bg-f0b766)]' : 'bg-sage'}`} style={{ width: `${cyclePercent(x, todayISO)}%` }} />
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      {/* 庫存與安全庫存並排，方便比較 */}
      <div className={`flex flex-wrap items-baseline gap-x-3 gap-y-1 rounded-lg px-3 py-2 text-[length:calc(12px*var(--fs))] text-ink ${low ? 'bg-(--inv-restock-bg)' : 'bg-surface'}`}>
        <span className={low ? 'text-(--inv-restock-text)' : 'text-muted'}>
          {t('inv.stock.label')}
          <b className={`mx-1 text-[length:calc(18px*var(--fs))] tabular-nums ${low ? 'text-(--inv-restock-text)' : 'text-ink'}`}>{x.stock}</b>
          {unit}
        </span>
        <span aria-hidden className="text-muted">/</span>
        <span className={low ? 'text-(--inv-restock-text)' : 'text-muted'}>{t('inv.stock.min', { count: x.minStock, unit })}</span>
      </div>

      {/* 底部操作：固定在卡片底部，高度與間距一致；只在適用時顯示 */}
      <div className="mt-auto grid gap-2 border-t border-line pt-3">
        <div className="grid grid-cols-2 gap-2">
          <button type="button" aria-label={t('inv.stock.useAria', { name: x.name })} disabled={x.stock <= 0} onClick={() => adjustStock(x.id, -1)} className={actionGhost}>
            <Icon name="minus" className="size-[1.2em]" />
            {t('inv.stock.use')}
          </button>
          <button type="button" aria-label={t('inv.stock.addAria', { name: x.name })} onClick={() => adjustStock(x.id, 1)} className={actionGhost}>
            <Icon name="plus" className="size-[1.2em]" />
            {t('inv.stock.add')}
          </button>
        </div>
        {(x.cycleDays > 0 || showShopping) && (
          <div className="flex flex-wrap gap-2">
            {x.cycleDays > 0 && (
              <button
                type="button"
                className={`${actionGhost} flex-1 basis-[9rem]`}
                onClick={() => {
                  markReplaced(x.id, todayISO)
                  onToast(t('inv.toast.replaced', { name: x.name }))
                }}
              >
                {t('inv.action.replaced')}
              </button>
            )}
            {link.state === 'bought' ? (
              <button
                type="button"
                className={`${actionPrimary} flex-1 basis-[12rem]`}
                onClick={() => {
                  const n = restockFromShopping(x.id)
                  onToast(t('inv.toast.restocked', { name: x.name, count: n, unit }))
                }}
              >
                {t('inv.action.restock', { count: link.expense.quantity ?? 1, unit })}
              </button>
            ) : link.state === 'pending' ? (
              <span className={`${actionBtn} flex-1 basis-[12rem] bg-sage-light text-sage-dark`} aria-live="polite">
                <Icon name="check" className="size-[1.2em]" />
                {t('inv.action.inList', { count: link.expense.quantity ?? 1, unit })}
              </span>
            ) : (
              low && (
                <button
                  type="button"
                  className={`${actionPrimary} flex-1 basis-[12rem]`}
                  onClick={() => {
                    const n = addToShopping(x.id, todayISO, time)
                    if (n > 0) onToast(t('inv.toast.added', { name: x.name, count: n, unit }))
                  }}
                >
                  {t('inv.action.addToList', { count: restockQty(x), unit })}
                </button>
              )
            )}
          </div>
        )}
      </div>
    </li>
  )
}

/** 這個週期已經過了幾 %（0–100） */
function cyclePercent(x: InventoryItem, todayISO: string) {
  if (!x.lastReplaced || x.cycleDays <= 0) return 0
  return Math.min(100, Math.max(0, (daysBetween(x.lastReplaced, todayISO) / x.cycleDays) * 100))
}

const num = (s: string, fallback = 0) => {
  const n = Number(s)
  return Number.isFinite(n) && n >= 0 ? n : fallback
}

function ItemDialog({ item, todayISO, onClose }: { item: InventoryItem | null; todayISO: string; onClose: () => void }) {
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
