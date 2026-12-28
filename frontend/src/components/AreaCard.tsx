import { Link } from "react-router"
import type { useAreaBulletin } from "@/api/hooks"
import { fmt } from "@/lib/format"
import { AREA } from "@/lib/labels"
import { vn } from "@/lib/time"
import { Card } from "./Card"

export function AreaBadge() {
  return <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-medium text-amber-900">{AREA.badge}</span>
}

/** The answer of the week in two lines; districts and rule are on Bản đồ. */
export function AreaCard({ area }: { area: ReturnType<typeof useAreaBulletin> }) {
  const { bulletin: b, isPending, isError } = area
  const alerted = b?.districts.filter((d) => d.alert) ?? []
  const unknown = b?.districts.filter((d) => d.alert == null).length ?? 0
  const top = b?.districts.filter((d) => d.r72_max_mm != null).sort((x, y) => y.r72_max_mm! - x.r72_max_mm!)[0]
  return (
    <Card title={AREA.title} aside={<AreaBadge />}>
      {!b ? (
        <p role="status" className="text-sm">{isPending ? "Đang tải…" : isError ? AREA.failed : AREA.empty}</p>
      ) : (
        <div className="flex flex-col gap-1">
          <p className="text-xl font-semibold">
            {alerted.length ? AREA.short.some(alerted.length, b.districts.length) : AREA.short.none}
          </p>
          <p className="text-sm">
            {alerted.length ? alerted.map((d) => d.name).join(", ") : AREA.short.notSafe}
            {unknown > 0 && ` ${AREA.unknown(unknown)}`}
          </p>
          {top && <p className="text-sm text-muted-foreground">{AREA.top(fmt(top.r72_max_mm, 1), b.rain_window_h, fmt(b.r_mm, 0))}</p>}
          {b.stale && <p className="text-sm text-amber-900">{AREA.stale(vn(b.made_wall))}</p>}
        </div>
      )}
      <Link to="/ban-do" className="w-fit text-sm font-medium underline underline-offset-4">Xem từng huyện</Link>
    </Card>
  )
}
