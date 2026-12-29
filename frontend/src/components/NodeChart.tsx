import { useMemo, type ReactNode } from "react"
import {
  Bar,
  BarChart,
  Line,
  LineChart,
  ReferenceArea,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts"
import type { LevelInfo, States } from "@/api/client"
import { fmt } from "@/lib/format"
import { FORECAST, PROVENANCE_VI } from "@/lib/labels"
import { parseUtc, vnShort } from "@/lib/time"
import { More } from "./Card"
import { Swatches } from "./Swatches"

export function levelRuns(ts: number[], level: string[]): { x1: number; x2: number; level: string }[] {
  const n = Math.min(ts.length, level.length)
  if (n === 0) return []
  const out: { x1: number; x2: number; level: string }[] = []
  let start = 0
  for (let i = 1; i < n; i++) {
    if (level[i] !== level[start]) {
      out.push({ x1: ts[start], x2: ts[i], level: level[start] })
      start = i
    }
  }
  out.push({ x1: ts[start], x2: ts[n - 1] + 600_000, level: level[start] })
  return out
}

const fmtTip = (v: unknown) => (typeof v === "number" ? fmt(v, 1) : String(v ?? "–"))
const fmtLabel = (l: unknown) => (typeof l === "number" ? vnShort(l) : String(l ?? ""))
const xAxisProps = { dataKey: "t", type: "number" as const, scale: "time" as const, domain: ["dataMin", "dataMax"] as const }

const MARGIN = { top: 6, right: 8, bottom: 6, left: 0 }
const TICK = { fontSize: 12, fill: "#737373" }
const yAxisProps = { width: 36, tickFormatter: (v: number) => v.toLocaleString("vi-VN"), tickCount: 3, tick: TICK, axisLine: false, tickLine: false }
const DAY = 86_400_000
const VN = 7 * 3_600_000
const dayLabel = (t: number) => vnShort(t).slice(0, 5)

function Plot({ title, code, note, children }: { title: string; code?: string; note?: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 text-sm" title={code}>
        <span className="font-medium">{title}</span>
        {note && <span className="text-xs text-muted-foreground">{note}</span>}
      </div>
      {children}
    </div>
  )
}

export function NodeChart({ s, levels, tau }: { s: States; levels: Record<string, LevelInfo>; tau?: number }) {
  const { rows, runs, bands, lastT, days } = useMemo(() => {
    const r = s.ts_utc.map((ts, i) => ({
      t: parseUtc(ts).getTime(),
      v60: s.value_60[i],
      wsr60: s.wsr_alarm[i] ? s.value_60[i] : null,
      rain: s.rain_10min[i],
      r72: s.rain_72h[i],
      tilt: s.value_tilt[i],
      score: s.ai_p[i] != null && tau ? s.ai_p[i]! / tau : null,
    }))
    const days: number[] = []
    if (r.length)
      for (let t = Math.ceil((r[0].t + VN) / DAY) * DAY - VN; t <= r[r.length - 1].t; t += DAY) days.push(t) // midnights in Vietnam
    // m17_7: when the AI and the rule are on, one row each; empty for a node that never uses the AI
    const t = r.map((x) => x.t)
    const row = (code: string[], y: number) => levelRuns(t, code).filter((b) => b.level).map((b) => ({ ...b, y }))
    const usesAi = s.forecast_source.some((f) => f !== "WSR")
    return {
      days,
      rows: r,
      bands: usesAi
        ? [
            ...row(s.forecast_source.map((f, i) => (f !== "AI" ? "off" : s.ai_alarm[i] ? "ai" : "")), 1),
            ...row(s.wsr_alarm.map((on) => (on ? "rule" : "")), 0),
          ]
        : null,
      runs: levelRuns(
        r.map((x) => x.t),
        s.level,
      ),
      lastT: r.length ? r[r.length - 1].t : undefined,
    }
  }, [s, tau])

  const prov = s.rain_provenance ?? "–"
  const rain = PROVENANCE_VI[prov] ?? prov
  const last = lastT != null && <ReferenceLine x={lastT} stroke="#999" strokeDasharray="2 2" />
  const line = (key: "r72" | "tilt" | "score", name: string, color: string, extra?: ReactNode) => (
    <ResponsiveContainer width="100%" height={110}>
      <LineChart data={rows} syncId="node" margin={MARGIN}>
        <XAxis {...xAxisProps} hide />
        <YAxis {...yAxisProps} />
        <Tooltip labelFormatter={fmtLabel} formatter={fmtTip} />
        {extra}
        <Line dataKey={key} name={name} stroke={color} strokeWidth={1.5} dot={false} isAnimationActive={false} />
        {last}
      </LineChart>
    </ResponsiveContainer>
  )

  return (
    <div className="flex flex-col gap-5">
      <Plot title="Mức của nút">
        <ResponsiveContainer width="100%" height={56}>
          <LineChart data={rows} syncId="node" margin={MARGIN}>
            <XAxis {...xAxisProps} ticks={days} tickFormatter={dayLabel} interval="preserveStartEnd" minTickGap={24} tick={TICK} tickLine={false} axisLine={false} />
            <YAxis width={36} domain={[0, 1]} tick={false} axisLine={false} tickLine={false} />
            <Line dataKey={() => 0.5} stroke="none" dot={false} activeDot={false} isAnimationActive={false} tooltipType="none" />
            {runs.map((r) => (
              <ReferenceArea key={r.x1} x1={r.x1} x2={r.x2} y1={0} y2={1} ifOverflow="hidden" fill={levels[r.level]?.color ?? "#FFFFFF"} fillOpacity={1} stroke="none" />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </Plot>

      {bands && (
        <>
          <Plot title={FORECAST.score} note={FORECAST.scoreNote}>
            {line("score", FORECAST.score, FORECAST.colors.ai, <ReferenceLine y={1} stroke="#B2182B" strokeDasharray="4 4" ifOverflow="extendDomain" />)}
          </Plot>
          <Plot title={FORECAST.band}>
            <Swatches items={(["ai", "rule", "off"] as const).map((k) => [FORECAST.colors[k], FORECAST.legend[k]])} />
            <ResponsiveContainer width="100%" height={56}>
              <LineChart data={rows} syncId="node" margin={MARGIN}>
                <XAxis {...xAxisProps} hide />
                <YAxis width={36} domain={[0, 2]} ticks={[0.5, 1.5]} interval={0} tickFormatter={(v: number) => (v > 1 ? "AI" : "Luật")} tick={TICK} axisLine={false} tickLine={false} />
                <Line dataKey={() => 1} stroke="none" dot={false} activeDot={false} isAnimationActive={false} tooltipType="none" />
                {bands.map((b) => (
                  <ReferenceArea key={`${b.y}-${b.x1}`} x1={b.x1} x2={b.x2} y1={b.y + 0.1} y2={b.y + 0.9} ifOverflow="hidden" fill={FORECAST.colors[b.level as keyof typeof FORECAST.colors]} fillOpacity={1} stroke="none" />
                ))}
              </LineChart>
            </ResponsiveContainer>
          </Plot>
        </>
      )}

      <Plot title="Độ ẩm đất ở 60 cm (%)" code="SIMULATED_SENSOR" note={rows.some((r) => r.wsr60 != null) ? "chấm tím: luật ẩm và mưa đang báo" : undefined}>
        <ResponsiveContainer width="100%" height={150}>
          <LineChart data={rows} syncId="node" margin={MARGIN}>
            <XAxis {...xAxisProps} hide />
            <YAxis {...yAxisProps} />
            <Tooltip labelFormatter={fmtLabel} formatter={fmtTip} />
            <Line dataKey="v60" name="60 cm" stroke="#2166AC" strokeWidth={1.5} dot={false} isAnimationActive={false} />
            <Line dataKey="wsr60" name="Luật ẩm và mưa báo" stroke="none" dot={{ r: 2, fill: "#542788", stroke: "#542788" }} connectNulls={false} isAnimationActive={false} />
            {last}
          </LineChart>
        </ResponsiveContainer>
      </Plot>

      <Plot title="Mưa cộng 72 giờ (mm)" code={prov} note={`${rain}, vạch đỏ: ngưỡng 80 mm`}>
        {line("r72", "Mưa 72 giờ", "#053061", <ReferenceLine y={80} stroke="#B2182B" strokeDasharray="4 4" />)}
      </Plot>

      <Plot title="Độ nghiêng (°)" code="SIMULATED_SENSOR">
        {line("tilt", "Nghiêng", "#7F3B08")}
      </Plot>

      <More title="Xem thêm mưa mỗi 10 phút">
        <Plot title="Mưa mỗi 10 phút (mm)" code={prov}>
          <ResponsiveContainer width="100%" height={110}>
            <BarChart data={rows} syncId="node" barCategoryGap={0} margin={MARGIN}>
              <XAxis {...xAxisProps} hide />
              <YAxis {...yAxisProps} />
              <Tooltip labelFormatter={fmtLabel} formatter={fmtTip} />
              <Bar dataKey="rain" name="Mưa 10 phút" fill="#4393C3" isAnimationActive={false} />
            </BarChart>
          </ResponsiveContainer>
        </Plot>
      </More>
    </div>
  )
}
