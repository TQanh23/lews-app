import { Link } from "react-router"
import { useNodes } from "@/api/hooks"
import { LAB, SIM, nodeName } from "@/lib/labels"
import { cn } from "@/lib/utils"

/** Every node, simulated or real, in one row: the real one opens its own page (own three levels, m17_8), so its service is not asked here. */
export function NodeTabs({ selected }: { selected?: string }) {
  const nodes = useNodes().data ?? []
  const tab = (to: string, name: string, tag: string, on: boolean, id?: string) => (
    <Link
      key={to}
      to={to}
      title={id}
      aria-current={on ? "page" : undefined}
      className={cn("rounded-lg px-4 py-2 text-sm", on ? "bg-card font-semibold" : "text-muted-foreground hover:bg-card/60")}
    >
      {name}
      <span className="ml-1.5 text-xs font-normal text-muted-foreground">{tag}</span>
    </Link>
  )
  return (
    <nav aria-label="Chọn nút" className="flex flex-wrap gap-1">
      {nodes.map((n) => tab(`/theo-doi-nut/${encodeURIComponent(n.node_id)}`, nodeName(n.node_id), SIM, n.node_id === selected, n.node_id))}
      {tab("/nut-that", LAB.tab, LAB.real, selected === "lab")}
    </nav>
  )
}
