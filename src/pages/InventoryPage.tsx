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
import { SampleChip, SampleNotice } from '../components/SampleNotice'
import { isSampleId } from '../core/appMerge'
import { Toast } from '../components/Toast'
import { toLocalISO } from '../core/date'
import type { IconName } from '../core/icons'
import {
  dueDates,
  dueTone,
  isDue,
  isLow,
  matchesFilter,
  matchesQuery,
  restockQty,
  sampleInventory,
  shoppingLink,
  sortInventory,
  type DueInfo,
  type DueTone,
  type InvFilter,
  type SampleKey,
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
import { CARD_FRAME, CARD_GRID } from '../components/cardGrid'
import { useThemedColors } from '../theme/useThemedColors'

const card = 'rounded-(--radius-card) bg-paper p-5 shadow-card'
const badge = 'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[length:calc(10px*var(--fs))] font-bold whitespace-nowrap'

/** 警示標籤配色：紅＝逾期、橘＝3 天內、黃＝7 天內、藍＝還早、紫＝待補貨、綠＝庫存充足 */
const TONE: Record<DueTone | 'low' | 'enough', string> = {
  overdue: 'bg-[color:var(--hc-bg-fde2e1)] text-[color:var(--hc-text-b83a2e)]',
  urgent: 'bg-[color:var(--hc-bg-ffe6d1)] text-[color:var(--hc-text-b4532a)]',
  soon: 'bg-weekend text-[color:var(--hc-text-7a6232)]',
  ok: 'bg-[color:var(--hc-bg-e0f2fe)] text-[color:var(--hc-text-1d6fa5)]',
  low: 'bg-[color:var(--hc-bg-efe6fb)] text-[color:var(--hc-text-6b3fa0)]',
  enough: 'bg-sage-light text-sage-dark',
}

const hhmm = (d: Date) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`

export function InventoryPage() {
  const { t, i18n } = useTranslation()
  const items = useAppStore((s) => s.inventory)
  const shopping = useAppStore((s) => s.shopping)
  const loadSampleInventory = useAppStore((s) => s.loadSampleInventory)
  const removeInventory = useAppStore((s) => s.removeInventory)
  const [editing, setEditing] = useState<InventoryItem | 'new' | null>(null)
  const [filter, setFilter] = useState<InvFilter>('all')
  const [query, setQuery] = useState('')
  const [catFilter, setCatFilter] = useState('all')
  const [managing, setManaging] = useState(false)
  const cats = useInvCategories()
  const [toast, setToast] = useState<string | null>(null)
  const clearToast = useCallback(() => setToast(null), [])
  useOpenFromUrl(items, setEditing)

  const lng = i18n.resolvedLanguage ?? 'zh-TW'
  const now = useNow()
  const todayISO = toLocalISO(now)
  const samples = () => sampleInventory(todayISO, (k: SampleKey, f) => t(`inv.sample.${k}.${f}`))

  // 範例不再自動帶入：清單空白時按「載入範例資料」才加入，卡片標示「範例」，可以一鍵清除
  const sampleItems = items.filter((x) => isSampleId(x.id))
  const clearSamples = () => {
    for (const x of sampleItems) removeInventory(x.id)
    setToast(t('common.samplesCleared', { count: sampleItems.length }))
  }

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

      {/* A. 狀態總覽 */}
      <section className="mb-5 rounded-(--radius-card) bg-linear-to-br from-mint to-sage-light p-6">
        <h2 className="mb-1.5 text-lg font-extrabold">{t('inv.board.title')}</h2>
        <p className="mb-4 text-[length:calc(13px*var(--fs))] text-[color:var(--hc-text-55645d)]">
          {attention > 0 ? (
            <span data-attention-summary>
              {t('inv.board.attention', { count: attention })}
              {both > 0 && ` ${t('inv.board.both', { count: both })}`}
            </span>
          ) : (
            t('inv.board.text')
          )}
        </p>
        <div className="grid grid-cols-1 gap-3 min-[481px]:grid-cols-3">
          {/* 統計卡就是狀態篩選：點一下只看這一類（亮起），再點一次回到全部 */}
          <Stat icon="clock" bg="#ffe6d1" label={t('inv.board.due')} value={t('inv.board.unit', { count: dueCount })} active={filter === 'due'} onClick={() => toggleFilter('due')} alert={dueCount > 0} />
          <Stat icon="shopping" bg="#efe6fb" label={t('inv.board.low')} value={t('inv.board.unit', { count: lowCount })} active={filter === 'low'} onClick={() => toggleFilter('low')} alert={lowCount > 0} />
          <Stat icon="inventory" bg="#dff2e9" label={t('inv.board.total')} value={t('inv.board.unit', { count: items.length })} active={filter === 'all'} onClick={() => setFilter('all')} />
        </div>
      </section>

      {/* B. 用品清單 */}
      <section className={card}>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-bold">{t('inv.list.title')}</h2>
          <div className="flex items-center gap-2">
            <span className="text-xs text-muted">{t('inv.list.count', { count: items.length })}</span>
            <Button variant="ghost" className="inline-flex items-center gap-1 px-3! py-1.5!" onClick={() => setManaging(true)}>
              <Icon name="tag" className="size-[1.3em]" />
              {t('inv.cats.manage')}
            </Button>
          </div>
        </div>
        <div className="mb-4 flex flex-wrap items-center gap-3">
          {filter !== 'all' && (
            <span data-inv-active-filter className="inline-flex items-center gap-1.5 rounded-full bg-sage-light py-1 pr-1 pl-3 text-xs font-bold text-sage-dark">
              {t(`inv.filter.${filter}`)}
              <span className="opacity-60">{countOf(filter)}</span>
              <button type="button" onClick={() => setFilter('all')} aria-label={t('inv.list.clearFilter')} title={t('inv.list.clearFilter')} className="grid size-5 place-items-center rounded-full hover:bg-paper">
                <Icon name="close" className="size-[1.1em]" />
              </button>
            </span>
          )}
          <div className="w-full min-[481px]:w-56">
            <IconSelect compact hideLabel label={t('inv.list.catFilter')} value={activeCat} options={catOptions} onChange={setCatFilter} />
          </div>
          <label className="flex min-w-[200px] flex-1 items-center gap-2 rounded-full border border-line bg-oat px-3 py-1.5 focus-within:border-sage">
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
        </div>

        {items.length === 0 ? (
          <div className="grid justify-items-center gap-3 py-6 text-center text-muted">
            <p>{t('inv.list.empty')}</p>
            <Button variant="ghost" onClick={() => loadSampleInventory(samples())}>
              {t('inv.list.loadSamples')}
            </Button>
          </div>
        ) : shown.length === 0 ? (
          <p className="rounded-xl border border-dashed border-line py-8 text-center text-[length:calc(13px*var(--fs))] text-muted">{t('inv.list.noMatch')}</p>
        ) : (
          <>
          <SampleNotice count={sampleItems.length} onClear={clearSamples} />
          <ul className={CARD_GRID} aria-label={t('inv.list.title')}>
            {shown.map((x) => (
              <ItemCard key={x.id} item={x} todayISO={todayISO} time={hhmm(now)} link={shoppingLink(x, shopping)} dateLabel={dateLabel} onEdit={() => setEditing(x)} onToast={setToast} />
            ))}
          </ul>
          </>
        )}
      </section>

      {editing && <ItemDialog key={editing === 'new' ? 'new' : editing.id} item={editing === 'new' ? null : editing} todayISO={todayISO} onClose={() => setEditing(null)} />}
      {managing && <InvCategoryDialog onClose={() => setManaging(false)} />}
      {toast && <Toast message={toast} onDone={clearToast} />}
    </>
  )
}

function Stat({ icon, bg, label, value, onClick, alert, active }: { icon: IconName; bg: string; label: string; value: ReactNode; onClick: () => void; alert?: boolean; active: boolean }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`grid content-start gap-2 rounded-(--radius-card) p-4 text-left shadow-soft ring-2 transition hover:-translate-y-px ${active ? 'bg-paper ring-sage' : 'bg-paper/85 ring-transparent'}`}
    >
      <span className="flex items-center gap-2 text-[length:calc(12px*var(--fs))] font-semibold text-[color:var(--hc-text-55645d)]">
        <IconBadge name={icon} bg={bg} />
        {label}
      </span>
      <span className={`text-[length:calc(20px*var(--fs))] leading-tight font-extrabold tracking-tight ${alert ? 'text-[color:var(--hc-text-b4532a)]' : ''}`}>{value}</span>
    </button>
  )
}

function DueBadge({ d }: { d: DueInfo }) {
  const { t } = useTranslation()
  const text = d.daysLeft < 0 ? t('inv.due.overdue', { count: -d.daysLeft }) : d.daysLeft === 0 ? t('inv.due.today') : t('inv.due.inDays', { count: d.daysLeft })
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
  const unit = x.unit || t('inv.defaultUnit')
  const label = (d: DueInfo) => t(`inv.due.${d.kind}`)
  // 自訂卡片顏色：卡片本身換色，裡面自帶淺色底的小區塊與按鈕維持原本的文字色（text-ink），才不會淺底配淺字
  const cs = useCardStyle()(x)

  return (
    <li className={`grid content-start gap-3 bg-paper ${CARD_FRAME}`} style={{ ...cs, borderLeftColor: tc.fg(st.fg) }}>
      <div className="flex items-start gap-3">
        <IconBadge name={st.icon} bg={st.bg} />
        <button type="button" className="min-w-0 flex-1 text-left" onClick={onEdit}>
          <strong className="flex min-w-0 items-center gap-1.5 text-sm">
            <span className="truncate">{x.name}</span>
            {isSampleId(x.id) && <SampleChip />}
          </strong>
          <small className="mt-0.5 block text-[length:calc(11px*var(--fs))] text-muted" style={subtle(cs)}>{[st.label, x.note].filter(Boolean).join(' · ')}</small>
        </button>
        <div className="flex shrink-0 flex-wrap justify-end gap-1">
          {dues[0] && dues[0].daysLeft <= 7 && <DueBadge d={dues[0]} />}
          <span className={`${badge} ${low ? TONE.low : TONE.enough}`}>{low ? t('inv.badge.low') : t('inv.badge.enough')}</span>
        </div>
      </div>

      {/* 更換週期與有效期限 */}
      {dues.length > 0 && (
        <ul className="grid gap-1.5 rounded-lg bg-oat px-3 py-2 text-[length:calc(12px*var(--fs))] text-ink">
          {dues.map((d) => (
            <li key={d.kind} className="grid gap-1">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span className="font-semibold text-[color:var(--hc-text-55645d)]">{label(d)}</span>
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
                <div className="h-1.5 overflow-hidden rounded-full bg-[color:var(--hc-bg-e6ece8)]" role="progressbar" aria-label={t('inv.due.progress', { name: x.name })} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(cyclePercent(x, todayISO))}>
                  <div className={`h-full rounded-full ${d.daysLeft < 0 ? 'bg-[color:var(--hc-bg-e08a7e)]' : d.daysLeft <= 7 ? 'bg-[color:var(--hc-bg-f0b766)]' : 'bg-sage'}`} style={{ width: `${cyclePercent(x, todayISO)}%` }} />
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      {/* 庫存 */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-[length:calc(12px*var(--fs))] text-muted" style={subtle(cs)}>
          {t('inv.stock.label')}
          <b className={`mx-1 text-[length:calc(18px*var(--fs))] ${low ? 'text-[color:var(--hc-text-6b3fa0)]' : 'text-ink'}`} style={cs && !low ? { color: cs.color } : undefined}>{x.stock}</b>
          {unit} · {t('inv.stock.min', { count: x.minStock, unit })}
        </span>
        <div className="ml-auto flex gap-1.5">
          <button type="button" aria-label={t('inv.stock.useAria', { name: x.name })} disabled={x.stock <= 0} onClick={() => adjustStock(x.id, -1)} className="inline-flex items-center gap-1 rounded-full border border-line bg-paper px-3 py-1 text-xs font-bold text-ink hover:bg-sage-light disabled:opacity-40">
            <Icon name="minus" className="size-[1.2em]" />
            {t('inv.stock.use')}
          </button>
          <button type="button" aria-label={t('inv.stock.addAria', { name: x.name })} onClick={() => adjustStock(x.id, 1)} className="inline-flex items-center gap-1 rounded-full border border-line bg-paper px-3 py-1 text-xs font-bold text-ink hover:bg-sage-light">
            <Icon name="plus" className="size-[1.2em]" />
            {t('inv.stock.add')}
          </button>
        </div>
      </div>

      {/* 動作：已更換、與購物清單連動 */}
      {(x.cycleDays > 0 || low || link.state !== 'none') && (
        <div className="flex flex-wrap gap-2 border-t border-line pt-3">
          {x.cycleDays > 0 && (
            <Button
              variant="ghost"
              className="px-3! py-1.5!"
              onClick={() => {
                markReplaced(x.id, todayISO)
                onToast(t('inv.toast.replaced', { name: x.name }))
              }}
            >
              {t('inv.action.replaced')}
            </Button>
          )}
          {link.state === 'bought' ? (
            <Button
              className="ml-auto px-3! py-1.5!"
              onClick={() => {
                const n = restockFromShopping(x.id)
                onToast(t('inv.toast.restocked', { name: x.name, count: n, unit }))
              }}
            >
              {t('inv.action.restock', { count: link.expense.quantity ?? 1, unit })}
            </Button>
          ) : link.state === 'pending' ? (
            <span className="ml-auto inline-flex items-center gap-1 rounded-(--radius-control) bg-sage-light px-3 py-1.5 text-xs font-bold text-sage-dark" aria-live="polite">
              <Icon name="check" className="size-[1.2em]" />
              {t('inv.action.inList', { count: link.expense.quantity ?? 1, unit })}
            </span>
          ) : (
            low && (
              <Button
                className="ml-auto px-3! py-1.5!"
                onClick={() => {
                  const n = addToShopping(x.id, todayISO, time)
                  if (n > 0) onToast(t('inv.toast.added', { name: x.name, count: n, unit }))
                }}
              >
                {t('inv.action.addToList', { count: restockQty(x), unit })}
              </Button>
            )
          )}
        </div>
      )}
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
const selectClass = 'w-full min-w-0 rounded-(--radius-control) border border-line bg-oat px-3 py-2.5 text-sm font-normal text-ink outline-none focus:border-sage'

/** 單位下拉選單：常用單位、用過的自訂單位，最後一項「其他…」（自行輸入） */
function UnitSelect({ value, custom, options, onPick, onCustom }: { value: string; custom: boolean; options: string[]; onPick: (unit: string) => void; onCustom: () => void }) {
  const { t } = useTranslation()
  const shown = custom ? CUSTOM_UNIT : value.trim() || t('inv.defaultUnit')
  const list = options.includes(shown) || shown === CUSTOM_UNIT ? options : [...options, shown]
  return (
    <label className="grid min-w-0 gap-1.5 text-xs font-semibold text-muted">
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
