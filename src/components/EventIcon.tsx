import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  detectEventIcon,
  EVENT_ICON_KEYS,
  EVENT_ICON_NONE,
  ICON_BG,
  isEventIconKey,
  pickIconCandidates,
  RECENT_ICON_MAX,
  resolveEventIcon,
  type EventIconKey,
  type ResolvedEventIcon,
} from '../core/eventIcons'
import { Icon, IconBadge } from './AcaciaIcons'

/**
 * 生活小圖示一律像「手帳貼紙」：圓底用 ICON_BG 原始粉彩色、線條用 --icon-sticker-ink，
 * 不跟著深淺色主題或使用者自選的卡片文字色改變，任何底色上都清楚好認。
 */

/** 只有小插畫，沒有底框（選擇器、預覽用）。圖本身在 AcaciaIcons */
export function EventIconArt({ icon, size = 24 }: { icon: EventIconKey; size?: number }) {
  return <Icon name={icon} size={size} className="text-[color:var(--icon-sticker-ink)]" />
}

/**
 * 月曆格子與當日清單膠囊裡的小圖示：內建圖示包一層緊湊的圓形粉彩貼紙底框（shrink-0 防擠壓），
 * 線色鎖定，不會被行程卡片文字色（磚紅、梅紫、深色模式提亮白字）染色；
 * 標記 aria-hidden，不影響按鈕無障礙名稱與標題省略號截斷。
 */
export function EventChipIcon({ icon }: { icon: ResolvedEventIcon | null }) {
  if (!icon) return null
  if (icon.kind === 'acacia') {
    return (
      <span
        aria-hidden="true"
        data-chip-icon={icon.key}
        style={{ background: ICON_BG[icon.key] }}
        className="inline-grid size-[1.45em] shrink-0 place-items-center rounded-full text-[color:var(--icon-sticker-ink)]"
      >
        <Icon name={icon.key} className="size-[1.05em]" />
      </span>
    )
  }
  return (
    <span aria-hidden="true" data-emoji-icon className="inline-flex size-[1.3em] shrink-0 items-center justify-center text-[1.05em] leading-none">
      {icon.emoji}
    </span>
  )
}

/** 行程表單與批次新增頂部預覽列的圓形圖示（選「無圖示」時自動隱藏） */
export function EventPreviewIcon({ title, icon }: { title: string; icon?: string }) {
  const resolved = resolveEventIcon({ title, icon })
  if (!resolved) return null
  const bg = resolved.kind === 'acacia' ? ICON_BG[resolved.key] : ICON_BG.default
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
          style={{ background: ICON_BG.default }}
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

/** 最近手動選過的內建圖示（小偏好，存 localStorage；key 以 acacia 開頭，「刪除所有資料」會一併清除） */
const RECENT_EVENT_ICONS_KEY = 'acacia_recent_event_icons'

function loadRecentIcons(): EventIconKey[] {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(RECENT_EVENT_ICONS_KEY) ?? '[]')
    return Array.isArray(v) ? v.filter(isEventIconKey).slice(0, RECENT_ICON_MAX) : []
  } catch {
    return []
  }
}
function saveRecentIcons(list: EventIconKey[]) {
  try {
    localStorage.setItem(RECENT_EVENT_ICONS_KEY, JSON.stringify(list))
  } catch {
    /* 無痕模式等情況存不了，不影響選圖示 */
  }
}

const pillClass = (on: boolean) =>
  `h-9 rounded-full border px-3 text-xs font-bold transition-colors ${on ? 'border-sage bg-sage-light text-selected ring-2 ring-sage/30' : 'border-line bg-oat text-muted hover:bg-sage-light/50'}`
const roundClass = (on: boolean) =>
  `grid size-9 shrink-0 place-items-center rounded-full border transition ${on ? 'border-sage ring-2 ring-sage/40' : 'border-transparent hover:border-line'}`

/** 純 SVG 折線箭頭（不用 Unicode 符號） */
function Chevron({ up }: { up: boolean }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={`size-3.5 transition-transform ${up ? 'rotate-180' : ''}`}>
      <path d="M6 9l6 6 6-6" />
    </svg>
  )
}

/**
 * 行程圖示選擇器（新增、編輯、批次新增、批次修改共用）：
 * - 平時收合成單行：「自動」＋ 3 顆依標題／備註即時推薦的圓鈕 ＋「無圖示」＋「更多圖示」
 * - 展開後直接平鋪全部 30 款圖示，點一下就選取
 * - 面板底部保留自訂 Emoji／Lucide 圖示名稱輸入框
 */
