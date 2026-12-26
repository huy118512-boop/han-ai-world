/**
 * ha_failover_worker.js — lớp dự phòng ngoài Render (Cloudflare Worker, gói free 0đ).
 *
 * Luồng: client -> Worker -> PRIMARY_ORIGIN (Render). Nếu Primary timeout / lỗi mạng /
 * HTTP 502,503,504,521-524 -> tự chuyển sang BACKUP_ORIGIN (host độc lập thứ 2).
 *
 * Cấu hình wrangler.toml tối thiểu (KV và cron là tuỳ chọn nhưng cần để có log uptime 72h):
 *   name = "ha-failover"
 *   main = "ha_failover_worker.js"
 *   compatibility_date = "2025-01-01"
 *   [vars]
 *   PRIMARY_ORIGIN = "https://<dich-vu-render>.onrender.com"
 *   BACKUP_ORIGIN  = "https://<host-backup>"
 *   [triggers]
 *   crons = ["*\/5 * * * *"]            # 5 phút/lần = 288 lượt ghi KV/ngày (< 1.000 của gói free)
 *   [[kv_namespaces]]
 *   binding = "HA_LOG"
 *   id = "<id-kv>"
 * Biến tuỳ chọn: PRIMARY_TIMEOUT_MS, BACKUP_TIMEOUT_MS, HEALTH_PATH, HA_GENERATE_KEY=1,
 *                HA_TEST_TOKEN (chỉ bật khi muốn cho bộ test ép Primary "sập" ở tầng Worker).
 */

const FAILOVER_STATUS = new Set([502, 503, 504, 521, 522, 523, 524]); // Các mã HTTP được coi là "origin hỏng" -> thử origin kế tiếp.
const DEFAULT_PRIMARY_TIMEOUT_MS = 20000; // Chờ Primary tối đa 20s trước khi chuyển sang Backup (đủ nhỏ để RTO < 60s).
const DEFAULT_BACKUP_TIMEOUT_MS = 45000; // Backup là lựa chọn cuối nên cho chờ lâu hơn (câu trả lời AI có thể chậm).
const PRIMARY_COOLDOWN_MS = 15000; // Sau khi Primary hỏng, 15s kế tiếp ưu tiên gọi Backup trước để người dùng không phải chờ timeout.
const UPTIME_KEY = "uptime_log"; // Khoá KV chứa mảng mẫu uptime.
const UPTIME_WINDOW_MS = 72 * 3600 * 1000; // Cửa sổ giữ log: 72 giờ.

const state = { primaryDownUntil: 0 }; // Trạng thái trong bộ nhớ isolate (best-effort, mỗi isolate giữ riêng, mất khi isolate bị thu hồi).

function jsonResponse(obj, status = 200) { // Tiện ích trả JSON không cache.
  return new Response(JSON.stringify(obj), { // Tạo Response từ chuỗi JSON.
    status, // Mã HTTP trả về.
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" }, // Báo là JSON và cấm cache.
  }); // Kết thúc Response.
} // Kết thúc jsonResponse.

function cleanOrigin(value) { // Chuẩn hoá một origin (bỏ dấu "/" cuối, bỏ path thừa).
  if (!value) return null; // Chưa cấu hình thì trả null.
  try { return new URL(value).origin; } catch (_) { return null; } // URL sai định dạng cũng trả null.
} // Kết thúc cleanOrigin.

function getConfig(env) { // Gom cấu hình từ biến môi trường của Worker.
  return { // Trả về đối tượng cấu hình.
    primary: cleanOrigin(env.PRIMARY_ORIGIN), // Origin chính (Render).
    backup: cleanOrigin(env.BACKUP_ORIGIN), // Origin dự phòng.
    primaryTimeout: Number(env.PRIMARY_TIMEOUT_MS) || DEFAULT_PRIMARY_TIMEOUT_MS, // Timeout Primary (mặc định 20s).
    backupTimeout: Number(env.BACKUP_TIMEOUT_MS) || DEFAULT_BACKUP_TIMEOUT_MS, // Timeout Backup (mặc định 45s).
    healthPath: env.HEALTH_PATH || "/health", // Đường dẫn health check của app.
  }; // Kết thúc đối tượng cấu hình.
} // Kết thúc getConfig.

