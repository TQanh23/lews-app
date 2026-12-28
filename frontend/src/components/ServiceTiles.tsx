import { useStatus } from "@/api/hooks"
import { fmt } from "@/lib/format"

const SERVICES = [
  { name: "simulator", label: "Nhận số đo" },
  { name: "worker", label: "Xử lý và gửi tin" },
] as const

export function ServiceTiles() {
  const data = useStatus().data
  return (
    <div className="grid grid-cols-1 gap-2 text-sm sm:grid-cols-3">
      {SERVICES.map(({ name, label }) => {
        const s = data?.services.find((x) => x.service === name)
        const ok = s?.ok ?? false
        return (
          <div key={name} className="rounded-md border px-3 py-2">
            <div>
              <span aria-hidden="true">{ok ? "🟢" : "🔴"} </span>
              <strong>{label}</strong>
            </div>
            <div className="text-xs text-muted-foreground">
              {s?.updated_wall != null ? `hoạt động ${fmt(s.age_s, 0)} giây trước` : "chưa chạy"}
            </div>
          </div>
        )
      })}
      <div className="rounded-md border px-3 py-2">
        <div>
          <span aria-hidden="true">🗄️ </span>
          <strong>Lưu dữ liệu</strong>
        </div>
        <div className="text-xs text-muted-foreground" title={data?.db}>
          {data?.db ? "đang hoạt động" : "–"}
        </div>
      </div>
    </div>
  )
}
