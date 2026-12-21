import { SourceLines } from "@/components/SourceLines"
import type { SourceKey } from "@/lib/labels"

// shortcut: placeholder pages for step 5; steps 6 and 7 replace each one with the real page.
export function Placeholder({ title, keys }: { title: string; keys?: SourceKey[] }) {
  return (
    <section className="flex flex-col gap-3">
      <h1 className="text-xl font-semibold">{title}</h1>
      <p className="text-sm text-muted-foreground">Trang đang được xây dựng.</p>
      <SourceLines keys={keys} />
    </section>
  )
}
