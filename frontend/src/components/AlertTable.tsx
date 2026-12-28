import type { Alert } from "@/api/client"
import { ALERT_VI, CHANNEL_VI } from "@/lib/labels"
import { parseUtc, vn } from "@/lib/time"
import { cn } from "@/lib/utils"
import { LevelName, NodeName } from "./Names"

const NEW_MS = 60_000

export function isNew(detectedWall: string, serverNow: string): boolean {
  return parseUtc(serverNow).getTime() - parseUtc(detectedWall).getTime() < NEW_MS
}

export function AlertTable({
  items,
  serverNow,
  variant,
}: {
  items: Alert[]
  serverNow: string
  variant: "overview" | "node" | "all"
}) {
  const showNode = variant !== "node"
  const showPrev = variant !== "overview"
  const showText = variant !== "overview"

  return (
    <div
      className={cn(
        "overflow-x-auto",
        variant === "node" && "max-h-[300px] overflow-y-auto",
        variant === "all" && "max-h-[600px] overflow-y-auto",
      )}
    >
      <table className="w-full border-collapse text-left text-sm">
        <thead>
          <tr className="border-b text-xs text-muted-foreground">
            <th className="py-2 pr-3 font-medium">mới</th>
            <th className="py-2 pr-3 font-medium">thời điểm (giờ VN)</th>
            {showNode && <th className="py-2 pr-3 font-medium">nút</th>}
            <th className="py-2 pr-3 font-medium">mức</th>
            {showPrev && <th className="py-2 pr-3 font-medium">trước đó</th>}
            <th className={cn("py-2 font-medium", showText && "pr-3")}>gửi tin</th>
            {showText && <th className="py-2 font-medium">nội dung tin</th>}
          </tr>
        </thead>
        <tbody>
          {items.map((a) => {
            const fresh = isNew(a.detected_wall, serverNow)
            return (
              <tr
                key={`${a.run_id}|${a.event_id}`}
                className="border-b"
                style={fresh ? { backgroundColor: "#FFF3CD" } : undefined}
              >
                <td className="py-1.5 pr-3">{fresh ? "🔔" : ""}</td>
                <td className="py-1.5 pr-3">{vn(a.ts_utc)}</td>
                {showNode && <td className="py-1.5 pr-3"><NodeName id={a.node_id} /></td>}
                <td className="py-1.5 pr-3"><LevelName code={a.level} dot /></td>
                {showPrev && <td className="py-1.5 pr-3"><LevelName code={a.prev_level} /></td>}
                <td className={cn("py-1.5", showText && "pr-3")} title={[a.kind, a.status, a.channel].filter(Boolean).join(" · ")}>
                  {ALERT_VI[a.status] ?? a.status}
                  {a.channel && CHANNEL_VI[a.channel] ? ` qua ${CHANNEL_VI[a.channel]}` : ""}
                </td>
                {showText && (
                  <td className="py-1.5">
                    {a.text && (
                      <details>
                        <summary className="cursor-pointer underline underline-offset-2">Xem tin</summary>
                        <p className="mt-1 max-w-md whitespace-pre-wrap text-xs text-muted-foreground">{a.text}</p>
                      </details>
                    )}
                  </td>
                )}
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