async function attempt(origin, request, body, headers, timeoutMs) { // Gọi MỘT origin, có timeout; không bao giờ throw.
  const started = Date.now(); // Mốc bắt đầu để đo thời gian.
  const src = new URL(request.url); // Phân tích URL request gốc gửi tới Worker.
  const target = new URL(src.pathname + src.search, origin); // Ghép path + query của request vào origin đích.
  const ctrl = new AbortController(); // Bộ điều khiển để huỷ request khi quá hạn.
  const timer = setTimeout(() => ctrl.abort("timeout"), timeoutMs); // Hẹn giờ huỷ sau timeoutMs.
  try { // Bắt mọi lỗi mạng.
    const res = await fetch(target.toString(), { // Gửi request thật tới origin.
      method: request.method, // Giữ nguyên method (GET/POST/...).
      headers, // Giữ nguyên header (kể cả X-Idempotency-Key).
      body, // Cùng một bộ đệm body cho cả Primary lẫn Backup (stream chỉ đọc được 1 lần).
      redirect: "manual", // Không tự theo redirect, để client tự xử lý.
      signal: ctrl.signal, // Gắn tín hiệu huỷ.
    }); // Kết thúc fetch.
    return { res, ms: Date.now() - started, error: null }; // Có phản hồi HTTP (dù mã gì).
  } catch (e) { // Lỗi mạng, DNS, kết nối bị reset, hoặc timeout.
    return { res: null, ms: Date.now() - started, error: ctrl.signal.aborted ? "timeout" : "network" }; // Phân loại lỗi.
  } finally { // Luôn chạy.
    clearTimeout(timer); // Dọn bộ hẹn giờ; sau khi nhận header thì không giới hạn thời gian đọc body (cho phép stream dài).
  } // Kết thúc try.
} // Kết thúc attempt.

function isFailure(out) { // Kết quả này có cần chuyển origin không?
  return out.error !== null || FAILOVER_STATUS.has(out.res.status); // Lỗi mạng/timeout hoặc mã trong danh sách failover.
} // Kết thúc isFailure.

