import { useMemo, useState } from "react"
import { useAreaBulletin, useDistricts, useLevels, useNodes } from "@/api/hooks"
import { Card, More } from "@/components/Card"
import { DistrictList } from "@/components/DistrictList"
import { ClassLegend, ProvinceMap } from "@/components/ProvinceMap"
import { alertedNames } from "@/lib/area"
import { CLASS_RULE, MAP_MORE, NOT_WARNING, OUTSIDE_SHARE, SOURCE_LINES } from "@/lib/labels"

type Box = [[number, number], [number, number]]

export function MapPage() {
  const nodes = useNodes().data
  const levels = useLevels()
  const area = useAreaBulletin()
  const alerted = alertedNames(area.bulletin)
  const districts = useDistricts().data
  const [chosen, setChosen] = useState<string>()

  const fit = useMemo<Box | undefined>(() => {
    const p = districts?.features.find((f) => f.properties?.name_vn === chosen)?.properties as { bbox?: number[] } | undefined
    const b = p?.bbox
    return b?.length === 4 ? [[b[1], b[0]], [b[3], b[2]]] : undefined
  }, [districts, chosen])

  return (
    <div className="flex flex-col gap-5">
      <h1 className="text-2xl font-semibold">Bản đồ</h1>
      <div className="grid items-start gap-5 lg:grid-cols-[1.7fr_1fr]">
        <Card className="gap-3 p-3">
          <ProvinceMap nodes={nodes ?? []} levels={levels} height={600} fit={fit} alerted={alerted} />
          <div className="flex flex-col gap-2 px-2 pb-1">
            <ClassLegend alerted={alerted.length > 0} />
            <More title={MAP_MORE.title}>
              <p>{`${CLASS_RULE} ${NOT_WARNING}`}</p>
              <p>{MAP_MORE.text(OUTSIDE_SHARE)}</p>
              <p>{SOURCE_LINES.site}</p>
            </More>
          </div>
        </Card>
        <DistrictList area={area} chosen={chosen} onChoose={setChosen} />
      </div>
    </div>
  )
}
