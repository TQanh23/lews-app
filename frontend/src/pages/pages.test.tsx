import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { render, screen } from "@testing-library/react"
import { http, HttpResponse } from "msw"
import { setupServer } from "msw/node"
import { MemoryRouter } from "react-router"
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest"
import type { AlertPage, MapInfo, Meta, Node, States, Status } from "@/api/client"
import { App } from "@/App"
import { isNew } from "@/components/AlertTable"
import { levelRuns } from "@/components/NodeChart"
import { fmt } from "@/lib/format"

vi.mock("@/components/ProvinceMap", () => ({
  ProvinceMap: () => <div data-testid="map" />,
}))

const STATUS: Status = {
  state: "LIVE",
  server_now_utc: "2026-12-21T05:04:09Z",
  db: "sqlite",
  mode: "replay",
  replay_now: false,
  services: [
    { service: "simulator", updated_wall: "2026-12-21T05:04:07Z", age_s: 2, ok: true },
    { service: "worker", updated_wall: "2026-12-21T05:04:07Z", age_s: 2, ok: true },
  ],
  last_packet_age_s: 2,
  replay_data_until_utc: "2017-07-31T20:10:00Z",
  speeds_h_per_s: [1],
  now_runs: [],
}

const META: Meta = {
  levels: [
    { code: "NORMAL", name: "Bình thường", color: "#2ECC71", level: 0 },
    { code: "ADVISORY", name: "Lưu ý", color: "#F1C40F", level: 1 },
    { code: "WATCH", name: "Theo dõi", color: "#E67E22", level: 2 },
    { code: "WARNING", name: "Cảnh báo", color: "#E74C3C", level: 3 },
  ],
  matrix: {},
  notify: {},
  wsr: {},
}

const MAP_INFO: MapInfo = {
  base_png: "/api/map/base.png",
  bounds: [
    [21.3, 103.8],
    [22.2, 105.0],
  ],
  class_colors: { High: { color: "#D73027" }, Medium: { color: "#FEE08B" } },
  downscale_factor: 4,
  hi: null,
}

const NODES: Node[] = [
  {
    node_id: "N1",
    run_id: 1,
    run_status: "RUNNING",
    spatial_class: "High",
    rain_provenance: "HISTORICAL_REMOTE_SENSING",
    qc: "v1",
    mode: "replay",
    speed_h_per_s: 1,
    packets: 100,
    lost: 2,
    silent_min: 70,
    site: { lat: 21.7, lon: 104.5 },
    last_alert: { level: "WARNING", ts_utc: "2017-07-31T20:00:00Z" },
    state: {
      ts_utc: "2017-07-31T20:10:00Z",
      level: "WARNING",
      temporal_class: "Medium",
      value_60: 34.2,
      rain_72h: 95,
      value_tilt: 1.5,
      wsr_alarm: true,
      w3_alarm: false,
      health_ok: true,
      health_60: "VALID",
      health_tilt: "VALID",
    },
  },
  {
    node_id: "N2",
    run_id: 2,
    run_status: "FINISHED",
    spatial_class: "Low",
    rain_provenance: "HISTORICAL_REMOTE_SENSING",
    qc: "v1",
    mode: "replay",
    speed_h_per_s: 1,
    packets: 50,
    lost: 0,
    silent_min: null,
    site: { lat: 21.8, lon: 104.6 },
    last_alert: null,
    state: null,
  },
]

const ALERTS: AlertPage = {
  items: [
    {
      run_id: 1,
      event_id: "e1",
      node_id: "N1",
      ts_utc: "2017-07-31T20:00:00Z",
      level: "WARNING",
      prev_level: "WATCH",
      kind: "RAISE",
      status: "DRY_RUN",
      channel: "telegram",
      text: "Mức WARNING",
      spatial_class: "High",
      temporal_class: "Medium",
      detected_wall: "2026-12-21T05:03:59Z",
    },
  ],
  total: 1,
  next_cursor: null,
  server_now_utc: STATUS.server_now_utc,
  facets: null,
}

const STATES: States = {
  node_id: "N1",
  run_id: 1,
  rain_provenance: "HISTORICAL_REMOTE_SENSING",
  days: 7,
  ts_utc: ["2017-07-31T19:50:00Z", "2017-07-31T20:00:00Z", "2017-07-31T20:10:00Z"],
  value_60: [30.1, 32.5, 34.2],
  rain_10min: [0, 2.5, 4.0],
  rain_72h: [80, 90, 95],
  value_tilt: [1.0, 1.2, 1.5],
  wsr_alarm: [false, true, true],
  level: ["WATCH", "WARNING", "WARNING"],
}

const server = setupServer()
beforeAll(() => server.listen({ onUnhandledFrame: "error" }))
afterEach(() => {
  server.resetHandlers()
  sessionStorage.clear()
})
afterAll(() => server.close())

function setupApi() {
  server.use(
    http.get("*/api/status", () => HttpResponse.json(STATUS)),
    http.get("*/api/nodes", () => HttpResponse.json(NODES)),
    http.get("*/api/meta", () => HttpResponse.json(META)),
    http.get("*/api/map", () => HttpResponse.json(MAP_INFO)),
    http.get("*/api/alerts", () => HttpResponse.json(ALERTS)),
    http.get("*/api/nodes/:id/states", () => HttpResponse.json(STATES)),
  )
}

