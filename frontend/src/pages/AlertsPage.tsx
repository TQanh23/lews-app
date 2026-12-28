import { Fragment, useState } from "react"
import { useAlertFacets, useAlertFeed, useMeta } from "@/api/hooks"
import { AlertTable } from "@/components/AlertTable"
import { LabAlertBar, LabAlertTable } from "@/components/LabAlerts"
import { useLevelName } from "@/components/Names"
import { MultiSelect } from "@/components/MultiSelect"
import { SourceLines } from "@/components/SourceLines"
import { ALERT_RULE, ALERT_VI, ALERTS_TEXT, SENSOR, nodeName } from "@/lib/labels"
import { cn } from "@/lib/utils"

export function AlertsPage() {
  const [includeBackfill, setIncludeBackfill] = useState(false)
  const [selectedNodes, setSelectedNodes] = useState<string[]>([])
  const [selectedStatuses, setSelectedStatuses] = useState<string[]>([])

  const notify = useMeta().data?.notify
  const facets = useAlertFacets(includeBackfill).data
  const feed = useAlertFeed({ nodes: selectedNodes, statuses: selectedStatuses, includeBackfill })

  const pages = feed.data?.pages ?? []
  const firstPage = pages[0]
  const items = pages.flatMap((p) => p.items)
  const total = firstPage?.total ?? 0

  const minLevel = useLevelName()(notify?.min_level as string | undefined)
  const cooldownH = notify?.cooldown_h != null ? String(notify.cooldown_h) : "–"

  return (
    <section className="flex flex-col gap-3">
      <h1 className="text-xl font-semibold">Thông báo</h1>
      <LabAlertBar />
      <p className="text-sm">{SENSOR.alertsNote}</p>
      <p className="text-xs text-muted-foreground">
        {ALERT_RULE(minLevel, cooldownH).map(([text, bold], i) =>
          bold ? <strong key={i}>{text}</strong> : <Fragment key={i}>{text}</Fragment>,
        )}
      </p>

      <label className="inline-flex w-fit cursor-pointer items-center gap-2 text-sm" title={ALERTS_TEXT.backfillHelp}>
        <input
          type="checkbox"
          checked={includeBackfill}
          onChange={(e) => setIncludeBackfill(e.target.checked)}
        />
        <span>{ALERTS_TEXT.backfillLabel}</span>
      </label>

      <div className="grid gap-3 sm:grid-cols-2">
        <MultiSelect
          label="Nút"
          options={facets?.nodes ?? []}
          format={nodeName}
          value={selectedNodes}
          onChange={setSelectedNodes}
        />
        <MultiSelect
          label="Gửi tin"
          options={facets?.statuses ?? []}
          format={(s) => ALERT_VI[s] ?? s}
          value={selectedStatuses}
          onChange={setSelectedStatuses}
        />
      </div>

      {feed.isPending ? (
        <p className="text-sm text-muted-foreground">Đang tải…</p>
      ) : feed.isError && !feed.data ? (
        <p className="text-sm text-destructive">Không tải được danh sách thông báo.</p>
      ) : (
        <div className={cn("flex flex-col gap-3", feed.isError && "opacity-60")}>
          <p className="text-sm">
            <strong>{total}</strong> {ALERTS_TEXT.eventUnit}
          </p>

          {items.length === 0 || !firstPage ? (
            <p className="text-xs text-muted-foreground">{ALERTS_TEXT.empty}</p>
          ) : (
            <>
              <AlertTable items={items} serverNow={firstPage.server_now_utc} variant="all" />
              <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                {feed.hasNextPage && (
                  <button
                    type="button"
                    disabled={feed.isFetchingNextPage}
                    onClick={() => feed.fetchNextPage()}
                    className="rounded-md border bg-background px-3 py-1.5 text-sm font-medium text-foreground hover:bg-muted disabled:opacity-50"
                  >
                    {feed.isFetchingNextPage ? "Đang tải…" : "Tải thêm"}
                  </button>
                )}
                <span>{`Đã hiện ${items.length} / ${total}`}</span>
              </div>
            </>
          )}
        </div>
      )}

      <LabAlertTable title={SENSOR.labAlerts} />

      <SourceLines />
    </section>
  )
}
