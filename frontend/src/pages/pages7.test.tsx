import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { http, HttpResponse } from "msw"
import { setupServer } from "msw/node"
import { MemoryRouter } from "react-router"
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest"
import type { AlertPage, MapInfo, Meta, Node, Status } from "@/api/client"
import { App } from "@/App"
import { ABOUT, ALERT_VI, SOURCE_LINES, type SourceKey } from "@/lib/labels"

vi.mock("@/components/ProvinceMap", () => ({
  ProvinceMap: () => <div data-testid="map" />,
}))

const STATUS: Status = {
  state: "LIVE",
  server_now_utc: "2026-12-21T05:04:09Z",
  db: "sqlite",
  mode: "replay",
  replay_now: false,
  services: [],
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
    { code: "DANGER", name: "Nguy hiểm", color: "#8E44AD", level: 4 },
  ],
  matrix: {
    High_Low: "ADVISORY",
    High_Medium: "WARNING",
    High_High: "DANGER",
    Medium_Low: "NORMAL",
    Medium_Medium: "WATCH",
    Medium_High: "WARNING",
    Low_Low: "NORMAL",
    Low_Medium: "ADVISORY",
    Low_High: "WARNING",
  },
  notify: { min_level: "WARNING", cooldown_h: 6, notify_degraded: true, max_messages_per_run: 5 },
  wsr: { kappa: 0.65, r_mm: 80 },
}

const MAP_INFO: MapInfo = {
  base_png: "/api/map/base.png",
  bounds: [
    [21.3, 103.8],
    [22.2, 105.0],
  ],
  class_colors: {
    High: { color: "#D73027", level: "WARNING" },
    Medium: { color: "#FEE08B", level: "ADVISORY" },
    Low: { color: "#1A9850", level: "NORMAL" },
  },
  downscale_factor: 4,
  hi: {
    url: "/api/map/30m.png",
    bounds: [
      [21.3, 103.8],
      [22.2, 105.0],
    ],
    zoom_min: 11,
  },
}

const DISTRICTS = {
  type: "FeatureCollection",
  features: [
    {
      type: "Feature",
      properties: { name_vn: "Mù Cang Chải", bbox: [103.9, 21.6, 104.3, 21.9] },
      geometry: { type: "Polygon", coordinates: [] },
    },
    {
      type: "Feature",
      properties: { name_vn: "Lục Yên", bbox: [104.5, 21.9, 104.9, 22.2] },
      geometry: { type: "Polygon", coordinates: [] },
    },
  ],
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
    lost: 0,
    silent_min: 5,
    site: { lat: 21.7, lon: 104.5 },
    last_alert: null,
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
]

const PAGE_1: AlertPage = {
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
      channel: null,
      text: "Tin trang 1a",
      spatial_class: "High",
      temporal_class: "Medium",
      detected_wall: "2026-12-21T05:03:59Z",
    },
    {
      run_id: 1,
      event_id: "e2",
      node_id: "N1",
      ts_utc: "2017-07-31T19:50:00Z",
      level: "WATCH",
      prev_level: "ADVISORY",
      kind: "RAISE",
      status: "SENT",
      channel: "zalo",
      text: "Tin trang 1b",
      spatial_class: "High",
      temporal_class: "Medium",
      detected_wall: "2026-12-21T05:00:00Z",
    },
  ],
  total: 3,
  next_cursor: "c1",
  server_now_utc: STATUS.server_now_utc,
  facets: { nodes: ["N1"], statuses: ["DRY_RUN", "SENT"] },
}

const PAGE_2: AlertPage = {
  items: [
    {
      run_id: 1,
      event_id: "e3",
      node_id: "N1",
      ts_utc: "2017-07-31T19:40:00Z",
      level: "WARNING",
      prev_level: "NORMAL",
      kind: "ESCALATE",
      status: "SENT",
      channel: "sms",
      text: "Tin trang 2",
      spatial_class: "High",
      temporal_class: "Medium",
      detected_wall: "2026-12-21T04:50:00Z",
    },
  ],
  total: 3,
  next_cursor: null,
  server_now_utc: STATUS.server_now_utc,
  facets: null,
}

