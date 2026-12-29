import { Fragment } from "react"
import { useMeta } from "@/api/hooks"
import { Card, More } from "@/components/Card"
import { LevelName, useLevelName } from "@/components/Names"
import { ABOUT, AREA, SENSOR } from "@/lib/labels"

const SENSOR_CLASSES = ["Low", "Medium", "High", "UNKNOWN"] as const

function Box({ label }: { label: string }) {
  return (
    <div className="rounded-lg bg-muted px-3 py-2 text-center text-xs whitespace-pre-line">
      {label}
    </div>
  )
}

function Arrow({ dir }: { dir: "→" | "↓" }) {
  return (
    <span aria-hidden="true" className="text-sm text-muted-foreground">
      {dir}
    </span>
  )
}

function Table({ title, head, rows, plain }: { title: string; head: readonly string[]; rows: readonly (readonly string[])[]; plain?: boolean }) {
  return (
    <div className="overflow-x-auto">
      <h3 className="font-medium">{title}</h3>
      <table aria-label={title} className="w-full border-collapse text-left text-sm">
        <thead>
          <tr className="border-b text-xs text-muted-foreground">
            {head.map((h) => (
              <th key={h} className="py-2 pr-3 font-medium">{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.join("|")} className="border-b">
              {r.map((c, i) => (
                <td key={i} className="py-1.5 pr-3">{i === 0 || plain ? c : <code className="text-xs">{c}</code>}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function AboutPage() {
  const { data: meta, isPending, isError } = useMeta()
  const levelName = useLevelName()

  const metaPlaceholder = isPending ? (
    <p className="text-sm text-muted-foreground">Đang tải…</p>
  ) : isError && !meta ? (
    <p className="text-sm text-destructive">Không tải được thông tin cấu hình.</p>
  ) : null

  const p = ABOUT.paramRows
  const params = [
    [p.kappa, String(meta?.wsr.kappa ?? "–"), p.yamlSource],
    [p.rMm, String(meta?.wsr.r_mm ?? "–"), p.yamlSource],
    [p.qc, p.qcVal, p.qcSource],
    [p.level, p.levelVal, p.levelSource],
  ]

  return (
    <div className="flex max-w-4xl flex-col gap-5">
      <h1 className="text-2xl font-semibold">Giới thiệu</h1>

      <Card title={ABOUT.headings.limits}>
        <ul className="list-disc space-y-2 pl-5 text-sm">
          {ABOUT.limits.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </Card>

      <Card title={SENSOR.title}>
        <p className="text-sm">{ABOUT.what}</p>
        <div
          role="img"
          aria-label="Sơ đồ chuỗi xử lý từ nút cảm biến qua gateway LoRa, kiểm tra chất lượng, luật ẩm và mưa, luật nghiêng, ra mức của từng nút và gửi tin cho người vận hành cùng giao diện này."
          className="flex flex-wrap items-end gap-2 pt-1"
        >
          <Box label={ABOUT.diagram.node} />
          <div className="flex items-center self-end pb-2">
            <Arrow dir="→" />
          </div>
          <Box label={ABOUT.diagram.gateway} />
          <div className="flex items-center self-end pb-2">
            <Arrow dir="→" />
          </div>
          <Box label={ABOUT.diagram.qc} />
          <div className="flex items-center self-end pb-2">
            <Arrow dir="→" />
          </div>
          <div className="flex flex-col items-center gap-1">
            <Box label={ABOUT.diagram.rain} />
            <Arrow dir="↓" />
            <Box label={ABOUT.diagram.temporal} />
          </div>
          <div className="flex items-center self-end pb-2">
            <Arrow dir="→" />
          </div>
          <Box label={ABOUT.diagram.level} />
          <div className="flex items-center self-end pb-2">
            <Arrow dir="→" />
          </div>
          <div className="flex flex-col gap-2">
            <Box label={ABOUT.diagram.operator} />
            <Box label={ABOUT.diagram.ui} />
          </div>
        </div>
        <h3 className="mt-2 text-sm font-semibold">{ABOUT.headings.levels}</h3>
        {metaPlaceholder ?? (
          <dl className="grid gap-x-8 gap-y-2 text-sm sm:grid-cols-[auto_1fr]">
            {SENSOR_CLASSES.map((t) => (
              <Fragment key={t}>
                <dt className="font-medium"><LevelName code={meta?.sensor_levels[t]} dot /></dt>
                <dd className="text-muted-foreground">{ABOUT.temp[t]}</dd>
              </Fragment>
            ))}
          </dl>
        )}
        <More title={ABOUT.headings.notify}>
          {metaPlaceholder ?? (
            <ul className="list-disc space-y-1 pl-5">
              {ABOUT.notifyList(
                levelName(meta?.notify.min_level as string | undefined),
                String(meta?.notify.cooldown_h ?? "–"),
                String(meta?.notify.max_messages_per_run ?? "–"),
              ).map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
          )}
        </More>
      </Card>

      <Card title={ABOUT.ai.title}>
        {ABOUT.ai.text.map((t) => <p key={t} className="text-sm">{t}</p>)}
        <Table title={ABOUT.ai.table} head={ABOUT.ai.head} rows={ABOUT.ai.rows} />
        <p className="text-sm text-muted-foreground">{ABOUT.ai.after}</p>
      </Card>

      <Card>
        <Table title={ABOUT.labLevels.title} head={ABOUT.labLevels.head} rows={ABOUT.labLevels.rows} plain />
        {ABOUT.labLevels.notes.map((t) => <p key={t} className="text-sm text-muted-foreground">{t}</p>)}
      </Card>

      <Card title={AREA.title}>
        <p className="text-sm">{AREA.rule(String(meta?.wsr.r_mm ?? "–"), 72)}</p>
        <p className="text-sm text-muted-foreground">{AREA.limits}</p>
        <p className="text-sm text-muted-foreground">{ABOUT.lsa}</p>
      </Card>

      <Card>
        <More title={ABOUT.headings.tech}>
          <Table title={ABOUT.headings.codes} head={ABOUT.codeHeaders} rows={[...(meta?.levels ?? []).map((l) => [levelName(l.code), l.code]), ...ABOUT.codes]} />
          <Table title={ABOUT.headings.params} head={ABOUT.paramHeaders} rows={params} />
        </More>
      </Card>
    </div>
  )
}
