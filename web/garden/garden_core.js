(() => {
  'use strict';
  if (window.GardenCore) return;

  const SCHEMA_VERSION = 2;
  const SAVE_KEY = 'han_soul_garden_v2_state';
  const BACKUP_LEGACY_KEY = 'han_soul_garden_v1_backup';
  const BC_NAME = 'han-academy-world-local';


  const GRAPHICS_TIERS = [
    { id: 'low2d',    icon: '🧱', label: '2D Dỏm (Siêu nhẹ)',  dpr: 1.0, desc: 'Nền phẳng tối giản, tắt bóng/cá/hạt/sóng — mượt trên mọi máy yếu.' },
    { id: 'std2d',    icon: '🖼️', label: '2D Chuẩn',           dpr: 1.5, desc: 'Có bóng tiếp đất, tán cây 3 lớp, cá Koi và thời tiết cơ bản.' },
    { id: 'nice25d',  icon: '🌿', label: '2.5D Đẹp',           dpr: 2.0, desc: 'Retina 2×, đồi 2 lớp, mây trôi, bờ đá & hàng rào gỗ, bướm & đom đóm.' },
    { id: 'ultra25d', icon: '✨', label: '2.5D Xịn (Ultra)',   dpr: 2.0, desc: 'Parallax 4 tầng theo chuột, phản chiếu mặt hồ, tia nắng xiên & đèn hắt đêm.' }
  ];

  const MOODS = [
    { id: 'calm',    icon: '🌤️', label: 'Ổn định',    weather: 'clear',   tip: 'Trời hửng sáng, bướm & chim xuất hiện — hợp bật Pomodoro.' },
    { id: 'happy',   icon: '☀️', label: 'Vui vẻ',      weather: 'sunny',   tip: 'Nắng tươi rực rỡ, hoa hướng nhẹ về phía con trỏ.' },
    { id: 'sad',     icon: '🌧️', label: 'Buồn / Mệt',  weather: 'drizzle', tip: 'Mưa phùn dịu nhẹ & đèn lồng ấm — viết 1 dòng nhật ký nhé.' },
    { id: 'anxious', icon: '🌫️', label: 'Lo âu',       weather: 'mist',    tip: 'Sương êm mặt hồ — chạm Góc tĩnh tâm hít thở 4-4-4-4 (60s).' },
    { id: 'stress',  icon: '🍃', label: 'Áp lực',      weather: 'breeze',  tip: 'Gió lá xào xạc — thử thả 1 Đèn Trời để buông nhẹ.' }
  ];

  const TREE_FAMILIES = [
    { id: 'blossom_spread', name: 'Tán Xòe Hoa',   trunk: '#5c4033', rim: '#fff1f2', fx: 'petal' },
    { id: 'cascade_vine',   name: 'Thác Hoa Rủ',    trunk: '#4a3525', rim: '#fef08a', fx: 'petal' },
    { id: 'pine_tier',      name: 'Thông Tầng',     trunk: '#3f2e21', rim: '#dcfce7', fx: 'snow' },
    { id: 'ancient_oak',    name: 'Cổ Thụ Rễ',      trunk: '#3b281c', rim: '#fef08a', fx: 'leaf' },
    { id: 'maple_star',     name: 'Lá Phong Sao',   trunk: '#4c2c24', rim: '#fed7aa', fx: 'leaf' },
    { id: 'bonsai_pot',     name: 'Bonsai Chậu',    trunk: '#43302b', rim: '#e0f2fe', fx: 'petal' },
    { id: 'fruit_crown',    name: 'Ăn Quả Trĩu',    trunk: '#523828', rim: '#fef9c3', fx: 'fruit' },
    { id: 'palm_sea',       name: 'Nhiệt Đới Biển', trunk: '#78553a', rim: '#bae6fd', fx: 'breeze' },
    { id: 'bamboo_node',    name: 'Tre Trúc Đốt',   trunk: '#15803d', rim: '#dcfce7', fx: 'breeze' },
    { id: 'astral_glow',    name: 'Kỳ Ảo Đêm',      trunk: '#312e81', rim: '#67e8f9', fx: 'glow' }
  ];

  const FLOWER_FAMILIES = [
    { id: 'rose_spiral',    name: 'Cánh Xoắn',      stem: '#15803d', fx: 'sparkle' },
    { id: 'sun_ray',        name: 'Mặt Trời Tia',   stem: '#166534', fx: 'pollen' },
    { id: 'lotus_water',    name: 'Đài Sen Hồ',     stem: '#0f766e', fx: 'dew' },
    { id: 'lavender_spike', name: 'Bông Tím Thẳng', stem: '#4d7c0f', fx: 'breeze' },
    { id: 'lily_bell',      name: 'Chuông & Ly',    stem: '#15803d', fx: 'dew' },
    { id: 'five_petal',     name: '5 Cánh Cân',     stem: '#16a34a', fx: 'sparkle' },
    { id: 'hydrangea_ball', name: 'Cầu Hoa Tròn',   stem: '#15803d', fx: 'petal' },
    { id: 'orchid_arch',    name: 'Lan Nghệ Thuật',  stem: '#166534', fx: 'sparkle' },
    { id: 'meadow_mix',     name: 'Đồng Nội Nhẹ',   stem: '#22c55e', fx: 'pollen' },
    { id: 'night_lantern',  name: 'Dạ Quang Đêm',   stem: '#1e1b4b', fx: 'glow' }
  ];

  const TREE_NAMES = [
    'Anh Đào Nhật','Anh Đào Trắng','Mai Vàng','Đào Phai','Phượng Vĩ','Bằng Lăng Tím','Muồng Hoàng Yến','Kèn Hồng','Hoa Ban Trắng','Ban Tím',
    'Tử Đằng Tím','Tử Đằng Trắng','Liễu Rủ Hồ Tây','Liễu Vàng','Cúc Tần Ấn Độ','Sử Quân Tử','Hoa Giấy Hồng','Hoa Giấy Cam','Mai Xanh','Móng Cọp Xanh',
    'Thông Noel','Thông Đà Lạt','Tùng Bách Tán','Tùng La Hán','Hoàng Đàn','Pơ Mu','Bách Xanh','Sam Tuyết','Tùng Thơm','Thông Đỏ',
    'Đại Thụ Làng Quê','Đa Cổ Thụ','Bồ Đề Tĩnh Tâm','Gạo Đỏ','Lộc Vừng','Bàng Vuông','Xà Cừ','Sồi Cổ','Baobab','Cây Ước Nguyện',
    'Phong Đỏ Nhật','Phong Vàng','Bạch Quả Ginkgo','Bàng Lá Đỏ','Sấu Mùa Thu','Dương Vàng','Thích Lá Đỏ','Tường Vi Thu','Sơn Tra Đỏ','Bạch Dương Trắng',
    'Bonsai Anh Đào','Bonsai Tùng','Bonsai Si','Bonsai Sanh','Bonsai Mai Chiếu Thủy','Bonsai Linh Sam','Bonsai Phong Đỏ','Bonsai Nguyệt Quế','Bonsai Khế','Bonsai Đỗ Quyên',
    'Cam Vàng','Quýt Hồng','Táo Đỏ','Đào Tiên','Lựu Đỏ','Chanh Vàng','Xoài Cát','Mận Hà Nội','Cherry Đỏ','Hồng Giòn Đà Lạt',
    'Dừa Xiêm','Dừa Lửa','Cọ Đuôi Chồn','Cau Cảnh','Chuối Rẻ Quạt','Chà Là','Thốt Nốt','Dứa Dại Biển','Phi Lao Gió Biển','Bàng Biển',
    'Tre Xanh Kiên Cường','Trúc Vàng','Trúc Quan Âm','Trúc Quân Tử','Tre Đen Nhật','Trúc Cần Câu','Mạnh Tông','Trúc Đốm','Trúc Nhật','Tre Ngà',
    'Cây Đèn Lồng Đêm','Cây Pha Lê Xanh','Cây Trăng Khuyết','Cây Đom Đóm','Cây Sao Băng','Cây Mây Trắng','Cây Cầu Vồng','Cây Hoa Băng','Cây Hổ Phách','Cây Tâm Hồn'
  ];

  const FLOWER_NAMES = [
    'Hồng Đỏ Nhung','Hồng Phấn','Hồng Trắng','Hồng Vàng','Hồng Xanh Dương','Hồng Cam San Hô','Hồng Cổ Sapa','Hồng Đen Huyền','Mẫu Đơn Đỏ','Mẫu Đơn Hồng',
    'Hướng Dương Lạc Quan','Hướng Dương Lùn','Cúc Họa Mi','Cúc Vàng','Cúc Tím','Đồng Tiền Đỏ','Đồng Tiền Hồng','Thược Dược','Dã Quỳ','Cúc Bất Tử',
    'Sen Hồng Tĩnh Tâm','Sen Trắng','Sen Xanh','Súng Tím','Súng Hồng','Súng Vàng','Súng Đêm','Thủy Tiên Trắng','Thủy Tiên Vàng','Bèo Nhật Bản',
    'Oải Hương Ngủ Ngon','Xô Thơm Xanh','Thanh Liễu','Lục Bình Tím','Mao Địa Hoàng','Phi Yến Xanh','Dạ Lan Hương','Tuyết Cầu','Bông Tuyết','Cỏ Đuôi Chồn',
    'Ly Trắng','Ly Hồng','Ly Vàng','Loa Kèn','Bách Hợp Cam','Tulip Đỏ','Tulip Vàng','Tulip Tím','Tulip Hồng Phấn','Chuông Xanh',
    'Anh Thảo Hồng','Dâm Bụt Đỏ','Dâm Bụt Vàng','Hoa Sứ Trắng','Hoa Sứ Hồng','Dừa Cạn','Mười Giờ Hồng','Mười Giờ Vàng','Hoa Nhài Trắng','Mai Địa Thảo',
    'Cẩm Tú Cầu Xanh','Cẩm Tú Cầu Hồng','Cẩm Tú Cầu Tím','Cẩm Tú Cầu Trắng','Cẩm Chướng Đỏ','Cẩm Chướng Hồng','Bông Trang Đỏ','Cầu Vàng','Tường Vi Chùm','Baby Trắng',
    'Hồ Điệp Trắng','Hồ Điệp Tím','Hồ Điệp Vàng','Phi Điệp','Nghinh Xuân','Địa Lan','Lan Vũ Nữ','Lan Hài','Lan Kiếm','Lan Hoàng Thảo',
    'Bướm Hồng Cosmos','Bướm Cam','Păng-xê Tím Vàng','Lưu Ly Xanh','Bồ Công Anh','Cỏ Ba Lá','Cỏ Bốn Lá','Thạch Thảo Tím','Cỏ Lau Trắng','Hoa Cải Vàng',
    'Quỳnh Trắng Đêm','Dạ Lý Hương','Hoa Trăng Bạc','Hoa Đom Đóm','Hoa Sao Xanh','Hoa Tuyết Liên','Hoa Pha Lê Hồng','Hoa Cực Quang','Hoa Giấc Mơ','Hoa Bất Tử Đêm'
  ];

  const PALETTES = [
    ['#be185d','#f472b6','#fdf2f8'], ['#c2410c','#fb923c','#fff7ed'], ['#ca8a04','#facc15','#fefce8'],
    ['#0369a1','#38bdf8','#f0f9ff'], ['#6d28d9','#c084fc','#faf5ff'], ['#b91c1c','#f87171','#fef2f2'],
    ['#0f766e','#2dd4bf','#f0fdfa'], ['#15803d','#4ade80','#f0fdf4'], ['#4338ca','#818cf8','#eef2ff'],
    ['#9d174d','#f9a8d4','#fff1f2']
  ];

  const SPECIES_LIST = [];
  TREE_NAMES.forEach((name, i) => {
    const fam = TREE_FAMILIES[Math.floor(i / 10) % TREE_FAMILIES.length];
    const pal = (fam.id === 'pine_tier' || fam.id === 'bamboo_node' || fam.id === 'palm_sea')
      ? ['#14532d', '#16a34a', '#86efac']
      : (fam.id === 'maple_star' ? ['#991b1b', '#ea580c', '#fde047'] : PALETTES[(i + Math.floor(i / 10)) % PALETTES.length]);
    SPECIES_LIST.push({
      id: 'tree_' + String(i + 1).padStart(3, '0'),
      kind: 'tree', name, family: fam.id, familyName: fam.name,
      mood: MOODS[i % MOODS.length].id,
      colors: pal, trunk: fam.trunk, rim: fam.rim, fx: fam.fx,
      price: 25 + (i % 8) * 10, seed: 1001 + i * 37,
      cityVenue: i % 2 === 0 ? 'cafe' : 'restaurant'
    });
  });
  FLOWER_NAMES.forEach((name, i) => {
    const fam = FLOWER_FAMILIES[Math.floor(i / 10) % FLOWER_FAMILIES.length];
    const pal = (fam.id === 'sun_ray' && i < 2) ? ['#ca8a04', '#facc15', '#fef9c3'] : PALETTES[(i * 3 + 2) % PALETTES.length];
    SPECIES_LIST.push({
      id: 'flower_' + String(i + 1).padStart(3, '0'),
      kind: 'flower', name, family: fam.id, familyName: fam.name,
      mood: MOODS[(i + 2) % MOODS.length].id,
      colors: pal, stem: fam.stem, fx: fam.fx,
      price: 12 + (i % 7) * 6, seed: 5001 + i * 53,
      cityVenue: i % 2 === 0 ? 'cafe' : 'restaurant'
    });
  });

  // 12 Bối cảnh chuẩn bản thiết kế (3 mở sẵn + 9 mở khóa bằng Xu)
  const SCENES = [
    { id: 'wooden_yard',   label: 'Sân Vườn Nhà Gỗ',         price: 0,   skyTop: '#0f2942', hill: '#1e4d3b', water: '#0e7490', soil: '#5c3d28', toolLabel: '🚰 Vòi nước hiên',      calmLabel: '🪑 Ghế bập bênh hiên',  toolPos: [0.11, 0.60], calmPos: [0.89, 0.62] },
    { id: 'sea_island',    label: 'Đảo Nhỏ Giữa Biển',       price: 0,   skyTop: '#073b5c', hill: '#0f766e', water: '#0284c7', soil: '#d6b98c', toolLabel: '🪣 Giếng gàu nước ngọt', calmLabel: '🌴 Võng giữa hai dừa',  toolPos: [0.11, 0.60], calmPos: [0.89, 0.62] },
    { id: 'lake_pier',     label: 'Bên Hồ Có Bến Gỗ',        price: 0,   skyTop: '#162846', hill: '#1f4e5f', water: '#0369a1', soil: '#4b5563', toolLabel: '🪣 Gàu múc nước hồ',     calmLabel: '🎣 Ghế câu cá đầu bến', toolPos: [0.11, 0.60], calmPos: [0.89, 0.62] },
    { id: 'city_rooftop',  label: 'Sân Thượng Thành Phố',    price: 80,  skyTop: '#1e1b4b', hill: '#334155', water: '#1d4ed8', soil: '#475569', toolLabel: '💦 Bình xịt sương',      calmLabel: '☕ Ghế bố & bàn trà',   toolPos: [0.11, 0.60], calmPos: [0.89, 0.62] },
    { id: 'crystal_house', label: 'Nhà Kính Pha Lê',         price: 120, skyTop: '#164e63', hill: '#115e59', water: '#06b6d4', soil: '#44403c', toolLabel: '🌫️ Máy phun sương',     calmLabel: '🍵 Bàn trà giữa lối',   toolPos: [0.11, 0.60], calmPos: [0.89, 0.62] },
    { id: 'stream_village',label: 'Làng Quê Ven Suối',       price: 100, skyTop: '#14532d', hill: '#166534', water: '#0ea5e9', soil: '#713f12', toolLabel: '⚙️ Cối xay nước',        calmLabel: '🎋 Chõng tre gốc cây',  toolPos: [0.11, 0.60], calmPos: [0.89, 0.62] },
    { id: 'cloud_hill',    label: 'Đồi Cao Trên Mây',        price: 150, skyTop: '#1e3a8a', hill: '#475569', water: '#38bdf8', soil: '#3f6212', toolLabel: '💧 Thùng hứng sương',    calmLabel: '🪨 Ghế đá biển mây',    toolPos: [0.11, 0.60], calmPos: [0.89, 0.62] },
    { id: 'garden_cafe',   label: 'Quán Cà Phê Sân Vườn',    price: 140, skyTop: '#3b2416', hill: '#365314', water: '#0f766e', soil: '#57534e', toolLabel: '🫖 Bình tưới đồng',      calmLabel: '☕ Bàn cạnh cửa sổ',    toolPos: [0.11, 0.60], calmPos: [0.89, 0.62] },
    { id: 'ancient_forest',label: 'Khu Vườn Trong Rừng Cổ',  price: 180, skyTop: '#052e16', hill: '#14532d', water: '#155e75', soil: '#3f2e21', toolLabel: '⛲ Giếng đá phủ rêu',    calmLabel: '✨ Gốc cây vòng sáng',  toolPos: [0.11, 0.60], calmPos: [0.89, 0.62] },
    { id: 'cozy_balcony',  label: 'Ban Công Ấm Áp',          price: 90,  skyTop: '#312e81', hill: '#4c1d95', water: '#0369a1', soil: '#78350f', toolLabel: '💦 Bình xịt tay',        calmLabel: '🛋️ Ghế mây có chăn',    toolPos: [0.11, 0.60], calmPos: [0.89, 0.62] },
    { id: 'winter_island', label: 'Đảo Mùa Đông Có Lò Sưởi', price: 200, skyTop: '#0f172a', hill: '#334155', water: '#0284c7', soil: '#94a3b8', toolLabel: '🔥 Đèn sưởi & ấm nước',  calmLabel: '🪑 Ghế bành cạnh lò',   toolPos: [0.11, 0.60], calmPos: [0.89, 0.62] },
    { id: 'star_garden',   label: 'Vườn Lơ Lửng Trời Sao',   price: 260, skyTop: '#090924', hill: '#312e81', water: '#4f46e5', soil: '#1e1b4b', toolLabel: '✨ Bình tưới ánh sao',   calmLabel: '🌙 Ghế đá trăng khuyết',toolPos: [0.11, 0.60], calmPos: [0.89, 0.62] }
  ];

  // Cửa hàng đồ trang trí vẽ thật trên Canvas
  const DECOR_SHOP = [
    { id: 'deco_lantern', name: '🏮 Đèn lồng đá Nhật',   price: 35, nx: 0.31, ny: 0.59 },
    { id: 'deco_swing',   name: '🪵 Xích đu gỗ nhỏ',     price: 55, nx: 0.70, ny: 0.59 },
    { id: 'deco_stones',  name: '🪨 Lối đi đá cuội',     price: 25, nx: 0.50, ny: 0.74 },
    { id: 'deco_chime',   name: '🎐 Chuông gió xanh',    price: 30, nx: 0.16, ny: 0.55 },
    { id: 'deco_pond',    name: '🪷 Chậu sen mini',      price: 45, nx: 0.50, ny: 0.65 },
    { id: 'deco_cat',     name: '🐱 Mèo Mướp ngủ vườn',  price: 60, nx: 0.28, ny: 0.85, isPet: true },
    { id: 'deco_dog',     name: '🐶 Cún Corgi chạy theo',price: 75, nx: 0.72, ny: 0.85, isPet: true }
  ];

  const DEFAULT_PLOTS = [
    { id: 0, slotKind: 'tree',   nx: 0.24, ny: 0.64, plant: null },
    { id: 1, slotKind: 'tree',   nx: 0.42, ny: 0.61, plant: null },
    { id: 2, slotKind: 'tree',   nx: 0.60, ny: 0.64, plant: null },
    { id: 3, slotKind: 'tree',   nx: 0.78, ny: 0.61, plant: null },
    { id: 4, slotKind: 'flower', nx: 0.19, ny: 0.78, plant: null },
    { id: 5, slotKind: 'flower', nx: 0.39, ny: 0.80, plant: null },
    { id: 6, slotKind: 'flower', nx: 0.61, ny: 0.80, plant: null },
    { id: 7, slotKind: 'flower', nx: 0.81, ny: 0.78, plant: null }
  ];

  const todayStr = () => new Date(Date.now() + 7 * 3600 * 1000).toISOString().slice(0, 10);

  const state = {
    version: SCHEMA_VERSION,
    mood: 'calm',
    sceneId: 'wooden_yard',
    unlockedScenes: ['wooden_yard', 'sea_island', 'lake_pier'],
    ownedDecor: ['deco_stones', 'deco_cat'],
    water: 70,
    sunDrops: 50,
    xu: 280,
    reducedMotion: false,
    graphicsTier: 'ultra25d',
    onboarded: false,
    lastVisitAt: Date.now(),
    wokeUpFromDormant: false,
    plots: DEFAULT_PLOTS.map((p) => ({ ...p })),
    journal: [],
    lanterns: [],
    greetings: [], // thiệp chúc từ bạn bè
    rewardQuota: { date: todayStr(), pomo: 0, journal: 0, breath: 0, chat: 0, lastBreathAt: 0, toolRefill: 0 },
    visitingFriend: null, // { username, sceneId, plots, ownedDecor }
    listeners: new Set()
  };

  function getWalletXu() {
    try {
      if (window.HAN_WALLET && typeof window.HAN_WALLET.get === 'function') return Number(window.HAN_WALLET.get()) || 0;
    } catch (_) {}
    return state.xu;
  }

  function addXu(amount, reason) {
    const n = Math.trunc(Number(amount) || 0);
    if (!n) return true;
    try {
      if (window.HAN_WALLET && typeof window.HAN_WALLET.add === 'function' && n > 0) {
        window.HAN_WALLET.add(n, reason || 'Vườn Tâm Hồn 2.0');
        state.xu = getWalletXu(); save(); return true;
      }
      if (window.HAN_WALLET && typeof window.HAN_WALLET.spend === 'function' && n < 0) {
        if (!window.HAN_WALLET.spend(Math.abs(n), reason || 'Vườn Tâm Hồn 2.0')) return false;
        state.xu = getWalletXu(); save(); return true;
      }
    } catch (_) {}
    if (n < 0 && state.xu < Math.abs(n)) return false;
    state.xu += n; save(); return true;
  }

  function save() {
    try {
      state.lastVisitAt = Date.now();
      localStorage.setItem(SAVE_KEY, JSON.stringify({
        version: SCHEMA_VERSION,
        mood: state.mood, sceneId: state.sceneId,
        unlockedScenes: state.unlockedScenes, ownedDecor: state.ownedDecor,
        water: state.water, sunDrops: state.sunDrops, xu: state.xu,
        reducedMotion: state.reducedMotion, graphicsTier: state.graphicsTier, onboarded: state.onboarded,
        lastVisitAt: state.lastVisitAt, plots: state.plots,
        journal: state.journal.slice(0, 60),
        lanterns: state.lanterns.slice(0, 20),
        greetings: state.greetings.slice(0, 20),
        rewardQuota: state.rewardQuota
      }));
    } catch (_) {}
  }

  function migrateLegacyIfNeeded() {
    try {
      if (localStorage.getItem(SAVE_KEY)) return;
      const legacyKeys = ['han_garden_state', 'garden_state_v1', 'vuon_tam_hon_state'];
      for (const k of legacyKeys) {
        const raw = localStorage.getItem(k);
        if (!raw) continue;
        localStorage.setItem(BACKUP_LEGACY_KEY, raw);
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          if (typeof parsed.water === 'number') state.water = Math.max(state.water, parsed.water);
          if (Array.isArray(parsed.trees) && parsed.trees.length) {
            state.plots[0].plant = { speciesId: 'tree_001', stage: Math.min(5, Math.max(1, Number(parsed.trees[0].level) || 2)), xp: 0, dormant: false, plantedAt: Date.now() };
          }
          break;
        }
      }
    } catch (_) {}
  }

  function load() {
    migrateLegacyIfNeeded();
    try {
      const raw = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null');
      if (!raw || typeof raw !== 'object') {
        // Trồng sẵn 1 Anh Đào Cấp 3 & 1 Sen Hồng Cấp 3 để vườn mới mở lên đã đẹp ngay
        state.plots[1].plant = { speciesId: 'tree_001', stage: 3, xp: 15, dormant: false, plantedAt: Date.now() };
        state.plots[5].plant = { speciesId: 'flower_021', stage: 3, xp: 10, dormant: false, plantedAt: Date.now() };
        save();
        return;
      }
      state.mood = MOODS.some((m) => m.id === raw.mood) ? raw.mood : 'calm';
      state.sceneId = SCENES.some((s) => s.id === raw.sceneId) ? raw.sceneId : 'wooden_yard';
      if (Array.isArray(raw.unlockedScenes) && raw.unlockedScenes.length) state.unlockedScenes = raw.unlockedScenes;
      if (Array.isArray(raw.ownedDecor)) state.ownedDecor = raw.ownedDecor;
      state.water = Math.max(0, Number(raw.water) || 0);
      state.sunDrops = Math.max(0, Number(raw.sunDrops) || 0);
      state.xu = Math.max(0, Number(raw.xu) || 0);
      state.reducedMotion = !!raw.reducedMotion;
      if (GRAPHICS_TIERS.some((t) => t.id === raw.graphicsTier)) state.graphicsTier = raw.graphicsTier;
      else if (state.reducedMotion) state.graphicsTier = 'low2d';
      state.onboarded = !!raw.onboarded;
      const absentMs = Date.now() - (Number(raw.lastVisitAt) || Date.now());
      const wentDormant = absentMs > 48 * 3600 * 1000;
      if (Array.isArray(raw.plots) && raw.plots.length === DEFAULT_PLOTS.length) {
        state.plots = DEFAULT_PLOTS.map((def, i) => {
          const pl = raw.plots[i]?.plant || null;
          if (pl && wentDormant) pl.dormant = true;
          return { ...def, plant: pl };
        });
      }
      state.wokeUpFromDormant = wentDormant && state.plots.some((p) => p.plant);
      if (Array.isArray(raw.journal)) state.journal = raw.journal;
      if (Array.isArray(raw.lanterns)) state.lanterns = raw.lanterns;
      if (Array.isArray(raw.greetings)) state.greetings = raw.greetings;
      if (raw.rewardQuota && typeof raw.rewardQuota === 'object') {
        state.rewardQuota = { ...state.rewardQuota, ...raw.rewardQuota };
      }
      if (state.rewardQuota.date !== todayStr()) {
        state.rewardQuota = { date: todayStr(), pomo: 0, journal: 0, breath: 0, chat: 0, lastBreathAt: 0, toolRefill: 0 };
      }
    } catch (_) {}
  }

  function emit() {
    state.listeners.forEach((fn) => { try { fn(state); } catch (_) {} });
  }

  function getSpecies(id) { return SPECIES_LIST.find((s) => s.id === id) || SPECIES_LIST[0]; }
  function getMoodObj() { return MOODS.find((m) => m.id === state.mood) || MOODS[0]; }
  function getSceneObj(idOverride) {
    const sid = idOverride || (state.visitingFriend ? state.visitingFriend.sceneId : state.sceneId);
    return SCENES.find((s) => s.id === sid) || SCENES[0];
  }

  function plantSeed(plotIndex, speciesId) {
    const plot = state.plots[plotIndex];
    const sp = getSpecies(speciesId);
    if (!plot || !sp) return { ok: false, msg: 'Không tìm thấy ô trồng.' };
    if (plot.plant) return { ok: false, msg: 'Ô này đã có cây/hoa.' };
    if (!addXu(-sp.price, 'Trồng ' + sp.name)) return { ok: false, msg: 'Không đủ Xu.' };
    plot.plant = { speciesId: sp.id, stage: 1, xp: 0, dormant: false, plantedAt: Date.now() };
    save(); emit();
    window.GardenAudio?.play('dig');
    return { ok: true, msg: 'Đã trồng ' + sp.name + '.' };
  }

  function advancePlantXp(plotIndex, amount) {
    const plot = state.plots[plotIndex];
    if (!plot || !plot.plant) return { ok: false, leveledUp: false };
    plot.plant.dormant = false;
    plot.plant.xp = (plot.plant.xp || 0) + amount;
    let leveledUp = false;
    while (plot.plant.stage < 5 && plot.plant.xp >= plot.plant.stage * 35) {
      plot.plant.xp -= plot.plant.stage * 35;
      plot.plant.stage += 1;
      leveledUp = true;
    }
    save(); emit();
    if (leveledUp) window.GardenAudio?.play('levelup');
    return { ok: true, leveledUp, stage: plot.plant.stage };
  }

  function carePlant(plotIndex, action) {
    const plot = state.plots[plotIndex];
    if (!plot || !plot.plant) return { ok: false, msg: 'Chưa có cây ở ô này.' };
    if (action === 'water') {
      if (state.water < 10) return { ok: false, msg: 'Hết Nước (cần 10).' };
      state.water -= 10;
      window.GardenAudio?.play('water');
      return { ok: true, ...advancePlantXp(plotIndex, 20) };
    }
    if (action === 'sun') {
      if (state.sunDrops < 10) return { ok: false, msg: 'Hết Giọt Nắng (cần 10).' };
      state.sunDrops -= 10;
      window.GardenAudio?.play('levelup');
      return { ok: true, ...advancePlantXp(plotIndex, 35) };
    }
    if (action === 'prune') {
      window.GardenAudio?.play('dig');
      return { ok: true, ...advancePlantXp(plotIndex, 10) };
    }
    return { ok: false, msg: 'Thao tác không hợp lệ.' };
  }

  function harvestPlant(plotIndex, sendToCity) {
    const plot = state.plots[plotIndex];
    if (!plot || !plot.plant || plot.plant.stage < 5) return { ok: false, msg: 'Cây chưa nở rộ (Cấp 5).' };
    const sp = getSpecies(plot.plant.speciesId);
    if (sendToCity && window.GardenSocial) {
      const sent = window.GardenSocial.sendHarvestToCity(sp);
      plot.plant = null;
      save(); emit();
      window.GardenAudio?.play('harvest');
      return sent;
    }
    const rewardXu = Math.round(sp.price * 1.6);
    addXu(rewardXu, 'Thu hoạch ' + sp.name);
    plot.plant = null;
    save(); emit();
    window.GardenAudio?.play('harvest');
    return { ok: true, msg: 'Thu hoạch ' + sp.name + ' (+' + rewardXu + ' Xu).' };
  }

  function useSceneTool() {
    if (state.rewardQuota.date !== todayStr()) {
      state.rewardQuota = { date: todayStr(), pomo: 0, journal: 0, breath: 0, chat: 0, lastBreathAt: 0, toolRefill: 0 };
    }
    if ((state.rewardQuota.toolRefill || 0) >= 3) {
      return { ok: false, msg: 'Hôm nay đã lấy đủ 3 lượt nước từ dụng cụ vườn.' };
    }
    state.rewardQuota.toolRefill = (state.rewardQuota.toolRefill || 0) + 1;
    state.water += 12;
    save(); emit();
    window.GardenAudio?.play('water');
    return { ok: true, msg: 'Lấy thêm +12 Nước từ ' + getSceneObj().toolLabel + '!' };
  }

  function unlockOrSelectScene(sceneId) {
    const sc = SCENES.find((s) => s.id === sceneId);
    if (!sc) return { ok: false, msg: 'Không tìm thấy bối cảnh.' };
    if (state.unlockedScenes.includes(sceneId)) {
      state.sceneId = sceneId;
      save(); emit();
      return { ok: true, msg: 'Đã chuyển sang ' + sc.label + '.' };
    }
    if (!addXu(-sc.price, 'Mở bối cảnh ' + sc.label)) return { ok: false, msg: 'Cần ' + sc.price + ' Xu để mở ' + sc.label + '.' };
    state.unlockedScenes.push(sceneId);
    state.sceneId = sceneId;
    save(); emit();
    window.GardenAudio?.play('levelup');
    return { ok: true, msg: 'Đã mở khóa ' + sc.label + '!' };
  }

  function buyDecor(decorId) {
    const item = DECOR_SHOP.find((d) => d.id === decorId);
    if (!item) return { ok: false, msg: 'Không có vật phẩm này.' };
    if (state.ownedDecor.includes(decorId)) return { ok: false, msg: 'Bạn đã sở hữu ' + item.name + '.' };
    if (!addXu(-item.price, 'Mua ' + item.name)) return { ok: false, msg: 'Cần ' + item.price + ' Xu.' };
    state.ownedDecor.push(decorId);
    save(); emit();
    window.GardenAudio?.play('coin');
    return { ok: true, msg: 'Đã đặt ' + item.name + ' vào khu vườn!' };
  }

  function setGraphicsTier(tierId) {
    if (!GRAPHICS_TIERS.some((t) => t.id === tierId)) return;
    state.graphicsTier = tierId;
    state.reducedMotion = (tierId === 'low2d');
    save(); emit();
  }
  function getGraphicsTierObj() {
    return GRAPHICS_TIERS.find((t) => t.id === state.graphicsTier) || GRAPHICS_TIERS[3];
  }

  function setMood(moodId) {
    if (!MOODS.some((m) => m.id === moodId)) return;
    state.mood = moodId;
    save(); emit();
    window.GardenAudio?.syncMood(moodId);
  }

  const HEAVY_KEYWORDS = ['tự tử','tự làm đau','tự hại','muốn chết','kết thúc tất cả','không muốn sống','tuyệt vọng'];
  function checkSafetyText(text) {
    const low = String(text || '').toLowerCase();
    const isHeavy = HEAVY_KEYWORDS.some((kw) => low.includes(kw));
    return {
      safe: !isHeavy,
      supportMsg: isHeavy
        ? 'Mình nghe bạn đang rất nặng lòng. Bạn không phải gánh một mình đâu — hãy thử nhắn cho người thân, thầy cô/cố vấn học đường hoặc tổng đài hỗ trợ tâm lý 111 / 1800 599 920 nhé.'
        : ''
    };
  }

  function addJournalEntry(text) {
    const clean = String(text || '').trim();
    if (!clean) return { ok: false, msg: 'Hãy viết 1 dòng cảm xúc.' };
    const check = checkSafetyText(clean);
    state.journal.unshift({ id: Date.now(), text: clean, mood: state.mood, at: new Date().toLocaleString('vi-VN') });
    let bonus = '';
    if (state.rewardQuota.journal < 3) {
      state.rewardQuota.journal += 1;
      state.water += 15;
      bonus = ' (+15 Nước)';
    }
    save(); emit();
    return { ok: true, safe: check.safe, supportMsg: check.supportMsg, msg: 'Đã lưu nhật ký riêng tư trên máy' + bonus + '.' };
  }

  function releaseLantern(text) {
    const clean = String(text || '').trim();
    if (!clean) return { ok: false, msg: 'Nhập điều bạn muốn buông nhẹ.' };
    const check = checkSafetyText(clean);
    state.lanterns.push({
      id: Date.now() + Math.random(),
      text: check.safe ? clean : 'Đèn bình an',
      x: 0.2 + Math.random() * 0.6,
      y: 0.88,
      vy: 0.045 + Math.random() * 0.025,
      sway: Math.random() * 6.28,
      alpha: 1
    });
    save(); emit();
    return { ok: true, safe: check.safe, supportMsg: check.supportMsg, msg: 'Đã thả đèn trời lên bầu trời.' };
  }

  function claimBreathReward() {
    if (state.rewardQuota.date !== todayStr()) {
      state.rewardQuota = { date: todayStr(), pomo: 0, journal: 0, breath: 0, chat: 0, lastBreathAt: 0, toolRefill: 0 };
    }
    const now = Date.now();
    if (state.rewardQuota.breath >= 3) return { ok: false, msg: 'Hôm nay đã nhận đủ 3 lần thưởng Hít thở.' };
    if (now - (state.rewardQuota.lastBreathAt || 0) < 60000) return { ok: false, msg: 'Nghỉ một chút rồi thử lại nhé.' };
    state.rewardQuota.breath += 1;
    state.rewardQuota.lastBreathAt = now;
    state.water += 15;
    addXu(10, 'Hít thở 4-4-4-4');
    save(); emit();
    window.GardenAudio?.play('coin');
    return { ok: true, msg: 'Hoàn thành Hít thở 4-4-4-4 (+15 Nước, +10 Xu)!' };
  }

  function claimPomodoroReward() {
    if (state.rewardQuota.date !== todayStr()) {
      state.rewardQuota = { date: todayStr(), pomo: 0, journal: 0, breath: 0, chat: 0, lastBreathAt: 0, toolRefill: 0 };
    }
    if (state.rewardQuota.pomo >= 5) return { ok: false, msg: 'Hôm nay đã nhận đủ 5 lần thưởng Pomodoro.' };
    state.rewardQuota.pomo += 1;
    state.sunDrops += 20;
    save(); emit();
    window.GardenAudio?.play('pomo');
    return { ok: true, msg: 'Xong 1 phiên Pomodoro (+20 Giọt Nắng)!' };
  }

  function initBridge() {
    if (typeof window.BroadcastChannel !== 'function') return;
    try {
      const bc = new BroadcastChannel(BC_NAME);
      bc.onmessage = (ev) => {
        const d = ev && ev.data;
        if (!d || !d.type) return;
        if (d.type === 'pomodoro_done') claimPomodoroReward();
        else if (d.type === 'han_chat_done' && state.rewardQuota.chat < 4) {
          state.rewardQuota.chat += 1;
          state.water += 10; state.sunDrops += 10;
          save(); emit();
        }
      };
    } catch (_) {}
  }

  load();
  initBridge();

  window.GardenCore = {
    GRAPHICS_TIERS, MOODS, SCENES, DECOR_SHOP, TREE_FAMILIES, FLOWER_FAMILIES, SPECIES_LIST,
    state, getSpecies, getMoodObj, getSceneObj, getWalletXu, addXu,
    plantSeed, carePlant, harvestPlant, useSceneTool, unlockOrSelectScene, buyDecor,
    setMood, setGraphicsTier, getGraphicsTierObj, addJournalEntry, releaseLantern, claimBreathReward, claimPomodoroReward, checkSafetyText,
    subscribe(fn) { state.listeners.add(fn); return () => state.listeners.delete(fn); },
    emit, save
  };
})();
