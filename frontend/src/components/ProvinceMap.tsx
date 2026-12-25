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
import { SUSC } from "@/lib/labels"
import { LAYER_TITLES, lsaText, sensorText } from "@/lib/layers"
import { vn } from "@/lib/time"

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

function DistrictTooltip({ p }: { p: DistrictProps }) {
  return (
    <div className="text-xs leading-snug">
      <div>
        <strong>{p.name_vn}</strong> (huyện cũ)
      </div>
      <div>Diện tích hợp lệ: {fmt(p.valid_area_km2, 0)} km²</div>
      <div>Trong 10 % điểm cao nhất tỉnh (High): {fmt(100 * p.share_top10, 1)} %</div>
      <div>Trong 20 % điểm cao nhất (High + Medium): {fmt(100 * p.share_top20, 1)} %</div>
      <div>Ngoài miền huấn luyện: {fmt(100 * p.share_outside_domain, 1)} %</div>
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
}: {
  nodes: Node[]
  levels: Record<string, LevelInfo>
  height: number
  fit?: [[number, number], [number, number]]
  legendOpen?: boolean
}) {
  const info = useMapInfo().data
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
        Đang tải bản đồ…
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
      className="w-full rounded-md border"
      style={{ height }}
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
            {districtItems.map((item) => (
              <GeoJSON
                key={item.key}
                data={item.feature}
                style={{ color: "#222222", weight: 1.5, fill: true, fillOpacity: 0 }}
                eventHandlers={{
                  mouseover: (e) => (e.target as L.GeoJSON).setStyle({ weight: 3 }),
                  mouseout: (e) => (e.target as L.GeoJSON).setStyle({ weight: 1.5 }),
                }}
              >
                <Tooltip sticky>
                  <DistrictTooltip p={item.props} />
                </Tooltip>
              </GeoJSON>
            ))}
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
                    <Tooltip>{`${n.node_id}: sensor ${sensorText(n.state?.temporal_class).toLowerCase()} · LSA ${lsaText(n.spatial_class).toLowerCase()} · mức ${lev ?? "–"}`}</Tooltip>
                    <Popup>
                      <div className="text-xs leading-snug">
                        <div>
                          <strong>{n.node_id}</strong>
                        </div>
                        <div>{LAYER_TITLES.sensor}: {sensorText(n.state?.temporal_class)}</div>
                        <div>{LAYER_TITLES.lsa}: {lsaText(n.spatial_class)}</div>
                        <div>
                          {LAYER_TITLES.fused}: <strong>{lev ?? "–"}</strong>
                        </div>
                        <div>Thời điểm dữ liệu: {vn(n.state?.ts_utc)} (giờ VN)</div>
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
