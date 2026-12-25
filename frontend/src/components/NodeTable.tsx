import { Link } from "react-router"
import type { LevelInfo, Node } from "@/api/client"
import { HEALTH_VI, NODE_STATUS } from "@/lib/labels"
import { LAYER_TITLES, lsaText, SENSOR } from "@/lib/layers"
import { vn } from "@/lib/time"

export function NodeTable({ nodes, levels }: { nodes: Node[]; levels: Record<string, LevelInfo> }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-left text-sm">
        <thead>
          <tr className="border-b text-xs text-muted-foreground">
            <th className="py-2 pr-3 font-medium">nút</th>
            <th className="py-2 pr-3 font-medium">{LAYER_TITLES.sensor}</th>
            <th className="py-2 pr-3 font-medium">{LAYER_TITLES.lsa}</th>
            <th className="py-2 pr-3 font-medium">{LAYER_TITLES.fused}</th>
            <th className="py-2 pr-3 font-medium">thời điểm dữ liệu (giờ VN)</th>
            <th className="py-2 pr-3 font-medium">trạng thái</th>
            <th className="py-2 pr-3 font-medium">gói nhận / mất</th>
            <th className="py-2 pr-3 font-medium">cảm biến 60 cm / nghiêng</th>
            <th className="py-2 font-medium">tin gần nhất</th>
          </tr>
        </thead>
        <tbody>
          {nodes.map((n) => {
            const s = n.state
            const lev = s?.level
            const levText = lev && levels[lev] ? `${lev} (${levels[lev].name})` : "–"
            return (
              <tr key={n.node_id} className="border-b">
                <td className="py-1.5 pr-3">
                  <Link to={`/theo-doi-nut/${encodeURIComponent(n.node_id)}`} className="underline">
                    {n.node_id}
                  </Link>
                </td>
                <td className="py-1.5 pr-3">
                  {s ? (
                    <>
                      <span aria-hidden="true" style={{ color: SENSOR[s.temporal_class].color }}>
                        ●
                      </span>{" "}
                      {SENSOR[s.temporal_class].label}
                    </>
                  ) : (
                    "–"
                  )}
                </td>
                <td className="py-1.5 pr-3">{lsaText(n.spatial_class)}</td>
                <td className="py-1.5 pr-3">{levText}</td>
                <td className="py-1.5 pr-3">{vn(s?.ts_utc)}</td>
                <td className="py-1.5 pr-3">{NODE_STATUS[n.run_status] ?? n.run_status}</td>
                <td className="py-1.5 pr-3">{`${n.packets} / ${n.lost}`}</td>
                <td className="py-1.5 pr-3">
                  {s ? `${HEALTH_VI[s.health_60] ?? s.health_60} / ${HEALTH_VI[s.health_tilt] ?? s.health_tilt}` : "–"}
                </td>
                <td className="py-1.5">
                  {n.last_alert ? `${n.last_alert.level ?? "–"} lúc ${vn(n.last_alert.ts_utc)}` : "–"}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
