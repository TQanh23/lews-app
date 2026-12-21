import axios from "axios"
import type { components } from "./types"

export type Schemas = components["schemas"]
export type Status = Schemas["Status"]
export type Node = Schemas["Node"]
export type AlertPage = Schemas["AlertPage"]
export type Meta = Schemas["Meta"]

// Same origin: Vite proxies /api in dev, nginx (step 8) in the image.
export const api = axios.create({ baseURL: "/api", timeout: 10_000 })

export const getStatus = () => api.get<Status>("/status").then((r) => r.data)
export const getNodes = () => api.get<Node[]>("/nodes").then((r) => r.data)
export const getMeta = () => api.get<Meta>("/meta").then((r) => r.data)
export const getAlerts = (params: { limit?: number; node_id?: string; status?: string; cursor?: string } = {}) =>
  api.get<AlertPage>("/alerts", { params }).then((r) => r.data)
