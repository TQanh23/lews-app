import { useMemo } from "react"
import type { Alert } from "@/api/client"
import { useLevels } from "@/api/hooks"
import { bouts } from "@/lib/bouts"
import { ALERT_VI, CHANNEL_VI } from "@/lib/labels"
import { vn } from "@/lib/time"
import { LevelName, NodeName } from "./Names"

function span(from: string, to: string): string {
  const [d1, h1] = vn(from).split(" ")
  const [d2, h2] = vn(to).split(" ")
  if (from === to) return `${d1}, ${h1}`
  return d1 === d2 ? `${d1}, ${h1} đến ${h2}` : `${d1.slice(0, 5)} ${h1} đến ${d2} ${h2}`
}

/** Alerts grouped into bouts, one line each; every alert of a bout is one click away. */
export function BoutList({ items, showNode = true, max }: { items: Alert[]; showNode?: boolean; max?: number }) {
  const levels = useLevels()
  const list = useMemo(() => bouts(items, (l) => levels[l ?? ""]?.level ?? -1).slice(0, max), [items, levels, max])
  return (
    <ul className="divide-y">
      {list.map((b) => (
        <li key={b.key}>
          <details>
            <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-6 gap-y-1 py-3 text-sm hover:bg-muted/50 [&::-webkit-details-marker]:hidden">
              <span className="w-40 font-medium"><LevelName code={b.level} dot /></span>
              {showNode && <span className="w-20"><NodeName id={b.node_id} /></span>}
              <span className="grow text-muted-foreground">{span(b.from, b.to)}</span>
              <span className="text-muted-foreground underline decoration-dotted underline-offset-4">{b.items.length} lần báo</span>
            </summary>
            <ul className="mb-4 flex max-h-80 flex-col gap-2 overflow-y-auto rounded-lg bg-muted/60 p-4 text-sm">
              {b.items.map((a) => (
                <li key={a.event_id} className="flex flex-wrap gap-x-6 gap-y-1">
                  <span className="w-32 tabular-nums">{vn(a.ts_utc)}</span>
                  <span className="text-muted-foreground" title={[a.kind, a.status, a.channel].filter(Boolean).join(" · ")}>
                    <LevelName code={a.prev_level} /> lên <LevelName code={a.level} />, {ALERT_VI[a.status] ?? a.status}
                    {a.channel && CHANNEL_VI[a.channel] ? ` qua ${CHANNEL_VI[a.channel]}` : ""}
                  </span>
                  {a.text && (
                    <details className="text-muted-foreground">
                      <summary className="cursor-pointer underline underline-offset-2">Xem tin</summary>
                      <p className="mt-1 max-w-xl whitespace-pre-wrap text-xs">{a.text}</p>
                    </details>
                  )}
                </li>
              ))}
            </ul>
          </details>
        </li>
      ))}
    </ul>
  )
}

/** In place of the list while it is not known: never "no message yet". */
export function Unread({ failed }: { failed: boolean }) {
  return failed
    ? <p className="text-sm text-destructive">Không tải được danh sách thông báo.</p>
    : <p className="text-sm text-muted-foreground">Đang tải…</p>
}
