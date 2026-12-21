import { Navigate, Route, Routes } from "react-router"
import { Layout } from "@/components/Layout"
import { NodePage } from "@/pages/NodePage"
import { Overview } from "@/pages/Overview"
import { Placeholder } from "@/pages/Placeholder"

export function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Navigate to="/tong-quan" replace />} />
        <Route path="tong-quan" element={<Overview />} />
        <Route path="theo-doi-nut/:nodeId?" element={<NodePage />} />
        <Route path="ban-do" element={<Placeholder title="Bản đồ" keys={["node", "site"]} />} />
        <Route path="thong-bao" element={<Placeholder title="Thông báo" />} />
        <Route path="gioi-thieu" element={<Placeholder title="Giới thiệu" />} />
        <Route path="*" element={<Navigate to="/tong-quan" replace />} />
      </Route>
    </Routes>
  )
}
