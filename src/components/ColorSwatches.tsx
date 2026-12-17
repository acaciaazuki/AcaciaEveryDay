import { useTranslation } from 'react-i18next'
import { CARD_PALETTE, isUnsetBg, nearestPaletteEntry, storedBg, storedText } from '../core/cardPalette'
import { useThemedColors } from '../theme/useThemedColors'

const swatch = (on: boolean) => `grid size-8 place-items-center rounded-full border text-xs font-bold ${on ? 'border-sage ring-2 ring-sage/40 ring-offset-2 ring-offset-paper' : 'border-line'}`

/** 色票名稱跟著外觀：深色模式用深色配色的名字（例如「森林綠」），淺色模式用淺色配色的名字（例如「森林晨光」） */
const paletteNames = (theme: string) => (theme === 'light' ? 'colors.paletteLight' : 'colors.palette')

/** 選中的色票中間打勾，勾用同色系的搭配色（底色圈用文字色、文字圈用底色），深淺色票上都看得到 */
const Check = ({ on, color }: { on: boolean; color: string }) =>
  on ? (
    <svg aria-hidden viewBox="0 0 16 16" className="size-4" fill="none" stroke={color} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round">
      <path d="M3.5 8.5 6.5 11.5 12.5 4.5" />
    </svg>
  ) : null

/**
 * 卡片背景色：「預設」加 10 色。顯示目前主題實際的樣子（淺色模式是淺色底、深色模式是深色底），
 * 存的值兩種模式都一樣（見 core/cardPalette.ts），換模式時自動換成同色系的另一套。
 */
export function ColorSwatches({ value, onChange, label }: { value?: string; onChange: (c: { bg: string; txt: string }) => void; label: string }) {
  const { t } = useTranslation()
  const tc = useThemedColors()
  const unset = isUnsetBg(value)
  const current = unset ? undefined : nearestPaletteEntry(value)
  const names = paletteNames(tc.theme)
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
            aria-label={t(`${names}.${e.key}`)}
            title={t(`${names}.${e.key}`)}
            onClick={() => onChange({ bg: storedBg(e), txt: storedText(e) })}
            className={swatch(on)}
            // 圈圈直接用卡片背景色本身填滿；外框用同色系文字色淡淡描邊，淺色模式的淡色票也分得出來（選中時改成主色外框）
            style={{ background: shown.bg, ...(on ? {} : { borderColor: `${shown.text}59` }) }}
          >
            <Check on={on} color={shown.text} />
          </button>
        )
      })}
    </div>
  )
}

/** 文字顏色：10 色，圈圈用文字色本身填滿（淺色模式是深色字、深色模式是淺色字）；需要先選背景色 */
export function TextColorSwatches({ value, onChange, label }: { value?: string; onChange: (color: string) => void; label: string }) {
  const { t } = useTranslation()
  const tc = useThemedColors()
  const current = nearestPaletteEntry(value)
  const names = paletteNames(tc.theme)
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-2">
      {CARD_PALETTE.map((e) => {
        const on = current?.key === e.key
        // 同色系在目前主題的樣子：text 是這個文字色實際顯示的顏色，bg 是同色系另一版（拿來畫勾）
        const shown = tc.picked(storedBg(e), storedText(e))!
        return (
          <button
            key={e.key}
            type="button"
            role="radio"
            aria-checked={on}
            aria-label={t(`${names}.${e.key}`)}
            title={t(`${names}.${e.key}`)}
            onClick={() => onChange(storedText(e))}
            className={swatch(on)}
            // 圈圈直接用文字色本身填滿
            style={{ background: shown.text }}
          >
            <Check on={on} color={shown.bg} />
          </button>
        )
      })}
    </div>
  )
}
