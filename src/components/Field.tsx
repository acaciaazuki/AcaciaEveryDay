import type { InputHTMLAttributes } from 'react'

export function Field({ label, ...props }: InputHTMLAttributes<HTMLInputElement> & { label: string }) {
  return (
    <label className="grid min-w-0 gap-1.5 text-xs font-medium text-muted">
      {label}
      <input
        className="w-full min-w-0 rounded-(--radius-control) border border-line bg-field px-3 py-2.5 text-sm font-normal text-ink outline-none focus:border-sage"
        {...props}
      />
    </label>
  )
}
