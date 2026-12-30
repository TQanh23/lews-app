import { Link } from "react-router"
import { useAreaBulletin, useLatestAlerts, useLevels, useNodes } from "@/api/hooks"
import { AreaCard } from "@/components/AreaCard"
import { BoutList, Unread } from "@/components/BoutList"
import { Card } from "@/components/Card"
import { ClassLegend, ProvinceMap } from "@/components/ProvinceMap"
import { SensorCard } from "@/components/SensorCard"
import { alertedNames } from "@/lib/area"
import { ALERTS_TEXT } from "@/lib/labels"

/** Two answers, never merged (m17_5): the sensors now, the areas this week. The rest is one click away. */
export function Overview() {
  const { data: nodes, isPending, isError } = useNodes()
  const levels = useLevels()
  const area = useAreaBulletin()
  const alerted = alertedNames(area.bulletin)
  const latest = useLatestAlerts()
  const alerts = latest.data
  const message = nodes?.length ? undefined : isPending ? "Đang tải…" : isError ? "Không tải được danh sách nút." : "Chưa có nút nào gửi dữ liệu."

  return (
    <div className="flex flex-col gap-5">
      <h1 className="sr-only">Tổng quan</h1>
      <div className="grid gap-5 lg:grid-cols-[1fr_1.15fr]">
        <div className="flex min-w-0 flex-col gap-5">
          <SensorCard nodes={nodes ?? []} message={message} />
          <AreaCard area={area} />
        </div>
        <Card className="gap-3 p-3">
          <ProvinceMap nodes={nodes ?? []} levels={levels} height={510} alerted={alerted} />
          <div className="px-2 pb-1"><ClassLegend alerted={alerted.length > 0} /></div>
        </Card>
      </div>
      <Card
        title="Các đợt báo gần nhất"
        aside={<Link to="/thong-bao" className="text-sm font-medium underline underline-offset-4">Xem tất cả</Link>}
      >
        {alerts?.items.length ? (
          <BoutList items={alerts.items} max={3} />
        ) : !alerts ? (
          <Unread failed={latest.isError} />
        ) : (
          <p className="text-sm text-muted-foreground">{ALERTS_TEXT.empty} Tin được soạn khi một nút lên mức Nguy cơ cao trở lên.</p>
        )}
      </Card>
    </div>
  )
}
