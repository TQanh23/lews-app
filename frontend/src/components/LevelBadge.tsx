import type { ReactNode } from "react"
import type { LevelInfo } from "@/api/client"
import { vn } from "@/lib/time"
import { useLevelName } from "./Names"

interface LevelBadgeProps {
  level: string
  when: string
  levels: Record<string, LevelInfo>
  size?: number
  children?: ReactNode
}

export function LevelBadge({ level, when, levels, size = 26, children }: LevelBadgeProps) {
  const info = levels[level]
  const bg = info?.color ?? "#999999"
  const name = useLevelName()(level)
  return (
    <div>
      <div className="rounded-md text-white" style={{ backgroundColor: bg, padding: "10px 14px" }}>
        <div style={{ fontSize: 13 }}>Mức lúc {vn(when)}</div>
        <div className="font-bold leading-tight" style={{ fontSize: size }} title={level}>
          {name}
        </div>
      </div>
      {children != null && <div style={{ fontSize: 12 }}>{children}</div>}
    </div>
  )
}
