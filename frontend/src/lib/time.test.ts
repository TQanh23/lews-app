import { expect, it } from "vitest"
import { vn, vnClock } from "./time"

it("vn shows Vietnam time (UTC+7)", () => {
  expect(vn("2017-07-31T20:10:00Z")).toBe("01/08/2017 03:10")
  expect(vn("2017-07-31T20:10:00")).toBe("01/08/2017 03:10")
  expect(vn("2017-07-31T20:10:00+00:00")).toBe("01/08/2017 03:10")
  expect(vn(null)).toBe("–")
  expect(vnClock("2026-12-21T05:04:09Z")).toBe("12:04:09")
})
