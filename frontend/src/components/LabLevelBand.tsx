import type { LabLevel, LabSessionDetail } from "@/api/lab"
import { LAB } from "@/lib/labels"
import { parseUtc, vnClock } from "@/lib/time"
import { Swatches } from "./Swatches"

const LEVELS: LabLevel[] = ["NORMAL", "WARNING", "CRITICAL"]
const PACKET_MS = 10_000

/** m17_8: the level of each packet on the time axis of LabChart (its margins: 44 px left, 8 px right); a lost packet is a gap. */
export function LabLevelBand({ s }: { s: LabSessionDetail }) {
  const t = s.ts_utc.map((x) => parseUtc(x).getTime())
  const range = Math.max(t[t.length - 1] - t[0], PACKET_MS)
  const pct = (ms: number) => `${(100 * ms) / range}%`
  return (
    <div className="flex flex-col gap-2">
      <span className="text-sm font-medium">{LAB.levelBand}</span>
      <div role="img" aria-label={LAB.levelBand} className="relative mr-2 ml-11 h-6 overflow-hidden rounded-md bg-muted">
        {s.level.map((x, i) => (
          <span
            key={s.ts_utc[i]}
            className="absolute inset-y-0"
            style={{ left: pct(t[i] - t[0] - PACKET_MS), width: pct(PACKET_MS), background: LAB.levels[x].color }}
            title={`${vnClock(s.ts_utc[i])} · ${LAB.levels[x].name}`}
          />
        ))}
      </div>
      <Swatches items={LEVELS.map((x) => [LAB.levels[x].color, `${LAB.levels[x].name}: ${s.level.filter((y) => y === x).length} lần đo`])} />
    </div>
  )
}
