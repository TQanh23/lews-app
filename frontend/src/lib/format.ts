/** Vietnamese number format: dot for thousands, comma for decimals; "–" when missing. */
export function fmt(x: number | null | undefined, d = 1): string {
  return x == null || Number.isNaN(x)
    ? "–"
    : x.toLocaleString("vi-VN", { minimumFractionDigits: d, maximumFractionDigits: d })
}
