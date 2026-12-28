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

// m17_2: the page of the real lab node (not in lews_ui: Streamlit has no such page).
export const LAB = {
  banner:
    "Dữ liệu đo thật từ một nút cảm biến trong máng thí nghiệm (PHYSICAL_SENSOR_LAB), nút do Hoàng Khắc Anh Nhật làm. " +
    "Các trang khác dùng nút mô phỏng. Đây là thử nghiệm, không phải cảnh báo chính thức.",
  states: {
    STILL: { color: "#2ECC71", label: "Đứng yên" },
    MOVING: { color: "#E67E22", label: "Đang dịch chuyển nhanh" },
    NO_REFERENCE: { color: "#95A5A6", label: "Chưa đủ dữ liệu" },
    OFFLINE: { color: "#E74C3C", label: "Mất kết nối" },
    REPLAYED: { color: "#95A5A6", label: "Đã phát xong" },
  },
  radio: "Nhận qua LoRa",
  replay: "Phát lại dữ liệu đo ngày",
  rule:
    "Báo khi độ nghiêng đổi ít nhất 0,3° trong 20 s. Ngưỡng chọn từ 2 lần đo, thử trên 5 lần sau đó. Chưa phân biệt " +
    "được đất trượt với rung do bắt đầu tưới.",
  // m17_3: the test alert of the lab node
  alert: (deg: string, clock: string, packet: number, replay: boolean) =>
    `Cảnh báo thử nghiệm${replay ? " (phát lại dữ liệu đo)" : ""}: đất trong máng dịch chuyển nhanh. ` +
    `Góc đổi ${deg}° trong 20 s, lúc ${clock} (gói ${packet}).`,
  lost: "Đã mất tín hiệu từ nút",
  ack: "Xác nhận",
  ackFailed: "Chưa xác nhận được, cảnh báo vẫn còn. Bấm lại để thử.",
  soundOn: "Bật âm báo",
  soundOff: "Tắt âm báo",
  modes: { LIVE: "trực tiếp", REPLAY: "phát lại" },
  messages: {
    OFF: "tắt", PENDING: "đang gửi", DRY_RUN: "thử, không gửi", SENT: "đã gửi", FAILED: "lỗi", INTERRUPTED: "bị ngắt",
  },
  moisture: "Độ ẩm tương đối theo hiệu chỉnh hai điểm của Anh Nhật, không phải độ ẩm thể tích.",
  mismatch:
    "Độ ẩm nút gửi khác độ ẩm tính từ ADC hơn 0,5 điểm %: nút đang chạy bản firmware có bảng hiệu chỉnh khác. Đồ thị " +
    "vẽ giá trị tính từ ADC.",
  empty: "Dịch vụ đã bật, chưa nhận gói tin nào.",
  // m17_5: its row among the sensor alerts
  name: "Nút thật",
  real: "nút thật",
  open: "Cảnh báo thử nghiệm, chờ xác nhận",
  short: "Cảnh báo thử nghiệm",
  off: "Dịch vụ nút thí nghiệm chưa bật",
  offHelp: "Các trang khác không phụ thuộc dịch vụ này. Bật bằng Docker (không dùng Docker: xem README):",
  offCommand: "docker compose --profile lab up -d",
  // m17_6: AI2 in shadow. Its own colours, so its classes are not read as levels or alerts.
  ai2: {
    title: "AI2 chạy song song (thử nghiệm)",
    off: "Dịch vụ AI2 chưa bật hoặc không trả lời. Cảnh báo của nút không phụ thuộc dịch vụ này.",
    note:
      "Mô hình của Hoàng Khắc Anh Nhật (rừng ngẫu nhiên, 7 đặc trưng), học từ dữ liệu mô phỏng với nhãn gán theo thời gian. " +
      "Kết quả chỉ để đối chiếu, không bật cảnh báo và không gửi tin. Trên các lần đo trong máng, AI2 đổi sang Warning khi " +
      "có rung, kể cả rung do tưới nước.",
    colors: { Normal: "#D9D9D9", Warning: "#B2ABD2", Critical: "#542788" },
    domain: (out: number, n: number) => `${out}/${n} gói nằm ngoài miền dữ liệu huấn luyện.`,
  },
} as const

