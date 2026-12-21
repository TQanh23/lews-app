// Texts copied verbatim from lews_ui/ops.py (m16_13/m16_16). Keep them equal: G4 checks the wording.
export type Mode = "replay" | "now" | "mixed"

const BANNER =
  "Hệ thống thử nghiệm, chưa kiểm chứng ngoài thực địa. Dữ liệu từ nút mô phỏng (SIMULATED_SENSOR) và mưa vệ " +
  "tinh GPM 2017 (HISTORICAL_REMOTE_SENSING), phát theo đồng hồ tua nhanh. Mức và tin nhắn là thông báo thử " +
  "nghiệm cho người vận hành, không phải cảnh báo chính thức."

export const BANNERS: Record<Mode, string> = {
  replay: BANNER,
  now:
    "Hệ thống thử nghiệm, chưa kiểm chứng ngoài thực địa. Chạy theo giờ hiện tại: mưa là số liệu gần thời " +
    "gian thực (mô hình thời tiết Open-Meteo hoặc vệ tinh IMERG, xem dòng nguồn); độ ẩm và độ nghiêng từ nút " +
    "mô phỏng (SIMULATED_SENSOR). Ngưỡng được đặt trên mưa lịch sử nên mức chỉ để minh họa. Tin nhắn là thông " +
    "báo thử nghiệm cho người vận hành, không phải cảnh báo chính thức.",
  mixed:
    "Hệ thống thử nghiệm, chưa kiểm chứng ngoài thực địa. Độ ẩm và độ nghiêng từ nút mô phỏng " +
    "(SIMULATED_SENSOR). Nút YB_NOW chạy theo giờ hiện tại với mưa gần thời gian thực; các nút khác phát lại " +
    "mưa vệ tinh GPM 2017 (HISTORICAL_REMOTE_SENSING) theo đồng hồ tua nhanh. Mức chỉ để minh họa; tin nhắn " +
    "là thông báo thử nghiệm cho người vận hành, không phải cảnh báo chính thức.",
}

export const SOURCE_LINES = {
  node: "Nút: nút cảm biến mô phỏng (SIMULATED_SENSOR, bộ sinh m13_1), gói tin payload v2 qua gateway giả lập.",
  rain:
    "Mưa: GPM IMERG ngày 2017 tại Yên Bái chia về bin 10 phút (HISTORICAL_REMOTE_SENSING), hoặc mưa Markov " +
    "mô phỏng (SIMULATED).",
  clock:
    "Thời điểm dữ liệu là giờ của chuỗi mô phỏng (2017), phát theo đồng hồ tua nhanh (mặc định 1 giờ dữ liệu " +
    "mỗi giây), không phải giờ hiện tại.",
  site:
    "Vị trí nút trên bản đồ là vị trí minh hoạ theo lớp nhạy cảm của nút (vị trí m16_1 cùng lớp), không phải " +
    "vị trí lắp đặt.",
  rain_now:
    "Mưa của nút chạy theo giờ hiện tại: Open-Meteo, mưa theo giờ của mô hình thời tiết tại 21,75° B, " +
    "104,25° Đ (WEATHER_MODEL, không phải số đo, tới giờ vừa qua), hoặc GPM IMERG Early/Late qua Google " +
    "Earth Engine (HISTORICAL_REMOTE_SENSING, trễ khoảng 1,5 đến 2,5 ngày). Nút mô phỏng có dữ liệu tới " +
    "mốc mưa mới nhất.",
  clock_now:
    "Nút chạy theo giờ hiện tại: đồng hồ theo giờ thật, thời điểm dữ liệu là ngày giờ thật; độ trễ so với " +
    "hiện tại ghi trên thanh trạng thái.",
  replay_now: "Nút YB_REPLAY_I6: mưa GPM 2017 phát lại, dời sang ngày hiện tại, không phải mưa hôm nay.",
} as const
export type SourceKey = keyof typeof SOURCE_LINES

export const STATUS = {
  LIVE: { color: "#2ECC71", label: "Đang cập nhật liên tục" },
  PAUSED: { color: "#F1C40F", label: "Tạm dừng: không có gói mới" },
  DOWN: { color: "#E74C3C", label: "Dịch vụ ngừng" },
} as const
// m17_1: the API itself does not answer (not in ops.py: Streamlit reads the database directly).
export const API_DOWN = { color: "#E74C3C", label: "Không gọi được máy chủ API" } as const

export const STATUS_VI: Record<string, string> = {
  REQUESTED: "đang chờ simulator", RUNNING: "đang chạy", FINISHED: "đã chạy hết", STOPPED: "đã dừng", FAILED: "lỗi",
}
export const NODE_STATUS: Record<string, string> = {
  REQUESTED: "đang khởi động", RUNNING: "đang nhận dữ liệu", FINISHED: "ngừng nhận dữ liệu",
  STOPPED: "ngừng nhận dữ liệu", FAILED: "lỗi",
}
export const ALERT_VI: Record<string, string> = {
  DRY_RUN: "dry-run (không gửi ra ngoài)", SENT: "đã gửi", FAILED: "gửi lỗi", PARTIAL: "gửi một phần",
  BACKFILL: "trong đoạn lịch sử, không gửi", COOLDOWN: "trong cooldown, không gửi",
  PENDING: "đang gửi", SKIPPED_CAP: "quá trần tin/lần chạy", SKIPPED_DUPLICATE: "đã gửi trước đó",
  INTERRUPTED: "worker dừng khi đang gửi, không gửi lại",
}
export const HEALTH_VI: Record<string, string> = { VALID: "tốt", DEGRADED: "suy giảm", FAILED: "hỏng", MISSING: "mất dữ liệu" }
export const SUSC = "Mức nhạy cảm (LSA v2, mô hình không gian)"

/** ops.expand_keys: the rain and clock lines of current-time runs replace (now) or join (mixed) the replay ones. */
export function expandKeys(keys: readonly SourceKey[], mode: Mode, replayNow: boolean): SourceKey[] {
  const out: SourceKey[] = []
  for (const k of keys) {
    if ((k === "rain" || k === "clock") && mode !== "replay") {
      if (mode === "mixed") out.push(k)
      out.push(k === "rain" ? "rain_now" : "clock_now")
      if (k === "rain" && replayNow) out.push("replay_now")
    } else out.push(k)
  }
  return out
}
