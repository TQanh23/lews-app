import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { http, HttpResponse } from "msw"
import { setupServer } from "msw/node"
import { MemoryRouter } from "react-router"
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest"
import type { AlertPage, Area, MapInfo, Meta, Node, States, Status } from "@/api/client"
import { App } from "@/App"
import { isNew } from "@/components/AlertTable"
import { levelRuns } from "@/components/NodeChart"
import { fmt } from "@/lib/format"
import { AREA, LAB, SENSOR } from "@/lib/labels"

vi.mock("@/components/ProvinceMap", () => ({
  ProvinceMap: ({ alerted }: { alerted?: string[] }) => <div data-testid="map">{alerted?.join("|")}</div>,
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
  sensor_levels: { Low: "NORMAL", Medium: "WARNING", High: "DANGER", UNKNOWN: "NODE_DEGRADED" },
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
    http.get("*/api/area", () => HttpResponse.json({ now: null, replay: null } satisfies Area)),
    http.get("*/lab-api/*", () => new HttpResponse(null, { status: 502 })), // the lab service is usually off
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
    expect(screen.getByText("mức cao nhất,")).toBeInTheDocument()
    const silentCard = screen.getByTitle("Số nút đang chạy mà số đo cuối cách đây từ 1 giờ trở lên")
    expect(silentCard).toHaveTextContent("1")
    expect(screen.getAllByTitle("WARNING").some((el) => el.closest("td") && el.textContent === "Cảnh báo")).toBe(true)
    expect(screen.getByText("🔔")).toBeInTheDocument()
  })

  it("renders NodePage for /theo-doi-nut/N1 and /theo-doi-nut?node=N2", async () => {
    setupApi()
    renderAt("/theo-doi-nut/N1")
    expect(await screen.findByText(SENSOR.why.WARNING)).toBeInTheDocument()
    expect(screen.queryByText(/lớp nhạy cảm/)).not.toBeInTheDocument()
    expect(screen.getByText(/^Nút mất tín hiệu 1 giờ/)).toBeInTheDocument()
    expect(await screen.findByText("Độ ẩm đất ở 60 cm (%)")).toBeInTheDocument()
  })

  it("selects N2 from ?node=N2 and shows empty state message", async () => {
    setupApi()
    renderAt("/theo-doi-nut?node=N2")
    expect(await screen.findByRole("link", { name: /^N2/ })).toHaveAttribute("aria-current", "page")
    expect(screen.getByRole("link", { name: /Nút thí nghiệm/ })).toHaveAttribute("href", "/nut-that")
    expect(screen.getByText("Chưa có số đo nào được xử lý.")).toBeInTheDocument()
  })
})

const BULLETIN: NonNullable<Area["now"]> = {
  issued_utc: "2026-12-24T23:00:00Z", made_wall: "2026-12-24T23:10:00Z", until_utc: "2026-12-31T23:00:00Z", stale: false,
  r_mm: 80, rain_window_h: 72, rain_provenance: "WEATHER_MODEL",
  districts: [
    { name: "Mù Cang Chải", alert: true, high_km2: 256.6, alert_km2: 100.2, r72_max_mm: 131.4, first_over_utc: "2026-12-27T03:00:00Z" },
    { name: "Trạm Tấu", alert: false, high_km2: 144, alert_km2: 0, r72_max_mm: 79.6, first_over_utc: null },
    { name: "TP Yên Bái", alert: null, high_km2: 0.026, alert_km2: 0, r72_max_mm: null, first_over_utc: null },
  ],
}
const DRY = { ...BULLETIN, districts: BULLETIN.districts.slice(1, 2) }

