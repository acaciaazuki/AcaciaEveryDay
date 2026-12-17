import { useTranslation } from 'react-i18next'
import { CARD_PALETTE, isUnsetBg, nearestPaletteEntry, storedBg, storedText } from '../core/cardPalette'
import { useThemedColors } from '../theme/useThemedColors'

const swatch = (on: boolean) => `grid size-8 place-items-center rounded-full border text-xs font-bold ${on ? 'border-sage ring-2 ring-sage/30' : 'border-line'}`

/**
 * 卡片背景色：「預設」加 10 色。顯示目前主題實際的樣子（淺色模式是深色版、深色模式是淺色版），
 * 存的一律是淺色模式的值（見 core/cardPalette.ts），換模式時自動換成同色系的另一版。
 */
export function ColorSwatches({ value, onChange, label }: { value?: string; onChange: (c: { bg: string; txt: string }) => void; label: string }) {
  const { t } = useTranslation()
  const tc = useThemedColors()
  const unset = isUnsetBg(value)
  const current = unset ? undefined : nearestPaletteEntry(value)
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-2">
      <button
        type="button"
        role="radio"
        aria-checked={unset}
        aria-label={t('colors.bg.none')}
        title={t('colors.bg.none')}
        data-swatch-none
        onClick={() => onChange({ bg: '#ffffff', txt: '#263633' })}
        className={`${swatch(unset)} border-dashed bg-paper text-muted`}
      >
        <span aria-hidden className="text-[length:calc(10px*var(--fs))]">{t('colors.bg.noneShort')}</span>
      </button>
      {CARD_PALETTE.map((e) => {
        const on = current?.key === e.key
        const shown = tc.picked(storedBg(e), storedText(e))!
        return (
          <button
            key={e.key}
            type="button"
            role="radio"
            aria-checked={on}
            // 用色名而不是色碼，螢幕報讀才不會念出一串代碼
            aria-label={t(`colors.palette.${e.key}`)}
            title={t(`colors.palette.${e.key}`)}
            onClick={() => onChange({ bg: storedBg(e), txt: storedText(e) })}
            className={swatch(on)}
            style={{ background: shown.bg, color: shown.text }}
          >
            A
          </button>
        )
      })}
    </div>
  )
}

/** 文字顏色：10 色，顯示目前主題實際的樣子（淺色模式是淺色版、深色模式是深色版）；需要先選背景色 */
export function TextColorSwatches({ value, bgColor, onChange, label }: { value?: string; bgColor?: string; onChange: (color: string) => void; label: string }) {
  const { t } = useTranslation()
  const tc = useThemedColors()
  const current = nearestPaletteEntry(value)
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-2">
      {CARD_PALETTE.map((e) => {
        const on = current?.key === e.key
        const shown = tc.picked(bgColor, storedText(e))
        return (
          <button
            key={e.key}
            type="button"
            role="radio"
            aria-checked={on}
            aria-label={t(`colors.palette.${e.key}`)}
            title={t(`colors.palette.${e.key}`)}
            onClick={() => onChange(storedText(e))}
            className={swatch(on)}
            style={shown ? { background: shown.bg, color: shown.text } : undefined}
          >
            A
          </button>
        )
      })}
    </div>
  )
}
