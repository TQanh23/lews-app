import { useLevels } from "@/api/hooks"
import { LEVEL_NAME, nodeName, SIM } from "@/lib/labels"

/** The Vietnamese name of a level: LEVEL_NAME, else the config's; an unknown code is shown as it is. */
export function useLevelName(): (code: string | null | undefined) => string {
  const levels = useLevels()
  return (code) => (code ? (LEVEL_NAME[code] ?? levels[code]?.name ?? code) : "–")
}

/** A level by name, its code as the tooltip. */
export function LevelName({ code, dot = false }: { code: string | null | undefined; dot?: boolean }) {
  const name = useLevelName()
  const color = useLevels()[code ?? ""]?.color
  if (!code) return <>–</>
  return (
    <span title={code} className="inline-flex items-center gap-1.5">
      {dot && <span aria-hidden="true" className="inline-block size-2.5 shrink-0 rounded-full" style={{ background: color }} />}
      {name(code)}
    </span>
  )
}

export function Tag({ children }: { children: string }) {
  return <span className="rounded-full bg-muted px-1.5 py-0.5 text-xs whitespace-nowrap text-muted-foreground">{children}</span>
}

/** A node of the live loop by name, its id as the tooltip. They are all simulated (invariant 4). */
export function NodeName({ id, tag = false }: { id: string | null | undefined; tag?: boolean }) {
  return (
    <>
      <span title={id ?? undefined}>{nodeName(id)}</span>
      {tag && id && <> <Tag>{SIM}</Tag></>}
    </>
  )
}
