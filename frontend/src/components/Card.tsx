import type { ReactNode } from "react"
import { cn } from "@/lib/utils"

export function Card({ title, aside, children, className }: { title?: ReactNode; aside?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cn("flex min-w-0 flex-col gap-4 rounded-xl bg-card p-5", className)}>
      {title && (
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-base font-semibold">{title}</h2>
          {aside}
        </div>
      )}
      {children}
    </section>
  )
}

/** The rest of a page, closed until asked for. */
export function More({ title, children, open }: { title: string; children: ReactNode; open?: boolean }) {
  return (
    <details open={open} className="text-sm text-muted-foreground">
      <summary className="w-fit cursor-pointer py-1 hover:text-foreground">{title}</summary>
      <div className="mt-2 flex flex-col gap-3">{children}</div>
    </details>
  )
}
