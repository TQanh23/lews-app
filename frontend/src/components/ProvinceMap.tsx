import { useEffect, useMemo, useRef, useState } from "react"
import L, { type LatLngBoundsExpression } from "leaflet"
import "leaflet/dist/leaflet.css"
import {
  CircleMarker,
  GeoJSON,
  ImageOverlay,
  LayerGroup,
  LayersControl,
  MapContainer,
  Marker,
  Popup,
  Tooltip,
  useMap,
  useMapEvents,
} from "react-leaflet"
import type { LevelInfo, MapInfo, Node } from "@/api/client"
import { useDistricts, useMapInfo } from "@/api/hooks"
import { fmt } from "@/lib/format"
import { AREA, CLASS_VI, SUSC, nodeName } from "@/lib/labels"
import { vn } from "@/lib/time"
import { useLevelName } from "./Names"
import { Swatches } from "./Swatches"

interface DistrictProps {
  name_vn: string
  valid_area_km2: number
  share_top10: number
  share_top20: number
  share_outside_domain: number
  label_lat: number
  label_lon: number
}

function SuscOverlay({ info }: { info: MapInfo }) {
  const [zoom, setZoom] = useState(0)
  const map = useMapEvents({
    zoomend: () => setZoom(map.getZoom()),
  })
  useEffect(() => {
    map.whenReady(() => setZoom(map.getZoom()))
  }, [map])
  const showHi = info.hi != null && zoom >= info.hi.zoom_min
  return showHi && info.hi ? (
    <ImageOverlay key="hi" url={info.hi.url} bounds={info.hi.bounds as LatLngBoundsExpression} className="lews-px" />
  ) : (
    <ImageOverlay key="base" url={info.base_png} bounds={info.bounds as LatLngBoundsExpression} />
  )
}

function labelIcon(name: string) {
  const el = document.createElement("div")
  el.className = "lews-lbl"
  el.textContent = name
  return L.divIcon({ className: "", html: el, iconSize: [110, 18], iconAnchor: [55, 9] })
}

const ALERTED = "#1D4ED8" // not a colour of the LSA classes or the levels

function DistrictTooltip({ p, alerted }: { p: DistrictProps; alerted: boolean }) {
  return (
    <div className="text-xs leading-snug">
      <div>
        <strong>{p.name_vn}</strong> (huyện cũ)
      </div>
      {alerted && <strong>{AREA.mapTooltip}</strong>}
      <div>Diện tích có dữ liệu: {fmt(p.valid_area_km2, 0)} km²</div>
      <div>Nhạy cảm cao: {fmt(100 * p.share_top10, 1)} %</div>
      <div>Nhạy cảm cao và trung bình: {fmt(100 * p.share_top20, 1)} %</div>
      <div>Vùng kém tin cậy: {fmt(100 * p.share_outside_domain, 1)} %</div>
      <div className="text-[0.85em]">Mô tả bản đồ, không phải xếp hạng rủi ro.</div>
    </div>
  )
}

function FitBounds({ fit, fallback }: { fit?: [[number, number], [number, number]]; fallback: LatLngBoundsExpression }) {
  const map = useMap()
  const mounted = useRef(false)
  useEffect(() => {
    if (!mounted.current) {
      mounted.current = true
      if (!fit) return
    }
    map.fitBounds(fit ?? fallback, { padding: [12, 12] })
  }, [map, fit, fallback])
  return null
}

