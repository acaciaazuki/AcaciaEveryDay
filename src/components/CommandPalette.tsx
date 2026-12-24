import { Icon } from './AcaciaIcons'
import { Command } from 'cmdk'
import * as RD from '@radix-ui/react-dialog'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import { PLACE_CATEGORIES, type PlaceCategory } from '../core/categories'
import { formatCurrency, formatMoney } from '../core/format'
import { useCurrency } from '../hooks/useCurrency'
import { useFocusReturn } from '../hooks/useFocusReturn'
import { SEARCH_SCOPES, excerpt, searchAll, splitHighlight, tokenize, type SearchFormat, type SearchHit, type SearchKind, type SearchScope } from '../core/search'
import { invCatLabel } from '../hooks/useInvCategories'
import { useAppStore } from '../store/useAppStore'
import { liveEvents } from '../core/trash'
import { scheduleText } from '../core/recurringText'
import { quickCreateInput, quickEventDraft, quickTaskDraft, showQuickCreate, splitAmount } from '../core/quickCreate'
import { DEFAULT_EVENT_TEXT } from '../core/categories'
import { toLocalISO } from '../core/date'
import { nowHHMM } from '../core/time'
import { showToast } from '../store/useToastStore'

const RECENT_KEY = 'acacia_recent_search'
const RECENT_MAX = 8

function loadRecent(): string[] {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]')
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string').slice(0, RECENT_MAX) : []
  } catch {
    return []
  }
}
function saveRecent(list: string[]) {
  try {
    if (list.length === 0) localStorage.removeItem(RECENT_KEY)
    else localStorage.setItem(RECENT_KEY, JSON.stringify(list))
  } catch {
    /* 無痕模式等情況存不了，不影響搜尋 */
  }
}

/** 把命中的關鍵字標出來 */
function Highlight({ text, tokens }: { text: string; tokens: string[] }) {
  return (
    <>
      {splitHighlight(text, tokens).map(([s, hit], i) =>
        hit ? (
          <mark key={i} className="rounded-sm bg-[color:var(--hc-bg-fde68a)] px-0.5 text-inherit">
            {s}
          </mark>
        ) : (
          <span key={i}>{s}</span>
        ),
      )}
    </>
  )
}

