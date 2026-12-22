import { useStatus } from "@/api/hooks"
import { SOURCE_LINES, expandKeys, type SourceKey } from "@/lib/labels"

/** ops.source_lines: where the data on the page come from, below each page. */
export function SourceLines({ keys = ["node", "rain", "clock"] }: { keys?: SourceKey[] }) {
  const s = useStatus().data
  const text = expandKeys(keys, s?.mode ?? "replay", s?.replay_now ?? false).map((k) => SOURCE_LINES[k]).join(" ")
  return <p className="text-xs text-muted-foreground">{text}</p>
}
