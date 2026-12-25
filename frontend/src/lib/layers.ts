// m17_4: the two layers behind a fused level. Layer 1 = the sensors of the node (temporal_class: when), layer 2 = the
// LSA class of its place (spatial_class: where). The API computes both; nothing here decides a level.
import type { NodeState } from "@/api/client"
import { CLASS_RULE } from "./labels"

export const LAYER_TITLES = { sensor: "Lớp 1 · Sensor", lsa: "Lớp 2 · LSA", fused: "Mức ghép hai lớp" } as const

type SensorClass = NodeState["temporal_class"]
export const SENSOR: Record<SensorClass, { label: string; color: string }> = {
  Low: { label: "Bình thường", color: "#2ECC71" },
  Medium: { label: "Độ ẩm vượt ngưỡng", color: "#E67E22" },
  High: { label: "Nghiêng bất thường", color: "#E74C3C" },
  UNKNOWN: { label: "Sensor không đủ tin cậy", color: "#7F8C8D" },
}
const LSA: Record<string, string> = { High: "Nhạy cảm cao", Medium: "Nhạy cảm trung bình", Low: "Nhạy cảm thấp" }

export const sensorText = (c: SensorClass | null | undefined) => (c ? SENSOR[c].label : "–")
export const lsaText = (c: string | null | undefined) => (c ? (LSA[c] ?? "Không có lớp LSA") : "–")
export const lsaRule = (c: string | null | undefined) =>
  c && CLASS_RULE[c] ? `Địa hình cố định: ${CLASS_RULE[c]}` : "Vị trí nút nằm ngoài bản đồ"

/** One sentence: which layer the fused level comes from (order of the m15_1 rule). */
export function why(sensor: SensorClass, lsa: string | null): string {
  if (sensor === "UNKNOWN") return "Sensor không đủ tin cậy nên không ghép ra mức, dù địa hình thuộc lớp nào."
  if (!lsa || !LSA[lsa]) return "Không có lớp LSA tại vị trí nút nên không ghép ra mức."
  const place = LSA[lsa].toLowerCase()
  if (sensor === "High") return `Sensor báo nghiêng bất thường, địa hình ${place}. Khi nghiêng bất thường, mức luôn từ WARNING trở lên.`
  if (sensor === "Medium") return `Sensor báo độ ẩm vượt ngưỡng, địa hình ${place}. Địa hình càng nhạy cảm thì mức càng cao.`
  if (lsa === "Low") return "Sensor bình thường và địa hình ít nhạy cảm."
  return `Sensor chưa báo gì. Mức này chỉ do địa hình ${place}.`
}
