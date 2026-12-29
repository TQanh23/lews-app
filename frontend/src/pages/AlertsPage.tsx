import { Fragment, useState } from "react"
import { useAlertFacets, useAlertFeed, useMeta } from "@/api/hooks"
import { BoutList } from "@/components/BoutList"
import { Card, More } from "@/components/Card"
import { LabAlertBar, LabAlertTable, LabLevelNow } from "@/components/LabAlerts"
import { MultiSelect } from "@/components/MultiSelect"
import { Tag, useLevelName } from "@/components/Names"
import { ALERT_RULE, ALERT_VI, ALERTS_TEXT, LAB, SENSOR, nodeName } from "@/lib/labels"
import { cn } from "@/lib/utils"

type Filter = Parameters<typeof useAlertFeed>[0]

function Feed({ feed, empty }: { feed: ReturnType<typeof useAlertFeed>; empty: string }) {
  const items = feed.data?.pages.flatMap((p) => p.items) ?? []
  const total = feed.data?.pages[0]?.total ?? 0
  return (
    <>
      {feed.isPending ? (
        <p className="text-sm text-muted-foreground">Đang tải…</p>
      ) : feed.isError && !feed.data ? (
        <p className="text-sm text-destructive">Không tải được danh sách thông báo.</p>
      ) : items.length === 0 ? (
        <p className="text-sm text-muted-foreground">{empty}</p>
      ) : (
        <BoutList items={items} />
      )}
      {feed.hasNextPage && (
        <button type="button" disabled={feed.isFetchingNextPage} onClick={() => feed.fetchNextPage()} className="w-fit rounded-lg border px-3 py-1.5 text-sm hover:bg-muted">
          {feed.isFetchingNextPage ? "Đang tải…" : `Tải thêm, đã hiện ${items.length} / ${total}`}
        </button>
      )}
    </>
  )
}

/** The rounds before the newest run of each node: asked for only when opened. */
function EarlierFeed({ filter }: { filter: Omit<Filter, "runs"> }) {
  return <Feed feed={useAlertFeed({ ...filter, runs: "earlier" })} empty={ALERTS_TEXT.emptyEarlier} />
}

export function AlertsPage() {
  const [includeBackfill, setIncludeBackfill] = useState(false)
  const [node, setNode] = useState<string>()
  const [statuses, setStatuses] = useState<string[]>([])

  const notify = useMeta().data?.notify
  const facets = useAlertFacets(includeBackfill).data
  const filter = { nodes: node ? [node] : [], statuses, includeBackfill }
  const feed = useAlertFeed({ ...filter, runs: "latest" })
  const total = feed.data?.pages[0]?.total ?? 0
  const minLevel = useLevelName()(notify?.min_level as string | undefined)
  const cooldownH = notify?.cooldown_h != null ? String(notify.cooldown_h) : "–"

  return (
    <div className="flex flex-col gap-5">
      <h1 className="text-2xl font-semibold">Thông báo</h1>
      <LabAlertBar />

      <Card title={SENSOR.simNodes} aside={<span className="text-sm text-muted-foreground">{`${total} ${ALERTS_TEXT.eventUnit}`}</span>}>
        <div className="flex flex-wrap items-start gap-2">
          {[undefined, ...(facets?.nodes ?? [])].map((id) => (
            <button
              key={id ?? "all"}
              type="button"
              aria-pressed={node === id}
              onClick={() => setNode(id)}
              className={cn("rounded-full border px-3 py-1 text-sm", node === id ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted")}
            >
              {id ? nodeName(id) : "Tất cả"}
            </button>
          ))}
        </div>
        <Feed feed={feed} empty={ALERTS_TEXT.empty} />
        <More title="Bộ lọc khác và cách soạn tin">
          <div className="grid max-w-xl gap-3 sm:grid-cols-2">
            <MultiSelect label="Gửi tin" options={facets?.statuses ?? []} format={(s) => ALERT_VI[s] ?? s} value={statuses} onChange={setStatuses} />
            <label className="flex cursor-pointer items-center gap-2" title={ALERTS_TEXT.backfillHelp}>
              <input type="checkbox" checked={includeBackfill} onChange={(e) => setIncludeBackfill(e.target.checked)} />
              {ALERTS_TEXT.backfillLabel}
            </label>
          </div>
          <p>{SENSOR.grouped}</p>
          <p>{SENSOR.latestOnly}</p>
          <p>{ALERT_RULE(minLevel, cooldownH).map(([t, bold], i) => (bold ? <strong key={i}>{t}</strong> : <Fragment key={i}>{t}</Fragment>))}</p>
          <p>{SENSOR.alertsNote}</p>
        </More>
        <More title={SENSOR.earlier} lazy>
          <EarlierFeed filter={filter} />
        </More>
      </Card>

      <Card title={<>{LAB.tab} <Tag>{LAB.real}</Tag></>}>
        <LabLevelNow />
        <LabAlertTable />
      </Card>
    </div>
  )
}
