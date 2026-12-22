import { useMemo } from "react"
import { keepPreviousData, useInfiniteQuery, useQuery } from "@tanstack/react-query"
import { getAlerts, getDistricts, getMapInfo, getMeta, getNodes, getNodeStates, getStatus, type LevelInfo, type States } from "./client"

export const REFRESH_MS = 5_000
const BACKOFF_MS = 15_000

// Poll every 5 s; after a failed fetch (already retried once) wait 15 s. No polling in a hidden tab.
const poll = (q: { state: { status: string } }) => (q.state.status === "error" ? BACKOFF_MS : REFRESH_MS)
const live = { refetchInterval: poll, refetchIntervalInBackground: false, retry: 1 } as const
// Loaded once; if the API was down when the page opened, keep asking until it answers (level names and colours need it).
const once = {
  staleTime: Infinity,
  refetchInterval: (q: { state: { data: unknown } }) => (q.state.data === undefined ? BACKOFF_MS : false),
} as const

export const useStatus = () => useQuery({ queryKey: ["status"], queryFn: getStatus, ...live })
export const useNodes = () => useQuery({ queryKey: ["nodes"], queryFn: getNodes, ...live })
export const useNodeStates = (id: string | undefined, days: number) =>
  useQuery({
    queryKey: ["states", id, days],
    queryFn: () => getNodeStates(id!, days),
    enabled: !!id,
    // Keep the old chart while the window changes, never the chart of another node.
    placeholderData: (prev: States | undefined) => (prev?.node_id === id ? prev : undefined),
    ...live,
  })
export const useMeta = () => useQuery({ queryKey: ["meta"], queryFn: getMeta, ...once })
export const useMapInfo = () => useQuery({ queryKey: ["map"], queryFn: getMapInfo, ...once })
export const useDistricts = () => useQuery({ queryKey: ["districts"], queryFn: getDistricts, ...once })

/** The newest 200 messages (BACKFILL excluded by the API), for the new-message pop-ups. */
export const useLatestAlerts = () =>
  useQuery({ queryKey: ["alerts", "latest"], queryFn: () => getAlerts({ limit: 200 }), ...live })

/** Messages of one run (the newest run of the node): older replay loops must not push them out of the page. */
export const useRunAlerts = (runId: number | undefined) =>
  useQuery({
    queryKey: ["alerts", "run", runId],
    queryFn: () => getAlerts({ run_id: runId, limit: 200 }),
    enabled: runId != null,
    ...live,
  })

export const useAlertFeed = (f: { nodes: string[]; statuses: string[]; includeBackfill: boolean }) =>
  useInfiniteQuery({
    queryKey: ["alerts", "feed", f],
    queryFn: ({ pageParam }) =>
      getAlerts({
        limit: 50,
        node_id: f.nodes.join(",") || undefined,
        status: f.statuses.join(",") || undefined,
        include_backfill: f.includeBackfill,
        cursor: pageParam,
      }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.next_cursor ?? undefined,
    refetchInterval: (q) => ((q.state.data?.pages.length ?? 0) > 1 ? false : poll(q)),
    refetchIntervalInBackground: false,
    retry: 1,
    placeholderData: keepPreviousData,
  })

export const useAlertFacets = (includeBackfill: boolean) =>
  useQuery({
    queryKey: ["alerts", "facets", includeBackfill],
    queryFn: () => getAlerts({ limit: 1, include_backfill: includeBackfill }).then((p) => p.facets),
    ...live,
  })

export function useLevels(): Record<string, LevelInfo> {
  const levels = useMeta().data?.levels
  return useMemo(() => Object.fromEntries((levels ?? []).map((l) => [l.code, l])), [levels])
}
