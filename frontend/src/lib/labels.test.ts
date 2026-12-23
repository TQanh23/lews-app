import { readFileSync, readdirSync, statSync } from "node:fs"
import { join, resolve } from "node:path"
import { describe, expect, it } from "vitest"
import { ALERT_RULE, ALERT_VI, ALERTS_TEXT, ABOUT, BANNERS, HEALTH_VI, LAB, NODE_STATUS, SOURCE_LINES, STATUS, STATUS_VI, SUSC, expandKeys } from "./labels"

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
    expect(STATUS.LIVE.label).toBe("Đang cập nhật liên tục")
  })
})

describe("texts equal lews_ui/ops.py", () => {
  // Join Python's implicit string concatenation ("a "\n   "b") so each text is one substring of the file.
  const ops = readFileSync(resolve(SRC, "../lews_ui/ops.py"), "utf8").replace(/"\s*\n\s*"/g, "")
  const texts = [
    ...Object.values(BANNERS), ...Object.values(SOURCE_LINES), ...Object.values(STATUS).map((s) => s.label),
    ...Object.values(STATUS_VI), ...Object.values(NODE_STATUS), ...Object.values(ALERT_VI), ...Object.values(HEALTH_VI), SUSC,
  ]
  it.each(texts)("%s", (t) => expect(ops).toContain(`"${t}"`))
})

describe("texts equal lews_ui/ops_views/about.py and alerts.py", () => {
  const joinPy = (p: string) => readFileSync(resolve(SRC, p), "utf8").replace(/"\s*\n\s*f?"/g, "")
  const aboutPy = joinPy("../lews_ui/ops_views/about.py")
  const alertsPy = joinPy("../lews_ui/ops_views/alerts.py")

  const aboutTexts = [
    ...Object.values(ABOUT.headings),
    ABOUT.what,
    ...Object.values(ABOUT.diagram).map((s) => s.replace(/\n/g, "\\\\n")),
    ABOUT.order.map(([t, b]) => (b ? `**${t}**` : t)).join(""),
    ...Object.values(ABOUT.temp),
    ABOUT.matrixHeader.replace(/\\/g, "\\\\"),
    ABOUT.matrixSource.map(([t, c]) => (c ? `\`${t}\`` : t)).join(""),
    ...ABOUT.ruleHeaders,
    ...Object.values(ABOUT.ruleLabels),
    ...ABOUT.paramHeaders,
    ...Object.values(ABOUT.paramRows),
    ABOUT.lsa,
    ...ABOUT.limits,
  ]
  it.each(aboutTexts)("about.py contains %s", (t) => expect(aboutPy).toContain(t))

  const ruleJoined = ALERT_RULE("__MIN__", "__CD__")
    .map(([t, b]) => (b ? `**${t}**` : t))
    .join("")
  const alertTexts = [
    ...ruleJoined.split(/__MIN__|__CD__/),
    ...Object.values(ALERTS_TEXT),
  ]
  it.each(alertTexts)("alerts.py contains %s", (t) => expect(alertsPy).toContain(t))
})

describe("expandKeys (ops.expand_keys)", () => {
  it("replay keeps the keys", () => expect(expandKeys(["node", "rain", "clock"], "replay", false)).toEqual(["node", "rain", "clock"]))
  it("now replaces rain and clock", () =>
    expect(expandKeys(["node", "rain", "clock"], "now", true)).toEqual(["node", "rain_now", "replay_now", "clock_now"]))
  it("mixed keeps both", () =>
    expect(expandKeys(["rain", "clock"], "mixed", false)).toEqual(["rain", "rain_now", "clock", "clock_now"]))
})