// m17_5: the two alerts, each on its own (not in lews_ui: Streamlit shows the sensor one only).
export const AREA = {
  title: "Khu vực có thể sạt trong 7 ngày tới",
  badge: "Minh họa, chưa kiểm chứng",
  choice: "Tuần",
  now: "7 ngày tới, mưa dự báo",
  replay: "Phát lại một tuần đã qua",
  replayNote:
    "Đang phát lại một tuần đã qua để minh họa. Mưa lấy từ kho lưu trữ, ghép từ những giờ đầu của mỗi lần chạy mô hình " +
    "thời tiết, nên không cho biết dự báo trước 7 ngày đúng tới đâu.",
  some: (n: number, all: number) => `${n} / ${all} huyện cũ được báo.`,
  none: (mm: string, h: number) =>
    `chưa huyện nào có mưa dự báo tới ${mm} mm trong ${h} giờ ở vùng nhạy cảm cao. Điều này không có nghĩa là an toàn.`,
  unknown: (n: number) => `${n} huyện thiếu dữ liệu mưa, chưa kết luận được.`,
  columns: (h: number) => ["huyện cũ", "cảnh báo tuần", `mưa ${h} h lớn nhất (mm)`, "vượt ngưỡng từ (giờ VN)", "km² nhạy cảm cao: trong vùng mưa / cả huyện"],
  yes: "có thể sạt",
  no: "chưa báo",
  missing: "thiếu dữ liệu",
  empty: "Chưa có bản tin tuần nào: dịch vụ mưa dự báo chưa chạy hoặc chưa lấy được dữ liệu. Chưa thể nói khu vực nào có hay không có nguy cơ.",
  failed: "Không tải được bản tin tuần.",
  stale: (t: string) => `Bản tin này lấy lúc ${t} và chưa cập nhật được, số liệu có thể đã cũ.`,
  rule: (mm: string, h: number) =>
    `Báo khi nơi thuộc lớp nhạy cảm cao của LSA (10 % điểm cao nhất tỉnh) có mưa từ ${mm} mm trong ${h} giờ, tính cả mưa vừa rơi. ` +
    "Mưa: Open-Meteo, sản phẩm của mô hình thời tiết (WEATHER_MODEL), lưới 0,1°.",
  limits:
    "Ngưỡng mưa mượn từ luật của sensor, chưa có số liệu sạt lở theo tuần để kiểm chứng. Nơi ngoài lớp nhạy cảm cao vẫn có " +
    "thể sạt. Không phải dự báo chính thức và không gửi tin nhắn.",
  legend: "Viền xanh đậm: huyện được báo trong tuần.",
  mapTooltip: "Có thể sạt trong tuần (minh họa)",
} as const
export const SENSOR = {
  title: "Cảnh báo sensor",
  intro:
    "Mỗi nút tự báo theo số đo của chính nó, không dùng bản đồ nhạy cảm. Nút thật có luật và trạng thái riêng, không có mức " +
    "NORMAL đến DANGER.",
  why: {
    NORMAL: "Không luật nào bật",
    WARNING: "Đất gần mức ẩm nhất 30 ngày và mưa 72 h lớn (WSR)",
    DANGER: "Nút nghiêng bất thường (W3)",
    NODE_DEGRADED: "Cảm biến không đủ tin cậy, chưa kết luận được",
    ADVISORY: "Mức cũ, tính khi còn ghép với bản đồ",
    WATCH: "Mức cũ, tính khi còn ghép với bản đồ",
    SPATIAL_UNKNOWN: "Mức cũ, tính khi còn ghép với bản đồ",
  } as Record<string, string>,
  alertsNote: "Trang này chỉ có cảnh báo sensor. Cảnh báo khu vực trong tuần nằm ở trang Tổng quan và không gửi tin.",
  labAlerts: "Cảnh báo của nút thật",
} as const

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

export const CLASS_RULE: Record<string, string> = { High: "10 % điểm cao nhất toàn tỉnh", Medium: "10–20 % điểm cao nhất", Low: "phần còn lại" }
export const NOT_WARNING = "Đây là mức nhạy cảm tương đối của địa hình, không phải mức cảnh báo và không phải xác suất sạt lở."
export const OUTSIDE_SHARE = "16,6"
export const PROVINCE = "Toàn tỉnh"
export const DISTRICT_NOTE = "Ranh giới huyện cũ theo GAUL 2015, gần đúng; cấp huyện đã bỏ từ 1/7/2025 (Yên Bái nay thuộc tỉnh Lào Cai). Số liệu huyện mô tả bản đồ lsa2_8, không phải xếp hạng rủi ro."

