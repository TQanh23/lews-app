import { useAckAlert, useLabAlerts, useLabSession, useLabSessions } from "@/api/lab"
import { fmt } from "@/lib/format"
import { LAB } from "@/lib/labels"
import { vn, vnClock } from "@/lib/time"
import { Button } from "./ui/button"
import { useAlarm } from "./useAlarm"

const dateClock = (t: string | null) => (t ? `${vn(t).split(" ")[0]} ${vnClock(t)}` : "–")

/** m17_3: the alerts nobody has acknowledged yet, one line each (they stay when the tilt returns or the service stops).
 *  m17_5: also on Tổng quan and Thông báo. */
export function LabAlertBar() {
  const { data, isError } = useLabAlerts()
  const open = (data ?? []).filter((a) => !a.acked_at)
  const ack = useAckAlert()
  // The node is lost when its newest radio session is silent, whichever session the page shows.
  const live = open.some((a) => a.mode === "LIVE")
  const radio = useLabSessions().data?.find((s) => s.transmission === "RADIO")
  const node = useLabSession(live ? radio?.session_id : undefined).data
  const lost = isError || (live && node?.state === "OFFLINE")
  if (open.length === 0) return null
  return (
        <div role="alert" className="flex flex-col gap-2 rounded-md bg-red-700 px-4 py-3 text-sm text-white">
          {open.map((a) => (
            <div key={a.alert_id} className="flex flex-wrap items-center justify-between gap-2">
              <b>{LAB.alert(fmt(a.change_deg, 2), vnClock(a.ts_utc), a.packet_seq, a.mode === "REPLAY")}</b>
              <Button variant="outline" className="text-foreground" disabled={ack.isPending} onClick={() => ack.mutate(a.alert_id)}>
                {LAB.ack}
              </Button>
            </div>
          ))}
          {lost && <span>{LAB.lost}</span>}
          {ack.isError && <span>{LAB.ackFailed}</span>}
        </div>
  )
}

/** The open alerts, the title of the page and the switch of the sound. */
export function LabHeader() {
  const alarm = useAlarm((useLabAlerts().data ?? []).some((a) => !a.acked_at))
  return (
    <>
      <LabAlertBar />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-semibold">Nút thật</h1>
        <Button variant="outline" onClick={alarm.toggle}>
          {alarm.on ? LAB.soundOff : LAB.soundOn}
        </Button>
      </div>
    </>
  )
}

export function LabAlertTable({ title = "Cảnh báo" }: { title?: string }) {
  const { data } = useLabAlerts()
  return (
    <>
      <h2 className="text-base font-semibold">{title}</h2>
      {!data?.length ? (
        <p className="text-sm text-muted-foreground">Chưa có cảnh báo nào.</p>
      ) : (
        <div className="max-h-[300px] overflow-auto">
          <table aria-label={title} className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b text-xs text-muted-foreground">
                <th className="py-2 pr-3 font-medium">giờ (giờ VN)</th>
                <th className="py-2 pr-3 font-medium">gói</th>
                <th className="py-2 pr-3 font-medium">góc đổi trong 20 s (°)</th>
                <th className="py-2 pr-3 font-medium">nguồn</th>
                <th className="py-2 pr-3 font-medium">đã xác nhận lúc</th>
                <th className="py-2 font-medium">tin nhắn</th>
              </tr>
            </thead>
            <tbody>
              {data.map((a) => (
                <tr key={a.alert_id} className="border-b">
                  <td className="py-1.5 pr-3">{dateClock(a.ts_utc)}</td>
                  <td className="py-1.5 pr-3">{a.packet_seq}</td>
                  <td className="py-1.5 pr-3">{fmt(a.change_deg, 2)}</td>
                  <td className="py-1.5 pr-3">{LAB.modes[a.mode]}</td>
                  <td className="py-1.5 pr-3">{dateClock(a.acked_at)}</td>
                  <td className="py-1.5">{LAB.messages[a.message_status]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  )
}
