/* =====================================================================
 * 14_han_ai_trong_map.js — Hân AI sống trong Thành phố 2D
 * Phụ thuộc module 13 (HanExt: overlay, adapter, bong bóng, guardInput).
 * Chat: ưu tiên postMessage -> web/index.html gọi hộ (giữ token + lịch sử).
 * ===================================================================== */
(function () {
  'use strict';
  let tries = 0;
  (function wait() {
    if (window.HanExt && window.HanExt._m13) return init(window.HanExt);
    if (++tries > 60) return console.warn('[Hân AI] Cần nạp 13_multiplayer_chat_mic.js trước 14.');
    setTimeout(wait, 100);
  })();

  function init(Ext) {
    if (Ext._m14) return; Ext._m14 = true;
    const A = Ext.adapter, $ = (s, r = document) => r.querySelector(s);
    const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
    const CFG = Object.assign({ followDist: 40, followDelayMs: 700, interactDist: 70, askTimeoutMs: 45000, homeOffset: { x: 70, y: 10 } }, window.HAN_AI_CONFIG || {});

    /* ---------- trạng thái Hân ---------- */
    const han = { x: 0, y: 0, mapId: null, mv: 0, sit: 0, follow: false, ready: false, bubble: null };
    const trail = []; let trailT = 0;
    let mode = 'tam_su', ttsOn = true, busy = false, opened = false;

    /* ---------- CSS ---------- */
    const st = el('style'); st.textContent = `
    #hanAiPanel{position:fixed;right:10px;bottom:66px;width:min(350px,calc(100vw - 20px));max-height:min(70vh,520px);z-index:72;display:none;flex-direction:column;background:rgba(28,16,48,.94);color:#fff;border:1px solid rgba(217,70,239,.55);border-radius:16px;font:13px system-ui,sans-serif;backdrop-filter:blur(8px);overflow:hidden}
    #hanAiPanel.on{display:flex}
    #hanAiPanel .ah{display:flex;align-items:center;gap:6px;padding:8px 10px;background:linear-gradient(90deg,#7c3aed,#db2777);font-weight:700}
    #hanAiPanel .ah span{flex:1}
    #hanAiPanel button{font:600 13px system-ui;border:0;border-radius:10px;padding:6px 9px;background:#a855f7;color:#fff;cursor:pointer}
    #hanAiPanel button.g{background:rgba(255,255,255,.14)} #hanAiPanel button.sel{background:#ec4899}
    #hanAiPanel .am{display:flex;gap:6px;padding:6px 8px;flex-wrap:wrap}
    #hanAiPanel .al{flex:1;min-height:120px;overflow:auto;padding:6px 10px;display:flex;flex-direction:column;gap:6px}
    #hanAiPanel .al div{max-width:90%;padding:6px 9px;border-radius:12px;white-space:pre-wrap;word-break:break-word;line-height:1.4}
    #hanAiPanel .al .me{align-self:flex-end;background:#6d28d9}#hanAiPanel .al .ai{align-self:flex-start;background:rgba(255,255,255,.12)}#hanAiPanel .al .sy{align-self:center;color:#c4b5fd;font-style:italic;background:none}
    #hanAiPanel form{display:flex;gap:6px;padding:8px}#hanAiPanel input{flex:1;min-width:0;border:1px solid #4c1d95;border-radius:10px;background:#1e1033;color:#fff;padding:8px 10px;font:14px system-ui}
    #hanAiPanel button.rec{background:#ef4444;animation:hanpulse 1s infinite}@keyframes hanpulse{50%{opacity:.55}}
    @media (pointer:coarse){#hanAiPanel{bottom:auto;top:54px;max-height:60vh}}`;
    document.head.appendChild(st);

    /* ---------- Panel ---------- */
    const P = el('div'); P.id = 'hanAiPanel';
    const head = el('div', 'ah'); const ttl = el('span', null, '✨ Hân AI'); const bX = el('button', 'g', '✕'); head.append(ttl, bX);
    const modes = el('div', 'am'); const bTs = el('button', 'sel', '💗 Tâm sự'), bHb = el('button', 'g', '📚 Học bài / Gia sư'), bFollow = el('button', 'g', '🚶 Gọi Hân đi cùng');
    modes.append(bTs, bHb, bFollow);
    const log = el('div', 'al'); const form = el('form'); const inp = el('input'); inp.maxLength = 500; inp.placeholder = 'Nói gì với Hân…'; inp.autocomplete = 'off';
    const bMic = el('button', 'g', '🎙️'); bMic.type = 'button'; bMic.title = 'Nói với Hân AI'; const bSpk = el('button', 'g', '🔊'); bSpk.type = 'button'; bSpk.title = 'Bật/tắt giọng đọc';
    const bSend = el('button', null, '➤'); bSend.type = 'submit'; form.append(bMic, inp, bSpk, bSend);
    P.append(head, modes, log, form); document.body.appendChild(P); Ext.guardInput(inp);

    const addMsg = (cls, text) => { const d = el('div', cls, text); log.appendChild(d); while (log.children.length > 80) log.firstChild.remove(); log.scrollTop = 1e9; return d; };
    function openPanel(v) { opened = v == null ? !opened : v; P.classList.toggle('on', opened); if (opened) { if (!log.children.length) addMsg('ai', 'Hân đây! Hôm nay cậu muốn tâm sự hay học bài cùng Hân nè? ✨'); if (!matchMedia('(pointer:coarse)').matches) inp.focus(); } }
    bX.onclick = () => openPanel(false);
    window.addEventListener('keydown', e => { if (e.key === 'Escape' && opened) openPanel(false); });
    const setMode = m => { mode = m; bTs.className = m === 'tam_su' ? 'sel' : 'g'; bHb.className = m === 'hoc_bai' ? 'sel' : 'g'; addMsg('sy', m === 'tam_su' ? 'Chế độ Tâm sự' : 'Chế độ Học bài / Gia sư'); };
    bTs.onclick = () => setMode('tam_su'); bHb.onclick = () => setMode('hoc_bai');
    function setFollow(v) {
      han.follow = v; bFollow.textContent = v ? '🛑 Dừng lại' : '🚶 Gọi Hân đi cùng'; bFollow.className = v ? 'sel' : 'g';
      if (v) { const s = A.state(); if (s) { han.mapId = A.mapId(); } } addMsg('sy', v ? 'Hân sẽ đi theo bạn.' : 'Hân đứng lại đây.');
    }
    bFollow.onclick = () => setFollow(!han.follow);
    bSpk.onclick = () => { ttsOn = !ttsOn; bSpk.textContent = ttsOn ? '🔊' : '🔇'; if (!ttsOn) stopTTS(); };
    Ext.addCtlButton('hanAiBtn', '✨ Hân AI', 'Nói chuyện với Hân AI', () => openPanel());

    /* ---------- Gọi API Hân AI ---------- */
    const waiters = new Map(); let seq = 0;
    Ext.on('msg', d => {
      if (d.type === 'HAN_AI_REPLY' && waiters.has(d.id)) { const w = waiters.get(d.id); waiters.delete(d.id); clearTimeout(w.t); d.error ? w.rej(new Error(d.error)) : w.res(String(d.text || '')); }
      if (d.type === 'HAN_TTS_AUDIO' && waiters.has(d.id)) { const w = waiters.get(d.id); waiters.delete(d.id); clearTimeout(w.t); w.res(d); }
    });
    function viaParent(type, payload, ms) {
      return new Promise((res, rej) => {
        if (window.parent === window) return rej(new Error('Chưa nối với web chính (không có window.parent).'));
        const id = 'h' + (++seq) + Math.random().toString(36).slice(2, 6);
        const t = setTimeout(() => { waiters.delete(id); rej(new Error('Hân AI phản hồi quá lâu, thử lại nhé.')); }, ms || CFG.askTimeoutMs);
        waiters.set(id, { res, rej, t }); Ext.send2parent(Object.assign({ type, id }, payload));
      });
    }
    async function askHan(text) {
      const u = Ext.user || {}, ctx = { map: A.mapId(), follow: han.follow };
      if (u.apiBase && u.accessToken) {          // đường trực tiếp (chỉ khi web chính chủ động cấp token)
        const r = await fetch(u.apiBase.replace(/\/$/, '') + '/api/chat', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + u.accessToken, 'X-Idempotency-Key': (crypto.randomUUID ? crypto.randomUUID() : Date.now() + '' + Math.random()) }, body: JSON.stringify({ message: text, mode, context: ctx }) });
        if (!r.ok) throw new Error('Hân AI lỗi ' + r.status); const j = await r.json(); return String(j.reply || j.answer || j.text || j.message || '');
      }
      return viaParent('HAN_AI_ASK', { text, mode, context: ctx });
    }

    form.addEventListener('submit', async e => {
      e.preventDefault(); const text = inp.value.trim(); if (!text || busy) return; inp.value = ''; stopTTS();
      addMsg('me', text); busy = true; const wait = addMsg('ai', '…'); say('…', 20000);
      try {
        const reply = (await askHan(text)).trim() || 'Hân chưa nghĩ ra câu trả lời, cậu hỏi lại giúp Hân nhé.';
        wait.textContent = reply; log.scrollTop = 1e9; say(shortLine(reply), 7000); speak(reply);
      } catch (err) { wait.textContent = '⚠️ ' + err.message; say('Hân bị lỗi rồi…', 4000); }
      finally { busy = false; }
    });
    const clean = s => s.replace(/```[\s\S]*?```/g, ' ').replace(/[*_`#>~]/g, '').replace(/\[(.*?)\]\(.*?\)/g, '$1').replace(/\s+/g, ' ').trim();
    function shortLine(s) { s = clean(s); const m = s.match(/^.{12,110}?[.!?…](\s|$)/); return m ? m[0].trim() : (s.length > 100 ? s.slice(0, 98) + '…' : s); }
    function say(text, ms) { han.bubble = { text, until: performance.now() + ms }; }

    /* ---------- TTS ---------- */
    let ttsAudio = null;
    function stopTTS() { try { speechSynthesis.cancel(); } catch (_) { } if (ttsAudio) { ttsAudio.pause(); ttsAudio = null; } }
    async function speak(text) {
      if (!ttsOn) return; text = clean(text).slice(0, 600); if (!text) return;
      if (Ext.user && Ext.user.capabilities && Ext.user.capabilities.tts) {
        try {
          const d = await viaParent('HAN_TTS', { text }, 15000); const src = d.url || (d.audioBase64 ? 'data:' + (d.mime || 'audio/mpeg') + ';base64,' + d.audioBase64 : null);
          if (src && ttsOn) { ttsAudio = new Audio(src); await ttsAudio.play(); return; }
        } catch (_) { /* rơi xuống speechSynthesis */ }
      }
      if (!('speechSynthesis' in window)) return;
      const u = new SpeechSynthesisUtterance(text); u.lang = 'vi-VN'; const v = speechSynthesis.getVoices().find(x => /^vi/i.test(x.lang)); if (v) u.voice = v; u.rate = 1.02; u.pitch = 1.1;
      speechSynthesis.cancel(); speechSynthesis.speak(u);
    }

    /* ---------- Mic -> chữ (Web Speech API) ---------- */
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition; let rec = null;
    bMic.onclick = () => {
      if (rec) { rec.stop(); return; }
      if (!SR) return addMsg('sy', 'Trình duyệt chưa hỗ trợ nhận giọng nói (hãy dùng Chrome/Edge/Safari mới).');
      if (!window.isSecureContext) return addMsg('sy', 'Cần HTTPS để dùng micro.');
      stopTTS(); rec = new SR(); rec.lang = 'vi-VN'; rec.interimResults = false; rec.maxAlternatives = 1;
      rec.onstart = () => { bMic.classList.add('rec'); bMic.textContent = '⏹'; };
      rec.onresult = e => { const t = e.results[0][0].transcript; inp.value = t; form.requestSubmit ? form.requestSubmit() : form.dispatchEvent(new Event('submit', { cancelable: true })); };
      rec.onerror = e => addMsg('sy', e.error === 'not-allowed' || e.error === 'service-not-allowed' ? 'Bạn chưa cho phép micro cho trang này.' : e.error === 'no-speech' ? 'Hân không nghe thấy gì, thử lại nhé.' : 'Lỗi nhận giọng nói: ' + e.error);
      rec.onend = () => { bMic.classList.remove('rec'); bMic.textContent = '🎙️'; rec = null; };
      try { rec.start(); } catch (_) { rec = null; }
    };

    /* ---------- Vị trí & di chuyển của Hân ---------- */
    function tick(now) {
      const s = A.state(); if (!s || !isFinite(s.x)) return; const me = A.mapId();
      if (!han.ready) { han.x = s.x + CFG.homeOffset.x; han.y = s.y + CFG.homeOffset.y; han.mapId = me; han.ready = true; }
      if (now - trailT > 100) { trailT = now; trail.push({ t: now, x: s.x, y: s.y, m: me }); while (trail.length && now - trail[0].t > 3000) trail.shift(); }
      if (han.follow) {
        if (han.mapId !== me) { han.mapId = me; han.x = s.x - 30; han.y = s.y; }
        let tg = trail[0] || s; for (const p of trail) { if (now - p.t <= CFG.followDelayMs && p.m === me) { tg = p; break; } }
        const dxp = s.x - han.x, dyp = s.y - han.y, dp = Math.hypot(dxp, dyp);
        if (s.inCar) { han.x = s.x; han.y = s.y; han.mv = 0; }
        else if (dp > 400) { han.x = s.x - 30; han.y = s.y; }
        else if (dp > CFG.followDist) { const dx = tg.x - han.x, dy = tg.y - han.y, d = Math.hypot(dx, dy) || 1, sp = Math.min(d, (s.mv ? 170 : 120) * (1 / 60) * Math.max(1, dp / 120)); han.x += dx / d * sp; han.y += dy / d * sp; han.mv = 1; han.dir = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 2 : 3) : (dy < 0 ? 1 : 0); }
        else han.mv = 0;
      } else han.mv = 0;
      han.inCar = han.follow && !!s.inCar;
    }

    function drawHan(c, x, y, s, t, mv, passenger) {
      c.save(); c.translate(x, y); c.scale(s, s); const bob = mv ? Math.sin(t * 14) * 1.6 : 0, k = passenger ? .8 : 1; c.scale(k, k);
      if (!passenger) { c.fillStyle = 'rgba(0,0,0,.25)'; c.beginPath(); c.ellipse(0, 0, 9, 4, 0, 0, 7); c.fill(); c.fillStyle = '#ffe0cc'; c.fillRect(-4, -9, 3, 9); c.fillRect(1, -9, 3, 9); }
      c.fillStyle = '#7c3aed'; c.beginPath(); c.moveTo(-6, -25 + bob); c.lineTo(6, -25 + bob); c.lineTo(10, -8); c.lineTo(-10, -8); c.closePath(); c.fill();   // váy tím
      c.fillStyle = '#f472b6'; c.fillRect(-10, -10, 20, 3); c.beginPath(); c.arc(0, -24 + bob, 3, 0, 7); c.fill();                                  // viền + nơ hồng
      c.fillStyle = '#111'; c.beginPath(); c.arc(0, -31 + bob, 10.5, 0, 7); c.fill(); c.fillRect(-10.5, -31 + bob, 4, 14); c.fillRect(6.5, -31 + bob, 4, 14); // tóc đen
      c.fillStyle = '#ffe0cc'; c.beginPath(); c.arc(0, -30 + bob, 8.5, 0.15, Math.PI - 0.15); c.fill(); c.beginPath(); c.arc(0, -30 + bob, 8.5, 0, 7); c.fill();
      c.fillStyle = '#111'; c.beginPath(); c.arc(0, -33 + bob, 9, Math.PI, 0); c.fill();
      c.fillStyle = '#222'; c.fillRect(-4, -30 + bob, 2, 3); c.fillRect(2, -30 + bob, 2, 3);
      c.fillStyle = 'rgba(244,114,182,.7)'; c.beginPath(); c.arc(-5, -27 + bob, 1.8, 0, 7); c.arc(5, -27 + bob, 1.8, 0, 7); c.fill();
      c.fillStyle = '#f472b6'; c.beginPath(); c.arc(-9, -38 + bob, 2.5, 0, 7); c.fill();
      c.restore();
    }

    Ext.drawProviders.push(() => {
      if (!han.ready || han.mapId !== A.mapId()) return []; const Pt = A.worldToScreen(han.x, han.y); if (!Pt || !isFinite(Pt.x)) return [];
      han._sx = Pt.x; han._sy = Pt.y; han._s = Pt.s; const pass = han.inCar, yy = pass ? Pt.y - 10 * Pt.s : Pt.y;
      return [{
        y: Pt.y + (pass ? 1 : 0),
        draw(c, t) { drawHan(c, Pt.x, yy, Pt.s, t / 1000, han.mv, pass); },
        top(c, t) {
          const h = (pass ? 40 : 52) * Pt.s, tt = t / 1000;
          c.save(); c.strokeStyle = 'rgba(253,224,71,' + (.6 + .25 * Math.sin(tt * 2)) + ')'; c.lineWidth = 2; c.beginPath(); c.ellipse(Pt.x, yy - h + 2 * Pt.s, 9 * Pt.s, 3 * Pt.s, 0, 0, 7); c.stroke(); c.restore();
          c.save(); c.font = '700 11px system-ui,sans-serif'; const lab = '✨ Hân AI', w = c.measureText(lab).width + 12; c.fillStyle = 'rgba(124,58,237,.9)'; Ext.roundRect(c, Pt.x - w / 2, yy - h - 18, w, 16, 8); c.fill(); c.fillStyle = '#fff'; c.textAlign = 'center'; c.fillText(lab, Pt.x, yy - h - 6); c.restore();
          const b = han.bubble; if (b && b.until > t) Ext.drawBubble(c, Pt.x, yy - h - 20, b.text, Math.min(1, (b.until - t) / 400));
        }
      }];
    });

    /* ---------- Tương tác: bấm vào Hân / phím E ---------- */
    const cv = Ext.cv;
    if (cv) cv.addEventListener('pointerdown', e => {
      if (!han.ready || han.mapId !== A.mapId() || han._sx == null) return; const r = cv.getBoundingClientRect(), dx = e.clientX - r.left - han._sx, dy = e.clientY - r.top - (han._sy - 24 * han._s);
      if (Math.abs(dx) < 18 * han._s + 8 && Math.abs(dy) < 32 * han._s + 8) openPanel(true);
    }, true);
    window.addEventListener('keydown', e => {
      if (e.key !== 'e' && e.key !== 'E' || Ext.typing || e.ctrlKey || e.metaKey || e.altKey) return; const tg = e.target && e.target.tagName; if (tg === 'INPUT' || tg === 'TEXTAREA') return;
      const s = A.state(); if (!s || !han.ready || han.mapId !== A.mapId() || s.inCar) return; if (Math.hypot(s.x - han.x, s.y - han.y) < CFG.interactDist) openPanel(true);
    });

    (function loop(now) { requestAnimationFrame(loop); tick(now); })(performance.now());
    Ext.han = han; Ext.askHan = askHan;
  }
})();