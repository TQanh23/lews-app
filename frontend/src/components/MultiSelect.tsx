import { ALERTS_TEXT } from "@/lib/labels"

export function MultiSelect({
  label,
  options,
  format,
  value,
  onChange,
}: {
  label: string
  options: string[]
  format?: (s: string) => string
  value: string[]
  onChange: (next: string[]) => void
}) {
  const summaryText = value.length > 0 ? value.map((v) => format?.(v) ?? v).join(", ") : ALERTS_TEXT.allPlaceholder
  const toggle = (opt: string) =>
    onChange(value.includes(opt) ? value.filter((v) => v !== opt) : [...value, opt])

  return (
    <details className="relative text-sm">
      <summary className="cursor-pointer select-none rounded-md border bg-background px-2.5 py-1.5">
        <span className="font-medium">{label}:</span>{" "}
        <span className={value.length === 0 ? "text-muted-foreground" : undefined}>{summaryText}</span>
      </summary>
      <div className="absolute left-0 z-20 mt-1 flex max-h-60 w-full flex-col gap-1 overflow-y-auto rounded-md border bg-background p-2 shadow-md">
        {options.length === 0 ? (
          <span className="px-1 text-xs text-muted-foreground">–</span>
        ) : (
          options.map((opt) => (
            <label key={opt} className="flex cursor-pointer items-center gap-2 rounded px-1 py-0.5 hover:bg-muted">
              <input type="checkbox" checked={value.includes(opt)} onChange={() => toggle(opt)} />
              <span>{format ? format(opt) : opt}</span>
            </label>
          ))
        )}
      </div>
    </details>
  )
}
