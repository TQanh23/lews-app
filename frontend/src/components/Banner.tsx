import { useStatus } from "@/api/hooks"
import { BANNERS } from "@/lib/labels"

/** ops.banner: the honest-label banner of every page; replay text until the mode is known (as ops._mode). */
export function Banner() {
  const mode = useStatus().data?.mode ?? "replay"
  return (
    <div role="note" className="rounded-md border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
      <span aria-hidden="true">⚠️ </span>
      {BANNERS[mode]}
    </div>
  )
}
