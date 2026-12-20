import { externalLinkProps } from '../core/safeUrl'
import { Icon } from '../components/AcaciaIcons'
import { useEffect, useState, type CSSProperties } from 'react'
import { useTranslation } from 'react-i18next'
import { getLocationAdapter, type LocationError } from '../adapters/geofence'
import { Button } from '../components/Button'
import { PageAddButton } from '../components/IconButton'
import { EventDialog } from '../components/LazyDialogs'
import { PageHead } from '../components/PageHead'
import { PlaceDialog } from '../components/PlaceDialog'
import { SortableList } from '../components/SortableList'
import { PLACE_CATEGORIES, PLACE_CATEGORY_KEYS, type PlaceCategory } from '../core/categories'
import { toLocalISO } from '../core/date'
import { formatDistance, openStatus, PLACE_SORTS, sortByCategory, sortByDistance, sortByOpen, todayHoursText, type OpenStatus, type PlaceSort } from '../core/placeSort'
import { cleanPlaceText, mapsUrl } from '../core/places'
import type { LatLng } from '../core/reminders'
import type { Place } from '../core/schema'
import { formatTime } from '../core/time'
import { subtle, useCardStyle } from '../hooks/useCardStyle'
import { useNow } from '../hooks/useNow'
import { useOpenFromUrl } from '../hooks/useOpenFromUrl'
import { useAppStore } from '../store/useAppStore'
import { useConsentStore } from '../store/useConsentStore'
import { useThemedColors } from '../theme/useThemedColors'

/** 依距離排序用的目前位置：只放在記憶體，不儲存、不上傳 */
type Loc = { kind: 'idle' } | { kind: 'locating' } | { kind: 'ok'; here: LatLng } | { kind: 'error'; reason: LocationError | 'unsupported' | 'consent' }

const OPEN_BADGE: Record<OpenStatus['state'], string> = {
  open: 'bg-sage text-on-sage',
  later: 'bg-[color:var(--hc-bg-fff3dc)] text-[color:var(--hc-text-9a6a17)]',
  ended: 'bg-[color:var(--hc-bg-eef1ef)] text-[color:var(--hc-text-66766e)]',
  closed: 'bg-[color:var(--hc-bg-fdecea)] text-[color:var(--hc-text-b4533c)]',
  unknown: 'bg-[color:var(--hc-bg-f3f4f3)] text-[color:var(--hc-text-8a958f)]',
}

const pill = (on: boolean) =>
  `shrink-0 rounded-full border px-3 py-1.5 text-xs font-semibold ${on ? 'border-sage bg-sage text-on-sage' : 'border-line bg-paper text-[color:var(--hc-text-55645d)] hover:bg-sage-light'}`

