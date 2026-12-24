import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { MobileSearchButton } from './MobileSearchButton'
import { WeatherArt } from './WeatherArt'

const stepBtn = 'grid size-[calc(28px*var(--fs))] place-items-center rounded-full bg-paper/85 text-base text-ink shadow-soft transition-colors hover:bg-paper'

export interface TodayStat {
  value: ReactNode
  label: string
  /** 有傳時整格變成按鈕（例如「自由時間」點了開啟作息設定） */
  onClick?: () => void
  /** 按鈕的完整說明（螢幕閱讀器與滑鼠提示） */
  hint?: string
}

/** 橫幅底部的作息列：起床到就寢的範圍、已安排／空檔的細進度條與「調整」 */
export interface TodayRhythm {
  /** 例如「07:00 – 23:00」 */
  range: string
  rangeHint?: string
  /** 自由時間的計算基準（例如「自由時間＝作息 06:00–23:00 扣掉已安排與已過的時間」） */
  basisText?: string
  busyMinutes: number
  totalMinutes: number
  /** 今天已經過去、又沒排行程的分鐘數；進度條把它跟已安排的一起算進「用掉的時間」，跟「還有 N 小時空檔」對得起來 */
  passedMinutes?: number
  /** 例如「已過 13.4 小時」，只有今天且已經過了一段時間才有 */
  passedText?: string
  busyText: string
  freeText: string
  onEdit: () => void
}

/*
 * 斷點：手機 680px 以下、中屏 681–1279px（min-[681px]，跟側邊欄出現的寬度一致）、窄桌機 1280px 以上（min-[1280px]）、
 * 寬桌機 1400px 以上且橫幅夠寬（min-[1400px]:@min-[72em]）。
 * class 名稱要完整寫出來，Tailwind 才掃描得到，不能用字串組合。
 */

/**
 * 「今天」頁頂部的問候與摘要橫幅（莫蘭迪灰綠底）。同一份結構，依寬度換四種排法：
 *
 * 寬桌機（1400px 以上，而且橫幅本身有 72em 寬）一列三區：
 *   [日期切換／天氣插畫＋大問候] │ [鼓勵文字] [三格白色數字卡]
 *   下面一整列是作息列（起床到就寢、細進度條、調整）
 *   跟中屏一樣不放按鈕，新增由側邊欄的主按鈕負責，月曆從側邊欄進入。
 * 窄桌機（1280px 以上，但還不夠放一列）左右兩區：
 *   左邊 [日期切換／天氣插畫＋大問候] 下面接 [鼓勵文字]，右邊 [三格白色數字卡]
 *   em 跟著「字體大小」放大，所以字越大、越晚換成一列三區；鼓勵文字不會被擠成一直行。
 * 中屏（681–1279px）單欄：
 *   日期切換 → [天氣插畫＋問候] → 鼓勵文字 → 三欄數字（中間細線分隔）
 *   側邊欄已經有「＋ 新增行程」與「行事曆」，橫幅不再放按鈕，避免同一畫面出現兩顆新增按鈕。
 * 手機（680px 以下）直向堆疊，比中屏更緊湊，讓下面的時間軸在第一屏就露出開頭：
 *   日期切換 → [小天氣插畫＋問候] → 鼓勵文字 → 三欄數字 → 全寬「＋ 新增行程」（行事曆從底部導覽列進入）
 *
 * 問候是整頁的 h1；字級跟著「設定 → 字體大小」縮放。
 */
