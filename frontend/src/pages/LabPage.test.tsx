import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { http, HttpResponse } from "msw"
import { setupServer } from "msw/node"
import { MemoryRouter } from "react-router"
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest"
import type { LabAi2, LabAlert, LabSession, LabSessionDetail } from "@/api/lab"
import { App } from "@/App"
import { ABOUT, API_DOWN, BANNERS, LAB, SENSOR } from "@/lib/labels"

vi.mock("@/components/ProvinceMap", () => ({ ClassLegend: () => null, ProvinceMap: () => <div data-testid="map" /> }))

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
  tilt_deg: [0, 0.9], tilt_change: [null, 0.9012], dynamic_rms_g: [0.004, 0.005], packet_seq: [2, 3],
  forecast: { mode: "ai", tau: 0.5, p: [null, 0.204], p_critical: [null, 0.1], critical_available: true, source: ["RULE", "AI"], reason: ["WARMUP", null], rule_only: [3] },
  level: ["NORMAL", "NORMAL"],
})

const server = setupServer()
beforeAll(() => server.listen({ onUnhandledFrame: "error" }))
afterEach(() => { server.resetHandlers(); sessionStorage.clear(); vi.unstubAllGlobals() })
afterAll(() => server.close())

const down = http.get("*/api/*", () => HttpResponse.error())
const ALERT: LabAlert = {
  alert_id: 5, session_id: 2, node_id: "LAB_NHAT_01", mode: "LIVE", packet_seq: 7, change_deg: 0.5234, message_status: "OFF",
  ts_utc: "2026-12-24T07:44:58.300Z", raised_at: "2026-12-24T07:44:59.000Z", acked_at: null, trigger: "RULE", p: null,
  level: "WARNING", critical_packet_seq: null, critical_p: null, critical_ts_utc: null, critical_at: null, critical_message_status: null, // as an alert of before m17_8
}
const AI2: LabAi2 = {
  status: "OK", ts_utc: [RADIO.first_ts_utc, RADIO.last_ts_utc], label: ["Normal", "Warning"],
  proba: { Normal: [0.9, 0.2], Warning: [0.1, 0.7], Critical: [0, 0.1] }, in_domain: [false, false],
}
const lab = (sessions: LabSession[], states: Record<number, LabSessionDetail["state"]>, alerts: LabAlert[] = []) => [
  http.get("*/lab-api/alerts", () => HttpResponse.json(alerts)),
  http.get("*/lab-api/sessions", () => HttpResponse.json(sessions)),
  http.get("*/lab-api/sessions/:id/ai2", () => HttpResponse.json({ status: "OFF" })),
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
    expect(screen.getByText(LAB.radio)).toBeInTheDocument()
    expect(screen.getByText("Số đo nhận / mất: 4 / 1.")).toBeInTheDocument()
    expect(screen.getByText("Dịch chuyển nhanh từ 09:00:00 đến 09:00:30, đổi nhiều nhất 0,90° trong 20 giây.")).toBeInTheDocument()
    expect(screen.getByText("Khả năng sạt trong 2 phút tới ở lần đo cuối: 0,20 trên thang 0 đến 1, báo từ 0,50.")).toBeInTheDocument()
    expect(screen.getByText(LAB.forecast.limit)).toBeInTheDocument()
    expect(screen.getByText("Luật nghiêng đã báo mà AI chưa báo: 1 lần đo.")).toBeInTheDocument()
    expect(screen.getByText(new RegExp(LAB.forecast.ruleOnly))).toBeInTheDocument()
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

describe("Dự báo bằng AI của nút thật (m17_7)", () => {
  const withForecast = (f: Partial<LabSessionDetail["forecast"]>, alerts: LabAlert[] = []) => {
    const d = detail(RADIO, "STILL")
    server.use(http.get("*/lab-api/sessions/2", () => HttpResponse.json({ ...d, forecast: { ...d.forecast, ...f } })), ...lab([RADIO], { 2: "STILL" }, alerts))
    open("/nut-that")
  }
  it.each(Object.entries(LAB.forecast.reasons))("says why the tilt rule decides: %s", async (reason, text) => {
    withForecast({ p: [null, null], p_critical: [null, null], critical_available: false, source: ["RULE", "RULE"], reason: ["WARMUP", reason], rule_only: [] })
    expect(await screen.findByText(`Chỉ có luật nghiêng, chưa đánh giá được mức Critical: ${text}.`)).toBeInTheDocument()
    expect(screen.queryByText(LAB.forecast.title)).not.toBeInTheDocument() // no empty plot
  })
  it("a session of before the forecast, and the forecast switched off", async () => {
    withForecast({ p: [null, null], critical_available: false, source: [null, null], reason: [null, null], rule_only: [] })
    expect(await screen.findByText(new RegExp(LAB.forecast.before))).toBeInTheDocument()
    cleanup()
    withForecast({ mode: "rule", p: [null, null], critical_available: false, source: [null, null], reason: [null, null], rule_only: [] })
    expect(await screen.findByText(LAB.cannotTell)).toBeInTheDocument()
    expect(screen.getByText(`${LAB.noCritical.rule}: ${LAB.noCritical.off}.`)).toBeInTheDocument()
  })
  it("an alert says what raised it", async () => {
    withForecast({}, [{ ...ALERT, trigger: "AI", p: 0.93 }])
    expect(await screen.findByRole("alert")).toHaveTextContent("Cảnh báo thử nghiệm: AI đoán đất trong máng có thể sạt trong 2 phút tới, lúc 14:44:58.")
    await waitFor(() => expect(screen.getByRole("table", { name: SENSOR.labAlerts })).toHaveTextContent("14:44:58Warning–AI0,52"))
  })
})

describe("AI2 (m17_6)", () => {
  it("shows the class of the last packet, the counts and the limits, and raises nothing", async () => {
    server.use(http.get("*/lab-api/sessions/2/ai2", () => HttpResponse.json(AI2)), ...lab([RADIO], { 2: "STILL" }))
    const { container } = open("/nut-that")
    const panel = (await screen.findByRole("heading", { name: LAB.ai2.title })).closest("section")!
    await waitFor(() => expect(panel).toHaveTextContent("Lần đo cuối: lớp Warning (xác suất 0,70, lúc 09:00:30). 2/2 lần đo nằm ngoài vùng"))
    expect(within(panel).getByRole("list")).toHaveTextContent("Normal: 1 lần đoWarning: 1 lần đoCritical: 0 lần đo")
    expect(within(panel).getByText(LAB.ai2.notLevel)).toBeInTheDocument()
    expect(panel).toHaveTextContent(LAB.ai2.note)
    expect(screen.queryByRole("alert")).not.toBeInTheDocument()
    expect(container.textContent).not.toMatch(/NORMAL|ADVISORY|WATCH|WARNING|DANGER/)
  })

  it("the page works as before when AI2 is off or broken", async () => {
    server.use(http.get("*/lab-api/sessions/2/ai2", () => new HttpResponse(null, { status: 500 })), ...lab([RADIO], { 2: "MOVING" }))
    open("/nut-that")
    expect(await screen.findByText("Đang dịch chuyển nhanh")).toBeInTheDocument()
    expect(await screen.findByText(LAB.ai2.off, undefined, { timeout: 4000 })).toBeInTheDocument()
  })
})

describe("Cảnh báo thử nghiệm (m17_3)", () => {
  const TEXT = "Cảnh báo thử nghiệm: đất trong máng dịch chuyển nhanh. Góc đổi 0,52° trong 20 giây, lúc 14:44:58."
  const table = () => screen.getByRole("table", { name: SENSOR.labAlerts })

  it("the red bar stays when the node is still again, and goes after the acknowledgement", async () => {
    const alerts = [ALERT]
    server.use(
      http.post("*/lab-api/alerts/5/ack", () => {
        alerts[0] = { ...ALERT, acked_at: "2026-12-24T07:46:00.000Z" }
        return HttpResponse.json({ status: "ok" })
      }),
      ...lab([RADIO], { 2: "STILL" }, alerts),
    )
    const { container } = open("/nut-that")
    expect(await screen.findByText("Đứng yên")).toBeInTheDocument()
    expect(await screen.findByRole("alert")).toHaveTextContent(TEXT)
    expect(screen.queryByText(LAB.lost)).not.toBeInTheDocument()
    expect(container.textContent).not.toMatch(/NORMAL|ADVISORY|WATCH|WARNING|DANGER/)
    fireEvent.click(screen.getByRole("button", { name: "Xác nhận" }))
    await waitFor(() => expect(screen.queryByRole("alert")).not.toBeInTheDocument())
    expect(table()).toHaveTextContent("24/12/2026 14:44:58Warning–luật nghiêng0,52trực tiếp24/12/2026 14:46:00tắt")
  })

  it("one line per alert, and a replay says so", async () => {
    server.use(...lab([RADIO, REPLAY], { 2: "STILL", 1: "OFFLINE" }, [{ ...ALERT, message_status: "DRY_RUN" }, { ...ALERT, alert_id: 4, session_id: 1, mode: "REPLAY" }]))
    open("/nut-that")
    const bar = await screen.findByRole("alert")
    expect(within(bar).getAllByRole("button", { name: "Xác nhận" })).toHaveLength(2)
    expect(within(bar).getByText(TEXT)).toBeInTheDocument()
    expect(within(bar).getByText(/^Cảnh báo thử nghiệm \(phát lại dữ liệu đo\): /)).toBeInTheDocument()
    await waitFor(() => expect(table()).toHaveTextContent(LAB.messages.DRY_RUN))
  })

  it("the bar stays when the acknowledgement does not reach the service", async () => {
    server.use(http.post("*/lab-api/alerts/5/ack", () => HttpResponse.error()), ...lab([RADIO], { 2: "STILL" }, [ALERT]))
    open("/nut-that")
    fireEvent.click(await screen.findByRole("button", { name: "Xác nhận" }))
    expect(await screen.findByText(LAB.ackFailed)).toBeInTheDocument()
    expect(screen.getByRole("alert")).toHaveTextContent(TEXT)
    expect(screen.getByRole("button", { name: "Xác nhận" })).toBeEnabled()
  })

  it("says the node is lost, whichever session is shown, but not for a finished replay", async () => {
    server.use(...lab([REPLAY, RADIO], { 2: "OFFLINE", 1: "OFFLINE" }, [ALERT]))
    const { unmount } = open("/nut-that")
    expect(await screen.findByText("Đã phát xong")).toBeInTheDocument()
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent(LAB.lost))
    unmount()
    server.use(...lab([REPLAY, RADIO], { 2: "OFFLINE", 1: "OFFLINE" }, [{ ...ALERT, session_id: 1, mode: "REPLAY" }]))
    open("/nut-that")
    expect(await screen.findByText("Đã phát xong")).toBeInTheDocument()
    expect(await screen.findByRole("alert")).not.toHaveTextContent(LAB.lost)
  })

  it("the bar stays when the service stops", async () => {
    server.use(...lab([RADIO], { 2: "MOVING" }, [ALERT]))
    const client = new QueryClient()
    open("/nut-that", client)
    expect(await screen.findByRole("alert")).toHaveTextContent(TEXT)
    server.use(http.get("*/lab-api/*", () => new HttpResponse(null, { status: 502 })))
    await waitFor(() => expect(screen.getByText(LAB.lost)).toBeInTheDocument(), { timeout: 6000 })
    expect(screen.getByText(new RegExp("^Cảnh báo thử nghiệm:"))).toBeInTheDocument()
  }, 10_000)

  it("beeps only when turned on, until the acknowledgement", async () => {
    const beep = { start: vi.fn(), stop: vi.fn(), connect: vi.fn(), loop: false }
    const close = vi.fn()
    vi.stubGlobal("AudioContext", class {
      sampleRate = 100
      close = close
      createBuffer = () => ({ getChannelData: () => new Float32Array(100) })
      createBufferSource = () => beep
    })
    const alerts = [ALERT]
    server.use(
      http.post("*/lab-api/alerts/5/ack", () => {
        alerts[0] = { ...ALERT, acked_at: "2026-12-24T07:46:00.000Z" }
        return HttpResponse.json({ status: "ok" })
      }),
      ...lab([RADIO], { 2: "STILL" }, alerts),
    )
    open("/nut-that")
    await screen.findByRole("alert")
    expect(beep.start).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole("button", { name: "Bật âm báo" }))
    expect(beep.start).toHaveBeenCalledOnce()
    expect(beep.loop).toBe(true)
    fireEvent.click(screen.getByRole("button", { name: "Xác nhận" }))
    await waitFor(() => expect(beep.stop).toHaveBeenCalledOnce())
    fireEvent.click(screen.getByRole("button", { name: "Tắt âm báo" }))
    expect(close).toHaveBeenCalledOnce()
  })

  it("the sound stays on when another session is chosen and when the service stops", async () => {
    const beep = { start: vi.fn(), stop: vi.fn(), connect: vi.fn(), loop: false }
    vi.stubGlobal("AudioContext", class {
      sampleRate = 100
      close = vi.fn()
      createBuffer = () => ({ getChannelData: () => new Float32Array(100) })
      createBufferSource = () => beep
    })
    server.use(...lab([RADIO, REPLAY], { 2: "STILL", 1: "OFFLINE" }, [ALERT]))
    open("/nut-that")
    expect(await screen.findByText("Đứng yên")).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: LAB.soundOn }))
    await waitFor(() => expect(beep.start).toHaveBeenCalledOnce())
    fireEvent.change(screen.getByLabelText("Phiên đo"), { target: { value: "1" } })
    expect(await screen.findByText("Đã phát xong")).toBeInTheDocument()
    expect(beep.stop).not.toHaveBeenCalled()
    server.use(http.get("*/lab-api/*", () => new HttpResponse(null, { status: 502 })))
    await waitFor(() => expect(screen.getByText(LAB.off)).toBeInTheDocument(), { timeout: 6000 })
    expect(screen.getByRole("button", { name: LAB.soundOff })).toBeInTheDocument()
    expect(beep.stop).not.toHaveBeenCalled()
  }, 10_000)
})

