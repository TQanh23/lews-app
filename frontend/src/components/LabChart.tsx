import { useMemo } from "react"
import { Line, LineChart, ReferenceArea, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts"
import type { LabSessionDetail } from "@/api/lab"
import { fmt } from "@/lib/format"
import { PROVENANCE_VI } from "@/lib/labels"
import { parseUtc, vnClock } from "@/lib/time"

const ms = (t: string) => parseUtc(t).getTime()
const clock = (t: unknown) => (typeof t === "number" ? vnClock(new Date(t).toISOString()) : "")

const PLOTS = [
  { key: "tilt", title: "Độ nghiêng (°)", color: "#7F3B08", digits: 2, height: 180 },
  { key: "moisture", title: "Độ ẩm tương đối (%)", color: "#2166AC", digits: 1, height: 140 },
  { key: "rms", title: "Độ rung (g)", color: "#542788", digits: 4, height: 140 },
] as const

/** Three plots on one Vietnam-time axis; the tilt plot shades the runs of fast movement. */
export function LabChart({ s }: { s: LabSessionDetail }) {
  const rows = useMemo(
    () => s.ts_utc.map((t, i) => ({ t: ms(t), tilt: s.tilt_deg[i], moisture: s.moisture_pct[i], rms: s.dynamic_rms_g[i] })),
    [s],
  )
  return (
    <div className="flex flex-col gap-2">
      {PLOTS.map((p, i) => (
        <div key={p.key}>
          <div className="text-xs font-medium" title={s.provenance}>{`${p.title} · ${PROVENANCE_VI[s.provenance] ?? s.provenance}`}</div>
          <ResponsiveContainer width="100%" height={p.height}>
            <LineChart data={rows} syncId="lab" margin={{ top: 4, right: 8, bottom: 0, left: 0 }}>
              <XAxis
                dataKey="t"
                type="number"
                scale="time"
                domain={["dataMin", "dataMax"]}
                tickFormatter={clock}
                tick={{ fontSize: 11 }}
                hide={i < PLOTS.length - 1}
              />
              <YAxis width={52} tick={{ fontSize: 11 }} domain={["auto", "auto"]} tickFormatter={(v: number) => fmt(v, p.digits === 4 ? 3 : 1)} />
              <Tooltip labelFormatter={clock} formatter={(v) => (typeof v === "number" ? fmt(v, p.digits) : "–")} />
              {p.key === "tilt" &&
                s.episodes.map((e) => (
                  // The stroke keeps a run of a single packet (zero width) visible.
                  <ReferenceArea
                    key={e.start_utc}
                    x1={ms(e.start_utc)}
                    x2={ms(e.end_utc)}
                    fill="#F4A582"
                    fillOpacity={0.4}
                    stroke="#F4A582"
                  />
                ))}
              <Line dataKey={p.key} name={p.title} stroke={p.color} dot={{ r: 1.5 }} isAnimationActive={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      ))}
    </div>
  )
}
