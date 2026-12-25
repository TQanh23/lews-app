import type { ReactNode } from "react"
import type { LevelInfo, NodeState } from "@/api/client"
import { useMapInfo } from "@/api/hooks"
import { LAYER_TITLES, lsaRule, lsaText, SENSOR, why } from "@/lib/layers"
import { LevelBadge } from "./LevelBadge"

function Layer({ title, color, value, children }: { title: string; color: string; value: string; children: ReactNode }) {
  return (
    <div className="rounded-md border border-l-8 p-3" style={{ borderLeftColor: color }}>
      <h2 className="text-xs text-muted-foreground">{title}</h2>
      <div className="mt-1 text-lg leading-tight font-semibold">{value}</div>
      <p className="mt-1 text-xs text-muted-foreground">{children}</p>
    </div>
  )
}

/** m17_4: what the sensors say, how susceptible the place is, and the level the two give together. */
export function TwoLayers({ state, lsa, levels }: { state: NodeState; lsa: string | null; levels: Record<string, LevelInfo> }) {
  const lsaColor = useMapInfo().data?.class_colors[lsa ?? ""]?.color ?? "#BDC3C7"
  return (
    <div className="flex flex-col gap-2">
      <div className="grid gap-3 md:grid-cols-3">
        <Layer title={LAYER_TITLES.sensor} color={SENSOR[state.temporal_class].color} value={SENSOR[state.temporal_class].label}>
          WSR (ẩm 60 cm và mưa 72 h) {state.wsr_alarm ? "bật" : "tắt"} · nghiêng W3 {state.w3_alarm ? "bật" : "tắt"} · cảm biến{" "}
          {state.health_ok ? "OK" : "không OK"}
        </Layer>
        <Layer title={LAYER_TITLES.lsa} color={lsaColor} value={lsaText(lsa)}>
          {lsaRule(lsa)}
        </Layer>
        <section aria-label={LAYER_TITLES.fused}>
          <LevelBadge level={state.level} when={state.ts_utc} levels={levels} />
        </section>
      </div>
      <p className="text-sm">{why(state.temporal_class, lsa)}</p>
    </div>
  )
}
