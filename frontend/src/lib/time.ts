// ops.vn: Vietnam time (UTC+7, no DST) as dd/MM/yyyy HH:mm; "–" when missing.
const OFFSET_MS = 7 * 3600 * 1000
const p2 = (n: number) => String(n).padStart(2, "0")

/** API datetimes are UTC; a string without a zone is read as UTC. */
export function parseUtc(t: string): Date {
  return new Date(/[zZ]|[+-]\d\d:?\d\d$/.test(t) ? t : `${t}Z`)
}

function local(t: string | null | undefined): Date | null {
  if (!t) return null
  const d = parseUtc(t)
  return Number.isNaN(d.getTime()) ? null : new Date(d.getTime() + OFFSET_MS)
}

export function vn(t: string | null | undefined): string {
  const d = local(t)
  if (!d) return "–"
  return `${p2(d.getUTCDate())}/${p2(d.getUTCMonth() + 1)}/${d.getUTCFullYear()} ${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}`
}

export function vnClock(t: string | null | undefined): string {
  const d = local(t)
  return d ? `${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}:${p2(d.getUTCSeconds())}` : "–"
}

export function vnShort(ms: number): string {
  if (Number.isNaN(ms)) return "–"
  const d = new Date(ms + OFFSET_MS)
  return `${p2(d.getUTCDate())}/${p2(d.getUTCMonth() + 1)} ${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}`
}
