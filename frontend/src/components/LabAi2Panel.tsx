import { useLabAi2, type Ai2Class } from "@/api/lab"
import { fmt } from "@/lib/format"
import { LAB } from "@/lib/labels"
import { vnClock } from "@/lib/time"

const CLASSES: Ai2Class[] = ["Normal", "Warning", "Critical"]

/** m17_6: AI2 of Anh Nhật next to the tilt rule, one cell per packet. Never an alert, never a level. */
export function LabAi2Panel({ id }: { id: number }) {
  const { data, isError } = useLabAi2(id)
  const n = data?.status === "OK" ? data.label.length : 0
  let body
  if (isError || data?.status === "OFF") body = <p className="text-sm text-muted-foreground">{LAB.ai2.off}</p>
  else if (data?.status !== "OK" || n === 0) body = <p className="text-sm text-muted-foreground">Đang tải…</p>
  else {
    const last = data.label[n - 1]
    body = (
      <>
        <p className="text-sm">
          Lần đo cuối: lớp <b>{last}</b>
          {` (xác suất ${fmt(data.proba[last][n - 1], 2)}, lúc ${vnClock(data.ts_utc[n - 1])}). ${LAB.ai2.domain(data.in_domain.filter((x) => !x).length, n)}`}
        </p>
        <div role="img" aria-label="Lớp AI2 theo từng lần đo" className="flex h-6 w-full overflow-hidden rounded-sm border">
          {data.label.map((c, i) => (
            <span
              key={data.ts_utc[i]}
              className="flex-1"
              style={{ background: LAB.ai2.colors[c] }}
              title={`${vnClock(data.ts_utc[i])} · ${c} · ${fmt(data.proba[c][i], 2)}`}
            />
          ))}
        </div>
        <ul aria-label="Số lần đo theo lớp AI2" className="flex flex-wrap gap-4 text-xs">
          {CLASSES.map((c) => (
            <li key={c} className="flex items-center gap-1.5">
              <span aria-hidden="true" className="inline-block size-3 rounded-sm border" style={{ background: LAB.ai2.colors[c] }} />
              {`${c}: ${data.label.filter((x) => x === c).length} lần đo`}
            </li>
          ))}
        </ul>
      </>
    )
  }
  return (
    <section aria-label={LAB.ai2.title} className="flex flex-col gap-2">
      <h2 className="text-base font-semibold">{LAB.ai2.title}</h2>
      {body}
      <p className="text-xs text-muted-foreground">{LAB.ai2.note}</p>
    </section>
  )
}
