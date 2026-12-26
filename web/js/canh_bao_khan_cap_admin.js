(() => {
  "use strict";
  const MP3 = "/web/audio/alert.mp3";
  const POLL_VISIBLE = 4000, POLL_HIDDEN = 10000; // tab ẩn thì hỏi thưa hơn cho nhẹ máy
  const st = { acked: new Set(), active: [], sig: "", audio: null, ctx: null, osc: null, gain: null,
               siren: null, playing: false, mp3Ok: null, busy: false, timer: null };
  const $ = (id) => document.getElementById(id);
  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  function headers() {
    const h = { "Content-Type": "application/json" };
    const t = localStorage.getItem("giaHanAdminToken");
    const k = document.getElementById("key")?.value?.trim();
    if (t) h.Authorization = `Bearer ${t}`; else if (k) h["X-Admin-Key"] = k;
    return h;
  }
  const hasAuth = () => Boolean(localStorage.getItem("giaHanAdminToken") || document.getElementById("key")?.value?.trim());

  function build() {
    if ($("sosEdges")) return;
    const edges = document.createElement("div"); edges.id = "sosEdges"; edges.className = "sos-edges"; edges.setAttribute("aria-hidden", "true");
    const banner = document.createElement("div"); banner.id = "sosBanner"; banner.className = "sos-banner"; banner.setAttribute("role", "alertdialog"); banner.setAttribute("aria-live", "assertive");
    banner.innerHTML = `<div>🚨 <b>CẢNH BÁO KHẨN CẤP</b></div><div id="sosText"></div>
      <div class="sos-row"><button class="sos-ack" id="sosAck" type="button">✅ Đã tiếp nhận &amp; Xử lý</button>
      <button class="sos-view" id="sosView" type="button">Xem cảnh báo</button>
      <button class="sos-sound" id="sosSound" type="button">🔊 Bấm để bật còi</button></div>`;
    document.body.append(edges, banner);
    $("sosAck").addEventListener("click", ackAll);
    $("sosView").addEventListener("click", () => document.querySelector('.tabs .tab[data-tab="alerts"]')?.click());
    $("sosSound").addEventListener("click", () => startSound());
    // Trình duyệt chặn tự phát âm thanh trước khi có thao tác: mở khóa ở lần chạm/phím đầu tiên.
    const unlock = () => { if (st.active.length && !st.playing) startSound(); };
    document.addEventListener("pointerdown", unlock, { passive: true });
    document.addEventListener("keydown", unlock);
  }

  async function checkMp3() { // chỉ hỏi một lần
    if (st.mp3Ok !== null) return st.mp3Ok;
    try { st.mp3Ok = (await fetch(MP3, { method: "HEAD" })).ok; } catch (_) { st.mp3Ok = false; }
    return st.mp3Ok;
  }

  function startSynth() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    if (!st.ctx) st.ctx = new AC();
    if (st.ctx.state === "suspended") st.ctx.resume().catch(() => {});
    if (st.ctx.state !== "running") return false;
    st.osc = st.ctx.createOscillator(); st.gain = st.ctx.createGain();
    st.osc.type = "sawtooth"; st.gain.gain.value = 0.18; st.osc.frequency.value = 640;
    st.osc.connect(st.gain).connect(st.ctx.destination); st.osc.start();
    let hi = false;
    st.siren = setInterval(() => { hi = !hi; st.osc.frequency.setValueAtTime(hi ? 960 : 640, st.ctx.currentTime); }, 450);
    return true;
  }

  async function startSound() {
    if (st.playing) return;
    let ok = false;
    if (await checkMp3()) {
      try {
        if (!st.audio) { st.audio = new Audio(); st.audio.preload = "none"; st.audio.loop = true; st.audio.src = MP3; } // chỉ tạo/tải khi thật sự cần
        await st.audio.play(); ok = true;
      } catch (_) { ok = false; }
    }
    if (!ok) ok = startSynth();
    st.playing = ok;
    $("sosSound")?.classList.toggle("on", !ok);
  }

  function stopSound() { // giải phóng hẳn bộ nhớ âm thanh khi tắt
    if (st.audio) { st.audio.pause(); st.audio.removeAttribute("src"); st.audio.load(); st.audio = null; }
    if (st.siren) { clearInterval(st.siren); st.siren = null; }
    if (st.osc) { try { st.osc.stop(); st.osc.disconnect(); st.gain?.disconnect(); } catch (_) {} st.osc = null; st.gain = null; }
    if (st.ctx) { st.ctx.close().catch(() => {}); st.ctx = null; }
    st.playing = false;
    $("sosSound")?.classList.remove("on");
  }

  function render() { // chỉ chạy khi danh sách cảnh báo THAY ĐỔI, không đụng DOM mỗi lần poll
    build();
    const on = st.active.length > 0;
    $("sosEdges").classList.toggle("on", on);
    $("sosBanner").classList.toggle("on", on);
    document.title = on ? `🚨 (${st.active.length}) Cảnh báo khẩn — Command Center` : "Trương Gia Hân — Command Center";
    if (on) {
      const a = st.active[0];
      $("sosText").innerHTML = `${st.active.length} cảnh báo chưa tiếp nhận. Mới nhất: <b>${esc(a.username || a.client_id_hash || "học sinh")}</b> — “${esc(String(a.message_excerpt || "").slice(0, 140))}”`;
      if (!st.playing) startSound().then(() => { if (!st.playing) $("sosSound")?.classList.add("on"); });
    } else stopSound();
  }

  async function poll() {
    if (st.busy || !hasAuth()) return;
    st.busy = true;
    try {
      const r = await fetch("/api/admin/alerts/pending", { headers: headers(), credentials: "same-origin", cache: "no-store" });
      if (!r.ok) return;
      const list = (await r.json()).alerts || [];
      st.active = list.filter((a) => !st.acked.has(a.alert_key));
      const sig = st.active.map((a) => a.alert_key).join(",");
      if (sig !== st.sig) { st.sig = sig; render(); }
    } catch (_) { /* mạng lỗi: giữ trạng thái, vòng sau thử lại */ }
    finally { st.busy = false; }
  }

  async function ackAll() {
    const keys = st.active.map((a) => a.alert_key).filter(Boolean);
    keys.forEach((k) => st.acked.add(k));      // tắt còi/viền ngay, không chờ mạng
    st.active = []; st.sig = ""; render();
    try {
      await fetch("/api/admin/alerts/ack", { method: "POST", headers: headers(), credentials: "same-origin", body: JSON.stringify({ keys, all: true }) });
    } catch (_) { /* lỗi mạng: xóa bộ đệm cục bộ để vòng poll sau báo lại, không để mất cảnh báo thật */ }
    st.acked.clear();
    window.loadAlerts?.();
  }

  function loop() { // setTimeout nối tiếp: không bao giờ có hai request chồng nhau
    clearTimeout(st.timer);
    st.timer = setTimeout(async () => { await poll(); loop(); }, document.hidden ? POLL_HIDDEN : POLL_VISIBLE);
  }
  document.addEventListener("visibilitychange", () => { if (!document.hidden) { poll(); } });

  window.sosAdmin = { poll, ackAll };
  const start = () => { build(); poll().then(loop); };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start, { once: true }); else start();
})();
