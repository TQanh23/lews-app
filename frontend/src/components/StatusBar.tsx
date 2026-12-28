import { isAxiosError } from "axios"
import { useStatus } from "@/api/hooks"
import { API_DOWN, STATUS } from "@/lib/labels"
import { statusParts } from "@/lib/status"
import { vnClock } from "@/lib/time"

export function StatusBar() {
  const { data, error, isPending, dataUpdatedAt } = useStatus()
  let state: keyof typeof STATUS = "DOWN"
  let detail: string
  let apiDown = false
  if (error) {
    // The API answers 503 when it cannot read the database; anything else means the API itself is unreachable.
    apiDown = !(isAxiosError(error) && error.response?.status === 503)
    detail = !apiDown
      ? "không đọc được dữ liệu"
      : dataUpdatedAt
        ? `dữ liệu hiển thị từ ${vnClock(new Date(dataUpdatedAt).toISOString())}`
        : "chưa có dữ liệu"
  } else if (isPending || !data) {
    detail = "đang tải…"
  } else {
    state = data.state
    detail = statusParts(data).join(" · ")
  }
  const { color, label } = apiDown ? API_DOWN : STATUS[state]
  return (
    <div role="status" aria-live="polite" title={data ? `Trang làm mới lúc ${vnClock(data.server_now_utc)}` : undefined} className="flex flex-wrap items-center gap-x-2 text-sm">
      <span
        aria-hidden="true"
        className={`inline-block size-2.5 shrink-0 rounded-full ${state === "LIVE" && !isPending ? "lews-pulse" : ""}`}
        style={{ background: color }}
      />
      <b className="font-medium">{isPending ? "…" : label}</b>
      <span className="opacity-75">{detail}</span>
    </div>
  )
}
