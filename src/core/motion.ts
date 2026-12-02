/** 系統是否開了「減少動態效果」（輔助使用設定） */
export const prefersReducedMotion = (): boolean =>
  typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** 程式捲動用的 behavior：開了減少動態效果時直接跳到位置，不做平滑捲動（CSS 的 scroll-behavior 管不到 scrollIntoView 指定的值） */
export const scrollBehavior = (): ScrollBehavior => (prefersReducedMotion() ? 'auto' : 'smooth')
