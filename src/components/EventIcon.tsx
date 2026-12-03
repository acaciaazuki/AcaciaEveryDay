import { useTranslation } from 'react-i18next'
import { EVENT_ICON_KEYS, EVENT_ICON_NONE, ICON_BG, isEventIconKey, resolveEventIcon, type EventIconKey, type ResolvedEventIcon } from '../core/eventIcons'
import { useThemedColors } from '../theme/useThemedColors'
import { Icon, IconBadge } from './AcaciaIcons'

/** 只有小插畫，沒有底框（選擇器、預覽用）。圖本身在 AcaciaIcons */
export function EventIconArt({ icon, size = 24 }: { icon: EventIconKey; size?: number }) {
  return <Icon name={icon} size={size} className="text-[color:var(--hc-text-4f6b60)]" />
}

/**
 * 月曆格子膠囊標籤裡的小圖示：尺寸（1.3em）與防擠壓（shrink-0）完全比照國定假日標籤（HolidayChip），
 * 並標記 aria-hidden，不影響按鈕無障礙名稱與標題省略號截斷。
 */
export function EventChipIcon({ icon }: { icon: ResolvedEventIcon | null }) {
  if (!icon) return null
  if (icon.kind === 'acacia') return <Icon name={icon.key} className="size-[1.3em] shrink-0" />
  return (
    <span aria-hidden="true" data-emoji-icon className="inline-flex size-[1.3em] shrink-0 items-center justify-center text-[1.05em] leading-none">
      {icon.emoji}
    </span>
  )
}

/** 行程表單與批次新增頂部預覽列的圓形圖示（選「無圖示」時自動隱藏） */
export function EventPreviewIcon({ title, icon }: { title: string; icon?: string }) {
  const tc = useThemedColors()
  const resolved = resolveEventIcon({ title, icon })
  if (!resolved) return null
  const bg = tc.bg(resolved.kind === 'acacia' ? ICON_BG[resolved.key] : ICON_BG.default)
  return (
    <span className="grid size-8 shrink-0 place-items-center rounded-full" style={{ background: bg }}>
      {resolved.kind === 'acacia' ? (
        <EventIconArt icon={resolved.key} size={20} />
      ) : (
        <span aria-hidden="true" className="text-base leading-none">
          {resolved.emoji}
        </span>
      )}
    </span>
  )
}

/** 圓形粉彩底框 + 小插畫，時間軸用；支援無圖示（保留時間軸節點）與自訂 Emoji */
export function EventIconBadge({
  icon,
  event,
  className = '',
}: {
  icon?: EventIconKey
  event?: { title: string; icon?: string }
  className?: string
}) {
  const tc = useThemedColors()
  if (event) {
    const resolved = resolveEventIcon(event)
    if (!resolved) {
      return (
        <span aria-hidden="true" data-icon="none" className={`grid size-[calc(36px*var(--fs))] shrink-0 place-items-center rounded-full bg-oat ${className}`}>
          <span className="size-2.5 rounded-full bg-sage/60" />
        </span>
      )
    }
    if (resolved.kind === 'emoji') {
      return (
        <span
          aria-hidden="true"
          data-icon="emoji"
          style={{ background: tc.bg(ICON_BG.default) }}
          className={`grid size-[calc(36px*var(--fs))] shrink-0 place-items-center rounded-full text-[length:calc(18px*var(--fs))] leading-none ${className}`}
        >
          {resolved.emoji}
        </span>
      )
    }
    return <IconBadge name={resolved.key} bg={ICON_BG[resolved.key]} className={className} />
  }
  const key = icon ?? 'default'
  return <IconBadge name={key} bg={ICON_BG[key]} className={className} />
}

/**
 * 行程圖示選擇器（新增、編輯、批次新增、批次修改共用）：
 * 支援「自動（依關鍵字）」、「無圖示」、16 款內建軟粉彩生活圖示，以及自訂 Emoji 或 Lucide 圖示名稱輸入。
 */
export function EventIconPicker({ value, onChange }: { value: string | undefined; onChange: (next: string | undefined) => void }) {
  const { t } = useTranslation()
  const tc = useThemedColors()
  const normalized = value?.trim() || undefined
  const isCustom = normalized !== undefined && normalized !== EVENT_ICON_NONE && !isEventIconKey(normalized)

  return (
    <div className="grid gap-2 text-xs font-semibold text-muted">
      <span>{t('event.icon')}</span>
      <div role="radiogroup" aria-label={t('event.icon')} className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          role="radio"
          aria-checked={normalized === undefined}
          onClick={() => onChange(undefined)}
          className={`h-9 rounded-full border px-3 text-xs font-bold transition-colors ${normalized === undefined ? 'border-sage bg-sage-light text-sage-dark ring-2 ring-sage/30' : 'border-line bg-oat text-muted hover:bg-sage-light/50'}`}
        >
          {t('event.iconAuto')}
        </button>
        <button
          type="button"
          role="radio"
          aria-checked={normalized === EVENT_ICON_NONE}
          onClick={() => onChange(EVENT_ICON_NONE)}
          className={`h-9 rounded-full border px-3 text-xs font-bold transition-colors ${normalized === EVENT_ICON_NONE ? 'border-sage bg-sage-light text-sage-dark ring-2 ring-sage/30' : 'border-line bg-oat text-muted hover:bg-sage-light/50'}`}
        >
          {t('event.iconNone')}
        </button>
        {EVENT_ICON_KEYS.map((k) => (
          <button
            key={k}
            type="button"
            role="radio"
            aria-checked={normalized === k}
            aria-label={t(`icons.${k}`)}
            title={t(`icons.${k}`)}
            onClick={() => onChange(k)}
            className={`grid size-9 place-items-center rounded-full border transition ${normalized === k ? 'border-sage ring-2 ring-sage/30' : 'border-line hover:border-sage/60'}`}
            style={{ background: tc.bg(ICON_BG[k]) }}
          >
            <EventIconArt icon={k} size={22} />
          </button>
        ))}
      </div>
      <div className="flex items-center gap-2">
        <input
          type="text"
          maxLength={32}
          aria-label={t('event.iconCustomLabel')}
          placeholder={t('event.iconCustomPlaceholder')}
          value={isCustom ? normalized : ''}
          onChange={(e) => {
            const v = e.target.value.trim()
            onChange(v || undefined)
          }}
          className={`w-full max-w-64 rounded-(--radius-control) border px-3 py-1.5 text-xs font-normal text-ink outline-none transition focus:border-sage ${isCustom ? 'border-sage bg-sage-light/40 ring-2 ring-sage/25' : 'border-line bg-oat'}`}
        />
        {isCustom && (
          <button type="button" onClick={() => onChange(undefined)} className="text-xs font-semibold text-muted hover:text-ink">
            {t('common.clear')}
          </button>
        )}
      </div>
    </div>
  )
}
