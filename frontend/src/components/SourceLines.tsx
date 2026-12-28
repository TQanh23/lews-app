import { useStatus } from "@/api/hooks"
import { SOURCE_LINES, SOURCE_TITLE, expandKeys, type SourceKey } from "@/lib/labels"

/** Where the data on the page come from, below each page. */
export function SourceLines({ keys = ["node", "rain", "clock"], open = false }: { keys?: SourceKey[]; open?: boolean }) {
  const s = useStatus().data
  const lines = expandKeys(keys, s?.mode ?? "replay", s?.replay_now ?? false).map((k) => SOURCE_LINES[k])
  if (lines.length === 1) return <p className="text-xs text-muted-foreground">{lines[0]}</p>
  return (
    <details className="text-xs text-muted-foreground" open={open}>
      <summary className="cursor-pointer">{SOURCE_TITLE}</summary>
      <ul className="mt-1 list-disc space-y-0.5 pl-5">
        {lines.map((t) => (
          <li key={t}>{t}</li>
        ))}
      </ul>
    </details>
  )
}
