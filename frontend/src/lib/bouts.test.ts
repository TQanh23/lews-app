import { expect, it } from "vitest"
import type { Alert } from "@/api/client"
import { bouts } from "./bouts"

const alert = (event_id: string, ts_utc: string, level = "WARNING", node_id = "A", run_id = 1): Alert => ({
  event_id, ts_utc, level, node_id, run_id, prev_level: null, kind: "RAISE", status: "DRY_RUN", channel: null, text: null, detected_wall: ts_utc,
})
const rank = (l: string | null) => ["NORMAL", "WARNING", "DANGER"].indexOf(l ?? "")

it("joins alerts of one node and run up to 6 h apart and keeps every alert", () => {
  const out = bouts(
    [
      alert("1", "2017-08-01T00:00:00Z"),
      alert("2", "2017-08-01T06:00:00Z", "DANGER"), // exactly 6 h: same bout
      alert("3", "2017-08-01T12:10:00Z"), // 6 h 10 min: a new one
      alert("4", "2017-08-01T06:10:00Z", "WARNING", "B"),
      alert("5", "2017-08-01T12:20:00Z", "WARNING", "A", 2),
    ],
    rank,
  )
  expect(out.map((b) => [b.node_id, b.level, b.items.map((a) => a.event_id).join("")])).toEqual([
    ["A", "WARNING", "5"], ["A", "WARNING", "3"], ["B", "WARNING", "4"], ["A", "DANGER", "21"],
  ])
  expect(out[3]).toMatchObject({ from: "2017-08-01T00:00:00Z", to: "2017-08-01T06:00:00Z" })
})