describe("Ba mức (m17_8)", () => {
  const show = (d: Partial<LabSessionDetail>, alerts: LabAlert[] = [], path = "/nut-that") => {
    server.use(http.get("*/lab-api/sessions/2", () => HttpResponse.json({ ...detail(RADIO, "STILL"), ...d })), ...lab([RADIO], { 2: "STILL" }, alerts))
    return open(path)
  }
  const up = { level: "CRITICAL", critical_packet_seq: 9, critical_p: 0.8, critical_ts_utc: "2026-12-24T07:45:18.300Z", critical_at: "2026-12-24T07:45:19.000Z", critical_message_status: "SENT" } as const

  it.each([
    ["NORMAL", "Normal", "Chưa thấy dấu hiệu"], ["WARNING", "Warning", "Có thể sạt trong 2 phút tới"], ["CRITICAL", "Critical", "Đất đã dịch nhiều"],
  ] as const)("the newest packet at %s is the largest text, with its meaning and the state below", async (level, name, meaning) => {
    show({ level: ["NORMAL", level] })
    const big = await screen.findByRole("status")
    expect(big).toHaveTextContent(name)
    expect(big).toHaveClass("text-4xl")
    expect(big.parentElement).toHaveTextContent(`${name}${meaning}Đứng yên`)
    expect(screen.queryByText(/đánh giá được mức Critical/)).not.toBeInTheDocument()
  })

  it.each([[RADIO, "Mất kết nối"], [REPLAY, "Đã phát xong"]])("without new packets the old level is not the current one", async (s, state) => {
    server.use(http.get("*/lab-api/sessions/:id", () => HttpResponse.json({ ...detail(s, "OFFLINE"), level: ["NORMAL", "CRITICAL"] })), ...lab([s], {}))
    open("/nut-that")
    expect(await screen.findByRole("status")).toHaveTextContent(new RegExp(`^${state}$`))
    expect(screen.getByText("Mức ở lần đo cuối là Critical, không phải mức hiện tại")).toBeInTheDocument()
  })

  // the soil slid and lies still: the newest packet is Normal while the sensor is still off its start (replay of run6)
  it.each([["/nut-that", LAB.pastNote], ["/thong-bao", LAB.pastNote], ["/", "đo trực tiếp"]])("%s: back at Normal it says how high the session went and when", async (path, note) => {
    const ts_utc = ["2026-12-23T02:00:00.000Z", "2026-12-23T02:00:10.000Z", "2026-12-23T02:00:20.000Z", "2026-12-23T02:00:30.000Z"]
    show({ ts_utc, level: ["WARNING", "CRITICAL", "CRITICAL", "NORMAL"] }, [{ ...ALERT, ...up, acked_at: "2026-12-24T07:46:00.000Z" }], path)
    const text = await screen.findByText(/Phiên này đã lên Critical lúc 09:00:10/)
    expect(text).toHaveTextContent(note)
    expect(document.body).toHaveTextContent("Chưa thấy dấu hiệu mới")
    expect(document.body).not.toHaveTextContent(/an toàn|không dịch chuyển thêm/)
  })

  it.each([["/nut-that", ["NORMAL", "NORMAL"]], ["/thong-bao", ["NORMAL", "NORMAL"]], ["/", ["NORMAL", "NORMAL"]], ["/nut-that", ["CRITICAL", "NORMAL"]]] as const)(
    "%s %s: Normal while the tilt rule is on does not say that there is no sign", async (path, level) => {
      show({ state: "MOVING", level: [...level] }, [], path)
      expect(await screen.findByText(new RegExp(LAB.normalBut.moving))).toBeInTheDocument()
      expect(document.body).not.toHaveTextContent(LAB.levels.NORMAL.meaning)
      expect(screen.queryAllByText(/Phiên này đã lên Critical/)).toHaveLength(level[0] === "CRITICAL" ? 1 : 0)
    })

  it("Warning while the tilt rule is on keeps its own meaning", async () => {
    show({ state: "MOVING", level: ["NORMAL", "WARNING"] })
    expect(await screen.findByText(LAB.levels.WARNING.meaning)).toBeInTheDocument()
    expect(screen.getByText(LAB.states.MOVING.label)).toBeInTheDocument()
  })

  it("says nothing about earlier packets when the newest one is at the highest level", async () => {
    show({ level: ["WARNING", "CRITICAL"] })
    expect(await screen.findByRole("status")).toHaveTextContent("Critical")
    expect(screen.queryByText(/Phiên này đã lên/)).not.toBeInTheDocument()
  })

  it("the band has one cell per packet at its time, with the counts in words", async () => {
    show({ level: ["NORMAL", "CRITICAL"] })
    const cells = (await screen.findByRole("img", { name: LAB.levelBand })).children
    expect([...cells].map((c) => c.getAttribute("title"))).toEqual(["09:00:00 · Normal", "09:00:30 · Critical"])
    expect((cells[1] as HTMLElement).style.left).toMatch(/^66\.6/) // 10 s of 30 s, up to the packet
    for (const t of ["Normal: 1 lần đo", "Warning: 0 lần đo", "Critical: 1 lần đo"]) expect(screen.getByText(t)).toBeInTheDocument()
  })

  it("says that Critical cannot be judged when only its file is broken", async () => {
    show({ level: ["NORMAL", "WARNING"], forecast: { ...detail(RADIO, "STILL").forecast, p: [null, 0.7], p_critical: [null, null], critical_available: false } })
    expect(await screen.findByText(`${LAB.noCritical.file}.`)).toBeInTheDocument()
    expect(screen.getByRole("status")).toHaveTextContent("Warning")
  })

  it("an alert that reached Critical says when, in the bar and in the table", async () => {
    show({}, [{ ...ALERT, ...up, trigger: "AI", p: 0.7, message_status: "SENT" }])
    const bar = await screen.findByRole("alert")
    expect(bar).toHaveTextContent("CriticalCảnh báo thử nghiệm: AI đoán đất trong máng có thể sạt trong 2 phút tới, lúc 14:44:58. Lên Critical lúc 14:45:18: đất đã dịch nhiều.")
    expect(bar.firstElementChild).toHaveStyle({ background: LAB.levels.CRITICAL.color })
    expect(await screen.findByRole("table", { name: SENSOR.labAlerts })).toHaveTextContent("14:44:58Critical24/12/2026 14:45:18AI0,52trực tiếp–đã gửi, Critical: đã gửi")
  })

  it("an alert raised at Critical does not claim that the forecast raised it", async () => {
    show({}, [{ ...ALERT, ...up, critical_packet_seq: ALERT.packet_seq, trigger: "AI", p: 0.2 }])
    expect(await screen.findByRole("alert")).toHaveTextContent("CriticalCảnh báo thử nghiệm: đất trong máng đã dịch nhiều, lúc 14:44:58.Xác nhận")
    expect(await screen.findByRole("table", { name: SENSOR.labAlerts })).toHaveTextContent(/trực tiếp–đã gửi$/)
  })

  it("an alert of before m17_8 is a Warning", async () => {
    show({}, [ALERT])
    const bar = await screen.findByRole("alert")
    expect(bar).toHaveTextContent(/^Warning/)
    expect(bar.firstElementChild).toHaveStyle({ background: LAB.levels.WARNING.color })
  })

  it("sounds again when Critical comes after the Warning was acknowledged", async () => {
    const beep = { start: vi.fn(), stop: vi.fn(), connect: vi.fn(), loop: false }
    vi.stubGlobal("AudioContext", class {
      sampleRate = 100
      close = vi.fn()
      createBuffer = () => ({ getChannelData: () => new Float32Array(100) })
      createBufferSource = () => beep
    })
    const alerts = [ALERT]
    server.use(http.post("*/lab-api/alerts/5/ack", () => {
      alerts[0] = { ...ALERT, acked_at: "2026-12-24T07:46:00.000Z" }
      return HttpResponse.json({ status: "ok" })
    }))
    show({}, alerts)
    await screen.findByRole("alert")
    fireEvent.click(screen.getByRole("button", { name: LAB.soundOn }))
    fireEvent.click(screen.getByRole("button", { name: "Xác nhận" }))
    await waitFor(() => expect(beep.stop).toHaveBeenCalledOnce())
    alerts.unshift({ ...ALERT, ...up, alert_id: 6, packet_seq: 9 })
    expect(await screen.findByRole("alert", undefined, { timeout: 4000 })).toHaveTextContent(/^Critical/)
    expect(beep.start).toHaveBeenCalledTimes(2)
  }, 10_000)

  it("Thông báo shows the level of now beside the alerts", async () => {
    show({ level: ["NORMAL", "WARNING"] }, [], "/thong-bao")
    expect((await screen.findByText("Warning")).parentElement).toHaveTextContent("Mức lúc này: Warning. Có thể sạt trong 2 phút tới.")
  })

  it("Giới thiệu explains the three levels and their limits", async () => {
    show({}, [], "/gioi-thieu")
    const t = await screen.findByRole("table", { name: ABOUT.labLevels.title })
    expect(within(t).getAllByRole("row")).toHaveLength(4)
    for (const n of ABOUT.labLevels.notes) expect(screen.getByText(n)).toBeInTheDocument()
  })
})

