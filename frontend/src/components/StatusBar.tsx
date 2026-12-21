import { isAxiosError } from "axios"
import { useStatus } from "@/api/hooks"
import { STATUS } from "@/lib/labels"
import { statusParts } from "@/lib/status"

export function StatusBar() {
  const { data, error, isPending } = useStatus()
  let state: keyof typeof STATUS = "DOWN"
  let detail: string
  if (error) {
    // The API answers 503 when it cannot read the database; anything else means the API itself is unreachable.
    detail = isAxiosError(error) && error.response?.status === 503
      ? "không đọc được cơ sở dữ liệu"
      : "không kết nối được API"
  } else if (isPending || !data) {
    detail = "đang tải…"
  } else {
    state = data.state
    detail = statusParts(data).join(" · ")
  }
  const { color, label } = STATUS[state]
  return (
    <div role="status" aria-live="polite" className="flex items-center gap-2.5 rounded-md border px-3 py-1.5 text-sm">
      <span
        aria-hidden="true"
        className={`inline-block size-3 shrink-0 rounded-full ${state === "LIVE" && !isPending ? "lews-pulse" : ""}`}
        style={{ background: color }}
      />
      <b>{isPending ? "…" : label}</b>
      <span className="text-muted-foreground">{detail}</span>
    </div>
  )
}
