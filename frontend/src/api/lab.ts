// m17_2: the lab node service (lews.lab, port 8700), apart from the operator API: types.ts is generated from
// openapi.json of lews.api and does not know it. Same origin: Vite (dev) and nginx proxy /lab-api.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import axios from "axios"

export interface LabSession {
  session_id: number
  source: string
  transmission: "RADIO" | "SIMULATED_REPLAY"
  provenance: string
  node_id: string
  owner: string
  boot_count: number | null
  n_packets: number
  first_ts_utc: string
  last_ts_utc: string
  last_ingested_at: string
}
export type LabLevel = "NORMAL" | "WARNING" | "CRITICAL"
export interface LabSessionDetail extends LabSession {
  state: "OFFLINE" | "NO_REFERENCE" | "MOVING" | "STILL"
  n_lost: number
  moisture_status: string
  moisture_mismatch: boolean
  episodes: { packet_seq: number; start_utc: string; end_utc: string; max_change_deg: number }[]
  ts_utc: string[]
  packet_seq: number[]
  moisture_pct: number[]
  soil_adc: number[]
  tilt_deg: number[]
  tilt_change: (number | null)[]
  dynamic_rms_g: number[]
  /** m17_8: of this node only, not the levels of the simulated nodes nor the class of AI2. */
  level: LabLevel[]
  /** m17_7: one value per packet, null for a packet stored before the forecast existed or with `forecast: rule`. */
  forecast: {
    mode: "ai" | "rule"
    tau: number
    p: (number | null)[]
    p_critical: (number | null)[]
    /** Could the newest packet be Critical at all? */
    critical_available: boolean
    source: ("AI" | "RULE" | null)[]
    reason: (string | null)[]
    rule_only: number[]
  }
}
/** m17_3: raised by the forecast or by the tilt rule (`trigger`), held until somebody acknowledges it. */
export interface LabAlert {
  alert_id: number
  session_id: number
  node_id: string
  mode: "LIVE" | "REPLAY"
  packet_seq: number
  change_deg: number
  message_status: LabMessage
  ts_utc: string
  raised_at: string
  acked_at: string | null
  trigger: "AI" | "RULE"
  p: number | null
  /** m17_8: the highest level it reached; the critical_* fields are null until it is CRITICAL. */
  level: "WARNING" | "CRITICAL"
  critical_packet_seq: number | null
  critical_p: number | null
  critical_ts_utc: string | null
  critical_at: string | null
  critical_message_status: LabMessage | null
}
export type LabMessage = "OFF" | "PENDING" | "DRY_RUN" | "SENT" | "FAILED" | "INTERRUPTED"

/** m17_6: AI2 of Anh Nhật, one class per packet. No alert reads the class; the forecast reads the probabilities. */
export type LabAi2 =
  | { status: "OFF" }
  | { status: "OK"; ts_utc: string[]; label: Ai2Class[]; proba: Record<Ai2Class, number[]>; in_domain: boolean[] }
export type Ai2Class = "Normal" | "Warning" | "Critical"

const labApi = axios.create({ baseURL: "/lab-api", timeout: 10_000 })
// networkMode: the service may run on this machine, so a laptop without a network must still ask it.
const live = { refetchInterval: 2_000, refetchIntervalInBackground: false, retry: 1, networkMode: "always" } as const

export const useLabSessions = () =>
  useQuery({ queryKey: ["lab", "sessions"], queryFn: () => labApi.get<LabSession[]>("/sessions").then((r) => r.data), ...live })
export const useLabSession = (id: number | undefined) =>
  useQuery({
    queryKey: ["lab", "session", id],
    queryFn: () => labApi.get<LabSessionDetail>(`/sessions/${id}`).then((r) => r.data),
    enabled: id != null,
    ...live,
  })

export const useLabAi2 = (id: number) =>
  useQuery({
    queryKey: ["lab", "ai2", id],
    queryFn: () => labApi.get<LabAi2>(`/sessions/${id}/ai2`).then((r) => r.data),
    ...live,
  })

// shortcut: Chrome may slow a tab hidden for more than 5 min to one request a minute; a Web Worker timer if that matters.
export const useLabAlerts = () =>
  useQuery({
    queryKey: ["lab", "alerts"],
    queryFn: () => labApi.get<LabAlert[]>("/alerts").then((r) => r.data),
    ...live,
    refetchIntervalInBackground: true, // the sound must start in a hidden tab too
  })
export function useAckAlert() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (id: number) => labApi.post(`/alerts/${id}/ack`),
    networkMode: "always",
    onSuccess: () => client.invalidateQueries({ queryKey: ["lab", "alerts"] }),
  })
}