function renderAt(path: string) {
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={[path]}>
        <App />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe("Overview and NodePage", () => {
  it("renders Overview metrics, node table, and new alert mark", async () => {
    setupApi()
    renderAt("/tong-quan")
    expect(await screen.findByText("1 / 2")).toBeInTheDocument()
    expect(screen.getByText("mức cao nhất, nút N1")).toBeInTheDocument()
    const silentCard = screen.getByTitle("Số nút đang chạy mà gói cuối cách đây từ 1 giờ dữ liệu trở lên")
    expect(silentCard).toHaveTextContent("1")
    expect(screen.getAllByText("WARNING (Cảnh báo)").some((el) => el.tagName === "TD")).toBe(true)
    expect(screen.getByText("🔔")).toBeInTheDocument()
  })

  it("renders NodePage for /theo-doi-nut/N1 and /theo-doi-nut?node=N2", async () => {
    setupApi()
    renderAt("/theo-doi-nut/N1")
    expect(await screen.findByText(/lớp nhạy cảm/)).toBeInTheDocument()
    expect(screen.getByText("Mất tín hiệu nút 1,2 giờ")).toBeInTheDocument()
    expect(await screen.findByText("Độ ẩm đất 60 cm (sau QC) · SIMULATED_SENSOR")).toBeInTheDocument()
  })

  it("selects N2 from ?node=N2 and shows empty state message", async () => {
    setupApi()
    renderAt("/theo-doi-nut?node=N2")
    const select = (await screen.findByLabelText("Nút")) as HTMLSelectElement
    expect(select.value).toBe("N2")
    expect(screen.getByText("Chưa có bin nào được xử lý.")).toBeInTheDocument()
  })
})

// m17_4 T3: the sensor layer and the LSA layer are shown apart from the level they give together.
describe("two layers", () => {
  const show = (path: string, state: Partial<NonNullable<Node["state"]>>, lsa = "High") => {
    setupApi()
    const node = { ...NODES[0], spatial_class: lsa, state: { ...NODES[0].state!, ...state } }
    server.use(http.get("*/api/nodes", () => HttpResponse.json([node])))
    return renderAt(path)
  }

  it("NodePage names both layers and the fused level", async () => {
    show("/theo-doi-nut/N1", {})
    expect((await screen.findByRole("heading", { name: "Lớp 1 · Sensor" })).parentElement).toHaveTextContent("Độ ẩm vượt ngưỡng")
    expect(screen.getByRole("heading", { name: "Lớp 2 · LSA" }).parentElement).toHaveTextContent("Nhạy cảm cao")
    expect(screen.getByRole("region", { name: "Mức ghép hai lớp" })).toHaveTextContent("WARNING")
  })

  it("says that WATCH comes from the terrain alone when the sensors report nothing", async () => {
    show("/theo-doi-nut/N1", { level: "WATCH", temporal_class: "Low", wsr_alarm: false })
    expect(await screen.findByText("Sensor chưa báo gì. Mức này chỉ do địa hình nhạy cảm cao.")).toBeInTheDocument()
  })

  it("never calls an unreliable sensor normal", async () => {
    show("/theo-doi-nut/N1", { level: "NODE_DEGRADED", temporal_class: "UNKNOWN", health_ok: false })
    expect((await screen.findByRole("heading", { name: "Lớp 1 · Sensor" })).parentElement).toHaveTextContent("Sensor không đủ tin cậy")
    expect(screen.queryByText("Bình thường")).not.toBeInTheDocument()
  })

  it.each(["/tong-quan", "/thong-bao"])("%s has a column for each layer", async (path) => {
    show(path, {})
    expect((await screen.findAllByRole("columnheader", { name: "Lớp 1 · Sensor" })).length).toBeGreaterThan(0)
    expect(screen.getAllByRole("cell", { name: /Độ ẩm vượt ngưỡng/ }).length).toBeGreaterThan(0)
    expect(screen.getAllByRole("cell", { name: "Nhạy cảm cao" }).length).toBeGreaterThan(0)
  })
})

describe("unit helpers", () => {
  it("isNew checks 60 s against server clock", () => {
    expect(isNew("2026-12-21T05:03:10Z", "2026-12-21T05:04:09Z")).toBe(true)
    expect(isNew("2026-12-21T05:03:09Z", "2026-12-21T05:04:09Z")).toBe(false)
  })

  it("levelRuns groups consecutive levels and extends last by 10 min", () => {
    expect(levelRuns([0, 1, 2, 3], ["A", "A", "B", "A"])).toEqual([
      { x1: 0, x2: 2, level: "A" },
      { x1: 2, x2: 3, level: "B" },
      { x1: 3, x2: 3 + 600_000, level: "A" },
    ])
  })

  it("fmt uses vi-VN formatting and em-dash for null", () => {
    expect(fmt(1234.5, 1)).toBe("1.234,5")
    expect(fmt(null, 1)).toBe("–")
  })
})
