import { render, screen, waitFor } from "@testing-library/react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { MemoryRouter } from "react-router"
import { http, HttpResponse } from "msw"
import { setupServer } from "msw/node"
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest"
import type { Status } from "@/api/client"
import { App } from "./App"
import { newAlerts } from "./components/useNewAlertToasts"
import { statusParts } from "./lib/status"
import { BANNERS } from "./lib/labels"

const STATUS: Status = {
  state: "LIVE", server_now_utc: "2026-12-21T05:04:09Z", db: "sqlite", mode: "mixed", replay_now: false,
  services: [], last_packet_age_s: 2.4, replay_data_until_utc: "2017-07-31T20:10:00Z", speeds_h_per_s: [1, 0.5],
  now_runs: [
    { node_id: "YB_NOW_I6", data_until_utc: "2026-12-21T02:50:00Z", lag_h: 2.1, waiting_rain: false },
    { node_id: "YB_NOW_X", data_until_utc: null, lag_h: null, waiting_rain: false },
  ],
}
const PAGE = { items: [], total: 0, next_cursor: null, server_now_utc: STATUS.server_now_utc, facets: null }

const server = setupServer()
beforeAll(() => server.listen({ onUnhandledFrame: "error" }))
afterEach(() => { server.resetHandlers(); sessionStorage.clear() })
afterAll(() => server.close())

const renderApp = () =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={["/"]}>
        <App />
      </MemoryRouter>
    </QueryClientProvider>,
  )

describe("layout", () => {
  it("shows the mode banner, the live status and the overview page", async () => {
    server.use(
      http.get("*/api/status", () => HttpResponse.json(STATUS)),
      http.get("*/api/alerts", () => HttpResponse.json(PAGE)),
    )
    renderApp()
    expect(await screen.findByText("Đang cập nhật liên tục")).toBeInTheDocument()
    expect(screen.getByRole("note")).toHaveTextContent(BANNERS.mixed)
    expect(screen.getByRole("heading", { name: "Tổng quan" })).toBeInTheDocument()
  })

  it("shows DOWN when the API cannot read the database", async () => {
    server.use(
      http.get("*/api/status", () => HttpResponse.json({ detail: "DB_DOWN" }, { status: 503 })),
      http.get("*/api/alerts", () => HttpResponse.json({ detail: "DB_DOWN" }, { status: 503 })),
    )
    renderApp()
    await waitFor(() => expect(screen.getByText("không đọc được cơ sở dữ liệu")).toBeInTheDocument(), { timeout: 4000 })
    expect(screen.getByText("Dịch vụ ngừng")).toBeInTheDocument()
    expect(screen.getByRole("note")).toHaveTextContent(BANNERS.replay)
  })

  it("shows API_DOWN when the API does not answer", async () => {
    server.use(
      http.get("*/api/status", () => HttpResponse.error()),
      http.get("*/api/alerts", () => HttpResponse.error()),
      http.get("*/api/nodes", () => HttpResponse.error()),
    )
    renderApp()
    await waitFor(() => expect(screen.getByText("Không gọi được máy chủ API")).toBeInTheDocument(), { timeout: 4000 })
    expect(screen.getByText("chưa có dữ liệu")).toBeInTheDocument()
  })
})

it("status parts follow ops.status_bar", () => {
  expect(statusParts(STATUS)).toEqual([
    "gói cuối 2 s trước",
    "dữ liệu đến 01/08/2017 03:10 (giờ VN, tua 1/0,5 giờ dữ liệu mỗi giây)",
    "YB_NOW_I6: dữ liệu đến 21/12/2026 09:50 (giờ VN), trễ 2 giờ so với hiện tại, theo giờ thật",
    "YB_NOW_X: chờ mốc mưa",
    "làm mới lúc 12:04:09",
  ])
})

it("newAlerts skips BACKFILL and seen keys, oldest first", () => {
  const a = (run_id: number, event_id: string, ts_utc: string, status = "DRY_RUN") => ({
    run_id, event_id, ts_utc, status, node_id: "N", level: "WARNING", prev_level: null, kind: "RAISE" as const,
    channel: null, text: null, spatial_class: "High", temporal_class: "Medium" as const, detected_wall: ts_utc,
  })
  const items = [a(1, "e3", "2017-07-03T00:00:00Z"), a(1, "e2", "2017-07-02T00:00:00Z", "BACKFILL"), a(1, "e1", "2017-07-01T00:00:00Z"), a(2, "e9", "2017-07-04T00:00:00Z")]
  expect(newAlerts(new Set(["2|e9"]), items).map((x) => x.event_id)).toEqual(["e1", "e3"])
})
