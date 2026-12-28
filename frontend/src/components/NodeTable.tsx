import { Link } from "react-router"
import type { Node } from "@/api/client"
import { LabNodeRow } from "./LabNodeRow"
import { LevelName, NodeName, Tag } from "./Names"
import { HEALTH_VI, NODE_STATUS, SIM } from "@/lib/labels"
import { vn } from "@/lib/time"

/** Every node with its own sensors: the ones of the live loop, then the real one (m17_5). */
export function NodeTable({ nodes }: { nodes: Node[] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-left text-sm">
        <thead>
          <tr className="border-b text-xs text-muted-foreground">
            <th className="py-2 pr-3 font-medium">nút</th>
            <th className="py-2 pr-3 font-medium">mức</th>
            <th className="py-2 pr-3 font-medium">thời điểm (giờ VN)</th>
            <th className="py-2 pr-3 font-medium">trạng thái</th>
            <th className="py-2 pr-3 font-medium">số đo nhận / mất</th>
            <th className="py-2 pr-3 font-medium">cảm biến ẩm / nghiêng</th>
            <th className="py-2 font-medium">tin gần nhất</th>
          </tr>
        </thead>
        <tbody>
          {nodes.map((n) => {
            const s = n.state
            return (
              <tr key={n.node_id} className="border-b">
                <td className="py-1.5 pr-3">
                  <Link to={`/theo-doi-nut/${encodeURIComponent(n.node_id)}`} className="underline">
                    <NodeName id={n.node_id} />
                  </Link>{" "}
                  <Tag>{SIM}</Tag>
                </td>
                <td className="py-1.5 pr-3"><LevelName code={s?.level} dot /></td>
                <td className="py-1.5 pr-3">{vn(s?.ts_utc)}</td>
                <td className="py-1.5 pr-3">{NODE_STATUS[n.run_status] ?? n.run_status}</td>
                <td className="py-1.5 pr-3">{`${n.packets} / ${n.lost}`}</td>
                <td className="py-1.5 pr-3">
                  {s ? `${HEALTH_VI[s.health_60] ?? s.health_60} / ${HEALTH_VI[s.health_tilt] ?? s.health_tilt}` : "–"}
                </td>
                <td className="py-1.5">
                  {n.last_alert ? <><LevelName code={n.last_alert.level} /> lúc {vn(n.last_alert.ts_utc)}</> : "–"}
                </td>
              </tr>
            )
          })}
          <LabNodeRow />
        </tbody>
      </table>
    </div>
  )
}
