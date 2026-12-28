import { useEffect } from "react"
import { toast } from "sonner"
import { useLatestAlerts } from "@/api/hooks"
import type { Schemas } from "@/api/client"
import { useLevelName } from "@/components/Names"
import { nodeName } from "@/lib/labels"
import { vn } from "@/lib/time"

type Alert = Schemas["Alert"]
const KEY = "lews_seen_alerts"
const key = (a: Alert) => `${a.run_id}|${a.event_id}`

/** ops.new_alerts: messages (not BACKFILL) not seen yet, oldest first. */
export function newAlerts(seen: Set<string>, items: Alert[]): Alert[] {
  return items
    .filter((a) => a.status !== "BACKFILL" && !seen.has(key(a)))
    .sort((a, b) => a.ts_utc.localeCompare(b.ts_utc))
}

/** ops.status_bar pop-ups: the first load of the tab only remembers what exists; later, at most 3 toasts per poll. */
export function useNewAlertToasts(enabled: boolean) {
  const { data } = useLatestAlerts()
  const levelName = useLevelName()
  useEffect(() => {
    if (!enabled) toast.dismiss()
  }, [enabled])
  useEffect(() => {
    if (!data || !enabled) return
    const raw = sessionStorage.getItem(KEY)
    const items = data.items.filter((a) => a.status !== "BACKFILL")
    if (raw === null) {
      sessionStorage.setItem(KEY, JSON.stringify(items.map(key)))
      return
    }
    const seen = new Set<string>(JSON.parse(raw))
    const fresh = newAlerts(seen, items)
    if (!fresh.length) return
    for (const a of fresh.slice(-3))
      toast(`Tin mới: ${nodeName(a.node_id)} lên mức ${levelName(a.level)} lúc ${vn(a.ts_utc)}`, { icon: "🔔" })
    fresh.forEach((a) => seen.add(key(a)))
    sessionStorage.setItem(KEY, JSON.stringify([...seen]))
  }, [data, enabled, levelName])
}
