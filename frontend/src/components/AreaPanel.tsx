import type { useAreaBulletin } from "@/api/hooks"
import { fmt } from "@/lib/format"
import { AREA } from "@/lib/labels"
import { vn } from "@/lib/time"
import { cn } from "@/lib/utils"

/** A district can be alerted for less than 0.1 km2 of class High (TX Nghĩa Lộ, TP Yên Bái): not "0,0". */
const km2 = (x: number) => (x > 0 && x < 0.05 ? "< 0,1" : fmt(x, 1))
const day = (t: string) => vn(t).split(" ")[0]

/** m17_5: the area alert of the week (LSA class High x forecast rain), apart from the sensor alerts. */
export function AreaPanel({ area }: { area: ReturnType<typeof useAreaBulletin> }) {
  const { bulletin: b, kind, setKind, hasReplay, isPending, isError } = area
  const alerted = b?.districts.filter((d) => d.alert) ?? []
  const unknown = b?.districts.filter((d) => d.alert == null).length ?? 0
  return (
    <div className="flex flex-col gap-2 text-sm">
      {hasReplay && (
        <label className="flex w-fit items-center gap-2">
          <span className="font-medium">{AREA.choice}</span>
          <select
            value={kind}
            onChange={(e) => setKind(e.target.value as typeof kind)}
            className="rounded-md border bg-background px-2.5 py-1.5"
          >
            <option value="now">{AREA.now}</option>
            <option value="replay">{AREA.replay}</option>
          </select>
        </label>
      )}
      {!b ? (
        <p role="status" className="rounded-md border border-amber-300 bg-amber-50 px-4 py-3 text-amber-900">
          {isPending ? "Đang tải…" : isError ? AREA.failed : AREA.empty}
        </p>
      ) : (
        <>
          <p>
            {`${day(b.issued_utc)} đến ${day(b.until_utc)}: `}
            <strong>
              {alerted.length ? AREA.some(alerted.length, b.districts.length) : AREA.none(fmt(b.r_mm, 0), b.rain_window_h)}
            </strong>
            {unknown > 0 && ` ${AREA.unknown(unknown)}`}
          </p>
          {kind === "replay" && <p className="rounded-md bg-muted px-3 py-2 text-xs">{AREA.replayNote}</p>}
          {b.stale && (
            <p className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900">
              {AREA.stale(vn(b.made_wall))}
            </p>
          )}
          <div className="overflow-x-auto">
            <table aria-label={AREA.title} className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b text-xs text-muted-foreground">
                  {AREA.columns(b.rain_window_h).map((c) => (
                    <th key={c} className="py-2 pr-3 font-medium">{c}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {b.districts.map((d) => (
                  <tr key={d.name} className={cn("border-b", !d.alert && "text-muted-foreground")}>
                    <td className={cn("py-1.5 pr-3", d.alert && "font-medium")}>{d.name}</td>
                    <td className={cn("py-1.5 pr-3", d.alert && "font-medium text-red-700")}>
                      {d.alert ? AREA.yes : d.alert == null ? AREA.missing : AREA.no}
                    </td>
                    <td className="py-1.5 pr-3">{fmt(d.r72_max_mm, 1)}</td>
                    <td className="py-1.5 pr-3">{vn(d.first_over_utc)}</td>
                    <td className="py-1.5">{`${km2(d.alert_km2)} / ${km2(d.high_km2)}`}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-xs text-muted-foreground">{AREA.rule(fmt(b.r_mm, 0), b.rain_window_h)}</p>
        </>
      )}
      <p className="text-xs text-muted-foreground">{AREA.limits}</p>
    </div>
  )
}

export function AreaHeading() {
  return (
    <h2 className="flex flex-wrap items-center gap-2 text-lg font-semibold">
      {AREA.title}
      <span className="rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-900">
        {AREA.badge}
      </span>
    </h2>
  )
}