export function EventIconPicker({
  value,
  onChange,
  title,
  note,
  defaultExpanded = false,
}: {
  value: string | undefined
  onChange: (next: string | undefined) => void
  title?: string
  note?: string
  defaultExpanded?: boolean
}) {
  const { t } = useTranslation()
  const [expanded, setExpanded] = useState(defaultExpanded)
  const [recent, setRecent] = useState(loadRecentIcons)
  const normalized = value?.trim() || undefined
  const isCustom = normalized !== undefined && normalized !== EVENT_ICON_NONE && !isEventIconKey(normalized)
  const selectedKey = normalized !== undefined && isEventIconKey(normalized) ? normalized : undefined
  const label = (k: EventIconKey) => t(`icons.${k}`)

  const autoKey = detectEventIcon(title ?? '')
  const candidates = useMemo(() => pickIconCandidates(`${title ?? ''} ${note ?? ''}`, recent), [title, note, recent])
  const row = selectedKey && !candidates.includes(selectedKey) ? [...candidates, selectedKey] : candidates
  const customIcon = isCustom ? resolveEventIcon({ title: '', icon: normalized }) : null

  const pick = (k: EventIconKey) => {
    onChange(k)
    const next = [k, ...recent.filter((x) => x !== k)].slice(0, RECENT_ICON_MAX)
    setRecent(next)
    saveRecentIcons(next)
  }

  const iconButton = (k: EventIconKey) => (
    <button
      key={k}
      type="button"
      aria-pressed={selectedKey === k}
      aria-label={label(k)}
      title={label(k)}
      data-icon-option={k}
      onClick={() => pick(k)}
      className={`flex flex-col items-center gap-1 rounded-(--radius-control) p-1 text-[11px] font-medium transition ${selectedKey === k ? 'bg-sage-light text-selected ring-2 ring-sage/30' : 'text-muted hover:bg-sage-light/50'}`}
    >
      <span className="grid size-9 place-items-center rounded-full" style={{ background: ICON_BG[k] }}>
        <EventIconArt icon={k} size={22} />
      </span>
      <span className="w-full truncate text-center" aria-hidden="true">
        {label(k)}
      </span>
    </button>
  )

  return (
    <div className="grid gap-2 text-xs font-medium text-muted">
      <span>{t('event.icon')}</span>
      <div className="flex flex-wrap items-center gap-2">
        <div role="radiogroup" aria-label={t('event.icon')} className="flex flex-wrap items-center gap-2">
          <button type="button" role="radio" aria-checked={normalized === undefined} onClick={() => onChange(undefined)} className={pillClass(normalized === undefined)}>
            {autoKey !== 'default' ? t('event.iconAutoMatched', { name: label(autoKey) }) : t('event.iconAuto')}
          </button>
          {row.map((k) => (
            <button
              key={k}
              type="button"
              role="radio"
              aria-checked={selectedKey === k}
              aria-label={label(k)}
              title={label(k)}
              data-icon-candidate={k}
              onClick={() => pick(k)}
              className={roundClass(selectedKey === k)}
              style={{ background: ICON_BG[k] }}
            >
              <EventIconArt icon={k} size={22} />
            </button>
          ))}
          {isCustom && (
            <button
              type="button"
              role="radio"
              aria-checked
              aria-label={t('event.iconCustomSelected', { icon: normalized })}
              data-icon-custom
              className={roundClass(true)}
              style={{ background: customIcon?.kind === 'acacia' ? ICON_BG[customIcon.key] : ICON_BG.default }}
            >
              {customIcon?.kind === 'acacia' ? <EventIconArt icon={customIcon.key} size={22} /> : <span className="text-base leading-none">{normalized}</span>}
            </button>
          )}
          <button type="button" role="radio" aria-checked={normalized === EVENT_ICON_NONE} onClick={() => onChange(EVENT_ICON_NONE)} className={pillClass(normalized === EVENT_ICON_NONE)}>
            {t('event.iconNone')}
          </button>
        </div>
        {isCustom && !expanded && (
          <button type="button" onClick={() => onChange(undefined)} className="text-xs font-medium text-muted hover:text-ink">
            {t('common.clear')}
          </button>
        )}
        <button
          type="button"
          aria-expanded={expanded}
          onClick={() => setExpanded((v) => !v)}
          className="inline-flex h-9 items-center gap-1 rounded-full px-2 text-xs font-bold text-sage hover:bg-sage-light/50"
        >
          {expanded ? t('event.iconLess') : t('event.iconMore')}
          <Chevron up={expanded} />
        </button>
      </div>

      {expanded && (
        <div className="grid gap-3 rounded-(--radius-card) border border-line bg-paper p-3">
          <div role="group" aria-label={t('event.iconMore')} className="grid grid-cols-4 gap-1 sm:grid-cols-6">
            {EVENT_ICON_KEYS.map(iconButton)}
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
              className={`w-full rounded-(--radius-control) border px-3 py-1.5 text-xs font-normal text-ink outline-none transition focus:border-sage ${isCustom ? 'border-sage bg-sage-light/40 ring-2 ring-sage/25' : 'border-line bg-field'}`}
            />
            {isCustom && (
              <button type="button" onClick={() => onChange(undefined)} className="text-xs font-medium text-muted hover:text-ink">
                {t('common.clear')}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