async function handleProxy(request, env) { // Xử lý request thường: Primary -> Backup.
  const cfg = getConfig(env); // Đọc cấu hình.
  if (!cfg.primary || !cfg.backup) { // Thiếu cấu hình origin.
    return jsonResponse({ error: "HA_MISCONFIGURED", detail: "Thiếu PRIMARY_ORIGIN hoặc BACKUP_ORIGIN" }, 500); // Báo lỗi cấu hình rõ ràng.
  } // Kết thúc kiểm tra cấu hình.
  const hasBody = request.method !== "GET" && request.method !== "HEAD"; // Chỉ các method có body mới cần đọc body.
  const body = hasBody ? await request.arrayBuffer() : undefined; // Đọc body 1 lần thành bộ đệm để gửi lại được cho Backup.
  const headers = new Headers(request.headers); // Sao chép toàn bộ header (giữ nguyên X-Idempotency-Key).
  headers.delete("host"); // Để fetch tự đặt Host theo origin đích.
  const forced = Boolean(env.HA_TEST_TOKEN) && request.headers.get("x-ha-test-token") === env.HA_TEST_TOKEN && request.headers.get("x-ha-force") === "primary-down"; // Móc kiểm thử: chỉ hoạt động khi có token khớp.
  headers.delete("x-ha-test-token"); // Không chuyển token kiểm thử xuống origin.
  headers.delete("x-ha-force"); // Không chuyển cờ ép lỗi xuống origin.
  if (request.method === "POST" && !headers.has("x-idempotency-key") && env.HA_GENERATE_KEY === "1") { // Tuỳ chọn: tự sinh key nếu client quên.
    headers.set("x-idempotency-key", "ha-" + crypto.randomUUID()); // Cùng một key cho mọi lần thử -> origin có thể chống trùng khi retry.
  } // Kết thúc sinh key.
  const primary = { name: "primary", origin: cfg.primary, timeout: cfg.primaryTimeout }; // Mô tả origin chính.
  const backup = { name: "backup", origin: cfg.backup, timeout: cfg.backupTimeout }; // Mô tả origin dự phòng.
  const primaryCoolingDown = Date.now() < state.primaryDownUntil; // Primary vừa hỏng gần đây?
  let order = primaryCoolingDown ? [backup, primary] : [primary, backup]; // Đang "nghỉ" thì gọi Backup trước, Primary làm phương án cuối.
  if (forced) order = [backup]; // Chế độ kiểm thử: bỏ qua Primary hoàn toàn.
  const reasons = []; // Danh sách lý do đã phải chuyển origin.
  let primaryMs = null; // Thời gian đã tốn cho Primary (để bộ test tính mốc failover).
  let final = null; // Kết quả cuối cùng sẽ trả cho client.
  let servedBy = ""; // Origin đã phục vụ.
  let attempts = 0; // Số origin đã thử.
  if (forced) reasons.push("primary:forced-test"); // Ghi nhận việc ép lỗi vào header.
  for (let i = 0; i < order.length; i++) { // Lần lượt thử từng origin.
    const o = order[i]; // Origin hiện tại.
    const out = await attempt(o.origin, request, body, headers, o.timeout); // Gọi origin.
    attempts += 1; // Tăng bộ đếm lần thử.
    const failed = isFailure(out); // Hỏng hay không.
    if (o.name === "primary") { // Nếu vừa gọi Primary.
      primaryMs = out.ms; // Lưu thời gian đã tốn.
      state.primaryDownUntil = failed ? Date.now() + PRIMARY_COOLDOWN_MS : 0; // Hỏng thì đặt thời gian nghỉ, tốt thì xoá.
    } // Kết thúc nhánh Primary.
    const isLast = i === order.length - 1; // Đây là origin cuối cùng?
    if (!failed || isLast) { final = out; servedBy = o.name; break; } // Tốt, hoặc hết đường lui -> dừng.
    reasons.push(o.name + ":" + (out.error || "http-" + out.res.status)); // Ghi lý do chuyển origin.
    try { await out.res?.body?.cancel(); } catch (_) { /* bỏ qua lỗi huỷ body */ } // Giải phóng kết nối của phản hồi lỗi.
  } // Kết thúc vòng lặp.
  if (!final.res) { // Tất cả origin đều không có phản hồi HTTP.
    return jsonResponse({ error: "HA_ALL_ORIGINS_DOWN", reasons, attempts }, 503); // Trả 503 có kiểm soát thay vì treo.
  } // Kết thúc nhánh lỗi toàn bộ.
  const out = new Headers(final.res.headers); // Sao chép header phản hồi để bổ sung.
  out.set("x-ha-served-by", servedBy); // Ghi origin đã phục vụ (bộ test dựa vào đây).
  out.set("x-ha-attempts", String(attempts)); // Số origin đã thử.
  if (primaryMs !== null) out.set("x-ha-primary-ms", String(primaryMs)); // Thời gian tốn cho Primary.
  if (reasons.length) out.set("x-ha-failover-reason", reasons.join(";")); // Lý do failover (nếu có).
  return new Response(final.res.body, { status: final.res.status, statusText: final.res.statusText, headers: out }); // Trả phản hồi (giữ stream).
} // Kết thúc handleProxy.

async function pingOrigin(origin, path, timeoutMs) { // Kiểm tra sức khoẻ 1 origin qua endpoint health.
  if (!origin) return { ok: false, status: 0, ms: 0, error: "not-configured" }; // Chưa cấu hình.
  const started = Date.now(); // Mốc bắt đầu.
  const ctrl = new AbortController(); // Điều khiển huỷ.
  const timer = setTimeout(() => ctrl.abort("timeout"), timeoutMs); // Hẹn giờ timeout.
  try { // Bắt lỗi mạng.
    const res = await fetch(origin + path, { headers: { "cache-control": "no-cache" }, signal: ctrl.signal, redirect: "manual" }); // Gọi /health.
    try { await res.arrayBuffer(); } catch (_) { /* không cần nội dung */ } // Đọc hết body để đóng kết nối sạch.
    return { ok: res.status >= 200 && res.status < 300, status: res.status, ms: Date.now() - started, error: null }; // Kết quả ping.
  } catch (e) { // Lỗi mạng hoặc timeout.
    return { ok: false, status: 0, ms: Date.now() - started, error: ctrl.signal.aborted ? "timeout" : "network" }; // Ping thất bại.
  } finally { // Luôn chạy.
    clearTimeout(timer); // Dọn timer.
  } // Kết thúc try.
} // Kết thúc pingOrigin.

