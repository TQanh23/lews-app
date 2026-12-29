import { readFileSync, readdirSync, statSync } from "node:fs"
import { join, resolve } from "node:path"
import { describe, expect, it } from "vitest"
import { ABOUT, ALERT_RULE, ALERT_VI, ALERTS_TEXT, AREA, BANNER_MORE, BANNERS, FORECAST, HEALTH_VI, LAB, NODE_STATUS, SENSOR, SOURCE_LINES, STATUS, expandKeys, nodeName } from "./labels"

const SRC = resolve(__dirname, "..")
const files = (d: string): string[] =>
  readdirSync(d).flatMap((f) => {
    const p = join(d, f)
    return statSync(p).isDirectory() ? files(p) : [p]
  })

describe("G4 wording", () => {
  // Test files name the banned words; everything else under src/ must not contain them.
  const sources = files(SRC).filter((p) => !/\.test\.tsx?$/.test(p))
  const banned = [/realtime/i, /real-time/i, /real time/i, /emergency/i, /evacuat/i, /báo động/i, /sơ tán/i, /khẩn cấp/i, /ai_score/i, /\bR7\b/]
  it.each(banned)("no %s in src/", (re) => {
    expect(sources.filter((p) => re.test(readFileSync(p, "utf8")))).toEqual([])
  })

  it('no file under src/ other than lib/labels.ts and *.test.* contains "mô phỏng"', () => {
    const others = sources.filter((p) => !p.endsWith(join("lib", "labels.ts")))
    expect(others.filter((p) => /mô phỏng/i.test(readFileSync(p, "utf8")))).toEqual([])
  })

  it("every banner says simulated and not an official warning", () => {
    for (const b of [...Object.values(BANNERS), LAB.banner]) {
      expect(b).toContain("mô phỏng")
      expect(b).toContain("không phải cảnh báo chính thức")
    }
  })
})

// The Streamlit app (lews_ui) keeps its own wording: the two are no longer compared text by text.
describe("levels of the real node (m17_8)", () => {
  it("have other colours than the classes of AI2, and one meaning on every page", () => {
    const mine = Object.values(LAB.levels)
    const ai2: string[] = Object.values(LAB.ai2.colors)
    expect(mine.filter((x) => ai2.includes(x.color))).toEqual([])
    expect(ABOUT.labLevels.rows.map((r) => [r[0], r[1]])).toEqual(mine.reverse().map((x) => [x.name, x.meaning]))
  })
  it("promise nothing", () => {
    expect(ABOUT.labLevels.notes[0]).toBe("Critical không có nghĩa là chắc chắn sạt; khối trượt nhỏ có thể không lên tới Critical.")
    expect(ABOUT.labLevels.rows[2][2]).toContain("không có nghĩa là an toàn")
  })
})

describe("codes of the data stay out of the texts", () => {
  const CODE = /\b[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)+\b|\b(?:NORMAL|WARNING|DANGER|WSR|W3|QC|cooldown|dry.run)\b|lsa2_8|\bm1\d_\d/
  const flat = (x: unknown): string[] =>
    typeof x === "string" ? [x] : x && typeof x === "object" ? Object.values(x).flatMap(flat) : []
  it("in banners, states, sources and the two alerts", () => {
    const shown = [BANNERS, BANNER_MORE, SOURCE_LINES, STATUS, NODE_STATUS, ALERT_VI, HEALTH_VI, AREA, SENSOR, ALERTS_TEXT, ALERT_RULE("Nguy cơ cao", 6), ABOUT.limits, ABOUT.ai, ABOUT.labLevels, FORECAST, LAB.triggers, Object.values(LAB.levels), LAB.noCritical, Object.values(LAB.forecast.reasons)].flatMap(flat)
    expect(shown.filter((t) => CODE.test(t))).toEqual([])
  })
  it.each([
    ["SIM13C_9956", "Nút 9956"], ["LAB_NHAT_01", "Nút thí nghiệm 01"], ["YB_NOW_I6", "Nút giờ hiện tại"],
    ["YB_NOW_IMERG", "Nút giờ hiện tại (mưa vệ tinh)"], ["YB_REPLAY2017", "Nút phát lại mưa 2017"], ["HYD_AI_2025", "Nút dự báo bằng AI"], ["N1", "N1"], [null, "–"],
  ])("nodeName(%s) = %s", (id, name) => expect(nodeName(id)).toBe(name))
})

describe("expandKeys (ops.expand_keys)", () => {
  it("replay keeps the keys", () => expect(expandKeys(["node", "rain", "clock"], "replay", false)).toEqual(["node", "rain", "clock"]))
  it("now replaces rain and clock", () =>
    expect(expandKeys(["node", "rain", "clock"], "now", true)).toEqual(["node", "rain_now", "replay_now", "clock_now"]))
  it("mixed keeps both", () =>
    expect(expandKeys(["rain", "clock"], "mixed", false)).toEqual(["rain", "rain_now", "clock", "clock_now"]))
})
