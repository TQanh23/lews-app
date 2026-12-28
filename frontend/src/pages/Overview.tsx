import type { ReactNode } from "react"
import type { Node } from "@/api/client"
import { useAreaBulletin, useLatestAlerts, useLevels, useMapInfo, useNodes, useSensorLevels } from "@/api/hooks"
import { AlertTable } from "@/components/AlertTable"
import { AreaHeading, AreaPanel } from "@/components/AreaPanel"
import { LabAlertBar } from "@/components/LabAlerts"
import { LevelBadge } from "@/components/LevelBadge"
import { LevelName, NodeName } from "@/components/Names"
import { NodeTable } from "@/components/NodeTable"
import { ProvinceMap } from "@/components/ProvinceMap"
import { ServiceTiles } from "@/components/ServiceTiles"
import { SourceLines } from "@/components/SourceLines"
import { Swatches } from "@/components/Swatches"
import { alertedNames } from "@/lib/area"
import { AREA, CLASS_VI, SENSOR, SUSC } from "@/lib/labels"
import { cn } from "@/lib/utils"

function pickWorst(active: Node[], levels: ReturnType<typeof useLevels>): Node | null {
  let worst: Node | null = null
  let best = -Infinity
  for (const n of active) {
    if (!n.state) continue
    // `or -1` as overview.py: level 0 ranks with unknown levels, first one wins
    const rank = levels[n.state.level]?.level || -1
    if (rank > best) {
      worst = n
      best = rank
    }
  }
  return worst
}

export function Overview() {
  const { data: nodes, isPending, isError } = useNodes()
  const levels = useLevels()
  const area = useAreaBulletin()
  const mapInfo = useMapInfo().data
  const alerts = useLatestAlerts().data

  const classSwatches: [string, ReactNode][] = Object.entries(mapInfo?.class_colors ?? {}).map(([k, v]) => [v.color, <span title={k}>{CLASS_VI[k] ?? k}</span>])
  const levelSwatches: [string, ReactNode][] = useSensorLevels().map((l) => [l.color, <LevelName code={l.code} />])

  const active = (nodes ?? []).filter((n) => n.run_status === "RUNNING")
  const worst = pickWorst(active, levels)
  const silentCount = active.filter((n) => n.silent_min != null && n.silent_min >= 60).length
  const latestAlerts = alerts?.items.slice(0, 5) ?? []

  return (
    <section className="flex flex-col gap-4">
      <h1 className="text-xl font-semibold">Tổng quan</h1>

      <AreaHeading />
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="flex flex-col gap-2">
          <ProvinceMap nodes={nodes ?? []} levels={levels} height={460} alerted={alertedNames(area.bulletin)} />
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
            <span>
              <strong>{SUSC}</strong>:
            </span>
            <Swatches items={classSwatches} />
          </div>
          <p className="text-sm">{AREA.legend}</p>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
            <span>
              <strong>Mức của nút</strong> (chấm viền đen):
            </span>
            <Swatches items={levelSwatches} />
          </div>
          <SourceLines keys={["site"]} />
        </div>
        <AreaPanel area={area} />
      </div>

      <h2 className="text-lg font-semibold">{SENSOR.title}</h2>
      <p className="text-sm text-muted-foreground">{SENSOR.intro}</p>
      <LabAlertBar />
      {isPending ? (
        <p className="text-sm text-muted-foreground">Đang tải…</p>
      ) : isError && !nodes ? (
        <p className="text-sm text-destructive">Không tải được danh sách nút.</p>
      ) : (
        <div className={cn("flex flex-col gap-3", isError && "opacity-60")}>
          <ServiceTiles />
          {!nodes?.length ? (
            <div className="rounded-md border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-900">
              Chưa có nút nào gửi dữ liệu. Khi hệ thống bắt đầu nhận số đo, nút đầu tiên xuất hiện sau
              vài giây.
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="rounded-md border p-3">
                <div className="text-xs text-muted-foreground">Nút có dữ liệu</div>
                <div className="mt-1 text-2xl font-semibold">
                  {active.length} / {nodes.length}
                </div>
              </div>
              <div className="rounded-md border p-3">
                {worst?.state && (
                  <LevelBadge level={worst.state.level} when={worst.state.ts_utc} levels={levels} size={20}>
                    mức cao nhất, <NodeName id={worst.node_id} />
                  </LevelBadge>
                )}
              </div>
              <div
                className="rounded-md border p-3"
                title="Số nút đang chạy mà số đo cuối cách đây từ 1 giờ trở lên"
              >
                <div className="text-xs text-muted-foreground">Nút mất tín hiệu từ 1 giờ</div>
                <div className="mt-1 text-2xl font-semibold">{silentCount}</div>
              </div>
            </div>
          )}
        </div>
      )}
      {/* the real node stays in the table when the API of the other nodes does not answer */}
      <NodeTable nodes={nodes ?? []} />

      <h3 className="text-base font-semibold">Thông báo gần nhất</h3>
      {latestAlerts.length > 0 && alerts ? (
        <AlertTable items={latestAlerts} serverNow={alerts.server_now_utc} variant="overview" />
      ) : (
        <p className="text-xs text-muted-foreground">
          Chưa có thông báo. Tin được soạn khi một nút lên mức Nguy cơ cao trở lên.
        </p>
      )}
      <SourceLines />
    </section>
  )
}
