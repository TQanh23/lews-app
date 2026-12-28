// Texts of the operator app in plain Vietnamese. Codes of the data (levels, provenance, QC profile, file names) stay in
// title attributes and in CODES, shown once on Giới thiệu.
export type Mode = "replay" | "now" | "mixed"

const END = "Đây không phải cảnh báo chính thức."
export const BANNERS: Record<Mode, string> = {
  replay: `Hệ thống thử nghiệm, chạy trên nút cảm biến mô phỏng và mưa năm 2017 phát lại. ${END}`,
  now: `Hệ thống thử nghiệm, chạy trên nút cảm biến mô phỏng và mưa mới nhất lấy được. ${END}`,
  mixed: `Hệ thống thử nghiệm trên nút cảm biến mô phỏng: một nút chạy theo giờ hiện tại, các nút khác phát lại mưa năm 2017. ${END}`,
}
export const BANNER_MORE: Record<Mode, string> = {
  replay:
    "Chưa kiểm chứng ngoài thực địa. Mưa là số liệu vệ tinh GPM năm 2017, phát theo đồng hồ tua nhanh. Mức và tin nhắn " +
    "chỉ để thử cách báo cho người vận hành.",
  now:
    "Chưa kiểm chứng ngoài thực địa. Mưa lấy từ mô hình thời tiết Open-Meteo hoặc vệ tinh IMERG. Ngưỡng được đặt trên " +
    "mưa các năm trước nên mức chỉ để minh họa. Tin nhắn chỉ để thử cách báo cho người vận hành.",
  mixed:
    "Chưa kiểm chứng ngoài thực địa. Các nút phát lại dùng mưa vệ tinh GPM năm 2017 theo đồng hồ tua nhanh. Mức chỉ để " +
    "minh họa. Tin nhắn chỉ để thử cách báo cho người vận hành.",
}
export const MORE = "Chi tiết"

/** Names on screen for the codes of the data; the code itself is the tooltip. */
export const LEVEL_NAME: Record<string, string> = { NODE_DEGRADED: "Chưa đủ tin cậy", SPATIAL_UNKNOWN: "Không rõ vùng" }
export const PROVENANCE_VI: Record<string, string> = {
  SIMULATED_SENSOR: "nút mô phỏng",
  SIMULATED: "mưa mô phỏng",
  PHYSICAL_SENSOR_LAB: "đo thật",
  HISTORICAL_REMOTE_SENSING: "mưa vệ tinh",
  WEATHER_MODEL: "mô hình thời tiết",
  HISTORICAL_EVENT: "vết sạt đã ghi nhận",
}
export const SIM = "mô phỏng"
export const CHANNEL_VI: Record<string, string> = { sms: "SMS", zalo: "Zalo" }
/** SIM13C_9956 -> Nút 9956. An id with no rule is shown as it is. */
export function nodeName(id: string | null | undefined): string {
  if (!id) return "–"
  if (/^LAB_/.test(id)) return `Nút thí nghiệm ${/(\d+)$/.exec(id)?.[1] ?? ""}`.trim()
  if (/^YB_REPLAY/.test(id)) return "Nút phát lại mưa 2017"
  if (/^YB_NOW/.test(id)) return `Nút giờ hiện tại${/IMERG|GSMAP/.test(id) ? " (mưa vệ tinh)" : ""}`
  const n = /^SIM\w*_(\d+)$/.exec(id)?.[1]
  return n ? `Nút ${n}` : id
}

