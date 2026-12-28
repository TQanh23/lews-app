import { useMemo, useState } from "react"
import { keepPreviousData, useInfiniteQuery, useQuery } from "@tanstack/react-query"
import { getAlerts, getArea, getDistricts, getMapInfo, getMeta, getNodes, getNodeStates, getStatus, type LevelInfo, type States } from "./client"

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
/** m17_5: the area alert of the week, and which bulletin the page shows. Made every 3 h, so asked once a minute. */
export function useAreaBulletin() {
  const { data, isPending, isError } = useQuery({
    queryKey: ["area"], queryFn: getArea, refetchInterval: 60_000, refetchIntervalInBackground: false, retry: 1,
  })
  const [chosen, setKind] = useState<"now" | "replay">("now")
  const hasReplay = data?.replay != null
  const kind = hasReplay ? chosen : "now"
  const bulletin = data?.[kind] ?? null
  return { bulletin, kind, setKind, hasReplay, isPending, isError }
}
export const useMeta = () => useQuery({ queryKey: ["meta"], queryFn: getMeta, ...once })
export const useMapInfo = () => useQuery({ queryKey: ["map"], queryFn: getMapInfo, ...once })
export const useDistricts = () => useQuery({ queryKey: ["districts"], queryFn: getDistricts, ...once })

/** Messages of the newest run of each node (BACKFILL excluded by the API), for the pop-ups and the last bouts. Without
 *  `runs`, the older rounds of a replay in a loop fill the 200 rows and a new message is not among them. */
export const useLatestAlerts = () =>
  useQuery({ queryKey: ["alerts", "latest"], queryFn: () => getAlerts({ runs: "latest", limit: 200 }), ...live })

/** Messages of one run (the newest run of the node): older replay loops must not push them out of the page. */
export const useRunAlerts = (runId: number | undefined) =>
  useQuery({
    queryKey: ["alerts", "run", runId],
    queryFn: () => getAlerts({ run_id: runId, limit: 200 }),
    enabled: runId != null,
    ...live,
  })

export const useAlertFeed = (f: { runs: "latest" | "earlier"; nodes: string[]; statuses: string[]; includeBackfill: boolean }) =>
  useInfiniteQuery({
    queryKey: ["alerts", "feed", f],
    queryFn: ({ pageParam }) =>
      getAlerts({
        limit: 200, // the page groups them into bouts
        runs: f.runs,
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

/** The levels a node can have now (m17_5: from its sensors), in the order of the config. */
export function useSensorLevels(): LevelInfo[] {
  const meta = useMeta().data
  const codes = Object.values(meta?.sensor_levels ?? {})
  return (meta?.levels ?? []).filter((l) => codes.includes(l.code))
}

export function useLevels(): Record<string, LevelInfo> {
  const levels = useMeta().data?.levels
  return useMemo(() => Object.fromEntries((levels ?? []).map((l) => [l.code, l])), [levels])
}
