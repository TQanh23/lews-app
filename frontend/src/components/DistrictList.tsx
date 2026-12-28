import type { useAreaBulletin } from "@/api/hooks"
import { fmt } from "@/lib/format"
import { AREA } from "@/lib/labels"
import { vn } from "@/lib/time"
import { cn } from "@/lib/utils"
import { AreaBadge } from "./AreaCard"
import { Card, More } from "./Card"

/** Under 0.1 km2 is not "0,0" (TX Nghĩa Lộ, TP Yên Bái). */
const km2 = (x: number) => (x > 0 && x < 0.05 ? "< 0,1" : fmt(x, 1))
const day = (t: string) => vn(t).split(" ")[0]

/** The bulletin of the week: one line per former district, rain against the threshold; the chosen one opens and the map goes there. */
export function DistrictList({ area, chosen, onChoose }: { area: ReturnType<typeof useAreaBulletin>; chosen?: string; onChoose: (name?: string) => void }) {
  const { bulletin: b, kind, setKind, hasReplay, isPending, isError } = area
  const alerted = b?.districts.filter((d) => d.alert).length ?? 0
  const unknown = b?.districts.filter((d) => d.alert == null).length ?? 0
  return (
    <Card title={kind === "replay" ? AREA.titleReplay : AREA.title} aside={<AreaBadge />}>
      {!b ? (
        <p role="status" className="text-sm">{isPending ? "Đang tải…" : isError ? AREA.failed : AREA.empty}</p>
      ) : (
        <>
          <div>
            <p className="text-xl font-semibold">{alerted ? AREA.short.some(alerted, b.districts.length) : AREA.short.none}</p>
            <p className="text-sm">
              {!alerted && AREA.short.notSafe}
              {unknown > 0 && ` ${AREA.unknown(unknown)}`}
            </p>
            <p className="text-sm text-muted-foreground">{`${day(b.issued_utc)} đến ${day(b.until_utc)}`}</p>
          </div>
          {kind === "replay" && <p className="text-sm text-amber-900">{AREA.replayNote}</p>}
          {b.stale && <p className="text-sm text-amber-900">{AREA.stale(vn(b.made_wall))}</p>}
          <div>
            <p className="flex justify-between pb-1 text-xs text-muted-foreground">
              <span>Huyện cũ</span>
              <span>{`Mưa ${b.rain_window_h} giờ, ngưỡng ${fmt(b.r_mm, 0)} mm`}</span>
            </p>
            <ul className="-mx-2">
              {b.districts.map((d) => {
                const on = d.name === chosen
                return (
                  <li key={d.name}>
                    <button type="button" aria-expanded={on} onClick={() => onChoose(on ? undefined : d.name)} className={cn("flex w-full items-center gap-3 rounded-lg px-2 py-1.5 text-left text-sm", on ? "bg-muted" : "hover:bg-muted/60")}>
                      <span className={cn("w-28 shrink-0", d.alert && "font-semibold text-red-700")}>{d.name}</span>
                      <span aria-hidden="true" className="h-1.5 grow overflow-hidden rounded-full bg-neutral-200">
                        <span className={cn("block h-full", d.alert ? "bg-red-700" : "bg-neutral-500")} style={{ width: `${Math.min(100, (100 * (d.r72_max_mm ?? 0)) / b.r_mm)}%` }} />
                      </span>
                      <span className="w-20 shrink-0 text-right whitespace-nowrap tabular-nums">{d.r72_max_mm == null ? AREA.missing : `${fmt(d.r72_max_mm, 1)} mm`}</span>
                    </button>
                    {on && (
                      <p className="px-2 pt-1 pb-3 text-sm text-muted-foreground">
                        {`Cảnh báo tuần: ${d.alert ? AREA.yes : d.alert == null ? AREA.missing : AREA.no}.`}
                        {d.first_over_utc && ` Vượt ngưỡng từ ${vn(d.first_over_utc)}.`}
                        {` Vùng nhạy cảm cao rộng ${km2(d.high_km2)} km², trong đó ${km2(d.alert_km2)} km² có mưa vượt ngưỡng.`}
                      </p>
                    )}
                  </li>
                )
              })}
            </ul>
          </div>
        </>
      )}
      <More title="Cách tính và giới hạn">
        {b && <p>{AREA.rule(fmt(b.r_mm, 0), b.rain_window_h)}</p>}
        <p>{AREA.limits}</p>
        {hasReplay && (
          <label className="flex w-fit items-center gap-2">
            {AREA.choice}
            <select value={kind} onChange={(e) => setKind(e.target.value as typeof kind)} className="rounded-lg border bg-background px-2.5 py-1.5 text-foreground">
              <option value="now">{AREA.now}</option>
              <option value="replay">{AREA.replay}</option>
            </select>
          </label>
        )}
      </More>
    </Card>
  )
}
