import { useRef, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { PlacesSearchError, searchPlaces } from '../adapters/placesSearch'
import { PLACE_CATEGORIES, PLACE_CATEGORY_KEYS, type PlaceCategory } from '../core/categories'
import { buildPlaceNote, cleanPlaceText, detectPlaceCategory, findSimilarPlaces, formatOpeningHours, parseGoogleMapsInput, placeName, resultCoords, type PlaceNoteLabels, type PlaceResult } from '../core/places'
import { parseCoords } from '../core/reminders'
import type { Place } from '../core/schema'
import { useAppStore } from '../store/useAppStore'
import { Button } from './Button'
import { ColorSwatches } from './ColorSwatches'
import { Dialog } from './Dialog'
import { IconSelect } from './IconSelect'
import { Field } from './Field'
import { TextArea } from './TextArea'

type Draft = Omit<Place, 'id'>
const blank: Draft = { name: '', cat: 'restaurant', address: '', hours: '', note: '', url: '', bgColor: '#ffffff' }

type SearchState = { kind: 'idle' } | { kind: 'loading' } | { kind: 'results'; items: PlaceResult[] } | { kind: 'message'; text: string }

export function PlaceDialog({
  place,
  onClose,
  onSwitchToEdit,
}: {
  place: Place | null
  onClose: () => void
  onSwitchToEdit?: (existing: Place) => void
}) {
  const { t } = useTranslation()
  const places = useAppStore((s) => s.places)
  const addPlace = useAppStore((s) => s.addPlace)
  const updatePlace = useAppStore((s) => s.updatePlace)
  const removePlace = useAppStore((s) => s.removePlace)
  const onlineEnabled = useAppStore((s) => s.settings.placeSearchOnline !== false)
  const setPlaceSearchOnline = useAppStore((s) => s.setPlaceSearchOnline)
  // 編輯舊地點時先整理舊版筆記（拿掉網友推薦段落與開頭 Emoji），儲存後就是整理過的內容
  const [draft, setDraft] = useState<Draft>(place ? { ...blank, ...place, note: cleanPlaceText(place.note), hours: cleanPlaceText(place.hours) } : blank)
  const coordsOf = (d: Pick<Draft, 'lat' | 'lng'>) => (typeof d.lat === 'number' && typeof d.lng === 'number' ? `${d.lat}, ${d.lng}` : '')
  const [coordText, setCoordText] = useState(() => coordsOf(draft))
  const [q, setQ] = useState('')
  const [search, setSearch] = useState<SearchState>({ kind: 'idle' })
  const [error, setError] = useState('')
  const [coordError, setCoordError] = useState('')
  /** 儲存時發現已經收藏過相似地點：先跳確認視窗，使用者選「仍要新增」才存 */
  const [dupConfirm, setDupConfirm] = useState<Place | null>(null)
  const abortRef = useRef<AbortController | null>(null)
  const set = (patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch }))
  const parsedCoordsForDup = coordText.trim() ? parseCoords(coordText) : null
  const similarPlaces = !place
    ? findSimilarPlaces(
        {
          name: draft.name,
          address: draft.address,
          lat: parsedCoordsForDup?.lat ?? draft.lat,
          lng: parsedCoordsForDup?.lng ?? draft.lng,
        },
        places,
      )
    : []
  const firstSimilar = similarPlaces[0]

  const labels: PlaceNoteLabels = {
    closedDays: (days) => t('places.note.closedDays', { days }),
    noClosedDays: t('places.note.noClosedDays'),
    noHours: t('places.note.noHours'),
    rating: (rating, count) => (count ? t('places.note.ratingCount', { rating, count }) : t('places.note.rating', { rating })),
    phone: (phone) => t('places.note.phone', { phone }),
    clinicTip: t('places.note.clinicTip'),
  }

  const fill = (p: PlaceResult) => {
    const name = placeName(p)
    const cat = detectPlaceCategory(name, p.types)
    const c = resultCoords(p)
    setCoordText(c ? coordsOf(c) : '')
    set({
      lat: c?.lat,
      lng: c?.lng,
      name,
      cat,
      address: p.formattedAddress ?? '',
      url: p.googleMapsUri ?? '',
      hours: formatOpeningHours(p.regularOpeningHours?.weekdayDescriptions ?? [], labels),
      note: buildPlaceNote(p, cat, labels),
    })
    setSearch({ kind: 'message', text: t('places.form.filled', { cat: t(`placeCat.${cat}`) }) })
  }

  const runSearch = async () => {
    const query = q.trim()
    if (!query) return
    abortRef.current?.abort()

    // 1. 若貼上的是 Google 地圖網址、手機地圖分享文字或純經緯度，直接在本機拆解帶入（零外部連線）
    const local = parseGoogleMapsInput(query)
    if (local) {
      if (local.kind === 'shortUrl') {
        set({ url: local.url })
        setSearch({ kind: 'message', text: t('places.form.shortUrlLocal') })
        return
      }
      if (local.coords) {
        setCoordText(coordsOf(local.coords))
        setCoordError('')
      }
      const nextCat = local.name ? detectPlaceCategory(local.name) : undefined
      set({
        ...(local.name ? { name: local.name } : {}),
        ...(nextCat ? { cat: nextCat } : {}),
        ...(local.coords ? { lat: local.coords.lat, lng: local.coords.lng } : {}),
        ...(local.url ? { url: local.url } : {}),
      })
      if (local.name) setError('')
      setSearch({ kind: 'message', text: t('places.form.parsedLocal') })
      return
    }

    // 2. 使用者已關閉線上搜尋：不發出任何網路請求，溫和提示貼地圖網址或手填
    if (!onlineEnabled) {
      setSearch({ kind: 'message', text: t('places.form.offlineOnlyHint') })
      return
    }

    // 3. 線上關鍵字查詢公開店家資訊
    const ac = new AbortController()
    abortRef.current = ac
    setSearch({ kind: 'loading' })
    try {
      const items = await searchPlaces(query, ac.signal)
      if (items.length === 0) setSearch({ kind: 'message', text: t('places.form.noResults', { q: query }) })
      else if (items.length === 1) fill(items[0])
      else setSearch({ kind: 'results', items })
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return
      // 被搜尋上限擋下時，依每分鐘／每日／看不出來分別說明；其他失敗（連線、逾時、伺服器錯誤）一律用翻譯好的通用訊息，不直接顯示伺服器回傳的原文
      // 用 Map 而不是物件：錯誤文字可能是伺服器回傳的任意字串（例如 constructor），不能查到原型上的屬性
      const limitText = new Map([
        ['rateLimit', t('places.form.searchRateLimit')],
        ['quota', t('places.form.searchQuota')],
        ['limited', t('places.form.searchLimited')],
      ])
      setSearch({ kind: 'message', text: (e instanceof PlacesSearchError && limitText.get(e.message)) || t('places.form.searchFailed') })
    }
  }

  const toggleOnline = () => {
    const next = !onlineEnabled
    if (!next) abortRef.current?.abort()
    setPlaceSearchOnline(next)
    setSearch({ kind: 'idle' })
  }

  const submit = (e: FormEvent) => {
    e.preventDefault()
    save(false)
  }

  /** force：使用者在重複確認視窗選了「仍要新增」 */
  const save = (force: boolean) => {
    const name = draft.name.trim()
    if (!name) return setError(t('places.form.nameRequired'))
    const coords = coordText.trim() ? parseCoords(coordText) : null
    if (coordText.trim() && !coords) return setCoordError(t('places.form.coordsInvalid'))
    const data = { ...draft, lat: coords?.lat, lng: coords?.lng, name, address: draft.address.trim(), hours: draft.hours.trim(), note: draft.note.trim(), url: draft.url.trim() }
    if (!place && !force) {
      const dup = findSimilarPlaces({ name: data.name, address: data.address, lat: data.lat, lng: data.lng }, places)[0]
      if (dup) return setDupConfirm(dup)
    }
    if (place) updatePlace(place.id, data)
    else addPlace(data)
    onClose()
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()} title={place ? t('places.form.editTitle') : t('places.form.newTitle')}>
      <form onSubmit={submit} className="grid gap-4">
        {!place && (
          <div className="grid gap-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label htmlFor="place-search" className="text-xs font-semibold text-muted">
                {onlineEnabled ? t('places.form.search') : t('places.form.localParseLabel')}
              </label>
              <button
                type="button"
                role="switch"
                aria-checked={onlineEnabled}
                data-testid="toggle-place-online-search"
                onClick={toggleOnline}
                className="inline-flex items-center gap-1.5 text-[length:calc(11px*var(--fs))] font-semibold text-muted hover:text-ink"
              >
                <span>{t('places.form.onlineToggle')}</span>
                <span aria-hidden className={`relative inline-block h-4 w-7 rounded-full transition-colors ${onlineEnabled ? 'bg-sage' : 'bg-[color:var(--hc-bg-d5ddd9)]'}`}>
                  <span className={`absolute top-0.5 left-0.5 size-3 rounded-full bg-white shadow transition-transform ${onlineEnabled ? 'translate-x-3' : ''}`} />
                </span>
              </button>
            </div>
            <div className="flex gap-2">
              <input
                id="place-search"
                value={q}
                placeholder={onlineEnabled ? t('places.form.searchPlaceholder') : t('places.form.localParsePlaceholder')}
                onChange={(e) => setQ(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    void runSearch()
                  }
                }}
                className="min-w-0 flex-1 rounded-(--radius-control) border border-line bg-oat px-3 py-2.5 text-sm outline-none focus:border-sage"
              />
              <Button onClick={() => void runSearch()} disabled={search.kind === 'loading'}>
                {onlineEnabled ? t('places.form.searchBtn') : t('places.form.localParseBtn')}
              </Button>
            </div>
            <p data-testid="place-search-privacy-hint" className="text-[length:calc(11px*var(--fs))] leading-relaxed text-muted">
              {onlineEnabled ? t('places.form.privacyHintOnline') : t('places.form.privacyHintOffline')}
            </p>
            <div aria-live="polite">
              {search.kind === 'loading' && <p className="text-[length:calc(11px*var(--fs))] text-muted">{t('places.form.searching', { q: q.trim() })}</p>}
              {search.kind === 'message' && <p className="text-[length:calc(11px*var(--fs))] text-sage-dark">{search.text}</p>}
              {search.kind === 'results' && (
                <ul className="mt-1 grid max-h-48 overflow-y-auto rounded-xl border border-line">
                  {search.items.map((p, i) => (
                    <li key={i}>
                      <button type="button" onClick={() => fill(p)} className="w-full border-b border-line px-3 py-2 text-left last:border-0 hover:bg-sage-light">
                        <strong className="block text-[length:calc(13px*var(--fs))]">{placeName(p)}</strong>
                        <small className="text-[length:calc(11px*var(--fs))] text-muted">{p.formattedAddress}</small>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}
        <Field label={t('places.form.name')} placeholder={t('places.form.namePlaceholder')} value={draft.name} onChange={(e) => set({ name: e.target.value })} />
        {error && <p className="-mt-2 text-xs text-[color:var(--hc-text-c2583d)]">{error}</p>}
        {firstSimilar && (
          <div
            role="status"
            data-duplicate-place-warning
            className="-mt-1.5 flex flex-wrap items-center justify-between gap-2 rounded-(--radius-control) border border-[color:var(--hc-line-f3e3b0)] bg-weekend px-3 py-2 text-xs leading-relaxed text-[color:var(--hc-text-7a6232)]"
          >
            <span>{t('places.form.duplicateHint', { name: firstSimilar.name, cat: t(`placeCat.${firstSimilar.cat}`) })}</span>
            {onSwitchToEdit && (
              <button
                type="button"
                onClick={() => onSwitchToEdit(firstSimilar)}
                className="shrink-0 font-bold text-sage-dark underline underline-offset-2 hover:text-ink"
              >
                {t('places.form.editExisting')}
              </button>
            )}
          </div>
        )}
        <Field label={t('places.form.address')} value={draft.address} onChange={(e) => set({ address: e.target.value })} />
        <Field
          label={t('places.form.coords')}
          placeholder={t('places.form.coordsPlaceholder')}
          value={coordText}
          inputMode="text"
          onChange={(e) => {
            setCoordText(e.target.value)
            setCoordError('')
          }}
        />
        <p className="-mt-2.5 text-[length:calc(11px*var(--fs))] leading-relaxed text-muted">{t('places.form.coordsHint')}</p>
        {coordError && <p className="-mt-2 text-xs text-[color:var(--hc-text-c2583d)]">{coordError}</p>}
        <IconSelect
          label={t('places.form.cat')}
          value={draft.cat as PlaceCategory}
          options={PLACE_CATEGORY_KEYS.map((c) => ({ value: c, label: t(`placeCat.${c}`), icon: PLACE_CATEGORIES[c].icon, bg: PLACE_CATEGORIES[c].bg }))}
          onChange={(cat) => set({ cat })}
        />
        <TextArea label={t('places.form.hours')} rows={4} placeholder={t('places.form.hoursPlaceholder')} value={draft.hours} onChange={(e) => set({ hours: e.target.value })} />
        <TextArea label={t('places.form.note')} rows={3} value={draft.note} onChange={(e) => set({ note: e.target.value })} />
        <div className="grid gap-1.5 text-xs font-semibold text-muted">
          {t('places.form.color')}
          <ColorSwatches label={t('places.form.color')} value={draft.bgColor} onChange={(c) => set({ bgColor: c.bg })} />
        </div>
        <div className="mt-2 flex gap-2">
          {place && (
            <Button
              variant="danger"
              onClick={() => {
                if (!window.confirm(t('places.form.deleteConfirm'))) return
                removePlace(place.id)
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
      {dupConfirm && (
        <Dialog open onOpenChange={(o) => !o && setDupConfirm(null)} title={t('places.form.dupConfirmTitle')}>
          <div data-duplicate-place-confirm className="grid gap-4">
            <p className="text-sm leading-relaxed text-[color:var(--hc-text-55645d)]">
              {t('places.form.dupConfirmBody', { name: dupConfirm.name, cat: t(`placeCat.${dupConfirm.cat}`) })}
            </p>
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="ghost" onClick={() => setDupConfirm(null)}>
                {t('places.form.dupConfirmBack')}
              </Button>
              {onSwitchToEdit && (
                <Button variant="ghost" onClick={() => onSwitchToEdit(dupConfirm)}>
                  {t('places.form.editExisting')}
                </Button>
              )}
              <Button
                onClick={() => {
                  setDupConfirm(null)
                  save(true)
                }}
              >
                {t('places.form.dupConfirmAdd')}
              </Button>
            </div>
          </div>
        </Dialog>
      )}
    </Dialog>
  )
}
