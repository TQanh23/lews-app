import type { Area } from "@/api/client"

export const alertedNames = (b: Area["now"]) => (b?.districts ?? []).filter((d) => d.alert).map((d) => d.name)
