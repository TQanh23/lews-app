import { useMemo } from "react"
import { Line, LineChart, ReferenceArea, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts"
import type { LabSessionDetail } from "@/api/lab"
import { fmt } from "@/lib/format"
import { FORECAST, LAB } from "@/lib/labels"
import { parseUtc, vnClock } from "@/lib/time"

const ms = (t: string) => parseUtc(t).getTime()
const clock = (t: unknown) => (typeof t === "number" ? vnClock(new Date(t).toISOString()) : "")

const PLOTS = [
  { key: "p", title: LAB.forecast.title, color: FORECAST.colors.ai, digits: 2, height: 130 },
  { key: "tilt", title: "Độ nghiêng (°)", color: "#7F3B08", digits: 2, height: 150 },
  { key: "moisture", title: "Độ ẩm tương đối (%)", color: "#2166AC", digits: 1, height: 110 },
  { key: "rms", title: "Độ rung (g)", color: "#542788", digits: 4, height: 110 },
] as const

/** Plots on one Vietnam-time axis; the tilt plot shades the runs of fast movement. m17_7: the forecast on top, with its
 *  threshold and the packets where only the tilt rule is on; a gap = the tilt rule decided that packet. */
export function LabChart({ s }: { s: LabSessionDetail }) {
  const rows = useMemo(
    () => s.ts_utc.map((t, i) => ({ t: ms(t), p: s.forecast.p[i], ruleOnly: s.forecast.rule_only.includes(s.packet_seq[i]) ? s.forecast.p[i] : null, tilt: s.tilt_deg[i], moisture: s.moisture_pct[i], rms: s.dynamic_rms_g[i] })),
    [s],
  )
  const plots = PLOTS.filter((p) => p.key !== "p" || s.forecast.p.some((x) => x != null))
  const notes: Record<string, string> = {
    p: `vạch đỏ: ngưỡng báo${s.forecast.rule_only.length ? `; ${LAB.forecast.ruleOnly}` : ""}`,
    tilt: s.episodes.length > 0 ? "vùng hồng: dịch chuyển nhanh" : "",
    moisture: "không phải độ ẩm thể tích",
  }
  return (
    <div className="flex flex-col gap-5">
      {plots.map((p, i) => (
        <div key={p.key}>
          <div className="mb-1 flex flex-wrap items-baseline justify-between gap-x-4 text-sm" title={s.provenance}>
            <span className="font-medium">{p.title}</span>
            <span className="text-xs text-muted-foreground">{notes[p.key]}</span>
          </div>
          <ResponsiveContainer width="100%" height={p.height}>
            <LineChart data={rows} syncId="lab" margin={{ top: 4, right: 8, bottom: 6, left: 0 }}>
              <XAxis
                dataKey="t"
                type="number"
                scale="time"
                domain={["dataMin", "dataMax"]}
                tickFormatter={clock}
                tick={{ fontSize: 12, fill: "#737373" }}
                minTickGap={60}
                hide={i < plots.length - 1}
              />
              <YAxis width={44} tickCount={p.key === "tilt" ? 5 : 3} axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: "#737373" }} domain={p.key === "p" ? [0, 1] : ["auto", "auto"]} tickFormatter={(v: number) => fmt(v, p.digits === 4 ? 3 : 1)} />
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
              {p.key === "p" && <ReferenceLine y={s.forecast.tau} stroke="#B2182B" strokeDasharray="4 4" />}
              {p.key === "p" && <Line dataKey="ruleOnly" name="Luật nghiêng đã báo" stroke="none" dot={{ r: 4, fill: FORECAST.colors.rule, stroke: "none" }} isAnimationActive={false} tooltipType="none" />}
              <Line dataKey={p.key} name={p.title} stroke={p.color} dot={{ r: 1.5 }} isAnimationActive={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      ))}
    </div>
  )
}
