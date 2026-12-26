(() => {
  'use strict';
  if (window.GardenSocial) return;

  const core = window.GardenCore;
  const COMMERCE_KEY = 'han_commerce_v16_state';
  const FRIEND_LOG_KEY = 'han_garden_friend_help_v2';

  const GREETING_TEMPLATES = [
    'Chúc khu vườn của bạn luôn xanh mát và bình yên nhé! 🌿',
    'Hôm nay bạn đã cố gắng rất nhiều rồi, nghỉ ngơi chút nha ✨',
    'Gửi bạn một chút nắng ấm cho những bông hoa mau nở 🌸',
    'Chúc bạn học tập thật tập trung và đạt kết quả tốt ☀️',
    'Cây của bạn đẹp quá, mình ghé tưới phụ một lượt nước nhé 💧'
  ];

  function todayStr() { return new Date(Date.now() + 7 * 3600 * 1000).toISOString().slice(0, 10); }

  function getHelpLog() {
    try {
      const d = JSON.parse(localStorage.getItem(FRIEND_LOG_KEY) || '{}');
      return d.date === todayStr() ? d : { date: todayStr(), watered: [] };
    } catch (_) { return { date: todayStr(), watered: [] }; }
  }

  function saveHelpLog(d) {
    try { localStorage.setItem(FRIEND_LOG_KEY, JSON.stringify(d)); } catch (_) {}
  }

  async function visitFriend(rawUsername) {
    const uname = String(rawUsername || '').trim().replace(/^@+/, '').toLowerCase();
    if (!uname) return { ok: false, msg: 'Nhập @username bạn bè cần thăm.' };

    // Tạo snapshot riêng tư (chỉ cây & cảnh, tuyệt đối không có nhật ký hay tâm trạng)
    let snap = null;
    try {
      const url = localStorage.getItem('han_supabase_url') || '';
      const key = localStorage.getItem('han_supabase_anon_key') || '';
      if (url && key) {
        const res = await fetch(url.replace(/\/+$/, '') + '/rest/v1/garden_snapshots?username=eq.' + encodeURIComponent(uname) + '&select=scene_id,plots,owned_decor', {
          headers: { apikey: key, Authorization: 'Bearer ' + key }, cache: 'no-store'
        });
        if (res.ok) {
          const rows = await res.json();
          if (Array.isArray(rows) && rows[0]) {
            snap = { username: uname, sceneId: rows[0].scene_id || 'wooden_yard', plots: rows[0].plots || [], ownedDecor: rows[0].owned_decor || [] };
          }
        }
      }
    } catch (_) {}

    if (!snap) {
      // Bản xem mẫu offline khi chưa có mạng hoặc bạn chưa đồng bộ Supabase
      let hash = 0;
      for (let i = 0; i < uname.length; i++) hash = (hash * 31 + uname.charCodeAt(i)) >>> 0;
      const sc = core.SCENES[hash % 3];
      const plots = core.state.plots.map((p, i) => ({
        ...p,
        plant: i % 2 === 0
          ? { speciesId: p.slotKind === 'tree' ? ('tree_' + String((hash + i * 7) % 100 + 1).padStart(3, '0')) : ('flower_' + String((hash + i * 11) % 100 + 1).padStart(3, '0')), stage: 3 + (i % 3), xp: 0, dormant: false }
          : null
      }));
      snap = { username: uname, sceneId: sc.id, plots, ownedDecor: ['deco_stones', 'deco_lantern'] };
    }

    core.state.visitingFriend = snap;
    core.emit();
    return { ok: true, msg: 'Đang thăm khu vườn của @' + uname + ' (chỉ hiện cây & cảnh).' };
  }

  function leaveFriendGarden() {
    core.state.visitingFriend = null;
    core.emit();
  }

  function helpWaterFriend() {
    const f = core.state.visitingFriend;
    if (!f) return { ok: false, msg: 'Bạn đang ở vườn của mình.' };
    const log = getHelpLog();
    if (log.watered.includes(f.username)) return { ok: false, msg: 'Hôm nay bạn đã tưới hộ @' + f.username + ' rồi.' };
    log.watered.push(f.username);
    saveHelpLog(log);
    window.GardenAudio?.play('water');
    return { ok: true, msg: 'Đã tưới hộ 1 lượt nước miễn phí cho vườn @' + f.username + '!' };
  }

  function sendGreetingCard(templateIdx) {
    const f = core.state.visitingFriend;
    const text = GREETING_TEMPLATES[Number(templateIdx) || 0] || GREETING_TEMPLATES[0];
    if (!f) return { ok: false, msg: 'Hãy ghé thăm vườn bạn trước.' };
    core.state.greetings.unshift({ to: f.username, text, at: new Date().toLocaleTimeString('vi-VN') });
    core.save();
    return { ok: true, msg: 'Đã treo thiệp chúc lên cây của @' + f.username + '!' };
  }

  // Liên thông Thành phố 2D: chuyển hoa/quả thu hoạch làm nguyên liệu cho Café / Nhà hàng
  function sendHarvestToCity(species) {
    const venue = species.cityVenue || 'cafe';
    const qty = species.kind === 'tree' ? 8 : 5;
    try {
      const raw = JSON.parse(localStorage.getItem(COMMERCE_KEY) || '{}') || {};
      if (!raw.stock) raw.stock = { chip: 45, restaurant: 40, cafe: 35, cinema: 40 };
      raw.stock[venue] = (Number(raw.stock[venue]) || 0) + qty;
      localStorage.setItem(COMMERCE_KEY, JSON.stringify(raw));
    } catch (_) {}
    const venueName = venue === 'cafe' ? 'Quán Café Ven Sông' : 'Nhà hàng Phố Đêm';
    return { ok: true, msg: 'Đã chuyển ' + species.name + ' (+' + qty + ' nguyên liệu) sang ' + venueName + ' (TP 2D)!' };
  }

  window.GardenSocial = {
    GREETING_TEMPLATES, visitFriend, leaveFriendGarden, helpWaterFriend, sendGreetingCard, sendHarvestToCity
  };
})();
