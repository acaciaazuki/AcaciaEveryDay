import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import type { DayExtra } from '../core/dayExtras'
import { formatCurrency } from '../core/format'
import { DIARY_MAX } from '../core/schema'
import { SUB_STYLE } from '../core/subscriptions'
import { useInvCategories } from '../hooks/useInvCategories'
import { useAppStore } from '../store/useAppStore'
import { useThemedColors } from '../theme/useThemedColors'
import { Icon } from './AcaciaIcons'

/** 扣款與到期日用淡黃底，跟行程（實心）、緩緩（淡米）、記帳（淡綠）分得出來 */
const EXTRA_STYLE = { bg: '#fdf6e3', fg: '#7a5a12' }

function useExtraView() {
  const { t, i18n } = useTranslation()
  const cats = useInvCategories()
  return (x: DayExtra) =>
    x.kind === 'sub'
      ? {
          icon: SUB_STYLE[x.sub.cat].icon,
          title: x.sub.name,
          what: x.sub.amount > 0 ? t('calendar.extra.charge', { amount: formatCurrency(x.sub.amount, x.sub.currency, i18n.resolvedLanguage ?? 'zh-TW') }) : t('calendar.extra.chargeOnly'),
          to: `/subscriptions?open=${encodeURIComponent(x.sub.id)}`,
        }
      : { icon: cats.of(x.item.cat).icon, title: x.item.name, what: t(`calendar.extra.${x.due}`), to: `/inventory?open=${encodeURIComponent(x.item.id)}` }
}

/** 月曆格子裡的扣款／到期小標籤，點了直接打開那一筆 */
export function ExtraChip({ extra }: { extra: DayExtra }) {
  const v = useExtraView()(extra)
  const c = useThemedColors().card(EXTRA_STYLE.bg, EXTRA_STYLE.fg)
  const label = `${v.title} · ${v.what}`
  return (
    <Link
      to={v.to}
      data-calendar-extra={extra.id}
      title={label}
      aria-label={label}
      onClick={(e) => e.stopPropagation()}
      className="flex w-full min-w-0 items-center gap-0.5 overflow-hidden rounded border border-dotted border-[color:var(--hc-line-e8dfcc)] px-1 py-px text-left text-[length:calc(11px*var(--fs))] leading-[1.125rem] font-medium"
      style={{ background: c.bg, color: c.text }}
    >
      <Icon name={v.icon} className="size-[1.3em] shrink-0" />
      <span className="min-w-0 truncate">{label}</span>
    </Link>
  )
}

/** 手機月曆格子裡的精簡標籤：不攔截點擊，整格點下去開「這一天」 */
export function PhoneExtraChip({ extra }: { extra: DayExtra }) {
  const v = useExtraView()(extra)
  const c = useThemedColors().card(EXTRA_STYLE.bg, EXTRA_STYLE.fg)
  return (
    <span data-phone-extra={extra.id} className="block truncate rounded-sm border border-dotted border-[color:var(--hc-line-e8dfcc)] px-0.5 text-[length:calc(9px*var(--fs))] leading-[0.875rem] font-medium" style={{ background: c.bg, color: c.text }}>
      {v.title}
    </span>
  )
}

/** 「這一天」清單裡的扣款／到期卡片 */
export function ExtraDayCard({ extra }: { extra: DayExtra }) {
  const v = useExtraView()(extra)
  const c = useThemedColors().card(EXTRA_STYLE.bg, EXTRA_STYLE.fg)
  return (
    <Link to={v.to} data-day-extra={extra.id} className="flex min-h-11 items-center gap-2 rounded-xl border border-dotted border-[color:var(--hc-line-e8dfcc)] px-3 py-2" style={{ background: c.bg, color: c.text }}>
      <Icon name={v.icon} className="size-[1.4em] shrink-0" />
      <strong className="min-w-0 flex-1 truncate text-[length:calc(13px*var(--fs))]">{v.title}</strong>
      <span className="shrink-0 text-[length:calc(12px*var(--fs))] tabular-nums">{v.what}</span>
    </Link>
  )
}

/** 停止輸入多久後存檔 */
const SAVE_DELAY = 600

/**
 * 「這一天」的日記：停止輸入、離開輸入框或關掉這一天時自動儲存。
 * 換日期時由呼叫端用 key 重新建立，不會把內容寫到別的日子。
 */
export function DiaryBox({ date }: { date: string }) {
  const { t } = useTranslation()
  const setDiary = useAppStore((s) => s.setDiary)
  const [text, setText] = useState(() => useAppStore.getState().diary.find((d) => d.date === date)?.text ?? '')
  const waiting = useRef<{ text: string; timer: ReturnType<typeof setTimeout> } | null>(null)
  const save = () => {
    const w = waiting.current
    if (!w) return
    clearTimeout(w.timer)
    waiting.current = null
    setDiary(date, w.text)
  }
  useEffect(
    () => () => {
      const w = waiting.current
      if (!w) return
      clearTimeout(w.timer)
      waiting.current = null
      setDiary(date, w.text)
    },
    [date, setDiary],
  )
  return (
    <label className="mt-4 grid gap-1.5 text-[length:calc(12px*var(--fs))] font-bold text-muted">
      <span className="flex items-center gap-1.5">
        <Icon name="pencil" className="size-[1.4em]" />
        {t('calendar.diary.title')}
      </span>
      <textarea
        data-diary={date}
        rows={3}
        maxLength={DIARY_MAX}
        value={text}
        placeholder={t('calendar.diary.placeholder')}
        onChange={(e) => {
          const value = e.target.value
          setText(value)
          if (waiting.current) clearTimeout(waiting.current.timer)
          waiting.current = { text: value, timer: setTimeout(save, SAVE_DELAY) }
        }}
        onBlur={save}
        // 手機面板左右滑會換日期：在輸入框裡滑動選字時不要換日
        onTouchStart={(e) => e.stopPropagation()}
        className="w-full min-w-0 rounded-(--radius-control) border border-line bg-field px-3 py-2.5 text-sm leading-relaxed font-normal text-ink outline-none focus:border-sage"
      />
      <span className="font-normal">{t('calendar.diary.hint')}</span>
    </label>
  )
}
