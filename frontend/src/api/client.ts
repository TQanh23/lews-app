import axios from "axios"
import type { FeatureCollection } from "geojson"
import type { components } from "./types"

export type Schemas = components["schemas"]
export type Status = Schemas["Status"]
export type Node = Schemas["Node"]
export type NodeState = Schemas["NodeState"]
export type States = Schemas["States"]
export type Area = Schemas["Area"]
export type Alert = Schemas["Alert"]
export type AlertPage = Schemas["AlertPage"]
export type Meta = Schemas["Meta"]
export type LevelInfo = Schemas["LevelInfo"]
export type MapInfo = Schemas["MapInfo"]

// Same origin: Vite proxies /api in dev, nginx (step 8) in the image.
export const api = axios.create({ baseURL: "/api", timeout: 10_000 })

export const getStatus = () => api.get<Status>("/status").then((r) => r.data)
export const getNodes = () => api.get<Node[]>("/nodes").then((r) => r.data)
export const getNodeStates = (id: string, days: number) =>
  api.get<States>(`/nodes/${encodeURIComponent(id)}/states`, { params: { days } }).then((r) => r.data)
export const getMeta = () => api.get<Meta>("/meta").then((r) => r.data)
export const getArea = () => api.get<Area>("/area").then((r) => r.data)
export const getMapInfo = () => api.get<MapInfo>("/map").then((r) => r.data)
export const getDistricts = () => api.get<FeatureCollection>("/map/districts").then((r) => r.data)
export const getAlerts = (
  params: { limit?: number; node_id?: string; run_id?: number; runs?: "latest" | "earlier"; status?: string; include_backfill?: boolean; cursor?: string } = {},
) => api.get<AlertPage>("/alerts", { params }).then((r) => r.data)
