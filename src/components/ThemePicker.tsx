import { useTranslation } from 'react-i18next'
import type { IconName } from '../core/icons'
import { THEME_PREFS, type ThemePref } from '../core/theme'
import { setThemePref, useTheme, useThemePref } from '../theme/runtime'
import { Icon } from './AcaciaIcons'

const ICON: Record<ThemePref, IconName> = { system: 'cloudSun', light: 'sun', dark: 'moon' }

/**
 * 設定頁「外觀主題」：跟隨系統／淺色／深色（Forest Night 森林夜色）。
 * 偏好只存在這台裝置（acacia_theme），不同步；改了立刻套用，其他開著的視窗也會跟著換。
 */
export function ThemePicker() {
  const { t } = useTranslation()
  const pref = useThemePref()
  const theme = useTheme()
  return (
    <section className="rounded-(--radius-card) border border-line bg-paper p-6 shadow-card">
      <h3 className="mb-1 font-bold">{t('settings.theme.title')}</h3>
      <p className="mb-3 text-xs leading-relaxed text-muted">{t('settings.theme.help')}</p>
      <div role="radiogroup" aria-label={t('settings.theme.title')} className="grid grid-cols-3 gap-2">
        {THEME_PREFS.map((p) => {
          const on = pref === p
          return (
            <button
              key={p}
              type="button"
              role="radio"
              aria-checked={on}
              data-theme-option={p}
              onClick={() => setThemePref(p)}
              className={`relative grid justify-items-center gap-1 rounded-(--radius-control) border px-2 py-3 transition ${on ? 'border-sage bg-sage-light text-selected' : 'border-line bg-surface hover:border-sage/45 hover:bg-sage-light/40'}`}
            >
              {on && (
                <span aria-hidden className="absolute top-1.5 right-1.5 grid size-4 place-items-center rounded-full bg-sage text-[10px] leading-none text-on-sage">
                  <Icon name="check" className="size-[85%]" />
                </span>
              )}
              <Icon name={ICON[p]} className="size-7" />
              <span className="text-xs font-bold">{t(`settings.theme.${p}`)}</span>
            </button>
          )
        })}
      </div>
      {pref === 'system' && <p className="mt-2 text-[length:calc(11px*var(--fs))] text-muted">{t('settings.theme.systemNow', { mode: t(`settings.theme.${theme}`) })}</p>}
    </section>
  )
}
