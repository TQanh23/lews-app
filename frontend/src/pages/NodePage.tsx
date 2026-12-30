import { useState, type ReactNode } from "react"
import { useParams, useSearchParams } from "react-router"
import { useLevels, useMeta, useNodes, useNodeStates, useRunAlerts, useSensorLevels } from "@/api/hooks"
import { BoutList, Unread } from "@/components/BoutList"
import { Card, More } from "@/components/Card"
import { LevelName } from "@/components/Names"
import { NodeChart } from "@/components/NodeChart"
import { NodeTabs } from "@/components/NodeTabs"
import { Swatches } from "@/components/Swatches"
import { fmt } from "@/lib/format"
import { FORECAST, HEALTH_VI, NODE_STATUS, whyLevel } from "@/lib/labels"
import { vn } from "@/lib/time"
import { cn } from "@/lib/utils"

const WINDOWS = [3, 7, 14, 60] as const

function Stat({ label, value, unit }: { label: string; value: string; unit: string }) {
  return (
    <div>
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="text-2xl font-semibold">
        {value} <span className="text-base font-normal text-muted-foreground">{unit}</span>
      </dd>
    </div>
  )
}

export function NodePage() {
  const { nodeId } = useParams()
  const [searchParams] = useSearchParams()
  const [days, setDays] = useState<number>(7)

  const { data: nodes, isPending, isError } = useNodes()
  const levels = useLevels()
  const tau = useMeta().data?.ai_tau
  const legend: [string, ReactNode][] = useSensorLevels().map((l) => [l.color, <LevelName code={l.code} />])

  const selectedId = nodeId ?? searchParams.get("node") ?? nodes?.[0]?.node_id
  const n = nodes?.find((x) => x.node_id === selectedId)
  const states = useNodeStates(n?.state ? n.node_id : undefined, days)
  const alerts = useRunAlerts(n?.run_id)
  const mine = (alerts.data?.items ?? []).filter((a) => a.run_id === n?.run_id)
  const st = n?.state
  const silentH = n?.run_status === "RUNNING" && n.silent_min != null && n.silent_min >= 60 ? n.silent_min / 60 : null

  return (
    <div className="flex flex-col gap-5">
      <h1 className="text-2xl font-semibold">Nút cảm biến</h1>
      <NodeTabs selected={selectedId} />
      {!n ? (
        <Card>
          <p className="text-sm text-muted-foreground">
            {isPending ? "Đang tải…" : isError && !nodes ? "Không tải được danh sách nút." : nodes?.length ? "Nút không còn trong danh sách." : "Chưa có nút nào gửi dữ liệu."}
          </p>
        </Card>
      ) : (
        <div className={cn("flex flex-col gap-5", isError && "opacity-60")}>
          <Card className="gap-5">
            {!st ? (
              <p className="text-sm">Chưa có số đo nào được xử lý.</p>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-x-12 gap-y-5">
                <div className="flex items-start gap-4">
                  <span aria-hidden="true" className="mt-1 h-14 w-1.5 rounded-full" style={{ background: levels[st.level]?.color ?? "#999" }} />
                  <div>
                    <p className="text-2xl font-semibold"><LevelName code={st.level} /></p>
                    <p className="text-sm">{whyLevel(st)}</p>
                    <p className="text-sm">
                      {FORECAST.source[st.forecast_source]}
                      {st.ai_p != null && tau != null && `, ${FORECAST.now(fmt(st.ai_p / tau, 2))}`}
                    </p>
                    <p className="text-sm text-muted-foreground">{`Số đo cuối ${vn(st.ts_utc)}`}</p>
                  </div>
                </div>
                <dl className="flex flex-wrap gap-x-10 gap-y-4">
                  <Stat label="Độ ẩm ở 60 cm" value={fmt(st.value_60, 0)} unit="%" />
                  <Stat label="Mưa 72 giờ" value={fmt(st.rain_72h, 0)} unit="mm" />
                  <Stat label="Độ nghiêng" value={fmt(st.value_tilt, 1)} unit="°" />
                </dl>
              </div>
            )}
            {silentH != null && (
              <p className="rounded-lg bg-amber-50 px-4 py-2 text-sm text-amber-950">
                {`Nút mất tín hiệu ${fmt(silentH, 0)} giờ. Mức ở trên tính từ số đo cuối, có thể không còn đúng.`}
              </p>
            )}
            <More title="Chi tiết của nút">
              <dl className="grid w-fit grid-cols-[auto_auto] gap-x-8 gap-y-1">
                <dt>Trạng thái</dt><dd>{NODE_STATUS[n.run_status] ?? n.run_status}</dd>
                {st && (<>
                  <dt>Luật ẩm và mưa</dt><dd>{st.wsr_alarm ? "đang báo" : "không báo"}</dd>
                  <dt>Luật nghiêng</dt><dd>{st.w3_alarm ? "đang báo" : "không báo"}</dd>
                  <dt>Cảm biến ẩm</dt><dd>{HEALTH_VI[st.health_60] ?? st.health_60}</dd>
                  <dt>Cảm biến nghiêng</dt><dd>{HEALTH_VI[st.health_tilt] ?? st.health_tilt}</dd>
                </>)}
                <dt>Số đo nhận / mất</dt><dd>{`${n.packets} / ${n.lost}`}</dd>
              </dl>
            </More>
          </Card>

          {st && (
            <Card
              title="Diễn biến"
              aside={
                <div className="flex gap-1 text-sm" role="group" aria-label="Số ngày hiện trên đồ thị">
                  {WINDOWS.map((d) => (
                    <button key={d} type="button" aria-pressed={days === d} onClick={() => setDays(d)} className={cn("rounded-lg px-3 py-1", days === d ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted")}>
                      {d} ngày
                    </button>
                  ))}
                </div>
              }
            >
              <Swatches items={legend} />
              {states.isError && !states.data ? (
                <p className="text-sm text-destructive">Không tải được đồ thị.</p>
              ) : !states.data ? (
                <p className="text-sm text-muted-foreground">Đang tải đồ thị…</p>
              ) : (
                <NodeChart s={states.data} levels={levels} tau={tau} />
              )}
            </Card>
          )}

          <Card title="Các đợt báo của nút">
            {mine.length ? <BoutList items={mine} showNode={false} /> : !alerts.data ? <Unread failed={alerts.isError} /> : <p className="text-sm text-muted-foreground">Chưa có thông báo cho nút này.</p>}
          </Card>
        </div>
      )}
    </div>
  )
}
