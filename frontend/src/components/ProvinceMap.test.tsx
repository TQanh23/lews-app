import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { render, screen } from "@testing-library/react"
import { http, HttpResponse } from "msw"
import { setupServer } from "msw/node"
import { afterAll, beforeAll, expect, it } from "vitest"
import { ProvinceMap } from "./ProvinceMap"

const server = setupServer(http.get("*/api/*", () => new HttpResponse(null, { status: 503 })))
beforeAll(() => server.listen())
afterAll(() => server.close())

it("says that the map could not be loaded instead of loading for ever", async () => {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <ProvinceMap nodes={[]} levels={{}} height={100} />
    </QueryClientProvider>,
  )
  expect(await screen.findByText("Không tải được bản đồ, đang thử lại.")).toBeInTheDocument()
})