describe("banner", () => {
  it("the lab page has its own banner and no status bar of the simulated nodes", async () => {
    server.use(...lab([RADIO], { 2: "STILL" }))
    open("/nut-that")
    expect(await screen.findByText("Đứng yên")).toBeInTheDocument()
    expect(screen.getByRole("note")).toHaveTextContent(LAB.banner)
    expect(screen.queryByText(API_DOWN.label)).not.toBeInTheDocument()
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
    expect(await screen.findByText(/Tin mới: N lên mức DANGER/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole("link", { name: "Nút cảm biến" }))
    fireEvent.click(await screen.findByRole("link", { name: /Nút thí nghiệm/ }))
    expect(await screen.findByText("Đứng yên")).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByText(/Tin mới/)).not.toBeInTheDocument())
  })

  it.each(["/theo-doi-nut", "/ban-do", "/gioi-thieu"])("%s keeps the common banner and does not ask the lab service", async (path) => {
    const labCalls = vi.fn()
    server.use(http.all("*/lab-api/*", () => { labCalls(); return HttpResponse.error() }), down)
    open(path)
    expect(screen.getByRole("note")).toHaveTextContent(BANNERS.replay)
    expect(screen.getByRole("link", { name: "Nút cảm biến" })).toHaveAttribute("href", "/theo-doi-nut")
    await waitFor(() => expect(screen.getByText(API_DOWN.label)).toBeInTheDocument(), { timeout: 4000 })
    expect(labCalls).not.toHaveBeenCalled()
  })
})
