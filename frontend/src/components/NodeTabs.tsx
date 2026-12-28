import { NavLink } from "react-router"
import { useNodes } from "@/api/hooks"
import { useLabSessions } from "@/api/lab"
import { LAB, SIM, nodeName } from "@/lib/labels"
import { cn } from "@/lib/utils"

/** Every node, simulated or real, in one row: the real one opens its own page (own rule, no level). */
export function NodeTabs({ selected }: { selected?: string }) {
  const nodes = useNodes().data ?? []
  const lab = useLabSessions().data?.[0]
  const tab = (to: string, name: string, tag: string, on: boolean, id?: string) => (
    <NavLink
      key={to}
      to={to}
      title={id}
      aria-current={on ? "page" : undefined}
      className={cn("rounded-lg px-4 py-2 text-sm", on ? "bg-card font-semibold" : "text-muted-foreground hover:bg-card/60")}
    >
      {name}
      <span className="ml-1.5 text-xs font-normal text-muted-foreground">{tag}</span>
    </NavLink>
  )
  return (
    <nav aria-label="Chọn nút" className="flex flex-wrap gap-1">
      {nodes.map((n) => tab(`/theo-doi-nut/${encodeURIComponent(n.node_id)}`, nodeName(n.node_id), SIM, n.node_id === selected, n.node_id))}
      {tab("/nut-that", lab ? nodeName(lab.node_id) : LAB.name, LAB.real, selected === "lab", lab?.node_id)}
    </nav>
  )
}
