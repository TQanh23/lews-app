import { NavLink, Outlet, useLocation } from "react-router"
import { Toaster } from "sonner"
import { LAB } from "@/lib/labels"
import { Banner, BannerBox } from "./Banner"
import { RouteBoundary } from "./RouteBoundary"
import { StatusBar } from "./StatusBar"
import { useNewAlertToasts } from "./useNewAlertToasts"

const PAGES = [
  { path: "/tong-quan", title: "Tổng quan" },
  { path: "/theo-doi-nut", title: "Theo dõi nút" },
  { path: "/ban-do", title: "Bản đồ" },
  { path: "/thong-bao", title: "Thông báo" },
  { path: "/nut-that", title: "Nút thật" },
  { path: "/gioi-thieu", title: "Giới thiệu" },
] as const

export function Layout() {
  const { pathname } = useLocation()
  // The banner, status bar and message pop-ups are about the simulated nodes: not on the page of the real one.
  const lab = pathname.startsWith("/nut-that")
  useNewAlertToasts(!lab)
  return (
    <div className="mx-auto flex min-h-svh max-w-7xl flex-col gap-3 p-4">
      <header className="flex flex-wrap items-center gap-x-6 gap-y-2">
        <span className="font-semibold">LEWS Yên Bái · hệ thống thử nghiệm</span>
        <nav className="flex flex-wrap gap-1 text-sm">
          {PAGES.map((p) => (
            <NavLink
              key={p.path}
              to={p.path}
              className={({ isActive }) =>
                `rounded-md px-3 py-1.5 hover:bg-muted ${isActive ? "bg-muted font-medium" : "text-muted-foreground"}`
              }
            >
              {p.title}
            </NavLink>
          ))}
        </nav>
      </header>
      {lab ? (
        <BannerBox text={LAB.banner} />
      ) : (
        <>
          <Banner />
          <StatusBar />
        </>
      )}
      <main className="flex-1">
        <RouteBoundary key={pathname.split("/")[1]}>
          <Outlet />
        </RouteBoundary>
      </main>
      <Toaster position="bottom-right" visibleToasts={3} />
    </div>
  )
}
