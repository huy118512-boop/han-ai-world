/* =====================================================================
 * 13_multiplayer_chat_mic.js — Hân Academy World
 * Người chơi khác (Supabase Realtime) · Chat · Gọi Mic WebRTC P2P
 *
 * - Lịch sử chat: bảng world_chat_messages. Chia lô đất 1..26: cột plot_id của user_world_save.
 * - Cloud Save: đồng bộ han_build / han_vehicle_v1 / han_civic_v2 với bảng user_world_save; thăm nhà người khác.
 * - KHÔNG sửa module 01–12. Vẽ trên canvas overlay riêng (pointer-events:none).
 * - Tất cả điểm "nối" với game nằm trong khối ADAPTER (có thể ghi đè bằng
 *   window.HAN_EXT_CONFIG trước khi nạp file này). Chạy HanExt.diagnose()
 *   trong Console để kiểm tra đã nối đúng chưa.
 * ===================================================================== */
(function () {
  'use strict';
  if (window.HanExt && window.HanExt._m13) return;

  const CFG = Object.assign({
    channel: 'han_city_world',
    posHz: 12,            // tần suất gửi vị trí khi đang di chuyển
    idleHz: 2,            // nhịp "còn sống" khi đứng yên
    staleMs: 8000,        // quá hạn không nhận gói -> ẩn
    camMode: 'topleft',   // 'topleft' | 'center' : cam.x,cam.y là góc trái-trên hay tâm màn hình
    spriteScale: 1,
    skinSpriteH: 46,      // chiều cao nhân vật pixel-skin (px thế giới); đã tăng để cao bằng NPC chibi của map
    skinFootY: -4,        // y vẽ skin trong hệ 64px: đáy chân chạm đúng tâm (X,Y). Còn lơ lửng -> giảm về -2/0; lún đất -> tăng về -6
    selfSkin: true,       // vẽ skin pixel cho CHÍNH MÌNH (hook hàm chibi() của game)
    nameColor: '#2dd4bf',
    chatTextColumn: 'message',  // cột chứa nội dung tin nhắn trong world_chat_messages
    plotCount: 26,
    allowedOrigins: [],   // [] = chấp nhận mọi origin của window.parent; nên điền origin web chính
    supabaseCdn: 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.min.js',
    iceServers: [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun1.l.google.com:19302' }],
    hideSelectors: ['#wm', '#gar', '#coliv', '#civic', '#photoBar']
  }, window.HAN_EXT_CONFIG || {});

  const Ext = window.HanExt = window.HanExt || {};
  Ext._m13 = true; Ext.cfg = CFG; Ext.typing = false; Ext.user = null;
  Ext.drawProviders = []; Ext.hooks = Ext.hooks || {}; Ext._ls = {};
  Ext.on = (ev, fn) => {
    (Ext._ls[ev] = Ext._ls[ev] || []).push(fn);
    if (ev === 'user' && Ext.user) fn(Ext.user);
    if (ev === 'cloudReady' && Ext.user && Ext.isCloudReady && Ext.isCloudReady()) fn(Ext.user);
  };
  Ext.emit = (ev, ...a) => (Ext._ls[ev] || []).forEach(f => { try { f(...a); } catch (e) { console.error('[HanExt]', e); } });

  const $ = (s, r = document) => r.querySelector(s);
  const el = (t, c, txt) => { const e = document.createElement(t); if (c) e.className = c; if (txt != null) e.textContent = txt; return e; };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const now0 = () => performance.now();

  /* ------------------------------ ADAPTER ------------------------------ */
  const E = () => (typeof ENGINE !== 'undefined' ? ENGINE : null);   // ENGINE là biến toàn cục của module 01–12
  const A = Ext.adapter = {
    player() { if (CFG.getPlayer) return CFG.getPlayer(); const e = E(); return (e && e.p) || null; },
    mapId() {
      if (CFG.getMapId) return CFG.getMapId();
      const e = E(); return String(e && e.m && e.m.id != null ? e.m.id : 'city');
    },
    state() {
      if (CFG.getState) return CFG.getState();
      const p = A.player(); if (!p) return null;
      const d = window.HAN_DRIVE, inCar = !!(d && d.inCar && d.v), v = inCar ? d.v : null;
      const x = v && isFinite(v.x) ? v.x : +p.x, y = v && isFinite(v.y) ? v.y : +p.y;
      const e = E(), k = (e && e.keys) || {};
      const moving = p.mv != null ? p.mv : p.moving != null ? p.moving : p.walk != null ? p.walk : (k.w || k.a || k.s || k.d || k.ArrowUp || k.ArrowDown || k.ArrowLeft || k.ArrowRight);
      return {
        x, y, dir: p.dir != null ? p.dir : p.d != null ? p.d : p.f != null ? p.f : 0,
        mv: moving ? 1 : 0, sit: p.sit ? 1 : 0, sleep: p.sleep ? 1 : 0,
        style: p.style != null ? p.style : p.skin != null ? p.skin : p.look != null ? p.look : null,
        inCar: inCar ? 1 : 0,
        vehId: v ? (v.id || v.type || v.model || v.kind || null) : null,
        vehDir: v ? (v.dir != null ? v.dir : 0) : 0,
        vehAng: v ? (v.ang != null ? v.ang : v.a != null ? v.a : v.h != null ? v.h : v.rot != null ? v.rot : 0) : 0
      };
    },
    camera() { const e = E(); return (e && e.cam) || null; },
    worldToScreen(wx, wy) {
      if (CFG.worldToScreen) return CFG.worldToScreen(wx, wy);
      const cv = Ext.cv, cam = A.camera(); if (!cv || !cam || typeof VW === 'undefined' || typeof VH === 'undefined') return null;
      // Khớp ENGINE.draw: setTransform(cv.width/VW, cv.height/VH) rồi translate(-(cam|0))
      const sx = cv.clientWidth / VW, sy = cv.clientHeight / VH;
      return { x: (wx - (cam.x | 0)) * sx, y: (wy - (cam.y | 0)) * sy, s: sx };
    }
  };

  /* ------------------------------ CSS ------------------------------ */
  const st = el('style'); st.textContent = `
  .han-bars{position:fixed;top:54px;left:50%;transform:translateX(-50%);z-index:80;display:flex;flex-direction:column;gap:6px;align-items:center;pointer-events:none;max-width:94vw}
  .han-pill{pointer-events:auto;display:flex;gap:8px;align-items:center;flex-wrap:wrap;justify-content:center;background:rgba(20,24,40,.9);color:#fff;border:1px solid rgba(45,212,191,.55);border-radius:14px;padding:6px 10px;font:600 13px system-ui,sans-serif;backdrop-filter:blur(6px)}
  .han-pill button,.han-menu button,#hanChat button,#hanOnlinePanel button{font:600 13px system-ui,sans-serif;border:0;border-radius:10px;padding:6px 10px;background:#2dd4bf;color:#06222b;cursor:pointer}
  .han-pill button.x,.han-menu button.x,#hanOnlinePanel button.g{background:#475569;color:#fff}
  .han-pill button.red{background:#ef4444;color:#fff}
  #hanChat{position:fixed;left:10px;bottom:10px;width:min(320px,calc(100vw - 20px));z-index:70;background:rgba(15,20,35,.88);color:#fff;border:1px solid rgba(45,212,191,.35);border-radius:14px;font:13px system-ui,sans-serif;backdrop-filter:blur(6px);overflow:hidden}
  #hanChat .hc-h{display:flex;justify-content:space-between;align-items:center;padding:6px 10px;cursor:pointer;font-weight:700}
  #hanChat .hc-log{max-height:150px;overflow:auto;padding:4px 10px;display:flex;flex-direction:column;gap:2px}
  #hanChat .hc-log div{word-break:break-word;line-height:1.35}#hanChat .hc-log .n{color:#2dd4bf;font-weight:700}#hanChat .hc-log .s{color:#94a3b8;font-style:italic}
  #hanChat form{display:flex;gap:6px;padding:6px}#hanChat input{flex:1;min-width:0;border:1px solid #334155;border-radius:10px;background:#0f172a;color:#fff;padding:7px 10px;font:14px system-ui}
  #hanChat.min .hc-log,#hanChat.min form{display:none}#hanChat.min{width:auto}
  .han-menu,#hanOnlinePanel{position:fixed;z-index:90;background:rgba(15,20,35,.95);color:#fff;border:1px solid rgba(45,212,191,.5);border-radius:14px;padding:10px;font:13px system-ui,sans-serif;display:flex;flex-direction:column;gap:6px;min-width:190px}
  #hanOnlinePanel{top:54px;right:10px;max-height:60vh;overflow:auto}#hanOnlinePanel .row{display:flex;gap:4px;align-items:center;justify-content:space-between}#hanOnlinePanel .row span{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  html.han-ext-hide #hanChat,html.han-ext-hide .han-menu,html.han-ext-hide #hanOnlinePanel,html.han-ext-hide #hanActPanel,html.han-ext-hide #hanAiPanel{display:none!important}
  @media (pointer:coarse){#hanChat{bottom:150px}}`;
  document.head.appendChild(st);

  /* ------------------------------ OVERLAY ------------------------------ */
  const cv = Ext.cv = $('#cv');
  const ov = Ext.ov = el('canvas'); ov.id = 'hanOverlay';
  ov.style.cssText = 'position:fixed;pointer-events:none;';
  const ctx = Ext.ctx = ov.getContext('2d');
  let ovW = 0, ovH = 0, dpr = 1;
  function syncOverlay() {
    if (!cv) return;
    const r = cv.getBoundingClientRect(); dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.round(r.width * dpr), h = Math.round(r.height * dpr);
    ov.style.left = r.left + 'px'; ov.style.top = r.top + 'px'; ov.style.width = r.width + 'px'; ov.style.height = r.height + 'px';
    const zi = parseInt(getComputedStyle(cv).zIndex, 10); ov.style.zIndex = isNaN(zi) ? 1 : zi;
    if (w !== ovW || h !== ovH) { ov.width = w; ov.height = h; ovW = w; ovH = h; }
  }
  if (cv) { cv.insertAdjacentElement('afterend', ov); new ResizeObserver(syncOverlay).observe(cv); window.addEventListener('resize', syncOverlay); syncOverlay(); }

  /* ------------------------------ Vẽ chung ------------------------------ */
  function rr(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
  Ext.roundRect = rr;
  Ext.drawBubble = function (c, x, y, text, alpha) {
    c.save(); c.globalAlpha = alpha == null ? 1 : alpha; c.font = '600 12px system-ui,sans-serif';
    const words = String(text).split(/\s+/), lines = []; let cur = '';
    for (const w of words) { if ((cur + ' ' + w).trim().length > 22) { if (cur) lines.push(cur); cur = w; } else cur = (cur + ' ' + w).trim(); }
    if (cur) lines.push(cur); if (lines.length > 4) { lines.length = 4; lines[3] += '…'; }
    const tw = Math.max(...lines.map(l => c.measureText(l).width)), w = tw + 16, h = lines.length * 15 + 10;
    const bx = x - w / 2, by = y - h - 8;
    c.fillStyle = 'rgba(255,255,255,.96)'; c.strokeStyle = 'rgba(0,0,0,.25)'; rr(c, bx, by, w, h, 9); c.fill(); c.stroke();
    c.beginPath(); c.moveTo(x - 5, by + h); c.lineTo(x, by + h + 7); c.lineTo(x + 5, by + h); c.fill();
    c.fillStyle = '#111827'; c.textAlign = 'center'; lines.forEach((l, i) => c.fillText(l, x, by + 17 + i * 15)); c.restore();
  };
  Ext.drawName = function (c, x, y, name, color) {
    c.save(); c.font = '700 11px system-ui,sans-serif'; c.textAlign = 'center'; c.lineWidth = 3; c.strokeStyle = 'rgba(0,0,0,.65)';
    c.strokeText(name, x, y); c.fillStyle = color || CFG.nameColor; c.fillText(name, x, y); c.restore();
  };
  Ext.drawWaves = function (c, x, y, level, t) {
    c.save(); c.strokeStyle = '#38bdf8'; c.lineWidth = 2; c.lineCap = 'round';
    for (let i = 0; i < 3; i++) { const a = .35 + .65 * Math.abs(Math.sin(t * 8 + i)); c.globalAlpha = a; const rd = 6 + i * 5 + level * 6; c.beginPath(); c.arc(x, y, rd, -2.2, -.9); c.stroke(); c.beginPath(); c.arc(x, y, rd, Math.PI + .9, Math.PI + 2.2); c.stroke(); }
    c.restore();
  };
  function hueOf(s) { let h = 0; s = String(s); for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 360; return h; }
  function fallbackChibi(c, o) {
    const s = o.s * CFG.spriteScale, hue = hueOf(o.style != null ? o.style : o.uid);
    c.save(); c.translate(o.x, o.y); c.scale(s, s);
    const bob = o.mv ? Math.sin(o.t * 14) * 1.6 : 0;
    c.fillStyle = 'rgba(0,0,0,.25)'; c.beginPath(); c.ellipse(0, 0, 9, 4, 0, 0, 7); c.fill();
    if (o.sleep) c.rotate(-1.4);
    const sit = o.sit ? 6 : 0;
    c.fillStyle = '#3b3f5c'; c.fillRect(-5, -10 + sit, 4, 10 - sit); c.fillRect(1, -10 + sit, 4, 10 - sit);
    c.fillStyle = `hsl(${hue},65%,58%)`; rr(c, -8, -24 + bob + sit, 16, 15, 5); c.fill();
    c.fillStyle = '#ffe0c4'; c.beginPath(); c.arc(0, -31 + bob + sit, 9, 0, 7); c.fill();
    c.fillStyle = `hsl(${(hue + 40) % 360},35%,25%)`; c.beginPath(); c.arc(0, -33 + bob + sit, 9.5, Math.PI, 0); c.fill();
    c.fillStyle = '#222'; const ex = o.dir === 2 ? -3 : o.dir === 3 ? 3 : 0;
    if (o.dir !== 1) { c.fillRect(-4 + ex, -31 + bob + sit, 2, 3); c.fillRect(2 + ex, -31 + bob + sit, 2, 3); }
    c.restore();
  }
  function fallbackCar(c, o) {
    const s = o.s * CFG.spriteScale; c.save(); c.translate(o.x, o.y); c.scale(s, s);
    c.rotate(o.vehAng || 0); const hue = hueOf(o.vehId || o.uid);
    c.fillStyle = 'rgba(0,0,0,.25)'; rr(c, -22, -11, 44, 26, 7); c.fill();
    c.fillStyle = `hsl(${hue},70%,50%)`; rr(c, -22, -14, 44, 26, 7); c.fill();
    c.fillStyle = 'rgba(190,230,255,.9)'; rr(c, 2, -10, 12, 18, 3); c.fill(); c.restore();
  }

  /* ------------------------------ Skin (HanSkinRenderer của Xưởng Skin) ------------------------------ */
  const badSkin = new WeakSet(), imgCache = new Map();
  function cleanSkin(c) {                         // chỉ nhận object JSON gọn (giống han_academy.js), chống dữ liệu lạ
    try { if (c == null || c === '') return null; const t = typeof c === 'string' ? c : JSON.stringify(c); if (!t || t.length > 4000) return null; const o = JSON.parse(t); return o && typeof o === 'object' && !Array.isArray(o) ? o : null; } catch (_) { return null; }
  }
  const cleanImg = u => (typeof u === 'string' && /^https:\/\//i.test(u) && u.length < 1000) ? u : null;
  function skinR() {                              // iframe cùng origin -> dùng bộ vẽ của trang cha
    try { return window.HanSkinRenderer || (window.parent !== window && window.parent.HanSkinRenderer) || null; } catch (_) { return null; }
  }
  function skinImage(url) {
    let e = imgCache.get(url); if (e) return e.ok ? e.img : null;
    const img = new Image(); e = { img, ok: false }; img.onload = () => { e.ok = true; }; img.src = url; imgCache.set(url, e);
    if (imgCache.size > 60) imgCache.delete(imgCache.keys().next().value); return null;
  }
  const okCol = v => (typeof v === 'string' && /^#[0-9a-f]{3,8}$/i.test(v)) ? v : null;
  // Chibi gốc của game (hàm chibi() ở module 03) dùng style {hair,shirt,pants} của người đó
  Ext.hooks.drawChibi = Ext.hooks.drawChibi || function (c, o) {
    if (typeof chibi !== 'function') return fallbackChibi(c, o);
    const st = o.style && typeof o.style === 'object' ? o.style : {};
    c.save(); c.translate(o.x, o.y); c.scale(o.s * CFG.spriteScale, o.s * CFG.spriteScale); c.imageSmoothingEnabled = false;
    const dn = danceOff(o.uid, performance.now()); if (dn) { c.translate(0, dn.dy); c.rotate(dn.rot); }
    try { chibi(c, 0, 0, { hair: okCol(st.hair) || '#3b2a24', shirt: okCol(st.shirt) || '#c0504a', pants: okCol(st.pants) || '#3d526b', dir: o.dir | 0, mv: o.mv, sit: o.sit, sleep: o.sleep }, o.t); } catch (_) { c.restore(); return fallbackChibi(c, o); }
    c.restore();
  };
  // 💃 nhảy: nảy lên + lắc nhẹ (dùng cho cả mình lẫn người khác)
  function danceOff(uid, t) { const e = emotes.get(uid); if (!e || e.i !== '💃' || e.until <= t) return null; const w = t / 120; return { dy: -Math.abs(Math.sin(w)) * 5, rot: Math.sin(w) * .12 }; }

  // chiều cao (px màn hình) từ chân tới đầu để đặt tên/bong bóng; skin hạ xuống nên hạ theo
  function headH(s, inCar, hasSkin) { return inCar ? 30 * s : 64 * s - (hasSkin ? (CFG.skinFootY + 16) * (CFG.skinSpriteH / 64) * s : 0); }
  // nhịp bước đi: nhún lên xuống + nghiêng thân rất nhẹ (đơn vị: px thế giới / rad)
  function walkOff(t, moving) { return moving ? { dy: Math.abs(Math.sin(t * 12)) * -1.8, rot: Math.sin(t * 12) * 0.04 } : { dy: 0, rot: 0 }; }

  // vẽ skin cho người khác; trả true nếu đã vẽ
  function drawSkin(c, r, o) {
    const R = skinR(), k = (CFG.skinSpriteH / 64) * o.s * CFG.spriteScale;
    if (r.skin && R && typeof R.draw === 'function' && !badSkin.has(r.skin)) {
      const pose = (r.sit || r.sleep) ? 'sit' : (r.mv ? 'walk' : 'idle');
      c.save(); c.fillStyle = 'rgba(0,0,0,.25)'; c.beginPath(); c.ellipse(o.x, o.y + 1, 13 * k, 5 * k, 0, 0, 7); c.fill();
      const dn = danceOff(r.uid, performance.now()), wk = walkOff(o.t + (r.ph || 0), r.mv && !r.sit && !r.sleep); c.translate(o.x, o.y + (r.sit || r.sleep ? 2.5 * k : 0) + (dn ? dn.dy * o.s : 0) + wk.dy * o.s); c.rotate((dn ? dn.rot : 0) + wk.rot); c.scale(k, k); c.imageSmoothingEnabled = false;
      try { R.draw(c, 0, CFG.skinFootY, r.skin, { frame: Math.floor((o.t + (r.ph || 0)) * 60), pose, direction: r.face < 0 ? 'left' : 'right', showTitle: true }); c.restore(); return true; }
      catch (_) { badSkin.add(r.skin); c.restore(); }
    }
    if (r.img) { const im = skinImage(r.img); if (im) { const h = CFG.skinSpriteH * o.s * CFG.spriteScale; const dn = danceOff(r.uid, performance.now()); c.save(); c.imageSmoothingEnabled = false; c.translate(o.x, o.y + (dn ? dn.dy * o.s : 0)); if (dn) c.rotate(dn.rot); c.scale(r.face < 0 ? -1 : 1, 1); c.drawImage(im, -h / 2, -h, h, h); c.restore(); return true; } }
    return false;
  }

  /* ------------------------------ Trạng thái ------------------------------ */
  let sb = null, chan = null, connected = false, sid = null, started = false;
  const roster = new Map();      // sid -> meta
  const remotes = new Map();     // sid -> state
  const bubbles = new Map();     // uid -> {text, until}
  Ext.roster = roster; Ext.remotes = remotes; Ext.bubbles = bubbles;
  Ext.me = () => ({ sid, uid: Ext.user && Ext.user.userId, name: Ext.user && Ext.user.name });
  Ext.say = (uid, text, ms) => bubbles.set(uid, { text, until: now0() + (ms || 5000) });

  /* ------------------------------ postMessage / user ------------------------------ */
  window.addEventListener('message', e => {
    if (window.parent === window || e.source !== window.parent) return;
    if (CFG.allowedOrigins.length && !CFG.allowedOrigins.includes(e.origin)) return;
    const d = e.data; if (!d || typeof d !== 'object') return;
    if (d.type === 'HAN_INIT_USER') Ext.setUser(d.payload || d);
    else Ext.emit('msg', d, e);
  });
  let pendingSkin = null;                       // HAN_SKIN có thể tới trước HAN_INIT_USER
  Ext.on('msg', d => {
    if (d.type !== 'HAN_SKIN') return;
    pendingSkin = { skin: cleanSkin(d.skinConfig), img: cleanImg(d.skinImage) };
    if (!Ext.user) return;
    Ext.user.skin = pendingSkin.skin; Ext.user.img = pendingSkin.img;
    if (Ext.user.img && !Ext.user.skin) skinImage(Ext.user.img);    // tải ảnh sẵn để đổi ngay
    trackMeta(true);
  });
  Ext.send2parent = (m) => { try { window.parent !== window && window.parent.postMessage(m, '*'); } catch (_) { } };

  Ext.setUser = function (u) {
    if (!u) return;
    const old = Ext.user;
    const userId = String(u.userId || u.id || (old && old.userId) || ('guest_' + Math.random().toString(36).slice(2, 8)));
    // đổi tài khoản khi đang chơi -> tải lại map, tránh lưu đồ của người này sang người kia
    if (old && old.userId !== userId) { if (visit) return goHome(); frozen = true; return location.reload(); }
    let sk = cleanSkin(u.skinConfig), img = cleanImg(u.skinImage);
    if (!sk && !img && pendingSkin) { sk = pendingSkin.skin; img = pendingSkin.img; } else pendingSkin = { skin: sk, img };
    Ext.user = {
      userId,
      name: String(u.display_name || u.name || 'Người chơi').slice(0, 24),
      supabaseUrl: u.supabaseUrl || (old && old.supabaseUrl), supabaseAnonKey: u.supabaseAnonKey || (old && old.supabaseAnonKey),
      apiBase: u.apiBase, accessToken: u.accessToken, capabilities: u.capabilities || {},
      skin: sk, img
    };
    if (img && !sk) skinImage(img);
    Ext.emit('user', Ext.user); start(); trackMeta(true);
  };

  function loadSupabase() {
    return new Promise((res, rej) => {
      if (window.supabase && window.supabase.createClient) return res();
      const s = document.createElement('script'); s.src = CFG.supabaseCdn; s.onload = res; s.onerror = () => rej(new Error('Không tải được supabase-js')); document.head.appendChild(s);
    });
  }

  /* ------------------------------ Kết nối Realtime ------------------------------ */
  let connecting = false, reTimer = 0, lastErr = '', waitLogged = false;
  function start() {
    if (started) return; const u = Ext.user;
    if (!u.supabaseUrl || !u.supabaseAnonKey) {
      if (!waitLogged) { waitLogged = true; inputEl.placeholder = 'Đang chờ máy chủ…'; logSys('Đang chờ cấu hình Supabase (máy chủ có thể đang khởi động)…'); }
      return;
    }
    started = true; sid = u.userId + ':' + Math.random().toString(36).slice(2, 7);
    loadHistory(); connect();
  }

  function dropped(reason) {
    connected = false;
    inputEl.blur(); inputEl.disabled = true; inputEl.placeholder = 'Mất kết nối, đang thử lại…';
    if (reason !== lastErr) { lastErr = reason; logSys(reason + ' Tự thử lại sau 4 giây.'); }   // cùng 1 lỗi chỉ báo 1 lần
    if (!reTimer) reTimer = setTimeout(connect, 4000);
  }

  async function connect() {
    clearTimeout(reTimer); reTimer = 0;
    if (connecting || connected) return; connecting = true;
    try {
      await loadSupabase();
      const u = Ext.user;
      sb = sb || window.supabase.createClient(u.supabaseUrl, u.supabaseAnonKey, { realtime: { params: { eventsPerSecond: 30 } } });
      if (chan) { const oldChan = chan; chan = null; try { await sb.removeChannel(oldChan); } catch (_) { } }
      const c = chan = sb.channel(CFG.channel, { config: { presence: { key: sid }, broadcast: { self: false, ack: false } } });
      c.on('presence', { event: 'sync' }, onSync)
        .on('broadcast', { event: 'pos' }, m => onPos(m.payload))
        .on('broadcast', { event: 'chat' }, m => onChat(m.payload))
        .on('broadcast', { event: 'wave' }, m => onWave(m.payload))
        .on('broadcast', { event: 'emote' }, m => onEmote(m.payload))
        .on('broadcast', { event: 'rtc' }, m => onRtc(m.payload))
        .subscribe((status, err) => {
          if (c !== chan) return;                 // bỏ qua kênh cũ đã gỡ
          if (status === 'SUBSCRIBED') {
            clearTimeout(reTimer); reTimer = 0; lastErr = ''; connected = true; trackMeta(true); logSys('Đã kết nối thành phố online.');
            inputEl.disabled = false; inputEl.placeholder = 'Nhắn… [Enter / T]';
          } else if (status === 'CHANNEL_ERROR') dropped('Lỗi kênh Realtime: ' + ((err && err.message) || 'máy chủ từ chối hoặc mất mạng') + '.');
          else if (status === 'TIMED_OUT') dropped('Kết nối Realtime quá thời gian chờ.');
          else if (status === 'CLOSED') dropped('Kênh Realtime bị đóng.');
        });
      Ext.chan = c;
    } catch (e) { dropped('Không kết nối được: ' + ((e && e.message) || 'lỗi không rõ') + '.'); }
    finally { connecting = false; }
  }

  let lastMeta = '';
  function trackMeta(force) {
    if (!connected) return; const s = A.state() || {};
    const meta = { sid, userId: Ext.user.userId, name: Ext.user.name, mapId: A.mapId(), style: s.style != null ? s.style : null, skin: Ext.user.skin || null, img: Ext.user.img || null };
    const k = JSON.stringify(meta); if (!force && k === lastMeta) return; lastMeta = k; chan.track(meta);
  }

  function onSync() {
    const ps = chan.presenceState(), prev = roster.size; roster.clear();
    Object.keys(ps).forEach(k => { const m = ps[k] && ps[k][ps[k].length - 1]; if (m) roster.set(m.sid || k, m); });
    for (const k of [...remotes.keys()]) if (!roster.has(k)) { remotes.delete(k); if (call && call.peer === k) endCall('Đối phương đã rời thành phố.', false); }
    roster.forEach((m, k) => { const r = remotes.get(k); if (r) { r.name = m.name; r.uid = m.userId; r.style = m.style; r.skin = cleanSkin(m.skin); r.img = cleanImg(m.img); } });
    if (roster.size > prev) lastSend = 0;
    renderOnline();
    // có người mới chưa thấy nhà trên phố -> tải lại danh sách (tối đa 20s một lần)
    if (roster.size > prev && now0() - streetAt > 20000 && [...roster.values()].some(m => m.userId !== Ext.user.userId && !/^guest_/.test(m.userId) && !street.some(r => r.user_id === m.userId))) loadStreet();
  }

  function onPos(p) {
    if (!p || p.sid === sid || !roster.has(p.sid) && !p.uid) return;
    let r = remotes.get(p.sid); const meta = roster.get(p.sid) || {};
    if (!r) { r = { sid: p.sid, uid: p.uid || meta.userId, name: meta.name || '…', x: p.x, y: p.y, vehAng: p.vehAng || 0, level: 0, face: 1, ph: Math.random() * 3, skin: cleanSkin(meta.skin), img: cleanImg(meta.img) }; remotes.set(p.sid, r); }
    if (r.mapId !== p.mapId) { r.x = p.x; r.y = p.y; r.vehAng = p.vehAng || 0; }
    r.mapId = String(p.mapId); r.tx = p.x; r.ty = p.y; r.tAng = p.vehAng || 0;
    r.dir = p.dir; r.mv = p.mv; r.sit = p.sit; r.sleep = p.sleep; r.style = p.style != null ? p.style : r.style;
    r.inCar = p.inCar; r.vehId = p.vehId; r.vehDir = p.vehDir; r.seen = now0();
  }

  /* ------------------------------ Gửi vị trí ------------------------------ */
  let lastSend = 0, lastKey = '';
  function sendPos(now) {
    if (!connected || roster.size < 2) return;
    const s = A.state(); if (!s || !isFinite(s.x) || !isFinite(s.y)) return;
    const k = [Math.round(s.x * 2), Math.round(s.y * 2), s.dir, s.mv, s.sit, s.sleep, s.inCar, Math.round((s.vehAng || 0) * 20), s.vehDir].join('|');
    const changed = k !== lastKey, gap = changed ? 1000 / CFG.posHz : 1000 / CFG.idleHz;
    if (now - lastSend < gap) return; lastSend = now; lastKey = k;
    chan.send({
      type: 'broadcast', event: 'pos', payload: {
        sid, uid: Ext.user.userId, mapId: A.mapId(), x: Math.round(s.x * 10) / 10, y: Math.round(s.y * 10) / 10,
        dir: s.dir, mv: s.mv, sit: s.sit, sleep: s.sleep, inCar: s.inCar, vehId: s.vehId, vehDir: s.vehDir, vehAng: Math.round((s.vehAng || 0) * 100) / 100
      }
    });
  }

  /* ------------------------------ Chat UI ------------------------------ */
  const chatBox = el('div'); chatBox.id = 'hanChat';
  const hcH = el('div', 'hc-h'); const hcT = el('span', null, '💬 Chat'); const hcTg = el('span', null, '—'); hcH.append(hcT, hcTg);
  const logEl = el('div', 'hc-log'); const form = el('form'); const inputEl = el('input'); inputEl.maxLength = 200; inputEl.placeholder = 'Đang kết nối…'; inputEl.disabled = true; inputEl.autocomplete = 'off';
  const sendBtn = el('button', null, '➤'); sendBtn.type = 'submit'; form.append(inputEl, sendBtn); chatBox.append(hcH, logEl, form);
  let unread = 0;
  function setMin(m) { chatBox.classList.toggle('min', m); hcTg.textContent = m ? '＋' : '—'; if (!m) { unread = 0; hcT.textContent = '💬 Chat'; logEl.scrollTop = 1e9; } }
  hcH.onclick = () => setMin(!chatBox.classList.contains('min'));
  setMin(matchMedia('(pointer:coarse)').matches || innerWidth < 700);
  document.body.appendChild(chatBox);

  Ext.guardInput = function (inp) {
    const REL = ['w', 'a', 's', 'd', 'e', 'f', 'q', 'z', 'x', 'c', 'v', 'l', 'h', ' ', 'Shift', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];
    inp.addEventListener('focus', () => { Ext.typing = true; REL.forEach(k => window.dispatchEvent(new KeyboardEvent('keyup', { key: k, code: k.length === 1 ? 'Key' + k.toUpperCase() : k }))); });
    inp.addEventListener('blur', () => { Ext.typing = false; });
    ['keydown', 'keyup', 'keypress'].forEach(ev => inp.addEventListener(ev, e => { e.stopPropagation(); if (ev === 'keydown' && e.key === 'Escape') inp.blur(); }));
  };
  Ext.guardInput(inputEl);

  function addLog(cls, name, text) {
    const d = el('div', cls); if (name) { d.append(el('span', 'n', name + ': ')); } d.append(document.createTextNode(text));
    logEl.appendChild(d); while (logEl.children.length > 60) logEl.firstChild.remove(); logEl.scrollTop = 1e9;
    if (chatBox.classList.contains('min') && cls !== 's') { unread++; hcT.textContent = '💬 ' + unread; }
  }
  const logSys = t => addLog('s', '', t); Ext.logSys = logSys;

  let lastChat = 0;
  form.addEventListener('submit', e => {
    e.preventDefault(); const text = inputEl.value.trim().slice(0, 200); if (!text || !connected) return;
    const t = now0(); if (t - lastChat < 800) return; lastChat = t; inputEl.value = '';
    chan.send({ type: 'broadcast', event: 'chat', payload: { sid, uid: Ext.user.userId, name: Ext.user.name, text, mapId: A.mapId() } });
    addLog('', 'Bạn', text); Ext.say(Ext.user.userId, text, 5000);
    saveChat(text);
  });
  function onChat(p) {
    if (!p || p.sid === sid || typeof p.text !== 'string') return;
    const text = p.text.slice(0, 200), name = String(p.name || '?').slice(0, 24);
    if (!historyDone) liveSeen.add(p.uid + '|' + text);
    addLog('', name, text); Ext.say(p.uid, text, 5000);
  }

  /* ------------------------------ Lịch sử chat (bảng world_chat_messages) ------------------------------ */
  const CHAT_TABLE = 'world_chat_messages';
  let chatCol = CFG.chatTextColumn, historyDone = false, historyTries = 0, saveWarned = false;
  const liveSeen = new Set();                 // tin đến trong lúc đang tải lịch sử -> không hiện 2 lần
  async function loadHistory() {
    try {
      const rows = (await restTable(CHAT_TABLE, '?order=created_at.desc&limit=30')) || [];
      const frag = document.createDocumentFragment();
      rows.reverse().forEach(r => {
        const col = [chatCol, 'message', 'text', 'content'].find(k => typeof r[k] === 'string'); if (!col) return;
        chatCol = col; const text = r[col].slice(0, 200); if (liveSeen.has(r.user_id + '|' + text)) return;
        const d = el('div'); const name = r.user_id === Ext.user.userId ? 'Bạn' : String(r.display_name || '?').slice(0, 24);
        d.append(el('span', 'n', name + ': '), document.createTextNode(text)); frag.appendChild(d);
      });
      logEl.insertBefore(frag, logEl.firstChild); logEl.scrollTop = 1e9;   // tin cũ nằm trên cùng
      historyDone = true; liveSeen.clear();
    } catch (e) {
      console.warn('[HanChat] tải lịch sử lỗi:', e.message);
      if (++historyTries === 1) logSys('Chưa tải được lịch sử chat: ' + e.message.slice(0, 120));
      if (historyTries < 6) setTimeout(loadHistory, 5000 * historyTries);
    }
  }
  async function saveChat(text) {
    const u = Ext.user;
    for (const col of [...new Set([chatCol, 'message', 'text', 'content'])]) {
      try {
        await restTable(CHAT_TABLE, '', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ user_id: u.userId, display_name: u.name, [col]: text }) });
        chatCol = col; return;
      } catch (e) {
        if (/PGRST204/.test(e.message)) continue;          // sai tên cột -> thử tên khác
        console.warn('[HanChat] lưu lỗi:', e.message); break;
      }
    }
    if (!saveWarned) { saveWarned = true; logSys('Tin nhắn đã gửi nhưng chưa lưu được vào lịch sử (xem Console).'); }
  }
  function onWave(p) {
    if (!p || p.sid === sid) return; if (p.to && p.to !== sid) return;
    Ext.say(p.uid, '👋', 3000); if (p.to) logSys(String(p.name || '?').slice(0, 24) + ' vẫy tay với bạn 👋');
  }
  // Đang ngồi trong xe, hoặc đứng cạnh xe đỗ cùng bản đồ -> nhường phím T cho module xe (mở cốp)
  function inOrNearCar() {
    const d = window.HAN_DRIVE; if (!d) return false; if (d.inCar) return true;
    const v = d.v, E = typeof ENGINE !== 'undefined' ? ENGINE : null;
    return !!(v && E && E.p && E.m && v.map == E.m.id && Math.hypot(v.x - E.p.x, v.y - E.p.y) <= 92);
  }
  window.addEventListener('keydown', e => {
    if (Ext.typing || e.ctrlKey || e.metaKey || e.altKey) return;
    const tg = e.target && e.target.tagName; if (tg === 'INPUT' || tg === 'TEXTAREA' || tg === 'SELECT') return;
    if (e.key === 'Enter' || ((e.key === 't' || e.key === 'T') && !inOrNearCar())) { if (inputEl.disabled) return; e.preventDefault(); setMin(false); inputEl.focus(); }
  });

  /* ------------------------------ Online badge + danh sách ------------------------------ */
  Ext.addCtlButton = function (id, label, title, fn) {
    const host = $('#ctl'); if (!host) return null; let b = document.getElementById(id);
    if (!b) { b = el('button'); b.id = id; const mb = $('#mb'); host.insertBefore(b, mb || null); }
    b.textContent = label; b.title = title || ''; b.onclick = fn; return b;
  };
  const onlineBtn = Ext.addCtlButton('hanOnline', '👥 Online: 1', 'Người đang trong thành phố', () => toggleOnline());
  const onlinePanel = el('div'); onlinePanel.id = 'hanOnlinePanel'; onlinePanel.style.display = 'none'; document.body.appendChild(onlinePanel);
  function toggleOnline() { onlinePanel.style.display = onlinePanel.style.display === 'none' ? 'flex' : 'none'; renderOnline(); }
  function renderOnline() {
    if (onlineBtn) onlineBtn.textContent = '👥 Online: ' + Math.max(1, roster.size);
    if (onlinePanel.style.display === 'none') return; onlinePanel.replaceChildren();
    roster.forEach((m, k) => {
      const row = el('div', 'row'); const me = k === sid;
      row.append(el('span', null, (m.name || '?') + (me ? ' (bạn)' : '') + ' · ' + (m.mapId || '')));
      if (!me) {
        const b1 = el('button', null, '🎙️'); b1.onclick = () => startCall(k);
        const b2 = el('button', 'g', '💬'); b2.onclick = () => { setMin(false); inputEl.value = '@' + m.name + ' '; inputEl.focus(); };
        const b3 = el('button', 'g', '👋'); b3.onclick = () => wave(k);
        const b4 = el('button', 'g', '🏠'); b4.title = 'Thăm nhà'; b4.onclick = () => visitHome(m.userId, m.name);
        row.append(b1, b2, b3, b4);
      }
      onlinePanel.appendChild(row);
    });
  }
  function wave(toSid) { if (!connected) return; chan.send({ type: 'broadcast', event: 'wave', payload: { sid, uid: Ext.user.userId, name: Ext.user.name, to: toSid } }); Ext.say(Ext.user.userId, '👋', 3000); }

  /* ------------------------------ Menu bấm vào người chơi ------------------------------ */
  let menuEl = null;
  function closeMenu() { if (menuEl) { menuEl.remove(); menuEl = null; } }
  function openMenu(r, cx, cy) {
    closeMenu(); const m = menuEl = el('div', 'han-menu'); m.appendChild(el('b', null, r.name));
    const b1 = el('button', null, '🎙️ Gọi Mic nói chuyện'); b1.onclick = () => { closeMenu(); startCall(r.sid); };
    const b2 = el('button', null, '💬 Nhắn tin'); b2.onclick = () => { closeMenu(); setMin(false); inputEl.value = '@' + r.name + ' '; inputEl.focus(); };
    const b3 = el('button', null, '👋 Vẫy tay'); b3.onclick = () => { closeMenu(); wave(r.sid); };
    const b5 = el('button', null, '💛 Thả tim'); b5.onclick = () => { closeMenu(); Ext.doEmote(1); };
    const b6 = el('button', null, '🏠 Thăm nhà'); b6.onclick = () => { closeMenu(); visitHome(r.uid, r.name); };
    const b4 = el('button', 'x', 'Đóng'); b4.onclick = closeMenu; m.append(b1, b2, b3, b5, b6, b4); document.body.appendChild(m);
    const w = m.offsetWidth, h = m.offsetHeight; m.style.left = clamp(cx - w / 2, 6, innerWidth - w - 6) + 'px'; m.style.top = clamp(cy - h - 10, 6, innerHeight - h - 6) + 'px';
  }
  if (cv) cv.addEventListener('pointerdown', e => {
    const rect = cv.getBoundingClientRect(), px = e.clientX - rect.left, py = e.clientY - rect.top; let best = null, bd = 1e9;
    remotes.forEach(r => { if (!r._vis) return; const dx = px - r._sx, dy = py - (r._sy - 22 * r._s); const hw = 20 * r._s + 10, hh = 34 * r._s + 10; if (Math.abs(dx) < hw && Math.abs(dy) < hh) { const d = dx * dx + dy * dy; if (d < bd) { bd = d; best = r; } } });
    if (best) openMenu(best, e.clientX, e.clientY); else closeMenu();
  }, true);

  /* ------------------------------ WebRTC Mic ------------------------------ */
  const bars = el('div', 'han-bars'); document.body.appendChild(bars);
  let call = null, actx = null; const invites = new Map();
  Ext.callState = () => call;

  function micError(e) {
    if (!window.isSecureContext) return 'Cần mở bằng HTTPS (hoặc localhost) mới dùng được micro.';
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return 'Trình duyệt này không hỗ trợ micro.';
    switch (e && e.name) {
      case 'NotAllowedError': case 'SecurityError': return 'Bạn đã từ chối quyền micro. Hãy cho phép micro trong cài đặt trình duyệt rồi thử lại.';
      case 'NotFoundError': return 'Không tìm thấy micro trên thiết bị.';
      case 'NotReadableError': return 'Micro đang được ứng dụng khác sử dụng.';
      default: return 'Không mở được micro: ' + ((e && e.message) || 'lỗi không rõ');
    }
  }
  async function getMic() {
    if (!window.isSecureContext || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw Object.assign(new Error('x'), { name: 'Insecure' });
    return navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }, video: false });
  }
  function audioCtx() { if (!actx) actx = new (window.AudioContext || window.webkitAudioContext)(); if (actx.state === 'suspended') actx.resume(); return actx; }
  function mkAnalyser(stream) { const a = audioCtx(), src = a.createMediaStreamSource(stream), an = a.createAnalyser(); an.fftSize = 512; src.connect(an); return { an, buf: new Uint8Array(an.fftSize) }; }
  function level(o) { if (!o) return 0; o.an.getByteTimeDomainData(o.buf); let s = 0; for (let i = 0; i < o.buf.length; i++) { const v = (o.buf[i] - 128) / 128; s += v * v; } return Math.min(1, Math.sqrt(s / o.buf.length) * 4); }
  function sig(to, type, data) { if (connected) chan.send({ type: 'broadcast', event: 'rtc', payload: { to, from: sid, uid: Ext.user.userId, name: Ext.user.name, type, data } }); }

  async function startCall(toSid) {
    if (!connected) return logSys('Chưa kết nối online.'); if (call) return logSys('Bạn đang trong một cuộc gọi.');
    const m = roster.get(toSid); if (!m) return;
    let stream; try { stream = await getMic(); } catch (e) { return toast(micError(e)); }
    call = { peer: toSid, uid: m.userId, name: m.name, local: stream, muted: false, state: 'calling', caller: true, lA: mkAnalyser(stream), ice: [] };
    sig(toSid, 'invite'); renderCallBar(); call.timer = setTimeout(() => { if (call && call.state === 'calling') endCall('Không ai trả lời.', true); }, 30000);
  }
  function toast(t) { const p = el('div', 'han-pill', t); bars.appendChild(p); setTimeout(() => p.remove(), 4500); }

  function showInvite(p) {
    const old = invites.get(p.from); if (old) old.remove();
    const pill = el('div', 'han-pill'); pill.append(el('span', null, '🎙️ ' + String(p.name || '?').slice(0, 24) + ' muốn nói chuyện qua Mic'));
    const ok = el('button', null, '✅ Nghe'), no = el('button', 'x', '✕ Từ chối');
    const done = () => { pill.remove(); invites.delete(p.from); clearTimeout(t); };
    ok.onclick = async () => {
      done(); if (call) return sig(p.from, 'busy');
      let stream; try { stream = await getMic(); } catch (e) { sig(p.from, 'decline', 'mic'); return toast(micError(e)); }
      call = { peer: p.from, uid: p.uid, name: p.name, local: stream, muted: false, state: 'connecting', caller: false, lA: mkAnalyser(stream), ice: [] };
      sig(p.from, 'accept'); renderCallBar();
    };
    no.onclick = () => { done(); sig(p.from, 'decline'); };
    const t = setTimeout(done, 30000); pill.append(ok, no); bars.appendChild(pill); invites.set(p.from, pill);
  }

  function makePC() {
    const pc = call.pc = new RTCPeerConnection({ iceServers: CFG.iceServers });
    call.local.getTracks().forEach(t => pc.addTrack(t, call.local));
    pc.onicecandidate = e => { if (e.candidate) sig(call.peer, 'ice', e.candidate.toJSON()); };
    pc.ontrack = e => {
      const a = call.audio = call.audio || new Audio(); a.autoplay = true; a.srcObject = e.streams[0]; a.play().catch(() => { });
      call.rA = mkAnalyser(e.streams[0]);
    };
    pc.onconnectionstatechange = () => {
      const s = pc.connectionState;
      if (s === 'connected') { call.state = 'live'; renderCallBar(); }
      else if (s === 'failed' || s === 'closed') endCall('Mất kết nối mic.', true);
      else if (s === 'disconnected') { clearTimeout(call.dc); call.dc = setTimeout(() => { if (call && pc.connectionState === 'disconnected') endCall('Mất kết nối mic.', true); }, 5000); }
    };
    return pc;
  }

  async function onRtc(p) {
    if (!p || p.to !== sid) return;
    try {
      switch (p.type) {
        case 'invite': if (call) return sig(p.from, 'busy'); showInvite(p); break;
        case 'busy': if (call && call.peer === p.from) endCall('Đối phương đang bận.', false); break;
        case 'decline': if (call && call.peer === p.from) endCall(p.data === 'mic' ? 'Đối phương không mở được micro.' : 'Đối phương đã từ chối.', false); break;
        case 'accept': if (call && call.peer === p.from && call.caller) {
          clearTimeout(call.timer); call.state = 'connecting'; renderCallBar(); const pc = makePC();
          const off = await pc.createOffer(); await pc.setLocalDescription(off); sig(p.from, 'offer', pc.localDescription.toJSON ? pc.localDescription.toJSON() : off);
        } break;
        case 'offer': if (call && call.peer === p.from) {
          const pc = call.pc || makePC(); await pc.setRemoteDescription(p.data); await flushIce();
          const ans = await pc.createAnswer(); await pc.setLocalDescription(ans); sig(p.from, 'answer', pc.localDescription.toJSON ? pc.localDescription.toJSON() : ans);
        } break;
        case 'answer': if (call && call.peer === p.from && call.pc) { await call.pc.setRemoteDescription(p.data); await flushIce(); } break;
        case 'ice': if (call && call.peer === p.from) { if (call.pc && call.pc.remoteDescription) await call.pc.addIceCandidate(p.data); else call.ice.push(p.data); } break;
        case 'hangup': if (call && call.peer === p.from) endCall('Đối phương đã tắt cuộc gọi.', false); break;
      }
    } catch (e) { console.warn('[rtc]', e); endCall('Lỗi kết nối mic.', true); }
  }
  async function flushIce() { while (call && call.ice.length) await call.pc.addIceCandidate(call.ice.shift()).catch(() => { }); }

  function endCall(msg, notify) {
    if (!call) return; const c = call; call = null; clearTimeout(c.timer); clearTimeout(c.dc);
    if (notify !== false) sig(c.peer, 'hangup');
    try { c.pc && c.pc.close(); } catch (_) { } c.local.getTracks().forEach(t => t.stop());
    if (c.audio) { c.audio.srcObject = null; } renderCallBar(); if (msg) toast(msg);
  }
  Ext.endCall = endCall;

  let callPill = null;
  function renderCallBar() {
    if (callPill) { callPill.remove(); callPill = null; } if (!call) return;
    const p = callPill = el('div', 'han-pill');
    p.append(el('span', null, (call.state === 'live' ? '🔊 Đang nói chuyện với ' : call.state === 'calling' ? '📞 Đang gọi ' : '⏳ Đang kết nối với ') + call.name));
    const mic = el('button', null, call.muted ? '🔇' : '🎙️'); mic.title = 'Bật/Tắt mic';
    mic.onclick = () => { call.muted = !call.muted; call.local.getAudioTracks().forEach(t => t.enabled = !call.muted); mic.textContent = call.muted ? '🔇' : '🎙️'; };
    const end = el('button', 'red', '📞'); end.title = 'Tắt cuộc gọi'; end.onclick = () => endCall('Đã tắt cuộc gọi.', true);
    p.append(mic, end); bars.prepend(p);
  }

  /* ------------------------------ Hành động / biểu cảm ------------------------------ */
  const EMOTES = [['👋', 'Vẫy tay'], ['💛', 'Thả tim'], ['😊', 'Cười vui'], ['📖', 'Tập trung'], ['😪', 'Buồn ngủ'], ['🙌', 'Cổ vũ'], ['☕', 'Giải lao'], ['💃', 'Nhảy múa'], ['😂', 'Haha'], ['😭', 'Khóc']];
  const emotes = new Map(); let lastEmote = 0;     // uid -> {i, born, until}
  Ext.emotes = EMOTES;
  function setEmote(uid, idx) { const e = EMOTES[idx]; if (e) emotes.set(uid, { i: e[0], born: now0(), until: now0() + 3400 }); }
  Ext.doEmote = function (idx) {
    if (!connected || !(idx >= 0 && idx < EMOTES.length)) return; const t = now0(); if (t - lastEmote < 1200) return; lastEmote = t;
    setEmote(Ext.user.userId, idx); chan.send({ type: 'broadcast', event: 'emote', payload: { sid, uid: Ext.user.userId, e: idx } });
  };
  function drawEmote(c, uid, x, y, t) {
    const e = emotes.get(uid); if (!e) return; if (e.until <= t) { emotes.delete(uid); return; }
    const a = Math.min(1, (e.until - t) / 500, (t - e.born) / 150 + .2), rise = Math.min(1, (t - e.born) / 600) * 14;
    c.save(); c.globalAlpha = a; c.font = '26px system-ui,"Apple Color Emoji","Segoe UI Emoji",sans-serif'; c.textAlign = 'center';
    c.translate(x, y - rise); if (e.i === '💃') c.rotate(Math.sin(t / 90) * .35); c.fillText(e.i, 0, 0); c.restore();
  }
  function onEmote(p) { if (!p || p.sid === sid) return; const r = remotes.get(p.sid); if (r && r._lastEm && now0() - r._lastEm < 900) return; if (r) r._lastEm = now0(); setEmote(p.uid, p.e | 0); }
  const actPanel = el('div'); actPanel.id = 'hanActPanel'; actPanel.className = 'han-menu'; actPanel.style.cssText = 'display:none;top:54px;right:10px;z-index:95;flex-direction:row;flex-wrap:wrap;max-width:260px;justify-content:center';
  EMOTES.forEach((e, i) => { const b = el('button', null, e[0]); b.title = e[1]; b.style.fontSize = '20px'; b.onclick = () => Ext.doEmote(i); actPanel.appendChild(b); });
  document.body.appendChild(actPanel);
  // Né #ctl và #dailyPanel: ưu tiên nằm bên trái bảng Nhiệm vụ, hết chỗ thì xuống dưới nó
  function placeActPanel() {
    if (actPanel.style.display === 'none') return;
    const ctl = document.getElementById('ctl'), dq = document.getElementById('dailyPanel');
    let top = Math.max(54, ctl ? Math.ceil(ctl.getBoundingClientRect().bottom) + 8 : 0), right = 10;
    actPanel.style.top = top + 'px'; actPanel.style.right = right + 'px';
    const r = dq && dq.getBoundingClientRect();
    if (r && r.width) {
      if (r.left - 8 - actPanel.offsetWidth >= 8) right = Math.ceil(window.innerWidth - r.left) + 8;
      else top = Math.max(top, Math.ceil(r.bottom) + 8);
    }
    top = Math.max(8, Math.min(top, window.innerHeight - actPanel.offsetHeight - 8));
    actPanel.style.top = top + 'px'; actPanel.style.right = right + 'px';
  }
  window.addEventListener('resize', placeActPanel);
  window.addEventListener('keydown', e => { if (e.key === 'Escape') actPanel.style.display = 'none'; });
  Ext.addCtlButton('hanActBtn', '🎭 Hành động', 'Biểu cảm / hành động', () => { actPanel.style.display = actPanel.style.display === 'none' ? 'flex' : 'none'; placeActPanel(); });

  /* ------------------------------ Skin cho CHÍNH MÌNH: hook hàm chibi() của game ------------------------------ */
  let selfFace = 'right';
  function hookSelfSkin() {
    if (!CFG.selfSkin || window.__hanChibiHooked || typeof chibi !== 'function') return; window.__hanChibiHooked = 1;
    const orig = chibi;
    window.chibi = function (g, X, Y, c, t) {
      if (c && c.isPl) {
        if (window.HAN_DRIVE && window.HAN_DRIVE.inCar) return;   // đang ngồi trong xe (ô tô / xe máy): ẩn hẳn skin đi bộ, không vẽ đè giữa thân xe
        const sk = Ext.user && Ext.user.skin, Rr = skinR();
        if (c.dir === 2) selfFace = 'left'; else if (c.dir === 3) selfFace = 'right';
        const dn = Ext.user ? danceOff(Ext.user.userId, performance.now()) : null;
        if (sk && Rr && typeof Rr.draw === 'function' && !badSkin.has(sk) && !c.sleep) {
          const k = CFG.skinSpriteH / 64, wk = walkOff(t, c.mv && !c.sit);
          g.save(); g.fillStyle = 'rgba(0,0,0,.25)'; g.beginPath(); g.ellipse(X, Y + 1, 13 * k, 5 * k, 0, 0, 7); g.fill();   // bóng chạm đất
          g.translate(X, Y + (c.sit ? 2.5 * k : 0) + (dn ? dn.dy : 0) + wk.dy); g.rotate((dn ? dn.rot : 0) + wk.rot); g.scale(k, k); g.imageSmoothingEnabled = false;
          try { Rr.draw(g, 0, CFG.skinFootY, sk, { frame: Math.floor(t * 60), pose: c.sit ? 'sit' : (c.mv ? 'walk' : 'idle'), direction: selfFace, showTitle: true }); g.restore(); return; }
          catch (_) { badSkin.add(sk); g.restore(); }
        }
        // không có / không vẽ được skin pixel -> skin ảnh tải lên (cùng cỡ với cái người khác thấy)
        const url = Ext.user && Ext.user.img, im = url && !c.sleep ? skinImage(url) : null;
        if (im) {
          const h = CFG.skinSpriteH * CFG.spriteScale;
          g.save(); g.imageSmoothingEnabled = false; g.translate(X, Y + (dn ? dn.dy : 0)); if (dn) g.rotate(dn.rot); g.scale(selfFace === 'left' ? -1 : 1, 1);
          try { g.drawImage(im, -h / 2, -h, h, h); return; }
          catch (_) { } finally { g.restore(); }
        }
        if (dn) { g.save(); g.translate(X, Y + dn.dy); g.rotate(dn.rot); g.translate(-X, -Y); try { return orig.apply(this, arguments); } finally { g.restore(); } }
      }
      return orig.apply(this, arguments);
    };
  }
  hookSelfSkin();
  Ext.on('user', hookSelfSkin);                 // chibi() nạp muộn thì móc lại

  // nút Ngồi / Đứng dậy (cùng luật với phím [E] ngoài trời của game)
  (function () {
    const b = el('button', null, '🪑'); b.title = 'Ngồi / Đứng dậy'; b.style.fontSize = '20px';
    b.onclick = () => {
      try { const E = ENGINE, p = E.p; if (p.sit) E.use(); else if (E.m && E.m.d && E.m.d.out && !p.mv && !E.tg()) p.sit = 1; else Ext.logSys && Ext.logSys('Lại gần ghế/giường rồi bấm [E] để ngồi nhé.'); } catch (_) { }
    };
    actPanel.appendChild(b);
  })();

  /* ------------------------------ Cloud Save + Thăm nhà (bảng user_world_save) ------------------------------ */
  const SAVE = [['build_data', 'han_build'], ['vehicle_data', 'han_vehicle_v1'], ['civic_data', 'han_civic_v2']];
  const KEYS = SAVE.map(x => x[1]);
  const META = 'han_cloud_meta_v1', VISIT_BK = 'han_visit_backup_v1', VISIT_SS = 'han_visit_v1';
  const rawSet = Storage.prototype.setItem, rawRemove = Storage.prototype.removeItem;
  const get = k => localStorage.getItem(k);
  const put = (k, v) => v == null ? rawRemove.call(localStorage, k) : rawSet.call(localStorage, k, v);   // ghi thẳng, không qua hook
  const parse = s => { try { return JSON.parse(s); } catch (_) { return null; } };
  const localRaw = () => JSON.stringify(KEYS.map(get));
  const toCol = raw => { if (raw == null) return null; const v = parse(raw); return v === null || typeof v === 'string' ? raw : v; };
  const fromCol = v => typeof v === 'string' ? v : JSON.stringify(v);
  // so sánh không phụ thuộc thứ tự khóa (jsonb của Postgres tự sắp lại khóa)
  const canon = v => Array.isArray(v) ? '[' + v.map(canon) + ']' : v && typeof v === 'object' ? '{' + Object.keys(v).sort().map(k => JSON.stringify(k) + ':' + canon(v[k])) + '}' : JSON.stringify(v);
  const same = (a, b) => a === b || (a != null && b != null && canon(toCol(a)) === canon(toCol(b)));

  let meta = parse(get(META)) || {};               // { owner, at: updated_at lần đồng bộ cuối, dirty }
  const saveMeta = () => { try { put(META, JSON.stringify(meta)); } catch (_) { } };
  let visit = parse(sessionStorage.getItem(VISIT_SS));
  let cloudReady = false, cloudLoading = false, frozen = false, saving = null, debT = 0, maxT = 0, retryT = 0;

  // Đang thăm mà đóng tab / tải lại mất phiên -> trả nhà của mình về
  const leftover = parse(get(VISIT_BK));
  if (leftover && !visit) { put('han_build', leftover.build); put(VISIT_BK, null); frozen = true; location.reload(); }
  else if (!leftover && visit) { sessionStorage.removeItem(VISIT_SS); visit = null; }

  // Hook nhẹ: chỉ để ý 3 key của game. Đang thăm nhà / sắp tải lại -> chặn ghi
  Storage.prototype.setItem = function (k, v) {
    if (this !== localStorage || !KEYS.includes(String(k))) return rawSet.call(this, k, v);
    if (frozen || visit) return;
    const changed = this.getItem(k) !== String(v); rawSet.call(this, k, v); if (changed) markDirty();
  };
  Storage.prototype.removeItem = function (k) {
    if (this !== localStorage || !KEYS.includes(String(k))) return rawRemove.call(this, k);
    if (frozen || visit) return;
    const had = this.getItem(k) != null; rawRemove.call(this, k); if (had) markDirty();
  };
  function markDirty() {
    if (!meta.dirty) { meta.dirty = true; saveMeta(); }
    if (!cloudReady) return;
    clearTimeout(debT); debT = setTimeout(push, 2500);      // debounce 2.5s
    if (!maxT) maxT = setTimeout(push, 10000);              // thay đổi liên tục thì tối đa 10s vẫn lưu
  }

  async function restTable(table, query, opt) {
    const u = Ext.user;
    if (!u || !u.supabaseUrl || !u.supabaseAnonKey) throw new Error('Chưa có cấu hình Supabase');
    const o = Object.assign({ cache: 'no-store' }, opt);
    const tok = u.supabaseJwt || u.supabaseAnonKey;
    o.headers = Object.assign({ apikey: u.supabaseAnonKey, Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' }, o.headers);
    const r = await fetch(u.supabaseUrl.replace(/\/+$/, '') + '/rest/v1/' + table + (query || ''), o);
    if (!r.ok) {
      const txt = (await r.text().catch(() => '')).slice(0, 260);
      const err = new Error(table + ' ' + r.status + ' ' + txt);
      err.status = r.status; err.body = txt;
      throw err;
    }
    const body = await r.text(); return body ? JSON.parse(body) : null;    // return=minimal -> thân rỗng
  }
  const _rpcSig = {};
  async function callRpc(fn, variants) {
    const list = Array.isArray(variants) ? variants : [variants || {}];
    const pref = _rpcSig[fn] | 0;
    const order = list.map((_, i) => i);
    if (pref > 0 && pref < list.length) { order.splice(pref, 1); order.unshift(pref); }
    let lastErr = null;
    for (let k = 0; k < order.length; k++) {
      const idx = order[k];
      try {
        const res = await restTable('rpc/' + fn, '', { method: 'POST', body: JSON.stringify(list[idx] || {}) });
        _rpcSig[fn] = idx;
        return res;
      } catch (e) {
        lastErr = e;
        if (e.status === 404 && /PGRST202/i.test(e.body || '') && k + 1 < order.length) continue;
        throw e;
      }
    }
    throw lastErr || new Error('RPC ' + fn + ' thất bại');
  }
  Ext.isGuest = () => !Ext.user || !Ext.user.userId || /^guest_/i.test(Ext.user.userId) || !Ext.user.supabaseUrl || !Ext.user.supabaseAnonKey;
  Ext.isVisiting = () => !!visit;
  Ext.isCloudReady = () => cloudReady;
  Ext.restTable = restTable;
  Ext.rpc = callRpc;
  const rest = (query, opt) => restTable('user_world_save', query, opt);
  const fetchSave = async (userId, cols) => (await rest('?user_id=eq.' + encodeURIComponent(userId) + '&select=' + cols))[0] || null;

  const badge = el('div'); badge.style.cssText = 'position:fixed;top:8px;right:8px;z-index:95;pointer-events:none;background:rgba(15,20,35,.8);color:#fff;border-radius:10px;padding:4px 9px;font:600 12px system-ui,sans-serif;opacity:0;transition:opacity .25s';
  document.body.appendChild(badge); let badgeT = 0;
  function showBadge(t) { badge.textContent = t; badge.style.opacity = '1'; clearTimeout(badgeT); badgeT = setTimeout(() => { badge.style.opacity = '0'; }, 1500); }

  function push() {
    clearTimeout(debT); clearTimeout(maxT); clearTimeout(retryT); debT = maxT = 0;
    if (!cloudReady || visit || frozen) return Promise.resolve(false);
    if (saving) return saving.then(() => meta.dirty ? push() : true);
    saving = (async () => {
      try {
        const sent = localRaw(), u = Ext.user, row = { user_id: u.userId, display_name: u.name, updated_at: new Date().toISOString() };
        SAVE.forEach(([col, k]) => { row[col] = toCol(get(k)); });
        const body = JSON.stringify(row);
        const res = await rest('?on_conflict=user_id&select=updated_at', { method: 'POST', body, keepalive: body.length < 20000, headers: { Prefer: 'resolution=merge-duplicates,return=representation' } });
        meta = { owner: u.userId, at: res[0] && res[0].updated_at, dirty: localRaw() !== sent }; saveMeta();
        showBadge('☁️ Đã lưu'); return true;
      } catch (e) { console.warn('[HanCloud] lưu lỗi:', e.message); retryT = setTimeout(push, 15000); return false; }
      finally { saving = null; }
    })();
    return saving;
  }

  // Cho game đọc lại dữ liệu vừa nạp. Có CFG.reloadSave thì dùng, không thì tải lại iframe
  function refreshGame() {
    if (typeof CFG.reloadSave === 'function') { CFG.reloadSave(); cloudReady = true; return; }
    frozen = true; location.reload();               // chặn game ghi đè bằng dữ liệu cũ đang nằm trong RAM
  }

  /* ------------------------------ Phân lô đất + nhà hàng xóm ------------------------------ */
  let street = [], streetAt = 0, streetBusy = false, streetTimer = 0, myPlot = null, plotSent = null, applyTimer = 0, plotWarned = false;
  const validPlot = n => Number.isInteger(n) && n >= 1 && n <= CFG.plotCount;
  const fetchPlots = () => rest('?select=user_id,display_name,plot_id,is_public,build_data&plot_id=not.is.null&order=plot_id.asc');
  function applyStreet(tries) {
    clearTimeout(applyTimer);
    const H = window.HAN_HOUSE;
    if (!H || typeof H.setNeighbors !== 'function') { if ((tries || 0) < 30) applyTimer = setTimeout(() => applyStreet((tries || 0) + 1), 1000); return; }   // module nhà nạp sau
    try { if (myPlot && myPlot !== plotSent && typeof H.setMyPlot === 'function') { H.setMyPlot(myPlot); plotSent = myPlot; } } catch (e) { console.warn('[HanStreet] setMyPlot lỗi:', e); }
    try { H.setNeighbors(street.filter(r => r.user_id !== Ext.user.userId && r.is_public !== false)); } catch (e) { console.warn('[HanStreet] setNeighbors lỗi:', e); }
  }
  async function claimPlot() {
    const u = Ext.user;
    for (let i = 0; i < 5; i++) {
      const mine = await fetchSave(u.userId, 'user_id,plot_id');
      const others = street.filter(r => r.user_id !== u.userId), cur = mine && mine.plot_id;
      // trùng lô (2 người nhận cùng lúc) -> người có user_id lớn hơn chuyển đi
      if (validPlot(cur) && !others.some(r => r.plot_id === cur && String(r.user_id) < u.userId)) return cur;
      const used = new Set(others.map(r => r.plot_id)); let n = 1; while (used.has(n)) n++;
      if (n > CFG.plotCount) return null;
      try {
        if (mine) await rest('?user_id=eq.' + encodeURIComponent(u.userId), { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ plot_id: n }) });
        else await rest('?on_conflict=user_id', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify({ user_id: u.userId, display_name: u.name, plot_id: n }) });
      } catch (e) { if (!/ 409 /.test(e.message)) throw e; }        // lô vừa bị người khác lấy
      street = (await fetchPlots()) || [];
    }
    return null;
  }
  async function loadStreet() {
    const u = Ext.user;
    if (streetBusy || frozen || !u || !u.supabaseUrl || !u.supabaseAnonKey) return;
    streetBusy = true; clearTimeout(streetTimer); let wait = 120000;
    try {
      street = (await fetchPlots()) || []; streetAt = now0();
      applyStreet();                                        // hiện hàng xóm trước, cấp lô lỗi cũng không mất
      if (!/^guest_/.test(u.userId)) {                      // khách chỉ xem, không chiếm lô
        myPlot = await claimPlot();
        if (!myPlot && !plotWarned) { plotWarned = true; logSys('Chưa cấp được lô đất (phố đã đủ ' + CFG.plotCount + ' lô hoặc Supabase chặn ghi).'); }
        applyStreet();
      }
    } catch (e) { console.warn('[HanStreet] lỗi, thử lại sau 15s:', e.message); wait = 15000; }
    finally { streetBusy = false; streetTimer = setTimeout(loadStreet, wait); }
  }

  async function cloudLoad() {
    const u = Ext.user;
    if (frozen || !u || !u.supabaseUrl || !u.supabaseAnonKey) return;
    if (visit || /^guest_/.test(u.userId)) { if (!streetAt) loadStreet(); return; }
    if (cloudReady || cloudLoading) return;
    cloudLoading = true;
    try {
      let row = await fetchSave(u.userId, '*');
      if (row && SAVE.every(([col]) => row[col] == null)) row = null;   // dòng chỉ mới có lô đất = chưa có bản lưu
      const other = !!meta.owner && meta.owner !== u.userId, hasLocal = KEYS.some(k => get(k) != null);
      if (other) put('han_save_backup:' + meta.owner, localRaw());        // máy dùng chung: cất riêng đồ của tài khoản trước
      if (row && !other && hasLocal && meta.at && meta.at === row.updated_at) {
        cloudReady = true; if (meta.dirty) push();                        // server chưa đổi từ lần trước -> bản trên máy là mới nhất
      } else if (row) {
        let diff = false;
        SAVE.forEach(([col, k]) => {
          if (row[col] == null) { if (other && get(k) != null) { put(k, null); diff = true; } return; }
          const next = fromCol(row[col]); if (!same(get(k), next)) { put(k, next); diff = true; }
        });
        meta = { owner: u.userId, at: row.updated_at, dirty: false }; saveMeta();
        if (diff) refreshGame(); else cloudReady = true;
      } else if (other) {                                                 // tài khoản mới trên máy người khác -> bắt đầu trắng
        KEYS.forEach(k => put(k, null)); meta = { owner: u.userId, dirty: false }; saveMeta();
        if (hasLocal) refreshGame(); else cloudReady = true;
      } else {                                                            // chưa có bản lưu -> đẩy bản trên máy lên
        meta.owner = u.userId; saveMeta(); cloudReady = true; if (hasLocal) push();
      }
    } catch (e) { console.warn('[HanCloud] tải lỗi, thử lại sau 15s:', e.message); setTimeout(cloudLoad, 15000); }   // chưa tải được thì KHÔNG đẩy lên
    finally {
      cloudLoading = false;
      if (cloudReady && !frozen && !visit) Ext.emit('cloudReady', u);
      if (!streetAt) loadStreet();
    }     // chạy riêng, bản lưu lỗi vẫn thấy phố
  }

  async function visitHome(userId, name) {
    if (visit) return toast('Hãy về nhà mình trước đã.');
    if (!cloudReady) return toast('Đám mây chưa sẵn sàng, thử lại sau vài giây.');
    if (!userId || userId === Ext.user.userId) return;
    try {
      if (meta.dirty && !(await push())) return toast('Chưa lưu được nhà của bạn nên chưa thể đi thăm.');
      const row = await fetchSave(userId, 'build_data');
      if (!row || row.build_data == null) return toast(name + ' chưa có bản lưu nhà.');
      endCall(null, true);
      put(VISIT_BK, JSON.stringify({ build: get('han_build') }));       // cất nhà mình TRƯỚC khi ghi nhà bạn
      sessionStorage.setItem(VISIT_SS, JSON.stringify({ uid: userId, name }));
      frozen = true; put('han_build', fromCol(row.build_data)); location.reload();
    } catch (e) { console.warn('[HanCloud] thăm nhà lỗi:', e.message); toast('Không tải được nhà, thử lại nhé.'); }
  }
  function goHome() {
    const bk = parse(get(VISIT_BK)); frozen = true;
    if (bk) put('han_build', bk.build);
    put(VISIT_BK, null); sessionStorage.removeItem(VISIT_SS); location.reload();
  }
  if (visit) {
    const pill = el('div', 'han-pill'); pill.append(el('span', null, '🏠 Đang thăm nhà của ' + visit.name + ' (chỉ xem)'));
    const back = el('button', null, '← Về nhà mình'); back.onclick = goHome; pill.append(back); bars.prepend(pill);
    // tự về khi rời khu nhà: chỉ chạy nếu khai báo HAN_EXT_CONFIG.isInHomeArea()
    if (typeof CFG.isInHomeArea === 'function') { let inside = false; const iv = setInterval(() => { const now = !!CFG.isInHomeArea(); if (now) inside = true; else if (inside) { clearInterval(iv); goHome(); } }, 1000); }
  }

  window.addEventListener('pagehide', () => { if (meta.dirty) push(); });
  Ext.cloud = { load: cloudLoad, push, visit: visitHome, home: goHome };
  Ext.on('user', cloudLoad);

  /* ------------------------------ Vẽ + vòng lặp ------------------------------ */
  let lastT = now0(), hadDraw = false, lvT = 0, hideT = 0, metaT = 0;
  function angLerp(a, b, k) { let d = ((b - a + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI; return a + d * k; }

  Ext.drawProviders.push(() => {            // bong bóng + sóng âm trên đầu CHÍNH MÌNH
    const s = A.state(); if (!s || !Ext.user) return []; const P = A.worldToScreen(s.x, s.y); if (!P) return [];
    return [{ y: P.y, top(c, t) {
      const h = headH(P.s * CFG.spriteScale, s.inCar, !!(Ext.user.skin && skinR() && !badSkin.has(Ext.user.skin))), b = bubbles.get(Ext.user.userId);
      if (call && !call.muted && call.state === 'live' && call.lv > .08) Ext.drawWaves(c, P.x, P.y - h + 6, call.lv, t / 1000);
      if (b && b.until > t) Ext.drawBubble(c, P.x, P.y - h - 4, b.text, Math.min(1, (b.until - t) / 400));
      drawEmote(c, Ext.user.userId, P.x, P.y - h + 2, t);
    } }];
  });

  function draw(now, dt) {
    syncOverlay(); const me = A.mapId(), items = [], k = 1 - Math.exp(-dt * 14), t = now / 1000;
    remotes.forEach(r => {
      r._vis = false; if (r.mapId !== me || r.tx == null || now - r.seen > CFG.staleMs) return;
      if (Math.abs(r.tx - r.x) + Math.abs(r.ty - r.y) > 240) { r.x = r.tx; r.y = r.ty; } else { r.x += (r.tx - r.x) * k; r.y += (r.ty - r.y) * k; }
      if (r.tx - r.x > .4) r.face = 1; else if (r.tx - r.x < -.4) r.face = -1;
      r.vehAng = angLerp(r.vehAng || 0, r.tAng || 0, k);
      const P = A.worldToScreen(r.x, r.y); if (!P || !isFinite(P.x)) return;
      const cw = ov.width / dpr, ch = ov.height / dpr; if (P.x < -80 || P.y < -80 || P.x > cw + 80 || P.y > ch + 120) return;
      r._sx = P.x; r._sy = P.y; r._s = P.s * CFG.spriteScale; r._vis = true;
      items.push({ y: P.y, r, P });
    });
    Ext.drawProviders.forEach(fn => { try { fn().forEach(i => items.push(i)); } catch (e) { } });
    if (!items.length && !hadDraw) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, ov.width / dpr, ov.height / dpr); hadDraw = items.length > 0;
    items.sort((a, b) => a.y - b.y);
    for (const it of items) if (it.r) {
      const r = it.r, o = { x: it.P.x, y: it.P.y, s: it.P.s, dir: r.dir, mv: r.mv, sit: r.sit, sleep: r.sleep, style: r.style, uid: r.uid, vehId: r.vehId, vehAng: r.vehAng, vehDir: r.vehDir, t };
      if (r.inCar) (Ext.hooks.drawVehicle || fallbackCar)(ctx, o); else if (!drawSkin(ctx, r, o)) (Ext.hooks.drawChibi || fallbackChibi)(ctx, o);
    } else if (it.draw) it.draw(ctx, now);
    for (const it of items) {
      if (it.r) {
        const r = it.r, h = headH(r._s, r.inCar, !!(r.skin && skinR() && !badSkin.has(r.skin))); Ext.drawName(ctx, r._sx, r._sy - h + 2, r.name);
        if (call && call.peer === r.sid && call.rlv > .08) Ext.drawWaves(ctx, r._sx, r._sy - h - 8, call.rlv, t);
        const b = bubbles.get(r.uid); if (b && b.until > now) Ext.drawBubble(ctx, r._sx, r._sy - h - 14, b.text, Math.min(1, (b.until - now) / 400));
        drawEmote(ctx, r.uid, r._sx, r._sy - h - 6, now);
      } else if (it.top) it.top(ctx, now);
    }
  }

  function isOpen(sel) {
    const e = $(sel); if (!e) return false; const cs = getComputedStyle(e);
    if (cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity < .05) return false;
    if (e.getAttribute('aria-hidden') === 'true' && !/(^|\s)(on|open|show|active)(\s|$)/.test(e.className)) return false;
    return e.offsetHeight > 0;
  }

  function frame(now) {
    requestAnimationFrame(frame); const dt = Math.min(.1, (now - lastT) / 1000); lastT = now;
    if (connected) { if (now - metaT > 500) { metaT = now; trackMeta(false); } sendPos(now); }
    if (call && now - lvT > 66) { lvT = now; call.lv = call.muted ? 0 : level(call.lA); call.rlv = level(call.rA); }
    if (now - hideT > 400) { hideT = now; document.documentElement.classList.toggle('han-ext-hide', CFG.hideSelectors.some(isOpen)); }
    draw(now, dt);
  }
  requestAnimationFrame(frame);

  Ext.diagnose = function () {
    const p = A.player(), s = A.state(), P = s && A.worldToScreen(s.x, s.y);
    console.table({ '#cv': !!cv, player: !!p, state: s ? JSON.stringify(s) : null, mapId: A.mapId(), camera: !!A.camera(), 'world→screen': P ? JSON.stringify(P) : null, user: !!Ext.user, online: roster.size });
    if (!p || !A.camera()) console.warn('[HanExt] Chưa nhận ra player/camera. Khai báo window.HAN_EXT_CONFIG = {getPlayer, getMapId, getState, worldToScreen} trước khi nạp 13.');
  };
  if (window.parent !== window) Ext.send2parent({ type: 'HAN_WORLD_READY' });
  setTimeout(() => { if (!A.player() || !A.camera()) console.warn('[HanExt] Gõ HanExt.diagnose() để kiểm tra phần nối với game.'); }, 3000);
})();