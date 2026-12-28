import type { Status } from "@/api/client"
import { nodeName } from "./labels"
import { vn } from "./time"

const num = (v: number) => String(v).replace(".", ",")

/** The detail parts of the status bar, from /api/status. */
export function statusParts(s: Status): string[] {
  const parts: string[] = []
  if (s.replay_data_until_utc)
    parts.push(`số đo tới ${vn(s.replay_data_until_utc)}, tua nhanh ${s.speeds_h_per_s.map(num).join("/")} giờ mỗi giây`)
  for (const r of s.now_runs) {
    const id = nodeName(r.node_id)
    parts.push(
      r.data_until_utc
        ? `${id}: số đo tới ${vn(r.data_until_utc)}, chậm ${(r.lag_h ?? 0).toFixed(0)} giờ so với hiện tại`
        : `${id}: chờ số liệu mưa`,
    )
    if (r.waiting_rain) parts.push("chờ mưa mới")
  }
  if (s.last_packet_age_s != null) parts.push(`nhận cách đây ${s.last_packet_age_s.toFixed(0)} giây`)
  return parts
}
