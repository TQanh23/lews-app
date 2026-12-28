import type { Alert } from "@/api/client"
import { parseUtc } from "./time"

/** Same gap as `episodes` of the detectors (6 h). Display only: the alerts themselves are not changed. */
export const BOUT_GAP_H = 6

export interface Bout {
  key: string
  node_id: string | null
  level: string | null
  from: string
  to: string
  /** newest first */
  items: Alert[]
}

/** Alerts of one node and run with gaps of at most 6 h make one bout; newest bout first. */
export function bouts(items: Alert[], rank: (level: string | null) => number): Bout[] {
  const open = new Map<string, Bout>()
  const out: Bout[] = []
  for (const a of [...items].sort((x, y) => y.ts_utc.localeCompare(x.ts_utc))) {
    const k = `${a.node_id}|${a.run_id}`
    const b = open.get(k)
    if (b && parseUtc(b.from).getTime() - parseUtc(a.ts_utc).getTime() <= BOUT_GAP_H * 3_600_000) {
      b.items.push(a)
      b.from = a.ts_utc
      if (rank(a.level) > rank(b.level)) b.level = a.level
    } else {
      const n = { key: `${k}|${a.event_id}`, node_id: a.node_id, level: a.level, from: a.ts_utc, to: a.ts_utc, items: [a] }
      open.set(k, n)
      out.push(n)
    }
  }
  return out
}
