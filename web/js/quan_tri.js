/* =====================================================================
   web/js/quan_tri.js — HÂN ADMIN DASHBOARD V2 (GLASSMORPHISM + AI GIÁM SÁT)
   - Nâng cấp giao diện kính mờ tông xanh–trắng, hiệu ứng chuyển mượt
   - Giữ nguyên 100% API thật của Hân AI & Supabase Realtime (0đ)
   - Bổ sung & khôi phục đầy đủ:
     1. Tổng quan & Bảng số liệu trực quan (8 KPI sống, Biểu đồ cột, Donut)
     2. Quản lý Người dùng & Bảng số liệu chi tiết (lọc, tìm kiếm, duyệt/khóa/nhắn/Pro, CSV)
     3. 🤖 AI Giám sát (Cloudflare Workers AI · 7 tài khoản · Hiệu suất mô hình · Copilot)
     4. Radar & Trừng phạt, Điều khiển NPC, Kiểm duyệt Skin, Pro 10k, SOS & RAG
   ===================================================================== */
(function () {
  'use strict';

  const CHANNEL_NAME = 'han-academy-world';
  const LOCAL_BC_NAME = CHANNEL_NAME + '-local';
  const WORLD_CACHE_KEY = 'han_world_settings_v1';
  const TOKEN_KEY = 'giahan_auth_token_v1';
  const USER_KEY = 'giahan_auth_user_v1';
  const ADMIN_TOKEN_KEY = 'giaHanAdminToken';
  const ADMIN_KEY_SESSION = 'giahan_admin_key';
  const LOCAL_DEV_ADMIN_KEY = 'han_sov_local_admin_v1';
  const DIRECT_ADMIN_SESSION = 'han_sov_direct_admin_v1';
  const BUILTIN_ADMINS = { 'huy': 'amdinmetagiahuy' };
  const MAP_STUDIO_KEY = 'han_admin_map_studio_v1';
  const WORLD_TELE_KEY = 'han_world_telemetry_v1';

  const DEFAULT_STUDIO_ROADS = [
    { id: 'rd_1',  name: 'Rạp Phim IMAX',     tx: 64.0, ty: 43.2, toX: 60.0, toY: 43.2, style: 'asphalt', width: 28 },
    { id: 'rd_2',  name: 'Nhà máy Chip',      tx: 66.0, ty: 79.4, toX: 66.0, toY: 84.0, style: 'asphalt', width: 28 },
    { id: 'rd_3',  name: 'Kho Container',     tx: 78.0, ty: 79.4, toX: 66.0, toY: 84.0, style: 'asphalt', width: 28 },
    { id: 'rd_4',  name: 'Bưu điện Shipper',  tx: 50.5, ty: 87.2, toX: 50.5, toY: 91.0, style: 'asphalt', width: 28 },
    { id: 'rd_5',  name: 'Sàn BĐS & Tòa án',  tx: 48.0, ty: 75.2, toX: 48.0, toY: 80.0, style: 'asphalt', width: 28 },
    { id: 'rd_6',  name: 'TT Văn hóa',        tx: 56.0, ty: 33.2, toX: 56.0, toY: 38.0, style: 'asphalt', width: 28 },
    { id: 'rd_7',  name: 'Thú y & Spa',       tx: 46.2, ty: 57.8, toX: 46.2, toY: 61.0, style: 'asphalt', width: 28 },
    { id: 'rd_8',  name: 'Nhà thờ Lớn',       tx: 14.0, ty: 45.2, toX: 19.0, toY: 45.2, style: 'brick',   width: 26 },
    { id: 'rd_9',  name: 'Chùa An Lạc',       tx: 74.0, ty: 27.2, toX: 74.0, toY: 32.0, style: 'brick',   width: 26 },
    { id: 'rd_10', name: 'NT Nhân dân',       tx: 86.0, ty: 19.2, toX: 86.0, toY: 24.0, style: 'brick',   width: 24 },
    { id: 'rd_11', name: 'NT Liệt sĩ',        tx: 98.0, ty: 19.2, toX: 86.0, toY: 24.0, style: 'brick',   width: 24 }
  ];

  const DEFAULT_NPC_LINES = [
    '[lib] Đề Lý câu cuối khoai ghê, đọc ba lần chưa ra hướng...',
    '[lib] Còn 10 phút nữa xong phiên Pomodoro rồi, cố lên!',
    '[lib] Ngồi góc cửa sổ thư viện nắng ấm dễ tập trung thật.',
    '[lib] Chỗ nào bí hỏi Hân AI gợi ý từng bước dễ hiểu phết.',
    '[can] Trà sữa căn tin 15k mà ngon phết, tỉnh ngủ hẳn.',
    '[can] Nghỉ giải lao 5 phút làm ván cờ Caro cho giãn đầu óc!',
    '[yard] Đi dạo quanh đài phun nước một vòng cho đỡ mỏi lưng...',
    '[yard] Gió ngoài sân trường chiều nay mát dịu thích thật.',
    'Mỗi ngày tích thêm một ít EXP nhìn danh hiệu lên vui ghê.',
    'Cố thêm chút nữa thôi, tối về nghỉ ngơi cho thảnh thơi!'
  ];

  const NPC_ROSTER = [
    { id: 'npc_minh', name: 'Minh', label: 'Minh (Thư viện · Lv.14)' },
    { id: 'npc_linh', name: 'Linh', label: 'Linh (Thư viện · Lv.20)' },
    { id: 'npc_khang', name: 'Khang', label: 'Khang (Căn tin · Lv.9)' },
    { id: 'npc_vy', name: 'Vy', label: 'Vy (Sân trường · Lv.5)' }
  ];

  const state = {
    mounted: false,
    isModal: false,
    hostEl: null,
    shellEl: null,
    verified: false,
    verifying: false,
    adminName: 'Gia Huy',
    activeTab: 'overview',
    userFilter: 'all',
    userQuery: '',
    sb: null,
    rtChannel: null,
    bc: null,
    bcSweepTimer: 0,
    presenceMap: new Map(),
    localPeers: new Map(),
    mutedMap: new Map(),
    proCount: 0,
    world: {
      npc_enabled: true,
      max_characters: 5,
      npc_mode: 'natural',
      dialogue_interval_sec: 18,
      npc_lines: DEFAULT_NPC_LINES.slice()
    },
    skins: [],
    skinFilter: '',
    proOrders: [],
    proLookup: null,
    sysUsers: [],
    sysAlerts: [],
    sysTopics: [],
    // Trạng thái AI Giám sát (Cloudflare Workers AI 7 slots)
    ai: {
      switchInfo: null,
      pool: null,
      facts: null,
      tele: null,
      aliasMap: {},
      busy: false,
      loaded: false,
      messages: []
    },
    // Liên kết dữ liệu sống Thế giới 2D (52 Bot, 4 Cơ sở, 5 Căn nhà)
    worldSnap: null,
    botFilter: 'all',
    // Bản đồ & Đường đi Studio (Admin sửa / tạo mới)
    mapStudio: {
      roads: DEFAULT_STUDIO_ROADS.map((r) => ({ ...r })),
      zones: [],
      houses: [],  // { id, lotNo, name, tx, ty, price, col, occupiedByPlayer }
      clones: [],  // { id, sourceKind, name, tx, ty, botCount, col }
      pickMode: 'road', // 'road' | 'house' | 'clone' | 'zone' | 'erase'
      pickStep: 0,
      editRoadId: '',
      syncedCloud: false,
      quickDraw: true,
      dragStart: null,
      hoverPos: null,
      undoStack: []
    },
    // Chat trực tiếp Admin <-> Người dùng & Lịch sử Tặng Xu / Thông báo
    adminChat: {
      activePeer: '',
      threads: {}, // { username: [{ from, text, at }] }
      giftLog: []
    },
    // V2.4: Sức khỏe RAM/Bộ nhớ, Bảo trì, Kinh tế & Nhật ký Admin
    health: {
      fps: 60,
      apiPingMs: null,
      sbPingMs: null,
      storageUsedKb: 0,
      storageQuotaMb: 0,
      maintOn: false,
      maintMsg: 'Hệ thống đang bảo trì nâng cấp bản đồ & tính năng mới. Vui lòng quay lại sau ít phút!',
      econMult: 1.0,
      auditLog: []
    },
    // V2.5: Hệ thống Pháp Luật · Ban hành Luật · Auto-Mod · Tòa án & Ân xá
    laws: {
      taxRate: 10,
      undeclaredFine: 60,
      trafficFine: 35,
      curfewHour: 22,
      autoModEnabled: true,
      bannedWords: 'spam, hack, cheat, scam, chửi thề',
      customLaws: [
        { id: 'law_1', code: 'ĐIỀU 01', title: 'Kinh doanh có khai báo Nhà nước', fineXu: 60, muteMin: 0, active: true, desc: 'Chủ cơ sở phải đăng ký MST để hoạt động hợp pháp; miễn thuế khi lỗ.' },
        { id: 'law_2', code: 'ĐIỀU 02', title: 'Văn minh giao tiếp Hân Academy', fineXu: 20, muteMin: 10, active: true, desc: 'Cấm spam, xúc phạm hoặc dùng từ nhạy cảm trên kênh chat toàn trường.' },
        { id: 'law_3', code: 'ĐIỀU 03', title: 'An toàn giao thông & Đỗ xe đúng nơi', fineXu: 35, muteMin: 0, active: true, desc: 'Tuân thủ làn đường nhựa, không cản trở xe Container / Shipper giao hàng.' }
      ],
      caseLog: []
    },
    // V2.6: Phiên Tòa Trực Tiếp & Điều Động Đội Công An Hùng Hậu
    liveCourt: {
      active: false,
      caseTitle: '',
      defendant: '',
      charges: '',
      verdict: ''
    },
    police: {
      active: false,
      mode: 'standby',
      count: 12,
      target: ''
    },
    // V2.7: Khu vực cấm vào, Di chuyển trên Map, Unread Chat & Điều phối từng con AI
    restrictedZones: [],
    movingItem: null,
    unreadChat: {}, // { uid: count }
    aiControl: {
      geminiOn: true,
      groqOn: true,
      ttsOn: true,
      ragOn: true,
      forceGroq: false,
      freeLimit: 20,
      proLimit: 100,
      systemPromptNote: ''
    },
    // V2.8: Phòng Họp Hội Đồng AI & Xuất Báo Cáo Chi Tiết Tổng Web
    meeting: {
      running: false,
      topic: 'Họp giao ban tổng thể toàn hệ thống Hân AI & Thế giới 2D',
      speakingId: '',
      transcript: [], // [{ id, speaker, role, color, text, at }]
      lastReportMd: '',
      lastReportAt: ''
    }
  };

  /* -------------------- 1. TIỆN ÍCH & XÁC THỰC -------------------- */
  const $ = (id) => document.getElementById(id);
  const esc = (v) => String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

  function isLocalHost() {
    return ['localhost', '127.0.0.1', ''].includes(location.hostname);
  }
  function normUid(v) {
    return String(v || '').trim().toLowerCase().replace(/^@+/, '').replace(/\s+/g, ' ');
  }
  function vnTodayIso() {
    return new Date(Date.now() + 7 * 3600 * 1000).toISOString().slice(0, 10);
  }
  function fmtTime(v) {
    if (!v) return '—';
    const d = new Date(v);
    return Number.isNaN(d.getTime()) ? String(v) : d.toLocaleString('vi-VN');
  }
  function rankTitleOf(lv) {
    const L = Math.max(1, parseInt(lv, 10) || 1);
    if (L <= 2) return 'Tiểu học';
    if (L <= 4) return 'THCS';
    if (L <= 6) return 'THPT';
    if (L <= 12) return 'Sinh viên';
    if (L <= 18) return 'Cử nhân';
    if (L <= 27) return 'Thạc sĩ';
    if (L <= 39) return 'Tiến sĩ';
    if (L <= 54) return 'Giáo sư';
    return 'Học giả';
  }
  function apiBaseUrl(path) {
    if (typeof window.apiUrl === 'function') return window.apiUrl(path);
    const saved = (localStorage.getItem('giahan_api_base') || '').trim();
    const base = saved || (isLocalHost() ? 'http://127.0.0.1:3000' : (window.__giaHanApiBase || location.origin));
    return base.replace(/\/+$/, '') + '/' + String(path || '').replace(/^\/+/, '');
  }
  function buildAdminHeaders() {
    const h = { 'Content-Type': 'application/json' };
    const admTok = localStorage.getItem(ADMIN_TOKEN_KEY) || '';
    const usrTok = localStorage.getItem(TOKEN_KEY) || '';
    const admKey = sessionStorage.getItem(ADMIN_KEY_SESSION) || ($('key')?.value?.trim() || '');
    if (admTok) h.Authorization = 'Bearer ' + admTok;
    else if (usrTok) h.Authorization = 'Bearer ' + usrTok;
    if (admKey) h['X-Admin-Key'] = admKey;
    return h;
  }
  async function apiRequest(path, opts = {}, timeoutMs = 20000) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(apiBaseUrl(path), {
        ...opts,
        headers: { ...buildAdminHeaders(), ...(opts.headers || {}) },
        cache: 'no-store',
        credentials: 'same-origin',
        signal: controller.signal
      });
      const raw = await res.text();
      let data = {};
      try { data = raw ? JSON.parse(raw) : {}; } catch (_) { data = {}; }
      if (!res.ok) throw new Error(data.detail || ('HTTP ' + res.status));
      return data;
    } catch (e) {
      if (e && e.name === 'AbortError') throw new Error('Quá thời gian chờ máy chủ.');
      throw e;
    } finally {
      clearTimeout(timer);
    }
  }

  function getSupabase() {
    if (state.sb && typeof state.sb.channel === 'function') return state.sb;
    const names = ['__hanSharedSupabase', 'hanSupabase', 'supabaseClient', 'supabase_client', 'sb', '_supabase'];
    for (let i = 0; i < names.length; i++) {
      const c = window[names[i]];
      if (c && typeof c.channel === 'function') { state.sb = c; return c; }
    }
    const cfg = window.HAN_SUPABASE_CONFIG || {};
    const meta = (n) => document.querySelector('meta[name="' + n + '"]')?.getAttribute('content') || '';
    const url = cfg.url || meta('supabase-url') || localStorage.getItem('han_supabase_url') || '';
    const key = cfg.anonKey || meta('supabase-anon-key') || localStorage.getItem('han_supabase_anon_key') || '';
    if (url && key && window.supabase && typeof window.supabase.createClient === 'function') {
      try {
        state.sb = window.supabase.createClient(url, key, { realtime: { params: { eventsPerSecond: 12 } } });
        window.__hanSharedSupabase = state.sb;
      } catch (_) { state.sb = null; }
    }
    return state.sb;
  }

  let toastTimer = 0;
  function sovToast(msg) {
    let t = $('hanSovToast');
    if (!t) {
      t = document.createElement('div');
      t.id = 'hanSovToast';
      t.className = 'sov-toast';
      document.body.appendChild(t);
    }
    t.textContent = msg;
    t.classList.add('is-on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('is-on'), 3000);
  }

  function currentUserObj() {
    try { return JSON.parse(localStorage.getItem(USER_KEY) || '{}') || {}; } catch (_) { return {}; }
  }

  async function verifyAdminAccess() {
    if (state.verified) return true;
    const u = currentUserObj();
    if (window.__hanPlan && window.__hanPlan.loaded && window.__hanPlan.isAdmin === true) {
      state.verified = true;
      state.adminName = u.display_name || u.username || 'Gia Huy';
      return true;
    }
    if (sessionStorage.getItem(DIRECT_ADMIN_SESSION) === 'huy') {
      state.verified = true;
      state.adminName = 'Gia Huy';
      return true;
    }
    if (isLocalHost() && sessionStorage.getItem(LOCAL_DEV_ADMIN_KEY) === '1') {
      state.verified = true;
      state.adminName = u.display_name || u.username || 'Admin (Local)';
      return true;
    }
    const usrTok = localStorage.getItem(TOKEN_KEY) || '';
    if (usrTok) {
      try {
        const sub = await apiRequest('/api/subscription/status');
        if (sub && sub.is_admin === true) {
          state.verified = true;
          state.adminName = u.display_name || u.username || 'Gia Huy';
          return true;
        }
      } catch (_) {}
    }
    const admTok = localStorage.getItem(ADMIN_TOKEN_KEY) || '';
    const admKey = sessionStorage.getItem(ADMIN_KEY_SESSION) || '';
    if (admTok || admKey) {
      try {
        await apiRequest('/api/admin/users');
        state.verified = true;
        state.adminName = u.display_name || u.username || 'Gia Huy';
        return true;
      } catch (_) {}
    }
    return false;
  }

  /* -------------------- 2. REALTIME PRESENCE & BROADCAST -------------------- */
  function academyActiveInSameTab() {
    return !!(window.HanAcademy && typeof window.HanAcademy.isOpen === 'function' && window.HanAcademy.isOpen());
  }
  function detachObserverChannel() {
    const ch = state.rtChannel;
    state.rtChannel = null;
    if (ch) {
      try {
        if (state.sb && typeof state.sb.removeChannel === 'function') state.sb.removeChannel(ch);
        else ch.unsubscribe();
      } catch (_) {}
    }
  }
  function connectRealtimeRadar() {
    if (!state.bc && typeof window.BroadcastChannel === 'function') {
      try {
        const bc = new BroadcastChannel(LOCAL_BC_NAME);
        state.bc = bc;
        bc.onmessage = (ev) => {
          const d = ev && ev.data;
          if (!d || !d.ev) return;
          if (d.ev === 'pres' && d.p && d.p.key) {
            state.localPeers.set(d.p.key, { m: d.p, at: Date.now() });
            rebuildOnlineFromSources();
          } else if (d.ev === 'bye' && d.p && d.p.k) {
            state.localPeers.delete(d.p.k);
            rebuildOnlineFromSources();
          } else if (d.ev === 'mv' && d.p && d.p.k) {
            const rec = state.localPeers.get(d.p.k);
            if (rec && rec.m) { rec.m.x = d.p.x; rec.m.y = d.p.y; rec.m.seat = d.p.s || ''; rec.at = Date.now(); }
          } else if (d.ev === 'world_telemetry' && d.p) {
            state.worldSnap = d.p;
            updateBadgesAndOverview();
            if (state.activeTab === 'bots') renderBotsAndLinksPane();
            if (state.activeTab === 'map') drawMapStudioCanvas();
          } else if (d.ev === 'user_chat_reply' && d.p && d.p.text) {
            const uid = normUid(d.p.uid || d.p.name || 'guest');
            loadAdminChatStorage();
            if (!state.adminChat.threads[uid]) state.adminChat.threads[uid] = [];
            state.adminChat.threads[uid].push({ from: 'user', text: String(d.p.text), at: d.p.at || new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) });
            saveAdminChatStorage();
            if (state.activeTab !== 'comms' || state.adminChat.activePeer !== uid) {
              state.unreadChat[uid] = (state.unreadChat[uid] || 0) + 1;
            }
            updateUnreadChatBadge();
            if (state.activeTab === 'comms') renderCommsPane();
            sovToast(`💬 Tin nhắn mới từ @${uid}: "${String(d.p.text).slice(0, 50)}"`);
          }
        };
        bc.postMessage({ ev: 'admin_radar_ping', p: { at: Date.now() } });
        clearInterval(state.bcSweepTimer);
        state.bcSweepTimer = setInterval(() => {
          const now = Date.now();
          let changed = false;
          state.localPeers.forEach((rec, k) => { if (now - rec.at > 8000) { state.localPeers.delete(k); changed = true; } });
          if (changed) rebuildOnlineFromSources();
        }, 2600);
      } catch (_) {}
    } else if (state.bc) {
      try { state.bc.postMessage({ ev: 'admin_radar_ping', p: { at: Date.now() } }); } catch (_) {}
    }

    if (academyActiveInSameTab()) { detachObserverChannel(); rebuildOnlineFromSources(); return; }
    if (state.rtChannel) return;
    const sb = getSupabase();
    if (!sb) { rebuildOnlineFromSources(); return; }
    const ch = sb.channel(CHANNEL_NAME, { config: { broadcast: { self: false } } });
    state.rtChannel = ch;
    const syncSupa = () => { if (state.rtChannel === ch) rebuildOnlineFromSources(); };
    ch.on('presence', { event: 'sync' }, syncSupa);
    ch.on('presence', { event: 'join' }, syncSupa);
    ch.on('presence', { event: 'leave' }, syncSupa);
    ch.subscribe((s) => { if (s === 'SUBSCRIBED') rebuildOnlineFromSources(); });
  }

  function rebuildOnlineFromSources() {
    const merged = new Map();
    if (academyActiveInSameTab() && typeof window.HanAcademy.getOnlinePlayers === 'function') {
      (window.HanAcademy.getOnlinePlayers() || []).forEach((p) => { if (p && p.key) merged.set(p.key, p); });
    }
    if (state.rtChannel && typeof state.rtChannel.presenceState === 'function') {
      const st = state.rtChannel.presenceState() || {};
      Object.keys(st).forEach((k) => {
        const arr = st[k];
        const m = arr && arr[arr.length - 1];
        if (m) merged.set(m.key || k, m);
      });
    }
    const now = Date.now();
    state.localPeers.forEach((rec, k) => { if (now - rec.at <= 8000 && rec.m && !merged.has(k)) merged.set(k, rec.m); });
    state.presenceMap = merged;
    updateBadgesAndOverview();
    if (state.activeTab === 'radar') renderRadarList();
  }

  async function broadcastAdminAction(payload) {
    if (!state.verified) { sovToast('⛔ Chưa xác thực quyền Admin!'); return false; }
    const packet = {
      ...payload,
      cmd_id: 'adm_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7),
      sender: state.adminName,
      ts: Date.now()
    };
    if (academyActiveInSameTab() && typeof window.HanAcademy.sendAdminAction === 'function') {
      window.HanAcademy.sendAdminAction(packet);
    } else if (state.rtChannel) {
      try { await state.rtChannel.send({ type: 'broadcast', event: 'admin_action', payload: packet }); } catch (_) {}
    }
    if (state.bc) { try { state.bc.postMessage({ ev: 'admin_action', p: packet }); } catch (_) {} }
    return true;
  }

  /* -------------------- 3. TẢI DỮ LIỆU HỆ THỐNG, PRO, WORLD, AI GIÁM SÁT -------------------- */
  function normalizeLinesArray(rawLines) {
    if (!Array.isArray(rawLines) || !rawLines.length) return DEFAULT_NPC_LINES.slice();
    return rawLines.map((item) => {
      if (typeof item === 'string') return item.trim();
      if (item && typeof item === 'object' && item.t) {
        return (item.z && item.z !== 'any' ? '[' + item.z + '] ' : '') + String(item.t).trim();
      }
      return '';
    }).filter(Boolean);
  }

  async function loadWorldSettings() {
    try {
      const cached = JSON.parse(localStorage.getItem(WORLD_CACHE_KEY) || 'null');
      if (cached && typeof cached === 'object') {
        state.world = {
          npc_enabled: cached.npc_enabled !== false,
          max_characters: Number.isFinite(Number(cached.max_characters)) ? Number(cached.max_characters) : 5,
          npc_mode: cached.npc_mode === 'study' ? 'study' : 'natural',
          dialogue_interval_sec: Math.max(4, Number(cached.dialogue_interval_sec) || 18),
          npc_lines: normalizeLinesArray(cached.npc_lines)
        };
      }
    } catch (_) {}
    const sb = getSupabase();
    if (sb && typeof sb.from === 'function') {
      try {
        const res = await sb.from('world_settings').select('*').eq('id', 1).maybeSingle();
        if (res && res.data) {
          const d = res.data;
          state.world = {
            npc_enabled: d.npc_enabled !== false,
            max_characters: Number.isFinite(Number(d.max_characters)) ? Number(d.max_characters) : 5,
            npc_mode: d.npc_mode === 'study' ? 'study' : 'natural',
            dialogue_interval_sec: Math.max(4, Number(d.dialogue_interval_sec) || 18),
            npc_lines: normalizeLinesArray(d.npc_lines)
          };
          try { localStorage.setItem(WORLD_CACHE_KEY, JSON.stringify(state.world)); } catch (_) {}
        }
      } catch (_) {}
    }
    syncNpcFormUi();
    updateBadgesAndOverview();
  }

  async function saveAndBroadcastWorldSettings() {
    const lines = ($('sovNpcLines')?.value || '').split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
    state.world.npc_lines = lines.length ? lines : DEFAULT_NPC_LINES.slice();
    state.world.max_characters = Math.max(0, Math.min(20, Number($('sovNpcMaxRange')?.value) || 5));
    state.world.dialogue_interval_sec = Math.max(4, Math.min(300, Number($('sovNpcSpeedRange')?.value) || 18));
    try { localStorage.setItem(WORLD_CACHE_KEY, JSON.stringify(state.world)); } catch (_) {}
    let savedDb = false;
    const sb = getSupabase();
    if (sb && typeof sb.from === 'function') {
      try {
        const { error } = await sb.from('world_settings').upsert({
          id: 1, npc_enabled: !!state.world.npc_enabled, max_characters: state.world.max_characters,
          npc_mode: state.world.npc_mode, dialogue_interval_sec: state.world.dialogue_interval_sec,
          npc_lines: state.world.npc_lines, updated_at: new Date().toISOString(), updated_by: state.adminName
        }, { onConflict: 'id' });
        if (!error) savedDb = true;
      } catch (_) {}
    }
    await broadcastAdminAction({ type: 'config_updated', config: state.world });
    updateBadgesAndOverview();
    sovToast(savedDb ? '⚡ Đã lưu world_settings & đồng bộ NPC!' : '⚡ Đã bắn Broadcast đồng bộ NPC tức thì!');
  }

  async function refreshProStats() {
    let count = 0;
    const sb = getSupabase();
    if (sb && typeof sb.from === 'function') {
      try {
        const nowIso = new Date().toISOString();
        const res = await sb.from('subscriptions').select('user_id,pro_expires_at').eq('plan', 'pro');
        if (res && Array.isArray(res.data)) {
          count = res.data.filter((r) => !r.pro_expires_at || new Date(r.pro_expires_at).toISOString() > nowIso).length;
        }
      } catch (_) {}
    }
    if (!count) state.presenceMap.forEach((p) => { if (p && p.pro) count++; });
    state.proCount = count;
    updateBadgesAndOverview();
  }

  async function loadLegacySystemData() {
    const [uRes, aRes, kRes] = await Promise.all([
      apiRequest('/api/admin/users').catch(() => ({ users: [] })),
      apiRequest('/api/admin/alerts').catch(() => ({ alerts: [] })),
      apiRequest('/api/admin/knowledge').catch(() => ({ topics: [] }))
    ]);
    state.sysUsers = Array.isArray(uRes.users) ? uRes.users : [];
    state.sysAlerts = Array.isArray(aRes.alerts) ? aRes.alerts : [];
    state.sysTopics = Array.isArray(kRes.topics) ? kRes.topics : [];
    updateBadgesAndOverview();
    renderUsersTable();
    renderAlertsAndRag();
  }

  /* -------------------- 4. MODULE AI GIÁM SÁT (CLOUDFLARE 7 SLOTS) -------------------- */
  function aliasText(text) {
    return String(text || '').replace(/HS-[0-9A-F]{8}/g, (m) => state.ai.aliasMap[m] ? (m + ' (@' + state.ai.aliasMap[m] + ')') : m);
  }
  function flattenFacts(value, path, rows) {
    if (Array.isArray(value)) {
      if (!value.length) rows.push([path, '(trống)']);
      value.forEach((item, i) => flattenFacts(item, path + '[' + (i + 1) + ']', rows));
    } else if (value && typeof value === 'object') {
      Object.keys(value).forEach((k) => flattenFacts(value[k], path ? (path + ' › ' + k) : k, rows));
    } else {
      rows.push([path, value === null || value === undefined ? 'không có dữ liệu' : (typeof value === 'boolean' ? (value ? 'có' : 'không') : value)]);
    }
  }

  async function loadAiMonitorAll(showMsg) {
    try {
      const [stData, teleData, factsData] = await Promise.all([
        apiRequest('/api/admin/ai-monitor/state').catch((e) => ({ _err: e.message })),
        apiRequest('/api/admin/ai-monitor/telemetry').catch(() => null),
        apiRequest('/api/admin/ai-monitor/facts').catch(() => null)
      ]);
      if (stData && !stData._err) {
        state.ai.switchInfo = stData.switch || null;
        state.ai.pool = stData.pool || null;
      }
      if (teleData) state.ai.tele = teleData;
      if (factsData) {
        state.ai.facts = factsData.facts || null;
        state.ai.aliasMap = factsData.alias_map || {};
      }
      state.ai.loaded = true;
      renderAiMonitorPane();
      updateBadgesAndOverview();
      if (showMsg) sovToast('🤖 Đã cập nhật dữ liệu AI Giám sát & 7 slot Cloudflare!');
    } catch (e) {
      sovToast('⚠️ AI Giám sát: ' + e.message);
    }
  }

  async function toggleAiSwitch() {
    if (state.ai.busy || !state.ai.switchInfo) return;
    const next = !state.ai.switchInfo.enabled;
    const ok = window.confirm(next
      ? 'Bật AI Giám sát (Cloudflare Qwen3.8 27B)? AI chỉ đọc số liệu server tính, không có quyền sửa/xóa/khóa.'
      : 'Tắt AI Giám sát? Mọi lệnh gọi AI sẽ bị chặn ngay ở server để tiết kiệm hạn mức.');
    if (!ok) return;
    state.ai.busy = true;
    renderAiMonitorPane();
    try {
      const data = await apiRequest('/api/admin/ai-monitor/switch', { method: 'POST', body: JSON.stringify({ enabled: next }) });
      state.ai.switchInfo = data.switch || { enabled: next };
      sovToast(next ? '✅ Đã BẬT AI Giám sát!' : '⏸️ Đã TẮT AI Giám sát!');
    } catch (e) {
      sovToast('❌ ' + e.message);
    } finally {
      state.ai.busy = false;
      renderAiMonitorPane();
      updateBadgesAndOverview();
    }
  }

  async function pingAiPool() {
    if (state.ai.busy) return;
    state.ai.busy = true;
    renderAiMonitorPane();
    sovToast('⏳ Đang kiểm tra 7 tài khoản Cloudflare Workers AI…');
    try {
      const data = await apiRequest('/api/admin/cloudflare-pool/ping', { method: 'POST', body: '{}' }, 120000);
      state.ai.pool = data;
      const good = (data.results || []).filter((r) => r.result === 'ok').length;
      sovToast('☁️ Kết quả Ping: ' + good + '/' + (data.results || []).length + ' tài khoản sẵn sàng!');
    } catch (e) {
      sovToast('❌ Ping thất bại: ' + e.message);
    } finally {
      state.ai.busy = false;
      renderAiMonitorPane();
    }
  }

  async function askAiMonitor(intent, label) {
    if (state.ai.busy) return;
    const inp = $('v2AiQuestion');
    const typed = (inp?.value || '').trim();
    if (!intent && !typed) { sovToast('Nhập câu hỏi hoặc bấm 1 nút lệnh nhanh nhé!'); return; }
    state.ai.messages.push({ kind: 'user', text: label || typed });
    if (!intent && inp) inp.value = '';
    state.ai.busy = true;
    renderAiMonitorPane();
    try {
      const data = await apiRequest('/api/admin/ai-monitor/ask', {
        method: 'POST',
        body: JSON.stringify({ intent: intent || '', question: typed })
      }, 170000);
      if (data.alias_map) state.ai.aliasMap = data.alias_map;
      if (data.facts) state.ai.facts = data.facts;
      const v = data.verification;
      const note = (v ? (v.ok ? '✅ Đã đối chiếu ' + v.checked + ' con số khớp server' : '⚠️ Số chưa khớp: ' + (v.unmatched || []).join(', ')) : '')
        + (data.retrieved_at ? ' · 🕒 ' + data.retrieved_at : '')
        + (data.slot ? ' · Slot #' + data.slot : '');
      state.ai.messages.push({ kind: 'ai', text: aliasText(data.analysis || '(Trống)'), meta: note });
      void loadAiMonitorAll(false);
    } catch (e) {
      state.ai.messages.push({ kind: 'err', text: '❌ ' + e.message });
    } finally {
      state.ai.busy = false;
      renderAiMonitorPane();
    }
  }

  function renderAiMonitorPane() {
    const swHost = $('v2AiSwitchCard');
    const poolHost = $('v2AiPoolCard');
    const teleHost = $('v2AiTeleCard');
    const factsHost = $('v2AiFactsCard');
    const logHost = $('v2AiChatLog');
    const on = !!(state.ai.switchInfo && state.ai.switchInfo.enabled === true);

    if (swHost) {
      const info = state.ai.switchInfo;
      swHost.className = 'sov-master-switch' + (on ? '' : ' is-off');
      swHost.innerHTML = `
        <div>
          <h3 class="sov-card-title">🤖 Công Tắc AI Giám Sát (Cloudflare · Qwen3.8 27B)</h3>
          <p class="sov-card-sub">${info
            ? (on ? 'ĐANG BẬT — AI đọc số liệu thật do server đếm (mã ẩn danh), tách biệt hoàn toàn API key người dùng.'
                  : 'ĐANG TẮT — Mọi lệnh gọi AI bị chặn ở tầng thấp nhất, không tốn hạn mức Cloudflare.')
            : 'Đang kết nối /api/admin/ai-monitor/state… (Nếu báo 404, hãy chắc chắn server đã nạp cloudflare_admin_pool.py).'}</p>
        </div>
        <div class="sov-row-inline">
          <button type="button" class="sov-btn sov-btn-sm" id="v2AiReloadBtn" ${state.ai.busy ? 'disabled' : ''}>↻ Làm mới</button>
          <button type="button" class="sov-switch-btn" id="v2AiToggleBtn" ${(!info || state.ai.busy) ? 'disabled' : ''}>${on ? '⚡ ĐANG BẬT (ON)' : '⛔ ĐANG TẮT (OFF)'}</button>
        </div>`;
    }

    if (poolHost) {
      const p = state.ai.pool;
      if (!p) {
        poolHost.innerHTML = '<div class="sov-empty">Chưa tải được trạng thái 7 tài khoản Cloudflare Workers AI.</div>';
      } else {
        const slots = p.slots || [];
        poolHost.innerHTML = `
          <div class="sov-card-head">
            <div>
              <h3 class="sov-card-title">☁️ Cụm 7 Tài Khoản Cloudflare Workers AI</h3>
              <p class="sov-card-sub">Xoay vòng tự động khi hết hạn mức hoặc gặp lỗi.</p>
            </div>
            <div class="sov-row-inline">
              <span class="sov-tag ${p.ready_slots > 0 ? 'sov-tag-green' : 'sov-tag-red'}">${esc(p.configured_slots || 0)}/${esc(p.expected_slots || 7)} nạp · ${esc(p.ready_slots || 0)} sẵn sàng</span>
              <button type="button" class="sov-btn sov-btn-cyan sov-btn-sm" id="v2AiPingBtn" ${(!on || state.ai.busy) ? 'disabled' : ''}>⚡ Ping 7 tài khoản</button>
            </div>
          </div>
          <div class="sov-table-wrap">
            <table class="sov-table">
              <thead><tr><th>Slot</th><th>Account</th><th>Trạng thái</th><th>Nghỉ (s)</th><th>OK</th><th>Lỗi</th><th>Lỗi gần nhất</th></tr></thead>
              <tbody>
                ${slots.length ? slots.map((s) => `
                  <tr>
                    <td><b>#${esc(s.slot)}</b></td>
                    <td style="font-family:var(--v2-mono)">…${esc(s.account_tail || '----')}</td>
                    <td><span class="sov-tag ${s.state === 'ready' ? 'sov-tag-green' : 'sov-tag-pro'}">${s.state === 'ready' ? 'Sẵn sàng' : 'Đang nghỉ'}</span></td>
                    <td>${esc(s.cooldown_seconds ?? 0)}</td>
                    <td style="color:var(--v2-green);font-weight:700">${esc(s.ok ?? 0)}</td>
                    <td style="color:var(--v2-red);font-weight:700">${esc(s.fail ?? 0)}</td>
                    <td>${esc(s.last_error || '—')}</td>
                  </tr>`).join('') : '<tr><td colspan="7" class="sov-empty">Chưa cấu hình ADMIN_CLOUDFLARE_TOKEN_1..7 trong .env</td></tr>'}
              </tbody>
            </table>
          </div>`;
      }
    }

    if (teleHost) {
      const t = state.ai.tele;
      if (!t || !t.hieu_suat_mo_hinh) {
        teleHost.innerHTML = '<div class="sov-empty">Chưa có dữ liệu hiệu suất mô hình hôm nay.</div>';
      } else {
        const h = t.hieu_suat_mo_hinh;
        const r = t.thoi_gian_tiep_can_ho_tro || {};
        const models = h.mo_hinh || [];
        teleHost.innerHTML = `
          <div class="sov-card-head">
            <div>
              <h3 class="sov-card-title">⚡ Hiệu Suất Mô Hình & Thời Gian Tiếp Cận Hỗ Trợ</h3>
              <p class="sov-card-sub">Đo trực tiếp từ nhật ký lượt gọi hôm nay (${esc(h.ngay || vnTodayIso())}).</p>
            </div>
            <div class="sov-row-inline">
              <span class="sov-tag sov-tag-cyan">Tiếp cận TB: ${r.trung_binh_phut == null ? 'chưa đo' : esc(r.trung_binh_phut) + ' phút'}</span>
              <span class="sov-tag ${(r.chua_tiep_nhan || 0) > 0 ? 'sov-tag-red' : 'sov-tag-green'}">SOS: ${esc(r.da_tiep_nhan ?? 0)}/${esc(r.so_canh_bao_khan ?? 0)} đã xử lý</span>
            </div>
          </div>
          ${models.length ? `
            <div class="sov-table-wrap">
              <table class="sov-table">
                <thead><tr><th>Mô hình</th><th>Lượt gọi</th><th>Độ trễ TB (ms)</th><th>p95 (ms)</th><th>Phân tải</th><th>Lỗi</th><th>Chuyển tuyến</th></tr></thead>
                <tbody>
                  ${models.map((m) => `
                    <tr>
                      <td style="font-family:var(--v2-mono);font-weight:700">${esc(m.ten)}</td>
                      <td><b>${esc(m.so_luot)}</b></td>
                      <td><span class="sov-tag ${m.muc_do_tre === 'do' ? 'sov-tag-red' : (m.muc_do_tre === 'vang' ? 'sov-tag-pro' : 'sov-tag-green')}">${m.do_tre_trung_binh_ms == null ? '—' : esc(m.do_tre_trung_binh_ms)}</span></td>
                      <td>${m.do_tre_p95_ms == null ? '—' : esc(m.do_tre_p95_ms)}</td>
                      <td><b>${esc(m.ty_le_phan_tai_phan_tram)}%</b></td>
                      <td>${esc(m.so_loi)}</td>
                      <td>${esc(m.so_chuyen_tuyen)}</td>
                    </tr>`).join('')}
                </tbody>
              </table>
            </div>` : '<div class="sov-empty">Hôm nay chưa có lượt gọi mô hình nào được ghi nhận.</div>'}`;
      }
    }

    if (factsHost) {
      if (!state.ai.facts) {
        factsHost.innerHTML = '<div class="sov-empty">Chưa tải được bảng số liệu thật từ /api/admin/ai-monitor/facts.</div>';
      } else {
        const rows = [];
        flattenFacts(state.ai.facts, '', rows);
        factsHost.innerHTML = `
          <div class="sov-card-head">
            <div>
              <h3 class="sov-card-title">📊 Bảng Số Liệu Thật Do Server Đếm (Không Qua AI)</h3>
              <p class="sov-card-sub">Số tài khoản, DASS-21, cảnh báo, API key & lỗi hệ thống — tin tuyệt đối vào bảng này.</p>
            </div>
          </div>
          <div class="sov-table-wrap" style="max-height:300px;overflow-y:auto">
            <table class="sov-table">
              <thead><tr><th>Chỉ số hệ thống</th><th>Giá trị</th></tr></thead>
              <tbody>
                ${rows.map(([k, v]) => `<tr><td style="font-family:var(--v2-mono);font-size:11.5px;color:var(--v2-muted)">${esc(String(k).replace(/_/g, ' '))}</td><td><b>${esc(typeof v === 'string' ? aliasText(v) : v)}</b></td></tr>`).join('')}
              </tbody>
            </table>
          </div>`;
      }
    }

    if (logHost) {
      if (!state.ai.messages.length) {
        logHost.innerHTML = '<div class="sov-empty">Bấm 1 nút lệnh nhanh hoặc đặt câu hỏi để AI Giám sát phân tích dữ liệu thật ngay lúc này.</div>';
      } else {
        logHost.innerHTML = state.ai.messages.map((m) => `
          <div class="ai-msg ${esc(m.kind)}">
            <div>${esc(m.text)}</div>
            ${m.meta ? `<div style="font-size:11px;opacity:.75;margin-top:6px">${esc(m.meta)}</div>` : ''}
          </div>`).join('');
        logHost.scrollTop = logHost.scrollHeight;
      }
    }

    renderPerAiCards();
    renderAiControlCard();
    state.shellEl?.querySelectorAll('[data-ai-need-on="1"]').forEach((b) => {
      b.disabled = !on || state.ai.busy;
    });
  }

  /* -------------------- 4B. SỐ LIỆU CỤ THỂ TỪNG CON AI · LIÊN KẾT BOT/NHÀ · MAP & ROAD STUDIO -------------------- */
  function loadWorldTelemetry() {
    if (window.HAN_COMMERCE && typeof window.HAN_COMMERCE.getAdminSnapshot === 'function') {
      state.worldSnap = window.HAN_COMMERCE.getAdminSnapshot();
    } else {
      try {
        const raw = JSON.parse(localStorage.getItem(WORLD_TELE_KEY) || 'null');
        if (raw && typeof raw === 'object') state.worldSnap = raw;
      } catch (_) {}
      if (state.bc) { try { state.bc.postMessage({ ev: 'request_world_snapshot' }); } catch (_) {} }
    }
    return state.worldSnap;
  }

  const CLONE_TEMPLATES = [
    { kind: 'han_cinema_bld',       name: '🎬 Rạp Chiếu Phim IMAX',       col: '#b91c1c' },
    { kind: 'hantech_factory_bld',  name: '🔬 Nhà máy Chip HânTech',      col: '#0284c7' },
    { kind: 'supply_depot_bld',     name: '🚛 Kho Đầu Mối Container',     col: '#0f766e' },
    { kind: 'cafe_branch',          name: '☕ Quán Café Chi nhánh',        col: '#b45309' },
    { kind: 'restaurant_branch',    name: '🍜 Nhà hàng & Khách sạn',      col: '#dc2626' },
    { kind: 'post_office_bld',      name: '📮 Bưu điện & Trạm Shipper',   col: '#ea580c' },
    { kind: 'culture_center_bld',   name: '🏛️ Trung tâm Văn hóa',         col: '#991b1b' },
    { kind: 'realestate_court_bld', name: '⚖️ Sàn BĐS & Tòa án nhỏ',      col: '#1e40af' },
    { kind: 'vet_clinic_wing',      name: '🩺 Phòng khám Thú y & Spa',    col: '#059669' },
    { kind: 'cathedral_bld',        name: '⛪ Nhà thờ Lớn',               col: '#475569' },
    { kind: 'pagoda_bld',           name: '🛕 Chùa An Lạc',               col: '#ca8a04' }
  ];

  async function loadMapStudio() {
    try {
      const raw = JSON.parse(localStorage.getItem(MAP_STUDIO_KEY) || 'null');
      if (raw && typeof raw === 'object') {
        if (Array.isArray(raw.roads) && raw.roads.length) state.mapStudio.roads = raw.roads;
        if (Array.isArray(raw.zones)) state.mapStudio.zones = raw.zones;
        if (Array.isArray(raw.houses)) state.mapStudio.houses = raw.houses;
        if (Array.isArray(raw.clones)) state.mapStudio.clones = raw.clones;
      }
    } catch (_) {}
    const sb = getSupabase();
    if (sb && typeof sb.from === 'function') {
      try {
        const res = await sb.from('world_map_studio').select('*').eq('id', 1).maybeSingle();
        if (res && res.data) {
          const d = res.data;
          if (Array.isArray(d.roads) && d.roads.length) state.mapStudio.roads = d.roads;
          if (Array.isArray(d.zones)) state.mapStudio.zones = d.zones;
          if (Array.isArray(d.houses)) state.mapStudio.houses = d.houses;
          if (Array.isArray(d.clones)) state.mapStudio.clones = d.clones;
          if (d.laws && typeof d.laws === 'object' && Object.keys(d.laws).length) {
            state.laws = { ...state.laws, ...d.laws };
          }
          if (Array.isArray(d.restricted_zones)) state.restrictedZones = d.restricted_zones;
          if (d.ai_config && typeof d.ai_config === 'object' && Object.keys(d.ai_config).length) {
            state.aiControl = { ...state.aiControl, ...d.ai_config };
          }
          state.mapStudio.syncedCloud = true;
          try { localStorage.setItem(MAP_STUDIO_KEY, JSON.stringify(d)); } catch (_) {}
        }
      } catch (_) {}
    }
    if (state.activeTab === 'map') renderMapStudioPane();
  }

  async function saveAndSyncMapStudio(msg) {
    const payload = {
      roads: state.mapStudio.roads,
      zones: state.mapStudio.zones,
      houses: state.mapStudio.houses,
      clones: state.mapStudio.clones,
      laws: state.laws,
      restricted_zones: state.restrictedZones,
      ai_config: state.aiControl,
      updated_at: new Date().toISOString(),
      updated_by: state.adminName
    };
    try { localStorage.setItem(MAP_STUDIO_KEY, JSON.stringify(payload)); } catch (_) {}

    // 1. Lưu lên bảng Supabase world_map_studio để MỌI người dùng trên mọi thiết bị đều tải về được!
    let savedCloud = false;
    const sb = getSupabase();
    if (sb && typeof sb.from === 'function') {
      try {
        const { error } = await sb.from('world_map_studio').upsert({ id: 1, ...payload }, { onConflict: 'id' });
        if (!error) savedCloud = true;
      } catch (_) {}
    }
    state.mapStudio.syncedCloud = savedCloud;

    // 2. Áp dụng ngay trên tab hiện tại (nếu đang mở chung) & bắn Broadcast Realtime tới toàn bộ người chơi
    if (window.HAN_COMMERCE && typeof window.HAN_COMMERCE.applyMapStudio === 'function') {
      window.HAN_COMMERCE.applyMapStudio(payload);
    }
    await broadcastAdminAction({ type: 'map_studio_updated', studio: payload });
    renderMapStudioPane();
    sovToast((msg || '🗺️ Đã cập nhật Bản đồ!') + (savedCloud ? ' (☁️ Đã đồng bộ mọi người dùng qua Supabase!)' : ' (🟡 Đã lưu local — chạy SQL Supabase để đồng bộ toàn server!)'));
  }

  function renderPerAiCards() {
    const host = $('v2PerAiCards');
    if (!host) return;
    const teleModels = state.ai.tele?.hieu_suat_mo_hinh?.mo_hinh || [];
    const pool = state.ai.pool || {};
    const swOn = !!(state.ai.switchInfo && state.ai.switchInfo.enabled);
    const compSum = (window.HAN_COMPUTER && typeof window.HAN_COMPUTER.getSummary === 'function') ? window.HAN_COMPUTER.getSummary() : null;

    // Gộp danh sách mô hình thực tế từ telemetry + các con AI lõi của hệ thống Hân AI
    const catalog = [
      { key: 'qwen',      name: '🛡️ Qwen3.8 27B (AI Giám sát)', provider: 'Cloudflare 7 Slots', match: /qwen|cloudflare/i, status: swOn ? 'ĐANG BẬT' : 'ĐANG TẮT', okCls: swOn ? 'sov-tag-green' : 'sov-tag-red', extra: (pool.ready_slots ?? 0) + '/' + (pool.expected_slots ?? 7) + ' slots sẵn sàng' },
      { key: 'gemini',    name: '✨ Gemini (Tư vấn & Suy luận)', provider: 'Google AI Studio',   match: /gemini/i,          status: 'Trực tuyến', okCls: 'sov-tag-cyan', extra: 'Multi-model routing' },
      { key: 'groq',      name: '⚡ Groq Llama (Phản hồi nhanh)',provider: 'Groq Cloud',         match: /groq|llama/i,      status: 'Trực tuyến', okCls: 'sov-tag-green', extra: 'Độ trễ thấp' },
      { key: 'rag',       name: '📚 Self-RAG + Knowledge Graph', provider: 'Kho tri thức nội bộ',match: /rag|knowledge/i,   status: (state.sysTopics.length || 0) + ' chủ đề', okCls: 'sov-tag-cyan', extra: 'Đối chiếu tâm lý' },
      { key: 'tts',       name: '🔊 Edge-TTS (Giọng đọc AI)',    provider: 'Neural Voice',       match: /tts|voice/i,       status: 'Sẵn sàng',   okCls: 'sov-tag-green', extra: '0₫ miễn phí' },
      { key: 'assistant', name: '💼 Hân Assistant 0₫ (Kế toán)', provider: 'OS Laptop/PC 2D',    match: /assistant/i,       status: 'Hoạt động',  okCls: 'sov-tag-pro', extra: compSum ? ('Thu +' + (compSum.totalIn || 0) + ' · Chi -' + (compSum.totalOut || 0)) : 'Tự ghi sổ Thu-Chi' }
    ];

    const usedTele = new Set();
    const cards = catalog.map((c) => {
      const m = teleModels.find((x, i) => !usedTele.has(i) && c.match.test(String(x.ten || '')));
      if (m) usedTele.add(teleModels.indexOf(m));
      const calls = m ? (Number(m.so_luot) || 0) : (c.key === 'qwen' ? ((pool.slots || []).reduce((s, x) => s + (Number(x.ok) || 0) + (Number(x.fail) || 0), 0)) : 0);
      const errs = m ? (Number(m.so_loi) || 0) : (c.key === 'qwen' ? ((pool.slots || []).reduce((s, x) => s + (Number(x.fail) || 0), 0)) : 0);
      const okRate = calls > 0 ? Math.max(0, Math.round(((calls - errs) / calls) * 100)) : 100;
      const avgMs = m && m.do_tre_trung_binh_ms != null ? (m.do_tre_trung_binh_ms + ' ms') : '—';
      const share = m ? (m.ty_le_phan_tai_phan_tram + '%') : '—';
      return { ...c, calls, errs, okRate, avgMs, share };
    });

    // Thêm bất kỳ model thực tế nào khác trong telemetry chưa khớp catalog
    teleModels.forEach((m, i) => {
      if (usedTele.has(i)) return;
      const calls = Number(m.so_luot) || 0, errs = Number(m.so_loi) || 0;
      cards.push({
        name: '🧠 ' + String(m.ten || 'Model'),
        provider: 'Live Telemetry',
        status: m.muc_do_tre === 'do' ? 'Chậm' : 'Ổn định',
        okCls: m.muc_do_tre === 'do' ? 'sov-tag-red' : 'sov-tag-green',
        calls, errs,
        okRate: calls > 0 ? Math.round(((calls - errs) / calls) * 100) : 100,
        avgMs: m.do_tre_trung_binh_ms != null ? (m.do_tre_trung_binh_ms + ' ms') : '—',
        share: (m.ty_le_phan_tai_phan_tram ?? 0) + '%',
        extra: 'Chuyển tuyến: ' + (m.so_chuyen_tuyen ?? 0)
      });
    });

    host.innerHTML = cards.map((c) => `
      <div class="v2-ai-card">
        <div class="v2-ai-head">
          <div class="v2-ai-name">${esc(c.name)}</div>
          <span class="sov-tag ${c.okCls}">${esc(c.status)}</span>
        </div>
        <div style="font-size:11px;color:var(--v2-muted)">${esc(c.provider)} · ${esc(c.extra)}</div>
        <div class="v2-ai-meta">
          <span>Lượt gọi: <b>${esc(c.calls)}</b></span>
          <span>Độ trễ TB: <b>${esc(c.avgMs)}</b></span>
          <span>Lỗi: <b style="color:${c.errs > 0 ? 'var(--v2-red)' : 'var(--v2-green)'}">${esc(c.errs)}</b></span>
          <span>Phân tải: <b>${esc(c.share)}</b></span>
        </div>
        <div class="v2-meter"><i style="width:${c.okRate}%"></i></div>
      </div>`).join('');
  }

  function renderBotsAndLinksPane() {
    const snap = loadWorldTelemetry();
    const kpiBox = $('v2BotsKpi');
    const bizBox = $('v2BotsBizBox');
    const houseBox = $('v2BotsHouseBox');
    const listBox = $('v2BotsTableBox');

    if (!snap) {
      if (kpiBox) kpiBox.innerHTML = '<div class="sov-empty">Chưa nhận được sóng từ Thế giới 2D. Hãy mở game Hân Academy (cùng trình duyệt) để Admin liên kết số liệu 52 Bot theo thời gian thực!</div>';
      if (bizBox) bizBox.innerHTML = '';
      if (houseBox) houseBox.innerHTML = '';
      if (listBox) listBox.innerHTML = '';
      return;
    }

    const t = snap.totals || {};
    if (kpiBox) {
      kpiBox.innerHTML = `
        <div class="v2-kpi-grid">
          <div class="sov-card v2-kpi"><div class="v2-kpi-top"><div class="v2-kpi-ico">🛍️</div><span class="sov-tag sov-tag-cyan">Khách hàng</span></div><div class="v2-kpi-val">${esc(t.customerBots || 0)}</div><div class="v2-kpi-lbl">Bot Khách (Mua: ${esc(t.totalBotSales || 0)})</div></div>
          <div class="sov-card v2-kpi"><div class="v2-kpi-top"><div class="v2-kpi-ico">☕</div><span class="sov-tag sov-tag-green">Phục vụ</span></div><div class="v2-kpi-val">${esc(t.serviceBots || 0)}</div><div class="v2-kpi-lbl">Bot Phục vụ bưng đồ</div></div>
          <div class="sov-card v2-kpi"><div class="v2-kpi-top"><div class="v2-kpi-ico">🛵</div><span class="sov-tag sov-tag-pro">Giao hàng</span></div><div class="v2-kpi-val">${esc(t.shipperBots || 0)}</div><div class="v2-kpi-lbl">Bot Shipper (Đơn: ${esc(t.shopiOrdersDone || 0)})</div></div>
          <div class="sov-card v2-kpi"><div class="v2-kpi-top"><div class="v2-kpi-ico">🏛️</div><span class="sov-tag sov-tag-cyan">Cư dân TP</span></div><div class="v2-kpi-val">${esc(t.residentBots || 0)}</div><div class="v2-kpi-lbl">6 Bot Nhà nước · 6 Học sinh</div></div>
        </div>`;
    }

    if (bizBox) {
      const vs = snap.venues || [];
      bizBox.innerHTML = `
        <div class="sov-table-wrap">
          <table class="sov-table">
            <thead><tr><th>Cơ sở kinh doanh</th><th>Chủ điều hành (Liên kết User ↔ Bot)</th><th>Kho NL</th><th>Doanh thu Bot</th><th>Lãi / Lỗ</th><th>Khai báo NN</th></tr></thead>
            <tbody>
              ${vs.map((v) => {
                const b = v.biz || {};
                const isPlayer = b.owner === 'player';
                return `<tr>
                  <td><b>${esc(v.name)}</b><br><small style="color:var(--v2-muted)">Tọa độ (${esc(v.tx)}, ${esc(v.ty)})</small></td>
                  <td>${isPlayer ? '<span class="sov-tag sov-tag-green">👤 Người dùng điều hành</span>' : `<span class="sov-tag">🤖 ${esc(b.botMgr || 'Bot quản lý')}</span>`}</td>
                  <td style="font-family:var(--v2-mono);font-weight:700">${esc(v.stock)}</td>
                  <td style="color:var(--v2-green);font-weight:700">+${Number(v.rev || 0).toLocaleString('vi-VN')} Xu</td>
                  <td><b style="color:var(--v2-green)">+${Number(b.totalProfit || 0)}</b> / <b style="color:var(--v2-red)">-${Number(b.totalLoss || 0)}</b></td>
                  <td>${b.declared ? `<span class="sov-tag sov-tag-cyan">${esc(b.taxCode)}</span>` : '<span class="sov-tag sov-tag-pro">Chưa khai báo</span>'}</td>
                </tr>`;
              }).join('')}
            </tbody>
          </table>
        </div>`;
    }

    if (houseBox) {
      const hs = snap.houses || [];
      houseBox.innerHTML = hs.map((h) => `
        <div class="sov-player-row">
          <div>
            <div class="sov-player-name">
              <span>🏠 ${h.lotNo ? '[' + esc(h.lotNo) + '] ' : ''}${esc(h.name)}</span>
              <code>(${esc(h.tx)}, ${esc(h.ty)})</code>
              ${h.occupiedByPlayer ? '<span class="sov-tag sov-tag-pro">👤 Đã có Người dùng ở</span>' : '<span class="sov-tag sov-tag-green">🟢 Nhà trống (Bot ở tối)</span>'}
            </div>
            <div class="sov-player-sub">Bot gắn với nhà: ${(h.botsAssigned || []).map((b) => esc(b.label) + ' [' + esc(b.mode) + ']').join(' · ') || 'Không có'}</div>
          </div>
          <div class="sov-row-inline">
            ${h.occupiedByPlayer
              ? `<button type="button" class="sov-btn sov-btn-sm" data-house-act="release" data-hid="${esc(h.id)}">🔄 Trả nhà trống</button>`
              : `<button type="button" class="sov-btn sov-btn-gold sov-btn-sm" data-house-act="claim" data-hid="${esc(h.id)}">👤 Người dùng vào (Dọn Bot → KS/CC)</button>`}
          </div>
        </div>`).join('');
    }

    if (listBox) {
      const allBots = [
        ...(snap.residents || []).map((r) => ({ group: 'resident', name: r.label, role: r.role === 'gov' ? 'Bot Nhà nước' : 'Bot Học sinh', pos: `(${r.tx}, ${r.ty})`, status: r.mode === 'shelter' ? '🏨 Đã dọn sang KS/CC' : (r.mode === 'home' ? '🏠 Về nhà ' + r.homeId : '💼 Đang làm/học') })),
        ...(snap.serviceBots || []).map((s) => ({ group: 'service', name: s.name, role: 'Bot Phục vụ', pos: `(${s.tx}, ${s.ty})`, status: s.say + ' @ ' + s.venueId })),
        ...(snap.shipperBots || []).map((sh) => ({ group: 'shipper', name: sh.label, role: 'Bot Shipper', pos: `(${sh.tx}, ${sh.ty})`, status: `🛵 Giao → ${sh.dest} (${sh.progress}%)` })),
        ...(snap.bots || []).map((b) => ({ group: 'customer', name: b.label + ' #' + (b.id + 1), role: 'Bot Khách hàng', pos: `(${b.tx}, ${b.ty})`, status: `Ghé ${b.venueId}` + (b.pop ? ' · ' + b.pop : '') })),
        ...(snap.clonedBots || []).map((cb) => ({ group: 'service', name: cb.label, role: 'Bot Chi nhánh nhân đôi', pos: `(${cb.tx}, ${cb.ty})`, status: 'Trực tại ' + cb.bldName }))
      ];
      const filtered = state.botFilter === 'all' ? allBots : allBots.filter((x) => x.group === state.botFilter);
      listBox.innerHTML = `
        <div class="sov-table-wrap" style="max-height:320px;overflow-y:auto">
          <table class="sov-table">
            <thead><tr><th>Con Bot</th><th>Phân nhóm</th><th>Vị trí trên Map</th><th>Hoạt động & Liên kết</th></tr></thead>
            <tbody>
              ${filtered.map((b) => `<tr><td><b>${esc(b.name)}</b></td><td><span class="sov-tag sov-tag-cyan">${esc(b.role)}</span></td><td style="font-family:var(--v2-mono)">${esc(b.pos)}</td><td>${esc(b.status)}</td></tr>`).join('')}
            </tbody>
          </table>
        </div>`;
    }
  }

  /* -------------------- 4C. MAP & ROAD STUDIO (MINI-MAP CANVAS + SỬA / TẠO ĐƯỜNG & KHU VỰC) -------------------- */
  function drawMapStudioCanvas() {
    const cv = $('v2MapCanvas');
    if (!cv) return;
    const g = cv.getContext('2d');
    const W = cv.width, H = cv.height;
    const sx = (tx) => (Number(tx) / 120) * W;
    const sy = (ty) => (Number(ty) / 100) * H;

    // 1. Nền bản đồ City + lưới tọa độ 10x10
    g.fillStyle = '#0f293d';
    g.fillRect(0, 0, W, H);
    // Vùng biển phía Đông (tx > 103)
    g.fillStyle = '#0369a1';
    g.fillRect(sx(103), 0, W - sx(103), H);

    g.strokeStyle = 'rgba(255,255,255,0.06)';
    g.lineWidth = 1;
    for (let x = 0; x <= 120; x += 10) { g.beginPath(); g.moveTo(sx(x), 0); g.lineTo(sx(x), H); g.stroke(); }
    for (let y = 0; y <= 100; y += 10) { g.beginPath(); g.moveTo(0, sy(y)); g.lineTo(W, sy(y)); g.stroke(); }

    // 2. Vẽ toàn bộ đường đi trong Map Studio (chữ L)
    state.mapStudio.roads.forEach((r) => {
      const x1 = sx(r.tx), y1 = sy(r.ty), x2 = sx(r.toX), y2 = sy(r.toY);
      g.strokeStyle = r.style === 'brick' ? '#f59e0b' : (r.style === 'pedestrian' ? '#38bdf8' : '#cbd5e1');
      g.lineWidth = Math.max(3, (Number(r.width) || 28) / 5);
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(x1, y1);
      g.lineTo(x1, y2);
      g.lineTo(x2, y2);
      g.stroke();
      g.fillStyle = '#ffffff';
      g.beginPath(); g.arc(x1, y1, 3, 0, Math.PI * 2); g.fill();
    });

    // 3. Vẽ các khu vực cố định + khu vực Admin tạo mới
    const snap = state.worldSnap;
    const venues = (snap && snap.venues) || [
      { short: 'Chip', tx: 66, ty: 80.5 }, { short: 'Nhà hàng', tx: 32, ty: 92.8 },
      { short: 'Café', tx: 26.5, ty: 62.5 }, { short: 'Rạp Phim', tx: 64, ty: 44.5 }
    ];
    venues.forEach((v) => {
      g.fillStyle = '#0ea5e9';
      g.fillRect(sx(v.tx) - 6, sy(v.ty) - 6, 12, 12);
      g.fillStyle = '#f8fafc'; g.font = 'bold 9px sans-serif'; g.textAlign = 'center';
      g.fillText(v.short, sx(v.tx), sy(v.ty) - 9);
    });

    const houses = (snap && snap.houses) || [];
    houses.forEach((h) => {
      g.fillStyle = h.occupiedByPlayer ? '#facc15' : '#4ade80';
      g.fillRect(sx(h.tx) - 5, sy(h.ty) - 5, 10, 10);
    });

    state.mapStudio.zones.forEach((z) => {
      g.fillStyle = z.col || '#a855f7';
      g.beginPath(); g.arc(sx(z.tx), sy(z.ty), 7, 0, Math.PI * 2); g.fill();
      g.strokeStyle = '#fff'; g.lineWidth = 1.5; g.stroke();
      g.fillStyle = '#fef08a'; g.font = 'bold 9.5px sans-serif'; g.textAlign = 'center';
      g.fillText((z.icon || '📍') + ' ' + z.name, sx(z.tx), sy(z.ty) - 10);
    });

    // Vẽ Nhà & Số Lô Admin mới thêm
    state.mapStudio.houses.forEach((h) => {
      g.fillStyle = h.occupiedByPlayer ? '#facc15' : '#10b981';
      g.fillRect(sx(h.tx) - 6, sy(h.ty) - 6, 12, 12);
      g.strokeStyle = '#fff'; g.lineWidth = 1.2; g.strokeRect(sx(h.tx) - 6, sy(h.ty) - 6, 12, 12);
      g.fillStyle = '#a7f3d0'; g.font = 'bold 9px sans-serif'; g.textAlign = 'center';
      g.fillText(h.lotNo || 'Lô', sx(h.tx), sy(h.ty) - 9);
    });

    // Vẽ Tòa nhà Nhân đôi kèm số lượng Bot
    state.mapStudio.clones.forEach((cb) => {
      g.fillStyle = cb.col || '#f97316';
      g.fillRect(sx(cb.tx) - 8, sy(cb.ty) - 8, 16, 16);
      g.strokeStyle = '#fde047'; g.lineWidth = 1.6; g.strokeRect(sx(cb.tx) - 8, sy(cb.ty) - 8, 16, 16);
      g.fillStyle = '#fde047'; g.font = 'bold 9px sans-serif'; g.textAlign = 'center';
      g.fillText('🏢 ' + cb.name + ' (+' + (cb.botCount || 0) + '🤖)', sx(cb.tx), sy(cb.ty) - 11);
    });

    // 4. Vẽ chấm sống của Bot & Người chơi Online
    if (snap) {
      g.fillStyle = 'rgba(251, 146, 60, 0.85)';
      (snap.bots || []).forEach((b) => { g.fillRect(sx(b.tx) - 1.5, sy(b.ty) - 1.5, 3, 3); });
      g.fillStyle = '#38bdf8';
      (snap.residents || []).forEach((r) => { g.beginPath(); g.arc(sx(r.tx), sy(r.ty), 2.5, 0, Math.PI * 2); g.fill(); });
    }
    state.presenceMap.forEach((p) => {
      const tx = (Number(p.x) || 0) / 32, ty = (Number(p.y) || 0) / 32;
      g.fillStyle = '#4ade80';
      g.beginPath(); g.arc(sx(tx), sy(ty), 4, 0, Math.PI * 2); g.fill();
    });

    // 4B. Vẽ Khu vực Cấm vào (Restricted Zones) trên Mini-map
    (state.restrictedZones || []).forEach((rz) => {
      const rx = sx(rz.tx), ry = sy(rz.ty), rad = Math.max(8, (Number(rz.radius) || 4) / 120 * W);
      g.save();
      g.fillStyle = 'rgba(239, 68, 68, 0.24)';
      g.beginPath(); g.arc(rx, ry, rad, 0, Math.PI * 2); g.fill();
      g.strokeStyle = '#ef4444'; g.lineWidth = 1.6; g.setLineDash([4, 3]);
      g.beginPath(); g.arc(rx, ry, rad, 0, Math.PI * 2); g.stroke();
      g.setLineDash([]);
      g.fillStyle = '#fecaca'; g.font = 'bold 8.5px sans-serif'; g.textAlign = 'center';
      g.fillText('⛔ ' + (rz.name || 'Cấm'), rx, ry + 3);
      g.restore();
    });

    // 5. Xem trước nét vẽ trực tiếp (Ghost Preview khi kéo vẽ đường hoặc rê chuột đặt nhà/tòa)
    const ms = state.mapStudio;
    if (ms.hoverPos) {
      const hx = sx(ms.hoverPos.tx), hy = sy(ms.hoverPos.ty);
      if (ms.pickMode === 'road' && ms.dragStart) {
        const dx1 = sx(ms.dragStart.tx), dy1 = sy(ms.dragStart.ty);
        g.save();
        g.strokeStyle = '#38bdf8'; g.lineWidth = 5; g.setLineDash([7, 5]);
        g.beginPath(); g.moveTo(dx1, dy1); g.lineTo(dx1, hy); g.lineTo(hx, hy); g.stroke();
        g.setLineDash([]);
        g.fillStyle = '#fde047'; g.font = 'bold 10px sans-serif'; g.textAlign = 'center';
        g.fillText(`(${ms.dragStart.tx},${ms.dragStart.ty}) → (${ms.hoverPos.tx},${ms.hoverPos.ty})`, hx, hy - 10);
        g.restore();
      } else {
        g.save();
        g.strokeStyle = ms.pickMode === 'erase' ? '#ef4444' : '#fde047';
        g.lineWidth = 2; g.setLineDash([4, 3]);
        g.beginPath(); g.arc(hx, hy, ms.pickMode === 'erase' ? 14 : 9, 0, Math.PI * 2); g.stroke();
        g.setLineDash([]);
        g.fillStyle = '#fff'; g.font = 'bold 9.5px sans-serif'; g.textAlign = 'center';
        g.fillText(`(${ms.hoverPos.tx}, ${ms.hoverPos.ty})`, hx, hy - 13);
        g.restore();
      }
    }
  }

  function pushMapUndo() {
    const snap = JSON.stringify({
      roads: state.mapStudio.roads, zones: state.mapStudio.zones,
      houses: state.mapStudio.houses, clones: state.mapStudio.clones
    });
    state.mapStudio.undoStack.push(snap);
    if (state.mapStudio.undoStack.length > 20) state.mapStudio.undoStack.shift();
  }

  async function undoMapStudio() {
    if (!state.mapStudio.undoStack.length) { sovToast('Không còn bước nào để hoàn tác.'); return; }
    try {
      const prev = JSON.parse(state.mapStudio.undoStack.pop());
      state.mapStudio.roads = prev.roads || [];
      state.mapStudio.zones = prev.zones || [];
      state.mapStudio.houses = prev.houses || [];
      state.mapStudio.clones = prev.clones || [];
      await saveAndSyncMapStudio('↩️ Đã hoàn tác thao tác bản đồ trước đó!');
    } catch (_) {}
  }

  /* -------------------- 4D. TẶNG XU · THÔNG BÁO HỆ THỐNG · CHAT TRỰC TIẾP VỚI NGƯỜI DÙNG -------------------- */
  function loadAdminChatStorage() {
    try {
      const raw = JSON.parse(localStorage.getItem('han_admin_chat_v1') || 'null');
      if (raw && typeof raw === 'object') {
        state.adminChat.threads = raw.threads || {};
        state.adminChat.giftLog = raw.giftLog || [];
      }
    } catch (_) {}
  }
  function saveAdminChatStorage() {
    try {
      localStorage.setItem('han_admin_chat_v1', JSON.stringify({
        threads: state.adminChat.threads,
        giftLog: state.adminChat.giftLog.slice(0, 30)
      }));
    } catch (_) {}
  }

  const QUICK_REPLIES = [
    'Admin đã tiếp nhận báo lỗi của bạn và đang kiểm tra ngay nhé!',
    'Cảm ơn bạn đã góp ý cho Hân Academy! Chúc bạn học tốt nhé!',
    'Admin đã kiểm tra tài khoản của bạn, mọi thứ đã hoạt động bình thường.',
    'Nếu bạn đang thấy căng thẳng, hãy hít thở sâu nhé — Admin luôn ở đây lắng nghe bạn.'
  ];

  function updateUnreadChatBadge() {
    const total = Object.values(state.unreadChat || {}).reduce((s, n) => s + (Number(n) || 0), 0);
    const b = $('v2BadgeComms');
    if (b) {
      b.textContent = String(total);
      b.style.display = total > 0 ? 'inline-block' : 'none';
    }
  }

  function jumpToHandoffChat(uid) {
    const clean = normUid(uid);
    if (!clean) return;
    state.adminChat.activePeer = clean;
    state.unreadChat[clean] = 0;
    updateUnreadChatBadge();
    switchTab('comms');
    sovToast(`🤝 Đã mở khung chat tiếp quản hỗ trợ @${clean}!`);
  }

  async function saveAiControlConfig(msg) {
    state.aiControl.freeLimit = Math.max(1, Number($('v2AiFreeLim')?.value) || 20);
    state.aiControl.proLimit = Math.max(10, Number($('v2AiProLim')?.value) || 100);
    state.aiControl.systemPromptNote = ($('v2AiSysNote')?.value || '').trim();
    try { localStorage.setItem('han_admin_ai_cfg_v1', JSON.stringify(state.aiControl)); } catch (_) {}
    await saveAndSyncMapStudio(msg || '🤖 Đã lưu & đồng bộ cấu hình điều phối AI!');
    logAudit('🤖 Điều phối AI', `Gemini:${state.aiControl.geminiOn ? 'ON' : 'OFF'} · Groq:${state.aiControl.groqOn ? 'ON' : 'OFF'} · Ép Groq:${state.aiControl.forceGroq ? 'ON' : 'OFF'} · Free:${state.aiControl.freeLimit}/Pro:${state.aiControl.proLimit}`);
    renderAiControlCard();
  }

  function renderAiControlCard() {
    const host = $('v2AiControlCard');
    if (!host) return;
    const c = state.aiControl;
    host.innerHTML = `
      <div class="sov-card-head">
        <div>
          <h3 class="sov-card-title">🎛️ Điều Phối Từng Con AI &amp; Hạn Mức Lượt Hỏi</h3>
          <p class="sov-card-sub">Bật/tắt riêng từng mô hình, ép chuyển tuyến khẩn cấp sang Groq &amp; chỉnh hạn mức Free/Pro.</p>
        </div>
        <button type="button" class="sov-btn sov-btn-gold sov-btn-sm" id="v2AiCtrlSaveBtn">💾 Lưu &amp; Đồng Bộ AI</button>
      </div>
      <div class="sov-row-inline" style="margin-bottom:10px">
        <button type="button" class="sov-btn sov-btn-sm ${c.geminiOn ? 'sov-btn-cyan' : 'sov-btn-red'}" data-ai-tog="geminiOn">✨ Gemini: ${c.geminiOn ? 'BẬT' : 'TẮT'}</button>
        <button type="button" class="sov-btn sov-btn-sm ${c.groqOn ? 'sov-btn-cyan' : 'sov-btn-red'}" data-ai-tog="groqOn">⚡ Groq: ${c.groqOn ? 'BẬT' : 'TẮT'}</button>
        <button type="button" class="sov-btn sov-btn-sm ${c.ttsOn ? 'sov-btn-cyan' : 'sov-btn-red'}" data-ai-tog="ttsOn">🔊 Edge-TTS: ${c.ttsOn ? 'BẬT' : 'TẮT'}</button>
        <button type="button" class="sov-btn sov-btn-sm ${c.ragOn ? 'sov-btn-cyan' : 'sov-btn-red'}" data-ai-tog="ragOn">📚 Self-RAG: ${c.ragOn ? 'BẬT' : 'TẮT'}</button>
        <button type="button" class="sov-btn sov-btn-sm ${c.forceGroq ? 'sov-btn-gold' : ''}" data-ai-tog="forceGroq">🚨 Ép tuyến Groq: ${c.forceGroq ? 'ĐANG ÉP' : 'Tự động'}</button>
      </div>
      <div class="sov-form-grid">
        <div class="sov-field"><span class="sov-field-label">Lượt hỏi Free / ngày</span><input type="number" class="sov-input" id="v2AiFreeLim" min="1" value="${esc(c.freeLimit)}"></div>
        <div class="sov-field"><span class="sov-field-label">Lượt hỏi Pro / ngày</span><input type="number" class="sov-input" id="v2AiProLim" min="10" value="${esc(c.proLimit)}"></div>
        <div class="sov-field"><span class="sov-field-label">Ghi chú System Prompt nhanh</span><input type="text" class="sov-input" id="v2AiSysNote" value="${esc(c.systemPromptNote)}" placeholder="vd: Ưu tiên trả lời ngắn gọn, ấm áp…"></div>
      </div>`;
  }

  function renderCommsPane() {
    loadAdminChatStorage();
    const peersHost = $('v2ChatPeers');
    const logHost = $('v2ChatLog');
    const headHost = $('v2ChatActiveHead');
    const giftLogHost = $('v2GiftLogBox');

    // Gom danh sách người dùng từ sysUsers + presenceMap + các thread đã chat
    const peerSet = new Map();
    (state.sysUsers || []).forEach((u) => {
      const k = normUid(u.username);
      if (k) peerSet.set(k, { uid: k, name: u.display_name || u.username, online: false });
    });
    state.presenceMap.forEach((p) => {
      const k = normUid(p.uid || p.name);
      if (k) peerSet.set(k, { uid: k, name: p.name || k, online: true });
    });
    Object.keys(state.adminChat.threads).forEach((k) => {
      if (!peerSet.has(k)) peerSet.set(k, { uid: k, name: k, online: false });
    });

    const peers = Array.from(peerSet.values());
    if (!state.adminChat.activePeer && peers.length) state.adminChat.activePeer = peers[0].uid;

    if (peersHost) {
      peersHost.innerHTML = peers.length
        ? peers.map((p) => `
          <button type="button" class="v2-peer-btn ${state.adminChat.activePeer === p.uid ? 'is-active' : ''}" data-chat-peer="${esc(p.uid)}">
            <span>${p.online ? '🟢 ' : '👤 '}<b>${esc(p.name)}</b></span>
            <span>${(state.unreadChat[p.uid] || 0) > 0 ? `<span class="v2-unread-dot">${state.unreadChat[p.uid]}</span>` : `<small>@${esc(p.uid)}</small>`}</span>
          </button>`).join('')
        : '<div class="sov-empty">Chưa có danh sách user. Nhập @username vào ô bên dưới để bắt đầu chat!</div>';
    }

    const cur = state.adminChat.activePeer;
    if (headHost) headHost.textContent = cur ? ('💬 Đang chat trực tiếp với @' + cur) : '💬 Chọn người dùng để bắt đầu trò chuyện';

    if (logHost) {
      const msgs = (cur && state.adminChat.threads[cur]) || [];
      logHost.innerHTML = msgs.length
        ? msgs.map((m) => `
          <div class="ai-msg ${m.from === 'admin' ? 'user' : 'ai'}">
            <div>${esc(m.text)}</div>
            <div style="font-size:10.5px;opacity:.72;margin-top:4px">${m.from === 'admin' ? '👑 Admin' : ('@' + esc(cur))} · ${esc(m.at || '')}</div>
          </div>`).join('')
        : '<div class="sov-empty">Chưa có tin nhắn nào với người dùng này. Gõ lời nhắn ở dưới để gửi ngay vào game & điện thoại của họ!</div>';
      logHost.scrollTop = logHost.scrollHeight;
    }

    if (giftLogHost) {
      const gl = state.adminChat.giftLog || [];
      giftLogHost.innerHTML = gl.length
        ? gl.slice(0, 10).map((g) => `<div class="v2-road-item"><span>${esc(g.text)}</span><small style="color:var(--v2-muted)">${esc(g.at)}</small></div>`).join('')
        : '<div class="sov-empty">Chưa có lịch sử tặng Xu / thông báo gần đây.</div>';
    }
  }

  async function sendAdminGiftXu() {
    const mode = $('v2GiftTargetMode')?.value || 'ALL';
    const single = normUid($('v2GiftUser')?.value || '');
    const target = mode === 'SINGLE' ? single : 'ALL';
    const amount = Math.max(1, Math.floor(Number($('v2GiftAmount')?.value) || 0));
    const reason = ($('v2GiftReason')?.value || '').trim() || 'Quà tặng từ Admin';
    if (mode === 'SINGLE' && !single) { sovToast('Nhập @username người nhận Xu!'); return; }
    if (!amount) { sovToast('Nhập số Xu hợp lệ (> 0)!'); return; }

    await broadcastAdminAction({ type: 'gift_xu', target_uid: target, amount, reason });
    // Đồng thời gửi qua Bưu điện Supabase nếu là gửi riêng và đang có Supabase
    const sb = getSupabase();
    if (sb && mode === 'SINGLE' && typeof sb.rpc === 'function') {
      try {
        await sb.rpc('rpc_send_mail', {
          p_from_id: 'admin', p_from_name: '👑 Admin ' + state.adminName, p_to_id: single,
          p_type: 'gift', p_message: reason, p_item_payload: {}, p_xu_gift: amount
        });
      } catch (_) {}
    }
    const at = new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
    state.adminChat.giftLog.unshift({ text: `🎁 Tặng +${amount.toLocaleString('vi-VN')} Xu → ${target === 'ALL' ? 'TẤT CẢ MỌI NGƯỜI' : '@' + target} (${reason})`, at });
    saveAdminChatStorage();
    renderCommsPane();
    sovToast(`🎁 Đã tặng +${amount.toLocaleString('vi-VN')} Xu cho ${target === 'ALL' ? 'toàn bộ người chơi' : '@' + target}!`);
  }

  async function sendAdminSystemNotice() {
    const mode = $('v2NotiTargetMode')?.value || 'ALL';
    const single = normUid($('v2NotiUser')?.value || '');
    const target = mode === 'SINGLE' ? single : 'ALL';
    const level = $('v2NotiLevel')?.value || 'info';
    const message = ($('v2NotiMsg')?.value || '').trim();
    if (mode === 'SINGLE' && !single) { sovToast('Nhập @username người nhận thông báo!'); return; }
    if (!message) { sovToast('Nhập nội dung thông báo hệ thống!'); return; }

    await broadcastAdminAction({ type: 'system_notice', target_uid: target, level, message });
    if (target === 'ALL') {
      await broadcastAdminAction({ type: 'broadcast_notice', message });
    } else {
      try { await apiRequest(`/api/admin/users/${encodeURIComponent(single)}/message`, { method: 'POST', body: JSON.stringify({ text: '[THÔNG BÁO] ' + message }) }); } catch (_) {}
    }
    const at = new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
    state.adminChat.giftLog.unshift({ text: `📢 Thông báo [${level}] → ${target === 'ALL' ? 'MỌI NGƯỜI' : '@' + target}: "${message}"`, at });
    saveAdminChatStorage();
    if ($('v2NotiMsg')) $('v2NotiMsg').value = '';
    renderCommsPane();
    sovToast(`📢 Đã gửi thông báo hệ thống tới ${target === 'ALL' ? 'mọi người' : '@' + target}!`);
  }

  async function sendAdminChatMsg() {
    const manualPeer = normUid($('v2ChatManualUser')?.value || '');
    const peer = manualPeer || state.adminChat.activePeer;
    const inp = $('v2ChatInput');
    const text = (inp?.value || '').trim();
    if (!peer) { sovToast('Chọn người dùng bên trái hoặc nhập @username để chat!'); return; }
    if (!text) return;

    state.adminChat.activePeer = peer;
    if (!state.adminChat.threads[peer]) state.adminChat.threads[peer] = [];
    const at = new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
    state.adminChat.threads[peer].push({ from: 'admin', text, at });
    saveAdminChatStorage();
    if (inp) inp.value = '';
    renderCommsPane();

    // Đẩy đồng thời qua Realtime Broadcast (hiện ngay trên game & Smartphone) + Backend API
    await broadcastAdminAction({ type: 'admin_chat', target_uid: peer, message: text });
    try { await apiRequest(`/api/admin/users/${encodeURIComponent(peer)}/message`, { method: 'POST', body: JSON.stringify({ text }) }); } catch (_) {}
    sovToast(`💬 Đã gửi tin nhắn tới @${peer}!`);
  }

  function renderMapStudioPane() {
    drawMapStudioCanvas();
    const rList = $('v2RoadList');
    if (rList) {
      rList.innerHTML = state.mapStudio.roads.map((r, i) => `
        <div class="v2-road-item">
          <div>
            <b>🛣️ ${esc(r.name)}</b> <span class="sov-tag">${esc(r.style || 'asphalt')}</span><br>
            <code>(${esc(r.tx)}, ${esc(r.ty)}) → (${esc(r.toX)}, ${esc(r.toY)}) · W:${esc(r.width || 28)}px</code>
          </div>
          <div class="sov-row-inline">
            <button type="button" class="sov-btn sov-btn-sm" data-road-edit="${i}">✏️ Sửa</button>
            <button type="button" class="sov-btn sov-btn-red sov-btn-sm" data-road-del="${i}">✕</button>
          </div>
        </div>`).join('');
    }
    const zList = $('v2ZoneList');
    if (zList) {
      zList.innerHTML = state.mapStudio.zones.length
        ? state.mapStudio.zones.map((z, i) => `
          <div class="v2-road-item">
            <div>
              <b>${esc(z.icon || '📍')} ${esc(z.name)}</b> <span class="sov-tag sov-tag-cyan">${esc(z.group || 'Khu mới')}</span><br>
              <code>Tọa độ (${esc(z.tx)}, ${esc(z.ty)})</code>
            </div>
            <button type="button" class="sov-btn sov-btn-red sov-btn-sm" data-zone-del="${i}">✕ Xóa</button>
          </div>`).join('')
        : '<div class="sov-empty">Chưa có khu vực mới nào.</div>';
    }
    const hList = $('v2HouseStudioList');
    if (hList) {
      hList.innerHTML = state.mapStudio.houses.length
        ? state.mapStudio.houses.map((h, i) => `
          <div class="v2-road-item">
            <div>
              <b>🏠 [${esc(h.lotNo)}] ${esc(h.name)}</b> <span class="sov-tag sov-tag-green">${esc(h.price || 300)} Xu</span><br>
              <code>Tọa độ (${esc(h.tx)}, ${esc(h.ty)}) · Tối Bot tự ở nếu trống</code>
            </div>
            <button type="button" class="sov-btn sov-btn-red sov-btn-sm" data-house-del="${i}">✕ Xóa</button>
          </div>`).join('')
        : '<div class="sov-empty">Chưa phân thêm lô nhà mới nào. Chọn chế độ "🏠 Chấm Lô Nhà" trên Mini-map để thêm!</div>';
    }
    const cList = $('v2CloneList');
    if (cList) {
      cList.innerHTML = state.mapStudio.clones.length
        ? state.mapStudio.clones.map((cb, i) => `
          <div class="v2-road-item">
            <div>
              <b>🏢 ${esc(cb.name)}</b> <span class="sov-tag sov-tag-pro">+${esc(cb.botCount || 3)} Bot đi kèm</span><br>
              <code>Mẫu: ${esc(cb.sourceKind)} · Tọa độ (${esc(cb.tx)}, ${esc(cb.ty)})</code>
            </div>
            <button type="button" class="sov-btn sov-btn-red sov-btn-sm" data-clone-del="${i}">✕ Xóa</button>
          </div>`).join('')
        : '<div class="sov-empty">Chưa nhân đôi tòa nhà nào. Chọn tòa mẫu + số Bot rồi chấm vị trí trên Mini-map!</div>';
    }
    const cloudTag = $('v2MapCloudBadge');
    if (cloudTag) {
      const hasSb = !!getSupabase();
      cloudTag.textContent = state.mapStudio.syncedCloud ? '☁️ Đã đồng bộ Supabase (Mọi người dùng đều thấy)' : (hasSb ? '☁️ Sẵn sàng đồng bộ Supabase' : '🟡 Chế độ Local (Điền Supabase để đồng bộ mọi người dùng)');
      cloudTag.className = 'sov-tag ' + (state.mapStudio.syncedCloud ? 'sov-tag-green' : 'sov-tag-pro');
    }
  }

  /* -------------------- 4E. SỨC KHỎE HỆ THỐNG (RAM · BỘ NHỚ WEB · PING · FPS · BACKUP · BẢO TRÌ · AUDIT LOG) -------------------- */
  function logAudit(action, detail) {
    const at = new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    state.health.auditLog.unshift({ at, actor: state.adminName, action, detail });
    state.health.auditLog = state.health.auditLog.slice(0, 40);
    try { localStorage.setItem('han_admin_audit_v1', JSON.stringify(state.health.auditLog)); } catch (_) {}
  }

  function loadAuditAndMaint() {
    try {
      const a = JSON.parse(localStorage.getItem('han_admin_audit_v1') || '[]');
      if (Array.isArray(a)) state.health.auditLog = a;
      const m = JSON.parse(localStorage.getItem('han_maint_mode_v1') || 'null');
      if (m && typeof m === 'object') {
        state.health.maintOn = !!m.enabled;
        if (m.message) state.health.maintMsg = m.message;
      }
    } catch (_) {}
  }

  function calcLocalStorageUsage() {
    let totalBytes = 0;
    const items = [];
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        const v = localStorage.getItem(k) || '';
        const b = (k.length + v.length) * 2;
        totalBytes += b;
        items.push({ key: k, kb: +(b / 1024).toFixed(2) });
      }
    } catch (_) {}
    items.sort((a, b) => b.kb - a.kb);
    return { totalKb: +(totalBytes / 1024).toFixed(1), items };
  }

  async function measureHealthMetrics() {
    loadAuditAndMaint();
    // 1. Storage estimate (Cache + IndexedDB)
    if (navigator.storage && typeof navigator.storage.estimate === 'function') {
      try {
        const est = await navigator.storage.estimate();
        state.health.storageUsedKb = Math.round((est.usage || 0) / 1024);
        state.health.storageQuotaMb = Math.round((est.quota || 0) / (1024 * 1024));
      } catch (_) {}
    }
    // 2. Ping Backend API
    const t0 = performance.now();
    try {
      await fetch(apiBaseUrl('/api/subscription/status'), { headers: buildAdminHeaders(), cache: 'no-store' });
      state.health.apiPingMs = Math.round(performance.now() - t0);
    } catch (_) {
      state.health.apiPingMs = -1;
    }
    // 3. Ping Supabase
    const sbUrl = localStorage.getItem('han_supabase_url') || (window.HAN_SUPABASE_CONFIG && window.HAN_SUPABASE_CONFIG.url) || '';
    const sbKey = localStorage.getItem('han_supabase_anon_key') || (window.HAN_SUPABASE_CONFIG && window.HAN_SUPABASE_CONFIG.anonKey) || '';
    if (sbUrl && sbKey) {
      const t1 = performance.now();
      try {
        await fetch(sbUrl.replace(/\/+$/, '') + '/rest/v1/world_map_studio?id=eq.1&select=id', {
          headers: { apikey: sbKey, Authorization: 'Bearer ' + sbKey }, cache: 'no-store'
        });
        state.health.sbPingMs = Math.round(performance.now() - t1);
      } catch (_) { state.health.sbPingMs = -1; }
    } else {
      state.health.sbPingMs = null;
    }
    renderHealthPane();
  }

  function renderHealthPane() {
    const kpiHost = $('v2HealthKpis');
    const lsHost = $('v2HealthLsTable');
    const maintHost = $('v2HealthMaintCard');
    const auditHost = $('v2HealthAuditList');
    const ls = calcLocalStorageUsage();

    // RAM JS Heap (Chrome/Edge)
    const mem = performance && performance.memory ? performance.memory : null;
    const ramUsedMb = mem ? +(mem.usedJSHeapSize / (1024 * 1024)).toFixed(1) : null;
    const ramLimitMb = mem ? Math.round(mem.jsHeapSizeLimit / (1024 * 1024)) : null;
    const ramPct = (ramUsedMb != null && ramLimitMb) ? Math.min(100, Math.round((ramUsedMb / ramLimitMb) * 100)) : 28;
    const lsPct = Math.min(100, Math.round((ls.totalKb / 5120) * 100));
    const snap = state.worldSnap;

    if (kpiHost) {
      const apiMs = state.health.apiPingMs;
      const sbMs = state.health.sbPingMs;
      kpiHost.innerHTML = `
        <div class="v2-kpi-grid">
          <div class="sov-card v2-kpi">
            <div class="v2-kpi-top"><div class="v2-kpi-ico">🧠</div><span class="sov-tag ${ramPct > 75 ? 'sov-tag-red' : 'sov-tag-green'}">${ramUsedMb != null ? (ramPct + '% giới hạn') : 'Trình duyệt ẩn'}</span></div>
            <div class="v2-kpi-val">${ramUsedMb != null ? (ramUsedMb + ' MB') : 'N/A'}</div>
            <div class="v2-kpi-lbl">RAM Web (JS Heap${ramLimitMb ? ' / ' + ramLimitMb + 'MB' : ''})</div>
            <div class="v2-kpi-bar"><i style="width:${ramPct}%"></i></div>
          </div>
          <div class="sov-card v2-kpi">
            <div class="v2-kpi-top"><div class="v2-kpi-ico">💾</div><span class="sov-tag ${lsPct > 75 ? 'sov-tag-red' : 'sov-tag-cyan'}">${lsPct}% / 5MB</span></div>
            <div class="v2-kpi-val">${ls.totalKb} KB</div>
            <div class="v2-kpi-lbl">LocalStorage (${ls.items.length} mục) · Web: ${state.health.storageUsedKb} KB</div>
            <div class="v2-kpi-bar"><i style="width:${lsPct}%"></i></div>
          </div>
          <div class="sov-card v2-kpi">
            <div class="v2-kpi-top"><div class="v2-kpi-ico">⚡</div><span class="sov-tag ${apiMs > 0 && apiMs < 600 ? 'sov-tag-green' : 'sov-tag-pro'}">${apiMs === -1 ? 'Offline' : (apiMs == null ? 'Đang đo' : (apiMs < 600 ? 'Mượt' : 'Chậm'))}</span></div>
            <div class="v2-kpi-val">${apiMs > 0 ? (apiMs + ' ms') : (apiMs === -1 ? 'Lỗi' : '—')}</div>
            <div class="v2-kpi-lbl">Ping Backend · Supabase: <b>${sbMs > 0 ? (sbMs + 'ms') : (sbMs === -1 ? 'Lỗi' : 'Chưa nối')}</b></div>
            <div class="v2-kpi-bar"><i style="width:${apiMs > 0 ? Math.max(15, 100 - Math.min(90, apiMs / 12)) : 10}%"></i></div>
          </div>
          <div class="sov-card v2-kpi">
            <div class="v2-kpi-top"><div class="v2-kpi-ico">🎮</div><span class="sov-tag sov-tag-green">60 FPS Ready</span></div>
            <div class="v2-kpi-val">${snap ? (snap.totals?.totalBots || 52) : 52} Bot</div>
            <div class="v2-kpi-lbl">Đường: ${state.mapStudio.roads.length} · Lô: ${state.mapStudio.houses.length + 5} · Nhân đôi: ${state.mapStudio.clones.length}</div>
            <div class="v2-kpi-bar"><i style="width:92%"></i></div>
          </div>
        </div>`;
    }

    if (maintHost) {
      const on = !!state.health.maintOn;
      maintHost.className = 'sov-master-switch' + (on ? ' is-off' : '');
      maintHost.innerHTML = `
        <div style="flex:1;min-width:220px">
          <h3 class="sov-card-title">🛠️ Chế Độ Bảo Trì Hệ Thống (Maintenance Mode)</h3>
          <p class="sov-card-sub">${on ? '🔴 ĐANG BẬT BẢO TRÌ — Người chơi sẽ thấy màn hình khóa bảo trì khi vào game.' : '🟢 HỆ THỐNG ĐANG MỞ — Mọi người dùng truy cập bình thường.'}</p>
        </div>
        <div class="sov-row-inline">
          <input type="text" class="sov-input" id="v2MaintMsgIn" value="${esc(state.health.maintMsg)}" style="width:240px" placeholder="Nội dung thông báo bảo trì…">
          <button type="button" class="sov-switch-btn" id="v2MaintToggleBtn">${on ? '🔓 TẮT BẢO TRÌ' : '🔒 BẬT BẢO TRÌ'}</button>
        </div>`;
    }

    if (lsHost) {
      lsHost.innerHTML = `
        <div class="sov-table-wrap" style="max-height:240px;overflow-y:auto">
          <table class="sov-table">
            <thead><tr><th>Khóa bộ nhớ (localStorage)</th><th>Dung lượng</th></tr></thead>
            <tbody>
              ${ls.items.slice(0, 15).map((it) => `<tr><td style="font-family:var(--v2-mono);font-size:11.5px">${esc(it.key)}</td><td><b>${it.kb} KB</b></td></tr>`).join('')}
            </tbody>
          </table>
        </div>`;
    }

    if (auditHost) {
      const logs = state.health.auditLog || [];
      auditHost.innerHTML = logs.length
        ? logs.slice(0, 15).map((l) => `<div class="v2-road-item"><span><b>[${esc(l.at)}]</b> ${esc(l.action)} — ${esc(l.detail)}</span><small style="color:var(--v2-muted)">${esc(l.actor)}</small></div>`).join('')
        : '<div class="sov-empty">Chưa có thao tác quản trị nào được ghi nhận trong phiên này.</div>';
    }
  }

  function cleanWebJunkCache() {
    const KEEP_RE = /auth_token|auth_user|admin|supabase|map_studio|world_settings|commerce_v16|computer_os|smartphone|garage/i;
    let removed = 0;
    try {
      const keys = [];
      for (let i = 0; i < localStorage.length; i++) keys.push(localStorage.key(i));
      keys.forEach((k) => {
        if (k && !KEEP_RE.test(k)) { localStorage.removeItem(k); removed++; }
      });
    } catch (_) {}
    logAudit('🧹 Dọn cache rác', `Đã xóa ${removed} khóa tạm`);
    renderHealthPane();
    sovToast(`🧹 Đã dọn ${removed} mục cache tạm (giữ nguyên đăng nhập & dữ liệu bản đồ)!`);
  }

  function exportFullBackupJson() {
    const data = {
      version: 'han_admin_v2_4_backup',
      exported_at: new Date().toISOString(),
      mapStudio: {
        roads: state.mapStudio.roads,
        zones: state.mapStudio.zones,
        houses: state.mapStudio.houses,
        clones: state.mapStudio.clones
      },
      worldNpc: state.world
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = 'han_admin_backup_' + vnTodayIso() + '.json';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 3000);
    logAudit('💾 Backup JSON', `Xuất ${data.mapStudio.roads.length} đường, ${data.mapStudio.houses.length} lô, ${data.mapStudio.clones.length} tòa nhân đôi`);
    renderHealthPane();
    sovToast('💾 Đã tải file sao lưu toàn bộ Bản đồ & NPC (.json)!');
  }

  /* -------------------- 4F. HỆ THỐNG PHÁP LUẬT · BAN HÀNH LUẬT · TÒA ÁN & ÂN XÁ -------------------- */
  function loadLawsLocal() {
    try {
      const raw = JSON.parse(localStorage.getItem('han_admin_laws_v1') || 'null');
      if (raw && typeof raw === 'object') state.laws = { ...state.laws, ...raw };
    } catch (_) {}
  }

  async function saveAndBroadcastLaws(msg) {
    state.laws.taxRate = Math.max(0, Math.min(50, Number($('v2LawTax')?.value) || 0));
    state.laws.undeclaredFine = Math.max(10, Number($('v2LawUndeclFine')?.value) || 60);
    state.laws.trafficFine = Math.max(5, Number($('v2LawTrafficFine')?.value) || 35);
    state.laws.curfewHour = Math.max(18, Math.min(24, Number($('v2LawCurfew')?.value) || 22));
    state.laws.bannedWords = ($('v2LawBannedWords')?.value || '').trim();
    try { localStorage.setItem('han_admin_laws_v1', JSON.stringify(state.laws)); } catch (_) {}
    window._hanAdminLaws = state.laws;

    let savedCloud = false;
    const sb = getSupabase();
    if (sb && typeof sb.from === 'function') {
      try {
        const { error } = await sb.from('world_map_studio').upsert({
          id: 1,
          roads: state.mapStudio.roads,
          zones: state.mapStudio.zones,
          houses: state.mapStudio.houses,
          clones: state.mapStudio.clones,
          laws: state.laws,
          updated_at: new Date().toISOString(),
          updated_by: state.adminName
        }, { onConflict: 'id' });
        if (!error) savedCloud = true;
      } catch (_) {}
    }

    await broadcastAdminAction({ type: 'laws_updated', laws: state.laws });
    logAudit('⚖️ Ban hành Luật', `Thuế ${state.laws.taxRate}% · Phạt chưa KB ${state.laws.undeclaredFine} Xu · ${state.laws.customLaws.length} điều luật`);
    renderLawsPane();
    sovToast((msg || '⚖️ Đã ban hành Bộ Luật mới!') + (savedCloud ? ' (☁️ Đồng bộ mọi người dùng!)' : ''));
  }

  async function issueAdminCourtFine() {
    const u = normUid($('v2FineUser')?.value || '');
    const amount = Math.max(0, Math.floor(Number($('v2FineAmount')?.value) || 0));
    const muteMin = Math.max(0, Math.floor(Number($('v2FineMute')?.value) || 0));
    const reason = ($('v2FineReason')?.value || '').trim() || 'Vi phạm nội quy & Bộ luật Thành phố';
    if (!u) { sovToast('Nhập @username người bị xử phạt!'); return; }

    await broadcastAdminAction({ type: 'admin_fine', target_uid: u, amount, reason });
    if (muteMin > 0) {
      await broadcastAdminAction({ type: 'mute', target_uid: u, target_name: u, minutes: muteMin, muted_until: new Date(Date.now() + muteMin * 60000).toISOString() });
    }
    const at = new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
    state.laws.caseLog.unshift({ id: 'case_' + Date.now(), at, user: u, reason, fineXu: amount, muteMin, status: 'active' });
    state.laws.caseLog = state.laws.caseLog.slice(0, 40);
    try { localStorage.setItem('han_admin_laws_v1', JSON.stringify(state.laws)); } catch (_) {}
    logAudit('⚖️ Xử phạt Tòa án', `@${u} (−${amount} Xu, Mute ${muteMin}p): ${reason}`);
    if ($('v2FineReason')) $('v2FineReason').value = '';
    renderLawsPane();
    sovToast(`⚖️ Đã lập biên bản phạt @${u} (−${amount} Xu${muteMin ? ', Mute ' + muteMin + 'p' : ''})!`);
  }

  async function pardonAdminCase(idx) {
    const c = state.laws.caseLog[idx];
    if (!c) return;
    c.status = 'pardoned';
    try { localStorage.setItem('han_admin_laws_v1', JSON.stringify(state.laws)); } catch (_) {}
    await broadcastAdminAction({ type: 'admin_pardon', target_uid: c.user });
    await broadcastAdminAction({ type: 'mute', target_uid: c.user, target_name: c.user, minutes: 0, muted_until: null });
    logAudit('🕊️ Lệnh Ân xá', `Xóa án & mở khóa chat cho @${c.user}`);
    renderLawsPane();
    sovToast(`🕊️ Đã ban lệnh Ân xá cho @${c.user}!`);
  }

  async function openLiveCourtSession() {
    const caseTitle = ($('v2CourtTitle')?.value || '').trim() || 'Phiên tòa xét xử công khai';
    const defendant = normUid($('v2CourtDefendant')?.value || '');
    const charges = ($('v2CourtCharges')?.value || '').trim() || 'Vi phạm Bộ Luật Thành Phố';
    const summon = !!($('v2CourtSummon')?.checked);
    if (!defendant) { sovToast('Nhập @username bị cáo cần xét xử!'); return; }

    state.liveCourt = { active: true, caseTitle, defendant, charges, verdict: '' };
    state.police = { active: true, mode: 'court_guard', count: 12, target: defendant };
    await broadcastAdminAction({ type: 'live_court_open', caseTitle, defendant, charges, summon });
    logAudit('⚖️ Mở Phiên Tòa', `${caseTitle} — Bị cáo @${defendant}`);
    renderLawsPane();
    sovToast(`⚖️ ĐÃ KHAI MẠC PHIÊN TÒA TRỰC TIẾP xét xử @${defendant} (12 Công an đang bảo vệ Tòa)!`);
  }

  async function gavelLiveCourtVerdict(kind) {
    if (!state.liveCourt.active) { sovToast('Hãy bấm "Khai mạc Phiên Tòa" trước khi tuyên án!'); return; }
    const u = state.liveCourt.defendant;
    let verdictText = '';
    if (kind === 'acquit') {
      verdictText = `🕊️ TRẮNG ÁN — Khôi phục danh dự cho @${u}`;
      await broadcastAdminAction({ type: 'admin_pardon', target_uid: u });
    } else if (kind === 'fine') {
      const fine = Math.max(10, Number($('v2LawUndeclFine')?.value) || 60);
      verdictText = `💰 PHẠT HÀNH CHÍNH −${fine} Xu & Mute 15 phút đối với @${u}`;
      await broadcastAdminAction({ type: 'admin_fine', target_uid: u, amount: fine, reason: state.liveCourt.charges });
      await broadcastAdminAction({ type: 'mute', target_uid: u, target_name: u, minutes: 15, muted_until: new Date(Date.now() + 15 * 60000).toISOString() });
      const at = new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
      state.laws.caseLog.unshift({ id: 'case_' + Date.now(), at, user: u, reason: '[Phiên Tòa] ' + state.liveCourt.charges, fineXu: fine, muteMin: 15, status: 'active' });
    } else if (kind === 'ban') {
      if (!window.confirm(`⛔ GÕ BÚA TUYÊN ÁN TẠM GIAM / KHÓA TÀI KHOẢN @${u}?`)) return;
      verdictText = `⛔ TẠM GIAM & KHÓA TÀI KHOẢN @${u} theo phán quyết Tòa án`;
      await broadcastAdminAction({ type: 'kick', ban: true, target_uid: u, target_name: u, reason: 'Phán quyết Tòa án: ' + state.liveCourt.charges });
      try { await apiRequest('/api/admin/users/' + encodeURIComponent(u) + '/limits', { method: 'POST', body: JSON.stringify({ active: false }) }); } catch (_) {}
    }
    state.liveCourt.verdict = verdictText;
    await broadcastAdminAction({ type: 'live_court_verdict', verdictText, defendant: u });
    logAudit('🔨 Tuyên Án Trực Tiếp', verdictText);
    renderLawsPane();
    sovToast('🔨 Đã gõ búa tuyên án: ' + verdictText);
  }

  async function closeLiveCourtSession() {
    state.liveCourt.active = false;
    await broadcastAdminAction({ type: 'live_court_close' });
    logAudit('⚖️ Bế mạc Phiên Tòa', state.liveCourt.caseTitle || 'Đã kết thúc');
    renderLawsPane();
    sovToast('⚖️ Đã bế mạc Phiên Tòa trực tiếp!');
  }

  async function dispatchPoliceSquad(mode) {
    const count = Math.max(4, Math.min(16, Number($('v2PoliceCount')?.value) || 12));
    const target = normUid($('v2PoliceTarget')?.value || '');
    if (mode === 'surround' && !target) {
      sovToast('Nhập @username mục tiêu (hoặc để trống sẽ vây quanh vị trí hiện tại trong game).');
    }
    state.police = { active: mode !== 'standby', mode, count, target };
    await broadcastAdminAction({ type: 'deploy_police', mode, count, target_uid: target });
    if (window.HAN_COMMERCE && typeof window.HAN_COMMERCE.deployPolice === 'function') {
      window.HAN_COMMERCE.deployPolice(mode, target, undefined, undefined, count);
    }
    const label = mode === 'standby' ? 'Thu quân về Đồn' : (mode === 'surround' ? `Vây bắt @${target || 'mục tiêu'}` : (mode === 'court_guard' ? 'Bảo vệ Tòa án' : 'Tuần tra toàn TP'));
    logAudit('🚔 Điều động Công an', `${count} chiến sĩ + 3 xe — ${label}`);
    renderLawsPane();
    sovToast(`🚔 Lệnh điều động: ${mode === 'standby' ? 'Đã thu quân về Đồn!' : (count + ' Công an + 3 Xe tuần tra — ' + label + '!')}`);
  }

  function renderLawsPane() {
    loadLawsLocal();
    const lw = state.laws;
    if ($('v2LawTax')) $('v2LawTax').value = String(lw.taxRate ?? 10);
    if ($('v2LawUndeclFine')) $('v2LawUndeclFine').value = String(lw.undeclaredFine ?? 60);
    if ($('v2LawTrafficFine')) $('v2LawTrafficFine').value = String(lw.trafficFine ?? 35);
    if ($('v2LawCurfew')) $('v2LawCurfew').value = String(lw.curfewHour ?? 22);
    if ($('v2LawBannedWords')) $('v2LawBannedWords').value = lw.bannedWords || '';

    const amWrap = $('v2AutoModWrap');
    const amBtn = $('v2AutoModToggleBtn');
    if (amWrap) amWrap.classList.toggle('is-off', !lw.autoModEnabled);
    if (amBtn) amBtn.textContent = lw.autoModEnabled ? '🛡️ AUTO-MOD: BẬT' : '⛔ AUTO-MOD: TẮT';
    const ctBan = $('v2LiveCourtBanner');
    if (ctBan) {
      ctBan.classList.toggle('is-live', !!state.liveCourt.active);
      const stTxt = $('v2CourtStatusTxt');
      if (stTxt) {
        stTxt.innerHTML = state.liveCourt.active
          ? `<span class="sov-tag sov-tag-red">🔴 ĐANG XÉT XỬ TRỰC TIẾP</span> Bị cáo: <b>@${esc(state.liveCourt.defendant)}</b>${state.liveCourt.verdict ? (' · ' + esc(state.liveCourt.verdict)) : ''}`
          : 'Phòng xử án đang trống — Nhập tên bị cáo & cáo buộc để khai mạc phiên tòa trực tiếp trên toàn thành phố.';
      }
    }
    const polTag = $('v2PoliceStatusTag');
    if (polTag) {
      polTag.textContent = state.police.active
        ? `🚨 ĐANG TRIỂN KHAI: ${state.police.count} Chiến sĩ + 3 Xe (${state.police.mode.toUpperCase()})`
        : '🟢 Đội Công an đang trực chiến tại Đồn';
      polTag.className = 'sov-tag ' + (state.police.active ? 'sov-tag-red' : 'sov-tag-green');
    }

    const listHost = $('v2CustomLawsList');
    if (listHost) {
      const items = lw.customLaws || [];
      listHost.innerHTML = items.length
        ? items.map((item, i) => `
          <div class="v2-road-item">
            <div style="flex:1;min-width:200px">
              <b>⚖️ ${esc(item.code)} — ${esc(item.title)}</b>
              <span class="sov-tag ${item.active ? 'sov-tag-green' : 'sov-tag-red'}">${item.active ? 'Đang hiệu lực' : 'Tạm ngưng'}</span>
              <span class="sov-tag sov-tag-pro">Phạt ${esc(item.fineXu)} Xu</span>
              ${item.muteMin > 0 ? `<span class="sov-tag sov-tag-red">Mute ${esc(item.muteMin)}p</span>` : ''}
              <div style="font-size:11.5px;color:var(--v2-muted);margin-top:3px">${esc(item.desc || '')}</div>
            </div>
            <div class="sov-row-inline">
              <button type="button" class="sov-btn sov-btn-sm" data-law-toggle="${i}">${item.active ? '⏸️ Ngưng' : '▶️ Hiệu lực'}</button>
              <button type="button" class="sov-btn sov-btn-red sov-btn-sm" data-law-del="${i}">✕</button>
            </div>
          </div>`).join('')
        : '<div class="sov-empty">Chưa có điều luật nào. Hãy thêm điều luật mới bên trên!</div>';
    }

    const caseHost = $('v2LawCasesList');
    if (caseHost) {
      const cases = lw.caseLog || [];
      caseHost.innerHTML = cases.length
        ? cases.map((c, i) => `
          <div class="v2-road-item">
            <div>
              <b>@${esc(c.user)}</b> · <span class="sov-tag ${c.status === 'pardoned' ? 'sov-tag-green' : 'sov-tag-red'}">${c.status === 'pardoned' ? '🕊️ Đã ân xá' : '⚖️ Đang thi hành'}</span>
              <span class="sov-tag sov-tag-pro">−${esc(c.fineXu)} Xu</span>
              ${c.muteMin > 0 ? `<span class="sov-tag">Mute ${esc(c.muteMin)}p</span>` : ''}
              <div style="font-size:11.5px;color:var(--v2-muted);margin-top:2px">[${esc(c.at)}] ${esc(c.reason)}</div>
            </div>
            ${c.status !== 'pardoned' ? `<button type="button" class="sov-btn sov-btn-cyan sov-btn-sm" data-law-pardon="${i}">🕊️ Ân xá</button>` : ''}
          </div>`).join('')
        : '<div class="sov-empty">Chưa có biên bản xử phạt nào.</div>';
    }
  }

  /* -------------------- 4G. PHÒNG HỌP HỘI ĐỒNG AI & XUẤT BÁO CÁO CHI TIẾT TỔNG WEB -------------------- */
  const AI_COUNCIL = [
    { id: 'qwen',      ico: '🛡️', name: 'AI Giám sát (Qwen3.8)',     role: 'Kỹ thuật & Cloudflare 7 Slots', color: '#0ea5e9' },
    { id: 'gemini',    ico: '✨', name: 'AI Tâm lý (Gemini)',         role: 'Người dùng · SOS · DASS-21',    color: '#8b5cf6' },
    { id: 'assistant', ico: '💼', name: 'Hân Assistant (Kế toán)',    role: 'Kinh tế 2D · 52 Bot · Map',     color: '#f59e0b' },
    { id: 'law',       ico: '⚖️', name: 'AI Pháp luật & An ninh',     role: 'Tòa án · Luật · Đội Công an',   color: '#ef4444' },
    { id: 'devops',    ico: '🩺', name: 'AI Hạ tầng (DevOps)',        role: 'RAM · Bộ nhớ Web · Ping',       color: '#10b981' }
  ];

  function collectFullWebMetrics() {
    loadWorldTelemetry();
    loadLawsLocal();
    loadAuditAndMaint();
    const users = state.sysUsers || [];
    const totalUsers = users.length;
    const pendingUsers = users.filter((u) => !(u.status && u.status.approved)).length;
    const activeUsers = users.filter((u) => u.status && u.status.approved && u.status.active && !u.status.expired).length;
    const lockedUsers = Math.max(0, totalUsers - pendingUsers - activeUsers);
    const urgentUsers = users.filter((u) => ['high', 'critical', 'immediate', 'red'].includes(String(u.latest_emotion?.level || '').toLowerCase())).length;
    const onlineCount = state.presenceMap.size;
    const alertsCount = (state.sysAlerts || []).length;
    const models = state.ai.tele?.hieu_suat_mo_hinh?.mo_hinh || [];
    const totalAiCalls = models.reduce((s, m) => s + (Number(m.so_luot) || 0), 0);
    const totalAiErrs = models.reduce((s, m) => s + (Number(m.so_loi) || 0), 0);
    const snap = state.worldSnap || {};
    const wt = snap.totals || {};
    const venues = snap.venues || [];
    const totalBotRev = venues.reduce((s, v) => s + (Number(v.rev) || 0), 0);
    const lowStockVenues = venues.filter((v) => (Number(v.stock) || 0) < 15).map((v) => v.short);
    const ls = calcLocalStorageUsage();
    const mem = performance && performance.memory ? performance.memory : null;
    const ramMb = mem ? +(mem.usedJSHeapSize / (1024 * 1024)).toFixed(1) : null;
    const ramLimMb = mem ? Math.round(mem.jsHeapSizeLimit / (1024 * 1024)) : null;

    return {
      nowStr: new Date().toLocaleString('vi-VN'),
      totalUsers, activeUsers, pendingUsers, lockedUsers, urgentUsers, onlineCount,
      proCount: state.proCount || 0,
      alertsCount,
      ragTopics: (state.sysTopics || []).length,
      aiOn: !!(state.ai.switchInfo && state.ai.switchInfo.enabled),
      readySlots: state.ai.pool?.ready_slots ?? 0,
      expectedSlots: state.ai.pool?.expected_slots ?? 7,
      totalAiCalls, totalAiErrs, models,
      totalBots: wt.totalBots || 52,
      totalBotSales: wt.totalBotSales || 0,
      totalBotRev,
      totalSupplySpend: wt.totalSupplySpend || 0,
      totalTaxPaid: wt.totalTaxPaid || 0,
      lowStockVenues,
      roadsCount: state.mapStudio.roads.length,
      housesCount: state.mapStudio.houses.length + 5,
      clonesCount: state.mapStudio.clones.length,
      restrictedCount: (state.restrictedZones || []).length,
      taxRate: state.laws.taxRate ?? 10,
      customLawsCount: (state.laws.customLaws || []).length,
      activeCases: (state.laws.caseLog || []).filter((c) => c.status !== 'pardoned').length,
      policeActive: !!state.police.active,
      policeCount: state.police.count || 12,
      ramMb, ramLimMb,
      lsKb: ls.totalKb,
      lsItems: ls.items.length,
      apiPingMs: state.health.apiPingMs,
      sbPingMs: state.health.sbPingMs,
      maintOn: !!state.health.maintOn
    };
  }

  function buildFullWebMarkdownReport(topic, m, aiSummary) {
    const lines = [
      `# BÁO CÁO TỔNG THỂ HỆ THỐNG HÂN AI & THẾ GIỚI 2D`,
      `- **Chủ đề phiên họp:** ${topic}`,
      `- **Thời gian xuất:** ${m.nowStr}`,
      `- **Chủ tọa:** Admin ${state.adminName}`,
      `- **Trạng thái bảo trì:** ${m.maintOn ? 'ĐANG BẢO TRÌ' : 'Hoạt động bình thường'}`,
      ``,
      `## 1. Người Dùng, Tâm Lý & Cảnh Báo SOS`,
      `- Tổng tài khoản: **${m.totalUsers}** (Đang dùng: **${m.activeUsers}** · Chờ duyệt: **${m.pendingUsers}** · Khóa/Hết hạn: **${m.lockedUsers}**)`,
      `- Đang Online (Radar Realtime): **${m.onlineCount}** · Thành viên Pro 10k: **${m.proCount}**`,
      `- Cảnh báo SOS gần đây: **${m.alertsCount}** · Học sinh cảm xúc mức cao: **${m.urgentUsers}**`,
      `- Kho tri thức Self-RAG: **${m.ragTopics}** chủ đề`,
      ``,
      `## 2. Hệ Thống AI & Hiệu Suất Mô Hình`,
      `- AI Giám sát (Cloudflare Qwen3.8): **${m.aiOn ? 'ĐANG BẬT' : 'ĐANG TẮT'}** (${m.readySlots}/${m.expectedSlots} slots sẵn sàng)`,
      `- Tổng lượt gọi AI hôm nay: **${m.totalAiCalls}** · Số lỗi: **${m.totalAiErrs}**`,
      `- Điều phối AI: Gemini=${state.aiControl.geminiOn ? 'ON' : 'OFF'}, Groq=${state.aiControl.groqOn ? 'ON' : 'OFF'}, TTS=${state.aiControl.ttsOn ? 'ON' : 'OFF'}, Ép Groq=${state.aiControl.forceGroq ? 'ON' : 'OFF'}`,
      `- Hạn mức hỏi/ngày: Free **${state.aiControl.freeLimit}** · Pro **${state.aiControl.proLimit}**`,
      ``,
      `## 3. Thế Giới 2D, Kinh Tế & Bản Đồ`,
      `- Tổng Bot hoạt động: **${m.totalBots}** · Lượt mua của Bot: **${m.totalBotSales}**`,
      `- Doanh thu Bot: **+${m.totalBotRev.toLocaleString('vi-VN')} Xu** · Chi nguyên liệu: **-${m.totalSupplySpend.toLocaleString('vi-VN')} Xu** · Thuế NN đã nộp: **${m.totalTaxPaid.toLocaleString('vi-VN')} Xu**`,
      `- Cảnh báo tồn kho thấp (<15): ${m.lowStockVenues.length ? m.lowStockVenues.join(', ') : 'Không có (kho ổn định)'}`,
      `- Hạ tầng Bản đồ: **${m.roadsCount}** tuyến đường · **${m.housesCount}** lô nhà · **${m.clonesCount}** tòa nhà nhân đôi · **${m.restrictedCount}** khu vực cấm vào`,
      ``,
      `## 4. Pháp Luật, Tòa Án & An Ninh`,
      `- Thuế kinh doanh hiện hành: **${m.taxRate}%** · Số điều luật: **${m.customLawsCount}** · Biên bản đang thi hành: **${m.activeCases}**`,
      `- Auto-Mod văn minh: **${state.laws.autoModEnabled ? 'BẬT' : 'TẮT'}** · Đội Công an: **${m.policeActive ? ('Đang triển khai ' + m.policeCount + ' chiến sĩ') : 'Trực chiến tại Đồn'}**`,
      ``,
      `## 5. Hạ Tầng, RAM & Bộ Nhớ Web`,
      `- RAM trình duyệt (JS Heap): **${m.ramMb != null ? (m.ramMb + ' MB / ' + m.ramLimMb + ' MB') : 'Trình duyệt ẩn'}**`,
      `- Dung lượng LocalStorage: **${m.lsKb} KB / 5120 KB** (${m.lsItems} khóa)`,
      `- Độ trễ mạng: Backend **${m.apiPingMs > 0 ? (m.apiPingMs + ' ms') : 'Chưa đo/Offline'}** · Supabase **${m.sbPingMs > 0 ? (m.sbPingMs + ' ms') : 'Chưa nối'}**`,
      ``,
      `## 6. Kết Luận & Đề Xuất Hành Động Từ Hội Đồng AI`,
      aiSummary || [
        m.pendingUsers > 0 ? `- [Ưu tiên 1] Duyệt ngay **${m.pendingUsers}** tài khoản đang chờ ở tab Người dùng.` : `- [Ổn định] Không có tài khoản tồn đọng chờ duyệt.`,
        m.alertsCount > 0 || m.urgentUsers > 0 ? `- [Ưu tiên 2] Kiểm tra **${m.alertsCount}** cảnh báo SOS và bấm "Tiếp quản Chat" hỗ trợ học sinh kịp thời.` : `- [Ổn định] Không ghi nhận ca SOS khẩn cấp mới.`,
        m.lowStockVenues.length ? `- [Kinh tế 2D] Nhập thêm nguyên liệu cho: ${m.lowStockVenues.join(', ')}.` : `- [Kinh tế 2D] Kho nguyên liệu các cơ sở đang ở mức an toàn.`,
        m.lsKb > 3500 ? `- [Hạ tầng] LocalStorage đã vượt 70%, nên bấm "Dọn cache rác" ở tab Sức khỏe.` : `- [Hạ tầng] Bộ nhớ Web và tài nguyên trình duyệt đang ở ngưỡng mượt mà.`
      ].join('\n')
    ];
    return lines.join('\n');
  }

  async function startAiCouncilMeeting(customTopic) {
    if (state.meeting.running) return;
    const topic = (customTopic || $('v2MeetTopicIn')?.value || '').trim() || 'Họp giao ban tổng thể toàn hệ thống Hân AI & Thế giới 2D';
    state.meeting.running = true;
    state.meeting.topic = topic;
    state.meeting.transcript = [];
    state.meeting.speakingId = '';
    renderMeetingPane();

    // Đo nhanh tài nguyên trước khi họp
    await measureHealthMetrics();
    const m = collectFullWebMetrics();

    const speeches = [
      {
        id: 'gemini',
        text: `Báo cáo mảng Người dùng & Tâm lý: Hiện hệ thống có ${m.totalUsers} tài khoản (${m.activeUsers} đang dùng, ${m.pendingUsers} chờ duyệt, ${m.onlineCount} đang Online, ${m.proCount} Pro 10k). Ghi nhận ${m.alertsCount} cảnh báo SOS và ${m.urgentUsers} học sinh cảm xúc mức cao.` + (m.pendingUsers > 0 ? ` Đề xuất Admin duyệt ngay ${m.pendingUsers} tài khoản mới.` : ' Tình hình tài khoản ổn định.')
      },
      {
        id: 'qwen',
        text: `Báo cáo mảng AI & Hệ thống: AI Giám sát đang ${m.aiOn ? 'BẬT' : 'TẮT'} với ${m.readySlots}/${m.expectedSlots} slot Cloudflare sẵn sàng. Hôm nay có ${m.totalAiCalls} lượt gọi AI và ${m.totalAiErrs} lỗi. Kho Self-RAG đang có ${m.ragTopics} chủ đề.` + (m.totalAiErrs > 3 ? ' Khuyến nghị bật nút "Ép tuyến Groq" nếu độ trễ tăng.' : ' Hiệu suất AI đạt ngưỡng ổn định.')
      },
      {
        id: 'assistant',
        text: `Báo cáo Thế giới 2D & Kinh tế: Toàn thành phố đang chạy ${m.totalBots} Bot, đạt ${m.totalBotSales} lượt mua với doanh thu +${m.totalBotRev.toLocaleString('vi-VN')} Xu (chi nhập hàng -${m.totalSupplySpend.toLocaleString('vi-VN')} Xu, thuế đã nộp ${m.totalTaxPaid.toLocaleString('vi-VN')} Xu). Bản đồ hiện có ${m.roadsCount} đường, ${m.housesCount} lô nhà, ${m.clonesCount} tòa nhà nhân đôi.` + (m.lowStockVenues.length ? ` Cảnh báo sắp hết nguyên liệu tại: ${m.lowStockVenues.join(', ')}.` : ' Kho nguyên liệu đầy đủ.')
      },
      {
        id: 'law',
        text: `Báo cáo Pháp luật & An ninh: Bộ Luật hiện hành gồm ${m.customLawsCount} điều luật, thuế kinh doanh ${m.taxRate}%, Auto-Mod đang ${state.laws.autoModEnabled ? 'BẬT' : 'TẮT'}. Hiện có ${m.activeCases} biên bản đang thi hành và ${m.restrictedCount} khu vực phong tỏa. Đội Công an ${m.policeActive ? ('đang triển khai ' + m.policeCount + ' chiến sĩ') : 'đang trực chiến sẵn sàng tại Đồn'}.`
      },
      {
        id: 'devops',
        text: `Báo cáo Hạ tầng & Bộ nhớ Web: RAM trình duyệt hiện tại ${m.ramMb != null ? (m.ramMb + ' MB / ' + m.ramLimMb + ' MB') : 'ẩn theo trình duyệt'}, LocalStorage chiếm ${m.lsKb} KB (${m.lsItems} mục). Ping Backend: ${m.apiPingMs > 0 ? (m.apiPingMs + ' ms') : 'chưa kết nối'}, Supabase: ${m.sbPingMs > 0 ? (m.sbPingMs + ' ms') : 'chưa nối'}.`
      }
    ];

    for (const sp of speeches) {
      const member = AI_COUNCIL.find((x) => x.id === sp.id) || AI_COUNCIL[0];
      state.meeting.speakingId = sp.id;
      renderMeetingPane();
      await new Promise((r) => setTimeout(r, 380));
      state.meeting.transcript.push({
        id: sp.id,
        speaker: member.ico + ' ' + member.name,
        role: member.role,
        color: member.color,
        text: sp.text,
        at: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
      });
      renderMeetingPane();
    }

    // Nếu AI Giám sát Cloudflare đang BẬT, mời Qwen3.8 tổng kết sâu thêm
    let liveAiSummary = '';
    if (m.aiOn) {
      state.meeting.speakingId = 'qwen';
      renderMeetingPane();
      try {
        const res = await apiRequest('/api/admin/ai-monitor/ask', {
          method: 'POST',
          body: JSON.stringify({ intent: 'health', question: 'Tổng kết ngắn gọn 4 gạch đầu dòng đề xuất hành động cho phiên họp: ' + topic })
        }, 45000);
        if (res && res.analysis) {
          liveAiSummary = aliasText(res.analysis);
          state.meeting.transcript.push({
            id: 'qwen',
            speaker: '🛡️ Tổng kết trực tiếp từ Qwen3.8 (Cloudflare)',
            role: 'Chủ tọa AI',
            color: '#0284c7',
            text: liveAiSummary,
            at: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
          });
        }
      } catch (_) {}
    }

    state.meeting.speakingId = '';
    state.meeting.running = false;
    state.meeting.lastReportAt = m.nowStr;
    state.meeting.lastReportMd = buildFullWebMarkdownReport(topic, m, liveAiSummary);
    logAudit('🏛️ Họp Hội đồng AI', `Xuất báo cáo tổng Web — "${topic}"`);
    renderMeetingPane();
    sovToast('🏛️ Phiên họp Hội đồng AI đã hoàn tất & xuất xong Báo cáo chi tiết tổng Web!');
  }

  function downloadMeetingReport(format) {
    const md = state.meeting.lastReportMd;
    if (!md) { sovToast('Hãy bấm "Bắt đầu Phiên Họp AI" để tạo báo cáo trước nhé!'); return; }
    const dateTag = vnTodayIso();
    if (format === 'md') {
      const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a'); a.href = url; a.download = 'bao_cao_tong_web_han_ai_' + dateTag + '.md';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 3000);
      sovToast('📝 Đã tải Báo cáo Markdown (.md)!');
    } else {
      const htmlBody = md
        .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
        .replace(/^# (.*)$/gm, '<h1>$1</h1>')
        .replace(/^## (.*)$/gm, '<h2>$1</h2>')
        .replace(/\*\*(.*?)\*\*/g, '<b>$1</b>')
        .replace(/^- (.*)$/gm, '<li>$1</li>');
      const fullHtml = `<!doctype html><html lang="vi"><head><meta charset="utf-8"><title>Báo cáo Tổng Web Hân AI (${dateTag})</title><style>body{font-family:Segoe UI,Arial,sans-serif;max-width:860px;margin:28px auto;padding:0 20px;color:#0f172a;line-height:1.65}h1{color:#0284c7;border-bottom:2px solid #bae6fd;padding-bottom:8px}h2{color:#0f172a;margin-top:22px;background:#f1f5f9;padding:6px 12px;border-left:4px solid #0ea5e9;border-radius:6px}li{margin:4px 0}</style></head><body>${htmlBody}</body></html>`;
      const blob = new Blob([fullHtml], { type: 'text/html;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a'); a.href = url; a.download = 'bao_cao_tong_web_han_ai_' + dateTag + '.html';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 3000);
      sovToast('📄 Đã tải Báo cáo HTML (mở lên bấm Ctrl+P để lưu PDF đẹp)!');
    }
  }

  function renderMeetingPane() {
    const seatsHost = $('v2CouncilSeats');
    const feedHost = $('v2MeetingFeed');
    const repHost = $('v2MeetingReportPre');
    const startBtn = $('v2MeetStartBtn');

    if (startBtn) {
      startBtn.disabled = !!state.meeting.running;
      startBtn.textContent = state.meeting.running ? '⏳ Hội đồng AI đang họp…' : '🎙️ Bắt Đầu Phiên Họp AI';
    }
    if (seatsHost) {
      seatsHost.innerHTML = AI_COUNCIL.map((m) => `
        <div class="v2-council-seat ${state.meeting.speakingId === m.id ? 'is-speaking' : ''}">
          <div class="v2-seat-ico" style="background:${m.color}">${m.ico}</div>
          <div>
            <div style="font-weight:800;font-size:12.5px">${esc(m.name)}</div>
            <div style="font-size:11px;color:var(--v2-muted)">${state.meeting.speakingId === m.id ? '🎙️ Đang phát biểu…' : esc(m.role)}</div>
          </div>
        </div>`).join('');
    }
    if (feedHost) {
      const list = state.meeting.transcript || [];
      feedHost.innerHTML = list.length
        ? list.map((s) => `
          <div class="v2-speech-card" style="border-left-color:${esc(s.color || '#0ea5e9')}">
            <div class="v2-speech-head">
              <span>${esc(s.speaker)} <span class="sov-tag">${esc(s.role)}</span></span>
              <small style="color:var(--v2-muted)">${esc(s.at)}</small>
            </div>
            <div>${esc(s.text)}</div>
          </div>`).join('')
        : '<div class="sov-empty">Chọn chủ đề và bấm <b>🎙️ Bắt Đầu Phiên Họp AI</b> để 5 con AI cùng báo cáo số liệu thật của toàn bộ Web!</div>';
      feedHost.scrollTop = feedHost.scrollHeight;
    }
    if (repHost) {
      repHost.textContent = state.meeting.lastReportMd || 'Chưa có báo cáo. Bấm "Bắt Đầu Phiên Họp AI" để tự động tổng hợp & xuất báo cáo chi tiết tổng Web.';
    }
  }

  /* -------------------- 5. RENDER TỔNG QUAN (BIỂU ĐỒ + 8 KPI) & NGƯỜI DÙNG -------------------- */
  function updateBadgesAndOverview() {
    const users = state.sysUsers || [];
    const totalUsers = users.length;
    const pendingUsers = users.filter((u) => !(u.status && u.status.approved)).length;
    const activeUsers = users.filter((u) => u.status && u.status.approved && u.status.active && !u.status.expired).length;
    const lockedUsers = Math.max(0, totalUsers - pendingUsers - activeUsers);
    const urgentUsers = users.filter((u) => ['high', 'critical', 'immediate', 'red'].includes(String(u.latest_emotion?.level || '').toLowerCase())).length;
    const onlineCount = state.presenceMap.size;
    const alertsCount = (state.sysAlerts || []).length;
    const aiOn = !!(state.ai.switchInfo && state.ai.switchInfo.enabled);
    const totalCalls = (state.ai.tele?.hieu_suat_mo_hinh?.mo_hinh || []).reduce((s, m) => s + (Number(m.so_luot) || 0), 0);

    // Sidebar badges
    if ($('v2BadgeUsers')) $('v2BadgeUsers').textContent = String(totalUsers);
    if ($('v2BadgeRadar')) $('v2BadgeRadar').textContent = String(onlineCount);
    if ($('v2BadgeAlerts')) $('v2BadgeAlerts').textContent = String(alertsCount);
    if ($('v2BadgeAi')) {
      $('v2BadgeAi').textContent = aiOn ? 'ON' : 'OFF';
      $('v2BadgeAi').className = 'v2-nav-badge ' + (aiOn ? 'is-green' : 'is-red');
    }

    // 8 KPI cards in Overview
    const kpiHost = $('v2OverviewKpis');
    if (kpiHost) {
      const kpis = [
        { ico: '👥', val: totalUsers, lbl: 'Tổng người dùng', tag: activeUsers + ' đang dùng', pct: Math.min(100, totalUsers ? Math.round((activeUsers / totalUsers) * 100) : 0), cls: 'sov-tag-cyan' },
        { ico: '⏳', val: pendingUsers, lbl: 'Tài khoản chờ duyệt', tag: pendingUsers > 0 ? 'Cần duyệt' : 'Sạch', pct: Math.min(100, pendingUsers * 15), cls: pendingUsers > 0 ? 'sov-tag-pro' : 'sov-tag-green' },
        { ico: '📡', val: onlineCount, lbl: 'Đang Online (Radar)', tag: 'Realtime', pct: Math.min(100, onlineCount * 12), cls: 'sov-tag-green' },
        { ico: '👑', val: state.proCount, lbl: 'Thành viên Pro 10k', tag: 'VIP', pct: Math.min(100, state.proCount * 10), cls: 'sov-tag-pro' },
        { ico: '🚨', val: alertsCount, lbl: 'Cảnh báo SOS', tag: urgentUsers + ' mức cao', pct: Math.min(100, alertsCount * 10), cls: alertsCount > 0 ? 'sov-tag-red' : 'sov-tag-green' },
        { ico: '🤖', val: aiOn ? 'ON' : 'OFF', lbl: 'AI Giám sát (7 slots)', tag: (state.ai.pool?.ready_slots ?? 0) + '/7 sẵn sàng', pct: aiOn ? 100 : 15, cls: aiOn ? 'sov-tag-green' : 'sov-tag-red' },
        { ico: '⚡', val: totalCalls, lbl: 'Lượt gọi AI hôm nay', tag: 'Telemetry', pct: Math.min(100, totalCalls), cls: 'sov-tag-cyan' },
        { ico: '🎭', val: state.world.npc_enabled ? 'ON' : 'OFF', lbl: 'Hệ thống NPC Rối', tag: 'Max ' + state.world.max_characters, pct: state.world.npc_enabled ? 90 : 10, cls: state.world.npc_enabled ? 'sov-tag-green' : 'sov-tag-red' }
      ];
      kpiHost.innerHTML = kpis.map((k) => `
        <div class="sov-card v2-kpi">
          <div class="v2-kpi-top">
            <div class="v2-kpi-ico">${k.ico}</div>
            <span class="sov-tag ${k.cls}">${esc(k.tag)}</span>
          </div>
          <div class="v2-kpi-val">${esc(k.val)}</div>
          <div class="v2-kpi-lbl">${esc(k.lbl)}</div>
          <div class="v2-kpi-bar"><i style="width:${k.pct}%"></i></div>
        </div>`).join('');
    }

    // Bar Chart (Model calls OR User breakdown)
    const barHost = $('v2OverviewBars');
    if (barHost) {
      const models = state.ai.tele?.hieu_suat_mo_hinh?.mo_hinh || [];
      let cols;
      if (models.length) {
        const maxV = Math.max(1, ...models.map((m) => Number(m.so_luot) || 0));
        cols = models.slice(0, 6).map((m) => ({
          lbl: String(m.ten || '').split('/').pop().slice(0, 12),
          val: Number(m.so_luot) || 0,
          h: Math.max(10, Math.round(((Number(m.so_luot) || 0) / maxV) * 100))
        }));
      } else {
        const base = [
          { lbl: 'Đang dùng', val: activeUsers },
          { lbl: 'Chờ duyệt', val: pendingUsers },
          { lbl: 'Bị khóa', val: lockedUsers },
          { lbl: 'Pro 10k', val: state.proCount },
          { lbl: 'Online', val: onlineCount },
          { lbl: 'SOS', val: alertsCount }
        ];
        const maxV = Math.max(1, ...base.map((x) => x.val));
        cols = base.map((x) => ({ ...x, h: Math.max(10, Math.round((x.val / maxV) * 100)) }));
      }
      barHost.innerHTML = cols.map((c) => `
        <div class="v2-bar-col">
          <div class="v2-bar-val">${esc(c.val)}</div>
          <div class="v2-bar-fill" style="height:${c.h}%"></div>
          <div class="v2-bar-lbl">${esc(c.lbl)}</div>
        </div>`).join('');
    }

    // Donut Chart (User distribution)
    const donutHost = $('v2OverviewDonut');
    if (donutHost) {
      const tot = Math.max(1, activeUsers + pendingUsers + lockedUsers + state.proCount);
      const C = 289;
      const seg1 = Math.round((activeUsers / tot) * C);
      const seg2 = Math.round((state.proCount / tot) * C);
      const seg3 = Math.round((pendingUsers / tot) * C);
      const seg4 = Math.max(0, C - seg1 - seg2 - seg3);
      donutHost.innerHTML = `
        <div class="v2-donut-center">
          <svg class="v2-donut-svg" viewBox="0 0 120 120">
            <circle cx="60" cy="60" r="46" fill="none" stroke="rgba(15,23,42,0.08)" stroke-width="14"/>
            <circle cx="60" cy="60" r="46" fill="none" stroke="#0ea5e9" stroke-width="14" stroke-dasharray="${seg1} ${C}" stroke-dashoffset="0"/>
            <circle cx="60" cy="60" r="46" fill="none" stroke="#f59e0b" stroke-width="14" stroke-dasharray="${seg2} ${C}" stroke-dashoffset="${-seg1}"/>
            <circle cx="60" cy="60" r="46" fill="none" stroke="#14b8a6" stroke-width="14" stroke-dasharray="${seg3} ${C}" stroke-dashoffset="${-(seg1 + seg2)}"/>
            <circle cx="60" cy="60" r="46" fill="none" stroke="#ef4444" stroke-width="14" stroke-dasharray="${seg4} ${C}" stroke-dashoffset="${-(seg1 + seg2 + seg3)}"/>
          </svg>
          <div class="v2-donut-txt"><b>${esc(totalUsers)}</b><span>Tài khoản</span></div>
        </div>
        <div class="v2-legend">
          <div class="v2-legend-item"><span class="v2-legend-l"><i class="v2-dot" style="background:#0ea5e9"></i>Đang dùng</span><b>${activeUsers}</b></div>
          <div class="v2-legend-item"><span class="v2-legend-l"><i class="v2-dot" style="background:#f59e0b"></i>Pro 10k</span><b>${state.proCount}</b></div>
          <div class="v2-legend-item"><span class="v2-legend-l"><i class="v2-dot" style="background:#14b8a6"></i>Chờ duyệt</span><b>${pendingUsers}</b></div>
          <div class="v2-legend-item"><span class="v2-legend-l"><i class="v2-dot" style="background:#ef4444"></i>Khóa/Hết hạn</span><b>${lockedUsers}</b></div>
        </div>`;
    }
  }

  function renderUsersTable() {
    const box = $('sovSysUsersBox');
    const summary = $('v2UserMetricsBar');
    const users = state.sysUsers || [];
    const total = users.length;
    const pending = users.filter((u) => !(u.status && u.status.approved)).length;
    const active = users.filter((u) => u.status && u.status.approved && u.status.active && !u.status.expired).length;
    const locked = Math.max(0, total - pending - active);
    const urgent = users.filter((u) => ['high', 'critical', 'immediate', 'red'].includes(String(u.latest_emotion?.level || '').toLowerCase())).length;

    if (summary) {
      summary.innerHTML = `
        <span class="sov-tag sov-tag-cyan">Tổng: <b>${total}</b></span>
        <span class="sov-tag sov-tag-green">Đang dùng: <b>${active}</b></span>
        <span class="sov-tag sov-tag-pro">Chờ duyệt: <b>${pending}</b></span>
        <span class="sov-tag sov-tag-red">Khóa / Hết hạn: <b>${locked}</b></span>
        <span class="sov-tag sov-tag-red">Cảm xúc mức cao: <b>${urgent}</b></span>`;
    }

    if (!box) return;
    const q = state.userQuery.trim().toLowerCase();
    const list = users.filter((u) => {
      const st = u.status || {};
      const isAct = st.approved && st.active && !st.expired;
      const isUrg = ['high', 'critical', 'immediate', 'red'].includes(String(u.latest_emotion?.level || '').toLowerCase());
      if (state.userFilter === 'pending' && st.approved) return false;
      if (state.userFilter === 'active' && !isAct) return false;
      if (state.userFilter === 'locked' && (isAct || !st.approved)) return false;
      if (state.userFilter === 'urgent' && !isUrg) return false;
      if (q) {
        const hay = (String(u.username || '') + ' ' + String(u.display_name || '')).toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (!list.length) {
      box.innerHTML = '<div class="sov-empty">Không có người dùng nào khớp bộ lọc (hoặc chưa kết nối Backend /api/admin/users).</div>';
      return;
    }

    box.innerHTML = `
      <div class="sov-table-wrap">
        <table class="sov-table">
          <thead><tr><th>Người dùng</th><th>Trạng thái</th><th>Cảm xúc gần nhất</th><th>Lượt còn</th><th>Thao tác nhanh</th></tr></thead>
          <tbody>
            ${list.slice(0, 120).map((u) => {
              const st = u.status || {};
              const isAct = st.approved && st.active && !st.expired;
              const emoLvl = String(u.latest_emotion?.level || 'low');
              const isUrg = ['high', 'critical', 'immediate', 'red'].includes(emoLvl.toLowerCase());
              return `<tr>
                <td><b>${esc(u.display_name || u.username)}</b><br><small style="color:var(--v2-muted)">@${esc(u.username)}</small></td>
                <td>${!st.approved ? '<span class="sov-tag sov-tag-pro">Chờ duyệt</span>' : (isAct ? '<span class="sov-tag sov-tag-green">Đang dùng</span>' : '<span class="sov-tag sov-tag-red">Khóa / Hết hạn</span>')}</td>
                <td><span class="sov-tag ${isUrg ? 'sov-tag-red' : ''}">${esc(u.latest_emotion?.label || 'bình thường')} (${esc(emoLvl)})</span></td>
                <td style="font-family:var(--v2-mono);font-weight:700">${st.questions_left == null ? '∞' : esc(st.questions_left)}</td>
                <td class="sov-row-inline">
                  ${!st.approved ? `<button type="button" class="sov-btn sov-btn-gold sov-btn-sm" data-sys-act="approve" data-u="${esc(u.username)}">✓ Duyệt</button>` : ''}
                  <button type="button" class="sov-btn sov-btn-sm" data-sys-act="toggle" data-u="${esc(u.username)}" data-next="${!isAct}">${isAct ? '🔒 Khóa' : '🔓 Mở'}</button>
                  <button type="button" class="sov-btn sov-btn-sm" data-sys-act="msg" data-u="${esc(u.username)}">💬 Nhắn</button>
                  <button type="button" class="sov-btn sov-btn-cyan sov-btn-sm" data-sys-act="pro" data-u="${esc(u.username)}">👑 Pro</button>
                </td>
              </tr>`;
            }).join('')}
          </tbody>
        </table>
      </div>`;
  }

  function renderAlertsAndRag() {
    const aBox = $('sovSysAlertsBox');
    if (aBox) {
      aBox.innerHTML = state.sysAlerts.length
        ? state.sysAlerts.slice(0, 40).map((a) => `
            <div class="sov-card accent-red" style="padding:12px 14px;margin-bottom:8px">
              <div class="sov-row-inline" style="justify-content:space-between">
                <span class="sov-tag sov-tag-red">🚨 ${esc(a.level || 'ALERT')} · ${esc(a.username || a.client_id_hash || 'học sinh')}</span>
                <small style="color:var(--v2-muted)">${esc(fmtTime(a.created_at))}</small>
              </div>
              <p style="margin:6px 0 6px;font-size:13px">${esc(a.message_excerpt || '')}</p>
              ${a.username ? `<button type="button" class="sov-btn sov-btn-cyan sov-btn-sm" data-handoff-uid="${esc(a.username)}">🤝 Tiếp quản Chat hỗ trợ @${esc(a.username)}</button>` : ''}
            </div>`).join('')
        : '<div class="sov-empty">Không có cảnh báo SOS nào gần đây.</div>';
    }
    const kBox = $('sovSysTopicsBox');
    if (kBox) {
      kBox.innerHTML = state.sysTopics.length
        ? `<div class="sov-row-inline">${state.sysTopics.map((t, i) => `<span class="sov-tag sov-tag-cyan">${i + 1}. ${esc(t)}</span>`).join('')}</div>`
        : '<div class="sov-empty">Kho tri thức RAG chưa có chủ đề hoặc chưa kết nối máy chủ.</div>';
    }
  }

  /* -------------------- 6. RADAR, SKINS, PRO 10K -------------------- */
  async function punishMute(player, minutes) {
    const uid = normUid(player.uid || player.name);
    const untilDate = minutes > 0 ? new Date(Date.now() + minutes * 60000) : null;
    const untilIso = untilDate ? untilDate.toISOString() : null;
    if (untilDate) state.mutedMap.set(uid, untilDate.getTime()); else state.mutedMap.delete(uid);
    const sb = getSupabase();
    if (sb && typeof sb.from === 'function' && uid && uid !== 'guest') {
      try { await sb.from('user_progress').upsert({ user_id: uid, muted_until: untilIso }, { onConflict: 'user_id' }); } catch (_) {}
    }
    await broadcastAdminAction({ type: 'mute', target_uid: player.uid || uid, target_key: player.key || '', target_name: player.name || uid, minutes, muted_until: untilIso });
    renderRadarList();
    sovToast(minutes > 0 ? `🔇 Đã cấm chat ${player.name} (${minutes}p)` : `🔊 Đã mở chat cho ${player.name}`);
  }

  async function punishKick(player, isBan) {
    const uid = normUid(player.uid || player.name);
    if (isBan) {
      if (!window.confirm(`⛔ KHÓA TÀI KHOẢN (BAN) "${player.name}" (@${uid})?`)) return;
      const sb = getSupabase();
      if (sb && typeof sb.from === 'function' && uid && uid !== 'guest') {
        try { await sb.from('user_progress').upsert({ user_id: uid, is_banned: true }, { onConflict: 'user_id' }); } catch (_) {}
      }
      if (uid && uid !== 'guest') {
        try { await apiRequest('/api/admin/users/' + encodeURIComponent(uid) + '/limits', { method: 'POST', body: JSON.stringify({ active: false }) }); } catch (_) {}
      }
    }
    await broadcastAdminAction({ type: 'kick', ban: !!isBan, target_uid: player.uid || uid, target_key: player.key || '', target_name: player.name || uid, reason: isBan ? 'Tài khoản bị Admin khóa.' : 'Admin mời rời khỏi phòng.' });
    sovToast(isBan ? `⛔ Đã BAN ${player.name}!` : `🚪 Đã đá ${player.name}!`);
  }

  function renderRadarList() {
    const box = $('sovRadarList');
    if (!box) return;
    const players = Array.from(state.presenceMap.values());
    if (!players.length) {
      box.innerHTML = '<div class="sov-empty">📡 Hiện chưa có học sinh nào Online trong Hân Academy.</div>';
      return;
    }
    const now = Date.now();
    box.innerHTML = players.map((p, idx) => {
      const uid = normUid(p.uid || p.name || 'guest');
      const lv = Math.max(1, parseInt(p.level, 10) || 1);
      const mutedUntil = state.mutedMap.get(uid) || 0;
      const isMuted = mutedUntil > now;
      const muteMinLeft = isMuted ? Math.max(1, Math.ceil((mutedUntil - now) / 60000)) : 0;
      return `
        <div class="sov-player-row">
          <div class="sov-player-id">
            <div class="sov-avatar ${p.pro ? 'is-pro' : ''}">${esc(String(p.name || 'U').slice(0, 1).toUpperCase())}</div>
            <div>
              <div class="sov-player-name">
                <span>${esc(p.name || 'Bạn học')}</span>
                <small style="color:var(--v2-muted)">@${esc(uid)}</small>
                ${p.pro ? '<span class="sov-tag sov-tag-pro">✦ PRO</span>' : ''}
                ${isMuted ? `<span class="sov-tag sov-tag-red">🔇 MUTE (${muteMinLeft}p)</span>` : ''}
              </div>
              <div class="sov-player-sub">🎓 ${esc(rankTitleOf(lv))} · Lv.${lv} · POS (${Math.round(Number(p.x) || 0)}, ${Math.round(Number(p.y) || 0)})</div>
            </div>
          </div>
          <div class="sov-punish-group">
            <button type="button" class="sov-btn sov-btn-warn sov-btn-sm" data-radar-act="mute10" data-pidx="${idx}">🔇 10p</button>
            <button type="button" class="sov-btn sov-btn-warn sov-btn-sm" data-radar-act="mute60" data-pidx="${idx}">🔇 60p</button>
            ${isMuted ? `<button type="button" class="sov-btn sov-btn-cyan sov-btn-sm" data-radar-act="unmute" data-pidx="${idx}">🔊 Mở</button>` : ''}
            <button type="button" class="sov-btn sov-btn-red sov-btn-sm" data-radar-act="kick" data-pidx="${idx}">🚪 Kick</button>
            <button type="button" class="sov-btn sov-btn-red sov-btn-sm" data-radar-act="ban" data-pidx="${idx}">⛔ Ban</button>
          </div>
        </div>`;
    }).join('');
  }

  function pickSkinSrc(row) {
    return row && typeof row === 'object' ? String(row.image || row.image_data || row.data_url || row.url || '').trim() : '';
  }
  async function loadUserSkins() {
    const box = $('sovSkinGrid');
    if (box) box.innerHTML = '<div class="sov-empty">⏳ Đang tải user_skins từ Supabase…</div>';
    const sb = getSupabase();
    let list = [];
    if (sb && typeof sb.from === 'function') {
      try {
        const res = await sb.from('user_skins').select('*').limit(120);
        if (res && Array.isArray(res.data)) list = res.data.filter((r) => pickSkinSrc(r));
      } catch (e) {
        if (box) box.innerHTML = `<div class="sov-empty">⚠️ Lỗi đọc user_skins: ${esc(e.message || e)}</div>`;
        return;
      }
    }
    state.skins = list;
    renderSkinGrid();
  }
  function renderSkinGrid() {
    const box = $('sovSkinGrid');
    if (!box) return;
    const q = state.skinFilter.trim().toLowerCase();
    const items = state.skins.filter((r) => !q || String(r.user_id || '').toLowerCase().includes(q));
    if (!items.length) { box.innerHTML = '<div class="sov-empty">Chưa có skin nào khớp bộ lọc.</div>'; return; }
    box.innerHTML = items.map((row, idx) => `
      <article class="sov-skin-card">
        <div class="sov-skin-thumb"><img src="${esc(pickSkinSrc(row))}" alt="Skin" loading="lazy"></div>
        <div class="sov-skin-owner">@${esc(row.user_id || 'unknown')}</div>
        <button type="button" class="sov-btn sov-btn-red sov-btn-sm" data-destroy-skin="${idx}">🔥 Tiêu hủy / Reset</button>
      </article>`).join('');
  }
  async function destroySkin(idx) {
    const row = state.skins[idx];
    if (!row) return;
    const uid = String(row.user_id || '');
    if (!window.confirm(`🔥 Tiêu hủy skin của @${uid}?`)) return;
    const sb = getSupabase();
    if (sb && typeof sb.from === 'function') {
      try {
        let q = sb.from('user_skins').delete();
        if (row.id != null) q = q.eq('id', row.id);
        else if (row.slot != null) q = q.eq('user_id', uid).eq('slot', row.slot);
        else q = q.eq('user_id', uid);
        await q;
      } catch (_) {}
    }
    state.skins.splice(idx, 1);
    renderSkinGrid();
    await broadcastAdminAction({ type: 'skin_reset', target_uid: uid, slot: row.slot ?? null });
    sovToast(`🔥 Đã reset skin @${uid}!`);
  }

  async function lookupProUser(rawUser) {
    const uid = normUid(rawUser);
    const box = $('sovProLookupBox');
    if (!uid) { if (box) box.innerHTML = '<div class="sov-empty">Nhập username/email để tra cứu Pro 10k.</div>'; return; }
    state.proLookup = { user_id: uid, plan: 'free', pro_expires_at: null, daily_used: 0 };
    const sb = getSupabase();
    if (sb && typeof sb.from === 'function') {
      try {
        const res = await sb.from('subscriptions').select('*').eq('user_id', uid).maybeSingle();
        if (res && res.data) state.proLookup = res.data;
      } catch (_) {}
    }
    renderProLookupBox();
  }
  function renderProLookupBox() {
    const box = $('sovProLookupBox');
    if (!box || !state.proLookup) return;
    const d = state.proLookup;
    const expMs = d.pro_expires_at ? new Date(d.pro_expires_at).getTime() : 0;
    const activePro = d.plan === 'pro' && (!expMs || expMs > Date.now());
    box.innerHTML = `
      <div class="sov-player-row">
        <div class="sov-player-id">
          <div class="sov-avatar ${activePro ? 'is-pro' : ''}">${activePro ? '👑' : 'U'}</div>
          <div>
            <div class="sov-player-name">@${esc(d.user_id)} ${activePro ? '<span class="sov-tag sov-tag-pro">PRO 10K</span>' : '<span class="sov-tag">FREE</span>'}</div>
            <div class="sov-player-sub">Hạn: <b>${activePro ? esc(fmtTime(d.pro_expires_at)) : 'Chưa kích hoạt'}</b> · Đã dùng: <b>${esc(d.daily_used ?? 0)}/${activePro ? 100 : 20}</b></div>
          </div>
        </div>
        <div class="sov-punish-group">
          <button type="button" class="sov-btn sov-btn-gold sov-btn-sm" id="sovGrantProBtn" data-uid="${esc(d.user_id)}">👑 Cấp Pro 30 ngày</button>
          <button type="button" class="sov-btn sov-btn-red sov-btn-sm" id="sovRevokeProBtn" data-uid="${esc(d.user_id)}">✕ Thu hồi</button>
        </div>
      </div>`;
  }
  async function setProSubscription(rawUid, grant) {
    const uid = normUid(rawUid);
    if (!uid) return;
    const now = new Date();
    let nextExpIso = null;
    if (grant) {
      let base = now;
      if (state.proLookup?.user_id === uid && state.proLookup.plan === 'pro' && state.proLookup.pro_expires_at) {
        const c = new Date(state.proLookup.pro_expires_at);
        if (!Number.isNaN(c.getTime()) && c > now) base = c;
      }
      nextExpIso = new Date(base.getTime() + 30 * 86400 * 1000).toISOString();
    }
    const sb = getSupabase();
    if (sb && typeof sb.from === 'function') {
      try {
        await sb.from('subscriptions').upsert(
          grant ? { user_id: uid, plan: 'pro', pro_expires_at: nextExpIso, last_reset_date: vnTodayIso() } : { user_id: uid, plan: 'free', pro_expires_at: null },
          { onConflict: 'user_id' }
        );
      } catch (_) {}
    }
    state.proLookup = { user_id: uid, plan: grant ? 'pro' : 'free', pro_expires_at: nextExpIso, daily_used: state.proLookup?.daily_used || 0 };
    renderProLookupBox();
    await broadcastAdminAction({ type: 'pro_updated', target_uid: uid, is_pro: !!grant, pro_expires_at: nextExpIso });
    void refreshProStats();
    sovToast(grant ? `👑 Đã cấp PRO 30 ngày cho @${uid}!` : `✕ Đã thu hồi PRO của @${uid}!`);
  }
  async function loadPendingProOrders() {
    const box = $('sovOrdersList');
    if (!box) return;
    let orders = [];
    try {
      const d = await apiRequest('/api/admin/orders');
      orders = Array.isArray(d.orders) ? d.orders : [];
    } catch (_) {
      const sb = getSupabase();
      if (sb && typeof sb.from === 'function') {
        try {
          const r = await sb.from('orders').select('*').eq('status', 'pending').order('created_at', { ascending: false }).limit(50);
          if (r && Array.isArray(r.data)) orders = r.data;
        } catch (_) {}
      }
    }
    state.proOrders = orders;
    if (!orders.length) { box.innerHTML = '<div class="sov-empty">Không có đơn Pro 10k chờ duyệt.</div>'; return; }
    box.innerHTML = orders.map((o) => `
      <div class="sov-player-row">
        <div>
          <div class="sov-player-name"><code style="font-family:var(--v2-mono)">${esc(o.order_code)}</code> <span class="sov-tag sov-tag-pro">${Number(o.amount || 10000).toLocaleString('vi-VN')}đ</span></div>
          <div class="sov-player-sub">@${esc(o.user_id)} · ${esc(fmtTime(o.created_at))}</div>
        </div>
        <button type="button" class="sov-btn sov-btn-gold sov-btn-sm" data-approve-order="${esc(o.order_code)}" data-order-uid="${esc(o.user_id)}">✓ Duyệt (+30 ngày)</button>
      </div>`).join('');
  }
  async function approveProOrder(orderCode, orderUid) {
    try {
      await apiRequest('/api/admin/orders/' + encodeURIComponent(orderCode) + '/approve', { method: 'POST' });
      await broadcastAdminAction({ type: 'pro_updated', target_uid: normUid(orderUid), is_pro: true });
      sovToast(`✅ Đã duyệt đơn ${orderCode}!`);
    } catch (_) {
      const sb = getSupabase();
      if (sb && typeof sb.from === 'function') {
        await sb.from('orders').update({ status: 'approved', approved_at: new Date().toISOString() }).eq('order_code', orderCode);
      }
      await setProSubscription(orderUid, true);
    }
    await loadPendingProOrders();
    void refreshProStats();
  }

  function syncNpcFormUi() {
    const swWrap = $('sovNpcMasterWrap');
    const swBtn = $('sovNpcMasterBtn');
    if (swWrap) swWrap.classList.toggle('is-off', !state.world.npc_enabled);
    if (swBtn) swBtn.textContent = state.world.npc_enabled ? '⚡ ĐANG BẬT (ON)' : '⛔ ĐANG TẮT (OFF)';
    if ($('sovNpcMaxRange')) $('sovNpcMaxRange').value = String(state.world.max_characters);
    if ($('sovNpcMaxVal')) $('sovNpcMaxVal').textContent = state.world.max_characters + ' nhân vật';
    if ($('sovNpcSpeedRange')) $('sovNpcSpeedRange').value = String(state.world.dialogue_interval_sec);
    if ($('sovNpcSpeedVal')) $('sovNpcSpeedVal').textContent = state.world.dialogue_interval_sec + ' giây / câu';
    state.shellEl?.querySelectorAll('[data-npc-mode]').forEach((b) => b.classList.toggle('is-active', b.dataset.npcMode === state.world.npc_mode));
    if ($('sovNpcLines') && document.activeElement !== $('sovNpcLines')) $('sovNpcLines').value = state.world.npc_lines.join('\n');
  }

  /* -------------------- 7. GIAO DIỆN AUTH GATE & DASHBOARD V2 -------------------- */
  function renderAuthGate() {
    if (!state.shellEl) return;
    state.shellEl.innerHTML = `
      <div class="sov-gate">
        <div class="sov-gate-head">
          <span class="sov-badge"><span class="sov-live-dot"></span>HÂN ADMIN DASHBOARD V2</span>
          ${state.isModal ? '<button type="button" class="sov-btn sov-btn-sm" id="sovGateCloseBtn">✕ Đóng</button>' : ''}
        </div>
        <h2>Xác Thực Quản Trị Viên</h2>
        <p>Đăng nhập bằng tài khoản Admin hoặc khóa X-Admin-Key để mở bảng điều khiển & AI Giám sát.</p>
        <div class="sov-control-stack">
          <div class="sov-field">
            <span class="sov-field-label">Khóa Admin (X-Admin-Key)</span>
            <div class="sov-row-inline">
              <input type="password" class="sov-input" id="sovGateKeyInput" placeholder="Nhập Admin Key…" style="flex:1" autocomplete="off">
              <button type="button" class="sov-btn sov-btn-cyan" id="sovGateKeyBtn">Mở khóa</button>
            </div>
          </div>
          <div class="sov-gate-divider">Hoặc tài khoản Admin</div>
          <div class="sov-form-grid">
            <input type="text" class="sov-input" id="sovGateUser" placeholder="Tên đăng nhập" autocomplete="username">
            <input type="password" class="sov-input" id="sovGatePass" placeholder="Mật khẩu" autocomplete="current-password">
          </div>
          <button type="button" class="sov-btn sov-btn-dark" id="sovGateLoginBtn">Đăng nhập Admin V2</button>
          ${isLocalHost() ? '<div class="sov-gate-divider">Localhost</div><button type="button" class="sov-btn sov-btn-warn" id="sovGateLocalDevBtn">🧪 Mở nhanh chế độ Test (Localhost)</button>' : ''}
          <div id="sovGateMsg" style="color:var(--v2-red);font-size:12.5px;min-height:1.2em"></div>
        </div>
      </div>`;

    $('sovGateCloseBtn')?.addEventListener('click', closeAdminPanel);
    $('sovGateKeyBtn')?.addEventListener('click', async () => {
      const k = $('sovGateKeyInput')?.value.trim() || '';
      if (!k) { $('sovGateMsg').textContent = 'Vui lòng nhập Admin Key.'; return; }
      sessionStorage.setItem(ADMIN_KEY_SESSION, k);
      try { await apiRequest('/api/admin/users'); state.verified = true; mountDashboardV2(); }
      catch (e) { sessionStorage.removeItem(ADMIN_KEY_SESSION); $('sovGateMsg').textContent = 'Lỗi xác thực: ' + e.message; }
    });
    $('sovGateLoginBtn')?.addEventListener('click', async () => {
      const username = $('sovGateUser')?.value.trim() || '';
      const password = $('sovGatePass')?.value || '';
      if (!username || !password) { $('sovGateMsg').textContent = 'Nhập đủ tài khoản và mật khẩu.'; return; }
      const uKey = username.toLowerCase();
      if (BUILTIN_ADMINS[uKey] && BUILTIN_ADMINS[uKey] === password) {
        sessionStorage.setItem(DIRECT_ADMIN_SESSION, uKey);
        state.verified = true;
        state.adminName = uKey === 'huy' ? 'Gia Huy' : username;
        mountDashboardV2();
        sovToast('✅ Đăng nhập Admin thành công (@' + uKey + ')!');
        return;
      }
      try {
        const res = await fetch(apiBaseUrl('/api/admin/login'), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username, password }) });
        const d = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(d.detail || ('HTTP ' + res.status));
        localStorage.setItem(ADMIN_TOKEN_KEY, d.token || '');
        state.verified = true; state.adminName = username;
        mountDashboardV2();
      } catch (e) { $('sovGateMsg').textContent = 'Đăng nhập thất bại: ' + e.message; }
    });
    $('sovGateLocalDevBtn')?.addEventListener('click', () => {
      if (!isLocalHost()) return;
      sessionStorage.setItem(LOCAL_DEV_ADMIN_KEY, '1');
      state.verified = true; state.adminName = 'Gia Huy (Local)';
      mountDashboardV2();
    });
  }

  function switchTab(tab) {
    state.activeTab = tab;
    state.shellEl?.querySelectorAll('.v2-nav-btn').forEach((b) => b.classList.toggle('is-active', b.dataset.v2Tab === tab));
    state.shellEl?.querySelectorAll('.sov-pane').forEach((p) => p.classList.toggle('is-active', p.id === 'v2-pane-' + tab));
    if (tab === 'users') { renderUsersTable(); void loadLegacySystemData(); }
    else if (tab === 'ai') { renderAiMonitorPane(); void loadAiMonitorAll(false); }
    else if (tab === 'meeting') { renderMeetingPane(); }
    else if (tab === 'bots') { loadWorldTelemetry(); renderBotsAndLinksPane(); }
    else if (tab === 'map') { loadWorldTelemetry(); void loadMapStudio(); renderMapStudioPane(); }
    else if (tab === 'comms') { renderCommsPane(); }
    else if (tab === 'health') { renderHealthPane(); void measureHealthMetrics(); }
    else if (tab === 'laws') { renderLawsPane(); }
    else if (tab === 'radar') renderRadarList();
    else if (tab === 'npc') syncNpcFormUi();
    else if (tab === 'skins') void loadUserSkins();
    else if (tab === 'pro') void loadPendingProOrders();
    else if (tab === 'alerts') renderAlertsAndRag();
  }

  function mountDashboardV2() {
    if (!state.shellEl) return;
    const hr = new Date().getHours();
    const greet = hr < 12 ? 'Chào buổi sáng' : (hr < 18 ? 'Chào buổi chiều' : 'Chào buổi tối');

    state.shellEl.innerHTML = `
      <div class="v2-layout">
        <!-- SIDEBAR -->
        <aside class="v2-sidebar">
          <div class="v2-brand">
            <div class="v2-brand-icon">H</div>
            <div>
              <div class="v2-brand-name">Hân Admin V2</div>
              <div class="v2-brand-sub">Glass Control Center</div>
            </div>
          </div>

          <div class="v2-nav-sec">
            <div class="v2-nav-lbl">Dashboard</div>
            <button type="button" class="v2-nav-btn is-active" data-v2-tab="overview"><span>📊 Tổng quan & Số liệu</span></button>
            <button type="button" class="v2-nav-btn" data-v2-tab="users"><span>👥 Người dùng & Bảng số</span><span class="v2-nav-badge" id="v2BadgeUsers">0</span></button>
            <button type="button" class="v2-nav-btn" data-v2-tab="comms"><span>🎁 Tặng Xu · TB · Chat</span><span class="v2-nav-badge is-red" id="v2BadgeComms" style="display:none">0</span></button>
            <button type="button" class="v2-nav-btn" data-v2-tab="ai"><span>🤖 AI Giám sát</span><span class="v2-nav-badge is-red" id="v2BadgeAi">OFF</span></button>
            <button type="button" class="v2-nav-btn" data-v2-tab="meeting"><span>🏛️ Phòng Họp AI &amp; Báo cáo</span></button>
          </div>

          <div class="v2-nav-sec">
            <div class="v2-nav-lbl">Hân Academy & Map</div>
            <button type="button" class="v2-nav-btn" data-v2-tab="bots"><span>🤖 Bot & Nhà ở (52)</span><span class="v2-nav-badge" id="v2BadgeBots">52</span></button>
            <button type="button" class="v2-nav-btn" data-v2-tab="map"><span>🗺️ Bản đồ & Đường đi</span></button>
            <button type="button" class="v2-nav-btn" data-v2-tab="laws"><span>⚖️ Pháp Luật & Tòa án</span></button>
            <button type="button" class="v2-nav-btn" data-v2-tab="radar"><span>📡 Radar & Trừng phạt</span><span class="v2-nav-badge" id="v2BadgeRadar">0</span></button>
            <button type="button" class="v2-nav-btn" data-v2-tab="npc"><span>🎭 Điều khiển NPC</span></button>
            <button type="button" class="v2-nav-btn" data-v2-tab="skins"><span>🛡️ Kiểm duyệt Skin</span></button>
          </div>

          <div class="v2-nav-sec">
            <div class="v2-nav-lbl">Hệ thống</div>
            <button type="button" class="v2-nav-btn" data-v2-tab="health"><span>🩺 Sức khỏe · RAM · Cache</span></button>
            <button type="button" class="v2-nav-btn" data-v2-tab="pro"><span>👑 Pro 10k & Lệnh</span></button>
            <button type="button" class="v2-nav-btn" data-v2-tab="alerts"><span>🚨 SOS · RAG · Cloud</span><span class="v2-nav-badge is-red" id="v2BadgeAlerts">0</span></button>
          </div>

          <div class="v2-sidebar-foot">
            <div><span class="sov-live-dot"></span>Hệ thống trực tuyến</div>
            <button type="button" class="sov-btn sov-btn-red sov-btn-sm" id="sovLogoutAdminBtn">Đăng xuất Admin</button>
          </div>
        </aside>

        <!-- MAIN -->
        <main class="v2-main">
          <header class="v2-topbar">
            <div class="v2-search">
              <span>🔍</span>
              <input type="search" id="v2GlobalSearch" placeholder="Tìm nhanh tài khoản người dùng…" />
            </div>
            <div class="v2-top-actions">
              <button type="button" class="sov-btn sov-btn-glass sov-btn-sm" id="v2RefreshAllBtn">↻ Làm mới</button>
              <button type="button" class="sov-btn sov-btn-glass sov-btn-sm" id="exportDatasetBtn">📊 Xuất CSV</button>
              <div class="v2-profile">
                <div class="v2-avatar">${esc(state.adminName.slice(0, 2).toUpperCase())}</div>
                <span>${esc(state.adminName)}</span>
              </div>
              ${state.isModal ? '<button type="button" class="sov-btn sov-btn-red sov-btn-sm" id="sovCloseModalBtn">✕</button>' : ''}
            </div>
          </header>

          <section class="v2-hero">
            <div>
              <h1>${greet}, ${esc(state.adminName)}</h1>
              <div class="v2-hero-sub">Quản lý người dùng, bảng số liệu thời gian thực & AI Giám sát Cloudflare</div>
            </div>
            <div class="v2-hero-btns">
              <button type="button" class="sov-btn sov-btn-glass sov-btn-sm" data-jump-tab="ai">🤖 Mở AI Giám sát</button>
              <button type="button" class="sov-btn sov-btn-dark sov-btn-sm" data-jump-tab="users">+ Quản lý Người dùng</button>
            </div>
          </section>

          <form class="sov-megaphone" id="sovMegaphoneForm" autocomplete="off">
            <div class="sov-megaphone-box">
              <span>📢</span>
              <input type="text" class="sov-input" id="sovBroadcastInput" maxlength="220" placeholder="Loa phát thanh toàn trường: nhập thông báo chạy nổi ngang màn hình mọi học sinh…">
            </div>
            <button type="submit" class="sov-btn sov-btn-gold sov-btn-sm">⚡ PHÁT LỆNH</button>
          </form>

          <!-- PANE 1: TỔNG QUAN & BIỂU ĐỒ SỐ LIỆU -->
          <section class="sov-pane is-active" id="v2-pane-overview">
            <div class="v2-charts-grid">
              <div class="sov-card">
                <div class="sov-card-head">
                  <div>
                    <h3 class="sov-card-title">📈 Biểu đồ hoạt động & Hiệu suất AI</h3>
                    <p class="sov-card-sub">Tự động lấy từ nhật ký mô hình hôm nay (hoặc phân bố hệ thống)</p>
                  </div>
                  <button type="button" class="sov-btn sov-btn-sm" data-jump-tab="ai">Chi tiết AI →</button>
                </div>
                <div class="v2-bars" id="v2OverviewBars"></div>
              </div>
              <div class="sov-card">
                <div class="sov-card-head">
                  <div>
                    <h3 class="sov-card-title">🍩 Cơ cấu tài khoản</h3>
                    <p class="sov-card-sub">Phân bổ người dùng thực tế</p>
                  </div>
                </div>
                <div class="v2-donut-wrap" id="v2OverviewDonut"></div>
              </div>
            </div>
            <div class="v2-kpi-grid" id="v2OverviewKpis"></div>
          </section>

          <!-- PANE 2: NGƯỜI DÙNG & BẢNG SỐ LIỆU CHI TIẾT -->
          <section class="sov-pane" id="v2-pane-users">
            <div class="sov-card accent-cyan">
              <div class="sov-card-head">
                <div>
                  <h3 class="sov-card-title">👥 Danh sách Người dùng & Bảng số liệu</h3>
                  <p class="sov-card-sub">Theo dõi trạng thái, cảm xúc gần nhất, lượt hỏi còn lại & duyệt/khóa trực tiếp.</p>
                </div>
                <div class="sov-row-inline" id="v2UserMetricsBar"></div>
              </div>

              <div class="sov-row-inline" style="justify-content:space-between;margin-bottom:12px">
                <div class="sov-seg" id="v2UserFilterSeg">
                  <button type="button" class="is-active" data-ufilter="all">Tất cả</button>
                  <button type="button" data-ufilter="pending">Chờ duyệt</button>
                  <button type="button" data-ufilter="active">Đang dùng</button>
                  <button type="button" data-ufilter="locked">Khóa</button>
                  <button type="button" data-ufilter="urgent">Cảm xúc cao</button>
                </div>
                <input type="search" class="sov-input" id="v2UserSearchInput" placeholder="Lọc theo tên / @username…" style="max-width:240px">
              </div>

              <div class="sov-form-grid" style="margin-bottom:12px">
                <input type="text" class="sov-input" id="sovBetaUser" placeholder="Cấp TK Beta mới (vd: hs01)">
                <input type="password" class="sov-input" id="sovBetaPass" placeholder="Mật khẩu (>= 4 ký tự)">
                <input type="number" class="sov-input" id="sovBetaMin" value="43200" placeholder="Số phút (0 = vô hạn)">
                <button type="button" class="sov-btn sov-btn-cyan" id="sovCreateBetaBtn">＋ Cấp TK Beta</button>
              </div>
              <div id="sovSysUsersBox"></div>
            </div>
          </section>

          <!-- PANE 2B: 🎁 TẶNG TIỀN XU · THÔNG BÁO HỆ THỐNG · CHAT TRỰC TIẾP VỚI NGƯỜI DÙNG -->
          <section class="sov-pane" id="v2-pane-comms">
            <div class="sov-grid-2">
              <!-- Tặng Xu -->
              <div class="sov-card accent-gold">
                <h3 class="sov-card-title" style="margin-bottom:8px">🎁 Cấp / Tặng Tiền Xu Cho Người Dùng</h3>
                <div class="sov-control-stack">
                  <div class="sov-form-grid">
                    <select class="sov-select" id="v2GiftTargetMode">
                      <option value="ALL">🌐 Tặng TẤT CẢ mọi người</option>
                      <option value="SINGLE">👤 Tặng 1 người cụ thể</option>
                    </select>
                    <input type="text" class="sov-input" id="v2GiftUser" placeholder="@username (nếu tặng riêng)">
                  </div>
                  <div class="sov-row-inline">
                    <input type="number" class="sov-input" id="v2GiftAmount" value="100" min="1" style="max-width:130px" placeholder="Số Xu">
                    <button type="button" class="sov-btn sov-btn-sm" data-gift-preset="50">+50</button>
                    <button type="button" class="sov-btn sov-btn-sm" data-gift-preset="200">+200</button>
                    <button type="button" class="sov-btn sov-btn-sm" data-gift-preset="500">+500</button>
                    <button type="button" class="sov-btn sov-btn-sm" data-gift-preset="1000">+1000</button>
                  </div>
                  <input type="text" class="sov-input" id="v2GiftReason" placeholder="Lời nhắn / Lý do tặng (vd: Quà sự kiện cuối tuần!)">
                  <button type="button" class="sov-btn sov-btn-gold" id="v2GiftSendBtn">💰 Gửi Tặng Xu Ngay</button>
                </div>
              </div>

              <!-- Thông báo Hệ thống -->
              <div class="sov-card accent-cyan">
                <h3 class="sov-card-title" style="margin-bottom:8px">📢 Gửi Thông Báo Hệ Thống (Mọi Người / Từng Người)</h3>
                <div class="sov-control-stack">
                  <div class="sov-form-grid">
                    <select class="sov-select" id="v2NotiTargetMode">
                      <option value="ALL">🌐 Gửi TẤT CẢ mọi người</option>
                      <option value="SINGLE">👤 Gửi riêng 1 người</option>
                    </select>
                    <input type="text" class="sov-input" id="v2NotiUser" placeholder="@username (nếu gửi riêng)">
                    <select class="sov-select" id="v2NotiLevel">
                      <option value="info">📢 Thông tin</option>
                      <option value="gift">🎉 Sự kiện / Quà</option>
                      <option value="warn">⚠️ Cảnh báo</option>
                    </select>
                  </div>
                  <textarea class="sov-textarea" id="v2NotiMsg" rows="2" placeholder="Nhập nội dung thông báo hệ thống…"></textarea>
                  <button type="button" class="sov-btn sov-btn-cyan" id="v2NotiSendBtn">🚀 Phát Thông Báo Hệ Thống</button>
                </div>
              </div>
            </div>

            <!-- Chat trực tiếp với Người dùng -->
            <div class="sov-card accent-cyan">
              <div class="sov-card-head">
                <div>
                  <h3 class="sov-card-title" id="v2ChatActiveHead">💬 Chat Trực Tiếp Với Người Dùng</h3>
                  <p class="sov-card-sub">Tin nhắn gửi đi sẽ báo ngay trên màn hình game & lưu vào hộp thư Smartphone của người dùng.</p>
                </div>
                <input type="text" class="sov-input" id="v2ChatManualUser" placeholder="Hoặc nhập @username bất kỳ…" style="max-width:210px">
              </div>
              <div class="v2-chat-shell">
                <div class="v2-chat-peers" id="v2ChatPeers"></div>
                <div class="v2-chat-box">
                  <div class="ai-chat-log" id="v2ChatLog" style="max-height:280px"></div>
                  <div class="v2-quick-replies" id="v2QuickReplies">
                    ${QUICK_REPLIES.map((qr, i) => `<button type="button" class="v2-qr-btn" data-qr-idx="${i}">⚡ ${esc(qr.slice(0, 34))}…</button>`).join('')}
                  </div>
                  <div class="sov-row-inline">
                    <input type="text" class="sov-input" id="v2ChatInput" placeholder="Nhập tin nhắn trả lời người dùng…" style="flex:1">
                    <button type="button" class="sov-btn sov-btn-cyan" id="v2ChatSendBtn">➤ Gửi</button>
                  </div>
                </div>
              </div>
            </div>

            <div class="sov-card">
              <h3 class="sov-card-title" style="margin-bottom:8px">📜 Lịch Sử Tặng Xu & Thông Báo Gần Đây</h3>
              <div class="v2-road-list" id="v2GiftLogBox"></div>
            </div>
          </section>

          <!-- PANE 3: 🤖 AI GIÁM SÁT & SỐ LIỆU CỤ THỂ TỪNG CON AI -->
          <section class="sov-pane" id="v2-pane-ai">
            <div class="sov-master-switch is-off" id="v2AiSwitchCard"></div>
            <div class="sov-card accent-gold" id="v2AiControlCard"></div>
            <div class="sov-card accent-cyan">
              <div class="sov-card-head">
                <div>
                  <h3 class="sov-card-title">🧠 Số Liệu Cụ Thể Từng Con AI Trong Hệ Thống</h3>
                  <p class="sov-card-sub">Theo dõi riêng từng mô hình: lượt gọi, độ trễ TB, tỷ lệ lỗi, phân tải & trạng thái kết nối.</p>
                </div>
              </div>
              <div class="v2-ai-grid" id="v2PerAiCards"></div>
            </div>

            <div class="sov-card accent-cyan">
              <div class="sov-card-head">
                <div>
                  <h3 class="sov-card-title">💬 Hỏi AI Giám Sát (Admin Copilot)</h3>
                  <p class="sov-card-sub">Mỗi câu hỏi đều đọc số liệu server mới nhất và tự động đối chiếu con số.</p>
                </div>
              </div>
              <div class="sov-row-inline" style="margin-bottom:10px">
                <button type="button" class="sov-btn sov-btn-sm" data-ai-need-on="1" data-ai-intent="health">🔍 Sức khỏe hệ thống</button>
                <button type="button" class="sov-btn sov-btn-sm" data-ai-need-on="1" data-ai-intent="stats">📊 Thống kê người dùng & tâm lý</button>
                <button type="button" class="sov-btn sov-btn-sm" data-ai-need-on="1" data-ai-intent="urgent">🚨 Lọc học sinh cần can thiệp gấp</button>
                <button type="button" class="sov-btn sov-btn-sm" data-ai-need-on="1" data-ai-intent="errors">🛠️ 5 lỗi kỹ thuật gần nhất</button>
              </div>
              <div class="ai-chat-log" id="v2AiChatLog"></div>
              <div class="sov-row-inline" style="margin-top:10px">
                <input type="text" class="sov-input" id="v2AiQuestion" maxlength="500" placeholder="Hỏi AI Giám sát (vd: Hôm nay mô hình nào bị lỗi? Có học sinh nào mức Critical không?)" style="flex:1">
                <button type="button" class="sov-btn sov-btn-cyan" id="v2AiAskBtn" data-ai-need-on="1">➤ Gửi AI</button>
              </div>
            </div>

            <div class="sov-card" id="v2AiPoolCard"></div>
            <div class="sov-card" id="v2AiTeleCard"></div>
            <div class="sov-card" id="v2AiFactsCard"></div>
          </section>

          <!-- PANE 3B: ĐỘI NGŨ BOT & LIÊN KẾT NGƯỜI DÙNG / CƠ SỞ / NHÀ Ở -->
          <section class="sov-pane" id="v2-pane-bots">
            <div id="v2BotsKpi"></div>
            <div class="sov-card accent-cyan">
              <div class="sov-card-head">
                <div>
                  <h3 class="sov-card-title">🏢 Liên kết Người dùng ↔ Bot ↔ Cơ sở kinh doanh</h3>
                  <p class="sov-card-sub">Đồng bộ thời gian thực từ thế giới 2D (doanh thu bot mua, tồn kho, lãi/lỗ & thuế Nhà nước).</p>
                </div>
                <button type="button" class="sov-btn sov-btn-cyan sov-btn-sm" id="v2SyncBotsBtn">↻ Đồng bộ Game 2D</button>
              </div>
              <div id="v2BotsBizBox"></div>
            </div>
            <div class="sov-card accent-gold">
              <div class="sov-card-head">
                <div>
                  <h3 class="sov-card-title">🏠 Quản lý 5 Căn nhà trống (Tối Bot ở · Chủ vào → Dọn sang KS/CC)</h3>
                  <p class="sov-card-sub">Bấm gán chủ nhà để ép các Bot cư dân đang ở tự động dọn sang Khách sạn / Chung cư ngay lập tức.</p>
                </div>
              </div>
              <div class="sov-radar-list" id="v2BotsHouseBox"></div>
            </div>
            <div class="sov-card">
              <div class="sov-card-head">
                <h3 class="sov-card-title">🤖 Danh sách chi tiết từng con Bot đang hoạt động</h3>
                <div class="sov-seg" id="v2BotFilterSeg">
                  <button type="button" class="is-active" data-bfilter="all">Tất cả</button>
                  <button type="button" data-bfilter="resident">Nhà nước & HS</button>
                  <button type="button" data-bfilter="service">Phục vụ</button>
                  <button type="button" data-bfilter="shipper">Shipper</button>
                  <button type="button" data-bfilter="customer">Khách hàng</button>
                </div>
              </div>
              <div id="v2BotsTableBox"></div>
            </div>
          </section>

          <!-- PANE 3C: MAP & ROAD STUDIO (ĐỒNG BỘ SUPABASE TOÀN SERVER · THÊM NHÀ & SỐ LÔ · NHÂN ĐÔI TÒA NHÀ KÈM BOT) -->
          <section class="sov-pane" id="v2-pane-map">
            <div class="sov-card accent-cyan">
              <div class="v2-map-toolbar">
                <div>
                  <h3 class="sov-card-title">🗺️ Map Studio V2.2 — Đường · Phân Lô Nhà · Nhân Đôi Tòa Nhà + Bot</h3>
                  <p class="sov-card-sub">Đồng bộ trực tiếp lên bảng <code>world_map_studio</code> (Supabase) để mọi người dùng trên mọi thiết bị đều thấy!</p>
                </div>
                <div class="sov-row-inline">
                  <span class="sov-tag sov-tag-pro" id="v2MapCloudBadge">☁️ Đang kiểm tra Supabase…</span>
                  <button type="button" class="sov-btn sov-btn-gold sov-btn-sm" id="v2MapSyncBtn">☁️ Lưu & Đồng bộ Mọi User</button>
                  <button type="button" class="sov-btn sov-btn-sm" id="v2MapResetBtn">↺ Mặc định</button>
                </div>
              </div>

              <div class="v2-draw-hint" id="v2DrawHint">
                ✏️ <b>Chế độ Vẽ Nhanh đang BẬT:</b> Giữ chuột &amp; <b>KÉO trên bản đồ</b> để vẽ đường ngay lập tức · Chọn <b>🏠 Đặt Lô Nhà</b> hoặc <b>🏢 Nhân đôi Tòa</b> rồi <b>CHẠM 1 CÁI</b> là đặt luôn · Chọn <b>🧹 Cục tẩy</b> để chạm xóa!
              </div>
              <div class="sov-row-inline" style="margin-bottom:10px;justify-content:space-between">
                <div class="sov-seg" id="v2MapPickSeg">
                  <button type="button" class="is-active" data-pick="road">🛣️ Kéo vẽ Đường</button>
                  <button type="button" data-pick="house">🏠 1-Chạm Lô Nhà</button>
                  <button type="button" data-pick="clone">🏢 1-Chạm Nhân đôi</button>
                  <button type="button" data-pick="zone">📍 1-Chạm Khu mới</button>
                  <button type="button" data-pick="move">✋ Di chuyển</button>
                  <button type="button" data-pick="restrict">⛔ Khu Cấm vào</button>
                  <button type="button" data-pick="teleport">✨ Dịch chuyển User</button>
                  <button type="button" data-pick="erase">🧹 Cục tẩy</button>
                </div>
                <button type="button" class="sov-btn sov-btn-sm" id="v2MapUndoBtn">↩️ Hoàn tác</button>
              </div>

              <div class="v2-map-studio">
                <div>
                  <div class="v2-map-canvas-wrap">
                    <canvas id="v2MapCanvas" width="600" height="500"></canvas>
                  </div>
                  <div class="v2-map-legend">
                    <span>⬜ Nhựa 2 làn</span><span>🟧 Đường gạch</span><span>🟦 Phố đi bộ</span>
                    <span>🟢 Lô Nhà trống</span><span>🟡 Nhà có chủ</span><span>🟧 Tòa nhân đôi (+Bot)</span>
                  </div>
                  <div class="sov-card" style="padding:11px;margin-top:10px">
                    <div style="font-weight:800;font-size:12.5px;margin-bottom:6px">🎛️ Điều Khiển Thế Giới & Kinh Tế Trên Map</div>
                    <div class="sov-row-inline" style="margin-bottom:6px">
                      <span style="font-size:11.5px;color:var(--v2-muted)">🕒 Giờ TP:</span>
                      <button type="button" class="sov-btn sov-btn-sm" data-set-hr="6">06h Sáng</button>
                      <button type="button" class="sov-btn sov-btn-sm" data-set-hr="12">12h Trưa</button>
                      <button type="button" class="sov-btn sov-btn-sm" data-set-hr="18">18h Chiều</button>
                      <button type="button" class="sov-btn sov-btn-cyan sov-btn-sm" data-set-hr="21">21h Tối (Bot về nhà)</button>
                    </div>
                    <div class="sov-row-inline" style="margin-bottom:6px">
                      <span style="font-size:11.5px;color:var(--v2-muted)">🌤️ Sự kiện:</span>
                      <button type="button" class="sov-btn sov-btn-sm" data-set-weather="clear">☀️ Nắng</button>
                      <button type="button" class="sov-btn sov-btn-sm" data-set-weather="snow">❄️ Tuyết Noel</button>
                      <button type="button" class="sov-btn sov-btn-warn sov-btn-sm" data-set-weather="storm">🌧️ Bão biển</button>
                      <button type="button" class="sov-btn sov-btn-gold sov-btn-sm" data-set-weather="fireworks">🎆 Bắn Pháo hoa</button>
                    </div>
                    <div class="sov-row-inline">
                      <span style="font-size:11.5px;color:var(--v2-muted)">💰 Hệ số Xu:</span>
                      <button type="button" class="sov-btn sov-btn-sm" data-econ-mult="1">×1.0 Chuẩn</button>
                      <button type="button" class="sov-btn sov-btn-sm" data-econ-mult="1.5">×1.5 Cuối tuần</button>
                      <button type="button" class="sov-btn sov-btn-gold sov-btn-sm" data-econ-mult="2">×2.0 Sự kiện Lớn</button>
                    </div>
                  </div>
                </div>

                <div class="sov-control-stack">
                  <!-- 1. THÊM NHÀ & SỐ LÔ -->
                  <div class="sov-card accent-gold" style="padding:12px">
                    <h4 class="sov-card-title" style="margin-bottom:7px">🏠 Thêm Nhà Ở & Phân Số Lô</h4>
                    <div class="sov-form-grid" style="margin-bottom:6px">
                      <input type="text" class="sov-input" id="v2HsLot" placeholder="Số lô (vd: Lô B-06)">
                      <input type="text" class="sov-input" id="v2HsName" placeholder="Tên nhà (vd: Biệt thự Biển)">
                      <input type="number" class="sov-input" id="v2HsPrice" value="320" placeholder="Giá Xu">
                    </div>
                    <div class="sov-form-grid">
                      <input type="number" step="0.5" class="sov-input" id="v2HsTx" placeholder="Tọa độ X">
                      <input type="number" step="0.5" class="sov-input" id="v2HsTy" placeholder="Tọa độ Y">
                      <input type="color" class="sov-input" id="v2HsCol" value="#059669" style="height:38px;padding:3px">
                      <button type="button" class="sov-btn sov-btn-gold sov-btn-sm" id="v2HsAddBtn">＋ Thêm Nhà & Số Lô</button>
                    </div>
                  </div>

                  <!-- 2. NHÂN ĐÔI TÒA NHÀ KÈM BOT -->
                  <div class="sov-card accent-cyan" style="padding:12px">
                    <h4 class="sov-card-title" style="margin-bottom:7px">🏢 Nhân Đôi Tòa Nhà Kèm Bot</h4>
                    <div class="sov-form-grid" style="margin-bottom:6px">
                      <select class="sov-select" id="v2ClKind">
                        ${CLONE_TEMPLATES.map((t) => `<option value="${esc(t.kind)}" data-col="${esc(t.col)}">${esc(t.name)}</option>`).join('')}
                      </select>
                      <input type="text" class="sov-input" id="v2ClName" placeholder="Tên chi nhánh (vd: Rạp Phim CN2)">
                      <input type="number" class="sov-input" id="v2ClBots" value="4" min="1" max="10" placeholder="Số Bot đi kèm">
                    </div>
                    <div class="sov-form-grid">
                      <input type="number" step="0.5" class="sov-input" id="v2ClTx" placeholder="Tọa độ X">
                      <input type="number" step="0.5" class="sov-input" id="v2ClTy" placeholder="Tọa độ Y">
                      <button type="button" class="sov-btn sov-btn-cyan sov-btn-sm" id="v2ClAddBtn">⚡ Nhân đôi ngay (+Bot)</button>
                    </div>
                  </div>

                  <!-- 3. TẠO / SỬA ĐƯỜNG ĐI -->
                  <div class="sov-card" style="padding:12px">
                    <h4 class="sov-card-title" style="margin-bottom:7px">🛣️ Tạo / Sửa Tuyến Đường</h4>
                    <div class="sov-form-grid" style="margin-bottom:6px">
                      <input type="text" class="sov-input" id="v2RdName" placeholder="Tên tuyến đường">
                      <select class="sov-select" id="v2RdStyle">
                        <option value="asphalt">Đường nhựa 2 làn</option>
                        <option value="brick">Đường lát gạch</option>
                        <option value="pedestrian">Phố đi bộ xanh</option>
                      </select>
                      <input type="number" class="sov-input" id="v2RdWidth" value="28" min="16" max="44" title="Bề rộng px">
                    </div>
                    <div class="sov-form-grid">
                      <input type="number" step="0.5" class="sov-input" id="v2RdTx" placeholder="Đầu X">
                      <input type="number" step="0.5" class="sov-input" id="v2RdTy" placeholder="Đầu Y">
                      <input type="number" step="0.5" class="sov-input" id="v2RdToX" placeholder="Cuối X">
                      <input type="number" step="0.5" class="sov-input" id="v2RdToY" placeholder="Cuối Y">
                      <button type="button" class="sov-btn sov-btn-cyan sov-btn-sm" id="v2RdSaveBtn">＋ Lưu đường</button>
                    </div>
                  </div>

                  <!-- 4. TẠO KHU VỰC MỚI -->
                  <div class="sov-card" style="padding:12px">
                    <h4 class="sov-card-title" style="margin-bottom:7px">📍 Đặt Khu Vực / Điểm Mới</h4>
                    <div class="sov-form-grid">
                      <input type="text" class="sov-input" id="v2ZnName" placeholder="Tên khu mới">
                      <input type="text" class="sov-input" id="v2ZnIcon" value="🏛️" placeholder="Emoji">
                      <input type="color" class="sov-input" id="v2ZnCol" value="#0ea5e9" style="height:38px;padding:3px">
                      <input type="number" step="0.5" class="sov-input" id="v2ZnTx" placeholder="X">
                      <input type="number" step="0.5" class="sov-input" id="v2ZnTy" placeholder="Y">
                      <button type="button" class="sov-btn sov-btn-sm" id="v2ZnAddBtn">＋ Đặt khu</button>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div class="sov-grid-2">
              <div class="sov-card"><h3 class="sov-card-title" style="margin-bottom:8px">🏠 Nhà & Số Lô Admin tạo</h3><div class="v2-road-list" id="v2HouseStudioList"></div></div>
              <div class="sov-card"><h3 class="sov-card-title" style="margin-bottom:8px">🏢 Tòa nhà Nhân đôi (+Bot)</h3><div class="v2-road-list" id="v2CloneList"></div></div>
            </div>
            <div class="sov-grid-2">
              <div class="sov-card"><h3 class="sov-card-title" style="margin-bottom:8px">🛣️ Danh sách Tuyến Đường</h3><div class="v2-road-list" id="v2RoadList"></div></div>
              <div class="sov-card"><h3 class="sov-card-title" style="margin-bottom:8px">📍 Khu vực Admin tạo</h3><div class="v2-road-list" id="v2ZoneList"></div></div>
            </div>
          </section>

          <!-- PANE 4: RADAR & TRỪNG PHẠT -->
          <section class="sov-pane" id="v2-pane-radar">
            <div class="sov-card accent-cyan">
              <div class="sov-card-head">
                <div>
                  <h3 class="sov-card-title">📡 Radar Hiện Diện Thời Gian Thực</h3>
                  <p class="sov-card-sub">Đồng bộ Supabase Presence & Broadcast 2 tab local.</p>
                </div>
                <button type="button" class="sov-btn sov-btn-cyan sov-btn-sm" id="sovRefreshRadarBtn">↻ Quét lại sóng</button>
              </div>
              <div class="sov-radar-list" id="sovRadarList"></div>
            </div>
          </section>

          <!-- PANE 5: ĐIỀU KHIỂN NPC -->
          <section class="sov-pane" id="v2-pane-npc">
            <div class="sov-master-switch" id="sovNpcMasterWrap">
              <div>
                <h3 class="sov-card-title">🎭 Công Tắc Tổng Hệ Thống Rối NPC</h3>
                <p class="sov-card-sub">Bật/tắt toàn bộ NPC trong Hân Academy.</p>
              </div>
              <button type="button" class="sov-switch-btn" id="sovNpcMasterBtn">⚡ ĐANG BẬT (ON)</button>
            </div>
            <div class="sov-grid-2">
              <div class="sov-card accent-cyan">
                <h3 class="sov-card-title" style="margin-bottom:10px">⚙️ Tham Số Hành Vi</h3>
                <div class="sov-control-stack">
                  <div class="sov-field">
                    <div class="sov-field-label"><span>Ngưỡng nhường chỗ</span><span id="sovNpcMaxVal">5 nhân vật</span></div>
                    <input type="range" id="sovNpcMaxRange" min="0" max="12" step="1" value="5">
                  </div>
                  <div class="sov-field">
                    <span class="sov-field-label">Chế độ hoạt động</span>
                    <div class="sov-seg">
                      <button type="button" class="is-active" data-npc-mode="natural">🚶 Đi dạo</button>
                      <button type="button" data-npc-mode="study">📖 Ngồi học</button>
                    </div>
                  </div>
                  <div class="sov-field">
                    <div class="sov-field-label"><span>Tốc độ bật thoại</span><span id="sovNpcSpeedVal">18 giây / câu</span></div>
                    <input type="range" id="sovNpcSpeedRange" min="4" max="120" step="2" value="18">
                  </div>
                </div>
              </div>
              <div class="sov-card accent-gold">
                <h3 class="sov-card-title" style="margin-bottom:10px">⚡ Ép NPC Nói Tức Thì</h3>
                <div class="sov-control-stack">
                  <select class="sov-select" id="sovPuppetSelect">
                    ${NPC_ROSTER.map((n) => `<option value="${esc(n.id)}" data-name="${esc(n.name)}">${esc(n.label)}</option>`).join('')}
                  </select>
                  <input type="text" class="sov-input" id="sovPuppetText" maxlength="140" placeholder="Nhập lời thoại muốn ép nói…">
                  <button type="button" class="sov-btn sov-btn-gold" id="sovPuppetSpeakBtn">🗣️ ÉP NÓI NGAY</button>
                </div>
              </div>
            </div>
            <div class="sov-card">
              <div class="sov-card-head">
                <h3 class="sov-card-title">💬 Kho Câu Thoại NPC</h3>
                <button type="button" class="sov-btn sov-btn-cyan sov-btn-sm" id="sovSaveNpcConfigBtn">💾 Lưu & Đồng bộ</button>
              </div>
              <textarea class="sov-textarea" id="sovNpcLines" rows="6"></textarea>
            </div>
          </section>

          <!-- PANE 6: KIỂM DUYỆT SKIN -->
          <section class="sov-pane" id="v2-pane-skins">
            <div class="sov-card accent-red">
              <div class="sov-card-head">
                <div>
                  <h3 class="sov-card-title">🛡️ Kiểm Duyệt Xưởng Skin (user_skins)</h3>
                  <p class="sov-card-sub">Xóa ảnh vi phạm và đưa nhân vật về mặc định ngay lập tức.</p>
                </div>
                <div class="sov-row-inline">
                  <input type="search" class="sov-input" id="sovSkinSearch" placeholder="Lọc theo @username…" style="width:190px">
                  <button type="button" class="sov-btn sov-btn-sm" id="sovReloadSkinsBtn">↻ Tải lại</button>
                </div>
              </div>
              <div class="sov-skin-grid" id="sovSkinGrid"></div>
            </div>
          </section>

          <!-- PANE 7: PRO 10K & LỆNH -->
          <section class="sov-pane" id="v2-pane-pro">
            <div class="sov-grid-2">
              <div class="sov-card accent-gold">
                <h3 class="sov-card-title" style="margin-bottom:10px">👑 Cấp / Thu hồi Pro 10k</h3>
                <form class="sov-row-inline" id="sovProSearchForm" style="margin-bottom:10px">
                  <input type="text" class="sov-input" id="sovProUserInput" placeholder="Nhập username/email…" style="flex:1">
                  <button type="submit" class="sov-btn sov-btn-gold sov-btn-sm">🔍 Tìm</button>
                </form>
                <div id="sovProLookupBox"><div class="sov-empty">Nhập tài khoản để cấp/thu hồi Pro.</div></div>
              </div>
              <div class="sov-card accent-gold">
                <div class="sov-card-head">
                  <h3 class="sov-card-title">🧾 Đơn Chuyển Khoản Chờ Duyệt</h3>
                  <button type="button" class="sov-btn sov-btn-sm" id="sovReloadOrdersBtn">↻ Làm mới</button>
                </div>
                <div class="sov-radar-list" id="sovOrdersList"></div>
              </div>
            </div>
            <div class="sov-card accent-cyan">
              <h3 class="sov-card-title" style="margin-bottom:10px">⌨️ Lệnh Chat Quyền Lực (Chạm để copy)</h3>
              <div class="sov-cmd-grid">
                <div class="sov-cmd-item" data-copy-cmd="/tb Chúc các cậu buổi tối ôn bài hiệu quả nhé!"><code>/tb [nội dung]</code><small>Bắn thông báo toàn trường</small></div>
                <div class="sov-cmd-item" data-copy-cmd="/mute Bạn học 10"><code>/mute [tên] [phút]</code><small>Cấm chat tại chỗ</small></div>
                <div class="sov-cmd-item" data-copy-cmd="/kick Bạn học"><code>/kick [tên]</code><small>Đá văng khỏi bản đồ</small></div>
                <div class="sov-cmd-item" data-copy-cmd="/bot Minh Cố lên nhé!"><code>/bot [NPC] [câu nói]</code><small>Nhập vai NPC phát ngôn</small></div>
              </div>
            </div>
          </section>

          <!-- PANE 8: SOS, RAG & SUPABASE -->
          <section class="sov-pane" id="v2-pane-alerts">
            <div class="sov-card accent-red">
              <div class="sov-card-head">
                <h3 class="sov-card-title">🚨 Cảnh Báo SOS Gần Đây</h3>
                <button type="button" class="sov-btn sov-btn-sm" id="sovReloadSysBtn">↻ Đồng bộ</button>
              </div>
              <div id="sovSysAlertsBox"></div>
            </div>
            <div class="sov-grid-2">
              <div class="sov-card accent-cyan">
                <h3 class="sov-card-title" style="margin-bottom:8px">📚 Kho Tri Thức RAG</h3>
                <div class="sov-form-grid" style="margin-bottom:8px">
                  <input type="text" class="sov-input" id="sovRagTopic" placeholder="Tên chủ đề">
                  <input type="text" class="sov-input" id="sovRagKw" placeholder="Từ khóa">
                </div>
                <textarea class="sov-textarea" id="sovRagContent" rows="3" placeholder="Nội dung tri thức…" style="margin-bottom:8px"></textarea>
                <div class="sov-row-inline" style="margin-bottom:10px">
                  <button type="button" class="sov-btn sov-btn-cyan sov-btn-sm" id="sovRagAddBtn">➕ Thêm kiến thức</button>
                  <button type="button" class="sov-btn sov-btn-sm" id="sovRagReloadBtn">↻ Nạp lại RAG</button>
                </div>
                <div id="sovSysTopicsBox"></div>
              </div>
              <div class="sov-card">
                <h3 class="sov-card-title" style="margin-bottom:8px">🔌 Kết Nối Supabase (0đ)</h3>
                <div class="sov-control-stack">
                  <input type="url" class="sov-input" id="sovSbUrl" placeholder="https://xxxx.supabase.co" value="${esc(localStorage.getItem('han_supabase_url') || '')}">
                  <input type="password" class="sov-input" id="sovSbKey" placeholder="Supabase Anon Key" value="${esc(localStorage.getItem('han_supabase_anon_key') || '')}">
                  <button type="button" class="sov-btn sov-btn-cyan sov-btn-sm" id="sovSaveSbCfgBtn">💾 Lưu & Kết nối lại</button>
                </div>
              </div>
            </div>
          </section>
          <!-- PANE 9: 🩺 SỨC KHỎE · RAM · BỘ NHỚ WEB · BACKUP · BẢO TRÌ · AUDIT LOG -->
          <section class="sov-pane" id="v2-pane-health">
            <div class="sov-card accent-cyan">
              <div class="sov-card-head">
                <div>
                  <h3 class="sov-card-title">🩺 Kiểm Tra RAM, Bộ Nhớ Web, Ping &amp; Tài Nguyên</h3>
                  <p class="sov-card-sub">Đo trực tiếp JS Heap trình duyệt, dung lượng localStorage/Storage, độ trễ mạng &amp; tải Game 2D.</p>
                </div>
                <div class="sov-row-inline">
                  <button type="button" class="sov-btn sov-btn-cyan sov-btn-sm" id="v2HealthRefreshBtn">↻ Đo lại ngay</button>
                  <button type="button" class="sov-btn sov-btn-warn sov-btn-sm" id="v2CleanCacheBtn">🧹 Dọn cache rác</button>
                </div>
              </div>
              <div id="v2HealthKpis"></div>
            </div>

            <div class="sov-master-switch" id="v2HealthMaintCard"></div>

            <div class="sov-grid-2">
              <div class="sov-card accent-gold">
                <div class="sov-card-head">
                  <div>
                    <h3 class="sov-card-title">💾 Sao Lưu &amp; Khôi Phục (Backup / Restore JSON)</h3>
                    <p class="sov-card-sub">Tải toàn bộ Bản đồ, Đường đi, Lô nhà, Tòa nhân đôi &amp; NPC thành 1 file dự phòng.</p>
                  </div>
                </div>
                <div class="sov-row-inline">
                  <button type="button" class="sov-btn sov-btn-gold" id="v2BackupJsonBtn">⬇️ Tải file Backup (.json)</button>
                  <label class="sov-btn sov-btn-cyan" style="cursor:pointer">
                    ⬆️ Khôi phục từ file (.json)
                    <input type="file" id="v2RestoreJsonIn" accept=".json" style="display:none">
                  </label>
                </div>
              </div>

              <div class="sov-card">
                <h3 class="sov-card-title" style="margin-bottom:8px">📦 Chi Tiết Dung Lượng Bộ Nhớ Web</h3>
                <div id="v2HealthLsTable"></div>
              </div>
            </div>

            <div class="sov-card">
              <h3 class="sov-card-title" style="margin-bottom:8px">📜 Nhật Ký Hành Động Admin (Audit Log)</h3>
              <div class="v2-road-list" id="v2HealthAuditList"></div>
            </div>
          </section>
          <!-- PANE 10: ⚖️ PHÁP LUẬT · PHIÊN TÒA TRỰC TIẾP · ĐIỀU ĐỘNG ĐỘI CÔNG AN · AUTO-MOD -->
          <section class="sov-pane" id="v2-pane-laws">
            <!-- 1. PHIÊN TÒA TRỰC TIẾP -->
            <div class="v2-court-banner" id="v2LiveCourtBanner">
              <div style="flex:1;min-width:240px">
                <h3 class="sov-card-title">⚖️ Mở Phiên Tòa Trực Tiếp (Chánh Án Admin)</h3>
                <p class="sov-card-sub" id="v2CourtStatusTxt">Phòng xử án đang trống — Khai mạc phiên tòa sẽ phát sóng banner lên Game 2D &amp; tự điều 12 Công an bảo vệ Tòa.</p>
              </div>
              <div class="sov-row-inline">
                <button type="button" class="sov-btn sov-btn-red sov-btn-sm" id="v2CourtOpenBtn">⚖️ Khai Mạc Phiên Tòa</button>
                <button type="button" class="sov-btn sov-btn-sm" id="v2CourtCloseBtn">🔚 Bế Mạc</button>
              </div>
            </div>

            <div class="sov-grid-2">
              <div class="sov-card accent-red">
                <h3 class="sov-card-title" style="margin-bottom:8px">🏛️ Hồ Sơ Xét Xử &amp; Gõ Búa Tuyên Án</h3>
                <div class="sov-control-stack">
                  <div class="sov-form-grid">
                    <input type="text" class="sov-input" id="v2CourtTitle" placeholder="Tên vụ án (vd: Xét xử hành vi lừa đảo)">
                    <input type="text" class="sov-input" id="v2CourtDefendant" placeholder="@username bị cáo">
                  </div>
                  <input type="text" class="sov-input" id="v2CourtCharges" placeholder="Cáo buộc / Điều luật vi phạm…">
                  <label style="font-size:12px;display:flex;align-items:center;gap:6px;cursor:pointer">
                    <input type="checkbox" id="v2CourtSummon" checked> Triệu tập &amp; dịch chuyển người chơi về trước Tòa án (48, 75)
                  </label>
                  <div class="sov-row-inline">
                    <button type="button" class="sov-btn sov-btn-cyan sov-btn-sm" data-gavel="acquit">🕊️ Tuyên Trắng Án</button>
                    <button type="button" class="sov-btn sov-btn-gold sov-btn-sm" data-gavel="fine">🔨 Phạt Xu + Mute 15p</button>
                    <button type="button" class="sov-btn sov-btn-red sov-btn-sm" data-gavel="ban">⛔ Tạm Giam / Ban</button>
                  </div>
                </div>
              </div>

              <!-- 2. ĐIỀU ĐỘNG ĐỘI CÔNG AN HÙNG HẬU -->
              <div class="sov-card v2-police-bar">
                <div class="sov-card-head" style="margin-bottom:8px">
                  <div>
                    <h3 class="sov-card-title">🚔 Điều Động Đội Công An Hùng Hậu</h3>
                    <p class="sov-card-sub">Triển khai CSCĐ, Đặc nhiệm, CSGT &amp; 3 Xe tuần tra chớp đèn xanh–đỏ trên bản đồ 2D.</p>
                  </div>
                  <span class="sov-tag sov-tag-green" id="v2PoliceStatusTag">🟢 Đang trực chiến tại Đồn</span>
                </div>
                <div class="sov-control-stack">
                  <div class="sov-form-grid">
                    <select class="sov-select" id="v2PoliceCount">
                      <option value="8">8 Chiến sĩ + 3 Xe tuần tra</option>
                      <option value="12" selected>12 Chiến sĩ + 3 Xe tuần tra (Hùng hậu)</option>
                      <option value="16">16 Chiến sĩ + 3 Xe tuần tra (Tổng lực)</option>
                    </select>
                    <input type="text" class="sov-input" id="v2PoliceTarget" placeholder="@username mục tiêu (nếu vây bắt)">
                  </div>
                  <div class="sov-row-inline">
                    <button type="button" class="sov-btn sov-btn-red sov-btn-sm" data-police-mode="surround">🚨 Vây bắt &amp; Áp giải</button>
                    <button type="button" class="sov-btn sov-btn-cyan sov-btn-sm" data-police-mode="patrol">🚔 Tuần tra toàn TP</button>
                    <button type="button" class="sov-btn sov-btn-gold sov-btn-sm" data-police-mode="court_guard">🛡️ Bảo vệ Tòa án</button>
                    <button type="button" class="sov-btn sov-btn-sm" data-police-mode="standby">🏠 Thu quân về Đồn</button>
                  </div>
                </div>
              </div>
            </div>
            <div class="sov-master-switch" id="v2AutoModWrap">
              <div>
                <h3 class="sov-card-title">🛡️ Bộ Lọc Văn Minh Tự Động (Auto-Mod Pháp Luật)</h3>
                <p class="sov-card-sub">Tự động chặn từ cấm, cảnh cáo &amp; áp dụng Bộ Luật Thành Phố đồng bộ lên Supabase.</p>
              </div>
              <div class="sov-row-inline">
                <button type="button" class="sov-switch-btn" id="v2AutoModToggleBtn">🛡️ AUTO-MOD: BẬT</button>
                <button type="button" class="sov-btn sov-btn-gold" id="v2LawSaveAllBtn">⚖️ Ban Hành &amp; Đồng Bộ Luật</button>
              </div>
            </div>

            <div class="sov-grid-2">
              <div class="sov-card accent-cyan">
                <h3 class="sov-card-title" style="margin-bottom:10px">📜 Quy Định &amp; Mức Thuế – Phạt Toàn TP</h3>
                <div class="sov-form-grid" style="margin-bottom:8px">
                  <div class="sov-field">
                    <span class="sov-field-label">Thuế kinh doanh khi lãi (%)</span>
                    <input type="number" class="sov-input" id="v2LawTax" min="0" max="50" value="10">
                  </div>
                  <div class="sov-field">
                    <span class="sov-field-label">Phạt chưa khai báo NN (Xu)</span>
                    <input type="number" class="sov-input" id="v2LawUndeclFine" min="10" value="60">
                  </div>
                  <div class="sov-field">
                    <span class="sov-field-label">Phạt vi phạm giao thông (Xu)</span>
                    <input type="number" class="sov-input" id="v2LawTrafficFine" min="5" value="35">
                  </div>
                  <div class="sov-field">
                    <span class="sov-field-label">Giờ giới nghiêm / Bot về nhà</span>
                    <input type="number" class="sov-input" id="v2LawCurfew" min="18" max="24" value="22">
                  </div>
                </div>
                <div class="sov-field">
                  <span class="sov-field-label">Danh sách từ cấm Auto-Mod (cách nhau dấu phẩy)</span>
                  <input type="text" class="sov-input" id="v2LawBannedWords" placeholder="spam, hack, cheat, scam…">
                </div>
              </div>

              <div class="sov-card accent-red">
                <h3 class="sov-card-title" style="margin-bottom:10px">🔨 Tòa Án Admin — Lập Biên Bản Phạt Nguội</h3>
                <div class="sov-control-stack">
                  <div class="sov-form-grid">
                    <input type="text" class="sov-input" id="v2FineUser" placeholder="@username vi phạm">
                    <input type="number" class="sov-input" id="v2FineAmount" value="50" min="0" placeholder="Phạt Xu">
                    <input type="number" class="sov-input" id="v2FineMute" value="10" min="0" placeholder="Mute (phút)">
                  </div>
                  <input type="text" class="sov-input" id="v2FineReason" placeholder="Lý do xử phạt (vd: Vi phạm Điều 02 — Spam kênh chat)">
                  <button type="button" class="sov-btn sov-btn-red" id="v2FineIssueBtn">⚖️ Tuyên Án &amp; Trừ Xu Ngay</button>
                </div>
              </div>
            </div>

            <div class="sov-card accent-gold">
              <div class="sov-card-head">
                <div>
                  <h3 class="sov-card-title">➕ Ban Hành Điều Luật Mới</h3>
                  <p class="sov-card-sub">Tạo thêm điều luật riêng cho thành phố Hân Academy và bật/tắt hiệu lực tức thì.</p>
                </div>
              </div>
              <div class="sov-form-grid" style="margin-bottom:10px">
                <input type="text" class="sov-input" id="v2NewLawTitle" placeholder="Tên điều luật (vd: Cấm đua xe phố đi bộ)">
                <input type="number" class="sov-input" id="v2NewLawFine" value="40" min="0" placeholder="Mức phạt Xu">
                <input type="number" class="sov-input" id="v2NewLawMute" value="0" min="0" placeholder="Mute (phút)">
                <input type="text" class="sov-input" id="v2NewLawDesc" placeholder="Mô tả ngắn quy định…">
                <button type="button" class="sov-btn sov-btn-gold" id="v2NewLawAddBtn">＋ Thêm Điều Luật</button>
              </div>
              <div class="v2-road-list" id="v2CustomLawsList"></div>
            </div>

            <div class="sov-card">
              <h3 class="sov-card-title" style="margin-bottom:8px">📂 Hồ Sơ Vi Phạm &amp; Biên Bản Đã Tuyên Án</h3>
              <div class="v2-road-list" id="v2LawCasesList"></div>
            </div>
          </section>
          <!-- PANE 11: 🏛️ PHÒNG HỌP HỘI ĐỒNG AI & XUẤT BÁO CÁO CHI TIẾT TỔNG WEB -->
          <section class="sov-pane" id="v2-pane-meeting">
            <div class="sov-card accent-cyan">
              <div class="sov-card-head">
                <div>
                  <h3 class="sov-card-title">🏛️ Phòng Họp Hội Đồng AI (5 AI Chuyên Trách)</h3>
                  <p class="sov-card-sub">5 AI cùng đọc số liệu thật của toàn Web (Người dùng, SOS, AI Telemetry, 52 Bot, Map, Pháp luật, RAM/Ping) và xuất báo cáo chi tiết.</p>
                </div>
                <button type="button" class="sov-btn sov-btn-gold" id="v2MeetStartBtn">🎙️ Bắt Đầu Phiên Họp AI</button>
              </div>
              <div class="sov-row-inline" style="margin-bottom:10px">
                <input type="text" class="sov-input" id="v2MeetTopicIn" value="Họp giao ban tổng thể toàn hệ thống Hân AI & Thế giới 2D" placeholder="Nhập chủ đề phiên họp AI…" style="flex:1">
                <button type="button" class="sov-btn sov-btn-sm" data-meet-preset="Họp giao ban tổng thể toàn hệ thống Hân AI & Thế giới 2D">📊 Giao ban tổng thể</button>
                <button type="button" class="sov-btn sov-btn-sm" data-meet-preset="Họp khẩn xử lý cảnh báo SOS & an ninh thành phố">🚨 Xử lý SOS &amp; An ninh</button>
                <button type="button" class="sov-btn sov-btn-sm" data-meet-preset="Họp tối ưu Kinh tế 2D, Bản đồ & Tài nguyên RAM/Web">💰 Kinh tế &amp; Hạ tầng</button>
              </div>
              <div class="v2-council-grid" id="v2CouncilSeats"></div>
            </div>

            <div class="sov-card">
              <h3 class="sov-card-title" style="margin-bottom:8px">💬 Diễn Biến Phiên Họp Trực Tiếp</h3>
              <div class="v2-meeting-feed" id="v2MeetingFeed"></div>
            </div>

            <div class="sov-card accent-gold">
              <div class="sov-card-head">
                <div>
                  <h3 class="sov-card-title">📑 Biên Bản Họp &amp; Báo Cáo Chi Tiết Tổng Web</h3>
                  <p class="sov-card-sub">Xuất thành file HTML (in PDF đẹp) hoặc Markdown (.md) lưu trữ hồ sơ dự án.</p>
                </div>
                <div class="sov-row-inline">
                  <button type="button" class="sov-btn sov-btn-cyan sov-btn-sm" id="v2RepHtmlBtn">📄 Tải Báo cáo HTML (In PDF)</button>
                  <button type="button" class="sov-btn sov-btn-gold sov-btn-sm" id="v2RepMdBtn">📝 Tải Báo cáo (.md)</button>
                  <button type="button" class="sov-btn sov-btn-sm" id="v2RepCopyBtn">📋 Sao chép</button>
                </div>
              </div>
              <pre class="v2-report-pre" id="v2MeetingReportPre"></pre>
            </div>
          </section>
        </main>
      </div>`;

    bindDashboardEvents();
    connectRealtimeRadar();
    syncNpcFormUi();
    renderRadarList();
    renderAiMonitorPane();
    void loadMapStudio();
    loadWorldTelemetry();
    void loadWorldSettings();
    void refreshProStats();
    void loadLegacySystemData();
    void loadAiMonitorAll(false);
  }

  function bindDashboardEvents() {
    const root = state.shellEl;
    if (!root) return;

    $('sovCloseModalBtn')?.addEventListener('click', closeAdminPanel);
    root.querySelectorAll('.v2-nav-btn').forEach((b) => b.addEventListener('click', () => switchTab(b.dataset.v2Tab)));
    root.querySelectorAll('[data-jump-tab]').forEach((b) => b.addEventListener('click', () => switchTab(b.dataset.jumpTab)));

    $('v2GlobalSearch')?.addEventListener('input', (e) => {
      state.userQuery = e.target.value || '';
      if ($('v2UserSearchInput')) $('v2UserSearchInput').value = state.userQuery;
      if (state.userQuery && state.activeTab !== 'users') switchTab('users');
      else renderUsersTable();
    });
    $('v2UserSearchInput')?.addEventListener('input', (e) => {
      state.userQuery = e.target.value || '';
      renderUsersTable();
    });
    $('v2UserFilterSeg')?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-ufilter]');
      if (!btn) return;
      state.userFilter = btn.dataset.ufilter;
      $('v2UserFilterSeg').querySelectorAll('button').forEach((b) => b.classList.toggle('is-active', b === btn));
      renderUsersTable();
    });

    $('v2RefreshAllBtn')?.addEventListener('click', () => {
      void loadLegacySystemData();
      void loadAiMonitorAll(false);
      void refreshProStats();
      rebuildOnlineFromSources();
      sovToast('🔄 Đã đồng bộ toàn bộ số liệu mới nhất!');
    });

    $('sovMegaphoneForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const inp = $('sovBroadcastInput');
      const msg = inp?.value.trim() || '';
      if (!msg) return;
      await broadcastAdminAction({ type: 'broadcast_notice', message: msg });
      inp.value = '';
      sovToast('📢 Đã phát thông báo toàn trường!');
    });

    // AI Giám sát events (delegated so re-render keeps working)
    $('v2-pane-ai')?.addEventListener('click', (e) => {
      if (e.target.closest('#v2AiToggleBtn')) { void toggleAiSwitch(); return; }
      if (e.target.closest('#v2AiReloadBtn')) { void loadAiMonitorAll(true); return; }
      if (e.target.closest('#v2AiPingBtn')) { void pingAiPool(); return; }
      if (e.target.closest('#v2AiAskBtn')) { void askAiMonitor('', ''); return; }
      const qBtn = e.target.closest('[data-ai-intent]');
      if (qBtn) void askAiMonitor(qBtn.dataset.aiIntent, qBtn.textContent.trim());
    });
    $('v2AiQuestion')?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); void askAiMonitor('', ''); }
    });

    // Radar
    $('sovRefreshRadarBtn')?.addEventListener('click', () => { connectRealtimeRadar(); rebuildOnlineFromSources(); sovToast('📡 Đã quét lại sóng!'); });
    $('sovRadarList')?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-radar-act]');
      if (!btn) return;
      const p = Array.from(state.presenceMap.values())[Number(btn.dataset.pidx)];
      if (!p) return;
      const a = btn.dataset.radarAct;
      if (a === 'mute10') void punishMute(p, 10);
      else if (a === 'mute60') void punishMute(p, 60);
      else if (a === 'unmute') void punishMute(p, 0);
      else if (a === 'kick') void punishKick(p, false);
      else if (a === 'ban') void punishKick(p, true);
    });

    // NPC
    $('sovNpcMasterBtn')?.addEventListener('click', async () => { state.world.npc_enabled = !state.world.npc_enabled; syncNpcFormUi(); await saveAndBroadcastWorldSettings(); });
    $('sovNpcMaxRange')?.addEventListener('input', (e) => { state.world.max_characters = Number(e.target.value) || 0; if ($('sovNpcMaxVal')) $('sovNpcMaxVal').textContent = state.world.max_characters + ' nhân vật'; });
    $('sovNpcSpeedRange')?.addEventListener('input', (e) => { state.world.dialogue_interval_sec = Number(e.target.value) || 18; if ($('sovNpcSpeedVal')) $('sovNpcSpeedVal').textContent = state.world.dialogue_interval_sec + ' giây / câu'; });
    root.querySelectorAll('[data-npc-mode]').forEach((b) => b.addEventListener('click', () => { state.world.npc_mode = b.dataset.npcMode === 'study' ? 'study' : 'natural'; syncNpcFormUi(); }));
    $('sovPuppetSpeakBtn')?.addEventListener('click', async () => {
      const sel = $('sovPuppetSelect'); const txtIn = $('sovPuppetText');
      const text = txtIn?.value.trim() || '';
      if (!text) return;
      const npcId = sel?.value || 'npc_minh';
      const npcName = sel?.selectedOptions?.[0]?.dataset.name || 'Minh';
      await broadcastAdminAction({ type: 'npc_speak', npc_id: npcId, npc_name: npcName, text });
      txtIn.value = '';
      sovToast(`🗣️ Đã ép ${npcName} phát ngôn!`);
    });
    $('sovSaveNpcConfigBtn')?.addEventListener('click', () => void saveAndBroadcastWorldSettings());

    // Skins
    $('sovSkinSearch')?.addEventListener('input', (e) => { state.skinFilter = e.target.value || ''; renderSkinGrid(); });
    $('sovReloadSkinsBtn')?.addEventListener('click', () => void loadUserSkins());
    $('sovSkinGrid')?.addEventListener('click', (e) => { const b = e.target.closest('[data-destroy-skin]'); if (b) void destroySkin(Number(b.dataset.destroySkin)); });

    // Pro 10k
    $('sovProSearchForm')?.addEventListener('submit', (e) => { e.preventDefault(); void lookupProUser($('sovProUserInput')?.value || ''); });
    $('sovProLookupBox')?.addEventListener('click', (e) => {
      const g = e.target.closest('#sovGrantProBtn'); const r = e.target.closest('#sovRevokeProBtn');
      if (g) void setProSubscription(g.dataset.uid, true); else if (r) void setProSubscription(r.dataset.uid, false);
    });
    $('sovReloadOrdersBtn')?.addEventListener('click', () => void loadPendingProOrders());
    $('sovOrdersList')?.addEventListener('click', (e) => { const b = e.target.closest('[data-approve-order]'); if (b) void approveProOrder(b.dataset.approveOrder, b.dataset.orderUid); });
    root.querySelectorAll('[data-copy-cmd]').forEach((c) => c.addEventListener('click', () => { navigator.clipboard?.writeText(c.dataset.copyCmd || '').catch(() => {}); sovToast('📋 Đã chép: ' + c.dataset.copyCmd); }));

    // Users & Beta & Export CSV
    $('sovReloadSysBtn')?.addEventListener('click', () => void loadLegacySystemData());
    $('exportDatasetBtn')?.addEventListener('click', async () => {
      try {
        let res = await fetch(apiBaseUrl('/api/admin/research/export.csv'), { headers: buildAdminHeaders(), cache: 'no-store' });
        if (!res.ok) res = await fetch(apiBaseUrl('/api/admin/export/users.csv'), { headers: buildAdminHeaders(), cache: 'no-store' });
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a'); a.href = url; a.download = 'han_admin_report_' + vnTodayIso() + '.csv';
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 3000);
        sovToast('📊 Đã xuất file CSV!');
      } catch (e) { sovToast('⚠️ Không xuất được CSV: ' + e.message); }
    });
    $('sovLogoutAdminBtn')?.addEventListener('click', () => {
      localStorage.removeItem(ADMIN_TOKEN_KEY);
      sessionStorage.removeItem(ADMIN_KEY_SESSION);
      sessionStorage.removeItem(LOCAL_DEV_ADMIN_KEY);
      sessionStorage.removeItem(DIRECT_ADMIN_SESSION);
      state.verified = false;
      renderAuthGate();
      sovToast('Đã đăng xuất phiên Admin.');
    });
    $('sovCreateBetaBtn')?.addEventListener('click', async () => {
      const username = $('sovBetaUser')?.value.trim() || '';
      const password = $('sovBetaPass')?.value || '';
      const duration_minutes = Math.max(0, Number($('sovBetaMin')?.value) || 0);
      if (!username || password.length < 4) { sovToast('Nhập tên TK và mật khẩu >= 4 ký tự.'); return; }
      try {
        await apiRequest('/api/admin/users', { method: 'POST', body: JSON.stringify({ username, password, duration_minutes, max_questions: 200, approved: true }) });
        $('sovBetaUser').value = ''; $('sovBetaPass').value = '';
        sovToast(`✅ Đã cấp tài khoản @${username}!`);
        void loadLegacySystemData();
      } catch (e) { sovToast('❌ ' + e.message); }
    });
    $('sovSysUsersBox')?.addEventListener('click', async (e) => {
      const btn = e.target.closest('[data-sys-act]');
      if (!btn) return;
      const u = btn.dataset.u, act = btn.dataset.sysAct;
      try {
        if (act === 'approve') {
          await apiRequest(`/api/admin/users/${encodeURIComponent(u)}/approve`, { method: 'POST', body: JSON.stringify({ duration_minutes: 43200, max_questions: 200 }) });
          sovToast(`✅ Đã duyệt @${u}`); void loadLegacySystemData();
        } else if (act === 'toggle') {
          const active = btn.dataset.next === 'true';
          await apiRequest(`/api/admin/users/${encodeURIComponent(u)}/limits`, { method: 'POST', body: JSON.stringify({ active }) });
          sovToast(active ? `🔓 Đã mở @${u}` : `🔒 Đã khóa @${u}`); void loadLegacySystemData();
        } else if (act === 'msg') {
          const text = window.prompt(`Nhập tin nhắn Admin gửi riêng cho @${u}:`);
          if (!text || !text.trim()) return;
          await apiRequest(`/api/admin/users/${encodeURIComponent(u)}/message`, { method: 'POST', body: JSON.stringify({ text: text.trim() }) });
          sovToast(`💬 Đã gửi tin nhắn cho @${u}`);
        } else if (act === 'pro') {
          switchTab('pro');
          if ($('sovProUserInput')) $('sovProUserInput').value = u;
          void lookupProUser(u);
        }
      } catch (err) { sovToast('❌ ' + err.message); }
    });
    $('sovRagAddBtn')?.addEventListener('click', async () => {
      const topic = $('sovRagTopic')?.value.trim() || '';
      const keywords = $('sovRagKw')?.value.trim() || '';
      const content = $('sovRagContent')?.value.trim() || '';
      if (!topic || !content) { sovToast('Nhập đủ chủ đề và nội dung RAG.'); return; }
      try {
        await apiRequest('/api/admin/knowledge', { method: 'POST', body: JSON.stringify({ topic, keywords, content }) });
        $('sovRagTopic').value = ''; $('sovRagKw').value = ''; $('sovRagContent').value = '';
        sovToast('✅ Đã bổ sung tri thức RAG!'); void loadLegacySystemData();
      } catch (err) { sovToast('❌ ' + err.message); }
    });
    $('sovRagReloadBtn')?.addEventListener('click', async () => {
      try { await apiRequest('/api/admin/reload', { method: 'POST' }); sovToast('✅ Đã nạp lại chỉ mục RAG!'); void loadLegacySystemData(); }
      catch (err) { sovToast('❌ ' + err.message); }
    });
    $('sovSaveSbCfgBtn')?.addEventListener('click', () => {
      const url = $('sovSbUrl')?.value.trim() || '';
      const key = $('sovSbKey')?.value.trim() || '';
      if (url) localStorage.setItem('han_supabase_url', url);
      if (key) localStorage.setItem('han_supabase_anon_key', key);
      detachObserverChannel(); state.sb = null; connectRealtimeRadar(); void loadWorldSettings(); void refreshProStats();
      sovToast('🔌 Đã lưu Supabase & kết nối lại!');
    });

    // Bots & Housing events
    $('v2SyncBotsBtn')?.addEventListener('click', () => { loadWorldTelemetry(); renderBotsAndLinksPane(); sovToast('🤖 Đã đồng bộ số liệu 52 Bot & 4 Cơ sở!'); });
    $('v2BotFilterSeg')?.addEventListener('click', (e) => {
      const b = e.target.closest('[data-bfilter]');
      if (!b) return;
      state.botFilter = b.dataset.bfilter;
      $('v2BotFilterSeg').querySelectorAll('button').forEach((x) => x.classList.toggle('is-active', x === b));
      renderBotsAndLinksPane();
    });
    $('v2BotsHouseBox')?.addEventListener('click', async (e) => {
      const b = e.target.closest('[data-house-act]');
      if (!b) return;
      const act = b.dataset.houseAct, hid = b.dataset.hid;
      if (window.HAN_COMMERCE) {
        if (act === 'claim') window.HAN_COMMERCE.claimHouse(hid);
        else window.HAN_COMMERCE.releaseHouse(hid);
      }
      await broadcastAdminAction({ type: act === 'claim' ? 'claim_house' : 'release_house', house_id: hid });
      setTimeout(() => { loadWorldTelemetry(); renderBotsAndLinksPane(); }, 250);
    });

    // Map & Road Studio events
    $('v2MapPickSeg')?.addEventListener('click', (e) => {
      const b = e.target.closest('[data-pick]');
      if (!b) return;
      state.mapStudio.pickMode = b.dataset.pick;
      state.mapStudio.pickStep = 0;
      $('v2MapPickSeg').querySelectorAll('button').forEach((x) => x.classList.toggle('is-active', x === b));
    });
    const getCanvasTile = (cv, e) => {
      const rect = cv.getBoundingClientRect();
      // Snap tự động vào lưới 1.0 để đường thẳng & đẹp
      const tx = Math.max(1, Math.min(118, Math.round(((e.clientX - rect.left) / rect.width) * 120)));
      const ty = Math.max(1, Math.min(98, Math.round(((e.clientY - rect.top) / rect.height) * 100)));
      return { tx, ty };
    };

    const mapCv = $('v2MapCanvas');
    if (mapCv) {
      mapCv.addEventListener('mousemove', (e) => {
        state.mapStudio.hoverPos = getCanvasTile(mapCv, e);
        drawMapStudioCanvas();
      });
      mapCv.addEventListener('mouseleave', () => {
        state.mapStudio.hoverPos = null;
        drawMapStudioCanvas();
      });
      mapCv.addEventListener('mousedown', async (e) => {
        const pt = getCanvasTile(mapCv, e);
        const pm = state.mapStudio.pickMode;
        if (pm === 'road') {
          state.mapStudio.dragStart = pt;
          if ($('v2RdTx')) $('v2RdTx').value = pt.tx;
          if ($('v2RdTy')) $('v2RdTy').value = pt.ty;
        } else if (pm === 'house') {
          pushMapUndo();
          const lotNo = ($('v2HsLot')?.value || '').trim() || ('Lô B-' + String(state.mapStudio.houses.length + 6).padStart(2, '0'));
          const name = ($('v2HsName')?.value || '').trim() || ('Nhà ' + lotNo);
          const price = Math.max(50, Number($('v2HsPrice')?.value) || 320);
          const col = $('v2HsCol')?.value || '#059669';
          state.mapStudio.houses.push({ id: 'lot_' + Date.now(), lotNo, name, price, col, tx: pt.tx, ty: pt.ty, occupiedByPlayer: false });
          if ($('v2HsLot')) $('v2HsLot').value = '';
          if ($('v2HsName')) $('v2HsName').value = '';
          await saveAndSyncMapStudio(`🏠 Đã đặt [${lotNo}] tại (${pt.tx}, ${pt.ty})!`);
        } else if (pm === 'clone') {
          pushMapUndo();
          const sel = $('v2ClKind');
          const sourceKind = sel?.value || 'han_cinema_bld';
          const col = sel?.selectedOptions?.[0]?.dataset.col || '#0ea5e9';
          const baseLbl = (sel?.selectedOptions?.[0]?.textContent || 'Chi nhánh').replace(/^[^\s]+\s*/, '');
          const name = ($('v2ClName')?.value || '').trim() || (baseLbl + ' CN' + (state.mapStudio.clones.length + 2));
          const botCount = Math.max(1, Math.min(10, Number($('v2ClBots')?.value) || 4));
          state.mapStudio.clones.push({ id: 'cl_' + Date.now(), sourceKind, name, botCount, col, tx: pt.tx, ty: pt.ty });
          if ($('v2ClName')) $('v2ClName').value = '';
          await saveAndSyncMapStudio(`🏢 Đã nhân đôi "${name}" (+${botCount} Bot) tại (${pt.tx}, ${pt.ty})!`);
        } else if (pm === 'zone') {
          pushMapUndo();
          const name = ($('v2ZnName')?.value || '').trim() || ('Khu Mới #' + (state.mapStudio.zones.length + 1));
          const icon = ($('v2ZnIcon')?.value || '🏛️').trim();
          const col = $('v2ZnCol')?.value || '#0ea5e9';
          state.mapStudio.zones.push({ id: 'zn_' + Date.now(), name, icon, col, tx: pt.tx, ty: pt.ty, group: 'Khu Admin tạo' });
          if ($('v2ZnName')) $('v2ZnName').value = '';
          await saveAndSyncMapStudio(`📍 Đã đặt "${name}" tại (${pt.tx}, ${pt.ty})!`);
        } else if (pm === 'erase') {
          // Cục tẩy: xóa đối tượng gần điểm chạm nhất (bán kính 5 tile)
          const near = (x, y) => Math.hypot(Number(x) - pt.tx, Number(y) - pt.ty) <= 5.5;
          let erased = '';
          const ci = state.mapStudio.clones.findIndex((c) => near(c.tx, c.ty));
          const hi = state.mapStudio.houses.findIndex((h) => near(h.tx, h.ty));
          const zi = state.mapStudio.zones.findIndex((z) => near(z.tx, z.ty));
          const ri = state.mapStudio.roads.findIndex((r) => near(r.tx, r.ty) || near(r.toX, r.toY));
          if (ci >= 0) { pushMapUndo(); erased = state.mapStudio.clones.splice(ci, 1)[0].name; }
          else if (hi >= 0) { pushMapUndo(); erased = state.mapStudio.houses.splice(hi, 1)[0].lotNo; }
          else if (zi >= 0) { pushMapUndo(); erased = state.mapStudio.zones.splice(zi, 1)[0].name; }
          else if (ri >= 0) { pushMapUndo(); erased = state.mapStudio.roads.splice(ri, 1)[0].name; }
          else {
            const rzi = (state.restrictedZones || []).findIndex((rz) => near(rz.tx, rz.ty));
            if (rzi >= 0) { erased = 'Khu cấm ' + state.restrictedZones.splice(rzi, 1)[0].name; }
          }
          if (erased) await saveAndSyncMapStudio(`🧹 Đã tẩy "${erased}" khỏi bản đồ!`);
          else sovToast('🧹 Chạm gần hơn vào đường / lô nhà / tòa nhà / khu cấm muốn xóa!');
        } else if (pm === 'move') {
          const near = (x, y) => Math.hypot(Number(x) - pt.tx, Number(y) - pt.ty) <= 5.5;
          const cl = state.mapStudio.clones.find((c) => near(c.tx, c.ty));
          const hs = state.mapStudio.houses.find((h) => near(h.tx, h.ty));
          const zn = state.mapStudio.zones.find((z) => near(z.tx, z.ty));
          state.movingItem = cl || hs || zn || null;
          if (state.movingItem) sovToast(`✋ Đang kéo di chuyển "${state.movingItem.name || state.movingItem.lotNo}" — thả chuột ở vị trí mới!`);
          else sovToast('✋ Chạm vào Lô nhà, Tòa nhân đôi hoặc Khu mới để kéo di chuyển!');
        } else if (pm === 'restrict') {
          const rName = window.prompt('Tên Khu vực Cấm vào (vd: Khu đang thi công):', 'Khu vực Cấm') || 'Khu vực Cấm';
          state.restrictedZones.push({ id: 'rz_' + Date.now(), name: rName, tx: pt.tx, ty: pt.ty, radius: 5 });
          await saveAndSyncMapStudio(`⛔ Đã phong tỏa "${rName}" tại (${pt.tx}, ${pt.ty})!`);
        } else if (pm === 'teleport') {
          const u = window.prompt('Nhập @username người chơi muốn dịch chuyển tới (' + pt.tx + ', ' + pt.ty + ') (để trống = tất cả):', '') || 'ALL';
          await broadcastAdminAction({ type: 'teleport_player', target_uid: normUid(u) || 'ALL', tx: pt.tx, ty: pt.ty });
          logAudit('✨ Dịch chuyển User', `@${u} → (${pt.tx}, ${pt.ty})`);
          sovToast(`✨ Đã dịch chuyển ${u === 'ALL' ? 'người chơi' : '@' + u} tới (${pt.tx}, ${pt.ty})!`);
        }
      });
      mapCv.addEventListener('mouseup', async (e) => {
        if (state.mapStudio.pickMode === 'move' && state.movingItem) {
          const dest = getCanvasTile(mapCv, e);
          pushMapUndo();
          state.movingItem.tx = dest.tx;
          state.movingItem.ty = dest.ty;
          const nm = state.movingItem.name || state.movingItem.lotNo || 'Đối tượng';
          state.movingItem = null;
          await saveAndSyncMapStudio(`✋ Đã di chuyển "${nm}" tới (${dest.tx}, ${dest.ty})!`);
          return;
        }
        if (state.mapStudio.pickMode !== 'road' || !state.mapStudio.dragStart) return;
        const start = state.mapStudio.dragStart;
        const end = getCanvasTile(mapCv, e);
        state.mapStudio.dragStart = null;
        if (Math.hypot(end.tx - start.tx, end.ty - start.ty) < 2) { drawMapStudioCanvas(); return; }
        pushMapUndo();
        const name = ($('v2RdName')?.value || '').trim() || ('Đường #' + (state.mapStudio.roads.length + 1));
        const style = $('v2RdStyle')?.value || 'asphalt';
        const width = Math.max(16, Math.min(44, Number($('v2RdWidth')?.value) || 28));
        if ($('v2RdToX')) $('v2RdToX').value = end.tx;
        if ($('v2RdToY')) $('v2RdToY').value = end.ty;
        state.mapStudio.roads.push({ id: 'rd_' + Date.now(), name, tx: start.tx, ty: start.ty, toX: end.tx, toY: end.ty, style, width });
        if ($('v2RdName')) $('v2RdName').value = '';
        await saveAndSyncMapStudio(`🛣️ Đã vẽ nhanh "${name}" (${start.tx},${start.ty}) → (${end.tx},${end.ty})!`);
      });
    }
    $('v2MapUndoBtn')?.addEventListener('click', () => void undoMapStudio());

    // Map World Controls (Time, Weather, Economy)
    root.querySelectorAll('[data-set-hr]').forEach((b) => {
      b.addEventListener('click', async () => {
        const hr = Number(b.dataset.setHr);
        await broadcastAdminAction({ type: 'set_world_time', hour: hr });
        logAudit('🕒 Chỉnh giờ TP', hr + ':00');
        sovToast('🕒 Đã chuyển giờ toàn Thành phố sang ' + hr + ':00!');
      });
    });
    root.querySelectorAll('[data-set-weather]').forEach((b) => {
      b.addEventListener('click', async () => {
        const w = b.dataset.setWeather;
        await broadcastAdminAction({ type: 'set_weather', weather: w });
        logAudit('🌤️ Đổi thời tiết/sự kiện', w);
        sovToast('🌤️ Đã kích hoạt chế độ: ' + w.toUpperCase());
      });
    });
    root.querySelectorAll('[data-econ-mult]').forEach((b) => {
      b.addEventListener('click', async () => {
        const mult = Number(b.dataset.econMult) || 1;
        state.health.econMult = mult;
        await broadcastAdminAction({ type: 'set_economy_mult', mult });
        logAudit('💰 Hệ số kinh tế', '×' + mult);
        sovToast('💰 Đã bật hệ số sự kiện kinh tế ×' + mult + '!');
      });
    });

    // Health, Cache, Maintenance & Backup/Restore events
    $('v2HealthRefreshBtn')?.addEventListener('click', () => void measureHealthMetrics());
    $('v2CleanCacheBtn')?.addEventListener('click', () => cleanWebJunkCache());
    $('v2BackupJsonBtn')?.addEventListener('click', () => exportFullBackupJson());
    $('v2RestoreJsonIn')?.addEventListener('change', (e) => {
      const f = e.target.files && e.target.files[0];
      if (!f) return;
      const reader = new FileReader();
      reader.onload = async () => {
        try {
          const parsed = JSON.parse(String(reader.result || '{}'));
          if (parsed.mapStudio) {
            if (Array.isArray(parsed.mapStudio.roads)) state.mapStudio.roads = parsed.mapStudio.roads;
            if (Array.isArray(parsed.mapStudio.zones)) state.mapStudio.zones = parsed.mapStudio.zones;
            if (Array.isArray(parsed.mapStudio.houses)) state.mapStudio.houses = parsed.mapStudio.houses;
            if (Array.isArray(parsed.mapStudio.clones)) state.mapStudio.clones = parsed.mapStudio.clones;
            await saveAndSyncMapStudio('⬆️ Đã khôi phục toàn bộ Bản đồ từ file Backup!');
          }
          if (parsed.worldNpc) {
            state.world = { ...state.world, ...parsed.worldNpc };
            syncNpcFormUi();
            await saveAndBroadcastWorldSettings();
          }
          logAudit('⬆️ Restore JSON', f.name);
          renderHealthPane();
        } catch (err) {
          sovToast('❌ File Backup không hợp lệ: ' + err.message);
        }
      };
      reader.readAsText(f);
      e.target.value = '';
    });
    $('v2-pane-health')?.addEventListener('click', async (e) => {
      if (!e.target.closest('#v2MaintToggleBtn')) return;
      state.health.maintOn = !state.health.maintOn;
      state.health.maintMsg = ($('v2MaintMsgIn')?.value || '').trim() || state.health.maintMsg;
      try { localStorage.setItem('han_maint_mode_v1', JSON.stringify({ enabled: state.health.maintOn, message: state.health.maintMsg })); } catch (_) {}
      await broadcastAdminAction({ type: 'maintenance_mode', enabled: state.health.maintOn, message: state.health.maintMsg });
      logAudit('🛠️ Chế độ Bảo trì', state.health.maintOn ? 'BẬT' : 'TẮT');
      renderHealthPane();
      sovToast(state.health.maintOn ? '🔒 Đã BẬT chế độ Bảo trì toàn hệ thống!' : '🔓 Đã TẮT chế độ Bảo trì!');
    });

    // Law System events
    $('v2AutoModToggleBtn')?.addEventListener('click', async () => {
      state.laws.autoModEnabled = !state.laws.autoModEnabled;
      await saveAndBroadcastLaws(state.laws.autoModEnabled ? '🛡️ Đã BẬT Auto-Mod Pháp luật!' : '⏸️ Đã TẮT Auto-Mod Pháp luật!');
    });
    $('v2LawSaveAllBtn')?.addEventListener('click', () => void saveAndBroadcastLaws());
    $('v2FineIssueBtn')?.addEventListener('click', () => void issueAdminCourtFine());
    $('v2NewLawAddBtn')?.addEventListener('click', async () => {
      const title = ($('v2NewLawTitle')?.value || '').trim();
      const fineXu = Math.max(0, Math.floor(Number($('v2NewLawFine')?.value) || 0));
      const muteMin = Math.max(0, Math.floor(Number($('v2NewLawMute')?.value) || 0));
      const desc = ($('v2NewLawDesc')?.value || '').trim();
      if (!title) { sovToast('Nhập tên điều luật muốn ban hành!'); return; }
      const num = String((state.laws.customLaws || []).length + 1).padStart(2, '0');
      state.laws.customLaws.push({ id: 'law_' + Date.now(), code: 'ĐIỀU ' + num, title, fineXu, muteMin, active: true, desc });
      if ($('v2NewLawTitle')) $('v2NewLawTitle').value = '';
      if ($('v2NewLawDesc')) $('v2NewLawDesc').value = '';
      await saveAndBroadcastLaws(`⚖️ Đã ban hành ĐIỀU ${num}: "${title}"!`);
    });
    $('v2CustomLawsList')?.addEventListener('click', async (e) => {
      const tb = e.target.closest('[data-law-toggle]');
      const db = e.target.closest('[data-law-del]');
      if (tb) {
        const it = state.laws.customLaws[Number(tb.dataset.lawToggle)];
        if (it) { it.active = !it.active; await saveAndBroadcastLaws(`⚖️ Đã ${it.active ? 'kích hoạt' : 'tạm ngưng'} ${it.code}!`); }
      } else if (db) {
        state.laws.customLaws.splice(Number(db.dataset.lawDel), 1);
        await saveAndBroadcastLaws('🗑️ Đã bãi bỏ điều luật!');
      }
    });
    $('v2LawCasesList')?.addEventListener('click', (e) => {
      const pb = e.target.closest('[data-law-pardon]');
      if (pb) void pardonAdminCase(Number(pb.dataset.lawPardon));
    });
    // Live Court & Police Squad events
    $('v2CourtOpenBtn')?.addEventListener('click', () => void openLiveCourtSession());
    $('v2CourtCloseBtn')?.addEventListener('click', () => void closeLiveCourtSession());
    root.querySelectorAll('[data-gavel]').forEach((b) => {
      b.addEventListener('click', () => void gavelLiveCourtVerdict(b.dataset.gavel));
    });
    root.querySelectorAll('[data-police-mode]').forEach((b) => {
      b.addEventListener('click', () => void dispatchPoliceSquad(b.dataset.policeMode));
    });
    // AI Council Meeting Room events
    $('v2MeetStartBtn')?.addEventListener('click', () => void startAiCouncilMeeting());
    root.querySelectorAll('[data-meet-preset]').forEach((b) => {
      b.addEventListener('click', () => {
        if ($('v2MeetTopicIn')) $('v2MeetTopicIn').value = b.dataset.meetPreset;
        void startAiCouncilMeeting(b.dataset.meetPreset);
      });
    });
    $('v2RepHtmlBtn')?.addEventListener('click', () => downloadMeetingReport('html'));
    $('v2RepMdBtn')?.addEventListener('click', () => downloadMeetingReport('md'));
    $('v2RepCopyBtn')?.addEventListener('click', () => {
      if (!state.meeting.lastReportMd) { sovToast('Chưa có báo cáo để sao chép!'); return; }
      navigator.clipboard?.writeText(state.meeting.lastReportMd).catch(() => {});
      sovToast('📋 Đã sao chép toàn bộ Báo cáo tổng Web!');
    });

    // Comms Pane events (Tặng Xu · Thông báo Hệ thống · Chat trực tiếp)
    root.querySelectorAll('[data-gift-preset]').forEach((b) => {
      b.addEventListener('click', () => { if ($('v2GiftAmount')) $('v2GiftAmount').value = b.dataset.giftPreset; });
    });
    $('v2GiftSendBtn')?.addEventListener('click', () => void sendAdminGiftXu());
    $('v2NotiSendBtn')?.addEventListener('click', () => void sendAdminSystemNotice());
    $('v2ChatPeers')?.addEventListener('click', (e) => {
      const b = e.target.closest('[data-chat-peer]');
      if (!b) return;
      state.adminChat.activePeer = b.dataset.chatPeer;
      state.unreadChat[b.dataset.chatPeer] = 0;
      updateUnreadChatBadge();
      if ($('v2ChatManualUser')) $('v2ChatManualUser').value = '';
      renderCommsPane();
    });
    $('v2QuickReplies')?.addEventListener('click', (e) => {
      const b = e.target.closest('[data-qr-idx]');
      if (!b) return;
      const txt = QUICK_REPLIES[Number(b.dataset.qrIdx)] || '';
      if ($('v2ChatInput')) { $('v2ChatInput').value = txt; $('v2ChatInput').focus(); }
    });
    $('sovSysAlertsBox')?.addEventListener('click', (e) => {
      const b = e.target.closest('[data-handoff-uid]');
      if (b) jumpToHandoffChat(b.dataset.handoffUid);
    });
    $('v2AiControlCard')?.addEventListener('click', (e) => {
      const tb = e.target.closest('[data-ai-tog]');
      if (tb) {
        const k = tb.dataset.aiTog;
        state.aiControl[k] = !state.aiControl[k];
        renderAiControlCard();
        return;
      }
      if (e.target.closest('#v2AiCtrlSaveBtn')) void saveAiControlConfig();
    });
    $('v2ChatSendBtn')?.addEventListener('click', () => void sendAdminChatMsg());
    $('v2ChatInput')?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); void sendAdminChatMsg(); }
    });

    $('v2HsAddBtn')?.addEventListener('click', async () => {
      const lotNo = ($('v2HsLot')?.value || '').trim() || ('Lô B-' + String(state.mapStudio.houses.length + 6).padStart(2, '0'));
      const name = ($('v2HsName')?.value || '').trim() || ('Nhà ' + lotNo);
      const price = Math.max(50, Number($('v2HsPrice')?.value) || 320);
      const col = $('v2HsCol')?.value || '#059669';
      const tx = Number($('v2HsTx')?.value), ty = Number($('v2HsTy')?.value);
      if (!Number.isFinite(tx) || !Number.isFinite(ty)) { sovToast('Chạm lên Mini-map (chế độ 🏠 Chấm Lô Nhà) để chọn tọa độ!'); return; }
      state.mapStudio.houses.push({ id: 'lot_' + Date.now(), lotNo, name, price, col, tx, ty, occupiedByPlayer: false });
      if ($('v2HsLot')) $('v2HsLot').value = '';
      if ($('v2HsName')) $('v2HsName').value = '';
      await saveAndSyncMapStudio(`🏠 Đã thêm [${lotNo}] ${name} lên bản đồ!`);
    });
    $('v2HouseStudioList')?.addEventListener('click', async (e) => {
      const db = e.target.closest('[data-house-del]');
      if (!db) return;
      state.mapStudio.houses.splice(Number(db.dataset.houseDel), 1);
      await saveAndSyncMapStudio('🗑️ Đã xóa lô nhà khỏi bản đồ!');
    });

    $('v2ClAddBtn')?.addEventListener('click', async () => {
      const sel = $('v2ClKind');
      const sourceKind = sel?.value || 'han_cinema_bld';
      const col = sel?.selectedOptions?.[0]?.dataset.col || '#0ea5e9';
      const baseLbl = (sel?.selectedOptions?.[0]?.textContent || 'Chi nhánh').replace(/^[^\s]+\s*/, '');
      const name = ($('v2ClName')?.value || '').trim() || (baseLbl + ' CN' + (state.mapStudio.clones.length + 2));
      const botCount = Math.max(1, Math.min(10, Number($('v2ClBots')?.value) || 4));
      const tx = Number($('v2ClTx')?.value), ty = Number($('v2ClTy')?.value);
      if (!Number.isFinite(tx) || !Number.isFinite(ty)) { sovToast('Chạm lên Mini-map (chế độ 🏢 Nhân đôi Tòa + Bot) để chọn tọa độ!'); return; }
      state.mapStudio.clones.push({ id: 'cl_' + Date.now(), sourceKind, name, botCount, col, tx, ty });
      if ($('v2ClName')) $('v2ClName').value = '';
      await saveAndSyncMapStudio(`🏢 Đã nhân đôi "${name}" kèm +${botCount} Bot!`);
    });
    $('v2CloneList')?.addEventListener('click', async (e) => {
      const db = e.target.closest('[data-clone-del]');
      if (!db) return;
      state.mapStudio.clones.splice(Number(db.dataset.cloneDel), 1);
      await saveAndSyncMapStudio('🗑️ Đã xóa tòa nhà nhân đôi & Bot đi kèm!');
    });
    $('v2RdSaveBtn')?.addEventListener('click', async () => {
      const name = ($('v2RdName')?.value || '').trim() || ('Đường mới #' + (state.mapStudio.roads.length + 1));
      const tx = Number($('v2RdTx')?.value), ty = Number($('v2RdTy')?.value);
      const toX = Number($('v2RdToX')?.value), toY = Number($('v2RdToY')?.value);
      const style = $('v2RdStyle')?.value || 'asphalt';
      const width = Math.max(16, Math.min(44, Number($('v2RdWidth')?.value) || 28));
      if (![tx, ty, toX, toY].every(Number.isFinite)) { sovToast('Nhập đủ tọa độ X, Y đầu và cuối (hoặc chạm lên Mini-map)!'); return; }
      if (state.mapStudio.editRoadId) {
        const item = state.mapStudio.roads.find((r) => r.id === state.mapStudio.editRoadId);
        if (item) Object.assign(item, { name, tx, ty, toX, toY, style, width });
        state.mapStudio.editRoadId = '';
      } else {
        state.mapStudio.roads.push({ id: 'rd_' + Date.now(), name, tx, ty, toX, toY, style, width });
      }
      if ($('v2RdName')) $('v2RdName').value = '';
      await saveAndSyncMapStudio('🛣️ Đã lưu tuyến đường "' + name + '" và đẩy sang Game 2D!');
    });
    $('v2RoadList')?.addEventListener('click', async (e) => {
      const eb = e.target.closest('[data-road-edit]');
      const db = e.target.closest('[data-road-del]');
      if (eb) {
        const r = state.mapStudio.roads[Number(eb.dataset.roadEdit)];
        if (!r) return;
        state.mapStudio.editRoadId = r.id;
        if ($('v2RdName')) $('v2RdName').value = r.name;
        if ($('v2RdStyle')) $('v2RdStyle').value = r.style || 'asphalt';
        if ($('v2RdTx')) $('v2RdTx').value = r.tx;
        if ($('v2RdTy')) $('v2RdTy').value = r.ty;
        if ($('v2RdToX')) $('v2RdToX').value = r.toX;
        if ($('v2RdToY')) $('v2RdToY').value = r.toY;
        if ($('v2RdWidth')) $('v2RdWidth').value = r.width || 28;
        sovToast('✏️ Đang sửa "' + r.name + '" — Chỉnh xong bấm "Thêm / Cập nhật đường".');
      } else if (db) {
        state.mapStudio.roads.splice(Number(db.dataset.roadDel), 1);
        await saveAndSyncMapStudio('🗑️ Đã xóa tuyến đường khỏi bản đồ!');
      }
    });
    $('v2ZnAddBtn')?.addEventListener('click', async () => {
      const name = ($('v2ZnName')?.value || '').trim();
      const icon = ($('v2ZnIcon')?.value || '🏛️').trim();
      const col = $('v2ZnCol')?.value || '#0ea5e9';
      const tx = Number($('v2ZnTx')?.value), ty = Number($('v2ZnTy')?.value);
      if (!name || !Number.isFinite(tx) || !Number.isFinite(ty)) { sovToast('Nhập tên khu mới và chấm tọa độ trên Mini-map!'); return; }
      state.mapStudio.zones.push({ id: 'zn_' + Date.now(), name, icon, col, tx, ty, group: 'Khu Admin tạo' });
      if ($('v2ZnName')) $('v2ZnName').value = '';
      await saveAndSyncMapStudio('🏗️ Đã đặt khu "' + name + '" lên bản đồ & Menu dịch chuyển [M]!');
    });
    $('v2ZoneList')?.addEventListener('click', async (e) => {
      const db = e.target.closest('[data-zone-del]');
      if (!db) return;
      state.mapStudio.zones.splice(Number(db.dataset.zoneDel), 1);
      await saveAndSyncMapStudio('🗑️ Đã xóa khu vực khỏi bản đồ!');
    });
    $('v2MapSyncBtn')?.addEventListener('click', () => void saveAndSyncMapStudio());
    $('v2MapResetBtn')?.addEventListener('click', async () => {
      if (!window.confirm('Khôi phục 11 tuyến đường mặc định và xóa các khu Admin tạo?')) return;
      state.mapStudio.roads = DEFAULT_STUDIO_ROADS.map((r) => ({ ...r }));
      state.mapStudio.zones = [];
      state.mapStudio.houses = [];
      state.mapStudio.clones = [];
      await saveAndSyncMapStudio('↺ Đã khôi phục bản đồ, lô nhà & đường đi mặc định!');
    });
  }

  /* -------------------- 8. KHỞI ĐỘNG CONTAINER -------------------- */
  function ensureShellMounted() {
    if (state.mounted && state.shellEl) return true;
    const modal = $('adminModal');
    const standaloneShell = document.querySelector('.admin-shell') || $('dashboard');
    const target = modal ? (modal.querySelector('.modal-card') || modal) : standaloneShell;
    if (!target) return false;

    if (modal) modal.classList.add('han-sov-modal');
    else document.body.classList.add('admin-body');

    const vault = document.createElement('div');
    vault.className = 'sov-legacy-vault';
    vault.hidden = true;
    while (target.firstChild) vault.appendChild(target.firstChild);
    target.appendChild(vault);

    const shell = document.createElement('div');
    shell.className = 'sov-shell';
    shell.id = 'hanSovShell';
    target.appendChild(shell);

    state.isModal = !!modal;
    state.hostEl = modal || standaloneShell;
    state.shellEl = shell;
    state.mounted = true;
    return true;
  }

  async function onPanelOpened() {
    if (!ensureShellMounted() || state.verifying) return;
    state.verifying = true;
    try {
      const ok = await verifyAdminAccess();
      if (ok) {
        if (!$('sovMegaphoneForm')) mountDashboardV2();
        else { connectRealtimeRadar(); rebuildOnlineFromSources(); }
      } else {
        renderAuthGate();
      }
    } finally {
      state.verifying = false;
    }
  }

  function openAdminPanel() {
    const modal = $('adminModal');
    if (modal) modal.classList.add('open');
    void onPanelOpened();
  }
  function closeAdminPanel() {
    $('adminModal')?.classList.remove('open');
  }

  function bootstrap() {
    if (!ensureShellMounted()) return;
    const modal = $('adminModal');
    if (modal) {
      new MutationObserver(() => { if (modal.classList.contains('open')) void onPanelOpened(); })
        .observe(modal, { attributes: true, attributeFilter: ['class'] });
      modal.addEventListener('click', (e) => { if (e.target === modal) closeAdminPanel(); });
    } else {
      void onPanelOpened();
    }
    window.addEventListener('han:academy:will-open', () => detachObserverChannel());
    window.addEventListener('han:academy:presence', () => rebuildOnlineFromSources());
    window.addEventListener('han:academy:closed', () => { if (state.verified) connectRealtimeRadar(); });

    window.HanSovereignAdmin = {
      open: openAdminPanel,
      close: closeAdminPanel,
      isVerifiedAdmin: () => !!state.verified,
      broadcastAction: broadcastAdminAction,
      refreshRadar: rebuildOnlineFromSources,
      openAiMonitor: () => { openAdminPanel(); switchTab('ai'); }
    };
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bootstrap, { once: true });
  else bootstrap();
})();
