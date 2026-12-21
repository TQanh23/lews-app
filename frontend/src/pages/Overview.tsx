import type { Node } from "@/api/client"
import { useLatestAlerts, useLevels, useMapInfo, useMeta, useNodes } from "@/api/hooks"
import { AlertTable } from "@/components/AlertTable"
import { LevelBadge } from "@/components/LevelBadge"
import { NodeTable } from "@/components/NodeTable"
import { ProvinceMap } from "@/components/ProvinceMap"
import { ServiceTiles } from "@/components/ServiceTiles"
import { SourceLines } from "@/components/SourceLines"
import { Swatches } from "@/components/Swatches"
import { SUSC } from "@/lib/labels"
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
  const meta = useMeta().data
  const mapInfo = useMapInfo().data
  const alerts = useLatestAlerts().data

  const classSwatches: [string, string][] = Object.entries(mapInfo?.class_colors ?? {}).map(([k, v]) => [v.color, k])
  const levelSwatches: [string, string][] = (meta?.levels ?? []).map((l) => [l.color, `${l.code} (${l.name})`])

  const active = (nodes ?? []).filter((n) => n.run_status === "RUNNING")
  const worst = pickWorst(active, levels)
  const silentCount = active.filter((n) => n.silent_min != null && n.silent_min >= 60).length
  const latestAlerts = alerts?.items.slice(0, 5) ?? []

  return (
    <section className="flex flex-col gap-3">
      <h1 className="text-xl font-semibold">Tổng quan</h1>
      {isPending ? (
        <p className="text-sm text-muted-foreground">Đang tải…</p>
      ) : isError && !nodes ? (
        <p className="text-sm text-destructive">Không tải được danh sách nút.</p>
      ) : (
        <div className={cn("grid gap-4 lg:grid-cols-2", isError && "opacity-60")}>
          <div className="flex flex-col gap-2">
            <ProvinceMap nodes={nodes ?? []} levels={levels} height={520} />
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
              <span>
                <strong>{SUSC}</strong> (nền):
              </span>
              <Swatches items={classSwatches} />
            </div>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
              <span>
                <strong>Mức của nút</strong> (chấm viền đen):
              </span>
              <Swatches items={levelSwatches} />
            </div>
            <p className="text-xs text-muted-foreground">Bản đồ và bảng cập nhật liên tục mỗi 5 giây.</p>
            <SourceLines keys={["site"]} />
          </div>

          <div className="flex flex-col gap-3">
            <ServiceTiles />
            {!nodes?.length ? (
              <div className="rounded-md border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-900">
                Chưa có nút nào gửi dữ liệu. Khi dịch vụ nguồn dữ liệu chạy (docker compose up), nút đầu tiên xuất hiện
                sau vài giây.
              </div>
            ) : (
              <>
                <div className="grid grid-cols-3 gap-3">
                  <div className="rounded-md border p-3">
                    <div className="text-xs text-muted-foreground">Nút có dữ liệu</div>
                    <div className="mt-1 text-2xl font-semibold">
                      {active.length} / {nodes.length}
                    </div>
                  </div>
                  <div className="rounded-md border p-3">
                    {worst?.state && (
                      <LevelBadge level={worst.state.level} when={worst.state.ts_utc} levels={levels} size={20}>
                        mức cao nhất, nút {worst.node_id}
                      </LevelBadge>
                    )}
                  </div>
                  <div
                    className="rounded-md border p-3"
                    title="Số nút đang chạy mà gói cuối cách đây từ 1 giờ dữ liệu trở lên"
                  >
                    <div className="text-xs text-muted-foreground">Mất tín hiệu ≥ 1 h</div>
                    <div className="mt-1 text-2xl font-semibold">{silentCount}</div>
                  </div>
                </div>

                <NodeTable nodes={nodes} levels={levels} />

                <h2 className="text-base font-semibold">Thông báo gần nhất</h2>
                {latestAlerts.length > 0 && alerts ? (
                  <AlertTable items={latestAlerts} serverNow={alerts.server_now_utc} variant="overview" />
                ) : (
                  <p className="text-xs text-muted-foreground">
                    Chưa có thông báo. Tin được tạo khi mức của một nút lên WARNING trở lên.
                  </p>
                )}
              </>
            )}
          </div>
        </div>
      )}
      <SourceLines />
    </section>
  )
}