describe("area alert of the week (m17_5)", () => {
  const areaIs = (a: Area) => server.use(http.get("*/api/area", () => HttpResponse.json(a)))
  const rows = async () => within(await screen.findByRole("table", { name: AREA.title })).getAllByRole("row").slice(1)

  it.each(["/tong-quan", "/ban-do"])("%s lists the districts and marks the alerted ones on the map", async (path) => {
    setupApi()
    areaIs({ now: BULLETIN, replay: null })
    renderAt(path)
    const [a, b, c] = await rows()
    expect(a).toHaveTextContent("Mù Cang Chảicó thể sạt131,427/12/2026 10:00100,2 / 256,6")
    expect(b).toHaveTextContent("Trạm Tấuchưa báo79,6–0,0 / 144,0")
    expect(c).toHaveTextContent("TP Yên Báithiếu dữ liệu––0,0 / < 0,1")
    expect(screen.getByText("1 / 3 huyện cũ được báo.")).toBeInTheDocument()
    expect(screen.getByText(/1 huyện thiếu dữ liệu mưa/)).toBeInTheDocument()
    expect(screen.getByText(AREA.badge)).toBeInTheDocument()
    expect(screen.getByText(AREA.limits)).toBeInTheDocument()
    await waitFor(() => expect(screen.getByTestId("map")).toHaveTextContent(/^Mù Cang Chải$/))
    expect(screen.queryByLabelText(AREA.choice)).not.toBeInTheDocument()
  })

  it("no alerted district is not called safe, and an old bulletin says so", async () => {
    setupApi()
    areaIs({ now: { ...DRY, stale: true }, replay: null })
    renderAt("/tong-quan")
    expect(await screen.findByText(AREA.none("80", 72))).toHaveTextContent("không có nghĩa là an toàn")
    expect(screen.getByText(AREA.stale("25/12/2026 06:10"))).toBeInTheDocument()
  })

  it("no bulletin says nothing about the areas", async () => {
    setupApi()
    renderAt("/tong-quan")
    expect(await screen.findByText(AREA.empty)).toBeInTheDocument()
    expect(screen.queryByRole("table", { name: AREA.title })).not.toBeInTheDocument()
  })

  it("a replayed week is shown only when chosen, and says so", async () => {
    setupApi()
    areaIs({ now: DRY, replay: BULLETIN })
    renderAt("/tong-quan")
    expect(await rows()).toHaveLength(1)
    expect(screen.queryByText(AREA.replayNote)).not.toBeInTheDocument()
    fireEvent.change(screen.getByLabelText(AREA.choice), { target: { value: "replay" } })
    expect(await rows()).toHaveLength(3)
    expect(screen.getByText(AREA.replayNote)).toBeInTheDocument()
  })

  it("the sensor part does not depend on it", async () => {
    setupApi()
    server.use(http.get("*/api/area", () => HttpResponse.error()))
    renderAt("/tong-quan")
    expect(await screen.findByText("mức cao nhất,")).toBeInTheDocument()
    await waitFor(() => expect(screen.getByText(AREA.failed)).toBeInTheDocument(), { timeout: 4000 })
  })
})

describe("the real node among the sensor alerts (m17_5)", () => {
  const SESSION = {
    session_id: 2, source: "radio", transmission: "RADIO", provenance: "PHYSICAL_SENSOR_LAB", node_id: "LAB_NHAT_01", owner: "",
    boot_count: null, n_packets: 4, first_ts_utc: "2026-12-23T02:00:00Z", last_ts_utc: "2026-12-23T02:00:30Z", last_ingested_at: "",
  }
  const ALERT = {
    alert_id: 5, session_id: 2, node_id: "LAB_NHAT_01", mode: "LIVE", packet_seq: 7, change_deg: 0.5234, message_status: "OFF",
    ts_utc: "2026-12-23T02:00:20Z", raised_at: "2026-12-23T02:00:21Z", acked_at: null as string | null,
  }
  const lab = (state: string, alerts: (typeof ALERT)[] = []) =>
    server.use(
      http.get("*/lab-api/alerts", () => HttpResponse.json(alerts)),
      http.get("*/lab-api/sessions", () => HttpResponse.json([SESSION])),
      http.get("*/lab-api/sessions/2", () => HttpResponse.json({ ...SESSION, state, n_lost: 1 })),
    )
  const row = async () => (await screen.findByRole("link", { name: "Nút thí nghiệm 01" })).closest("tr")!

  it("has its own state, not a level", async () => {
    setupApi()
    lab("STILL")
    renderAt("/tong-quan")
    const r = await row()
    await waitFor(() => expect(r).toHaveTextContent("đo thậtĐứng yên23/12/2026 09:00Nhận qua sóng LoRa4 / 1––"))
    expect(r.textContent).not.toMatch(/NORMAL|WARNING|DANGER/)
    expect(screen.queryByRole("alert")).not.toBeInTheDocument()
  })

  it("lost connection is not still", async () => {
    setupApi()
    lab("OFFLINE")
    renderAt("/tong-quan")
    const r = await row()
    await waitFor(() => expect(r).toHaveTextContent("Mất kết nối"))
  })

  it.each(["/tong-quan", "/thong-bao"])("%s shows its open alert, which can be acknowledged there", async (path) => {
    setupApi()
    const alerts = [ALERT]
    lab("STILL", alerts)
    server.use(http.post("*/lab-api/alerts/5/ack", () => {
      alerts[0] = { ...ALERT, acked_at: "2026-12-23T02:01:00Z" }
      return HttpResponse.json({ status: "ok" })
    }))
    renderAt(path)
    expect(await screen.findByRole("alert")).toHaveTextContent("Cảnh báo thử nghiệm: đất trong máng")
    if (path === "/tong-quan") expect(await row()).toHaveTextContent(LAB.open)
    else expect(screen.getByRole("table", { name: SENSOR.labAlerts })).toHaveTextContent("0,52")
    fireEvent.click(screen.getByRole("button", { name: "Xác nhận" }))
    await waitFor(() => expect(screen.queryByRole("alert")).not.toBeInTheDocument())
  })

  it("the service being off is one line; the other nodes stay", async () => {
    setupApi()
    renderAt("/tong-quan")
    expect(await screen.findByText("1 / 2")).toBeInTheDocument()
    await waitFor(() => expect(screen.getByText(LAB.off)).toBeInTheDocument(), { timeout: 4000 })
  })

  it("stays in the table when the API of the other nodes is down", async () => {
    lab("STILL")
    server.use(http.get("*/api/*", () => HttpResponse.error()))
    renderAt("/tong-quan")
    expect(await row()).toBeInTheDocument()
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