// m17_2: the page of the real lab node (not in lews_ui: Streamlit has no such page).
export const LAB = {
  banner:
    "Số đo thật từ một nút cảm biến trong máng thí nghiệm, do Hoàng Khắc Anh Nhật làm. " +
    "Các trang khác dùng nút mô phỏng. Đây là thử nghiệm, không phải cảnh báo chính thức.",
  states: {
    STILL: { color: "#2ECC71", label: "Đứng yên" },
    MOVING: { color: "#E67E22", label: "Đang dịch chuyển nhanh" },
    NO_REFERENCE: { color: "#95A5A6", label: "Chưa đủ dữ liệu" },
    OFFLINE: { color: "#E74C3C", label: "Mất kết nối" },
    REPLAYED: { color: "#95A5A6", label: "Đã phát xong" },
  },
  radio: "Nhận qua sóng LoRa",
  replay: "Phát lại dữ liệu đo ngày",
  cannotTell: "Luật nghiêng chưa phân biệt được đất trượt với rung do bắt đầu tưới.",
  rule: "Báo khi độ nghiêng đổi ít nhất 0,3° trong 20 giây. Ngưỡng chọn từ 2 lần đo, thử trên 5 lần sau đó.",
  // m17_3: the test alert of the lab node
  alert: (deg: string, clock: string, replay: boolean) =>
    `Cảnh báo thử nghiệm${replay ? " (phát lại dữ liệu đo)" : ""}: đất trong máng dịch chuyển nhanh. ` +
    `Góc đổi ${deg}° trong 20 giây, lúc ${clock}.`,
  lost: "Đã mất tín hiệu từ nút",
  ack: "Xác nhận",
  ackFailed: "Chưa xác nhận được, cảnh báo vẫn còn. Bấm lại để thử.",
  soundOn: "Bật âm báo",
  soundOff: "Tắt âm báo",
  modes: { LIVE: "trực tiếp", REPLAY: "phát lại" },
  messages: {
    OFF: "tắt", PENDING: "đang gửi", DRY_RUN: "chạy thử, không gửi", SENT: "đã gửi", FAILED: "lỗi", INTERRUPTED: "bị ngắt",
  },
  moisture: "Độ ẩm tương đối theo hiệu chỉnh hai điểm của Anh Nhật, không phải độ ẩm thể tích.",
  mismatch:
    "Độ ẩm nút gửi về lệch hơn 0,5 điểm % so với giá trị hệ thống tính lại: nút đang dùng bảng hiệu chỉnh khác. Đồ thị " +
    "vẽ giá trị hệ thống tính.",
  empty: "Dịch vụ đã bật, chưa nhận số đo nào.",
  // m17_5: its row among the sensor alerts
  name: "Nút thật",
  real: "đo thật",
  open: "Cảnh báo thử nghiệm, chờ xác nhận",
  short: "Cảnh báo thử nghiệm",
  off: "Dịch vụ nút thí nghiệm chưa bật",
  offHelp: "Các trang khác không phụ thuộc dịch vụ này. Bật bằng Docker (không dùng Docker: xem README):",
  offCommand: "docker compose --profile lab up -d",
  // m17_6: AI2 in shadow. Its own colours, so its classes are not read as levels or alerts.
  ai2: {
    title: "AI2 chạy song song, chỉ để đối chiếu",
    off: "Dịch vụ AI2 chưa bật hoặc không trả lời. Cảnh báo của nút không phụ thuộc dịch vụ này.",
    notLevel: "Normal, Warning, Critical là tên lớp của mô hình, không phải mức cảnh báo. AI2 không bật cảnh báo.",
    about: "Về mô hình này",
    note:
      "Mô hình của Hoàng Khắc Anh Nhật, học từ dữ liệu mô phỏng với nhãn gán theo thời gian. AI2 không gửi tin. Trong " +
      "máng, AI2 đổi sang Warning khi có rung, kể cả rung do tưới nước.",
    colors: { Normal: "#D9D9D9", Warning: "#80CDC1", Critical: "#01665E" },
    domain: (out: number, n: number) => `${out}/${n} lần đo nằm ngoài vùng dữ liệu AI2 đã học.`,
  },
} as const