const server = setupServer()
beforeAll(() => server.listen({ onUnhandledFrame: "error" }))
afterEach(() => {
  server.resetHandlers()
  sessionStorage.clear()
})
afterAll(() => server.close())

function setupApi(onAlerts?: (url: URL) => void) {
  server.use(
    http.get("*/api/status", () => HttpResponse.json(STATUS)),
    http.get("*/api/nodes", () => HttpResponse.json(NODES)),
    http.get("*/api/meta", () => HttpResponse.json(META)),
    http.get("*/api/map", () => HttpResponse.json(MAP_INFO)),
    http.get("*/api/map/districts", () => HttpResponse.json(DISTRICTS)),
    http.get("*/api/alerts", ({ request }) => {
      const url = new URL(request.url)
      onAlerts?.(url)
      if (url.searchParams.get("cursor") === "c1") return HttpResponse.json(PAGE_2)
      return HttpResponse.json(PAGE_1)
    }),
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

describe("step 7 pages", () => {
  it("AlertsPage paginates and filters by status", async () => {
    const urls: URL[] = []
    setupApi((u) => urls.push(u))
    renderAt("/thong-bao")

    const countP = await screen.findByText((_, el) => el?.tagName === "P" && el.textContent === "3 sự kiện")
    expect(countP).toHaveTextContent("3")
    expect(countP).toHaveTextContent("sự kiện")

    const rule = screen.getByText(/Một tin được tạo khi mức của một nút lên/)
    expect(rule).toHaveTextContent("WARNING")
    expect(screen.getByText("Đã hiện 2 / 3")).toBeInTheDocument()

    fireEvent.click(screen.getByRole("button", { name: "Tải thêm" }))
    expect(await screen.findByText("Tin trang 2")).toBeInTheDocument()
    expect(screen.getByText("Đã hiện 3 / 3")).toBeInTheDocument()

    fireEvent.click(screen.getByText(/Trạng thái:/))
    fireEvent.click(screen.getByLabelText(ALERT_VI.SENT))
    await waitFor(() => expect(urls.some((u) => u.searchParams.get("status") === "SENT")).toBe(true))
  })

  it("MapPage lists sorted districts and downscale caption", async () => {
    setupApi()
    renderAt("/ban-do")

    const select = (await screen.findByLabelText("Phóng tới huyện")) as HTMLSelectElement
    expect(Array.from(select.options).map((o) => o.text)).toEqual(["Toàn tỉnh", "Lục Yên", "Mù Cang Chải"])
    expect(screen.getByText(/giảm độ phân giải 4×/)).toBeInTheDocument()
  })

  // G4: the rain source of the map page follows the mode of /api/status, as on the other pages.
  it.each<[Status["mode"], SourceKey[]]>([
    ["replay", ["node", "rain", "site"]],
    ["now", ["node", "rain_now", "site"]],
    ["mixed", ["node", "rain", "rain_now", "site"]],
  ])("MapPage source line in %s mode", async (mode, keys) => {
    setupApi()
    server.use(http.get("*/api/status", () => HttpResponse.json({ ...STATUS, mode })))
    renderAt("/ban-do")

    await screen.findByText("Đang cập nhật liên tục") // the status has arrived
    expect(screen.getByText(keys.map((k) => SOURCE_LINES[k]).join(" "))).toBeInTheDocument()
    if (mode === "replay") expect(document.body).not.toHaveTextContent("mô hình thời tiết")
    else expect(document.body).toHaveTextContent("mô hình thời tiết")
  })

  it("AboutPage renders matrix, WSR parameters and limit bullets", async () => {
    setupApi()
    renderAt("/gioi-thieu")

    const kappaCell = await screen.findByText("WSR κ")
    const kappaRow = kappaCell.closest("tr")!
    expect(kappaRow).toHaveTextContent("0.65")

    const highLabel = screen.getAllByText("High").find((el) => el.tagName === "TD")!
    const highRow = highLabel.closest("tr")!
    const highCells = highRow.querySelectorAll("td")
    expect(highCells[3]).toHaveTextContent(META.matrix.High_High)

    for (const bullet of ABOUT.limits) {
      expect(screen.getByText(bullet)).toBeInTheDocument()
    }
  })
})
