import { useStatus } from "@/api/hooks"
import { BANNERS } from "@/lib/labels"

/** ops.banner: the honest-label banner of every page; replay text until the mode is known (as ops._mode). */
export function Banner() {
  return <BannerBox text={BANNERS[useStatus().data?.mode ?? "replay"]} />
}

export function BannerBox({ text }: { text: string }) {
  return (
    <div role="note" className="rounded-md border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
      <span aria-hidden="true">⚠️ </span>
      {text}
    </div>
  )
}