export function TodayHero({
  dateLabel,
  greeting,
  night = false,
  onPrev,
  onNext,
  onBackToToday,
  stats,
  mood = 'normal',
  rhythm,
  actions,
}: {
  dateLabel: string
  greeting: string
  /** 晚上（晚安、夜深了）時插畫換成月亮 */
  night?: boolean
  onPrev: () => void
  onNext: () => void
  /** 不在今天時才傳，顯示「回到今天」 */
  onBackToToday?: () => void
  stats: TodayStat[]
  /** 鼓勵文字的語氣：empty 沒有任何安排、busy 排得很滿、normal 一般 */
  mood?: 'empty' | 'busy' | 'normal'
  /** 單日檢視時才傳，顯示作息列 */
  rhythm?: TodayRhythm
  actions: ReactNode
}) {
  const { t } = useTranslation()
  return (
    <div data-hero-frame className="@container">
    <section
      data-page-head
      aria-labelledby="today-greeting"
      className={`mt-4 mb-6 grid gap-y-4 rounded-[24px] border border-line/60 bg-moss px-5 py-5 min-[681px]:mb-7 min-[681px]:gap-y-6 min-[681px]:px-9 min-[681px]:py-8 min-[1280px]:grid-cols-[minmax(0,1fr)_auto] min-[1400px]:@min-[72em]:grid-cols-[auto_1px_minmax(0,1fr)_auto] min-[1280px]:items-center min-[1280px]:gap-x-10 min-[1280px]:px-10 min-[1280px]:py-9`}
    >
      {/* 1. 日期切換＋天氣插畫＋大問候 */}
      <div data-hero-greet className={`grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 gap-y-3 min-[681px]:col-[1] min-[681px]:row-[1] min-[681px]:gap-x-4`}>
        <div role="group" aria-label={t('today.dateNav')} className={`flex flex-wrap items-center gap-x-2 gap-y-1.5 text-[length:calc(14px*var(--fs))] tracking-wide text-hero-muted col-span-2`}>
          {/* ‹ 日期 › 是一組，不會被拆開換行 */}
          <span className="inline-flex items-center gap-2.5 whitespace-nowrap">
            <button type="button" aria-label={t('today.prev')} onClick={onPrev} className={stepBtn}>
              ‹
            </button>
            <span>{dateLabel}</span>
            <button type="button" aria-label={t('today.next')} onClick={onNext} className={stepBtn}>
              ›
            </button>
          </span>
          {onBackToToday && (
            <button type="button" onClick={onBackToToday} className="rounded-full bg-paper/85 px-3 py-1 text-[length:calc(12px*var(--fs))] font-bold text-sage-dark hover:bg-paper">
              {t('today.backToToday')}
            </button>
          )}
          {/* 手機版搜尋鈕：日期列最右側（681px 以上改用側邊欄的搜尋） */}
          <MobileSearchButton className="ml-auto" />
        </div>
        <WeatherArt
          variant={night ? 'night' : 'day'}
          className={`-ml-1 w-[calc(37px*var(--fs))] drop-shadow-[0_6px_10px_#4f6b5c1a] min-[681px]:w-[calc(56px*var(--fs))] min-[1280px]:w-[calc(64px*var(--fs))]`}
        />
        <h1 id="today-greeting" className={`font-wenkai text-[length:calc(20px*var(--fs))] leading-tight font-bold tracking-[0.12em] text-hero-ink min-[1280px]:text-[length:calc(24px*var(--fs))]`}>
          {greeting}
        </h1>
      </div>

      {/* 桌機：問候與文字之間的細分隔線 */}
      <span aria-hidden className={`hidden w-px self-stretch bg-[color:var(--hc-bg-b9c9bd)]/70 min-[1400px]:@min-[72em]:col-[2] min-[1400px]:@min-[72em]:row-[1] min-[1400px]:@min-[72em]:my-2 min-[1400px]:@min-[72em]:block`} />

      {/* 2. 鼓勵文字 */}
      <div data-hero-message className={`font-wenkai -mt-1 text-[length:calc(14px*var(--fs))] leading-[1.7] text-hero-muted min-[681px]:-mt-2 min-[681px]:text-[length:calc(15px*var(--fs))] min-[681px]:leading-[1.8] min-[681px]:col-[1] min-[681px]:row-[2] min-[1400px]:@min-[72em]:col-[3] min-[1400px]:@min-[72em]:row-[1] min-[1400px]:@min-[72em]:mt-0 min-[1280px]:text-[length:calc(16px*var(--fs))]`}>
        <h2 className="font-semibold text-hero-ink">{t('today.bannerTitle')}</h2>
        <p>{t(mood === 'empty' ? 'today.bannerTextEmpty' : mood === 'busy' ? 'today.bannerTextBusy' : 'today.bannerText')}</p>
      </div>

      {/* 3. 摘要數字：手機與中屏是一條淡白底、細線分隔的三欄；桌機是三張白色小卡 */}
      <ul
        aria-label={t('today.summary')}
        className={`grid grid-cols-3 divide-x divide-[color:var(--hc-line-c3d1c7)] rounded-2xl bg-paper/45 py-3.5 min-[681px]:col-[1/-1] min-[681px]:row-[3] min-[1280px]:col-[2] min-[1280px]:row-[1/span_2] min-[1400px]:@min-[72em]:col-[4] min-[1400px]:@min-[72em]:row-[1] min-[1280px]:gap-3 min-[1280px]:divide-x-0 min-[1280px]:bg-transparent min-[1280px]:py-0`}
      >
        {stats.map((s) => {
          const body = (
            <>
              <b className="text-[length:calc(20px*var(--fs))] leading-none font-medium text-hero-ink tabular-nums">{s.value}</b>
              <span className="text-[length:calc(13px*var(--fs))] whitespace-nowrap text-hero-muted">
                {s.label}
                {s.onClick && <span aria-hidden className="ml-0.5 text-sage-dark">›</span>}
              </span>
            </>
          )
          return (
            <li key={s.label} className={`grid px-2 text-center min-[1280px]:min-w-[calc(104px*var(--fs))] min-[1280px]:rounded-2xl min-[1280px]:bg-paper/55`}>
              {s.onClick ? (
                <button
                  type="button"
                  onClick={s.onClick}
                  aria-label={s.hint}
                  title={s.hint}
                  className="grid justify-items-center gap-1.5 rounded-xl py-0.5 transition-colors hover:bg-paper/60 min-[1280px]:rounded-2xl min-[1280px]:px-5 min-[1280px]:py-4 min-[1280px]:hover:bg-paper"
                >
                  {body}
                </button>
              ) : (
                <div className="grid justify-items-center gap-1.5 py-0.5 min-[1280px]:px-5 min-[1280px]:py-4">{body}</div>
              )}
            </li>
          )
        })}
      </ul>

      {/* 作息列：起床到就寢的範圍＋已安排／空檔的細進度條，「調整」開啟作息設定（原本右欄的「今天的節奏」卡片） */}
      {rhythm && (
        <div data-hero-rhythm className={`-mt-2 grid gap-2 min-[681px]:col-[1/-1] min-[681px]:row-[4] min-[1280px]:row-[3] min-[1400px]:@min-[72em]:row-[2] min-[1280px]:mt-0`}>
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-[length:calc(13px*var(--fs))] text-hero-muted">
            <span className="tabular-nums">
              <b className="font-semibold text-hero-ink">{rhythm.range}</b> {t('today.rhythmRange')}
              {rhythm.rangeHint && <small className="ml-2 text-[length:calc(11px*var(--fs))]">{rhythm.rangeHint}</small>}
            </span>
            <span className="flex items-center gap-3">
              <span className="text-[length:calc(12px*var(--fs))]">
                <span>{rhythm.busyText}</span>
                {rhythm.passedText && <span data-rhythm-passed> · {rhythm.passedText}</span>} · <b className="font-semibold text-sage-dark">{rhythm.freeText}</b>
              </span>
              <button type="button" onClick={rhythm.onEdit} aria-label={t('rhythm.edit')} className="shrink-0 whitespace-nowrap rounded-full bg-paper/85 px-3 py-1 text-[length:calc(12px*var(--fs))] font-bold text-sage-dark hover:bg-paper">
                {t('rhythm.editShort')}
              </button>
            </span>
          </div>
          <div
            role="meter"
            aria-label={[rhythm.busyText, rhythm.passedText, rhythm.freeText].filter(Boolean).join('，')}
            aria-valuemin={0}
            aria-valuemax={rhythm.totalMinutes}
            aria-valuenow={rhythm.busyMinutes + (rhythm.passedMinutes ?? 0)}
            className="flex h-1.5 overflow-hidden rounded-full bg-paper/55"
          >
            {/* 已經過去的時間（淡色）＋已安排（深色），剩下的空白就是「還有 N 小時空檔」 */}
            {!!rhythm.passedMinutes && (
              <div data-rhythm-passed-bar className="h-full bg-sage-dark/30 transition-[width] duration-500" style={{ width: `${Math.min(100, (rhythm.passedMinutes / rhythm.totalMinutes) * 100)}%` }} />
            )}
            <div className="h-full bg-sage-dark/70 transition-[width] duration-500" style={{ width: `${Math.min(100, (rhythm.busyMinutes / rhythm.totalMinutes) * 100)}%` }} />
          </div>
          {rhythm.basisText && (
            <p data-rhythm-basis className="text-[length:calc(11px*var(--fs))] leading-snug text-hero-muted">
              {rhythm.basisText}
            </p>
          )}
        </div>
      )}

      {/* 4. 操作按鈕：只在手機（沒有側邊欄）顯示，全寬直向排列；681px 以上改用側邊欄 */}
      <div data-hero-actions className={`grid gap-3 [&>*]:w-full [&>*]:justify-center min-[681px]:hidden`}>
        {actions}
      </div>
    </section>
    </div>
  )
}
