import { useState } from "react"
import { useLabSession, useLabSessions } from "@/api/lab"
import { Card, More } from "@/components/Card"
import { LabAi2Panel } from "@/components/LabAi2Panel"
import { LabAlertBar, LabAlertTable, LabSound } from "@/components/LabAlerts"
import { LabChart } from "@/components/LabChart"
import { LabLevelBand } from "@/components/LabLevelBand"
import { NodeTabs } from "@/components/NodeTabs"
import { fmt } from "@/lib/format"
import { LAB } from "@/lib/labels"
import { labNow, noCritical, sourceText } from "@/lib/lab"
import { vn, vnClock } from "@/lib/time"

/** m17_2: the real lab node, live or replayed. m17_3: its own test alerts. m17_8: its own three levels, no level NORMAL..DANGER. */
export function LabPage() {
  const [chosen, setChosen] = useState<number>()
  const sessions = useLabSessions()
  const id = chosen ?? sessions.data?.[0]?.session_id
  const { data: s, isError } = useLabSession(id)
  const now = s && labNow(s)
  const f = s?.forecast
  const p = f?.p[f.p.length - 1]
  const missing = s && noCritical(s)

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-semibold">Nút cảm biến</h1>
        {/* outside the session: it must not go silent when another session loads or the service stops */}
        <LabSound />
      </div>
      <NodeTabs selected="lab" />
      <LabAlertBar />
      {sessions.isError ? (
        <div role="alert" className="flex flex-col gap-2 rounded-xl bg-card p-5 text-sm">
          <b>{LAB.off}</b>
          <span className="text-muted-foreground">{LAB.offHelp}</span>
          <code className="w-fit rounded bg-muted px-2 py-1">{LAB.offCommand}</code>
        </div>
      ) : !sessions.data?.length ? (
        <Card><p className="text-sm text-muted-foreground">{sessions.isPending ? "Đang tải…" : LAB.empty}</p></Card>
      ) : !s ? (
        <Card><p className="text-sm text-muted-foreground">{isError ? "Không tải được phiên đo." : "Đang tải…"}</p></Card>
      ) : (
        <>
          <Card>
            <div className="flex items-start gap-4">
              <span aria-hidden="true" className="mt-1 h-24 w-2 rounded-full" style={{ background: now!.color }} />
              <div>
                <p role="status" className="text-4xl font-semibold">{now!.label}</p>
                <p className="mb-1 text-lg">{now!.note}</p>
                {now!.past && <p className="mb-1 font-medium">{`${now!.past}. ${LAB.pastNote}`}</p>}
                {now!.state && <p className="text-sm">{now!.state}</p>}
                <p className="text-sm">{sourceText(s)}</p>
                <p className="text-sm text-muted-foreground">{`Lần đo cuối lúc ${vnClock(s.last_ts_utc)}`}</p>
              </div>
            </div>
            {f && p != null && <p className="text-sm">{LAB.forecast.now(fmt(p, 2), fmt(f.tau, 2))}</p>}
            {missing && <p className="text-sm font-medium">{missing}</p>}
            <p className="text-sm text-muted-foreground">{f?.mode === "ai" ? LAB.forecast.limit : LAB.cannotTell}</p>
            {s.moisture_mismatch && <p className="text-sm text-amber-900">{LAB.mismatch}</p>}
            <More title="Chi tiết và phiên đo khác">
              <label className="flex w-fit items-center gap-2">
                Phiên đo
                <select className="rounded-lg border bg-background px-2 py-1.5 text-foreground" value={chosen ?? ""} onChange={(e) => setChosen(e.target.value ? Number(e.target.value) : undefined)}>
                  <option value="">Mới nhất</option>
                  {sessions.data.map((x) => (
                    <option key={x.session_id} value={x.session_id}>
                      {`${vn(x.first_ts_utc)} · ${x.transmission === "RADIO" ? "LoRa" : "phát lại"} · ${x.n_packets} lần đo`}
                    </option>
                  ))}
                </select>
              </label>
              <p>{`Số đo nhận / mất: ${s.n_packets} / ${s.n_lost}.`}</p>
              {s.episodes.map((e) => (
                <p key={e.start_utc}>{`Dịch chuyển nhanh từ ${vnClock(e.start_utc)} đến ${vnClock(e.end_utc)}, đổi nhiều nhất ${fmt(e.max_change_deg, 2)}° trong 20 giây.`}</p>
              ))}
              {f?.mode === "ai" && <p>{LAB.forecast.ruleOnlyCount(f.rule_only.length)}</p>}
              <p>{LAB.rule}</p>
              <p>{LAB.moisture}</p>
              <LabAlertTable />
            </More>
          </Card>
          <Card title="Diễn biến">
            <LabChart s={s} />
            <LabLevelBand s={s} />
          </Card>
          <LabAi2Panel id={s.session_id} />
        </>
      )}
    </div>
  )
}
