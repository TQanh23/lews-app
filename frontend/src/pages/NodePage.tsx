import { useState, type ReactNode } from "react"
import { useNavigate, useParams, useSearchParams } from "react-router"
import { useLevels, useNodes, useNodeStates, useRunAlerts, useSensorLevels } from "@/api/hooks"
import { AlertTable } from "@/components/AlertTable"
import { LevelBadge } from "@/components/LevelBadge"
import { LevelName, Tag } from "@/components/Names"
import { NodeChart } from "@/components/NodeChart"
import { SourceLines } from "@/components/SourceLines"
import { Swatches } from "@/components/Swatches"
import { fmt } from "@/lib/format"
import { NODE_STATUS, SENSOR, SIM, nodeName } from "@/lib/labels"
import { cn } from "@/lib/utils"

const WINDOWS = [3, 7, 14, 60] as const

export function NodePage() {
  const { nodeId } = useParams()
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const [days, setDays] = useState<number>(7)

  const { data: nodes, isPending, isError } = useNodes()
  const levels = useLevels()

  const selectedId = nodeId ?? searchParams.get("node") ?? nodes?.[0]?.node_id
  const selected = nodes?.find((x) => x.node_id === selectedId)

  const statesQuery = useNodeStates(selected?.state ? selected.node_id : undefined, days)
  const alertsQuery = useRunAlerts(selected?.run_id)

  const nodeAlerts = selected
    ? (alertsQuery.data?.items ?? []).filter((a) => a.run_id === selected.run_id)
    : []
  const levelSwatches: [string, ReactNode][] = useSensorLevels().map((l) => [l.color, <LevelName code={l.code} />])

  return (
    <section className="flex flex-col gap-3">
      <h1 className="text-xl font-semibold">Theo dõi nút</h1>
      {isPending ? (
        <p className="text-sm text-muted-foreground">Đang tải…</p>
      ) : isError && !nodes ? (
        <p className="text-sm text-destructive">Không tải được danh sách nút.</p>
      ) : !nodes?.length ? (
        <div className="rounded-md border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-900">
          Chưa có nút nào gửi dữ liệu.
        </div>
      ) : (
        <div className={cn("flex flex-col gap-3", isError && "opacity-60")}>
          <div className="flex items-center gap-2 text-sm">
            <label htmlFor="node-select" className="font-medium">
              Nút
            </label>
            <select
              id="node-select"
              value={selectedId ?? ""}
              onChange={(e) => navigate(`/theo-doi-nut/${encodeURIComponent(e.target.value)}`)}
              className="rounded-md border bg-background px-2.5 py-1.5 text-sm"
            >
              {!selected && selectedId && (
                <option value={selectedId} disabled>
                  {nodeName(selectedId)}
                </option>
              )}
              {nodes.map((x) => (
                <option key={x.node_id} value={x.node_id}>
                  {nodeName(x.node_id)}
                </option>
              ))}
            </select>
          </div>

          {!selected ? (
            <div className="rounded-md border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
              Nút không còn trong danh sách.
            </div>
          ) : (
            <>
              <p className="text-sm">
                <span title={`${selected.node_id} · ${selected.qc ?? "–"}`}>{nodeName(selected.node_id)}</span> <Tag>{SIM}</Tag> · {NODE_STATUS[selected.run_status] ?? selected.run_status}
              </p>

              <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                {selected.state ? (
                  <>
                    <LevelBadge level={selected.state.level} when={selected.state.ts_utc} levels={levels}>
                      {SENSOR.why[selected.state.level]}
                    </LevelBadge>
                    <div className="rounded-md border p-3">
                      <div className="text-xs text-muted-foreground" title="Số đo cuối đã xử lý">
                        Độ ẩm đất ở 60 cm (%)
                      </div>
                      <div className="mt-1 text-2xl font-semibold">{fmt(selected.state.value_60, 1)}</div>
                      <p className="mt-1 text-xs text-muted-foreground">
                        Luật ẩm và mưa: {selected.state.wsr_alarm ? "đang báo" : "không báo"} · Luật nghiêng:{" "}
                        {selected.state.w3_alarm ? "đang báo" : "không báo"} · Cảm biến:{" "}
                        {selected.state.health_ok ? "tốt" : "chưa đủ tin cậy"}
                      </p>
                    </div>
                    <div className="rounded-md border p-3">
                      <div className="text-xs text-muted-foreground">Mưa cộng 72 giờ (mm)</div>
                      <div className="mt-1 text-2xl font-semibold">{fmt(selected.state.rain_72h, 0)}</div>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="rounded-md border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-900">
                      Chưa có số đo nào được xử lý.
                    </div>
                    <div className="hidden md:block" />
                    <div className="hidden md:block" />
                  </>
                )}

                <div className="rounded-md border p-3">
                  <div className="text-xs text-muted-foreground">Số đo nhận / mất</div>
                  <div className="mt-1 text-2xl font-semibold">
                    {selected.packets} / {selected.lost}
                  </div>
                  {selected.silent_min != null &&
                    selected.silent_min >= 60 &&
                    selected.run_status === "RUNNING" && (
                      <div className="mt-2 rounded border border-amber-300 bg-amber-50 px-2 py-1 text-xs text-amber-900">
                        Mất tín hiệu {fmt(selected.silent_min / 60, 1)} giờ
                      </div>
                    )}
                </div>
              </div>

              {selected.state && (
                <div className="flex flex-col gap-2">
                  <div className="flex flex-wrap items-center gap-2 text-sm">
                    <span className="font-medium">Đồ thị của số ngày gần nhất</span>
                    {WINDOWS.map((d) => (
                      <button
                        key={d}
                        type="button"
                        aria-pressed={days === d}
                        onClick={() => setDays(d)}
                        className={cn(
                          "rounded-md border px-2.5 py-1 text-xs",
                          days === d ? "bg-primary text-primary-foreground" : "hover:bg-muted",
                        )}
                      >
                        {d}
                      </button>
                    ))}
                  </div>

                  {statesQuery.isError && !statesQuery.data ? (
                    <p className="text-sm text-destructive">Không tải được đồ thị.</p>
                  ) : statesQuery.isPending || !statesQuery.data ? (
                    <p className="text-sm text-muted-foreground">Đang tải đồ thị…</p>
                  ) : (
                    <NodeChart s={statesQuery.data} levels={levels} />
                  )}
                  <Swatches items={levelSwatches} />
                </div>
              )}

              <h2 className="text-base font-semibold">Thông báo của nút</h2>
              {nodeAlerts.length > 0 && alertsQuery.data ? (
                <AlertTable items={nodeAlerts} serverNow={alertsQuery.data.server_now_utc} variant="node" />
              ) : (
                <p className="text-xs text-muted-foreground">Chưa có thông báo cho nút này.</p>
              )}
            </>
          )}
        </div>
      )}
      <SourceLines />
    </section>
  )
}
