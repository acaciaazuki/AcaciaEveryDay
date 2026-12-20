/**
 * 頁面工具列的圖示按鈕用圖示（行事曆頂部：批次新增、批次管理、國定假日、最近刪除、新增）。
 * 線條用 currentColor；文件的底色用卡片底色、強調的小徽章用品牌主色，深色模式會跟著主題變。
 * 只放在工具列，不列入行程與地點可選的圖示清單。
 */
const svgProps = {
  viewBox: '0 0 24 24',
  stroke: 'currentColor',
  strokeWidth: 1.6,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  'aria-hidden': true,
  focusable: 'false' as const,
  className: 'size-[calc(24px*var(--fs))]',
}

/** 三張疊起來的文件（前兩張被最前面那張蓋住一部分） */
function Docs() {
  return (
    <>
      <rect x="9" y="1.5" width="10.5" height="13.5" rx="1.5" fill="var(--color-paper)" />
      <rect x="6" y="4.5" width="10.5" height="13.5" rx="1.5" fill="var(--color-paper)" />
      <rect x="3" y="7.5" width="10.5" height="13.5" rx="1.5" fill="var(--color-paper)" />
      <path d="M5.5 12h5.5M5.5 15h4" />
    </>
  )
}

/** 批次新增：三張文件＋右下角的「＋」徽章 */
export function BatchAddIcon() {
  return (
    <svg {...svgProps} fill="none" data-toolbar-icon="batch-add">
      <Docs />
      <circle cx="18" cy="18" r="4.6" fill="var(--color-sage)" stroke="var(--color-sage)" />
      <path d="M18 15.6v4.8M15.6 18h4.8" stroke="var(--color-on-sage)" />
    </svg>
  )
}

/** 批次管理：三張文件＋右下角一支筆 */
export function BatchManageIcon() {
  return (
    <svg {...svgProps} fill="none" data-toolbar-icon="batch-manage">
      <Docs />
      <path d="M13.6 22.4l.8-3.4 6.4-6.4 2.6 2.6-6.4 6.4z" fill="var(--color-sage)" stroke="var(--color-sage)" />
      <path d="M19.4 14l2.6 2.6" stroke="var(--color-on-sage)" />
    </svg>
  )
}

/** 國定假日：海灘遮陽傘、海浪和小太陽（渡假） */
export function HolidayIcon() {
  return (
    <svg {...svgProps} fill="none" data-toolbar-icon="holiday">
      <path d="M3.5 11.5a8.5 8.5 0 0 1 17 0c-1.4-1-2.9-1-4.25 0-1.4-1-2.85-1-4.25 0-1.4-1-2.85-1-4.25 0-1.35-1-2.85-1-4.25 0z" fill="var(--color-sage-light)" />
      <path d="M12 11.5V20" />
      <path d="M3 21c1.5-1 3-1 4.5 0s3 1 4.5 0 3-1 4.5 0 3 1 4.5 0" />
      <circle cx="19.5" cy="3.5" r="1.6" />
    </svg>
  )
}

/** 最近刪除：資源回收桶，桶身有循環箭頭 */
export function RecycleBinIcon() {
  return (
    <svg {...svgProps} fill="none" data-toolbar-icon="recycle-bin">
      <path d="M3.5 6h17" />
      <path d="M9 6V3.8h6V6" />
      <path d="M5.5 6l1.2 14.2h10.6L18.5 6" />
      <path d="M9.6 12.6a2.6 2.6 0 0 1 4.4-1.4M14.4 9.6v1.8h-1.8M14.4 14.6a2.6 2.6 0 0 1-4.4 1.4M9.6 17.6v-1.8h1.8" />
    </svg>
  )
}

/** 新增：圓形按鈕裡的「＋」 */
export function PlusIcon() {
  return (
    <svg {...svgProps} strokeWidth={2.4} fill="none" data-toolbar-icon="plus" className="size-[calc(22px*var(--fs))]">
      <path d="M12 4.5v15M4.5 12h15" />
    </svg>
  )
}

/** 開啟通知：鈴鐺 */
export function BellIcon() {
  return (
    <svg {...svgProps} fill="none" data-toolbar-icon="bell" className="size-[calc(21px*var(--fs))]">
      <path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15z" fill="var(--color-sage-light)" />
      <path d="M10 20.5a2 2 0 0 0 4 0M19.5 4.5l-1.6 1.6M4.5 4.5l1.6 1.6" />
    </svg>
  )
}

/** 說明：圓圈裡的 i */
export function InfoIcon() {
  return (
    <svg {...svgProps} strokeWidth={1.8} fill="none" data-toolbar-icon="info" className="size-[calc(17px*var(--fs))]">
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v5M12 8v.1" />
    </svg>
  )
}
