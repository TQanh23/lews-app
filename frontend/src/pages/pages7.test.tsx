import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { http, HttpResponse } from "msw"
import { setupServer } from "msw/node"
import { MemoryRouter } from "react-router"
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest"
import type { AlertPage, Area, MapInfo, Meta, Node, Status } from "@/api/client"
import { App } from "@/App"
import { ABOUT, ALERT_VI, SENSOR, SOURCE_LINES, STATUS as STATUS_TEXT, type SourceKey } from "@/lib/labels"

vi.mock("@/components/ProvinceMap", () => ({
  ClassLegend: () => null,
  ProvinceMap: ({ fit }: { fit?: number[][] }) => <div data-testid="map">{JSON.stringify(fit)}</div>,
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
  sensor_levels: { Low: "NORMAL", Medium: "WARNING", High: "DANGER", UNKNOWN: "NODE_DEGRADED" },
  notify: { min_level: "WARNING", cooldown_h: 6, notify_degraded: true, max_messages_per_run: 5 },
  wsr: { kappa: 0.65, r_mm: 80 },
  ai_tau: 0.025,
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
      value_60: 34.2,
      rain_72h: 95,
      value_tilt: 1.5,
      wsr_alarm: true,
      w3_alarm: false,
      health_ok: true,
      health_60: "VALID",
      health_tilt: "VALID",
      ai_p: null,
      ai_alarm: null,
      forecast_source: "WSR",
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

    expect(await screen.findByText("3 lần báo")).toBeInTheDocument()

    const rule = screen.getByText(/Hệ thống soạn một tin khi nút lên mức/)
    expect(rule).toHaveTextContent("Cảnh báo")

    fireEvent.click(await screen.findByRole("button", { name: "Tải thêm, đã hiện 2 / 3" }))
    expect(await screen.findByText("Tin trang 2")).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: /^Tải thêm/ })).not.toBeInTheDocument()

    fireEvent.click(screen.getByText(/Gửi tin:/))
    fireEvent.click(screen.getByLabelText(ALERT_VI.SENT))
    await waitFor(() => expect(urls.some((u) => u.searchParams.get("status") === "SENT")).toBe(true))
  })

  it("Tổng quan and Thông báo ask for the newest run of each node; the earlier runs only when opened", async () => {
    const urls: URL[] = []
    setupApi((u) => urls.push(u))
    server.use(
      http.get("*/api/alerts", ({ request }) => {
        const url = new URL(request.url)
        urls.push(url)
        const page = { ...PAGE_1, next_cursor: null }
        if (url.searchParams.get("runs") !== "earlier") return HttpResponse.json(page)
        return HttpResponse.json({ ...page, items: page.items.map((a) => ({ ...a, run_id: 0, text: "Tin vòng cũ" })) })
      }),
    )
    const { unmount } = renderAt("/tong-quan")
    expect(await screen.findByText("2 lần báo")).toBeInTheDocument()
    expect(urls.map((u) => u.searchParams.get("runs"))).toEqual(urls.map(() => "latest"))
    unmount()

    renderAt("/thong-bao")
    expect(await screen.findByText("2 lần báo")).toBeInTheDocument()
    expect(urls.some((u) => u.searchParams.get("runs") === "earlier")).toBe(false)
    expect(screen.queryByText("Tin vòng cũ")).not.toBeInTheDocument()
    fireEvent.click(screen.getByText(SENSOR.earlier))
    expect(await screen.findAllByText("Tin vòng cũ")).toHaveLength(2)
  })

  it("MapPage goes to the chosen district and back, and says what the map is", async () => {
    setupApi()
    const district = { name: "Lục Yên", alert: false, high_km2: 39.6, alert_km2: 0, r72_max_mm: 7.1, first_over_utc: null }
    const now = {
      issued_utc: "2026-12-24T23:00:00Z", made_wall: "2026-12-24T23:10:00Z", until_utc: "2026-12-31T23:00:00Z", stale: false,
      r_mm: 80, rain_window_h: 72, rain_provenance: "WEATHER_MODEL", districts: [district],
    }
    server.use(http.get("*/api/area", () => HttpResponse.json({ now, replay: null } satisfies Area)))
    renderAt("/ban-do")

    const row = await screen.findByRole("button", { name: /^Lục Yên/ })
    fireEvent.click(row)
    await waitFor(() => expect(screen.getByTestId("map")).toHaveTextContent("[[21.9,104.5],[22.2,104.9]]"))
    fireEvent.click(row)
    expect(screen.getByTestId("map")).toBeEmptyDOMElement()
    expect(screen.getByText(/không phải mức cảnh báo và không phải xác suất/)).toBeInTheDocument()
  })

  // G4: the sources in the strip of every page follow the mode of /api/status.
  it.each<[Status["mode"], SourceKey[]]>([
    ["replay", ["node", "rain", "clock", "site"]],
    ["now", ["node", "rain_now", "clock_now", "site"]],
    ["mixed", ["node", "rain", "rain_now", "clock", "clock_now", "site"]],
  ])("source lines in %s mode", async (mode, keys) => {
    setupApi()
    server.use(http.get("*/api/status", () => HttpResponse.json({ ...STATUS, mode })))
    renderAt("/thong-bao")

    await screen.findByText(STATUS_TEXT.LIVE.label) // the status has arrived
    for (const k of keys) expect(screen.getByText(SOURCE_LINES[k])).toBeInTheDocument()
    if (mode === "replay") expect(document.body).not.toHaveTextContent("mô hình thời tiết")
    else expect(document.body).toHaveTextContent("mô hình thời tiết")
  })

  it("AboutPage renders the sensor levels, WSR parameters and limit bullets", async () => {
    setupApi()
    renderAt("/gioi-thieu")

    await waitFor(() => expect(screen.getByText(ABOUT.paramRows.kappa).closest("tr")).toHaveTextContent("0.65"))

    const levels = screen.getByRole("heading", { name: ABOUT.headings.levels }).nextElementSibling
    expect(levels).toHaveTextContent([
      `Bình thường${ABOUT.temp.Low}`, `Cảnh báo${ABOUT.temp.Medium}`, `Nguy hiểm${ABOUT.temp.High}`,
      `Chưa đủ tin cậy${ABOUT.temp.UNKNOWN}`,
    ].join(""))

    for (const bullet of ABOUT.limits) {
      expect(screen.getByText(bullet)).toBeInTheDocument()
    }
  })
})
