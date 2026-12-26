/* =====================================================================
   web/js/han_world_bridge.js — Cầu nối web chính <-> iframe Thành phố 2D (han_academy_world)
   - Gửi HAN_INIT_USER (userId, display_name, Supabase URL + anon key) sang iframe.
   - Nhận HAN_AI_ASK / HAN_TTS từ iframe, gọi Hân AI bằng token của web chính (token KHÔNG đưa vào iframe).
   - Thiếu cấu hình Supabase (vào thẳng Map 2D, chưa mở Phòng học) -> tự lấy từ GET /api/study/config.
   Tự gắn vào mọi <iframe src*="han_academy_world"> (kể cả iframe tạo muộn). Có thể gọi tay: HanWorldBridge.attach(iframe)
   ===================================================================== */
(function () {
  'use strict';
  const USER_KEY = 'giahan_auth_user_v1', TOKEN_KEY = 'giahan_auth_token_v1', GUEST_KEY = 'han_guest_id_v1';   // trùng app.js / han_academy.js
  const frames = new Set();

  const readJson = k => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (_) { return null; } };
  const api = p => typeof window.apiUrl === 'function' ? window.apiUrl(p)
    : ((localStorage.getItem('giahan_api_base') || window.__giaHanApiBase || location.origin).replace(/\/+$/, '') + '/' + String(p).replace(/^\/+/, ''));
  const meta = n => { const m = document.querySelector('meta[name="' + n + '"]'); return m ? m.getAttribute('content') : ''; };

  function supa() {
    const c = window.HAN_SUPABASE_CONFIG || {};
    return { url: c.url || c.supabase_url || c.supabaseUrl || meta('supabase-url') || localStorage.getItem('han_supabase_url') || '', key: c.anonKey || c.supabase_anon_key || c.supabaseAnonKey || meta('supabase-anon-key') || localStorage.getItem('han_supabase_anon_key') || '' };
  }
  /* ---- Tự lấy cấu hình Supabase khi Phòng học chưa được mở ---- */
  let configTask = null;                     // request đang chạy (dùng chung, tránh gọi trùng)
  const waiting = new WeakSet();             // iframe đang chờ cấu hình
  const partialSent = new WeakSet();         // iframe đã nhận bản HAN_INIT_USER tạm (chưa có Supabase)
  const sentUid = new WeakMap();             // userId đã gửi cho mỗi iframe (để phát hiện đổi tài khoản)
  const timers = new WeakMap();
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  function hasSupabase() { const s = supa(); return !!(s.url && s.key); }

  async function fetchConfig(token) {        // trả về { ok, status }
    const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 25000);   // Render cold start có thể rất lâu
    try {
      const r = await fetch(api('/api/study/config'), { headers: token ? { Authorization: 'Bearer ' + token } : {}, cache: 'no-store', signal: ctl.signal });
      if (!r.ok) return { ok: false, status: r.status };
      const d = (await r.json()) || {}, c = d.config || d;
      const url = c.supabase_url || c.supabaseUrl || '', key = c.supabase_anon_key || c.supabaseAnonKey || '';
      if (!url || !key) return { ok: false, status: 200 };
      window.HAN_SUPABASE_CONFIG = Object.assign({}, window.HAN_SUPABASE_CONFIG, { url, anonKey: key, supabase_url: url, supabase_anon_key: key });
      return { ok: true, status: 200 };
    } catch (err) { return { ok: false, status: 0 }; }          // mất mạng / quá giờ
    finally { clearTimeout(timer); }
  }
  function ensureSupabaseConfig() {          // trả về Promise<true|false>, không bao giờ ném lỗi
    if (hasSupabase()) return Promise.resolve(true);
    if (configTask) return configTask;
    configTask = (async () => {
      for (const wait of [0, 2000, 5000, 10000]) {
        if (wait) await sleep(wait);
        if (hasSupabase()) return true;      // Phòng học vừa nạp xong cấu hình
        const tok = localStorage.getItem(TOKEN_KEY) || '';
        let r = await fetchConfig(tok);
        if (tok && (r.status === 401 || r.status === 403)) r = await fetchConfig('');   // token hết hạn -> thử lấy cấu hình công khai
        if (r.ok) return true;
        console.warn('[HanWorldBridge] /api/study/config chưa lấy được, mã', r.status);
        if (!(r.status === 0 || r.status === 429 || r.status >= 500)) break;   // chỉ thử dồn khi server đang thức dậy
      }
      return hasSupabase();
    })().finally(() => { configTask = null; });
    return configTask;
  }
  function originOf(f) { try { return new URL(f.src || f.getAttribute('src'), location.href).origin; } catch (_) { return location.origin; } }

  /* ---- Skin của mình: han_skin_active -> server -> Xưởng Skin (chỉ khi thật sự đã lưu) ---- */
  let skin = newSkinState(myScope());
  function newSkinState(scope) { return { scope, live: null, server: null, tried: false, loading: false, failAt: 0, seq: 0 }; }
  function myName() { return String((readJson(USER_KEY) || {}).username || '').trim().toLowerCase(); }
  function myScope() { const u = myName(); return u ? encodeURIComponent(u) : 'guest'; }
  function scopedKey(prefix) {               // khóa có thể lưu dạng encode hoặc nguyên tên
    return [prefix + myScope(), prefix + (myName() || 'guest')].find(k => localStorage.getItem(k) !== null) || '';
  }
  const httpsUrl = u => /^https:/i.test(u || '') ? String(u) : '';
  const asCfg = c => { if (typeof c === 'string') { try { c = JSON.parse(c); } catch (_) { return null; } } return c && typeof c === 'object' && !Array.isArray(c) ? c : null; };
  function activeSkin() {
    const key = scopedKey('han_skin_active_v1:'), a = (key && readJson(key)) || {};
    return { cfg: asCfg(a.config || a.skin_config), img: httpsUrl(a.image || a.image_url || a.skin_url) };
  }
  function studioConfig() {                  // không có key đã lưu thì getConfig() chỉ trả mặc định -> bỏ qua
    if (!scopedKey('han_skin_config_v2:')) return null;
    try { const st = window.HanSkinStudio; return asCfg(st && typeof st.getConfig === 'function' ? st.getConfig() : null); } catch (_) { return null; }
  }
  function readSkin() {
    if (skin.scope !== myScope()) skin = newSkinState(myScope());   // đổi tài khoản -> không dùng skin của người trước
    if (skin.live) return skin.live;                                // vừa đổi trong phiên này
    const a = activeSkin();
    if (a.cfg || a.img) return a;
    fetchSkinFromServer();
    return skin.server || { cfg: studioConfig(), img: '' };
  }
  async function fetchSkinFromServer() {
    const st = skin, tok = localStorage.getItem(TOKEN_KEY);
    if (!tok || st.tried || st.loading || Date.now() - st.failAt < 30000) return;
    st.loading = true; const seq = st.seq;
    try {
      const r = await fetch(api('/api/skin/me'), { headers: { Authorization: 'Bearer ' + tok }, cache: 'no-store' });
      if (!r.ok) throw new Error('skin ' + r.status);
      const d = await r.json(); let s = (d && d.skin) || d || {};
      if (d && Array.isArray(d.skins)) { const act = Number(d.active_slot) || 0; s = d.skins.find(x => x && Number(x.slot) === act) || {}; }
      if (st !== skin || seq !== st.seq) return;                    // đã đổi tài khoản / đổi skin trong lúc chờ
      st.tried = true;
      const cfg = asCfg(s.skin_config || (d && d.skin_config));
      let img = '';
      if (s.skin_url) img = httpsUrl(typeof window.hanSkinRender === 'function' ? window.hanSkinRender(String(s.skin_url)) : s.skin_url);
      if (cfg || img) { st.server = { cfg, img }; pushSkin(); }
    } catch (_) { st.failAt = Date.now(); }
    finally { st.loading = false; }
  }
  function pushSkin() { const k = readSkin(); frames.forEach(f => { try { f.contentWindow.postMessage({ type: 'HAN_SKIN', skinConfig: k.cfg, skinImage: k.img }, originOf(f)); } catch (_) { } }); }
  window.addEventListener('han:skin:changed', e => {
    const d = (e && e.detail) || {};
    if (skin.scope !== myScope()) skin = newSkinState(myScope());
    skin.seq++;
    const cfg = asCfg(d.config), img = httpsUrl(d.image);
    if (cfg || img) skin.live = { cfg, img };                       // chỉ có ảnh -> skin ảnh tải lên (cfg = null)
    else { skin.live = null; skin.server = null; skin.tried = false; }
    setTimeout(pushSkin, 150);
  });
  window.addEventListener('storage', e => {                         // đổi skin ở tab khác
    if (!e.key || !/^han_skin_(active_v1|config_v2):/.test(e.key)) return;
    skin = newSkinState(myScope()); pushSkin();
  });

  /* ---- Người dùng hoặc khách ---- */
  let memGuest = '';
  function guestId() {
    let id = memGuest;
    try { id = localStorage.getItem(GUEST_KEY) || id; } catch (_) { }
    if (!/^guest_[a-z0-9]+$/i.test(id)) id = 'guest_' + Math.random().toString(36).slice(2, 10);
    try { localStorage.setItem(GUEST_KEY, id); } catch (_) { }
    return (memGuest = id);
  }
  function currentUser() {
    const u = readJson(USER_KEY) || {}, id = String(u.id || u.user_id || u.username || '');
    return id ? { id, name: String(u.display_name || u.displayName || u.name || u.username || 'Người chơi').slice(0, 24) } : { id: guestId(), name: 'Khách' };
  }

  function payload() {
    const k = readSkin(), u = currentUser(), s = supa();
    return {
      userId: u.id, display_name: u.name,
      supabaseUrl: s.url, supabaseAnonKey: s.key,
      capabilities: { tts: typeof window.hanSpeakForWorld === 'function' },
      skinConfig: k.cfg, skinImage: k.img
    };
  }
  function sendInit(f) {                     // true = đã gửi bản đầy đủ (có Supabase)
    if (!f || !f.contentWindow) return false; const p = payload();
    const full = !!(p.supabaseUrl && p.supabaseAnonKey);
    if (!full && !waiting.has(f)) {                                 // thiếu cấu hình -> tự lấy rồi gửi tiếp
      waiting.add(f);
      ensureSupabaseConfig().then(ok => { waiting.delete(f); if (ok && frames.has(f) && document.contains(f)) sendInit(f); });
    }
    if (full || !partialSent.has(f)) {                              // bản tạm chỉ gửi 1 lần để map không bị kẹt
      f.contentWindow.postMessage({ type: 'HAN_INIT_USER', payload: p }, originOf(f));
      if (full) sentUid.set(f, p.userId); else partialSent.add(f);
    }
    return full;
  }

  function pickReply(d) {
    if (!d) return ''; if (typeof d === 'string') return d;
    return String(d.reply || d.response || d.answer || d.output || d.text || d.content || (d.message && (d.message.content || d.message)) || (d.data && (d.data.reply || d.data.content || d.data.text)) ||
      (d.choices && d.choices[0] && d.choices[0].message && d.choices[0].message.content) || '');
  }
  async function askHan(text, mode, ctx) {
    const fn = window.hanAskAI || (window.HanHub && window.HanHub.ask);
    if (typeof fn === 'function') { const a = await fn(text, []); return pickReply(a) || String(a || ''); }
    const tok = localStorage.getItem(TOKEN_KEY) || '';
    const headers = { 'Content-Type': 'application/json', 'X-Idempotency-Key': (crypto.randomUUID ? crypto.randomUUID() : Date.now() + '' + Math.random()) };
    if (tok) headers.Authorization = 'Bearer ' + tok;
    const context = 'han_city_world:' + (mode || 'tam_su');
    const tries = [[api('/api/chat'), { message: text, history: [], context, mode, location: ctx && ctx.map }], [api('/api/chat'), { messages: [{ role: 'user', content: text }] }]];
    for (const [url, body] of tries) {
      const r = await fetch(url, { method: 'POST', headers, body: JSON.stringify(body) });
      if (r.status === 404 || r.status === 422) continue;
      if (r.status === 401) throw new Error('Bạn cần đăng nhập để nói chuyện với Hân AI.');
      if (!r.ok) throw new Error('Hân AI lỗi ' + r.status);
      if ((r.headers.get('content-type') || '').includes('text/event-stream') && r.body && r.body.getReader) {
        const rd = r.body.getReader(), dec = new TextDecoder(); let buf = '', full = '';
        for (;;) { const st = await rd.read(); if (st.done) break; buf += dec.decode(st.value, { stream: true }); const ls = buf.split('\n'); buf = ls.pop() || '';
          ls.forEach(l => { l = l.trim(); if (l.indexOf('data:') !== 0) return; const raw = l.slice(5).trim(); if (!raw || raw === '[DONE]') return; try { const j = JSON.parse(raw); full += pickReply(j) || j.token || j.delta || ''; } catch (_) { full += raw; } }); }
        if (full.trim()) return full.trim();
      } else { const t = pickReply(await r.json()).trim(); if (t) return t; }
    }
    throw new Error('Hân AI chưa trả lời được, thử lại nhé.');
  }

  window.addEventListener('message', async e => {
    let f = null; frames.forEach(x => { if (x.contentWindow === e.source) f = x; }); if (!f) return;
    const d = e.data || {}, o = originOf(f);
    if (d.type === 'HAN_WORLD_READY') { partialSent.delete(f); return void sendInit(f); }
    if (d.type === 'HAN_AI_ASK') {
      try { const text = await askHan(String(d.text || '').slice(0, 1000), d.mode, d.context); e.source.postMessage({ type: 'HAN_AI_REPLY', id: d.id, text }, o); }
      catch (err) { e.source.postMessage({ type: 'HAN_AI_REPLY', id: d.id, error: err.message || 'Lỗi' }, o); }
    } else if (d.type === 'HAN_TTS' && typeof window.hanSpeakForWorld === 'function') {
      try { const r = await window.hanSpeakForWorld(String(d.text || '')); e.source.postMessage(Object.assign({ type: 'HAN_TTS_AUDIO', id: d.id }, r), o); } catch (_) { }
    }
  });

  function attach(f) {
    if (!f || frames.has(f)) return; frames.add(f);
    f.addEventListener('load', () => { partialSent.delete(f); retryInit(f); }); retryInit(f);
  }
  function retryInit(f) {        // thử đến khi gửi được bản đầy đủ, giãn dần 3s -> 30s, không bỏ cuộc
    clearTimeout(timers.get(f)); let delay = 3000;
    (function t() {
      if (!frames.has(f) || !document.contains(f)) return frames.delete(f);
      if (sendInit(f)) return;
      timers.set(f, setTimeout(t, delay)); delay = Math.min(delay * 1.5, 30000);
    })();
  }
  setInterval(() => {            // đăng nhập / đăng xuất / đổi tài khoản khi map đang mở -> gửi lại
    if (!frames.size) return; const id = currentUser().id;
    frames.forEach(f => { if (sentUid.has(f) && sentUid.get(f) !== id) { sentUid.delete(f); retryInit(f); } });
  }, 3000);
  const scan = () => document.querySelectorAll('iframe[src*="han_academy_world"]').forEach(attach);
  new MutationObserver(scan).observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['src'] });
  scan();
  window.HanWorldBridge = { attach, sendInit };
})();