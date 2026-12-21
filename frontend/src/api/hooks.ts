import { useQuery } from "@tanstack/react-query"
import { getAlerts, getMeta, getNodes, getStatus } from "./client"

export const REFRESH_MS = 5_000
const BACKOFF_MS = 15_000

// Poll every 5 s; after a failed fetch (already retried once) wait 15 s. No polling in a hidden tab.
const poll = (q: { state: { status: string } }) => (q.state.status === "error" ? BACKOFF_MS : REFRESH_MS)
const live = { refetchInterval: poll, refetchIntervalInBackground: false, retry: 1 } as const

export const useStatus = () => useQuery({ queryKey: ["status"], queryFn: getStatus, ...live })
export const useNodes = () => useQuery({ queryKey: ["nodes"], queryFn: getNodes, ...live })
export const useMeta = () => useQuery({ queryKey: ["meta"], queryFn: getMeta, staleTime: Infinity })
/** The newest 200 messages (BACKFILL excluded by the API), for the new-message pop-ups. */
export const useLatestAlerts = () =>
  useQuery({ queryKey: ["alerts", "latest"], queryFn: () => getAlerts({ limit: 200 }), ...live })