// m17_5: the two alerts, each on its own (not in lews_ui: Streamlit shows the sensor one only).
export const AREA = {
  title: "Khu vực có thể sạt trong 7 ngày tới",
  titleReplay: "Khu vực được báo, tuần phát lại",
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
  short: { some: (n: number, all: number) => `${n} / ${all} huyện cũ được báo`, none: "Chưa huyện nào được báo", notSafe: "Điều này không có nghĩa là an toàn." },
  top: (x: string, h: number, r: string) => `Mưa ${h} giờ lớn nhất dự báo ${x} mm, ngưỡng báo ${r} mm.`,
  columns: (h: number) => ["huyện cũ", "cảnh báo tuần", `mưa ${h} giờ lớn nhất (mm)`, "vượt ngưỡng từ (giờ VN)", "vùng nhạy cảm cao: có mưa lớn / cả huyện (km²)"],
  yes: "có thể sạt",
  no: "chưa báo",
  missing: "thiếu dữ liệu",
  empty: "Chưa có bản tin tuần nào: dịch vụ mưa dự báo chưa chạy hoặc chưa lấy được dữ liệu. Chưa thể nói khu vực nào có hay không có nguy cơ.",
  failed: "Không tải được bản tin tuần.",
  stale: (t: string) => `Bản tin này lấy lúc ${t} và chưa cập nhật được, số liệu có thể đã cũ.`,
  rule: (mm: string, h: number) =>
    `Báo khi vùng địa hình nhạy cảm cao (10 % điểm cao nhất tỉnh) có mưa từ ${mm} mm trong ${h} giờ, tính cả mưa vừa rơi. ` +
    "Mưa lấy từ mô hình thời tiết Open-Meteo.",
  limits:
    "Ngưỡng mưa chưa được kiểm chứng bằng số liệu sạt lở. Nơi ngoài vùng nhạy cảm cao vẫn có " +
    "thể sạt. Không phải dự báo chính thức và không gửi tin nhắn.",
  legend: "Viền xanh đậm: huyện được báo trong tuần.",
  mapTooltip: "Có thể sạt trong tuần (minh họa)",
} as const
export const SENSOR = {
  title: "Cảnh báo từ cảm biến",
  intro:
    "Mỗi nút tự báo theo số đo của chính nó, không dùng bản đồ nhạy cảm. Nút đo thật có luật và trạng thái riêng.",
  why: {
    NORMAL: "Chưa có dấu hiệu bất thường",
    WARNING: "Đất gần mức ẩm nhất 30 ngày và mưa 72 giờ lớn",
    DANGER: "Nút nghiêng bất thường",
    NODE_DEGRADED: "Cảm biến không đủ tin cậy, chưa kết luận được",
    ADVISORY: "Mức cũ, tính khi còn ghép với bản đồ",
    WATCH: "Mức cũ, tính khi còn ghép với bản đồ",
    SPATIAL_UNKNOWN: "Mức cũ, tính khi còn ghép với bản đồ",
  } as Record<string, string>,
  now: "Cảm biến lúc này",
  alertsNote: "Chỉ gồm cảnh báo từ cảm biến. Cảnh báo khu vực trong tuần nằm ở trang Bản đồ và không gửi tin.",
  grouped: "Các lần báo của cùng một nút cách nhau không quá 6 giờ được gộp thành một đợt.",
  labAlerts: "Cảnh báo của nút thật",
} as const

export const SOURCE_LINES = {
  node: "Số đo của nút do chương trình mô phỏng tạo ra, gửi qua trạm thu giả lập.",
  rain: "Mưa là số liệu vệ tinh GPM năm 2017 tại Yên Bái, chia nhỏ theo từng 10 phút.",
  clock: "Ngày giờ trên trang là của chuỗi năm 2017, chạy tua nhanh, không phải giờ hiện tại.",
  site: "Vị trí nút trên bản đồ chỉ để minh họa, không phải nơi lắp đặt.",
  rain_now:
    "Mưa của nút chạy theo giờ hiện tại lấy từ mô hình thời tiết Open-Meteo (không phải số đo) hoặc vệ tinh IMERG (chậm " +
    "khoảng 1,5 đến 2,5 ngày).",
  clock_now: "Nút chạy theo giờ hiện tại dùng ngày giờ thật; độ chậm ghi trên thanh trạng thái.",
  replay_now: "Nút phát lại dùng mưa năm 2017 dời sang ngày hiện tại, không phải mưa hôm nay.",
} as const
export const SOURCE_TITLE = "Nguồn dữ liệu"
export type SourceKey = keyof typeof SOURCE_LINES

