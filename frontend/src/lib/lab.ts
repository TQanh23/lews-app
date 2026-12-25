import type { LabSession, LabSessionDetail } from "@/api/lab"
import { LAB } from "./labels"
import { vn } from "./time"

export const sourceText = (s: LabSession) =>
  s.transmission === "RADIO" ? LAB.radio : `${LAB.replay} ${vn(s.first_ts_utc).split(" ")[0]}`

/** A finished replay is not a lost connection. */
export const labState = (s: LabSessionDetail) =>
  s.transmission === "SIMULATED_REPLAY" && s.state === "OFFLINE" ? LAB.states.REPLAYED : LAB.states[s.state]
