// Texts of the operator app in plain Vietnamese. Codes of the data (levels, provenance, QC profile, file names) stay in
// title attributes and in CODES, shown once on Giới thiệu.
export type Mode = "replay" | "now" | "mixed"

const END = "Đây không phải cảnh báo chính thức."
export const BANNERS: Record<Mode, string> = {
  replay: `Hệ thống thử nghiệm, chạy trên nút cảm biến mô phỏng và mưa các năm trước phát lại. ${END}`,
  now: `Hệ thống thử nghiệm, chạy trên nút cảm biến mô phỏng và mưa mới nhất lấy được. ${END}`,
  mixed: `Hệ thống thử nghiệm trên nút cảm biến mô phỏng: một nút chạy theo giờ hiện tại, các nút khác phát lại mưa các năm trước. ${END}`,
}
export const BANNER_MORE: Record<Mode, string> = {
  replay:
    "Chưa kiểm chứng ngoài thực địa. Mưa là số liệu vệ tinh các năm trước, phát theo đồng hồ tua nhanh. Mức và tin nhắn " +
    "chỉ để thử cách báo cho người vận hành.",
  now:
    "Chưa kiểm chứng ngoài thực địa. Mưa lấy từ mô hình thời tiết Open-Meteo hoặc vệ tinh IMERG. Ngưỡng được đặt trên " +
    "mưa các năm trước nên mức chỉ để minh họa. Tin nhắn chỉ để thử cách báo cho người vận hành.",
  mixed:
    "Chưa kiểm chứng ngoài thực địa. Các nút phát lại dùng mưa vệ tinh các năm trước theo đồng hồ tua nhanh. Mức chỉ để " +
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
  if (/^HYD_AI/.test(id)) return "Nút dự báo bằng AI"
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
  // m17_8: the three levels of this node; their colours are not those of the AI2 classes below
  levels: {
    NORMAL: { color: "#2ECC71", ink: "#1C1917", name: "Normal", meaning: "Chưa thấy dấu hiệu" },
    WARNING: { color: "#E67E22", ink: "#1C1917", name: "Warning", meaning: "Có thể sạt trong 2 phút tới" },
    CRITICAL: { color: "#B91C1C", ink: "#FFFFFF", name: "Critical", meaning: "Đất đã dịch nhiều" },
  },
  levelBand: "Mức theo từng lần đo",
  lastLevel: (name: string) => `Mức ở lần đo cuối là ${name}, không phải mức hiện tại`,
  levelNow: "Mức lúc này",
  // Normal in two cases where "Chưa thấy dấu hiệu" in green misleads: the tilt rule is on while the forecast is not (the
  // rule decides no level then), and a session that was higher before. Same level, other words and a neutral colour.
  normalBut: { color: "#95A5A6", moving: "Góc đang đổi nhanh, nhưng AI chưa báo có thể sạt", past: "Chưa thấy dấu hiệu mới" },
  past: (name: string, clock: string) => `Phiên này đã lên ${name} lúc ${clock}`,
  pastNote: "Mức giảm không có nghĩa là đất đã trở lại như cũ.",
  waiting: (name: string) => `Cảnh báo ${name} chờ xác nhận`,
  noCritical: {
    rule: "Chỉ có luật nghiêng, chưa đánh giá được mức Critical",
    file: "Không đánh giá được mức Critical: tệp mô hình của mức này bị lỗi, hoặc phiên đo trước khi có ba mức",
    off: "dự báo bằng AI đang tắt trong cấu hình",
    short: "chưa đánh giá được mức Critical",
  },
  radio: "Nhận qua sóng LoRa",
  replay: "Phát lại dữ liệu đo ngày",
  // m17_7: the forecast of this node and what decides a packet it cannot score
  forecast: {
    title: "Khả năng sạt trong 2 phút tới",
    now: (p: string, tau: string) => `Khả năng sạt trong 2 phút tới ở lần đo cuối: ${p} trên thang 0 đến 1, báo từ ${tau}.`,
    reasons: {
      WARMUP: "chưa đủ số đo đầu phiên cho AI",
      GAP: "thiếu số đo cho AI",
      AI2_OFF: "AI2 không trả lời",
      AI2_FILE: "tệp mô hình AI2 không đúng bản đã khóa",
      MODEL: "tệp mô hình dự báo bị lỗi",
    } as Record<string, string>,
    before: "phiên này đo trước khi có dự báo bằng AI",
    limit: "Mô hình thử nghiệm học từ 8 lần đo, chưa phân biệt chắc đất sắp sạt với rung do tưới.",
    ruleOnly: "chấm tím: luật nghiêng đã báo, AI chưa",
    ruleOnlyCount: (n: number) => `Luật nghiêng đã báo mà AI chưa báo: ${n} lần đo.`,
  },
  triggers: { AI: "AI", RULE: "luật nghiêng" },
  alertAi: (clock: string, replay: boolean) =>
    `Cảnh báo thử nghiệm${replay ? " (phát lại dữ liệu đo)" : ""}: AI đoán đất trong máng có thể sạt trong 2 phút tới, lúc ${clock}.`,
  cannotTell: "Luật nghiêng chưa phân biệt được đất trượt với rung do bắt đầu tưới.",
  rule: "Luật nghiêng: báo khi độ nghiêng đổi ít nhất 0,3° trong 20 giây. Ngưỡng chọn từ 2 lần đo, thử trên 5 lần sau đó.",
  // m17_3: the test alert of the lab node
  alert: (deg: string, clock: string, replay: boolean) =>
    `Cảnh báo thử nghiệm${replay ? " (phát lại dữ liệu đo)" : ""}: đất trong máng dịch chuyển nhanh. ` +
    `Góc đổi ${deg}° trong 20 giây, lúc ${clock}.`,
  alertCritical: (clock: string, replay: boolean) =>
    `Cảnh báo thử nghiệm${replay ? " (phát lại dữ liệu đo)" : ""}: đất trong máng đã dịch nhiều, lúc ${clock}.`,
  reached: (clock: string) => ` Lên Critical lúc ${clock}: đất đã dịch nhiều.`,
  lost: "Đã mất tín hiệu từ nút",
  ack: "Xác nhận",
  ackFailed: "Chưa xác nhận được, cảnh báo vẫn còn. Bấm lại để thử.",
  soundOn: "Bật âm báo",
  soundOff: "Tắt âm báo",
  modes: { LIVE: "trực tiếp", REPLAY: "phát lại" },
  tab: "Nút thí nghiệm",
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
  off: "Dịch vụ nút thí nghiệm chưa bật",
  alertsUnread: "Chưa đọc được cảnh báo của nút thí nghiệm: dịch vụ chưa bật hoặc không trả lời. Chưa thể nói là có hay không có cảnh báo.",
  offHelp: "Các trang khác không phụ thuộc dịch vụ này. Bật bằng Docker (không dùng Docker: xem README):",
  offCommand: "docker compose --profile lab up -d",
  // m17_6: AI2, since m17_7 an input of the forecast. Its own colours, so its classes are not read as levels or alerts.
  ai2: {
    title: "Lớp AI2 của Anh Nhật (tham khảo, không phải mức cảnh báo)",
    off: "Dịch vụ AI2 chưa bật hoặc không trả lời. Khi đó nút dùng luật nghiêng và không có mức Critical.",
    notLevel: "Normal, Warning, Critical ở đây là tên lớp của AI2, trùng tên nhưng khác ba mức cảnh báo của nút. Lớp này không tự bật cảnh báo, dự báo chỉ dùng xác suất đi kèm.",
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
  unknown: (n: number) => `${n} huyện thiếu dữ liệu mưa, chưa kết luận được.`,
  short: { some: (n: number, all: number) => `${n} / ${all} huyện cũ được báo`, none: "Chưa huyện nào được báo", notSafe: "Điều này không có nghĩa là an toàn." },
  top: (x: string, h: number, r: string) => `Mưa ${h} giờ lớn nhất dự báo ${x} mm, ngưỡng báo ${r} mm.`,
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
  why: {
    NORMAL: "Chưa có dấu hiệu bất thường",
    WARNING: "Đất gần mức ẩm nhất 30 ngày và mưa 72 giờ lớn",
    DANGER: "Nút nghiêng bất thường",
    NODE_DEGRADED: "Cảm biến không đủ tin cậy, chưa kết luận được",
    AI: "Điểm nguy cơ do AI tính vượt ngưỡng",
    ADVISORY: "Mức cũ, tính khi còn ghép với bản đồ",
    WATCH: "Mức cũ, tính khi còn ghép với bản đồ",
    SPATIAL_UNKNOWN: "Mức cũ, tính khi còn ghép với bản đồ",
  } as Record<string, string>,
  alertsNote: "Chỉ gồm cảnh báo từ cảm biến. Cảnh báo khu vực trong tuần nằm ở trang Bản đồ và không gửi tin.",
  now: "Cảm biến lúc này",
  grouped: "Các lần báo của cùng một nút cách nhau không quá 6 giờ được gộp thành một đợt.",
  simNodes: "Nút mô phỏng",
  latestOnly: "Danh sách chính chỉ gồm lần chạy mới nhất của mỗi nút. Nút phát lại chạy lặp vòng nên vòng nào cũng báo giống nhau.",
  earlier: "Các lần chạy trước",
  labAlerts: "Cảnh báo của nút thí nghiệm",
} as const

/** m17_7: why the node has its level; WARNING comes from the AI or from the rule. */
export const whyLevel = (s: { level: string; forecast_source: string }): string =>
  SENSOR.why[s.level === "WARNING" && s.forecast_source === "AI" ? "AI" : s.level] ?? ""
export const FORECAST = {
  source: {
    AI: "Dự báo bằng AI",
    WSR_FALLBACK: "AI không trả lời, đang dùng luật ẩm và mưa",
    WSR: "Nút này khác dữ liệu AI đã học, nên dùng luật ẩm và mưa",
  },
  score: "Điểm nguy cơ so với ngưỡng (lần)",
  scoreNote: "vạch đỏ: ngưỡng báo; điểm này không phải xác suất sạt lở",
  now: (x: string) => `điểm nguy cơ bằng ${x} lần ngưỡng`,
  band: "AI và luật ẩm và mưa báo lúc nào",
  legend: { ai: "AI báo", rule: "Luật ẩm và mưa báo", off: "AI không trả lời, dùng luật" },
  colors: { ai: "#1B9E77", rule: "#542788", off: "#D4D4D4" },
} as const

export const SOURCE_LINES = {
  node: "Số đo của nút do chương trình mô phỏng tạo ra, gửi qua trạm thu giả lập.",
  rain: "Mưa là số liệu vệ tinh tại Yên Bái năm 2017, riêng nút dự báo bằng AI là năm 2025, chia nhỏ theo từng 10 phút.",
  clock: "Ngày giờ trên trang là của năm được phát lại, chạy tua nhanh, không phải giờ hiện tại.",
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

export const CLASS_RULE = "Cao là 10 % diện tích có điểm cao nhất tỉnh, Trung bình là 10 % tiếp theo, Thấp là phần còn lại."
export const NOT_WARNING = "Đây là mức so sánh giữa các nơi trong tỉnh, không phải mức cảnh báo và không phải xác suất sạt lở."
export const OUTSIDE_SHARE = "16,6"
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
    "chất lượng số đo rồi xét hai luật để ra mức cho từng nút. Riêng một nút dùng AI thay luật ẩm và mưa. Từ mức Nguy cơ cao trở lên, hệ thống soạn tin thử nghiệm " +
    "cho người vận hành.",
  diagram: {
    node: "Nút cảm biến\nmô phỏng",
    gateway: "Trạm thu\nLoRa",
    qc: "Kiểm tra\nchất lượng số đo",
    rain: "Mưa mỗi 10 phút\nvệ tinh",
    temporal: "Luật ẩm và mưa, hoặc AI\nLuật nghiêng",
    level: "Mức của\ntừng nút",
    operator: "Tin cho\nngười vận hành",
    ui: "Giao diện này",
  },
  temp: {
    Low: "Chưa có dấu hiệu bất thường",
    Medium: "Luật ẩm và mưa: đất ở 60 cm gần mức ẩm nhất 30 ngày và mưa 72 giờ vượt ngưỡng. Ở nút dự báo bằng AI: điểm nguy cơ vượt ngưỡng",
    High: "Luật nghiêng: nút nghiêng bất thường",
    UNKNOWN: "Cảm biến lỗi hoặc thiếu số đo, chưa kết luận được",
  },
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
    "AI là dự báo chính ở một nút mô phỏng và ở nút thật, chỉ để thử nghiệm; các nút còn lại dùng luật.",
  ] as const,
  ai: {
    title: "Dự báo bằng AI (thử nghiệm)",
    text: [
      "Một nút mô phỏng lấy cảnh báo từ mô hình rừng ngẫu nhiên học trên chuỗi mô phỏng nước trong đất. Khi AI không trả " +
        "lời, nút tự chuyển về luật ẩm và mưa. Các nút còn lại khác dữ liệu AI đã học nên vẫn dùng luật.",
      "Dự báo chính trên nút thật là hồi quy logistic nhận 5 đặc trưng nghiêng, rung và xác suất từ mô hình của Hoàng Khắc " +
        "Anh Nhật, học từ 8 lần đo có tăng cường. Bỏ từng lần đo: bắt 6/7 lần sạt, báo quá sớm hoặc sai 3/8 lần khi chấm " +
        "đúng 2 phút. Khi AI2 không trả lời, nút thật dùng luật nghiêng.",
    ],
    table: "Nút thật: chấm bằng cách bỏ từng lần đo",
    head: ["cách báo", "bắt được", "quá sớm hoặc sai, trong 3 phút", "quá sớm hoặc sai, trong 2 phút"],
    rows: [
      ["Mô hình đang dùng (nghiêng, rung và AI2)", "6/7", "1/8", "3/8"],
      ["Mô hình chỉ dùng nghiêng và rung", "6/7", "2/8", "3/8"],
      ["Luật nghiêng 0,3°", "7/7", "3/8", "4/8"],
      ["Báo sau khi mở nước 90 giây", "5/7", "0/8", "2/8"],
    ],
    after:
      "AI2 và tăng cường không cải thiện so với mô hình 5 đặc trưng. Mới có 8 lần đo trong một máng, quá ít để kết luận.",
  },
  labLevels: {
    title: "Ba mức của nút thật (thử nghiệm)",
    head: ["mức", "nghĩa", "khi nào"],
    rows: [
      ["Critical", "Đất đã dịch nhiều", "Mô hình học trên dữ liệu mô phỏng của Hoàng Khắc Anh Nhật cho điểm từ 0,5"],
      ["Warning", "Có thể sạt trong 2 phút tới", "Mô hình học từ 8 lần đo thật cho điểm từ 0,5; khi không tính được thì luật nghiêng: góc đổi từ 0,3° trong 20 giây"],
      ["Normal", "Chưa thấy dấu hiệu", "Các trường hợp còn lại; không có nghĩa là an toàn"],
    ],
    notes: [
      "Critical không có nghĩa là chắc chắn sạt; khối trượt nhỏ có thể không lên tới Critical.",
      "Khi AI chạy, luật nghiêng không quyết định mức, nên nút có thể còn ở Normal lúc góc đã đổi nhanh. Sau khi đất sạt và nằm yên, mức cũng có thể về Normal.",
      "Khi AI2 không trả lời thì chỉ có Normal và Warning. Ba mức này chỉ của nút thật, khác mức của nút mô phỏng và khác lớp của AI2.",
      "Nút thật, bộ mô phỏng máng và AI2 do Hoàng Khắc Anh Nhật làm.",
    ],
  },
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
  empty: "Lần chạy mới nhất chưa có thông báo.",
  emptyEarlier: "Không có thông báo nào ở các lần chạy trước.",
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