export const STATUS = {
  LIVE: { color: "#2ECC71", label: "Đang cập nhật" },
  PAUSED: { color: "#F1C40F", label: "Tạm dừng, không có số đo mới" },
  DOWN: { color: "#E74C3C", label: "Hệ thống ngừng nhận số đo" },
} as const
// m17_1: the API itself does not answer (not in ops.py: Streamlit reads the database directly).
export const API_DOWN = { color: "#E74C3C", label: "Không kết nối được máy chủ" } as const

export const STATUS_VI: Record<string, string> = {
  REQUESTED: "đang khởi động", RUNNING: "đang chạy", FINISHED: "đã chạy hết", STOPPED: "đã dừng", FAILED: "lỗi",
}
export const NODE_STATUS: Record<string, string> = {
  REQUESTED: "đang khởi động", RUNNING: "đang nhận dữ liệu", FINISHED: "ngừng nhận dữ liệu",
  STOPPED: "ngừng nhận dữ liệu", FAILED: "lỗi",
}
export const ALERT_VI: Record<string, string> = {
  DRY_RUN: "chạy thử, không gửi ra ngoài", SENT: "đã gửi", FAILED: "gửi lỗi", PARTIAL: "gửi được một phần",
  BACKFILL: "số đo cũ, không gửi", COOLDOWN: "không gửi lại, vừa báo trước đó",
  PENDING: "đang gửi", SKIPPED_CAP: "không gửi, đã đủ số tin cho phép", SKIPPED_DUPLICATE: "đã gửi trước đó",
  INTERRUPTED: "bị ngắt khi đang gửi, không gửi lại",
}
export const HEALTH_VI: Record<string, string> = { VALID: "tốt", DEGRADED: "chập chờn", FAILED: "hỏng", MISSING: "không có số đo" }
export const SUSC = "Mức nhạy cảm của địa hình"
export const CLASS_VI: Record<string, string> = { High: "Cao", Medium: "Trung bình", Low: "Thấp" }

export const CLASS_RULE: Record<string, string> = { High: "10 % diện tích điểm cao nhất", Medium: "10 % tiếp theo", Low: "phần còn lại" }
export const NOT_WARNING = "Đây là mức so sánh giữa các nơi trong tỉnh, không phải mức cảnh báo và không phải xác suất sạt lở."
export const OUTSIDE_SHARE = "16,6"
export const PROVINCE = "Toàn tỉnh"
export const MAP_MORE = {
  title: "Về bản đồ này",
  text: (outside: string) =>
    `Chỗ màu nhạt là vùng mô hình kém tin cậy hơn (${outside} % diện tích). Chỗ trống là mặt nước hoặc thiếu dữ liệu. ` +
    "Phóng to để thấy ảnh chi tiết 30 m. Ranh giới huyện cũ là gần đúng; cấp huyện đã bỏ từ 1/7/2025, Yên Bái nay " +
    "thuộc tỉnh Lào Cai.",
} as const

