import type { LabAlert, LabLevel, LabSession, LabSessionDetail } from "@/api/lab"
import { fmt } from "./format"
import { LAB } from "./labels"
import { vn, vnClock } from "./time"

export const sourceText = (s: LabSession) =>
  s.transmission === "RADIO" ? LAB.radio : `${LAB.replay} ${vn(s.first_ts_utc).split(" ")[0]}`

/** A finished replay is not a lost connection. */
export const labState = (s: LabSessionDetail) =>
  s.transmission === "SIMULATED_REPLAY" && s.state === "OFFLINE" ? LAB.states.REPLAYED : LAB.states[s.state]

/** m17_8: the level of the newest packet, or the state alone once no packet arrives: an old level is not the current one. */
export function labNow(s: LabSessionDetail): { color: string; label: string; note: string; state?: string; past?: string } {
  const last = s.level[s.level.length - 1]
  const level = LAB.levels[last]
  const state = labState(s)
  const past = higherBefore(s)
  if (s.state === "OFFLINE") return { color: state.color, label: state.label, note: LAB.lastLevel(level.name), past }
  const but = last !== "NORMAL" ? undefined : s.state === "MOVING" ? LAB.normalBut.moving : past && LAB.normalBut.past
  return { color: but ? LAB.normalBut.color : level.color, label: level.name, note: but ?? level.meaning, state: state.label, past }
}

const ORDER: LabLevel[] = ["NORMAL", "WARNING", "CRITICAL"]

/** The highest level of the session and when it was first reached, when the newest packet is below it: after a slide the
 *  soil lies still and the level goes back to Normal. Acknowledging the alert does not remove this. */
function higherBefore({ level, ts_utc }: LabSessionDetail): string | undefined {
  const top = ORDER[Math.max(...level.map((x) => ORDER.indexOf(x)))]
  return top === level[level.length - 1] ? undefined : LAB.past(LAB.levels[top].name, vnClock(ts_utc[level.indexOf(top)]))
}

/** Why the newest packet could not be Critical, or null when it could. */
export function noCritical({ forecast: f }: LabSessionDetail): string | null {
  if (f.critical_available) return null
  const last = f.source.length - 1
  if (f.p[last] != null) return `${LAB.noCritical.file}.`
  const why = f.mode === "rule" ? LAB.noCritical.off : f.source[last] ? (LAB.forecast.reasons[f.reason[last] ?? ""] ?? LAB.forecast.reasons.GAP) : LAB.forecast.before
  return `${LAB.noCritical.rule}: ${why}.`
}

const straight = (a: LabAlert) => a.level === "CRITICAL" && a.critical_packet_seq === a.packet_seq

export function alertText(a: LabAlert): string {
  const at = vnClock(a.ts_utc), replay = a.mode === "REPLAY"
  if (straight(a)) return LAB.alertCritical(at, replay)
  const raised = a.trigger === "AI" ? LAB.alertAi(at, replay) : LAB.alert(fmt(a.change_deg, 2), at, replay)
  return raised + (a.critical_ts_utc ? LAB.reached(vnClock(a.critical_ts_utc)) : "")
}

/** One message when it was raised, one when it reached Critical; an alert raised at Critical has the second only. */
export function messageText(a: LabAlert): string {
  const critical = a.critical_message_status && LAB.messages[a.critical_message_status]
  if (!critical || straight(a)) return critical || LAB.messages[a.message_status]
  return `${LAB.messages[a.message_status]}, Critical: ${critical}`
}