export function PlacesPage() {
  const { t } = useTranslation()
  const tc = useThemedColors()
  const cardStyle = useCardStyle()
  const places = useAppStore((s) => s.places)
  const sort: PlaceSort = useAppStore((s) => s.settings.placeSort) ?? 'custom'
  const setPlaceSort = useAppStore((s) => s.setPlaceSort)
  const reorderPlaces = useAppStore((s) => s.reorderPlaces)
  const consented = useConsentStore((s) => s.status === 'accepted')
  const [cat, setCat] = useState<PlaceCategory | 'all'>('all')
  const [q, setQ] = useState('')
  const [editing, setEditing] = useState<Place | 'new' | null>(null)
  const [scheduling, setScheduling] = useState<Place | null>(null)
  const [reordering, setReordering] = useState(false)
  const [loc, setLoc] = useState<Loc>({ kind: 'idle' })
  // 展開「七天營業時間」的地點（只在這次瀏覽有效，不儲存）
  const [expandedHours, setExpandedHours] = useState<ReadonlySet<string>>(() => new Set())
  const toggleHours = (id: string) =>
    setExpandedHours((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  const now = useNow()
  useOpenFromUrl(places, setEditing)

  const locate = async () => {
    // 同意隱私權政策之前不啟動定位（同意畫面擋住整個 App，這裡再保險檢查一次）
    if (!consented) return setLoc({ kind: 'error', reason: 'consent' })
    const adapter = getLocationAdapter()
    if (!adapter.supported) return setLoc({ kind: 'error', reason: 'unsupported' })
    setLoc({ kind: 'locating' })
    try {
      const fix = await adapter.getCurrent()
      setLoc({ kind: 'ok', here: { lat: fix.lat, lng: fix.lng } })
    } catch (e) {
      setLoc({ kind: 'error', reason: e === 'denied' || e === 'timeout' ? e : 'unavailable' })
    }
  }

  // 上次選了「距離」：只有在已經允許過定位時才自動取得位置，否則等使用者按按鈕，不主動跳出權限詢問
  const wantsDistance = sort === 'distance'
  useEffect(() => {
    if (!wantsDistance || !consented) return
    let cancelled = false
    const adapter = getLocationAdapter()
    if (!adapter.supported || !adapter.permission) return
    void adapter.permission().then((state) => {
      if (cancelled || state !== 'granted') return
      setLoc({ kind: 'locating' })
      adapter.getCurrent().then(
        (fix) => !cancelled && setLoc({ kind: 'ok', here: { lat: fix.lat, lng: fix.lng } }),
        (e) => !cancelled && setLoc({ kind: 'error', reason: e === 'denied' || e === 'timeout' ? e : 'unavailable' }),
      )
    })
    return () => {
      cancelled = true
    }
  }, [wantsDistance, consented])

  const chooseSort = (next: PlaceSort) => {
    setPlaceSort(next)
    if (next === 'distance' && loc.kind !== 'ok' && loc.kind !== 'locating') void locate()
  }

  const startReorder = () => {
    setReordering(true)
    if (sort !== 'custom') setPlaceSort('custom')
  }

  const needle = q.trim().toLowerCase()
  const filtered = places.filter(
    (p) => (cat === 'all' || p.cat === cat) && (!needle || [p.name, p.address, p.note].some((s) => s.toLowerCase().includes(needle))),
  )

  let shown = filtered
  let distances: Map<string, number | null> | null = null
  let statuses: Map<string, OpenStatus> | null = null
  if (sort === 'category') shown = sortByCategory(filtered)
  else if (sort === 'distance' && loc.kind === 'ok') ({ sorted: shown, distances } = sortByDistance(filtered, loc.here))
  else if (sort === 'open') ({ sorted: shown, statuses } = sortByOpen(filtered, now))
  const noCoords = distances ? [...distances.values()].filter((d) => d === null).length : 0

  const distanceText = (id: string) => {
    const d = distances?.get(id)
    if (d === undefined) return null
    if (d === null) return t('places.sort.distanceUnknown')
    const f = formatDistance(d)
    return t(`places.sort.${f.unit}`, { value: f.value })
  }
  const openText = (s: OpenStatus) => (s.state === 'later' && s.opensAt ? t('places.sort.status.laterAt', { time: formatTime(s.opensAt) }) : t(`places.sort.status.${s.state}`))

  const notice = (() => {
    if (sort === 'open') return { text: t('places.sort.openHint') }
    if (sort !== 'distance') return null
    switch (loc.kind) {
      case 'idle':
        return { text: t('places.sort.needLocation'), action: t('places.sort.useLocation') }
      case 'locating':
        return { text: t('places.sort.locating') }
      case 'error':
        return { text: t(`places.sort.error.${loc.reason}`), action: loc.reason === 'consent' || loc.reason === 'unsupported' ? undefined : t('places.sort.retry'), warn: true }
      case 'ok':
        return { text: [t('places.sort.located'), noCoords ? t('places.sort.noCoords', { count: noCoords }) : ''].filter(Boolean).join(' '), action: t('places.sort.relocate') }
    }
  })()

  return (
    <>
      <PageHead
        title={t('places.title')}
        // 搜尋框放在標題右側（寬螢幕同一行）；排序模式時不顯示
        aside={
          !reordering && (
            <label className="flex items-center gap-2 rounded-(--radius-control) border border-line bg-paper px-3 py-2.5 shadow-soft">
              <Icon name="search" className="text-muted" />
              <input aria-label={t('places.filterPlaceholder')} placeholder={t('places.filterPlaceholder')} value={q} onChange={(e) => setQ(e.target.value)} className="min-w-0 flex-1 bg-transparent text-sm outline-none" />
            </label>
          )
        }
        actions={<PageAddButton icon="pin" label={t('places.add')} hint={t('common.quickAddShortcut')} onClick={() => setEditing('new')} />}
      />

      {reordering ? (
        <section aria-labelledby="place-reorder-title" className="rounded-(--radius-card) bg-paper p-4 shadow-card sm:p-5">
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <div className="min-w-0 flex-1">
              <h2 id="place-reorder-title" className="text-sm font-bold">
                {t('places.sort.reorderTitle')}
              </h2>
              <p className="mt-0.5 text-xs text-muted">{t('places.sort.reorderHint')}</p>
            </div>
            <Button onClick={() => setReordering(false)}>{t('places.sort.done')}</Button>
          </div>
          <SortableList
            label={t('places.sort.reorderTitle')}
            items={places.map((p) => ({ id: p.id, label: p.name, icon: (PLACE_CATEGORIES[p.cat as PlaceCategory] ?? PLACE_CATEGORIES.other).icon }))}
            onChange={reorderPlaces}
          />
        </section>
      ) : (
        <>
      <div className="mb-3 flex gap-2 overflow-x-auto pb-1" role="radiogroup" aria-label={t('places.form.cat')}>
        {(['all', ...PLACE_CATEGORY_KEYS] as const).map((c) => (
          <button
            key={c}
            type="button"
            role="radio"
            aria-checked={cat === c}
            onClick={() => setCat(c)}
            className={pill(cat === c)}
          >
            {c === 'all' ? (
              t('places.all')
            ) : (
              <span className="inline-flex items-center gap-1.5">
                <Icon name={PLACE_CATEGORIES[c].icon} />
                {t(`placeCat.${c}`)}
              </span>
            )}
          </button>
        ))}
      </div>

      {/*
        排序列：排序：[自訂順序] [調整順序] [種類] [距離遠近] [今日營業]，右側留空。
        「調整順序」不是排序選項，不放進 radiogroup；radiogroup 用 contents 讓選項直接參與外層的 flex，
        再用 order 把「調整順序」排在「自訂順序」之後，所有按鈕維持同樣的 gap 並垂直置中。
      */}
      <div data-place-sort-row className="mb-3 flex flex-wrap items-center gap-2">
        <span id="place-sort-label" className="text-xs font-medium text-muted">
          {t('places.sort.label')}
        </span>
        <div role="radiogroup" aria-labelledby="place-sort-label" className="contents">
          {PLACE_SORTS.map((s, i) => (
            <button key={s} type="button" role="radio" aria-checked={sort === s} onClick={() => chooseSort(s)} className={`${pill(sort === s)} ${i === 0 ? '' : 'order-2'}`}>
              {t(`places.sort.${s}`)}
            </button>
          ))}
        </div>
        <Button variant="ghost" className="order-1" disabled={places.length < 2} onClick={startReorder}>
          {t('places.sort.reorder')}
        </Button>
      </div>

      <div aria-live="polite" className="mb-4 empty:hidden">
        {notice && (
          <p className={`flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-(--radius-control) border px-3 py-2 text-xs leading-relaxed ${notice.warn ? 'border-[color:var(--hc-line-f0d4c8)] bg-[color:var(--hc-bg-fff6f2)] text-[color:var(--hc-text-a24f37)]' : 'border-line bg-sage-light/50 text-[color:var(--hc-text-55645d)]'}`}>
            <span className="min-w-0 flex-1">{notice.text}</span>
            {notice.action && (
              <button type="button" onClick={() => void locate()} className="shrink-0 font-bold text-sage-dark underline underline-offset-2">
                {notice.action}
              </button>
            )}
          </p>
        )}
      </div>

      {shown.length === 0 ? (
        <div className="font-wenkai rounded-(--radius-card) bg-paper p-10 text-center text-muted shadow-card">{t('places.empty')}</div>
      ) : (
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(280px,1fr))] items-start gap-4">
          {shown.map((p) => {
            const c = PLACE_CATEGORIES[p.cat as PlaceCategory] ?? PLACE_CATEGORIES.other
            // 沒自訂顏色（或只存了預設白底）的卡片維持原本樣式
            const cs = (p.bgColor && p.bgColor !== '#ffffff') || p.titleColor ? cardStyle(p) : undefined
            return (
              <li key={p.id} className="flex flex-col rounded-(--radius-card) p-5 shadow-card" style={cs ?? { background: 'var(--color-paper)' }}>
                <div className="flex items-start gap-3.5">
                  <div className="grid size-[calc(48px*var(--fs))] shrink-0 place-items-center rounded-(--radius-card) text-[color:var(--hc-text-4f6b60)] shadow-soft" style={{ background: tc.bg(c.bg) }} aria-hidden>
                    <Icon name={c.icon} className="size-[68%]" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <strong className="block truncate text-[length:calc(15px*var(--fs))]">{p.name}</strong>
                    {/* 種類、距離、營業狀態與「編輯」同一列（省卡片高度）；窄螢幕放不下時自動換行，編輯維持靠右 */}
                    <div data-place-meta className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1.5">
                      <small className="text-[length:calc(11px*var(--fs))] font-medium text-muted" style={subtle(cs)}>{t(`placeCat.${p.cat}`)}</small>
                      {distances && <span className="rounded-full bg-sage-light px-2 py-0.5 text-[length:calc(11px*var(--fs))] font-bold text-sage-dark">{distanceText(p.id)}</span>}
                      {statuses?.get(p.id) && (
                        <span className={`rounded-full px-2 py-0.5 text-[length:calc(11px*var(--fs))] font-bold ${OPEN_BADGE[statuses.get(p.id)!.state]}`}>{openText(statuses.get(p.id)!)}</span>
                      )}
                      <Button variant="ghost" className="ml-auto shrink-0 px-3! py-1! text-[length:calc(11px*var(--fs))]!" onClick={() => setEditing(p)}>
                        {t('places.edit')}
                      </Button>
                    </div>
                  </div>
                </div>
                {p.address && (
                  <p className="mt-3 flex gap-1.5 text-xs text-[color:var(--hc-text-55645d)]" style={subtle(cs)}>
                    <Icon name="pin" className="mt-px text-[color:var(--hc-text-8aa096)]" />
                    {p.address}
                  </p>
                )}
                {cleanPlaceText(p.hours) && (
                  <PlaceHours
                    id={p.id}
                    hours={cleanPlaceText(p.hours)}
                    // 依今日營業排序時，狀態已經顯示在上方那列，這裡就不重複
                    status={statuses ? null : openStatus(p.hours, now)}
                    todayText={todayHoursText(p.hours, now)}
                    expanded={expandedHours.has(p.id)}
                    onToggle={() => toggleHours(p.id)}
                    openText={openText}
                    style={subtle(cs)}
                  />
                )}
                {cleanPlaceText(p.note) && <p className="mt-2.5 border-t border-dashed border-line pt-2.5 text-xs leading-relaxed whitespace-pre-wrap text-[color:var(--hc-text-66766e)]" style={subtle(cs)}>{cleanPlaceText(p.note)}</p>}
                <Button
                  variant="ghost"
                  data-schedule-place={p.id}
                  className="mt-3 w-full"
                  onClick={() => setScheduling(p)}
                >
                  <span className="inline-flex items-center justify-center gap-1.5">
                    <Icon name="calendar" className="size-[1.4em]" />
                    {t('places.scheduleEvent')}
                  </span>
                </Button>
                {/* 「編輯」移到上方後，Google Maps 滿版 */}
                <a href={mapsUrl(p)} {...externalLinkProps} className="mt-2 block w-full rounded-(--radius-control) bg-sage px-3 py-2.5 text-center text-xs font-bold text-on-sage hover:bg-sage-dark">
                  {t('places.openMaps')}
                </a>
              </li>
            )
          })}
        </ul>
      )}
        </>
      )}

      {editing && (
        <PlaceDialog
          key={editing === 'new' ? 'new' : editing.id}
          place={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSwitchToEdit={(existing) => setEditing(existing)}
        />
      )}
      {scheduling && (
        <EventDialog
          key={`schedule-${scheduling.id}`}
          event={null}
          date={toLocalISO(now)}
          initialDraft={{
            title: scheduling.name,
            note: [scheduling.address, scheduling.hours.split('\n')[0]].map((x) => (x ?? '').trim()).filter(Boolean).join(' · '),
          }}
          onClose={() => setScheduling(null)}
        />
      )}
    </>
  )
}

/**
 * 卡片上的營業時間：預設只顯示一行「營業中 · 今日 08:30–22:00」，
 * 按「七天」才展開完整的每週營業時間（避免每張卡片都印七行，甚至七次「24 小時營業」）。
 * 不是逐日格式的自由文字只有一行時直接顯示，多行時先顯示第一行。
 */
function PlaceHours({
  id,
  hours,
  status,
  todayText,
  expanded,
  onToggle,
  openText,
  style,
}: {
  id: string
  hours: string
  status: OpenStatus | null
  todayText: string | null
  expanded: boolean
  onToggle: () => void
  openText: (s: OpenStatus) => string
  /** 卡片自訂文字顏色時，營業時間跟著用（見 useCardStyle 的 subtle） */
  style?: CSSProperties
}) {
  const { t } = useTranslation()
  const lines = hours.split('\n').filter((l) => l.trim())
  const summary = todayText ? t('places.hours.today', { text: todayText }) : lines[0]
  // 七天時段都一樣（例如每天「24 小時營業」）時，展開也看不到更多資訊，不顯示按鈕
  const sameEveryDay = todayText !== null && lines.length === 7 && lines.every((l) => l.endsWith(`: ${todayText}`) || l.endsWith(`：${todayText}`))
  const canExpand = lines.length > 1 && !sameEveryDay
  const panelId = `place-hours-${id}`
  return (
    <div data-place-hours className="mt-2 text-[length:calc(11px*var(--fs))] text-[color:var(--hc-text-55645d)]" style={style}>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <Icon name="clock" className="text-[color:var(--hc-text-8aa096)]" />
        {status && status.state !== 'unknown' && <span className={`rounded-full px-2 py-0.5 font-bold ${OPEN_BADGE[status.state]}`}>{openText(status)}</span>}
        <span data-place-hours-summary className="min-w-0 flex-1 truncate">
          {summary}
        </span>
        {canExpand && (
          <button type="button" aria-expanded={expanded} aria-controls={panelId} onClick={onToggle} style={style ? { color: 'inherit' } : undefined} className="shrink-0 rounded-full px-2 py-0.5 font-bold text-sage-dark underline-offset-2 hover:underline">
            {expanded ? t('places.hours.hideWeek') : t('places.hours.showWeek')}
          </button>
        )}
      </div>
      {canExpand && expanded && (
        <p id={panelId} className="mt-1.5 rounded-lg border border-line bg-[color:var(--hc-bg-f9fbf9)] px-2.5 py-2 leading-relaxed whitespace-pre-wrap text-[color:var(--hc-text-55645d)]">
          {hours}
        </p>
      )}
    </div>
  )
}
