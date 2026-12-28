import { useMeta, useSensorLevels } from "@/api/hooks"
import { LevelName, useLevelName } from "@/components/Names"
import { SourceLines } from "@/components/SourceLines"
import { Swatches } from "@/components/Swatches"
import { ABOUT, AREA, SENSOR } from "@/lib/labels"

const SENSOR_CLASSES = ["Low", "Medium", "High", "UNKNOWN"] as const

function Box({ label }: { label: string }) {
  return (
    <div className="rounded-md border bg-[#F5F5F5] px-2.5 py-1.5 text-center text-xs whitespace-pre-line">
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

function Table({ title, head, rows }: { title: string; head: readonly string[]; rows: readonly (readonly string[])[] }) {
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
                <td key={i} className="py-1.5 pr-3">{i === 0 ? c : <code className="text-xs">{c}</code>}</td>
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
  const sensorLevels = useSensorLevels()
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
    <section className="flex flex-col gap-4">
      <h1 className="text-xl font-semibold">Giới thiệu</h1>

      <div className="flex flex-col gap-2">
        <h2 className="text-base font-semibold">{AREA.title}</h2>
        <p className="text-sm">{AREA.rule(String(meta?.wsr.r_mm ?? "–"), 72)}</p>
        <p className="text-sm">{AREA.limits}</p>
      </div>

      <div className="flex flex-col gap-2">
        <h2 className="text-base font-semibold">{SENSOR.title}</h2>
        <p className="text-sm">{SENSOR.intro}</p>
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
      </div>

      <div className="flex flex-col gap-2">
        <h2 className="text-base font-semibold">{ABOUT.headings.levels}</h2>
        {metaPlaceholder ?? (
          <Swatches
            items={sensorLevels.map((l) => [l.color, <LevelName code={l.code} />])}
          />
        )}
        {metaPlaceholder ?? (
          <div className="overflow-x-auto">
            <table aria-label={ABOUT.headings.levels} className="w-full max-w-3xl border-collapse text-left text-sm">
              <thead>
                <tr className="border-b text-xs text-muted-foreground">
                  {ABOUT.levelHeaders.map((h) => (
                    <th key={h} className="py-2 pr-3 font-medium">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {SENSOR_CLASSES.map((t) => (
                  <tr key={t} className="border-b">
                    <td className="py-1.5 pr-3">{ABOUT.temp[t]}</td>
                    <td className="py-1.5"><LevelName code={meta?.sensor_levels[t]} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="flex flex-col gap-2">
        <h2 className="text-base font-semibold">{ABOUT.headings.notify}</h2>
        {metaPlaceholder ?? (
          <ul className="list-disc space-y-1 pl-5 text-sm">
            {ABOUT.notifyList(
              levelName(meta?.notify.min_level as string | undefined),
              String(meta?.notify.cooldown_h ?? "–"),
              String(meta?.notify.max_messages_per_run ?? "–"),
            ).map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
        )}
      </div>

      <div className="flex flex-col gap-2">
        <h2 className="text-base font-semibold">{ABOUT.headings.limits}</h2>
        <ul className="list-disc space-y-1 pl-5 text-sm">
          {ABOUT.limits.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </div>

      <div className="flex flex-col gap-2">
        <SourceLines keys={["node", "rain", "clock", "site"]} open />
        <p className="text-xs text-muted-foreground">{ABOUT.lsa}</p>
      </div>

      <details className="rounded-md border px-4 py-3 text-sm">
        <summary className="cursor-pointer font-medium">{ABOUT.headings.tech}</summary>
        <div className="mt-3 flex flex-col gap-4">
          <Table title={ABOUT.headings.codes} head={ABOUT.codeHeaders} rows={[...(meta?.levels ?? []).map((l) => [levelName(l.code), l.code]), ...ABOUT.codes]} />
          <Table title={ABOUT.headings.params} head={ABOUT.paramHeaders} rows={params} />
        </div>
      </details>
    </section>
  )
}
