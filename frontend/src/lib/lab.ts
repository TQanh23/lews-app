import type { LabAlert, LabSession, LabSessionDetail } from "@/api/lab"
import { fmt } from "./format"
import { LAB } from "./labels"
import { vn, vnClock } from "./time"

export const sourceText = (s: LabSession) =>
  s.transmission === "RADIO" ? LAB.radio : `${LAB.replay} ${vn(s.first_ts_utc).split(" ")[0]}`

/** A finished replay is not a lost connection. */
export const labState = (s: LabSessionDetail) =>
  s.transmission === "SIMULATED_REPLAY" && s.state === "OFFLINE" ? LAB.states.REPLAYED : LAB.states[s.state]

/** m17_8: the level of the newest packet, or the state alone once no packet arrives: an old level is not the current one. */
export function labNow(s: LabSessionDetail): { color: string; label: string; note: string; state?: string } {
  const level = LAB.levels[s.level[s.level.length - 1]]
  const state = labState(s)
  return s.state === "OFFLINE"
    ? { color: state.color, label: state.label, note: LAB.lastLevel(level.name) }
    : { color: level.color, label: level.name, note: level.meaning, state: state.label }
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