export const ABOUT = {
  headings: {
    what: "Hệ thống làm gì",
    levels: "Mức của nút",
    notify: "Quy tắc gửi tin",
    params: "Tham số luật",
    sources: "Nguồn dữ liệu",
    limits: "Giới hạn",
  },
  what:
    "Mỗi nút đo độ ẩm đất ở 20, 40, 60 cm và độ nghiêng, gửi một gói tin mỗi 10 phút qua gateway LoRa. " +
    "Máy chủ nhận gói, kiểm tra chất lượng (QC) và sức khoẻ cảm biến, chạy hai luật thời gian và ra mức cho " +
    "từng nút, không dùng bản đồ nhạy cảm. Khi mức lên WARNING trở lên, hệ thống gửi tin thử nghiệm cho " +
    "người vận hành.",
  diagram: {
    node: "Nút cảm biến\nSIMULATED_SENSOR",
    gateway: "Gateway LoRa\npayload v2",
    qc: "QC + sức khoẻ\ncảm biến",
    rain: "Mưa 10 phút\nGPM 2017",
    temporal: "WSR (độ ẩm 60 cm + mưa 72 h)\nW3 (nghiêng)",
    level: "Mức của\ntừng nút",
    operator: "Tin cho\nngười vận hành",
    ui: "Giao diện này",
  },
  order: [
    ["Cảm biến không đủ tin cậy thì luôn là ", false],
    ["NODE_DEGRADED", true],
    [", không bao giờ kết luận NORMAL. Các mức ADVISORY, WATCH và SPATIAL_UNKNOWN chỉ còn trong dữ liệu cũ, tính khi mức còn ghép với bản đồ nhạy cảm.", false],
  ] as const,
  temp: { Low: "Không luật nào bật", Medium: "WSR bật (độ ẩm 60 cm và mưa 72 h)", High: "W3 bật (nghiêng)", UNKNOWN: "Cảm biến không đủ tin cậy" },
  levelHeaders: ["sensor", "mức"] as const,
  levelSource: [
    ["Nguồn: ", false],
    ["backend/config/warning_config.yaml", true],
    [" (sensor_levels), ", false],
    ["backend/lews/fusion/warning/sensor_level.py", true],
    [".", false],
  ] as const,
  ruleHeaders: ["quy tắc", "giá trị"] as const,
  ruleLabels: {
    minLevel: "Mức tối thiểu để gửi",
    cooldown: "Không gửi lại ở mức không cao hơn trong",
    cooldownUnit: "giờ (giờ dữ liệu)",
    escalateKey: "Lên mức cao hơn",
    escalateVal: "gửi ngay, bỏ qua thời gian chờ",
    degraded: "Tin khi cảm biến suy giảm",
    degradedOn: "bật",
    degradedOff: "tắt",
    cap: "Trần tin gửi thật mỗi lần chạy",
    channelKey: "Kênh",
    channelVal: "SMS (SMS Gateway for Android) hoặc Zalo Bot; mặc định chỉ ghi nhật ký",
  },
  paramHeaders: ["tham số", "giá trị", "nguồn"] as const,
  paramRows: {
    kappa: "WSR κ",
    rMm: "WSR r (mm mưa 72 h)",
    yamlSource: "backend/config/warning_config.yaml (m14_4)",
    qc: "Ngưỡng QC",
    qcVal: "CALIBRATED_THIRD_PARTY_M12_30 (mặc định)",
    qcSource: "backend/lews/iot/quality/thresholds.py; hiệu chỉnh một phần trên dữ liệu Pukrongta (m12_30 PARTIAL)",
  },
  lsa:
    "Bản đồ nhạy cảm: LSA v2 (lsa2_8) Yên Bái, raster 30 m (HISTORICAL_EVENT); là mức nhạy cảm tương đối " +
    "của địa hình, không phải xác suất sạt lở.",
  limits: [
    "Prototype thử nghiệm: nút thật mới chạy trong máng thí nghiệm, chưa kiểm chứng ngoài thực địa; không dùng để ra quyết định an toàn.",
    "Ngưỡng QC mới hiệu chỉnh một phần trên dữ liệu bên thứ ba; WSR chọn trên chuỗi HYDRUS-1D, không trên sạt lở thật.",
    "Tin nhắn chỉ gửi người vận hành. Phát tin cho cộng đồng do cơ quan có thẩm quyền thực hiện (QĐ 18/2021/QĐ-TTg).",
    "Không có mô hình AI trong chuỗi ra mức; luật WSR là luật chính.",
  ] as const,
} as const

export function ALERT_RULE(minLevel: string, cooldownH: number | string): readonly [string, boolean][] {
  return [
    ["Một tin được tạo khi mức của một nút lên ", false],
    [minLevel, true],
    [
      ` trở lên; không tạo tin mới ở mức không cao hơn trong ${cooldownH} giờ (giờ dữ liệu); lên mức cao hơn thì tạo tin ngay. Gửi thật cần cấu hình kênh (SMS hoặc Zalo) của người vận hành; nếu không, tin chỉ ghi nhật ký (dry-run).`,
      false,
    ],
  ]
}

export const ALERTS_TEXT = {
  backfillLabel: "Hiện cả đoạn lịch sử",
  backfillHelp: "Sự kiện nằm trong đoạn lịch sử phát ngay khi nút bắt đầu: ghi lại, không gửi.",
  eventUnit: "sự kiện",
  empty: "Chưa có thông báo.",
  allPlaceholder: "tất cả",
} as const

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
