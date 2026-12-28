import { useMemo } from "react"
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
import { PROVENANCE_VI } from "@/lib/labels"
import { parseUtc, vnShort } from "@/lib/time"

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

export function NodeChart({ s, levels }: { s: States; levels: Record<string, LevelInfo> }) {
  const { rows, runs, lastT } = useMemo(() => {
    const r = s.ts_utc.map((ts, i) => ({
      t: parseUtc(ts).getTime(),
      v60: s.value_60[i],
      wsr60: s.wsr_alarm[i] ? s.value_60[i] : null,
      rain: s.rain_10min[i],
      r72: s.rain_72h[i],
      tilt: s.value_tilt[i],
    }))
    return {
      rows: r,
      runs: levelRuns(
        r.map((x) => x.t),
        s.level,
      ),
      lastT: r.length ? r[r.length - 1].t : undefined,
    }
  }, [s])

  const prov = s.rain_provenance ?? "–"
  const rain = PROVENANCE_VI[prov] ?? prov
  const sim = PROVENANCE_VI.SIMULATED_SENSOR

  return (
    <div className="flex flex-col gap-2">
      <div>
        <div className="text-xs font-medium" title="SIMULATED_SENSOR">{`Độ ẩm đất ở 60 cm (%), chấm tím: luật ẩm và mưa đang báo · ${sim}`}</div>
        <ResponsiveContainer width="100%" height={170}>
          <LineChart data={rows} syncId="node" margin={{ top: 4, right: 8, bottom: 0, left: 0 }}>
            <XAxis {...xAxisProps} hide />
            <YAxis width={44} tick={{ fontSize: 11 }} />
            <Tooltip labelFormatter={fmtLabel} formatter={fmtTip} />
            <Line dataKey="v60" name="60 cm" stroke="#2166AC" dot={false} isAnimationActive={false} />
            <Line
             
              dataKey="wsr60"
              name="Luật ẩm và mưa báo"
              stroke="none"
              dot={{ r: 2, fill: "#542788", stroke: "#542788" }}
              connectNulls={false}
              isAnimationActive={false}
            />
            {lastT != null && <ReferenceLine x={lastT} stroke="#333" strokeDasharray="2 2" />}
          </LineChart>
        </ResponsiveContainer>
      </div>

      <div>
        <div className="text-xs font-medium" title={prov}>{`Mưa mỗi 10 phút (mm) · ${rain}`}</div>
        <ResponsiveContainer width="100%" height={90}>
          <BarChart data={rows} syncId="node" barCategoryGap={0} margin={{ top: 4, right: 8, bottom: 0, left: 0 }}>
            <XAxis {...xAxisProps} hide />
            <YAxis width={44} tick={{ fontSize: 11 }} />
            <Tooltip labelFormatter={fmtLabel} formatter={fmtTip} />
            <Bar dataKey="rain" name="Mưa 10 phút" fill="#4393C3" isAnimationActive={false} />
            {lastT != null && <ReferenceLine x={lastT} stroke="#333" strokeDasharray="2 2" />}
          </BarChart>
        </ResponsiveContainer>
      </div>

      <div>
        <div className="text-xs font-medium" title={prov}>{`Mưa cộng 72 giờ (mm), vạch đỏ: ngưỡng 80 mm · ${rain}`}</div>
        <ResponsiveContainer width="100%" height={90}>
          <LineChart data={rows} syncId="node" margin={{ top: 4, right: 8, bottom: 0, left: 0 }}>
            <XAxis {...xAxisProps} hide />
            <YAxis width={44} tick={{ fontSize: 11 }} />
            <Tooltip labelFormatter={fmtLabel} formatter={fmtTip} />
            <ReferenceLine y={80} stroke="#B2182B" strokeDasharray="4 4" />
            <Line dataKey="r72" name="Mưa 72 giờ" stroke="#053061" dot={false} isAnimationActive={false} />
            {lastT != null && <ReferenceLine x={lastT} stroke="#333" strokeDasharray="2 2" />}
          </LineChart>
        </ResponsiveContainer>
      </div>

      <div>
        <div className="text-xs font-medium" title="SIMULATED_SENSOR">{`Độ nghiêng (°) · ${sim}`}</div>
        <ResponsiveContainer width="100%" height={90}>
          <LineChart data={rows} syncId="node" margin={{ top: 4, right: 8, bottom: 0, left: 0 }}>
            <XAxis {...xAxisProps} hide />
            <YAxis width={44} tick={{ fontSize: 11 }} />
            <Tooltip labelFormatter={fmtLabel} formatter={fmtTip} />
            <Line dataKey="tilt" name="Nghiêng" stroke="#7F3B08" dot={false} isAnimationActive={false} />
            {lastT != null && <ReferenceLine x={lastT} stroke="#333" strokeDasharray="2 2" />}
          </LineChart>
        </ResponsiveContainer>
      </div>

      <div>
        <div className="text-xs font-medium">Mức của nút</div>
        <ResponsiveContainer width="100%" height={50}>
          <LineChart data={rows} syncId="node" margin={{ top: 2, right: 8, bottom: 0, left: 0 }}>
            <XAxis {...xAxisProps} tickFormatter={vnShort} tick={{ fontSize: 11 }} />
            <YAxis width={44} domain={[0, 1]} tick={false} axisLine={false} tickLine={false} />
            <Tooltip labelFormatter={fmtLabel} formatter={fmtTip} />
            <Line
              dataKey={() => 0.5}
              stroke="none"
              dot={false}
              activeDot={false}
              isAnimationActive={false}
              tooltipType="none"
            />
            {runs.map((r) => (
              <ReferenceArea
                key={r.x1}
                x1={r.x1}
                x2={r.x2}
                y1={0}
                y2={1}
                ifOverflow="hidden"
                fill={levels[r.level]?.color ?? "#FFFFFF"}
                fillOpacity={1}
                stroke="none"
              />
            ))}
            {lastT != null && <ReferenceLine x={lastT} stroke="#333" strokeDasharray="2 2" />}
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  )
}
