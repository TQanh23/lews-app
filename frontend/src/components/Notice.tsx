import type { ReactNode } from "react"
import { useStatus } from "@/api/hooks"
import { BANNER_MORE, BANNERS, MORE, SOURCE_LINES, SOURCE_TITLE, expandKeys } from "@/lib/labels"
import { ServiceTiles } from "./ServiceTiles"
import { StatusBar } from "./StatusBar"

/** One strip on every page: what the data are (always readable) and whether they still arrive; the rest on demand. */
export function Notice() {
  const s = useStatus().data
  const mode = s?.mode ?? "replay"
  return (
    <details className="rounded-lg bg-amber-50 text-sm text-amber-950">
      <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-x-6 gap-y-1 px-4 py-2 [&::-webkit-details-marker]:hidden">
        <span role="note">{BANNERS[mode]}</span>
        <span className="flex flex-wrap items-center gap-x-4">
          <StatusBar />
          <span className="underline underline-offset-4">{MORE}</span>
        </span>
      </summary>
      <div className="flex flex-col gap-4 border-t border-amber-200 px-4 py-4">
        <p>{BANNER_MORE[mode]}</p>
        {s != null && s.speeds_h_per_s.length > 0 && <p>{`Đang tua nhanh ${s.speeds_h_per_s.map((v) => String(v).replace(".", ",")).join("/")} giờ mỗi giây.`}</p>}
        <div>
          <b>{SOURCE_TITLE}</b>
          <ul className="mt-1 list-disc space-y-0.5 pl-5">
            {expandKeys(["node", "rain", "clock", "site"], mode, s?.replay_now ?? false).map((k) => <li key={k}>{SOURCE_LINES[k]}</li>)}
          </ul>
        </div>
        <ServiceTiles />
      </div>
    </details>
  )
}

export function NoticeBox({ children }: { children: ReactNode }) {
  return <div role="note" className="rounded-lg bg-amber-50 px-4 py-2 text-sm text-amber-950">{children}</div>
}
