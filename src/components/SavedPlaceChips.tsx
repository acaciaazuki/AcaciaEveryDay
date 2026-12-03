import { useTranslation } from 'react-i18next'
import { PLACE_CATEGORIES, type PlaceCategory } from '../core/categories'
import { useAppStore } from '../store/useAppStore'
import { Icon } from './AcaciaIcons'

/**
 * 從已收藏的「最愛地點」一鍵帶入名稱（待辦的地點欄、行程的備註欄共用）。
 * 還沒有收藏任何地點時整個不渲染，保持表單乾淨零干擾。
 */
export function SavedPlaceChips({
  selectedName,
  onPick,
}: {
  selectedName?: string
  onPick: (name: string) => void
}) {
  const { t } = useTranslation()
  const places = useAppStore((s) => s.places)
  if (places.length === 0) return null

  return (
    <div data-saved-place-chips className="grid gap-1.5">
      <span className="text-[length:calc(11px*var(--fs))] font-semibold text-muted">{t('places.quickPick')}</span>
      <div className="flex flex-wrap gap-1.5">
        {places.slice(0, 12).map((p) => {
          const cat = PLACE_CATEGORIES[p.cat as PlaceCategory] ?? PLACE_CATEGORIES.other
          const active = selectedName !== undefined && selectedName.trim() === p.name
          return (
            <button
              key={p.id}
              type="button"
              aria-pressed={active}
              onClick={() => onPick(p.name)}
              className={`inline-flex max-w-full items-center gap-1 rounded-full border px-2.5 py-1 text-[length:calc(11px*var(--fs))] font-semibold transition ${
                active
                  ? 'border-sage bg-sage-light text-sage-dark'
                  : 'border-line bg-oat text-[color:var(--hc-text-55645d)] hover:border-sage hover:bg-sage-light/60'
              }`}
            >
              <Icon name={cat.icon} className="size-[1.25em] shrink-0" />
              <span className="truncate">{p.name}</span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