async function readUptime(env) { // Đọc mảng mẫu uptime từ KV.
  if (!env.HA_LOG) return []; // Chưa gắn KV thì không có log.
  try { return JSON.parse((await env.HA_LOG.get(UPTIME_KEY)) || "[]"); } catch (_) { return []; } // Hỏng dữ liệu -> bắt đầu lại.
} // Kết thúc readUptime.

async function recordUptime(env, p, b) { // Thêm 1 mẫu uptime và cắt bỏ mẫu cũ hơn 72h.
  if (!env.HA_LOG) return false; // Không có KV thì chỉ log console.
  const t = Date.now(); // Thời điểm mẫu.
  const log = await readUptime(env); // Đọc log hiện có.
  log.push({ t, p: p.ok ? 1 : 0, pm: p.ms, ps: p.status, b: b.ok ? 1 : 0, bm: b.ms, bs: b.status }); // Thêm mẫu mới (gọn để tiết kiệm dung lượng).
  const kept = log.filter((x) => t - x.t <= UPTIME_WINDOW_MS); // Chỉ giữ 72 giờ gần nhất.
  await env.HA_LOG.put(UPTIME_KEY, JSON.stringify(kept)); // Ghi lại vào KV.
  return true; // Báo đã ghi.
} // Kết thúc recordUptime.

function summarizeUptime(log) { // Tính % uptime từ các mẫu.
  const n = log.length; // Tổng số mẫu.
  const pct = (key) => (n ? Math.round((log.reduce((s, x) => s + x[key], 0) / n) * 10000) / 100 : null); // % mẫu có giá trị 1.
  return { window_hours: 72, samples: n, primary_pct: pct("p"), backup_pct: pct("b"), since: n ? new Date(log[0].t).toISOString() : null }; // Bản tóm tắt.
} // Kết thúc summarizeUptime.

async function handleStatus(env) { // Endpoint /_ha/status.
  const cfg = getConfig(env); // Đọc cấu hình.
  const [p, b] = await Promise.all([pingOrigin(cfg.primary, cfg.healthPath, 10000), pingOrigin(cfg.backup, cfg.healthPath, 10000)]); // Ping song song cả hai host.
  const overall = p.ok && b.ok ? "ok" : p.ok || b.ok ? "degraded" : "down"; // Tổng hợp trạng thái.
  const uptime = summarizeUptime(await readUptime(env)); // Tóm tắt uptime 72h.
  const view = (x) => ({ ok: x.ok, status: x.status, latency_ms: x.ms, error: x.error }); // Chỉ lộ thông tin an toàn (không lộ URL origin).
  return jsonResponse({ overall, time: new Date().toISOString(), primary: view(p), backup: view(b), primary_cooling_down: Date.now() < state.primaryDownUntil, uptime_72h: uptime }, overall === "down" ? 503 : 200); // 503 nếu cả hai đều sập.
} // Kết thúc handleStatus.

async function runCron(env) { // Việc của Cron Trigger: giữ ấm cả hai host và ghi log uptime.
  const cfg = getConfig(env); // Đọc cấu hình.
  const [p, b] = await Promise.all([pingOrigin(cfg.primary, cfg.healthPath, 60000), pingOrigin(cfg.backup, cfg.healthPath, 60000)]); // Chờ tới 60s vì host free có thể đang cold-start.
  console.log(JSON.stringify({ cron: "ha-ping", primary: p, backup: b })); // Ghi log để xem bằng `wrangler tail`.
  await recordUptime(env, p, b); // Lưu mẫu uptime vào KV (nếu có).
} // Kết thúc runCron.

export default { // Điểm vào của Worker (ES module).
  async fetch(request, env) { // Xử lý mọi request HTTP.
    const url = new URL(request.url); // Phân tích URL.
    if (url.pathname === "/_ha/status") return handleStatus(env); // Endpoint kiểm tra sức khoẻ hai host.
    return handleProxy(request, env); // Mọi đường dẫn khác: chuyển tiếp với failover.
  }, // Kết thúc fetch.
  async scheduled(event, env, ctx) { // Được gọi bởi Cron Trigger.
    ctx.waitUntil(runCron(env)); // Cho phép tác vụ chạy xong dù handler đã trả về.
  }, // Kết thúc scheduled.
}; // Kết thúc export.
