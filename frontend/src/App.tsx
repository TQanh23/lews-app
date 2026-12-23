import { Navigate, Route, Routes } from "react-router"
import { Layout } from "@/components/Layout"
import { AboutPage } from "@/pages/AboutPage"
import { AlertsPage } from "@/pages/AlertsPage"
import { LabPage } from "@/pages/LabPage"
import { MapPage } from "@/pages/MapPage"
import { NodePage } from "@/pages/NodePage"
import { Overview } from "@/pages/Overview"

export function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Navigate to="/tong-quan" replace />} />
        <Route path="tong-quan" element={<Overview />} />
        <Route path="theo-doi-nut/:nodeId?" element={<NodePage />} />
        <Route path="ban-do" element={<MapPage />} />
        <Route path="thong-bao" element={<AlertsPage />} />
        <Route path="nut-that" element={<LabPage />} />
        <Route path="gioi-thieu" element={<AboutPage />} />
        <Route path="*" element={<Navigate to="/tong-quan" replace />} />
      </Route>
    </Routes>
  )
}
