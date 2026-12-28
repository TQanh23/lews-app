import { NavLink, Outlet, useLocation } from "react-router"
import { Toaster } from "sonner"
import { LAB } from "@/lib/labels"
import { Notice, NoticeBox } from "./Notice"
import { RouteBoundary } from "./RouteBoundary"
import { useNewAlertToasts } from "./useNewAlertToasts"

const PAGES = [
  { path: "/tong-quan", title: "Tổng quan" },
  { path: "/theo-doi-nut", title: "Nút cảm biến" },
  { path: "/ban-do", title: "Bản đồ" },
  { path: "/thong-bao", title: "Thông báo" },
  { path: "/gioi-thieu", title: "Giới thiệu" },
] as const

export function Layout() {
  const { pathname } = useLocation()
  // The banner, status bar and message pop-ups are about the simulated nodes: not on the page of the real one.
  const lab = pathname.startsWith("/nut-that")
  useNewAlertToasts(!lab)
  return (
    <div className="min-h-svh bg-[#f4f5f6]">
      <div className="mx-auto flex max-w-7xl flex-col gap-5 px-4 py-4 sm:px-6">
        <header className="flex flex-wrap items-center gap-x-8 gap-y-2">
          <span className="text-lg font-semibold">LEWS Yên Bái</span>
          <nav className="flex flex-wrap gap-1 text-sm sm:ml-auto">
            {PAGES.map((p) => (
              <NavLink
                key={p.path}
                to={p.path}
                className={({ isActive }) =>
                  // the real node is one of the sensor nodes in the menu
                  `rounded-lg px-3 py-2 hover:bg-card ${isActive || (lab && p.path === "/theo-doi-nut") ? "bg-card font-semibold" : "text-muted-foreground"}`
                }
              >
                {p.title}
              </NavLink>
            ))}
          </nav>
        </header>
        {lab ? <NoticeBox>{LAB.banner}</NoticeBox> : <Notice />}
        <main>
          <RouteBoundary key={pathname.split("/")[1]}>
            <Outlet />
          </RouteBoundary>
        </main>
        <Toaster position="bottom-right" visibleToasts={3} />
      </div>
    </div>
  )
}
