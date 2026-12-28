import { useState, type ReactNode } from "react"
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

/** The rest of a page, closed until asked for. `lazy`: the content (and its requests) starts at the first opening. */
export function More({ title, children, open, lazy }: { title: string; children: ReactNode; open?: boolean; lazy?: boolean }) {
  const [opened, setOpened] = useState(!lazy)
  return (
    <details open={open} onToggle={() => setOpened(true)} className="text-sm text-muted-foreground">
      <summary className="w-fit cursor-pointer py-1 hover:text-foreground">{title}</summary>
      <div className="mt-2 flex flex-col gap-3">{opened && children}</div>
    </details>
  )
}
