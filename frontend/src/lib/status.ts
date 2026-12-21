import type { Status } from "@/api/client"
import { vn, vnClock } from "./time"

const num = (v: number) => String(v).replace(".", ",")

/** The detail parts of ops.status_bar, from /api/status. */
export function statusParts(s: Status): string[] {
  const parts: string[] = []
  if (s.last_packet_age_s != null) parts.push(`gói cuối ${s.last_packet_age_s.toFixed(0)} s trước`)
  if (s.replay_data_until_utc)
    parts.push(`dữ liệu đến ${vn(s.replay_data_until_utc)} (giờ VN, tua ${s.speeds_h_per_s.map(num).join("/")} giờ dữ liệu mỗi giây)`)
  for (const r of s.now_runs) {
    const id = r.node_id ?? "–"
    parts.push(
      r.data_until_utc
        ? `${id}: dữ liệu đến ${vn(r.data_until_utc)} (giờ VN), trễ ${(r.lag_h ?? 0).toFixed(0)} giờ so với hiện tại, theo giờ thật`
        : `${id}: chờ mốc mưa`,
    )
    if (r.waiting_rain) parts.push("chờ mưa mới")
  }
  parts.push(`làm mới lúc ${vnClock(s.server_now_utc)}`)
  return parts
}
