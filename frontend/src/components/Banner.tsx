import { useStatus } from "@/api/hooks"
import { BANNER_MORE, BANNERS, MORE } from "@/lib/labels"

/** The honest-label banner of every page, one line and the rest on demand; replay text until the mode is known. */
export function Banner() {
  const mode = useStatus().data?.mode ?? "replay"
  return <BannerBox text={BANNERS[mode]} more={BANNER_MORE[mode]} />
}

export function BannerBox({ text, more }: { text: string; more?: string }) {
  return (
    <div role="note" className="rounded-md border border-amber-300 bg-amber-50 px-4 py-2 text-sm text-amber-900">
      <span aria-hidden="true">⚠️ </span>
      {text}
      {more && (
        <details className="inline-block align-top open:block">
          <summary className="ml-2 cursor-pointer underline underline-offset-2">{MORE}</summary>
          <p className="mt-1">{more}</p>
        </details>
      )}
    </div>
  )
}
