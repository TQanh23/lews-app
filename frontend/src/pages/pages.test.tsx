import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { http, HttpResponse } from "msw"
import { setupServer } from "msw/node"
import { MemoryRouter } from "react-router"
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest"
import type { AlertPage, Area, MapInfo, Meta, Node, States, Status } from "@/api/client"
import { App } from "@/App"
import { levelRuns } from "@/components/NodeChart"
import { fmt } from "@/lib/format"
import { AREA, FORECAST, LAB, SENSOR } from "@/lib/labels"

vi.mock("@/components/ProvinceMap", () => ({
  ClassLegend: () => null,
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
  ai_tau: 0.025,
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
      ai_p: null,
      ai_alarm: null,
      forecast_source: "WSR",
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
  ai_p: [null, null, null],
  ai_alarm: [null, null, null],
  forecast_source: ["WSR", "WSR", "WSR"],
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
  it("Overview: one line per node with level and loss of signal, and the newest bouts", async () => {
    setupApi()
    renderAt("/tong-quan")
    expect(await screen.findByRole("link", { name: /^N1/ })).toHaveTextContent("N1 mô phỏngCảnh báoMất tín hiệu 1 giờ, số đo cuối 01/08/2017 03:10")
    expect(screen.getByRole("link", { name: /^N2/ })).toHaveTextContent("Chưa có số đo nào được xử lý")
    expect(await screen.findByText("1 lần báo")).toBeInTheDocument()
  })

  it("renders NodePage for /theo-doi-nut/N1 and /theo-doi-nut?node=N2", async () => {
    setupApi()
    renderAt("/theo-doi-nut/N1")
    expect(await screen.findByText(SENSOR.why.WARNING)).toBeInTheDocument()
    expect(screen.queryByText(/lớp nhạy cảm/)).not.toBeInTheDocument()
    expect(screen.getByText(/^Nút mất tín hiệu 1 giờ/)).toBeInTheDocument()
    expect(await screen.findByText("Độ ẩm đất ở 60 cm (%)")).toBeInTheDocument()
  })

  it.each([
    ["AI", 0.05, "Điểm nguy cơ do AI tính vượt ngưỡng", "Dự báo bằng AI, điểm nguy cơ bằng 2,00 lần ngưỡng"],
    ["WSR_FALLBACK", null, SENSOR.why.WARNING, "AI không trả lời, đang dùng luật ẩm và mưa"],
  ] as const)("a node on the AI says what decided its level: %s", async (source, p, why, line) => {
    setupApi()
    const state = { ...NODES[0].state!, forecast_source: source, ai_p: p, ai_alarm: p && true }
    server.use(
      http.get("*/api/nodes", () => HttpResponse.json([{ ...NODES[0], state }])),
      http.get("*/api/nodes/:id/states", () =>
        HttpResponse.json({ ...STATES, forecast_source: ["AI", "AI", source], ai_p: [0.01, 0.05, p], ai_alarm: [false, true, p && true] })),
    )
    const { container } = renderAt("/theo-doi-nut/N1")
    expect(await screen.findByText(why)).toBeInTheDocument()
    expect(await screen.findByText(line)).toBeInTheDocument()
    expect(await screen.findByText(FORECAST.score)).toBeInTheDocument()
    expect(screen.getByText(FORECAST.legend.off)).toBeInTheDocument()
    expect(container.textContent).not.toMatch(/0,05|5,0 ?%/) // the score is no probability
  })

  it("a node on the rule says why, and has no AI plot", async () => {
    setupApi()
    renderAt("/theo-doi-nut/N1")
    expect(await screen.findByText("Nút này khác dữ liệu AI đã học, nên dùng luật ẩm và mưa")).toBeInTheDocument()
    expect(await screen.findByText("Độ ẩm đất ở 60 cm (%)")).toBeInTheDocument()
    expect(screen.queryByText(FORECAST.score)).not.toBeInTheDocument()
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
  const rows = async () => (await screen.findAllByRole("button", { name: /mm$|thiếu dữ liệu$/ }))

  it("Bản đồ lists the districts; a chosen one gives its details", async () => {
    setupApi()
    areaIs({ now: BULLETIN, replay: null })
    renderAt("/ban-do")
    const [a, b, c] = await rows()
    expect(a).toHaveTextContent("Mù Cang Chải131,4 mm")
    expect(b).toHaveTextContent("Trạm Tấu79,6 mm")
    expect(c).toHaveTextContent("TP Yên Báithiếu dữ liệu")
    fireEvent.click(a)
    expect(screen.getByText(/^Cảnh báo tuần: có thể sạt\. Vượt ngưỡng từ 27\/12\/2026 10:00\. .*256,6 km², trong đó 100,2 km²/)).toBeInTheDocument()
    fireEvent.click(b)
    expect(screen.getByText(/^Cảnh báo tuần: chưa báo\./)).toBeInTheDocument()
    fireEvent.click(c)
    expect(screen.getByText(/^Cảnh báo tuần: thiếu dữ liệu\. .*< 0,1 km²/)).toBeInTheDocument()
    expect(screen.getByText(AREA.limits)).toBeInTheDocument()
  })

  it.each(["/tong-quan", "/ban-do"])("%s says how many districts are alerted and marks them on the map", async (path) => {
    setupApi()
    areaIs({ now: BULLETIN, replay: null })
    renderAt(path)
    expect(await screen.findByText("1 / 3 huyện cũ được báo")).toBeInTheDocument()
    expect(screen.getByText(/1 huyện thiếu dữ liệu mưa/)).toBeInTheDocument()
    expect(screen.getByText(AREA.badge)).toBeInTheDocument()
    await waitFor(() => expect(screen.getByTestId("map")).toHaveTextContent(/^Mù Cang Chải$/))
    expect(screen.queryByLabelText(AREA.choice)).not.toBeInTheDocument()
  })

  it.each(["/tong-quan", "/ban-do"])("%s: no alerted district is not called safe, and an old bulletin says so", async (path) => {
    setupApi()
    areaIs({ now: { ...DRY, stale: true }, replay: null })
    renderAt(path)
    expect(await screen.findByText(AREA.short.none)).toBeInTheDocument()
    expect(screen.getByText(AREA.short.notSafe)).toHaveTextContent("không có nghĩa là an toàn")
    expect(screen.getByText(AREA.stale("25/12/2026 06:10"))).toBeInTheDocument()
  })

  it("no bulletin says nothing about the areas", async () => {
    setupApi()
    renderAt("/tong-quan")
    expect(await screen.findByText(AREA.empty)).toBeInTheDocument()
    expect(screen.queryByText(AREA.short.none)).not.toBeInTheDocument()
  })

  it("a replayed week is shown only when chosen, and says so", async () => {
    setupApi()
    areaIs({ now: DRY, replay: BULLETIN })
    renderAt("/ban-do")
    expect(await rows()).toHaveLength(1)
    expect(screen.queryByText(AREA.replayNote)).not.toBeInTheDocument()
    fireEvent.change(screen.getByLabelText(AREA.choice), { target: { value: "replay" } })
    expect(await rows()).toHaveLength(3)
    expect(screen.getByText(AREA.replayNote)).toBeInTheDocument()
    expect(screen.getByRole("heading", { name: AREA.titleReplay })).toBeInTheDocument()
  })

  it("the sensor part does not depend on it", async () => {
    setupApi()
    server.use(http.get("*/api/area", () => HttpResponse.error()))
    renderAt("/tong-quan")
    expect(await screen.findByRole("link", { name: /^N1/ })).toBeInTheDocument()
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
    level: "WARNING", critical_packet_seq: null, critical_p: null, critical_ts_utc: null, critical_at: null, critical_message_status: null,
  }
  const lab = (state: string, alerts: (typeof ALERT)[] = []) =>
    server.use(
      http.get("*/lab-api/alerts", () => HttpResponse.json(alerts)),
      http.get("*/lab-api/sessions", () => HttpResponse.json([SESSION])),
      http.get("*/lab-api/sessions/2", () => HttpResponse.json({ ...SESSION, state, n_lost: 1, level: ["NORMAL", "WARNING"], forecast: { critical_available: false } })),
    )
  const row = () => screen.findByRole("link", { name: /^Nút thí nghiệm 01/ })

  it("has its own level, not one of the simulated nodes", async () => {
    setupApi()
    lab("STILL")
    renderAt("/tong-quan")
    const r = await row()
    await waitFor(() => expect(r).toHaveTextContent("Nút thí nghiệm 01 đo thậtWarningCó thể sạt trong 2 phút tới · chưa đánh giá được mức Critical · đo trực tiếp trong máng thí nghiệm, 23/12/2026 09:00"))
    expect(r.textContent).not.toMatch(/NORMAL|WARNING|DANGER/)
    expect(screen.queryByRole("alert")).not.toBeInTheDocument()
  })

  it("lost connection is not still", async () => {
    setupApi()
    lab("OFFLINE")
    renderAt("/tong-quan")
    const r = await row()
    await waitFor(() => expect(r).toHaveTextContent("Mất kết nốiMức ở lần đo cuối là Warning, không phải mức hiện tại"))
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
    expect(await screen.findByRole("alert")).toHaveTextContent("WarningCảnh báo thử nghiệm: đất trong máng")
    if (path === "/tong-quan") expect(await row()).toHaveTextContent(LAB.waiting("Warning"))
    else expect(screen.getByRole("table", { name: SENSOR.labAlerts })).toHaveTextContent("0,52")
    fireEvent.click(screen.getByRole("button", { name: "Xác nhận" }))
    await waitFor(() => expect(screen.queryByRole("alert")).not.toBeInTheDocument())
  })

  it("the service being off is one line; the other nodes stay", async () => {
    setupApi()
    renderAt("/tong-quan")
    expect(await screen.findByRole("link", { name: /^N1/ })).toBeInTheDocument()
    await waitFor(() => expect(screen.getByText(LAB.off)).toBeInTheDocument(), { timeout: 4000 })
  })

  it("the service being off is not 'no alert' on Thông báo", async () => {
    setupApi()
    renderAt("/thong-bao")
    expect(await screen.findByText(LAB.alertsUnread, {}, { timeout: 4000 })).toBeInTheDocument()
    expect(screen.queryByText("Chưa có cảnh báo nào.")).not.toBeInTheDocument()
  })

  it.each(["/tong-quan", "/theo-doi-nut/N1"])("%s: messages that cannot be read are not 'no message'", async (path) => {
    setupApi()
    server.use(http.get("*/api/alerts", () => new HttpResponse(null, { status: 503 })))
    renderAt(path)
    expect(await screen.findByText("Không tải được danh sách thông báo.", {}, { timeout: 4000 })).toBeInTheDocument()
    expect(document.body).not.toHaveTextContent(/chưa có thông báo/i)
  })

  it("stays in the list when the API of the other nodes is down", async () => {
    lab("STILL")
    server.use(http.get("*/api/*", () => HttpResponse.error()))
    renderAt("/tong-quan")
    expect(await row()).toBeInTheDocument()
  })
})

describe("unit helpers", () => {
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
