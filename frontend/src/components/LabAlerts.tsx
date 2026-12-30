import { useAckAlert, useLabAlerts, useLabSession, useLabSessions } from "@/api/lab"
import { fmt } from "@/lib/format"
import { alertText, labNow, messageText } from "@/lib/lab"
import { LAB, SENSOR } from "@/lib/labels"
import { vn, vnClock } from "@/lib/time"
import { Button } from "./ui/button"
import { useAlarm } from "./useAlarm"

const dateClock = (t: string | null) => (t ? `${vn(t).split(" ")[0]} ${vnClock(t)}` : "–")

/** m17_3: the alerts nobody has acknowledged yet, one line each (they stay when the tilt returns or the service stops).
 *  m17_5: also on Tổng quan and Thông báo. m17_8: each in the colour of the highest level it reached. */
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
        <div role="alert" className="flex flex-col overflow-hidden rounded-lg bg-neutral-800 text-sm text-white">
          {open.map((a) => (
            <div key={a.alert_id} className="flex items-center gap-4 px-4 py-3" style={{ background: LAB.levels[a.level].color, color: LAB.levels[a.level].ink }}>
              <b className="text-lg">{LAB.levels[a.level].name}</b>
              <span className="grow font-medium">{alertText(a)}</span>
              <Button variant="outline" className="text-foreground" disabled={ack.isPending} onClick={() => ack.mutate(a.alert_id)}>
                {LAB.ack}
              </Button>
            </div>
          ))}
          {lost && <span className="px-4 py-2">{LAB.lost}</span>}
          {ack.isError && <span className="px-4 py-2">{LAB.ackFailed}</span>}
        </div>
  )
}

/** The switch of the sound. */
export function LabSound() {
  const alarm = useAlarm((useLabAlerts().data ?? []).some((a) => !a.acked_at))
  return (
    <Button variant="outline" onClick={alarm.toggle}>
      {alarm.on ? LAB.soundOff : LAB.soundOn}
    </Button>
  )
}

/** m17_8: the level of the newest session in one line, for Thông báo. */
export function LabLevelNow() {
  const s = useLabSession(useLabSessions().data?.[0]?.session_id).data
  if (!s) return null
  const now = labNow(s)
  return (
    <p className="flex items-center gap-2 text-sm">
      <span aria-hidden="true" className="size-3 shrink-0 rounded-full" style={{ background: now.color }} />
      <span>{LAB.levelNow}: <b>{now.label}</b>. {now.note}.{now.past && ` ${now.past}. ${LAB.pastNote}`}</span>
    </p>
  )
}

export function LabAlertTable() {
  const title = SENSOR.labAlerts
  const { data, isError } = useLabAlerts()
  return (
    <>
      {isError && <p className="text-sm text-destructive">{LAB.alertsUnread}</p>}
      {!data ? (
        !isError && <p className="text-sm text-muted-foreground">Đang tải…</p>
      ) : !data.length ? (
        <p className="text-sm text-muted-foreground">Chưa có cảnh báo nào.</p>
      ) : (
        <div className="max-h-[300px] overflow-auto">
          <table aria-label={title} className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b text-xs text-muted-foreground">
                <th className="py-2 pr-3 font-medium">giờ (giờ VN)</th>
                <th className="py-2 pr-3 font-medium">mức cao nhất</th>
                <th className="py-2 pr-3 font-medium">lên Critical lúc</th>
                <th className="py-2 pr-3 font-medium">báo bởi</th>
                <th className="py-2 pr-3 font-medium">góc đổi trong 20 giây (°)</th>
                <th className="py-2 pr-3 font-medium">nguồn</th>
                <th className="py-2 pr-3 font-medium">đã xác nhận lúc</th>
                <th className="py-2 font-medium">tin nhắn</th>
              </tr>
            </thead>
            <tbody>
              {data.map((a) => (
                <tr key={a.alert_id} className="border-b">
                  <td className="py-1.5 pr-3" title={`gói ${a.packet_seq}`}>{dateClock(a.ts_utc)}</td>
                  <td className="py-1.5 pr-3">
                    <span aria-hidden="true" className="mr-1.5 inline-block size-2.5 rounded-full" style={{ background: LAB.levels[a.level].color }} />
                    {LAB.levels[a.level].name}
                  </td>
                  <td className="py-1.5 pr-3">{dateClock(a.critical_ts_utc)}</td>
                  <td className="py-1.5 pr-3">{LAB.triggers[a.trigger]}</td>
                  <td className="py-1.5 pr-3">{fmt(a.change_deg, 2)}</td>
                  <td className="py-1.5 pr-3">{LAB.modes[a.mode]}</td>
                  <td className="py-1.5 pr-3">{dateClock(a.acked_at)}</td>
                  <td className="py-1.5">{messageText(a)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  )
}
