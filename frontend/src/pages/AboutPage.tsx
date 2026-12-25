import { Fragment } from "react"
import { useMeta, useSensorLevels } from "@/api/hooks"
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

export function AboutPage() {
  const { data: meta, isPending, isError } = useMeta()
  const sensorLevels = useSensorLevels()

  const metaPlaceholder = isPending ? (
    <p className="text-sm text-muted-foreground">Đang tải…</p>
  ) : isError && !meta ? (
    <p className="text-sm text-destructive">Không tải được thông tin cấu hình.</p>
  ) : null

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
          aria-label="Sơ đồ chuỗi xử lý từ nút cảm biến qua gateway LoRa, kiểm tra chất lượng, luật thời gian WSR/W3 và mưa 10 phút, ra mức của từng nút và gửi tin cho người vận hành cùng giao diện này."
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
            items={sensorLevels.map((l) => [
              l.color,
              <>
                <strong>{l.code}</strong> ({l.name})
              </>,
            ])}
          />
        )}
        <p className="text-sm">
          {ABOUT.order.map(([text, bold], i) =>
            bold ? <strong key={i}>{text}</strong> : <Fragment key={i}>{text}</Fragment>,
          )}
        </p>
        {metaPlaceholder ?? (
          <div className="overflow-x-auto">
            <table aria-label={ABOUT.headings.levels} className="w-full max-w-xl border-collapse text-left text-sm">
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
                    <td className="py-1.5">{meta?.sensor_levels[t] ?? "–"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="text-xs text-muted-foreground">
          {ABOUT.levelSource.map(([text, code], i) =>
            code ? <code key={i}>{text}</code> : <Fragment key={i}>{text}</Fragment>,
          )}
        </p>
      </div>

      <div className="flex flex-col gap-2">
        <h2 className="text-base font-semibold">{ABOUT.headings.notify}</h2>
        {metaPlaceholder ?? (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b text-xs text-muted-foreground">
                  <th className="py-2 pr-3 font-medium">{ABOUT.ruleHeaders[0]}</th>
                  <th className="py-2 font-medium">{ABOUT.ruleHeaders[1]}</th>
                </tr>
              </thead>
              <tbody>
                <tr className="border-b">
                  <td className="py-1.5 pr-3">{ABOUT.ruleLabels.minLevel}</td>
                  <td className="py-1.5">{String(meta?.notify.min_level ?? "–")}</td>
                </tr>
                <tr className="border-b">
                  <td className="py-1.5 pr-3">{ABOUT.ruleLabels.cooldown}</td>
                  <td className="py-1.5">{`${meta?.notify.cooldown_h ?? "–"} ${ABOUT.ruleLabels.cooldownUnit}`}</td>
                </tr>
                <tr className="border-b">
                  <td className="py-1.5 pr-3">{ABOUT.ruleLabels.escalateKey}</td>
                  <td className="py-1.5">{ABOUT.ruleLabels.escalateVal}</td>
                </tr>
                <tr className="border-b">
                  <td className="py-1.5 pr-3">{ABOUT.ruleLabels.degraded}</td>
                  <td className="py-1.5">
                    {meta?.notify.notify_degraded ? ABOUT.ruleLabels.degradedOn : ABOUT.ruleLabels.degradedOff}
                  </td>
                </tr>
                <tr className="border-b">
                  <td className="py-1.5 pr-3">{ABOUT.ruleLabels.cap}</td>
                  <td className="py-1.5">{String(meta?.notify.max_messages_per_run ?? "–")}</td>
                </tr>
                <tr className="border-b">
                  <td className="py-1.5 pr-3">{ABOUT.ruleLabels.channelKey}</td>
                  <td className="py-1.5">{ABOUT.ruleLabels.channelVal}</td>
                </tr>
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="flex flex-col gap-2">
        <h2 className="text-base font-semibold">{ABOUT.headings.params}</h2>
        {metaPlaceholder ?? (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b text-xs text-muted-foreground">
                  <th className="py-2 pr-3 font-medium">{ABOUT.paramHeaders[0]}</th>
                  <th className="py-2 pr-3 font-medium">{ABOUT.paramHeaders[1]}</th>
                  <th className="py-2 font-medium">{ABOUT.paramHeaders[2]}</th>
                </tr>
              </thead>
              <tbody>
                <tr className="border-b">
                  <td className="py-1.5 pr-3">{ABOUT.paramRows.kappa}</td>
                  <td className="py-1.5 pr-3">{String(meta?.wsr.kappa ?? "–")}</td>
                  <td className="py-1.5">{ABOUT.paramRows.yamlSource}</td>
                </tr>
                <tr className="border-b">
                  <td className="py-1.5 pr-3">{ABOUT.paramRows.rMm}</td>
                  <td className="py-1.5 pr-3">{String(meta?.wsr.r_mm ?? "–")}</td>
                  <td className="py-1.5">{ABOUT.paramRows.yamlSource}</td>
                </tr>
                <tr className="border-b">
                  <td className="py-1.5 pr-3">{ABOUT.paramRows.qc}</td>
                  <td className="py-1.5 pr-3">{ABOUT.paramRows.qcVal}</td>
                  <td className="py-1.5">{ABOUT.paramRows.qcSource}</td>
                </tr>
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="flex flex-col gap-2">
        <h2 className="text-base font-semibold">{ABOUT.headings.sources}</h2>
        <SourceLines keys={["node", "rain", "clock", "site"]} />
        <p className="text-sm">{ABOUT.lsa}</p>
      </div>

      <div className="flex flex-col gap-2">
        <h2 className="text-base font-semibold">{ABOUT.headings.limits}</h2>
        <ul className="list-disc space-y-1 pl-5 text-sm">
          {ABOUT.limits.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </div>
    </section>
  )
}
