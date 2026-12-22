// m17_2: the lab node service (lews.lab, port 8700), apart from the operator API: types.ts is generated from
// openapi.json of lews.api and does not know it. Same origin: Vite (dev) and nginx proxy /lab-api.
import { useQuery } from "@tanstack/react-query"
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
export interface LabSessionDetail extends LabSession {
  state: "OFFLINE" | "NO_REFERENCE" | "MOVING" | "STILL"
  n_lost: number
  moisture_status: string
  moisture_mismatch: boolean
  episodes: { packet_seq: number; start_utc: string; end_utc: string; max_change_deg: number }[]
  ts_utc: string[]
  moisture_pct: number[]
  soil_adc: number[]
  tilt_deg: number[]
  tilt_change: (number | null)[]
  dynamic_rms_g: number[]
}

const labApi = axios.create({ baseURL: "/lab-api", timeout: 10_000 })
const live = { refetchInterval: 2_000, refetchIntervalInBackground: false, retry: 1 } as const

export const useLabSessions = () =>
  useQuery({ queryKey: ["lab", "sessions"], queryFn: () => labApi.get<LabSession[]>("/sessions").then((r) => r.data), ...live })
export const useLabSession = (id: number | undefined) =>
  useQuery({
    queryKey: ["lab", "session", id],
    queryFn: () => labApi.get<LabSessionDetail>(`/sessions/${id}`).then((r) => r.data),
    enabled: id != null,
    ...live,
  })
