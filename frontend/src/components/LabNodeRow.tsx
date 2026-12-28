import { Link } from "react-router"
import { useLabAlerts, useLabSession, useLabSessions } from "@/api/lab"
import { LAB, nodeName } from "@/lib/labels"
import { labState, sourceText } from "@/lib/lab"
import { vn } from "@/lib/time"
import { Tag } from "./Names"

/** m17_5: the real node in the table of the sensor alerts, with its own state and its own test alert (m17_3): its rule
 *  cannot tell a slide from the vibration of the watering, so it has no level NORMAL..DANGER. */
export function LabNodeRow() {
  const sessions = useLabSessions()
  const newest = sessions.data?.[0]
  const s = useLabSession(newest?.session_id).data
  const alerts = useLabAlerts().data ?? []
  const link = (
    <Link to="/nut-that" className="underline" title={newest?.node_id}>
      {newest ? nodeName(newest.node_id) : LAB.name}
    </Link>
  )
  if (sessions.isError || !newest)
    return (
      <tr className="border-b text-muted-foreground">
        <td className="py-1.5 pr-3">{link}</td>
        <td colSpan={6} className="py-1.5">
          {sessions.isError ? LAB.off : sessions.isPending ? "Đang tải…" : LAB.empty}
        </td>
      </tr>
    )
  const state = s && labState(s)
  const mine = alerts.filter((a) => a.session_id === newest.session_id)
  const open = mine.some((a) => !a.acked_at)
  return (
    <tr className="border-b">
      <td className="py-1.5 pr-3">
        {link} <Tag>{LAB.real}</Tag>
      </td>
      <td className="py-1.5 pr-3">
        <span className="inline-flex items-center gap-1.5">
          <span aria-hidden="true" className="inline-block size-2.5 shrink-0 rounded-full" style={{ background: open ? "#b91c1c" : state?.color }} />
          {open ? <b className="text-red-700">{LAB.open}</b> : (state?.label ?? "–")}
        </span>
      </td>
      <td className="py-1.5 pr-3">{vn(newest.last_ts_utc)}</td>
      <td className="py-1.5 pr-3">{sourceText(newest)}</td>
      <td className="py-1.5 pr-3">{s ? `${s.n_packets} / ${s.n_lost}` : "–"}</td>
      <td className="py-1.5 pr-3">–</td>
      <td className="py-1.5">{mine[0] ? `${LAB.short} lúc ${vn(mine[0].ts_utc)}` : "–"}</td>
    </tr>
  )
}
