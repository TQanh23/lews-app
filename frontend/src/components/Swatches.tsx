export function Swatches({ items }: { items: readonly [color: string, text: string][] }) {
  return (
    <span className="inline-flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
      {items.map(([color, text]) => (
        <span key={`${color}-${text}`} className="inline-flex items-center">
          <span
            aria-hidden="true"
            className="mr-1 inline-block size-3 shrink-0 border border-[#999]"
            style={{ backgroundColor: color }}
          />
          {text}
        </span>
      ))}
    </span>
  )
}