export const ABOUT = {
  headings: {
    levels: "Mức của nút",
    notify: "Khi nào soạn tin",
    limits: "Giới hạn",
    sources: "Nguồn dữ liệu",
    tech: "Thông tin kỹ thuật: mã, tham số, tệp nguồn",
    codes: "Mã trong dữ liệu",
    params: "Tham số",
  },
  what:
    "Mỗi nút đo độ ẩm đất ở ba độ sâu 20, 40, 60 cm và độ nghiêng, gửi số đo mỗi 10 phút về trạm thu. Máy chủ kiểm tra " +
    "chất lượng số đo rồi xét hai luật để ra mức cho từng nút. Từ mức Nguy cơ cao trở lên, hệ thống soạn tin thử nghiệm " +
    "cho người vận hành.",
  diagram: {
    node: "Nút cảm biến\nmô phỏng",
    gateway: "Trạm thu\nLoRa",
    qc: "Kiểm tra\nchất lượng số đo",
    rain: "Mưa mỗi 10 phút\nvệ tinh, 2017",
    temporal: "Luật ẩm và mưa\nLuật nghiêng",
    level: "Mức của\ntừng nút",
    operator: "Tin cho\nngười vận hành",
    ui: "Giao diện này",
  },
  temp: {
    Low: "Chưa có dấu hiệu bất thường",
    Medium: "Luật ẩm và mưa: đất ở 60 cm gần mức ẩm nhất 30 ngày và mưa 72 giờ vượt ngưỡng",
    High: "Luật nghiêng: nút nghiêng bất thường",
    UNKNOWN: "Cảm biến lỗi hoặc thiếu số đo, chưa kết luận được",
  },
  levelHeaders: ["khi", "mức"] as const,
  notifyList: (min: string, h: number | string, cap: string) => [
    `Nút lên mức ${min} trở lên thì soạn một tin.`,
    `Trong ${h} giờ sau đó không soạn lại, trừ khi mức cao hơn.`,
    `Tin gửi qua SMS hoặc Zalo nếu người vận hành đã cài, tối đa ${cap} tin mỗi lần chạy. Chưa cài thì chỉ ghi lại.`,
  ],
  lsa: "Bản đồ nhạy cảm dựng từ các vết sạt đã ghi nhận, chi tiết 30 m.",
  limits: [
    "Bản thử nghiệm: nút thật mới chạy trong máng thí nghiệm, chưa kiểm chứng ngoài thực địa; không dùng để ra quyết định an toàn.",
    "Ngưỡng kiểm tra chất lượng mới hiệu chỉnh một phần; luật ẩm và mưa chọn trên chuỗi tính toán, không trên sạt lở thật.",
    "Tin nhắn chỉ gửi người vận hành. Phát tin cho cộng đồng do cơ quan có thẩm quyền thực hiện (QĐ 18/2021/QĐ-TTg).",
    "Mức của nút do hai luật quyết định, không do mô hình AI.",
  ] as const,
  codeHeaders: ["trên màn hình", "mã trong dữ liệu"] as const,
  codes: [
    ["Luật ẩm và mưa", "WSR"],
    ["Luật nghiêng", "W3"],
    ["Bản đồ nhạy cảm của địa hình", "LSA v2, lsa2_8 · HISTORICAL_EVENT"],
    ["Cao / Trung bình / Thấp", "High / Medium / Low"],
    ["Nút mô phỏng", "SIMULATED_SENSOR, bộ sinh m13_1"],
    ["Nút đo thật", "PHYSICAL_SENSOR_LAB"],
    ["Mưa vệ tinh GPM, IMERG", "HISTORICAL_REMOTE_SENSING"],
    ["Mưa mô hình thời tiết Open-Meteo", "WEATHER_MODEL"],
    ["Ranh giới huyện cũ", "GAUL 2015"],
  ] as const,
  paramHeaders: ["tham số", "giá trị", "nguồn"] as const,
  paramRows: {
    kappa: "Luật ẩm và mưa, κ (WSR)",
    rMm: "Luật ẩm và mưa, ngưỡng mưa 72 giờ (mm)",
    yamlSource: "backend/config/warning_config.yaml (m14_4)",
    qc: "Bộ ngưỡng kiểm tra chất lượng",
    qcVal: "CALIBRATED_THIRD_PARTY_M12_30",
    qcSource: "backend/lews/iot/quality/thresholds.py; hiệu chỉnh một phần trên dữ liệu Pukrongta (m12_30 PARTIAL)",
    level: "Bảng mức của nút",
    levelVal: "sensor_levels",
    levelSource: "backend/config/warning_config.yaml, backend/lews/fusion/warning/sensor_level.py",
  },
} as const

export function ALERT_RULE(minLevel: string, cooldownH: number | string): readonly [string, boolean][] {
  return [
    ["Hệ thống soạn một tin khi nút lên mức ", false],
    [minLevel, true],
    [
      ` trở lên, và không soạn lại trong ${cooldownH} giờ trừ khi mức cao hơn. Chưa cài SMS hoặc Zalo thì tin chỉ được ghi lại.`,
      false,
    ],
  ]
}

export const ALERTS_TEXT = {
  backfillLabel: "Hiện cả số đo cũ",
  backfillHelp: "Các lần báo tính từ số đo cũ, nạp ngay khi nút bắt đầu: ghi lại, không gửi.",
  eventUnit: "lần báo",
  empty: "Chưa có thông báo.",
  allPlaceholder: "tất cả",
} as const

/** The rain and clock lines of current-time runs replace (now) or join (mixed) the replay ones. */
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
