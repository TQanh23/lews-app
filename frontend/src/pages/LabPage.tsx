import { useState } from "react"
import { useLabSession, useLabSessions, type LabSession } from "@/api/lab"
import { LabAlertTable, LabHeader } from "@/components/LabAlerts"
import { LabChart } from "@/components/LabChart"
import { fmt } from "@/lib/format"
import { LAB } from "@/lib/labels"
import { vn, vnClock } from "@/lib/time"

const sourceText = (s: LabSession) =>
  s.transmission === "RADIO" ? LAB.radio : `${LAB.replay} ${vn(s.first_ts_utc).split(" ")[0]}`

/** m17_2: the real lab node, live or replayed. m17_3: its own test alerts. Not part of the warning chain: no level. */
export function LabPage() {
  const [chosen, setChosen] = useState<number>()
  const sessions = useLabSessions()
  const id = chosen ?? sessions.data?.[0]?.session_id
  const { data: s, isError } = useLabSession(id)

  let body
  if (sessions.isError) {
    body = (
      <div role="alert" className="flex flex-col gap-2 rounded-md border px-4 py-3 text-sm">
        <b>{LAB.off}</b>
        <span className="text-muted-foreground">{LAB.offHelp}</span>
        <code className="w-fit rounded bg-muted px-2 py-1">{LAB.offCommand}</code>
      </div>
    )
  } else if (sessions.isPending) {
    body = <p className="text-sm text-muted-foreground">Đang tải…</p>
  } else if (!sessions.data.length) {
    body = <p className="text-sm text-muted-foreground">{LAB.empty}</p>
  } else {
    const state = s && (s.transmission === "SIMULATED_REPLAY" && s.state === "OFFLINE" ? LAB.states.REPLAYED : LAB.states[s.state])
    body = (
      <>
        <label className="flex w-fit flex-col gap-1 text-sm">
          Phiên đo
          <select
            className="rounded-md border bg-background px-2 py-1.5"
            value={chosen ?? ""}
            onChange={(e) => setChosen(e.target.value ? Number(e.target.value) : undefined)}
          >
            <option value="">Mới nhất</option>
            {sessions.data.map((x) => (
              <option key={x.session_id} value={x.session_id}>
                {`#${x.session_id} · ${vn(x.first_ts_utc)} · ${x.transmission === "RADIO" ? "LoRa" : "phát lại"} · ${x.n_packets} gói`}
              </option>
            ))}
          </select>
        </label>
        {!s ? (
          <p className="text-sm text-muted-foreground">{isError ? "Không tải được phiên đo." : "Đang tải…"}</p>
        ) : (
          <>
            <dl className="grid gap-3 text-sm sm:grid-cols-4">
              <div className="rounded-md border px-3 py-2">
                <dt className="text-xs text-muted-foreground">Trạng thái</dt>
                <dd role="status" className="flex items-center gap-2 font-medium">
                  <span aria-hidden="true" className="inline-block size-3 shrink-0 rounded-full" style={{ background: state!.color }} />
                  <span>{state!.label}</span>
                </dd>
              </div>
              <div className="rounded-md border px-3 py-2">
                <dt className="text-xs text-muted-foreground">Nguồn</dt>
                <dd className="font-medium">{sourceText(s)}</dd>
              </div>
              <div className="rounded-md border px-3 py-2">
                <dt className="text-xs text-muted-foreground">Gói nhận / mất</dt>
                <dd className="font-medium">{`${s.n_packets} / ${s.n_lost}`}</dd>
              </div>
              <div className="rounded-md border px-3 py-2">
                <dt className="text-xs text-muted-foreground">Gói cuối (giờ VN)</dt>
                <dd className="font-medium">{`${vn(s.last_ts_utc).split(" ")[0]} ${vnClock(s.last_ts_utc)}`}</dd>
              </div>
            </dl>
            {s.moisture_mismatch && <p className="text-sm text-amber-900">{LAB.mismatch}</p>}
            <LabChart s={s} />
            <LabAlertTable />
            <h2 className="text-base font-semibold">Các đợt dịch chuyển nhanh</h2>
            {s.episodes.length === 0 ? (
              <p className="text-sm text-muted-foreground">Chưa có đợt nào trong phiên này.</p>
            ) : (
              <table aria-label="Các đợt dịch chuyển nhanh" className="w-full max-w-xl border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b text-xs text-muted-foreground">
                    <th className="py-2 pr-3 font-medium">gói đầu</th>
                    <th className="py-2 pr-3 font-medium">từ (giờ VN)</th>
                    <th className="py-2 pr-3 font-medium">đến</th>
                    <th className="py-2 font-medium">đổi nhiều nhất trong 20 s (°)</th>
                  </tr>
                </thead>
                <tbody>
                  {s.episodes.map((e) => (
                    <tr key={e.start_utc} className="border-b">
                      <td className="py-1.5 pr-3">{e.packet_seq}</td>
                      <td className="py-1.5 pr-3">{vnClock(e.start_utc)}</td>
                      <td className="py-1.5 pr-3">{vnClock(e.end_utc)}</td>
                      <td className="py-1.5">{fmt(e.max_change_deg, 2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </>
        )}
        <p className="text-xs text-muted-foreground">{LAB.rule}</p>
        <p className="text-xs text-muted-foreground">{LAB.moisture}</p>
      </>
    )
  }
  return (
    <section className="flex flex-col gap-3">
      <LabHeader />
      {body}
    </section>
  )
}
