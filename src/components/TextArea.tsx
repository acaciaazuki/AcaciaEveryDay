import type { TextareaHTMLAttributes } from 'react'

export function TextArea({ label, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement> & { label: string }) {
  return (
    <label className="grid min-w-0 gap-1.5 text-xs font-medium text-muted">
      {label}
      <textarea
        className="w-full min-w-0 rounded-(--radius-control) border border-line bg-field px-3 py-2.5 text-sm leading-relaxed font-normal text-ink outline-none focus:border-sage"
        {...props}
      />
    </label>
  )
}
