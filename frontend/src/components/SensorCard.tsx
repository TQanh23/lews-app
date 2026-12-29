import type { ReactNode } from "react"
import { Link } from "react-router"
import type { Node } from "@/api/client"
import { useLevels } from "@/api/hooks"
import { useLabAlerts, useLabSession, useLabSessions } from "@/api/lab"
import { fmt } from "@/lib/format"
import { LAB, NODE_STATUS, SENSOR, SIM, nodeName, whyLevel } from "@/lib/labels"
import { labNow } from "@/lib/lab"
import { vn } from "@/lib/time"
import { Card } from "./Card"
import { LabAlertBar } from "./LabAlerts"
import { LevelName, Tag } from "./Names"

function Row({ to, name, tag, id, color, state, note }: { to: string; name: string; tag: string; id?: string; color?: string; state: ReactNode; note: string }) {
  return (
    <li>
      <Link to={to} title={id} className="flex items-start gap-3 rounded-lg px-2 py-2.5 hover:bg-muted">
        <span aria-hidden="true" className="mt-1.5 size-3 shrink-0 rounded-full" style={{ background: color ?? "#d4d4d4" }} />
        <span className="flex min-w-0 grow flex-col">
          <span className="flex flex-wrap justify-between gap-x-3">
            <span>{name} <Tag>{tag}</Tag></span>
            <b className="font-semibold">{state}</b>
          </span>
          <span className="text-sm text-muted-foreground">{note}</span>
        </span>
      </Link>
    </li>
  )
}

function note(n: Node): string {
  if (!n.state) return "Chưa có số đo nào được xử lý"
  if (n.run_status !== "RUNNING") return `${NODE_STATUS[n.run_status] ?? n.run_status}, số đo cuối ${vn(n.state.ts_utc)}`
  if (n.silent_min != null && n.silent_min >= 60) return `Mất tín hiệu ${fmt(n.silent_min / 60, 0)} giờ, số đo cuối ${vn(n.state.ts_utc)}`
  return `${whyLevel(n.state)}, lúc ${vn(n.state.ts_utc)}`
}

/** Every node in one line: level, why, since when. The real node has its own three levels (m17_8), never
 *  those of the simulated nodes. */
export function SensorCard({ nodes, message }: { nodes: Node[]; message?: string }) {
  const levels = useLevels()
  const sessions = useLabSessions()
  const lab = sessions.data?.[0]
  const s = useLabSession(lab?.session_id).data
  const open = (useLabAlerts().data ?? []).find((a) => a.session_id === lab?.session_id && !a.acked_at)
  const now = s && labNow(s)
  return (
    <Card title={SENSOR.now}>
      <ul className="-mx-2 flex flex-col">
        {message && <li className="px-2 py-2.5 text-sm text-muted-foreground">{message}</li>}
        {nodes.map((n) => (
          <Row
            key={n.node_id}
            to={`/theo-doi-nut/${encodeURIComponent(n.node_id)}`}
            name={nodeName(n.node_id)}
            tag={SIM}
            id={n.node_id}
            color={levels[n.state?.level ?? ""]?.color}
            state={<LevelName code={n.state?.level} />}
            note={note(n)}
          />
        ))}
        <Row
          to="/nut-that"
          name={lab ? nodeName(lab.node_id) : LAB.name}
          tag={LAB.real}
          id={lab?.node_id}
          color={now?.color}
          state={now?.label ?? "–"}
          note={
            sessions.isError ? LAB.off
            : !lab ? (sessions.isPending ? "Đang tải…" : LAB.empty)
            : [
                open && LAB.waiting(LAB.levels[open.level].name),
                now?.note,
                now?.past,
                s && !s.forecast.critical_available && s.state !== "OFFLINE" && LAB.noCritical.short,
                `${lab.transmission === "RADIO" ? "đo trực tiếp" : "phát lại phiên đo"} trong máng thí nghiệm, ${vn(lab.last_ts_utc)}`,
              ].filter(Boolean).join(" · ")
          }
        />
      </ul>
      <LabAlertBar />
    </Card>
  )
}
