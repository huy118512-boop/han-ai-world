/**
 * =====================================================================
 * HÂN ACADEMY • LUXURY COLLECTION (ĐỘC QUYỀN DÀNH CHO CÁC THÀNH VIÊN)
 * - Đủ bộ Nữ (10) & Nam (10) bám sát ảnh mẫu, kèm áo choàng, viền vàng,
 *   cổ lông, cánh lông vũ, vũ khí, đạo cụ, khung avatar & danh hiệu.
 * - Tối ưu 2 chế độ: Máy yếu (Lite 24FPS + Sprite Cache) & Máy mạnh (Ultra 60FPS + Bloom).
 * web/js/skin_luxury.js
 * =====================================================================
 */
(function () {
  'use strict';

  const CLOUD_UPLOAD_URL = 'https://api.cloudinary.com/v1_1/hvmv3qte/image/upload';
  const CLOUD_PRESET = 'han_skin_unsigned';
  const TOKEN_KEY = 'giahan_auth_token_v1';
  const USER_KEY = 'giahan_auth_user_v1';
  const CONFIG_PREFIX = 'han_skin_config_v2:';
  const PERF_MODE_KEY = 'han_lux_perf_mode_v1'; // 'auto' | 'lite' | 'ultra'

  /* -------------------- 1. PHÁT HIỆN & TỐI ƯU CẤU HÌNH MÁY -------------------- */
  function detectHardwareLite() {
    try {
      // Đồng bộ với Chế độ máy yếu có sẵn của Hân Academy
      const globalLite = localStorage.getItem('han_perf_lite_v1');
      if (globalLite === '1') return true;
      if (globalLite === '0') return false;
      const toggle = document.getElementById('lowPowerModeToggle');
      if (toggle && toggle.checked) return true;
      const mem = Number(navigator.deviceMemory) || 0;
      const cores = Number(navigator.hardwareConcurrency) || 0;
      if ((mem > 0 && mem <= 4) || (cores > 0 && cores <= 4)) return true;
      if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return true;
    } catch (_) {}
    return false;
  }

  function getPerfMode() {
    try {
      const saved = localStorage.getItem(PERF_MODE_KEY);
      if (saved === 'lite' || saved === 'ultra' || saved === 'auto') return saved;
    } catch (_) {}
    return 'auto';
  }

  function getPerfProfile() {
    const mode = getPerfMode();
    const isLite = mode === 'lite' || (mode === 'auto' && detectHardwareLite());
    return isLite
      ? {
          tier: 'lite',
          label: '⚡ Máy yếu (Lite · 24 FPS · Cache)',
          fps: 24,
          frameInterval: 1000 / 24,
          useGlow: false,
          particles: 5,
          useCache: true,
          dpr: 1
        }
      : {
          tier: 'ultra',
          label: '💎 Máy mạnh (Ultra · 60 FPS · Bloom)',
          fps: 60,
          frameInterval: 1000 / 60,
          useGlow: true,
          particles: 20,
          useCache: false,
          dpr: Math.min(2, window.devicePixelRatio || 1)
        };
  }

  /* -------------------- 2. BỘ SƯU TẬP NỮ (10) & NAM (10) -------------------- */
  function makePreset(id, name, group, c) {
    return {
      id,
      name,
      group,
      config: {
        skinColor: c.skin || '#fce5dc',
        backHair: c.bh || 'long_straight',
        frontHair: c.fh || 'airy',
        hairColor: c.hair,
        eyes: c.eyes || 'star_eyes',
        eyesColor: c.eyeCol,
        mouth: c.mouth || 'smile',
        blush: c.blush || 'soft',
        outfit: c.outfit || 'kawaii_dress',
        outfitColor: c.o1,
        outfitSecondaryColor: c.o2,
        footwear: c.shoe || 'socks_mary_jane',
        footwearColor: c.shoeCol || '#2b2433',
        headAcc: 'none',
        extraAcc: c.extra || 'none',
        accessoriesColor: c.o2,
        aura: c.aura || 'sparkles',
        auraColor: c.auraCol || '#ffe58f',
        luxury: {
          cape: c.cape || 'none',
          capeCol: c.capeCol || c.o1,
          furCollar: !!c.fur,
          goldTrim: c.trim !== false,
          crown: c.crown || 'imperial',
          wings: c.wings || 'none',
          weapon: c.weapon || 'none',
          prop: c.prop || 'none',
          magicAura: c.magic || 'gold_ring',
          frame: c.frame || 'gold',
          title: c.title || 'Royal Blood'
        }
      }
    };
  }

  const FEMALE_PRESETS = [
    makePreset('celestial_princess', '1. Celestial Princess', 'Nữ', {
      hair: '#f2dfb8', eyeCol: '#d4a23b', o1: '#f7f1e3', o2: '#d4af37',
      cape: 'royal_long', capeCol: '#fff8e8', crown: 'imperial', wings: 'angel', weapon: 'scepter', magic: 'gold_ring', frame: 'gold', title: 'Celestial'
    }),
    makePreset('royal_empress', '2. Royal Empress', 'Nữ', {
      bh: 'curls', fh: 'blunt', hair: '#3b2429', eyeCol: '#c42b47', outfit: 'gothic', o1: '#6e1425', o2: '#e6b84c',
      cape: 'royal_long', capeCol: '#4a0c18', fur: true, crown: 'crimson', wings: 'rose', weapon: 'rose_sword', magic: 'crimson_ring', frame: 'crimson', title: 'Royal Blood'
    }),
    makePreset('velvet_night', '3. Velvet Night', 'Nữ', {
      hair: '#3a2b2e', eyeCol: '#b88c3b', outfit: 'fantasy_dress', o1: '#1e1a24', o2: '#d4af37',
      cape: 'sheer', capeCol: '#2e2638', crown: 'imperial', wings: 'dark', prop: 'orb', magic: 'gold_ring', frame: 'gold', title: 'Shadow Lord'
    }),
    makePreset('diamond_heir', '4. Diamond Heir', 'Nữ', {
      hair: '#dfd7eb', eyeCol: '#8b7ec4', outfit: 'kawaii_dress', o1: '#efeaf7', o2: '#b3c7f7',
      cape: 'sheer', capeCol: '#dce5fa', crown: 'crystal', wings: 'crystal', prop: 'orb', magic: 'crystal_ring', frame: 'crystal', title: 'Diamond Soul'
    }),
    makePreset('blooming_rose', '5. Blooming Rose', 'Nữ', {
      hair: '#f0b6c5', eyeCol: '#d46a8c', outfit: 'kawaii_dress', o1: '#f7d7e0', o2: '#e0a96d',
      cape: 'sheer', capeCol: '#ffe6ed', crown: 'crimson', wings: 'rose', prop: 'lantern', aura: 'petals', auraCol: '#ff9ebb', magic: 'crimson_ring', frame: 'rose', title: 'Celestial'
    }),
    makePreset('midnight_queen', '6. Midnight Queen', 'Nữ', {
      bh: 'curls', hair: '#231e2b', eyeCol: '#9b72e6', outfit: 'gothic', o1: '#1b1826', o2: '#c9a64b',
      cape: 'royal_long', capeCol: '#241c38', crown: 'shadow_crown', wings: 'dark', weapon: 'shadow_blade', magic: 'purple_ring', frame: 'purple', title: 'Shadow Lord'
    }),
    makePreset('golden_aurora', '7. Golden Aurora', 'Nữ', {
      hair: '#ebd09b', eyeCol: '#d49a2a', outfit: 'fantasy_dress', o1: '#f2e0bd', o2: '#d4af37',
      cape: 'royal_long', capeCol: '#faeed4', crown: 'imperial', wings: 'golden', weapon: 'scepter', magic: 'gold_ring', frame: 'gold', title: 'Heir of Light'
    }),
    makePreset('crystal_swan', '8. Crystal Swan', 'Nữ', {
      fh: 'side_swept', hair: '#d2def2', eyeCol: '#598ad6', outfit: 'kawaii_dress', o1: '#dce8fa', o2: '#7ca8e8',
      cape: 'sheer', capeCol: '#eef5ff', crown: 'crystal', wings: 'crystal', weapon: 'ice_blade', magic: 'crystal_ring', frame: 'crystal', title: 'Diamond Soul'
    }),
    makePreset('black_diamond', '9. Black Diamond', 'Nữ', {
      fh: 'blunt', hair: '#1f1c24', eyeCol: '#8fa3c7', outfit: 'gothic', o1: '#1c1a24', o2: '#cfd8eb',
      crown: 'crystal', wings: 'dark', prop: 'grimoire', magic: 'purple_ring', frame: 'purple', title: 'Diamond Soul'
    }),
    makePreset('cherry_blossom', '10. Cherry Blossom', 'Nữ', {
      bh: 'shoulder', hair: '#4a312c', eyeCol: '#c95d78', outfit: 'hanfu', o1: '#f5ccd8', o2: '#d95b7a',
      crown: 'floral', wings: 'rose', prop: 'lantern', aura: 'petals', auraCol: '#ffb3c6', magic: 'crimson_ring', frame: 'rose', title: 'Eternal Legend'
    })
  ];

  const MALE_PRESETS = [
    makePreset('imperial_king', '1. Imperial King', 'Nam', {
      skin: '#f4d0be', bh: 'boy_short', fh: 'parted', hair: '#ebd49d', eyes: 'cool', eyeCol: '#c48f25', mouth: 'flat', blush: 'none',
      outfit: 'suit_pants', o1: '#f5efe1', o2: '#d4af37', shoe: 'boots', shoeCol: '#3b3026',
      cape: 'royal_long', capeCol: '#ebe2cf', crown: 'king_gold', wings: 'golden', weapon: 'light_sword', magic: 'gold_ring', frame: 'gold', title: 'Heir of Light'
    }),
    makePreset('dark_commander', '2. Dark Commander', 'Nam', {
      skin: '#f4d0be', bh: 'boy_short', fh: 'boy_spiky', hair: '#211d29', eyes: 'cool', eyeCol: '#d4af37', mouth: 'flat', blush: 'none',
      outfit: 'suit_pants', o1: '#1f1c26', o2: '#d4af37', shoe: 'boots', shoeCol: '#17151c',
      cape: 'royal_long', capeCol: '#18151f', crown: 'shadow_crown', wings: 'dark', weapon: 'shadow_blade', magic: 'purple_ring', frame: 'purple', title: 'Shadow Lord'
    }),
    makePreset('silver_elegance', '3. Silver Elegance', 'Nam', {
      skin: '#f4d0be', bh: 'boy_short', fh: 'parted', hair: '#d8dde8', eyes: 'cool', eyeCol: '#6985b8', mouth: 'flat', blush: 'none',
      outfit: 'suit_pants', o1: '#e6ebf5', o2: '#8a99b8', shoe: 'boots', shoeCol: '#383d4a',
      cape: 'shoulder_cape', capeCol: '#cfd7e6', crown: 'crystal', wings: 'angel', prop: 'hourglass', magic: 'crystal_ring', frame: 'crystal', title: 'Diamond Soul'
    }),
    makePreset('blood_noble', '4. Blood Noble', 'Nam', {
      skin: '#fce5dc', bh: 'boy_short', fh: 'side_swept', hair: '#4a1b24', eyes: 'cool', eyeCol: '#d62845', mouth: 'flat', blush: 'none',
      outfit: 'suit_pants', o1: '#4d141e', o2: '#d4af37', shoe: 'boots', shoeCol: '#241216',
      cape: 'royal_long', capeCol: '#380b13', fur: true, crown: 'crimson', wings: 'rose', weapon: 'rose_sword', magic: 'crimson_ring', frame: 'crimson', title: 'Royal Blood'
    }),
    makePreset('midnight_duke', '5. Midnight Duke', 'Nam', {
      skin: '#f4d0be', bh: 'boy_short', fh: 'parted', hair: '#1d1a24', eyes: 'cool', eyeCol: '#7b61c9', mouth: 'flat', blush: 'none',
      outfit: 'suit_pants', o1: '#1c1b29', o2: '#c9a64b', shoe: 'boots', shoeCol: '#161521',
      cape: 'royal_long', capeCol: '#232036', crown: 'shadow_crown', wings: 'dark', prop: 'grimoire', magic: 'purple_ring', frame: 'purple', title: 'Shadow Lord'
    }),
    makePreset('golden_heir', '6. Golden Heir', 'Nam', {
      skin: '#f4d0be', bh: 'boy_short', fh: 'parted', hair: '#e8cfa0', eyes: 'gentle', eyeCol: '#c48f25', mouth: 'smile', blush: 'none',
      outfit: 'suit_pants', o1: '#f5ebd6', o2: '#d4af37', shoe: 'boots', shoeCol: '#594736',
      cape: 'royal_long', capeCol: '#fff6e3', crown: 'king_gold', wings: 'golden', prop: 'hourglass', magic: 'gold_ring', frame: 'gold', title: 'Heir of Light'
    }),
    makePreset('crystal_lord', '7. Crystal Lord', 'Nam', {
      skin: '#fce5dc', bh: 'boy_short', fh: 'parted', hair: '#cdd9ed', eyes: 'cool', eyeCol: '#4d88d6', mouth: 'flat', blush: 'none',
      outfit: 'suit_pants', o1: '#e3ecf7', o2: '#6b9be0', shoe: 'boots', shoeCol: '#394a63',
      cape: 'shoulder_cape', capeCol: '#cfe0f5', crown: 'crystal', wings: 'crystal', weapon: 'ice_blade', magic: 'crystal_ring', frame: 'crystal', title: 'Diamond Soul'
    }),
    makePreset('phantom_lord', '8. Phantom Lord', 'Nam', {
      skin: '#f4d0be', bh: 'boy_short', fh: 'boy_spiky', hair: '#1b1821', eyes: 'cool', eyeCol: '#b83b5e', mouth: 'flat', blush: 'none',
      outfit: 'suit_pants', o1: '#1a1821', o2: '#9e97ad', shoe: 'boots', shoeCol: '#14121a',
      cape: 'royal_long', capeCol: '#24202e', fur: true, crown: 'shadow_crown', wings: 'dark', weapon: 'shadow_blade', magic: 'purple_ring', frame: 'purple', title: 'Eternal Legend'
    }),
    makePreset('royal_scholar', '9. Royal Scholar', 'Nam', {
      skin: '#f4d0be', bh: 'boy_short', fh: 'parted', hair: '#24212e', eyes: 'gentle', eyeCol: '#4a6ca6', mouth: 'smile', blush: 'none',
      outfit: 'suit_pants', o1: '#23314d', o2: '#d4af37', extra: 'glasses', shoe: 'boots', shoeCol: '#211e29',
      cape: 'shoulder_cape', capeCol: '#1c273d', crown: 'none', prop: 'grimoire', magic: 'gold_ring', frame: 'gold', title: 'Heir of Light'
    }),
    makePreset('white_knight', '10. White Knight', 'Nam', {
      skin: '#fce5dc', bh: 'boy_short', fh: 'parted', hair: '#eceef5', eyes: 'cool', eyeCol: '#5c8ed6', mouth: 'flat', blush: 'none',
      outfit: 'suit_pants', o1: '#f0f3fa', o2: '#c9a64b', shoe: 'boots', shoeCol: '#d5dbe8',
      cape: 'royal_long', capeCol: '#ffffff', crown: 'king_gold', wings: 'angel', weapon: 'light_sword', magic: 'crystal_ring', frame: 'crystal', title: 'Eternal Legend'
    })
  ];

  const ALL_PRESETS = FEMALE_PRESETS.concat(MALE_PRESETS);

  const LUXURY_PARTS = {
    crown: [
      { id: 'none', name: 'Không dùng' },
      { id: 'imperial', name: 'Miện Hoàng Kim' },
      { id: 'crystal', name: 'Miện Pha Lê' },
      { id: 'crimson', name: 'Miện Hồng Ngọc' },
      { id: 'king_gold', name: 'Vương Miện Đế Vương' },
      { id: 'shadow_crown', name: 'Miện Bóng Đêm' },
      { id: 'floral', name: 'Trâm Hoa Anh Đào' }
    ],
    wings: [
      { id: 'none', name: 'Không dùng' },
      { id: 'angel', name: 'Cánh Thiên Thần' },
      { id: 'dark', name: 'Cánh Bóng Đêm' },
      { id: 'golden', name: 'Cánh Hoàng Kim' },
      { id: 'crystal', name: 'Cánh Pha Lê' },
      { id: 'rose', name: 'Cánh Phượng Hồng' }
    ],
    weapon: [
      { id: 'none', name: 'Không dùng' },
      { id: 'light_sword', name: 'Kiếm Ánh Sáng' },
      { id: 'ice_blade', name: 'Kiếm Pha Lê' },
      { id: 'shadow_blade', name: 'Kiếm Bóng Tối' },
      { id: 'scepter', name: 'Quyền Trượng' },
      { id: 'rose_sword', name: 'Kiếm Hồng Ngọc' }
    ],
    prop: [
      { id: 'none', name: 'Không dùng' },
      { id: 'grimoire', name: 'Sách Phép' },
      { id: 'hourglass', name: 'Đồng Hồ Cát' },
      { id: 'orb', name: 'Cầu Pha Lê' },
      { id: 'lantern', name: 'Đèn Lồng Hoàng Gia' }
    ],
    magicAura: [
      { id: 'none', name: 'Không dùng' },
      { id: 'gold_ring', name: 'Vòng Phép Vàng' },
      { id: 'purple_ring', name: 'Vòng Phép Tím' },
      { id: 'crystal_ring', name: 'Vòng Phép Băng' },
      { id: 'crimson_ring', name: 'Vòng Phép Đỏ' }
    ],
    frame: [
      { id: 'none', name: 'Không khung' },
      { id: 'gold', name: 'Khung Hoàng Kim' },
      { id: 'crystal', name: 'Khung Kim Cương' },
      { id: 'purple', name: 'Khung Hắc Ám' },
      { id: 'crimson', name: 'Khung Hồng Ngọc' },
      { id: 'rose', name: 'Khung Hoa Đào' }
    ],
    title: [
      { id: '', name: 'Không danh hiệu' },
      { id: 'Royal Blood', name: 'Royal Blood' },
      { id: 'Heir of Light', name: 'Heir of Light' },
      { id: 'Celestial', name: 'Celestial' },
      { id: 'Shadow Lord', name: 'Shadow Lord' },
      { id: 'Diamond Soul', name: 'Diamond Soul' },
      { id: 'Eternal Legend', name: 'Eternal Legend' }
    ]
  };

  /* -------------------- 3. HÀM VẼ CHI TIẾT CAO + TỐI ƯU -------------------- */
  function px(ctx, x, y, w, h, color) {
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  }

  function currentScope() {
    try {
      const u = JSON.parse(localStorage.getItem(USER_KEY) || '{}');
      const n = String(u.username || '').trim().toLowerCase();
      return n ? encodeURIComponent(n) : 'guest';
    } catch (_) { return 'guest'; }
  }

  function isMember() {
    if (window.HanHub && typeof window.HanHub.isPro === 'function' && window.HanHub.isPro()) return true;
    const chip = document.getElementById('hanVipChip');
    if (chip && !chip.hidden) return true;
    const badge = document.getElementById('hanPlanBadge');
    if (badge && badge.classList.contains('is-pro')) return true;
    return false;
  }

  // Vẽ lớp PHÍA SAU nhân vật (Vòng phép + Cánh lông vũ + Áo choàng)
  function drawLuxuryBack(ctx, x, y, lux, frame, perf) {
    if (!lux) return;
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.translate(Math.round(x), Math.round(y));

    const flap = Math.round(Math.sin(frame * 0.14) * (perf.tier === 'lite' ? 1 : 1.8));

    // 1. Vòng phép dưới chân
    if (lux.magicAura && lux.magicAura !== 'none') {
      const map = {
        gold_ring: ['#fff0ad', '#d4af37'],
        purple_ring: ['#e0c2ff', '#7b4bcc'],
        crystal_ring: ['#d6f3ff', '#5ca6e6'],
        crimson_ring: ['#ffadb9', '#b82843']
      };
      const [c1, c2] = map[lux.magicAura] || map.gold_ring;
      if (perf.useGlow) {
        ctx.shadowColor = c2;
        ctx.shadowBlur = 8;
      }
      ctx.globalAlpha = 0.72 + 0.18 * Math.sin(frame * 0.12);
      px(ctx, -16, 14, 32, 3, c2);
      px(ctx, -13, 13, 26, 1, c1);
      px(ctx, -13, 17, 26, 1, c1);
      px(ctx, -18, 15, 2, 1, c1);
      px(ctx, 16, 15, 2, 1, c1);
      ctx.shadowBlur = 0;
      ctx.globalAlpha = 1;
    }

    // 2. Cánh lông vũ nhiều tầng
    if (lux.wings && lux.wings !== 'none') {
      const pal = {
        angel: ['#ffffff', '#dce6f7', '#74829e'],
        dark: ['#3a2e4d', '#241c30', '#100c17'],
        golden: ['#fff2b8', '#d4af37', '#6b4c09'],
        crystal: ['#e3f7ff', '#7cb8f0', '#385c8a'],
        rose: ['#ffe0e9', '#e87a98', '#732942']
      }[lux.wings];

      if (pal) {
        const [hi, mid, out] = pal;
        const wy = -9 + flap;
        if (perf.useGlow) {
          ctx.shadowColor = hi;
          ctx.shadowBlur = 6;
        }
        // Cánh trái (3 tầng lông)
        px(ctx, -25, wy - 2, 14, 7, out);
        px(ctx, -24, wy - 1, 12, 5, mid);
        px(ctx, -23, wy - 1, 9, 2, hi);
        px(ctx, -22, wy + 5, 9, 4, out);
        px(ctx, -21, wy + 5, 7, 3, mid);
        px(ctx, -18, wy + 9, 5, 3, out);
        px(ctx, -17, wy + 9, 3, 2, hi);

        // Cánh phải (3 tầng lông)
        px(ctx, 11, wy - 2, 14, 7, out);
        px(ctx, 12, wy - 1, 12, 5, mid);
        px(ctx, 14, wy - 1, 9, 2, hi);
        px(ctx, 13, wy + 5, 9, 4, out);
        px(ctx, 14, wy + 5, 7, 3, mid);
        px(ctx, 13, wy + 9, 5, 3, out);
        px(ctx, 14, wy + 9, 3, 2, hi);
        ctx.shadowBlur = 0;
      }
    }

    // 3. Áo choàng Hoàng gia sau lưng
    if (lux.cape && lux.cape !== 'none') {
      const cc = lux.capeCol || '#2a2238';
      const sway = Math.round(Math.sin(frame * 0.1) * 0.8);
      if (lux.cape === 'royal_long') {
        px(ctx, -12 + sway, 0, 24, 15, '#191421');
        px(ctx, -11 + sway, 1, 22, 13, cc);
        if (lux.goldTrim) {
          px(ctx, -11 + sway, 13, 22, 1, '#e8c456'); // Viền vàng đáy áo choàng
          px(ctx, -11 + sway, 1, 1, 12, '#e8c456');
          px(ctx, 10 + sway, 1, 1, 12, '#e8c456');
        }
      } else if (lux.cape === 'shoulder_cape') {
        px(ctx, -11, 0, 22, 9, '#191421');
        px(ctx, -10, 1, 20, 7, cc);
        if (lux.goldTrim) px(ctx, -10, 7, 20, 1, '#e8c456');
      } else if (lux.cape === 'sheer') {
        ctx.globalAlpha = 0.65;
        px(ctx, -12 + sway, 2, 24, 13, cc);
        ctx.globalAlpha = 1;
      }
    }

    ctx.restore();
  }

  // Vẽ lớp PHÍA TRƯỚC nhân vật (Cổ lông, Viền vàng, Vương miện, Vũ khí, Đạo cụ, Hạt Ultra, Danh hiệu)
  function drawLuxuryFront(ctx, x, y, lux, frame, showTitle, perf) {
    if (!lux) return;
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.translate(Math.round(x), Math.round(y));

    const bob = Math.sin(frame * 0.1) > 0.35 ? -1 : 0;

    // 1. Cổ áo lông thú (Royal Empress / Blood Noble / Phantom Lord)
    if (lux.furCollar) {
      px(ctx, -9, -1 + bob, 18, 3, '#ded9e8');
      px(ctx, -8, -2 + bob, 16, 2, '#ffffff');
    }

    // 2. Chi tiết chỉ vàng hoàng gia trên ngực áo
    if (lux.goldTrim) {
      px(ctx, -3, 1 + bob, 6, 1, '#f2d06b');
      px(ctx, -1, 2 + bob, 2, 3, '#d4af37');
      px(ctx, -5, 4 + bob, 1, 1, '#ffe899');
      px(ctx, 4, 4 + bob, 1, 1, '#ffe899');
    }

    // 3. Vương miện / Trâm hoa
    if (lux.crown && lux.crown !== 'none') {
      if (lux.crown === 'floral') {
        px(ctx, 6, -18 + bob, 4, 4, '#ff85a8');
        px(ctx, 7, -17 + bob, 2, 2, '#ffe899');
        px(ctx, 9, -14 + bob, 2, 3, '#ffb3c6');
      } else {
        const pal = {
          imperial: ['#fff0ad', '#d4af37', '#ff5c8a'],
          crystal: ['#f0faff', '#80bfff', '#ffffff'],
          crimson: ['#ffd27d', '#c49229', '#e62e50'],
          king_gold: ['#fff2b8', '#c9971c', '#4a90e2'],
          shadow_crown: ['#b394e6', '#3d2c59', '#ff4d6d']
        }[lux.crown] || ['#fff0ad', '#d4af37', '#ff5c8a'];
        const [hi, base, gem] = pal;
        px(ctx, -7, -23 + bob, 14, 3, base);
        px(ctx, -6, -25 + bob, 2, 2, hi);
        px(ctx, -1, -26 + bob, 2, 3, hi);
        px(ctx, 4, -25 + bob, 2, 2, hi);
        px(ctx, -1, -22 + bob, 2, 2, gem);
      }
    }

    // 4. Vũ khí bên phải
    const floatY = Math.round(Math.sin(frame * 0.14) * 1.5);
    if (lux.weapon && lux.weapon !== 'none') {
      const wx = 13, wy = -10 + floatY;
      if (perf.useGlow) { ctx.shadowColor = '#ffe58f'; ctx.shadowBlur = 6; }
      if (lux.weapon === 'scepter') {
        px(ctx, wx, wy + 4, 2, 15, '#c9971c');
        px(ctx, wx - 2, wy - 1, 6, 5, '#ffe899');
        px(ctx, wx - 1, wy, 4, 3, '#7ce0ff');
      } else {
        const bc = {
          light_sword: ['#fff9d6', '#ffd447'],
          ice_blade: ['#e6f8ff', '#66b8ff'],
          shadow_blade: ['#9c7ae6', '#2a1d42'],
          rose_sword: ['#ffd6e0', '#d93860']
        }[lux.weapon] || ['#fff9d6', '#ffd447'];
        px(ctx, wx, wy, 2, 13, bc[0]);
        px(ctx, wx + 1, wy + 1, 1, 12, bc[1]);
        px(ctx, wx - 2, wy + 13, 6, 2, '#d4af37');
        px(ctx, wx, wy + 15, 2, 4, '#4a3525');
      }
      ctx.shadowBlur = 0;
    }

    // 5. Đạo cụ bay bên trái (Sách phép / Đồng hồ cát / Cầu pha lê / Đèn lồng)
    if (lux.prop && lux.prop !== 'none') {
      const px0 = -18, py0 = -5 - floatY;
      if (lux.prop === 'grimoire') {
        px(ctx, px0, py0, 6, 7, '#3b244f');
        px(ctx, px0 + 1, py0 + 1, 4, 5, '#fff6d6');
        px(ctx, px0 + 2, py0 + 2, 2, 2, '#d4af37');
      } else if (lux.prop === 'hourglass') {
        px(ctx, px0, py0, 5, 1, '#d4af37');
        px(ctx, px0 + 1, py0 + 1, 3, 5, '#cceeff');
        px(ctx, px0 + 2, py0 + 3, 1, 2, '#ffd447');
        px(ctx, px0, py0 + 6, 5, 1, '#d4af37');
      } else if (lux.prop === 'orb') {
        if (perf.useGlow) { ctx.shadowColor = '#99d6ff'; ctx.shadowBlur = 7; }
        px(ctx, px0, py0 + 1, 6, 5, '#7cb8f0');
        px(ctx, px0 + 1, py0, 4, 7, '#a8dcff');
        px(ctx, px0 + 2, py0 + 1, 2, 2, '#ffffff');
        ctx.shadowBlur = 0;
      } else if (lux.prop === 'lantern') {
        if (perf.useGlow) { ctx.shadowColor = '#ffcf5c'; ctx.shadowBlur = 7; }
        px(ctx, px0 + 1, py0, 4, 1, '#d4af37');
        px(ctx, px0, py0 + 1, 6, 5, '#ff9e44');
        px(ctx, px0 + 1, py0 + 2, 4, 3, '#fff0ad');
        px(ctx, px0 + 1, py0 + 6, 4, 1, '#d4af37');
        ctx.shadowBlur = 0;
      }
    }

    // 6. Hạt ánh sáng (tự co giãn số lượng theo Máy yếu / Máy mạnh)
    const count = perf.particles;
    for (let i = 0; i < count; i++) {
      const angle = frame * 0.04 + (i * Math.PI * 2) / count;
      const rad = 16 + (i % 3) * 4;
      const sx = Math.cos(angle) * rad;
      const sy = -6 + Math.sin(angle * 1.4 + i) * 16;
      const alpha = perf.tier === 'lite' ? 0.75 : (0.35 + 0.65 * Math.abs(Math.sin(frame * 0.08 + i)));
      ctx.globalAlpha = alpha;
      px(ctx, sx, sy, i % 3 === 0 ? 2 : 1, i % 3 === 0 ? 2 : 1, i % 2 === 0 ? '#ffe899' : '#ffffff');
    }
    ctx.globalAlpha = 1;

    // 7. Danh hiệu trên đầu
    if (showTitle && lux.title) {
      ctx.font = 'bold 6px monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(20, 14, 30, 0.82)';
      ctx.fillRect(-28, -36, 56, 8);
      ctx.fillStyle = '#ffe699';
      ctx.fillText('★ ' + lux.title, 0, -30);
    }

    ctx.restore();
  }

  // Vẽ khung Avatar Luxury ở ngoài sân khấu preview
  function drawAvatarFrame(ctx, frameId, perf, tick) {
    if (!frameId || frameId === 'none') return;
    const pal = {
      gold: ['#ffe899', '#d4af37'],
      crystal: ['#e0f5ff', '#7cb8f0'],
      purple: ['#d6b3ff', '#6d44b8'],
      crimson: ['#ff9eb0', '#b82843'],
      rose: ['#ffd6e4', '#e07298']
    }[frameId];
    if (!pal) return;

    ctx.save();
    ctx.imageSmoothingEnabled = false;
    if (perf.useGlow) {
      ctx.shadowColor = pal[0];
      ctx.shadowBlur = 4 + Math.sin(tick * 0.1) * 2;
    }
    ctx.strokeStyle = pal[1];
    ctx.lineWidth = 2;
    ctx.strokeRect(2, 2, 60, 60);
    // 4 góc hoa văn pixel
    px(ctx, 1, 1, 5, 2, pal[0]); px(ctx, 1, 1, 2, 5, pal[0]);
    px(ctx, 58, 1, 5, 2, pal[0]); px(ctx, 61, 1, 2, 5, pal[0]);
    px(ctx, 1, 61, 5, 2, pal[0]); px(ctx, 1, 58, 2, 5, pal[0]);
    px(ctx, 58, 61, 5, 2, pal[0]); px(ctx, 61, 58, 2, 5, pal[0]);
    ctx.restore();
  }

  /* -------------------- 4. BỘ NHỚ ĐỆM (CACHE) CHO MÁY YẾU -------------------- */
  let staticCache = { key: '', canvas: null };

  function hookRenderer() {
    if (!window.HanSkinRenderer || window.HanSkinRenderer.__luxuryWrappedV2) return;
    const baseDraw = window.HanSkinRenderer.draw;
    window.HanSkinRenderer.draw = function (ctx, x, y, config, state = {}) {
      const lux = config && config.luxury;
      const frame = state.frame || 0;
      const perf = state.perf || getPerfProfile();

      if (lux) drawLuxuryBack(ctx, x, y, lux, frame, perf);

      // Máy yếu + tư thế đứng yên: dùng ảnh cache của nhân vật gốc để giảm số lệnh fillRect
      if (perf.useCache && (!state.pose || state.pose === 'idle') && state.direction !== 'left') {
        const key = JSON.stringify({
          s: config.skinColor, bh: config.backHair, fh: config.frontHair, hc: config.hairColor,
          e: config.eyes, ec: config.eyesColor, m: config.mouth, bl: config.blush,
          o: config.outfit, o1: config.outfitColor, o2: config.outfitSecondaryColor,
          fw: config.footwear, fc: config.footwearColor, ha: config.headAcc, ea: config.extraAcc
        });
        if (staticCache.key !== key) {
          const c = document.createElement('canvas');
          c.width = 64;
          c.height = 64;
          baseDraw.call(this, c.getContext('2d'), 32, 40, config, { frame: 0, pose: 'idle', direction: 'right' });
          staticCache = { key, canvas: c };
        }
        ctx.drawImage(staticCache.canvas, Math.round(x - 32), Math.round(y - 40));
      } else {
        baseDraw.call(this, ctx, x, y, config, state);
      }

      if (lux) drawLuxuryFront(ctx, x, y, lux, frame, !!state.showTitle, perf);
    };
    window.HanSkinRenderer.__luxuryWrappedV2 = true;
  }

  /* -------------------- 5. GIAO DIỆN LUXURY MODAL -------------------- */
  class LuxurySkinModal {
    constructor() {
      this.config = JSON.parse(JSON.stringify(FEMALE_PRESETS[0].config));
      this.state = { pose: 'idle', direction: 'right', frame: 0, showTitle: true };
      this.activeTab = 'female';
      this.rafId = 0;
      this.lastDrawTime = 0;
      this.saving = false;
    }

    open() {
      hookRenderer();
      if (document.getElementById('han-luxury-modal')) return;

      const mode = getPerfMode();
      const perf = getPerfProfile();

      const modal = document.createElement('div');
      modal.id = 'han-luxury-modal';
      if (perf.tier === 'lite') modal.classList.add('is-lite');

      modal.innerHTML = `
        <div class="lux-shell">
          <header class="lux-header">
            <div class="lux-title-wrap">
              <span class="lux-exclusive-tag">👑 Độc quyền dành cho các thành viên</span>
              <span class="lux-title">HÂN ACADEMY • LUXURY COLLECTION</span>
            </div>
            <div class="lux-head-right">
              <div class="lux-perf-switch" id="lux-perf-switch" title="Chọn chế độ tối ưu đồ họa">
                <button type="button" class="lux-perf-btn ${mode === 'lite' ? 'on' : ''}" data-perf="lite">Máy yếu</button>
                <button type="button" class="lux-perf-btn ${mode === 'auto' ? 'on' : ''}" data-perf="auto">Tự động</button>
                <button type="button" class="lux-perf-btn ${mode === 'ultra' ? 'on' : ''}" data-perf="ultra">Máy mạnh</button>
              </div>
              <button type="button" class="lux-close" id="lux-close" aria-label="Đóng">✕</button>
            </div>
          </header>

          <div class="lux-member-banner">
            ✨ 20 Bộ Hoàng Gia Nam/Nữ · Cánh · Vũ Khí · Đạo Cụ · Khung Avatar — <b>Độc quyền dành cho các thành viên Hân Academy</b>.
          </div>

          <div class="lux-body">
            <aside class="lux-left">
              <div class="lux-stage">
                <canvas id="lux-preview-canvas" width="64" height="64"></canvas>
              </div>
              <div class="lux-active-title" id="lux-active-title">★ Celestial</div>
              <div class="lux-perf-info" id="lux-perf-info">${perf.label}</div>

              <div class="lux-pose-row">
                <button type="button" class="lux-btn on" data-pose="idle">Đứng</button>
                <button type="button" class="lux-btn" data-pose="walk">Đi bộ</button>
                <button type="button" class="lux-btn" data-pose="wave">Vẫy tay</button>
                <button type="button" class="lux-btn" data-pose="heart">Thả tim</button>
                <button type="button" class="lux-btn" data-pose="read">Đọc sách</button>
                <button type="button" class="lux-btn" id="lux-flip">Lật ↔</button>
              </div>

              <div class="lux-status" id="lux-status" role="status" aria-live="polite"></div>
            </aside>

            <section class="lux-right">
              <div class="lux-tabs" id="lux-tabs">
                <div class="lux-tab on" data-tab="female">👗 Nữ (10)</div>
                <div class="lux-tab" data-tab="male">🧥 Nam (10)</div>
                <div class="lux-tab" data-tab="crown">👑 Vương miện</div>
                <div class="lux-tab" data-tab="wings">🪽 Cánh</div>
                <div class="lux-tab" data-tab="gear">⚔️ Vũ khí &amp; Đạo cụ</div>
                <div class="lux-tab" data-tab="aura">✨ Hiệu ứng &amp; Khung</div>
              </div>
              <div class="lux-pane" id="lux-pane"></div>
            </section>
          </div>

          <footer class="lux-footer">
            <span class="lux-footer-note">${isMember() ? '💎 Đã xác nhận Thành viên — mở khóa toàn bộ Luxury Collection.' : '🔒 Độc quyền dành cho các thành viên (đang mặc thử).'}</span>
            <div class="lux-footer-actions">
              <button type="button" class="lux-btn" id="lux-cancel">Đóng</button>
              <button type="button" class="lux-save-btn" id="lux-save">${isMember() ? '👑 Lưu & Mặc Skin Độc Quyền' : '🔓 Mở khóa Thành viên'}</button>
            </div>
          </footer>
        </div>
      `;

      document.body.appendChild(modal);
      this.modal = modal;
      this.canvas = document.getElementById('lux-preview-canvas');
      this.ctx = this.canvas.getContext('2d');

      this.bindEvents();
      this.renderTab('female');
      this.loop(performance.now());
    }

    setStatus(msg, kind = '') {
      const el = document.getElementById('lux-status');
      if (!el) return;
      el.textContent = msg;
      el.dataset.kind = kind;
    }

    applyPerfUi() {
      const perf = getPerfProfile();
      if (this.modal) this.modal.classList.toggle('is-lite', perf.tier === 'lite');
      const info = document.getElementById('lux-perf-info');
      if (info) info.textContent = perf.label;
    }

    bindEvents() {
      document.getElementById('lux-close').addEventListener('click', () => this.close());
      document.getElementById('lux-cancel').addEventListener('click', () => this.close());
      document.getElementById('lux-flip').addEventListener('click', () => {
        this.state.direction = this.state.direction === 'right' ? 'left' : 'right';
      });

      document.getElementById('lux-perf-switch').addEventListener('click', (e) => {
        const btn = e.target.closest('[data-perf]');
        if (!btn) return;
        const val = btn.dataset.perf;
        try { localStorage.setItem(PERF_MODE_KEY, val); } catch (_) {}
        document.querySelectorAll('#lux-perf-switch .lux-perf-btn').forEach(b => b.classList.remove('on'));
        btn.classList.add('on');
        this.applyPerfUi();
      });

      document.querySelectorAll('.lux-pose-row [data-pose]').forEach(btn => {
        btn.addEventListener('click', () => {
          document.querySelectorAll('.lux-pose-row [data-pose]').forEach(b => b.classList.remove('on'));
          btn.classList.add('on');
          this.state.pose = btn.dataset.pose;
        });
      });

      document.getElementById('lux-tabs').addEventListener('click', (e) => {
        const t = e.target.closest('.lux-tab');
        if (!t) return;
        document.querySelectorAll('.lux-tab').forEach(x => x.classList.remove('on'));
        t.classList.add('on');
        this.renderTab(t.dataset.tab);
      });

      document.getElementById('lux-save').addEventListener('click', () => this.save());
    }

    updateTitleBadge() {
      const el = document.getElementById('lux-active-title');
      if (!el) return;
      const t = this.config.luxury && this.config.luxury.title;
      el.textContent = t ? '★ ' + t : '👑 Thành viên Hân Academy';
    }

    renderTab(tab) {
      this.activeTab = tab;
      const pane = document.getElementById('lux-pane');
      pane.innerHTML = '';

      if (tab === 'female' || tab === 'male') {
        const list = tab === 'female' ? FEMALE_PRESETS : MALE_PRESETS;
        pane.innerHTML = `<div class="lux-group-title">${tab === 'female' ? 'Nữ — Luxury Outfits (10 bộ)' : 'Nam — Luxury Outfits (10 bộ)'}</div>`;
        const grid = document.createElement('div');
        grid.className = 'lux-grid';

        const thumbPerf = { tier: 'lite', useGlow: false, particles: 0, useCache: false };
        list.forEach(p => {
          const card = document.createElement('div');
          const active = this.config.hairColor === p.config.hairColor && this.config.outfitColor === p.config.outfitColor && this.config.luxury.crown === p.config.luxury.crown;
          card.className = 'lux-card' + (active ? ' on' : '');

          const thumb = document.createElement('canvas');
          thumb.className = 'lux-thumb';
          thumb.width = 64;
          thumb.height = 64;
          if (window.HanSkinRenderer) {
            window.HanSkinRenderer.draw(thumb.getContext('2d'), 32, 40, p.config, { frame: 0, pose: 'idle', perf: thumbPerf });
          }

          card.appendChild(thumb);
          card.innerHTML += `<div class="lux-card-name">${p.name}</div><div class="lux-card-sub">Độc quyền Thành viên</div>`;
          card.addEventListener('click', () => {
            this.config = JSON.parse(JSON.stringify(p.config));
            this.updateTitleBadge();
            this.renderTab(tab);
          });
          grid.appendChild(card);
        });
        pane.appendChild(grid);
      } else if (tab === 'crown') {
        this.renderPartGrid(pane, 'Vương Miện & Trâm Cao Cấp', 'crown', LUXURY_PARTS.crown);
      } else if (tab === 'wings') {
        this.renderPartGrid(pane, 'Cánh Đặc Biệt', 'wings', LUXURY_PARTS.wings);
      } else if (tab === 'gear') {
        this.renderPartGrid(pane, 'Vũ Khí Hoàng Gia', 'weapon', LUXURY_PARTS.weapon);
        this.renderPartGrid(pane, 'Đạo Cụ Phép Thuật', 'prop', LUXURY_PARTS.prop);
      } else if (tab === 'aura') {
        this.renderPartGrid(pane, 'Vòng Phép Dưới Chân', 'magicAura', LUXURY_PARTS.magicAura);
        this.renderPartGrid(pane, 'Khung Avatar Cao Cấp', 'frame', LUXURY_PARTS.frame);
        this.renderPartGrid(pane, 'Danh Hiệu Đặc Biệt', 'title', LUXURY_PARTS.title);
      }
    }

    renderPartGrid(container, title, key, items) {
      const h = document.createElement('div');
      h.className = 'lux-group-title';
      h.textContent = title;
      container.appendChild(h);

      const grid = document.createElement('div');
      grid.className = 'lux-grid';
      const thumbPerf = { tier: 'lite', useGlow: false, particles: 0, useCache: false };

      items.forEach(item => {
        const cur = (this.config.luxury && this.config.luxury[key]) || '';
        const card = document.createElement('div');
        card.className = 'lux-card' + (cur === item.id ? ' on' : '');

        const thumb = document.createElement('canvas');
        thumb.className = 'lux-thumb';
        thumb.width = 64;
        thumb.height = 64;
        const tCtx = thumb.getContext('2d');
        const previewCfg = JSON.parse(JSON.stringify(this.config));
        previewCfg.luxury = Object.assign({}, previewCfg.luxury, { [key]: item.id });
        if (window.HanSkinRenderer) {
          window.HanSkinRenderer.draw(tCtx, 32, 40, previewCfg, { frame: 0, pose: 'idle', showTitle: key === 'title', perf: thumbPerf });
        }
        if (key === 'frame') drawAvatarFrame(tCtx, item.id, thumbPerf, 0);

        card.appendChild(thumb);
        card.innerHTML += `<div class="lux-card-name">${item.name}</div><div class="lux-card-sub">Độc quyền Thành viên</div>`;
        card.addEventListener('click', () => {
          this.config.luxury = Object.assign({}, this.config.luxury, { [key]: item.id });
          this.updateTitleBadge();
          this.renderTab(this.activeTab);
        });
        grid.appendChild(card);
      });

      container.appendChild(grid);
    }

    loop(now) {
      const perf = getPerfProfile();
      // Bỏ qua khung thừa ở chế độ Máy yếu (24 FPS) và dừng vẽ khi tab ẩn
      if (!document.hidden && (now - this.lastDrawTime >= perf.frameInterval)) {
        this.lastDrawTime = now;
        this.state.frame += (perf.tier === 'lite' ? 2 : 1);
        this.ctx.clearRect(0, 0, 64, 64);
        if (window.HanSkinRenderer) {
          window.HanSkinRenderer.draw(this.ctx, 32, 40, this.config, Object.assign({}, this.state, { perf }));
        }
        if (this.config.luxury && this.config.luxury.frame) {
          drawAvatarFrame(this.ctx, this.config.luxury.frame, perf, this.state.frame);
        }
      }
      this.rafId = requestAnimationFrame((t) => this.loop(t));
    }

    async save() {
      if (this.saving) return;
      if (!isMember()) {
        this.setStatus('🔒 Bộ sưu tập này độc quyền dành cho các thành viên Pro 10k.', 'error');
        if (window.HanHub && typeof window.HanHub.openProPopup === 'function') {
          window.HanHub.openProPopup();
        }
        return;
      }

      this.saving = true;
      const btn = document.getElementById('lux-save');
      btn.disabled = true;
      btn.textContent = 'Đang lưu... ⏳';

      try {
        try { localStorage.setItem(CONFIG_PREFIX + currentScope(), JSON.stringify(this.config)); } catch (_) {}

        this.setStatus('Đang xuất ảnh PNG sắc nét…');
        const exp = document.createElement('canvas');
        exp.width = 128;
        exp.height = 128;
        const eCtx = exp.getContext('2d');
        eCtx.imageSmoothingEnabled = false;
        eCtx.scale(2, 2);
        const exportPerf = { tier: 'ultra', useGlow: true, particles: 10, useCache: false };
        window.HanSkinRenderer.draw(eCtx, 32, 40, this.config, { frame: 0, pose: 'idle', direction: 'right', perf: exportPerf });

        const blob = await new Promise((res, rej) =>
          exp.toBlob(b => (b ? res(b) : rej(new Error('Không xuất được PNG'))), 'image/png')
        );

        this.setStatus('Đang tải lên Cloudinary…');
        const fd = new FormData();
        fd.append('file', blob, 'han_luxury_skin.png');
        fd.append('upload_preset', CLOUD_PRESET);
        const upRes = await fetch(CLOUD_UPLOAD_URL, { method: 'POST', body: fd });
        const upData = await upRes.json();
        if (!upRes.ok || !upData.secure_url) throw new Error('Upload Cloudinary thất bại');

        const skinUrl = upData.secure_url;
        const renderUrl = typeof window.hanSkinRender === 'function' ? window.hanSkinRender(skinUrl) : skinUrl;

        const token = localStorage.getItem(TOKEN_KEY) || '';
        if (token && typeof window.apiUrl === 'function') {
          await fetch(window.apiUrl('/api/skin/save'), {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
            body: JSON.stringify({
              slot: 0,
              name: (this.config.luxury && this.config.luxury.title) || 'Luxury Member',
              skin_url: skinUrl,
              skin_public_id: upData.public_id || '',
              skin_config: this.config,
              is_circle: false,
              aura: this.config.aura || 'sparkles'
            })
          });
        }

        try {
          localStorage.setItem(
            'han_skin_active_v1:' + currentScope(),
            JSON.stringify({ image: renderUrl, aura: this.config.aura, slot: 1, config: this.config })
          );
        } catch (_) {}

        window.dispatchEvent(new CustomEvent('han:skin:changed', {
          detail: { image: renderUrl, aura: this.config.aura, slot: 1, config: this.config }
        }));

        this.setStatus('✅ Đã lưu & mặc Skin Độc Quyền Thành Viên!', 'ok');
        setTimeout(() => this.close(), 550);
      } catch (err) {
        this.setStatus('Lỗi lưu skin: ' + (err.message || 'thử lại sau'), 'error');
      } finally {
        this.saving = false;
        btn.disabled = false;
        btn.textContent = '👑 Lưu & Mặc Skin Độc Quyền';
      }
    }

    close() {
      if (this.rafId) cancelAnimationFrame(this.rafId);
      const m = document.getElementById('han-luxury-modal');
      if (m) m.remove();
    }
  }

  /* -------------------- 6. PHƠI API & GẮN NÚT VÀO XƯỞNG SKIN -------------------- */
  window.HanLuxurySkin = {
    open: function () {
      const m = new LuxurySkinModal();
      m.open();
      return m;
    },
    presets: ALL_PRESETS,
    getPerfProfile: getPerfProfile,
    isMember: isMember
  };

  function attachJumpButton() {
    const header = document.querySelector('#skin-studio-modal .studio-header');
    if (!header || header.querySelector('.studio-luxury-jump')) return;
    const closeBtn = header.querySelector('.studio-close-btn');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'studio-luxury-jump';
    btn.textContent = '👑 Độc quyền Thành viên';
    btn.addEventListener('click', () => window.HanLuxurySkin.open());
    header.insertBefore(btn, closeBtn);
  }

  document.addEventListener('DOMContentLoaded', () => {
    hookRenderer();
    const obs = new MutationObserver(attachJumpButton);
    obs.observe(document.body, { childList: true });
  });
})();