/** ⌘K / Ctrl+K 全域搜尋：行程、待辦、記帳（含已歸檔）、地點、訂閱、庫存、固定支出範本 */
export function CommandPalette({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const { t } = useTranslation()
  // ⌘K / Ctrl+K 快捷鍵在 CommandPaletteHost（首屏就載入）；這個檔案（含 cmdk）第一次打開時才下載
  const focusReturn = useFocusReturn(open)

  return (
    <RD.Root open={open} onOpenChange={onOpenChange}>
      <RD.Portal>
        <RD.Overlay className="fixed inset-0 z-40 bg-[color:var(--hc-bg-26363355)] backdrop-blur-[2px]" />
        <RD.Content
          {...focusReturn}
          aria-describedby={undefined}
          className="fixed top-[12dvh] left-1/2 z-50 w-[min(600px,calc(100vw-32px))] -translate-x-1/2 overflow-hidden rounded-(--radius-card) bg-elevated shadow-card"
        >
          <RD.Title className="sr-only">{t('search.title')}</RD.Title>
          {/* 內容只在開啟時才存在，所以每次開啟都是乾淨的搜尋框 */}
          <PaletteBody onOpenChange={onOpenChange} />
        </RD.Content>
      </RD.Portal>
    </RD.Root>
  )
}

function PaletteBody({ onOpenChange }: { onOpenChange: (o: boolean) => void }) {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const { events: allPersonalEvents, tasks, shopping, archives, places, subscriptions, inventory, invCats, recurring, diary } = useAppStore()
  // 「最近刪除」裡的行程搜尋不到
  const events = liveEvents(allPersonalEvents)
  const [query, setQuery] = useState('')
  const [scope, setScope] = useState<SearchScope>('all')
  const [recent, setRecent] = useState<string[]>(loadRecent)
  const lng = i18n.resolvedLanguage ?? 'zh-TW'
  const currency = useCurrency()

  // 以「+」開頭代表要新增：搜尋用去掉「+」的文字，底部固定列出新增選項
  const create = useMemo(() => quickCreateInput(query), [query])
  const searchQuery = create.forced ? create.text : query
  const tokens = useMemo(() => tokenize(searchQuery), [searchQuery])
  const fmt = useMemo<SearchFormat>(
    () => ({
      money: (n, cur) => formatMoney(n, lng, cur || currency),
      expenseCat: (e) => (e.cat === 'other' && e.customCat ? e.customCat : t(`expenseCat.${e.cat}`)),
      placeCat: (c) => t(`placeCat.${c}`),
      subMoney: (x) => formatCurrency(x.amount, x.currency, lng),
      subCat: (c) => t(`subs.cat.${c}`),
      invCat: (c) => invCatLabel(c, invCats, t),
      invMeta: (x) => t('inv.searchMeta', { count: x.stock, unit: x.unit || t('inv.defaultUnit') }),
      recurringMeta: (x) => t('recurring.searchMeta', { schedule: scheduleText(x, t, lng), amount: formatMoney(x.amount, lng, x.currency) }),
    }),
    // eslint 無法追 t 的穩定性；語系變了就重算
    [invCats, lng, currency, t],
  )
  const data = useMemo(
    () => ({ events, tasks, shopping, archives, places, subscriptions, inventory, recurring, diary }),
    [events, tasks, shopping, archives, places, subscriptions, inventory, recurring, diary],
  )
  const hits = useMemo(() => searchAll(data, searchQuery, scope, fmt), [data, searchQuery, scope, fmt])

  const counts = useMemo(() => {
    const all = searchAll(data, searchQuery, 'all', fmt)
    const c: Record<SearchScope, number> = {
      all: all.length,
      events: 0,
      tasks: 0,
      shopping: 0,
      places: 0,
      subscriptions: 0,
      inventory: 0,
      recurring: 0,
      diary: 0,
    }
    for (const h of all) c[h.kind]++
    return c
  }, [data, searchQuery, fmt])

  const remember = () => {
    const q = query.trim()
    if (!q) return
    const next = [q, ...recent.filter((r) => r !== q)].slice(0, RECENT_MAX)
    setRecent(next)
    saveRecent(next)
  }
  const go = (hit: SearchHit) => {
    remember()
    onOpenChange(false)
    void navigate(hit.path)
  }
  // 快速新增：沿用各頁的新增函式與預設值，新增後關閉面板，提示裡可以一鍵復原
  const showCreate = tokens.length > 0 && showQuickCreate(create, hits.length)
  const taskDraft = showCreate ? quickTaskDraft(create.text) : null
  const eventDraft = showCreate ? quickEventDraft(create.text) : null
  const expenseDraft = showCreate ? splitAmount(create.text) : null
  const whenText = (date: string, time: string) =>
    [date ? `${Number(date.slice(5, 7))}/${Number(date.slice(8, 10))}` : '', time].filter(Boolean).join(' ')
  const finishCreate = (message: string, undo: () => void) => {
    onOpenChange(false)
    showToast({ message, action: { label: t('trash.undo'), onClick: undo } })
  }
  const createTask = () => {
    if (!taskDraft) return
    const id = useAppStore.getState().addTask({ title: taskDraft.title, loc: '', date: taskDraft.date, time: taskDraft.time })
    finishCreate(t('search.create.addedTask', { title: taskDraft.title }), () => useAppStore.getState().discardTask(id))
  }
  const createEvent = () => {
    if (!eventDraft) return
    const id = useAppStore.getState().addEvent({ ...eventDraft, note: '', titleColor: DEFAULT_EVENT_TEXT, bgColor: '#eaf6ef' })
    finishCreate(t('search.create.addedEvent', { title: eventDraft.title }), () => useAppStore.getState().discardEvents([id]))
  }
  const createExpense = () => {
    if (!expenseDraft) return
    const st = useAppStore.getState()
    const amt = expenseDraft.amount ?? 0
    const id = st.addExpense({ title: expenseDraft.title, amt, store: '', cat: 'other', customCat: '', date: toLocalISO(), time: nowHHMM(), bgColor: '#ffffff', currency })
    // 跟記帳視窗一樣：有金額就當作已經花掉了（已付款），沒有金額就當購物清單
    if (amt > 0) st.toggleExpense(id)
    finishCreate(t('search.create.addedExpense', { title: expenseDraft.title }), () => {
      const s = useAppStore.getState()
      // 已付款時先取消打勾，連動補進的庫存一起扣回，再移除這一筆
      if (s.shopping.find((x) => x.id === id)?.done) s.toggleExpense(id)
      s.removeExpense(id)
    })
  }

  const clearRecent = () => {
    setRecent([])
    saveRecent([])
  }

  const badgeLabel = (k: SearchKind) => t(`search.badge.${k}`)
  const badge = 'shrink-0 rounded-md bg-mint px-2 py-0.5 text-[length:calc(10px*var(--fs))] font-bold text-sage-dark'
  const item = 'flex cursor-pointer items-start gap-3 rounded-lg px-3 py-2.5 text-[length:calc(13px*var(--fs))] data-[selected=true]:bg-sage-light'

  return (
    <Command label={t('search.title')} shouldFilter={false} loop>
      <div className="flex items-center gap-1 border-b border-line px-4">
        <Icon name="search" className="text-sage" />
        <Command.Input autoFocus value={query} onValueChange={setQuery} placeholder={t('search.placeholder')} className="h-12 min-w-0 flex-1 bg-transparent px-1 text-sm outline-none" />
        {query && (
          <button type="button" aria-label={t('search.clear')} onClick={() => setQuery('')} className="tap-target grid size-7 place-items-center rounded-full text-muted hover:bg-oat">
            <Icon name="close" className="size-[1.4em]" />
          </button>
        )}
        <RD.Close className="rounded-md border border-line px-2 py-1 text-[length:calc(11px*var(--fs))] font-medium text-muted hover:bg-oat">{t('search.close')}</RD.Close>
      </div>

      <div role="tablist" aria-label={t('search.scope')} className="flex gap-1.5 overflow-x-auto border-b border-line px-3 py-2">
        {SEARCH_SCOPES.map((s) => (
          <button
            key={s}
            type="button"
            role="tab"
            aria-selected={scope === s}
            onClick={() => setScope(s)}
            className={`shrink-0 rounded-full px-3 py-1 text-xs font-bold transition ${scope === s ? 'bg-sage text-on-sage' : 'bg-oat text-muted hover:text-ink'}`}
          >
            {t(`search.scopes.${s}`)}
            {tokens.length > 0 && <span className="ml-1 opacity-70">{counts[s]}</span>}
          </button>
        ))}
      </div>

      <Command.List className="max-h-[56dvh] overflow-y-auto p-2">
        {tokens.length === 0 ? (
          <div className="px-3 py-4">
            <p className="text-[length:calc(13px*var(--fs))] text-muted">{t('search.hint')}</p>
            <p className="mt-1 text-[length:calc(11px*var(--fs))] text-muted">{t('search.create.hint')}</p>
            {recent.length > 0 && (
              <div className="mt-4">
                <div className="mb-2 flex items-center justify-between">
                  <h3 className="text-[length:calc(10px*var(--fs))] font-bold tracking-widest text-muted">{t('search.recent')}</h3>
                  <button type="button" onClick={clearRecent} className="text-[length:calc(11px*var(--fs))] text-muted hover:text-ink">
                    {t('search.clearRecent')}
                  </button>
                </div>
                <ul className="flex flex-wrap gap-2">
                  {recent.map((r) => (
                    <li key={r}>
                      <button type="button" onClick={() => setQuery(r)} className="rounded-full border border-line px-3 py-1 text-xs hover:bg-sage-light">
                        {r}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        ) : (
          <>
          {hits.length === 0 &&
            (showCreate ? (
              <p className="px-3 pt-3 pb-2 text-[length:calc(13px*var(--fs))] text-muted">{t('search.empty')}</p>
            ) : (
              <Command.Empty className="py-8 text-center text-[length:calc(13px*var(--fs))] text-muted">{t('search.empty')}</Command.Empty>
            ))}
          {hits.map((h) => (
            <Command.Item key={h.key} value={h.key} onSelect={() => go(h)} className={item}>
              <span className={`${badge} inline-flex items-center gap-1`}>
                {h.kind === 'subscriptions' && <Icon name="subscription" className="size-[1.7em]" />}
                {h.kind === 'inventory' && <Icon name="inventory" className="size-[1.7em]" />}
                {h.kind === 'diary' && <Icon name="pencil" className="size-[1.7em]" />}
                {h.kind === 'recurring' && <Icon name="recurring" className="size-[1.7em]" />}
                {h.kind === 'places' && <Icon name={PLACE_CATEGORIES[(places.find((p) => p.id === h.id)?.cat ?? 'other') as PlaceCategory]?.icon ?? 'pin'} className="size-[1.7em]" />}
                {badgeLabel(h.kind)}
              </span>
              <span className="min-w-0 flex-1">
                <span className={`block truncate ${h.done ? 'line-through opacity-60' : ''}`}>
                  <Highlight text={h.title} tokens={tokens} />
                </span>
                {h.meta && (
                  <small className="block truncate text-[length:calc(11px*var(--fs))] text-muted">
                    <Highlight text={h.meta} tokens={tokens} />
                  </small>
                )}
                {h.snippet && (
                  <small className="mt-0.5 block truncate text-[length:calc(11px*var(--fs))] text-[color:var(--hc-text-55645d)]">
                    <b className="mr-1 font-semibold">{t(`search.field.${h.snippet.field}`)}</b>
                    <Highlight text={excerpt(h.snippet.text, tokens)} tokens={tokens} />
                  </small>
                )}
              </span>
              {h.archived && <span className="shrink-0 rounded-md border border-line px-1.5 py-0.5 text-[length:calc(10px*var(--fs))] text-muted">{t('search.archived')}</span>}
            </Command.Item>
          ))}
          {showCreate && taskDraft && eventDraft && expenseDraft && (
            <Command.Group
              data-quick-create
              heading={t('search.create.heading')}
              className={`${hits.length > 0 ? 'mt-1 border-t border-line pt-1' : ''} [&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:pt-2 [&_[cmdk-group-heading]]:pb-1 [&_[cmdk-group-heading]]:text-[length:calc(10px*var(--fs))] [&_[cmdk-group-heading]]:font-bold [&_[cmdk-group-heading]]:tracking-widest [&_[cmdk-group-heading]]:text-muted`}
            >
              <Command.Item value="__create_task" onSelect={createTask} className={item}>
                <span aria-hidden className="grid size-[calc(26px*var(--fs))] shrink-0 place-items-center rounded-lg bg-mint text-sage-dark">
                  <Icon name="tasks" className="size-[1.5em]" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{t('search.create.task')}</span>
                  <small className="block truncate text-[length:calc(11px*var(--fs))] text-muted">
                    {[taskDraft.title, whenText(taskDraft.date, taskDraft.time)].filter(Boolean).join(' · ')}
                  </small>
                </span>
              </Command.Item>
              <Command.Item value="__create_event" onSelect={createEvent} className={item}>
                <span aria-hidden className="grid size-[calc(26px*var(--fs))] shrink-0 place-items-center rounded-lg bg-mint text-sage-dark">
                  <Icon name="calendar" className="size-[1.5em]" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{t('search.create.event')}</span>
                  <small className="block truncate text-[length:calc(11px*var(--fs))] text-muted">
                    {[eventDraft.title, whenText(eventDraft.dateISO, eventDraft.start)].filter(Boolean).join(' · ')}
                  </small>
                </span>
              </Command.Item>
              <Command.Item value="__create_expense" onSelect={createExpense} className={item}>
                <span aria-hidden className="grid size-[calc(26px*var(--fs))] shrink-0 place-items-center rounded-lg bg-mint text-sage-dark">
                  <Icon name="ledger" className="size-[1.5em]" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{t('search.create.expense')}</span>
                  <small className="block truncate text-[length:calc(11px*var(--fs))] text-muted">
                    {expenseDraft.amount != null
                      ? t('search.create.expenseMeta', { title: expenseDraft.title, amount: formatMoney(expenseDraft.amount, lng, currency) })
                      : expenseDraft.title}
                  </small>
                </span>
              </Command.Item>
            </Command.Group>
          )}
          </>
        )}
      </Command.List>
    </Command>
  )
}

export default CommandPalette
