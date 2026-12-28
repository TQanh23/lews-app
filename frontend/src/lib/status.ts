import type { Status } from "@/api/client"
import { nodeName } from "./labels"
import { vn } from "./time"

/** The detail parts of the status bar, from /api/status. */
export function statusParts(s: Status): string[] {
  const parts: string[] = []
  if (s.replay_data_until_utc)
    parts.push(`số đo tới ${vn(s.replay_data_until_utc)}`)
  for (const r of s.now_runs) {
    const id = nodeName(r.node_id)
    parts.push(
      r.data_until_utc
        ? `${id}: số đo tới ${vn(r.data_until_utc)}, chậm ${(r.lag_h ?? 0).toFixed(0)} giờ so với hiện tại`
        : `${id}: chờ số liệu mưa`,
    )
    if (r.waiting_rain) parts.push("chờ mưa mới")
  }
  return parts
}
