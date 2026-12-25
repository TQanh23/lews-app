import { useMemo, useState } from "react"
import { useAreaBulletin, useDistricts, useLevels, useMapInfo, useNodes, useSensorLevels } from "@/api/hooks"
import { AreaHeading, AreaPanel } from "@/components/AreaPanel"
import { ProvinceMap } from "@/components/ProvinceMap"
import { SourceLines } from "@/components/SourceLines"
import { Swatches } from "@/components/Swatches"
import { alertedNames } from "@/lib/area"
import { AREA, CLASS_RULE, DISTRICT_NOTE, NOT_WARNING, OUTSIDE_SHARE, PROVINCE, SUSC } from "@/lib/labels"
import { cn } from "@/lib/utils"

interface DistrictOption {
  name: string
  fit?: [[number, number], [number, number]]
}

export function MapPage() {
  const { data: nodes, isPending, isError } = useNodes()
  const levels = useLevels()
  const sensorLevels = useSensorLevels()
  const area = useAreaBulletin()
  const mapInfo = useMapInfo().data
  const districts = useDistricts().data
  const [district, setDistrict] = useState<string>(PROVINCE)

  const districtOptions = useMemo<DistrictOption[]>(() => {
    const out: DistrictOption[] = []
    for (const f of districts?.features ?? []) {
      const p = (f.properties ?? {}) as { name_vn?: string; bbox?: number[] }
      if (!p.name_vn) continue
      const b = p.bbox
      const fit: [[number, number], [number, number]] | undefined =
        Array.isArray(b) && b.length === 4 ? [[b[1], b[0]], [b[3], b[2]]] : undefined
      out.push({ name: p.name_vn, fit })
    }
    return out.sort((a, b) => a.name.localeCompare(b.name, "vi"))
  }, [districts])

  const fit = useMemo(
    () => (district === PROVINCE ? undefined : districtOptions.find((d) => d.name === district)?.fit),
    [district, districtOptions],
  )

  const classEntries = Object.entries(mapInfo?.class_colors ?? {})

  return (
    <section className="flex flex-col gap-3">
      <h1 className="text-xl font-semibold">Bản đồ</h1>
      {isPending ? (
        <p className="text-sm text-muted-foreground">Đang tải…</p>
      ) : isError && !nodes ? (
        <p className="text-sm text-destructive">Không tải được danh sách nút.</p>
      ) : (
        <div className={cn("flex flex-col gap-3", isError && "opacity-60")}>
          {districtOptions.length > 0 && (
            <div className="flex items-center gap-2 text-sm">
              <label htmlFor="district-select" className="font-medium">
                Phóng tới huyện
              </label>
              <select
                id="district-select"
                value={district}
                onChange={(e) => setDistrict(e.target.value)}
                title="Khung bản đồ theo ranh giới huyện cũ (GAUL 2015). Phóng to (zoom ≥ 11) để thấy ảnh 30 m."
                className="rounded-md border bg-background px-2.5 py-1.5 text-sm"
              >
                <option value={PROVINCE}>{PROVINCE}</option>
                {districtOptions.map((d) => (
                  <option key={d.name} value={d.name}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="grid gap-4 lg:grid-cols-[3fr_1fr]">
            <div className="flex flex-col gap-2">
              <ProvinceMap nodes={nodes ?? []} levels={levels} height={560} fit={fit} legendOpen alerted={alertedNames(area.bulletin)} />
              {mapInfo && (
                <p className="text-xs text-muted-foreground">
                  {`Nền: ${SUSC}, lsa2_8 Yên Bái, chiếu WGS84, giảm độ phân giải ${mapInfo.downscale_factor}× (m16_1 D7); không dùng bản đồ nền trực tuyến.`}
                  {mapInfo.hi
                    ? ` Phóng to tới zoom ≥ ${mapInfo.hi.zoom_min} thì nền đổi sang ảnh 30 m gốc (m16_11).`
                    : ""}
                  {districtOptions.length > 0 ? ` ${DISTRICT_NOTE}` : ""}
                </p>
              )}
            </div>

            <div className="flex flex-col gap-3 text-sm">
              <div className="flex flex-col gap-1">
                <div>
                  <strong>{SUSC}</strong> (nền, lsa2_8)
                </div>
                {classEntries.map(([k, v]) => (
                  <Swatches key={k} items={[[v.color, `${k}: ${CLASS_RULE[k] ?? ""}`]]} />
                ))}
                <p className="mt-1 text-[0.8em] text-muted-foreground">
                  {`${NOT_WARNING} Nhạt hơn: ngoài miền huấn luyện (${OUTSIDE_SHARE} % diện tích hợp lệ, kém tin cậy hơn). Trống: nước (hồ Thác Bà, sông Hồng) hoặc thiếu dữ liệu. Nền dùng lại vài màu của mức nút (m16_1 D7) nhưng không phải mức của nút.`}
                </p>
              </div>

              <p>{AREA.legend}</p>

              <div className="flex flex-col gap-1">
                <div>
                  <strong>Mức của nút</strong> (vòng tròn viền đen)
                </div>
                {sensorLevels.map((l) => (
                  <Swatches key={l.code} items={[[l.color, `${l.code} (${l.name})`]]} />
                ))}
              </div>

              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b text-xs text-muted-foreground">
                      <th className="py-1.5 pr-3 font-medium">nút</th>
                      <th className="py-1.5 font-medium">mức</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(nodes ?? []).map((n) => (
                      <tr key={n.node_id} className="border-b">
                        <td className="py-1.5 pr-3">{n.node_id}</td>
                        <td className="py-1.5">{n.state?.level ?? "–"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}
      <AreaHeading />
      <AreaPanel area={area} />
      <SourceLines keys={["node", "rain", "site"]} />
    </section>
  )
}
