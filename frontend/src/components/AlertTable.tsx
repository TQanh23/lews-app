import type { Alert } from "@/api/client"
import { ALERT_VI } from "@/lib/labels"
import { LAYER_TITLES, lsaText, sensorText } from "@/lib/layers"
import { parseUtc, vn } from "@/lib/time"
import { cn } from "@/lib/utils"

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
  const showKind = variant === "all"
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
            <th className="py-2 pr-3 font-medium">thời điểm dữ liệu (giờ VN)</th>
            {showNode && <th className="py-2 pr-3 font-medium">nút</th>}
            <th className="py-2 pr-3 font-medium">{LAYER_TITLES.sensor}</th>
            <th className="py-2 pr-3 font-medium">{LAYER_TITLES.lsa}</th>
            <th className="py-2 pr-3 font-medium">{LAYER_TITLES.fused}</th>
            {showPrev && <th className="py-2 pr-3 font-medium">trước đó</th>}
            {showKind && <th className="py-2 pr-3 font-medium">loại</th>}
            <th className="py-2 pr-3 font-medium">trạng thái</th>
            <th className={cn("py-2 font-medium", showText && "pr-3")}>kênh</th>
            {showText && <th className="py-2 font-medium">nội dung</th>}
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
                {showNode && <td className="py-1.5 pr-3">{a.node_id ?? "–"}</td>}
                <td className="py-1.5 pr-3">{sensorText(a.temporal_class)}</td>
                <td className="py-1.5 pr-3">{lsaText(a.spatial_class)}</td>
                <td className="py-1.5 pr-3">{a.level ?? "–"}</td>
                {showPrev && <td className="py-1.5 pr-3">{a.prev_level ?? "–"}</td>}
                {showKind && <td className="py-1.5 pr-3">{a.kind}</td>}
                <td className="py-1.5 pr-3">{ALERT_VI[a.status] ?? a.status}</td>
                <td className={cn("py-1.5", showText && "pr-3")}>{a.channel ?? "–"}</td>
                {showText && <td className="py-1.5 whitespace-pre-wrap">{a.text ?? ""}</td>}
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