export function ProvinceMap({
  nodes,
  levels,
  height,
  fit,
  legendOpen = false,
  alerted = [],
}: {
  nodes: Node[]
  levels: Record<string, LevelInfo>
  height: number
  fit?: [[number, number], [number, number]]
  legendOpen?: boolean
  /** former districts of the area alert (m17_5) */
  alerted?: string[]
}) {
  const levelName = useLevelName()
  const { data: info, isError } = useMapInfo()
  const districts = useDistricts().data

  const districtItems = useMemo(
    () =>
      (districts?.features ?? []).map((f, i) => {
        const p = (f.properties ?? {}) as Partial<DistrictProps>
        const name = p.name_vn ?? ""
        return {
          key: name || String(i),
          feature: f,
          props: p as DistrictProps,
          icon: p.label_lat != null && p.label_lon != null ? labelIcon(name) : null,
        }
      }),
    [districts],
  )

  if (!info) {
    return (
      <div className="flex items-center justify-center rounded-md border text-sm text-muted-foreground" style={{ height }}>
        {isError ? "Không tải được bản đồ, đang thử lại." : "Đang tải bản đồ…"}
      </div>
    )
  }

  return (
    <MapContainer
      bounds={info.bounds as LatLngBoundsExpression}
      boundsOptions={{ padding: [12, 12] }}
      zoomSnap={0.25}
      maxZoom={15}
      scrollWheelZoom
      className="isolate w-full rounded-lg"
      style={{ height: `min(${height}px, 100vw)` }}
    >
      <FitBounds fit={fit} fallback={info.bounds as LatLngBoundsExpression} />
      <LayersControl position="topright" collapsed={!legendOpen}>
        <LayersControl.Overlay checked name={SUSC}>
          <LayerGroup>
            <SuscOverlay info={info} />
          </LayerGroup>
        </LayersControl.Overlay>
        <LayersControl.Overlay checked name="Ranh giới huyện cũ">
          <LayerGroup>
            {districtItems.map((item) => {
              const on = alerted.includes(item.props.name_vn)
              const weight = on ? 4 : 1.5
              return (
              <GeoJSON
                key={item.key}
                data={item.feature}
                style={{ color: on ? ALERTED : "#222222", weight, fill: true, fillColor: ALERTED, fillOpacity: on ? 0.15 : 0 }}
                eventHandlers={{
                  mouseover: (e) => (e.target as L.GeoJSON).setStyle({ weight: weight + 1.5 }),
                  mouseout: (e) => (e.target as L.GeoJSON).setStyle({ weight }),
                }}
              >
                <Tooltip sticky>
                  <DistrictTooltip p={item.props} alerted={on} />
                </Tooltip>
              </GeoJSON>
              )
            })}
            {districtItems.map(
              (item) =>
                item.icon && (
                  <Marker
                    key={`${item.key}-lbl`}
                    position={[item.props.label_lat, item.props.label_lon]}
                    interactive={false}
                    icon={item.icon}
                  />
                ),
            )}
          </LayerGroup>
        </LayersControl.Overlay>
        <LayersControl.Overlay checked name="Nút">
          <LayerGroup>
            {nodes
              .filter((n): n is Node & { site: NonNullable<Node["site"]> } => n.site != null)
              // two nodes can be a few hundred metres apart: the worst level is drawn last, on top
              .sort((a, b) => (levels[a.state?.level ?? ""]?.level ?? -1) - (levels[b.state?.level ?? ""]?.level ?? -1))
              .map((n) => {
                const lev = n.state?.level
                const fillColor = (lev && levels[lev]?.color) || "#FFFFFF"
                return (
                  <CircleMarker
                    key={n.node_id}
                    center={[n.site.lat, n.site.lon]}
                    radius={8}
                    pathOptions={{ color: "#000000", weight: 2, fill: true, fillColor, fillOpacity: 1 }}
                  >
                    <Tooltip>{`${nodeName(n.node_id)}: ${levelName(lev)}`}</Tooltip>
                    <Popup>
                      <div className="text-xs leading-snug">
                        <div>
                          <strong title={n.node_id}>{nodeName(n.node_id)}</strong>
                        </div>
                        <div>
                          Mức: <strong title={lev}>{levelName(lev)}</strong>
                        </div>
                        <div>Thời điểm: {vn(n.state?.ts_utc)} (giờ VN)</div>
                      </div>
                    </Popup>
                  </CircleMarker>
                )
              })}
          </LayerGroup>
        </LayersControl.Overlay>
      </LayersControl>
    </MapContainer>
  )
}

/** The classes of the terrain layer in one line. They are not warning levels. */
export function ClassLegend({ alerted = false }: { alerted?: boolean }) {
  const colors = Object.entries(useMapInfo().data?.class_colors ?? {})
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
      <span className="text-muted-foreground">Địa hình nhạy cảm:</span>
      <Swatches items={colors.map(([k, v]) => [v.color, <span title={k}>{CLASS_VI[k] ?? k}</span>])} />
      <span className="text-muted-foreground">Chấm tròn viền đen: nút cảm biến</span>
      {alerted && <span className="text-muted-foreground">{AREA.legend}</span>}
    </div>
  )
}
