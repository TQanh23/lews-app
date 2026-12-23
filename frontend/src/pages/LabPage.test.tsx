import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { http, HttpResponse } from "msw"
import { setupServer } from "msw/node"
import { MemoryRouter } from "react-router"
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest"
import type { LabSession, LabSessionDetail } from "@/api/lab"
import { App } from "@/App"
import { BANNERS, LAB } from "@/lib/labels"

vi.mock("@/components/ProvinceMap", () => ({ ProvinceMap: () => <div data-testid="map" /> }))

const RADIO: LabSession = {
  session_id: 2, source: "radio", transmission: "RADIO", provenance: "PHYSICAL_SENSOR_LAB", node_id: "LAB_NHAT_01",
  owner: "Hoàng Khắc Anh Nhật", boot_count: null, n_packets: 4, first_ts_utc: "2026-12-23T02:00:00.000Z",
  last_ts_utc: "2026-12-23T02:00:30.000Z", last_ingested_at: "2026-12-23T02:00:31.000Z",
}
const REPLAY: LabSession = {
  ...RADIO, session_id: 1, source: "replay:0123abcd:2026-12-23T01:00:00Z", transmission: "SIMULATED_REPLAY",
  first_ts_utc: "2026-12-22T09:26:56.000Z", last_ts_utc: "2026-12-22T09:27:26.000Z",
}
const detail = (s: LabSession, state: LabSessionDetail["state"]): LabSessionDetail => ({
  ...s, state, n_lost: 1, moisture_status: "chờ Anh Nhật xác nhận", moisture_mismatch: false,
  episodes: [{ packet_seq: 3, start_utc: s.first_ts_utc, end_utc: s.last_ts_utc, max_change_deg: 0.9012 }],
  ts_utc: [s.first_ts_utc, s.last_ts_utc], moisture_pct: [63.9, 64.2], soil_adc: [1893, 1891],
  tilt_deg: [0, 0.9], tilt_change: [null, 0.9012], dynamic_rms_g: [0.004, 0.005],
})

const server = setupServer()
beforeAll(() => server.listen({ onUnhandledFrame: "error" }))
afterEach(() => { server.resetHandlers(); sessionStorage.clear() })
afterAll(() => server.close())

const down = http.get("*/api/*", () => HttpResponse.error())
const lab = (sessions: LabSession[], states: Record<number, LabSessionDetail["state"]>) => [
  http.get("*/lab-api/sessions", () => HttpResponse.json(sessions)),
  http.get("*/lab-api/sessions/:id", ({ params }) => {
    const s = sessions.find((x) => x.session_id === Number(params.id))!
    return HttpResponse.json(detail(s, states[s.session_id]))
  }),
  down,
]
const open = (path: string, client = new QueryClient()) =>
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <App />
      </MemoryRouter>
    </QueryClientProvider>,
  )

describe("Nút thật", () => {
  it("shows the newest session: state, source, packets, episodes, limits", async () => {
    server.use(...lab([RADIO, REPLAY], { 2: "MOVING", 1: "OFFLINE" }))
    const { container } = open("/nut-that")
    expect(await screen.findByText("Đang dịch chuyển nhanh")).toBeInTheDocument()
    expect(screen.getByText("Nhận qua LoRa")).toBeInTheDocument()
    expect(screen.getByText("4 / 1")).toBeInTheDocument()
    const row = within(screen.getByRole("table")).getAllByRole("row")[1]
    expect(row).toHaveTextContent("3")
    expect(row).toHaveTextContent("09:00:00")
    expect(row).toHaveTextContent("0,90")
    expect(screen.getByText(LAB.rule)).toBeInTheDocument()
    expect(screen.getByText(LAB.moisture)).toBeInTheDocument()
    expect(container.textContent).not.toMatch(/NORMAL|ADVISORY|WATCH|WARNING|DANGER/)
  })

  it("a finished replay says so, and is not a lost connection", async () => {
    server.use(...lab([RADIO, REPLAY], { 2: "STILL", 1: "OFFLINE" }))
    open("/nut-that")
    expect(await screen.findByText("Đứng yên")).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText("Phiên đo"), { target: { value: "1" } })
    expect(await screen.findByText("Đã phát xong")).toBeInTheDocument()
    expect(screen.getByText("Phát lại dữ liệu đo ngày 22/12/2026")).toBeInTheDocument()
    expect(screen.queryByText("Mất kết nối")).not.toBeInTheDocument()
  })

  it("a silent radio session is a lost connection", async () => {
    server.use(...lab([RADIO], { 2: "OFFLINE" }))
    open("/nut-that")
    expect(await screen.findByText("Mất kết nối")).toBeInTheDocument()
  })

  it("says the service is off on 502 and gives the command", async () => {
    server.use(http.get("*/lab-api/sessions", () => new HttpResponse(null, { status: 502 })), down)
    open("/nut-that")
    await waitFor(() => expect(screen.getByText(LAB.off)).toBeInTheDocument(), { timeout: 4000 })
    expect(screen.getByText(LAB.offCommand)).toBeInTheDocument()
  })

  it("says so when no packet has arrived yet", async () => {
    server.use(...lab([], {}))
    open("/nut-that")
    expect(await screen.findByText(LAB.empty)).toBeInTheDocument()
  })
})

describe("banner", () => {
  it("the lab page has its own banner and no status bar of the simulated nodes", async () => {
    server.use(...lab([RADIO], { 2: "STILL" }))
    open("/nut-that")
    expect(await screen.findByText("Đứng yên")).toBeInTheDocument()
    expect(screen.getByRole("note")).toHaveTextContent(LAB.banner)
    expect(screen.queryByText("Không gọi được máy chủ API")).not.toBeInTheDocument()
  })

  it("a pop-up of a simulated node does not stay on the lab page", async () => {
    const alert = (event_id: string, ts_utc: string) => ({
      run_id: 1, event_id, ts_utc, status: "DRY_RUN", node_id: "N", level: "DANGER", prev_level: null, kind: "RAISE",
      channel: null, text: null, detected_wall: ts_utc,
    })
    const items = [alert("e1", "2017-07-01T00:00:00Z")]
    server.use(
      http.get("*/api/alerts", () =>
        HttpResponse.json({ items, total: items.length, next_cursor: null, server_now_utc: "2026-12-23T02:00:00Z", facets: null })),
      ...lab([RADIO], { 2: "STILL" }),
    )
    const client = new QueryClient()
    open("/gioi-thieu", client)
    await waitFor(() => expect(sessionStorage.getItem("lews_seen_alerts")).toContain("e1"))
    items.push(alert("e2", "2017-07-02T00:00:00Z"))
    void client.refetchQueries({ queryKey: ["alerts", "latest"] })
    expect(await screen.findByText(/Tin mới: DANGER/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole("link", { name: "Nút thật" }))
    expect(await screen.findByText("Đứng yên")).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByText(/Tin mới/)).not.toBeInTheDocument())
  })

  it.each(["/tong-quan", "/theo-doi-nut", "/ban-do", "/thong-bao", "/gioi-thieu"])("%s keeps the common banner", async (path) => {
    server.use(down)
    open(path)
    expect(screen.getByRole("note")).toHaveTextContent(BANNERS.replay)
    expect(screen.getByRole("link", { name: "Nút thật" })).toHaveAttribute("href", "/nut-that")
    await waitFor(() => expect(screen.getByText("Không gọi được máy chủ API")).toBeInTheDocument(), { timeout: 4000 })
  })
})
