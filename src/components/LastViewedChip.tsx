/** 「剛剛看到這裡」小標籤：年度記帳簿與本期記帳清單共用 */
export function LastViewedChip({ children, className = '' }: { children: string; className?: string }) {
  return (
    <span
      data-last-viewed
      className={`inline-block shrink-0 rounded-full border border-[color:var(--hc-text-9a6a17)] bg-[color:var(--hc-bg-fff3dc)] px-2 py-0.5 text-[length:calc(11px*var(--fs))] font-bold whitespace-nowrap text-[color:var(--hc-text-9a6a17)] ${className}`}
    >
      {children}
    </span>
  )
}
