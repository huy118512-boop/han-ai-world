/**
 * =====================================================================
 * XƯỞNG PHỐI SKIN PONY TOWN / STARDEW VALLEY — HÂN ACADEMY (Bản đầy đủ)
 * web/js/skin_studio.js
 * =====================================================================
 */
(function () {
  'use strict';

  const CLOUD_UPLOAD_URL = 'https://api.cloudinary.com/v1_1/hvmv3qte/image/upload';
  const CLOUD_PRESET = 'han_skin_unsigned';
  const TOKEN_KEY = 'giahan_auth_token_v1';
  const USER_KEY = 'giahan_auth_user_v1';
  const CONFIG_STORAGE_PREFIX = 'han_skin_config_v2:';

  /* -------------------- 1. THƯ VIỆN MẪU ĐẦY ĐỦ -------------------- */
  const ASSETS = {
    body: [
      { id: 'pale', name: 'Trắng hồng', color: '#fce5dc' },
      { id: 'fair', name: 'Tự nhiên', color: '#f4d0be' },
      { id: 'warm', name: 'Da ấm', color: '#e5b394' },
      { id: 'tan', name: 'Da ngăm', color: '#c88f6c' }
    ],
    backHair: [
      { id: 'long_straight', name: 'Dài thẳng' },
      { id: 'short', name: 'Tóc ngắn' },
      { id: 'shoulder', name: 'Ngang vai' },
      { id: 'curls', name: 'Uốn xoăn' },
      { id: 'twin_tails', name: 'Buộc 2 bên' },
      { id: 'pony_tail', name: 'Đuôi ngựa' },
      { id: 'braids', name: 'Tóc tết' },
      { id: 'twin_buns', name: 'Búi đôi' },
      { id: 'boy_short', name: 'Tóc nam gọn' }
    ],
    frontHair: [
      { id: 'blunt', name: 'Mái bằng' },
      { id: 'airy', name: 'Mái thưa' },
      { id: 'side_swept', name: 'Mái lệch' },
      { id: 'parted', name: 'Rẽ ngôi' },
      { id: 'tomboy', name: 'Tóc tém' },
      { id: 'boy_spiky', name: 'Mái nam' }
    ],
    eyes: [
      { id: 'anime_sparkle', name: 'Long lanh' },
      { id: 'gentle', name: 'Dịu dàng' },
      { id: 'cool', name: 'Lạnh lùng' },
      { id: 'happy_closed', name: 'Nhắm cười' },
      { id: 'star_eyes', name: 'Mắt sao' },
      { id: 'wide', name: 'Ngạc nhiên' }
    ],
    mouth: [
      { id: 'smile', name: 'Cười nhẹ' },
      { id: 'happy', name: 'Cười tươi' },
      { id: 'cat', name: 'Miệng mèo' },
      { id: 'flat', name: 'Mím môi' },
      { id: 'surprised', name: 'Chữ O' }
    ],
    blush: [
      { id: 'soft', name: 'Má hồng nhẹ' },
      { id: 'strong', name: 'Má hồng đậm' },
      { id: 'freckles', name: 'Tàn nhang' },
      { id: 'heart', name: 'Tim má' },
      { id: 'none', name: 'Không dùng' }
    ],
    outfit: [
      { id: 'school_vest', name: 'Học đường' },
      { id: 'hoodie', name: 'Hoodie rộng' },
      { id: 'suit_pants', name: 'Đồng phục Nam' },
      { id: 'kawaii_dress', name: 'Kawaii Pastel' },
      { id: 'gothic', name: 'Gothic Lolita' },
      { id: 'sporty', name: 'Thể thao' },
      { id: 'fantasy_dress', name: 'Đầm dạo phố' },
      { id: 'cardigan', name: 'Cardigan' },
      { id: 'hanfu', name: 'Cổ trang' }
    ],
    footwear: [
      { id: 'socks_mary_jane', name: 'Tất dài + Búp bê' },
      { id: 'socks_sneakers', name: 'Tất ngắn + Giày' },
      { id: 'bare_shoes', name: 'Giày lười' },
      { id: 'boots', name: 'Bốt cổ cao' }
    ],
    headAcc: [
      { id: 'hair_bow', name: 'Nơ cài bên' },
      { id: 'none', name: 'Không dùng' },
      { id: 'cat_ears', name: 'Tai mèo' },
      { id: 'bunny_ears', name: 'Tai thỏ' },
      { id: 'beret', name: 'Mũ beret' },
      { id: 'headband', name: 'Băng đô nơ' },
      { id: 'halo', name: 'Hào quang' }
    ],
    extraAcc: [
      { id: 'none', name: 'Không dùng' },
      { id: 'glasses', name: 'Kính tròn' },
      { id: 'sunglasses', name: 'Kính râm' },
      { id: 'choker', name: 'Vòng cổ đen' },
      { id: 'scarf', name: 'Khăn choàng' },
      { id: 'backpack', name: 'Balo nhỏ' }
    ],
    aura: [
      { id: 'none', name: 'Không dùng', pro: false },
      { id: 'sparkles', name: 'Sao lấp lánh ✨', pro: true },
      { id: 'petals', name: 'Hoa đào 🌸', pro: true },
      { id: 'fireflies', name: 'Đom đóm 🪲', pro: true },
      { id: 'hearts', name: 'Tim nhỏ 💖', pro: true }
    ]
  };

  const PALETTES = {
    hair: ['#d4cae0', '#a98ec4', '#6b538a', '#f2c4cf', '#d6829b', '#e6a56e', '#593e2e', '#2c242e', '#f0ece4'],
    skin: ['#fce5dc', '#f4d0be', '#e5b394', '#c88f6c', '#a8714e'],
    eyes: ['#7758a6', '#4a3869', '#4a7ba6', '#336b66', '#4c8055', '#a64d59', '#2b2833'],
    outfit: ['#39486b', '#516894', '#8c3b50', '#3f6b52', '#7a5c47', '#d9a4c2', '#e8dfd5', '#2a2833'],
    outfitSecondary: ['#a6374b', '#ffffff', '#e6d2b5', '#3d5a80', '#e0a43b', '#33303d'],
    footwear: ['#2c2836', '#59473e', '#f5f2eb', '#8c3242', '#375942'],
    accessories: ['#9a6cb8', '#b8425e', '#ebb044', '#ffffff', '#383340', '#5a8bbd'],
    aura: ['#ffd438', '#ff94b8', '#b8ff7d', '#7de2ff', '#ffffff']
  };

  /* -------------------- 2. TIỆN ÍCH MÀU & PIXEL -------------------- */
  function shiftColor(hex, amt) {
    let c = String(hex || '#888888').replace('#', '');
    if (c.length === 3) c = c[0] + c[0] + c[1] + c[1] + c[2] + c[2];
    const num = parseInt(c, 16) || 0;
    const r = Math.max(0, Math.min(255, (num >> 16) + amt));
    const g = Math.max(0, Math.min(255, ((num >> 8) & 0xff) + amt));
    const b = Math.max(0, Math.min(255, (num & 0xff) + amt));
    return '#' + ((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1);
  }

  function px(ctx, x, y, w, h, color) {
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  }

  function outlinedBox(ctx, x, y, w, h, fill, outline) {
    px(ctx, x - 1, y, w + 2, h, outline);
    px(ctx, x, y - 1, w, h + 2, outline);
    px(ctx, x, y, w, h, fill);
  }

  function currentScope() {
    try {
      const u = JSON.parse(localStorage.getItem(USER_KEY) || '{}');
      const name = String(u.username || '').trim().toLowerCase();
      return name ? encodeURIComponent(name) : 'guest';
    } catch (_) {
      return 'guest';
    }
  }

  function defaultConfig() {
    return {
      skinColor: '#fce5dc',
      backHair: 'long_straight',
      frontHair: 'blunt',
      hairColor: '#d4cae0',
      eyes: 'anime_sparkle',
      eyesColor: '#7758a6',
      mouth: 'smile',
      blush: 'soft',
      outfit: 'school_vest',
      outfitColor: '#39486b',
      outfitSecondaryColor: '#a6374b',
      footwear: 'socks_mary_jane',
      footwearColor: '#2c2836',
      headAcc: 'hair_bow',
      extraAcc: 'none',
      accessoriesColor: '#9a6cb8',
      aura: 'none',
      auraColor: '#ffd438'
    };
  }

  function loadSavedConfig() {
    try {
      const raw = localStorage.getItem(CONFIG_STORAGE_PREFIX + currentScope());
      if (raw) return Object.assign(defaultConfig(), JSON.parse(raw));
    } catch (_) {}
    return defaultConfig();
  }

  function saveLocalConfig(cfg) {
    try {
      localStorage.setItem(CONFIG_STORAGE_PREFIX + currentScope(), JSON.stringify(cfg));
    } catch (_) {}
  }

  /* -------------------- 3. BỘ RENDER DÙNG CHUNG -------------------- */
  window.HanSkinRenderer = {
    draw: function (ctx, x, y, rawConfig, state = {}) {
      const cfg = Object.assign(defaultConfig(), rawConfig || {});
      const frame = state.frame || 0;
      const pose = state.pose || 'idle'; // idle | walk | sit | sleep | wave | read | heart
      const dir = state.direction === 'left' ? -1 : 1;

      ctx.save();
      ctx.imageSmoothingEnabled = false;
      ctx.translate(Math.round(x), Math.round(y));
      if (dir === -1) ctx.scale(-1, 1);

      let bobY = 0;
      let legL = 0, legR = 0;
      let armL = 0, armR = 0;
      const isSleep = pose === 'sleep';
      const isSit = pose === 'sit';

      if (pose === 'idle' || pose === 'read' || pose === 'heart') {
        bobY = Math.sin(frame * 0.1) > 0.35 ? -1 : 0;
      } else if (pose === 'walk') {
        const s = Math.sin(frame * 0.28);
        bobY = Math.abs(s) > 0.5 ? -1 : 0;
        legL = Math.round(s * 2);
        legR = -legL;
        armL = -Math.round(s * 1.5);
        armR = -armL;
      } else if (isSit) {
        bobY = 2;
      }

      const hair = cfg.hairColor;
      const hairShade = shiftColor(hair, -26);
      const hairHi = shiftColor(hair, 24);
      const hairOut = shiftColor(hair, -78);

      const skin = cfg.skinColor;
      const skinShade = shiftColor(skin, -18);
      const skinOut = shiftColor(skin, -85);

      const out1 = cfg.outfitColor;
      const out1Shade = shiftColor(out1, -24);
      const out1Out = shiftColor(out1, -72);

      const out2 = cfg.outfitSecondaryColor;
      const out2Out = shiftColor(out2, -65);

      const acc = cfg.accessoriesColor;
      const accShade = shiftColor(acc, -24);
      const accOut = shiftColor(acc, -75);

      const shoe = cfg.footwearColor;
      const shoeOut = shiftColor(shoe, -55);

      // Tự chớp mắt định kỳ khi đang đứng/ngồi/đọc sách
      const autoBlink = !isSleep && cfg.eyes !== 'happy_closed' && (frame % 150 >= 144);

      /* === LỚP 0: BALO SAU LƯNG (nếu chọn) === */
      if (cfg.extraAcc === 'backpack') {
        outlinedBox(ctx, -10, 0 + bobY, 20, 9, acc, accOut);
        px(ctx, -9, 1 + bobY, 18, 2, accShade);
      }

      /* === LỚP 1: TÓC SAU (Back Hair) === */
      if (cfg.backHair === 'long_straight') {
        outlinedBox(ctx, -12, -16 + bobY, 24, 26, hair, hairOut);
        px(ctx, -11, 2 + bobY, 3, 7, hairShade);
        px(ctx, 8, 2 + bobY, 3, 7, hairShade);
      } else if (cfg.backHair === 'shoulder') {
        outlinedBox(ctx, -12, -16 + bobY, 24, 18, hair, hairOut);
        px(ctx, -11, -2 + bobY, 3, 4, hairShade);
        px(ctx, 8, -2 + bobY, 3, 4, hairShade);
      } else if (cfg.backHair === 'curls') {
        outlinedBox(ctx, -12, -16 + bobY, 24, 24, hair, hairOut);
        outlinedBox(ctx, -14, 1 + bobY, 4, 8, hairShade, hairOut);
        outlinedBox(ctx, 10, 1 + bobY, 4, 8, hairShade, hairOut);
      } else if (cfg.backHair === 'twin_tails') {
        outlinedBox(ctx, -11, -16 + bobY, 22, 13, hair, hairOut);
        outlinedBox(ctx, -16, -9 + bobY, 5, 16, hair, hairOut);
        outlinedBox(ctx, 11, -9 + bobY, 5, 16, hair, hairOut);
        px(ctx, -15, -10 + bobY, 3, 2, acc);
        px(ctx, 12, -10 + bobY, 3, 2, acc);
      } else if (cfg.backHair === 'pony_tail') {
        outlinedBox(ctx, -11, -16 + bobY, 22, 13, hair, hairOut);
        outlinedBox(ctx, 8, -14 + bobY, 7, 17, hair, hairOut);
        px(ctx, 10, -4 + bobY, 4, 6, hairShade);
        px(ctx, 7, -14 + bobY, 2, 3, acc);
      } else if (cfg.backHair === 'braids') {
        outlinedBox(ctx, -11, -16 + bobY, 22, 14, hair, hairOut);
        outlinedBox(ctx, -13, -4 + bobY, 4, 15, hair, hairOut);
        outlinedBox(ctx, 9, -4 + bobY, 4, 15, hair, hairOut);
        px(ctx, -12, 0 + bobY, 2, 2, hairShade);
        px(ctx, -12, 5 + bobY, 2, 2, hairShade);
        px(ctx, 10, 0 + bobY, 2, 2, hairShade);
        px(ctx, 10, 5 + bobY, 2, 2, hairShade);
        px(ctx, -12, 9 + bobY, 2, 2, acc);
        px(ctx, 10, 9 + bobY, 2, 2, acc);
      } else if (cfg.backHair === 'twin_buns') {
        outlinedBox(ctx, -11, -16 + bobY, 22, 12, hair, hairOut);
        outlinedBox(ctx, -14, -20 + bobY, 5, 5, hair, hairOut);
        outlinedBox(ctx, 9, -20 + bobY, 5, 5, hair, hairOut);
        px(ctx, -13, -19 + bobY, 2, 2, hairHi);
        px(ctx, 10, -19 + bobY, 2, 2, hairHi);
      } else if (cfg.backHair === 'boy_short') {
        outlinedBox(ctx, -11, -17 + bobY, 22, 11, hair, hairOut);
      } else {
        outlinedBox(ctx, -11, -16 + bobY, 22, 14, hair, hairOut);
      }

      /* === LỚP 2: CHÂN & THÂN & ĐẦU (Body) ===
/* === LỚP 2: CHÂN & THÂN & ĐẦU (Body) === */
      if (isSit) {
        outlinedBox(ctx, -7, 10, 5, 4, skin, skinOut);
        outlinedBox(ctx, 2, 10, 5, 4, skin, skinOut);
      } else if (!isSleep) {
        outlinedBox(ctx, -6, 8 + legL, 4, 8, skin, skinOut);
        outlinedBox(ctx, 2, 8 + legR, 4, 8, skin, skinOut);
      } else {
        outlinedBox(ctx, -6, 9, 4, 4, skin, skinOut);
        outlinedBox(ctx, 2, 9, 4, 4, skin, skinOut);
      }

      // Cổ + thân cơ bản
      px(ctx, -2, -2 + bobY, 4, 2, skinShade);
      outlinedBox(ctx, -7, 0 + bobY, 14, 9, skin, skinOut);

      // Đầu chibi bo tròn pixel
      px(ctx, -10, -18 + bobY, 20, 17, skinOut);
      px(ctx, -11, -17 + bobY, 22, 15, skinOut);
      px(ctx, -9, -19 + bobY, 18, 19, skinOut);
      px(ctx, -9, -18 + bobY, 18, 17, skin);
      px(ctx, -10, -17 + bobY, 20, 15, skin);
      px(ctx, -7, -2 + bobY, 14, 1, skinShade);

      /* === LỚP 3: TRANG PHỤC (9 phong cách) === */
      const by = bobY;
      if (cfg.outfit === 'school_vest') {
        outlinedBox(ctx, -7, 0 + by, 14, 6, out1, out1Out);
        px(ctx, -3, 0 + by, 6, 3, '#ffffff');
        px(ctx, -2, 1 + by, 4, 2, out2);
        px(ctx, -1, 3 + by, 2, 2, out2);
        outlinedBox(ctx, -8, 6 + by, 16, 4, out1, out1Out);
        px(ctx, -5, 6 + by, 1, 4, out1Shade);
        px(ctx, 0, 6 + by, 1, 4, out1Shade);
        px(ctx, 4, 6 + by, 1, 4, out1Shade);
      } else if (cfg.outfit === 'hoodie') {
        outlinedBox(ctx, -8, 0 + by, 16, 10, out1, out1Out);
        px(ctx, -4, 6 + by, 8, 3, out1Shade);
        px(ctx, -2, 1 + by, 1, 3, out2);
        px(ctx, 1, 1 + by, 1, 3, out2);
      } else if (cfg.outfit === 'suit_pants') {
        outlinedBox(ctx, -7, 0 + by, 14, 6, '#ffffff', out1Out);
        px(ctx, -7, 0 + by, 4, 6, out1);
        px(ctx, 3, 0 + by, 4, 6, out1);
        px(ctx, -1, 1 + by, 2, 5, out2);
        outlinedBox(ctx, -6, 6 + by, 5, 6, out1, out1Out);
        outlinedBox(ctx, 1, 6 + by, 5, 6, out1, out1Out);
      } else if (cfg.outfit === 'kawaii_dress') {
        outlinedBox(ctx, -7, 0 + by, 14, 5, out1, out1Out);
        outlinedBox(ctx, -9, 5 + by, 18, 6, out1, out1Out);
        px(ctx, -9, 9 + by, 18, 2, out2);
        px(ctx, -2, 2 + by, 4, 2, out2);
      } else if (cfg.outfit === 'gothic') {
        outlinedBox(ctx, -7, 0 + by, 14, 5, out1, out1Out);
        px(ctx, -3, 0 + by, 6, 4, '#ffffff');
        px(ctx, -1, 1 + by, 2, 2, out2);
        outlinedBox(ctx, -9, 5 + by, 18, 6, out1, out1Out);
        px(ctx, -8, 10 + by, 16, 1, '#ffffff');
        px(ctx, -5, 5 + by, 2, 5, out1Shade);
        px(ctx, 3, 5 + by, 2, 5, out1Shade);
      } else if (cfg.outfit === 'sporty') {
        outlinedBox(ctx, -7, 0 + by, 14, 6, out1, out1Out);
        px(ctx, -7, 2 + by, 14, 1, out2);
        outlinedBox(ctx, -6, 6 + by, 5, 4, out2, out2Out);
        outlinedBox(ctx, 1, 6 + by, 5, 4, out2, out2Out);
      } else if (cfg.outfit === 'fantasy_dress') {
        outlinedBox(ctx, -6, 0 + by, 12, 6, out1, out1Out);
        outlinedBox(ctx, -8, 6 + by, 16, 6, out1, out1Out);
        px(ctx, -6, 5 + by, 12, 1, out2);
      } else if (cfg.outfit === 'cardigan') {
        outlinedBox(ctx, -7, 0 + by, 14, 7, out1, out1Out);
        px(ctx, -2, 0 + by, 4, 7, '#ffffff');
        px(ctx, -1, 1 + by, 2, 2, out2);
        outlinedBox(ctx, -7, 7 + by, 14, 3, out1Shade, out1Out);
      } else if (cfg.outfit === 'hanfu') {
        outlinedBox(ctx, -8, 0 + by, 16, 11, out1, out1Out);
        px(ctx, -3, 0 + by, 2, 4, out2);
        px(ctx, -1, 2 + by, 3, 2, out2);
        px(ctx, -8, 5 + by, 16, 2, out2);
        px(ctx, -1, 6 + by, 2, 4, out2);
      }

      // Tay áo & bàn tay
      const sleeveCol = (cfg.outfit === 'school_vest') ? '#ffffff' : out1;
      const sleeveOut = (cfg.outfit === 'school_vest') ? '#8d8799' : out1Out;

      if (pose === 'wave') {
        outlinedBox(ctx, -10, 1 + by, 3, 6, sleeveCol, sleeveOut);
        px(ctx, -10, 6 + by, 3, 2, skin);
        const wOff = Math.round(Math.sin(frame * 0.35) * 1.5);
        outlinedBox(ctx, 7, -4 + wOff + by, 3, 6, sleeveCol, sleeveOut);
        px(ctx, 7, -6 + wOff + by, 3, 2, skin);
      } else if (pose === 'read') {
        outlinedBox(ctx, -9, 2 + by, 3, 5, sleeveCol, sleeveOut);
        outlinedBox(ctx, 6, 2 + by, 3, 5, sleeveCol, sleeveOut);
        outlinedBox(ctx, -5, 3 + by, 10, 6, '#fffdf5', '#5c4632');
        px(ctx, 0, 3 + by, 1, 6, '#c2b29b');
        px(ctx, -4, 4 + by, 3, 1, '#9c8b78');
        px(ctx, 2, 4 + by, 3, 1, '#9c8b78');
      } else if (pose === 'heart') {
        outlinedBox(ctx, -9, -1 + by, 3, 6, sleeveCol, sleeveOut);
        outlinedBox(ctx, 6, -1 + by, 3, 6, sleeveCol, sleeveOut);
        const hy = -26 + Math.round(Math.sin(frame * 0.18) * 1.5);
        px(ctx, -2, hy, 2, 2, '#ff5c8a');
        px(ctx, 1, hy, 2, 2, '#ff5c8a');
        px(ctx, -2, hy + 1, 5, 2, '#ff5c8a');
        px(ctx, -1, hy + 3, 3, 1, '#ff5c8a');
        px(ctx, 0, hy + 4, 1, 1, '#ff5c8a');
      } else {
        outlinedBox(ctx, -10, 1 + armL + by, 3, 6, sleeveCol, sleeveOut);
        px(ctx, -10, 6 + armL + by, 3, 2, skin);
        outlinedBox(ctx, 7, 1 + armR + by, 3, 6, sleeveCol, sleeveOut);
        px(ctx, 7, 6 + armR + by, 3, 2, skin);
      }

      /* === LỚP 4: GIÀY & TẤT === */
      if (!isSleep) {
        const yL = isSit ? 11 : 10 + legL;
        const yR = isSit ? 11 : 10 + legR;
        if (cfg.footwear === 'socks_mary_jane') {
          px(ctx, -6, yL - 1, 4, 5, '#ffffff');
          px(ctx, 2, yR - 1, 4, 5, '#ffffff');
          outlinedBox(ctx, -7, yL + 4, 5, 2, shoe, shoeOut);
          outlinedBox(ctx, 2, yR + 4, 5, 2, shoe, shoeOut);
        } else if (cfg.footwear === 'socks_sneakers') {
          px(ctx, -6, yL + 1, 4, 3, '#ffffff');
          px(ctx, 2, yR + 1, 4, 3, '#ffffff');
          outlinedBox(ctx, -7, yL + 3, 5, 3, shoe, shoeOut);
          outlinedBox(ctx, 2, yR + 3, 5, 3, shoe, shoeOut);
          px(ctx, -7, yL + 5, 5, 1, '#ffffff');
          px(ctx, 2, yR + 5, 5, 1, '#ffffff');
        } else if (cfg.footwear === 'boots') {
          outlinedBox(ctx, -6, yL, 4, 6, shoe, shoeOut);
          outlinedBox(ctx, 2, yR, 4, 6, shoe, shoeOut);
        } else {
          outlinedBox(ctx, -7, yL + 4, 5, 2, shoe, shoeOut);
          outlinedBox(ctx, 2, yR + 4, 5, 2, shoe, shoeOut);
        }
      }

      /* === LỚP 5: KHUÔN MẶT, MẮT, MIỆNG, MÁ === */
      if (cfg.blush === 'soft') {
        px(ctx, -8, -5 + by, 3, 2, 'rgba(255,148,158,0.55)');
        px(ctx, 5, -5 + by, 3, 2, 'rgba(255,148,158,0.55)');
      } else if (cfg.blush === 'strong') {
        px(ctx, -8, -5 + by, 3, 2, '#ff8fa3');
        px(ctx, 5, -5 + by, 3, 2, '#ff8fa3');
      } else if (cfg.blush === 'freckles') {
        px(ctx, -8, -5 + by, 1, 1, '#c97e67');
        px(ctx, -6, -4 + by, 1, 1, '#c97e67');
        px(ctx, 6, -5 + by, 1, 1, '#c97e67');
        px(ctx, 8, -4 + by, 1, 1, '#c97e67');
      } else if (cfg.blush === 'heart') {
        px(ctx, 6, -5 + by, 2, 2, '#ff5c8a');
      }

      const eyeC = cfg.eyesColor;
      const eyeDark = shiftColor(eyeC, -50);
      const eyeLight = shiftColor(eyeC, 42);

      if (isSleep || autoBlink || cfg.eyes === 'happy_closed') {
        px(ctx, -7, -7 + by, 4, 1, '#3d2b3d');
        px(ctx, 3, -7 + by, 4, 1, '#3d2b3d');
        if (cfg.eyes === 'happy_closed' && !isSleep) {
          px(ctx, -6, -8 + by, 2, 1, '#3d2b3d');
          px(ctx, 4, -8 + by, 2, 1, '#3d2b3d');
        }
      } else if (cfg.eyes === 'anime_sparkle' || cfg.eyes === 'star_eyes') {
        px(ctx, -7, -9 + by, 4, 4, eyeC);
        px(ctx, 3, -9 + by, 4, 4, eyeC);
        px(ctx, -7, -9 + by, 4, 1, eyeDark);
        px(ctx, 3, -9 + by, 4, 1, eyeDark);
        px(ctx, -6, -6 + by, 2, 1, eyeLight);
        px(ctx, 4, -6 + by, 2, 1, eyeLight);
        px(ctx, -7, -8 + by, 1, 1, '#ffffff');
        px(ctx, 3, -8 + by, 1, 1, '#ffffff');
        if (cfg.eyes === 'star_eyes') {
          px(ctx, -5, -7 + by, 1, 1, '#fff3a1');
          px(ctx, 5, -7 + by, 1, 1, '#fff3a1');
        }
      } else if (cfg.eyes === 'gentle') {
        px(ctx, -7, -8 + by, 4, 3, eyeC);
        px(ctx, 3, -8 + by, 4, 3, eyeC);
        px(ctx, -7, -8 + by, 1, 1, '#ffffff');
        px(ctx, 3, -8 + by, 1, 1, '#ffffff');
      } else if (cfg.eyes === 'cool') {
        px(ctx, -7, -8 + by, 4, 2, eyeDark);
        px(ctx, 3, -8 + by, 4, 2, eyeDark);
        px(ctx, -6, -7 + by, 2, 1, eyeC);
        px(ctx, 4, -7 + by, 2, 1, eyeC);
      } else if (cfg.eyes === 'wide') {
        px(ctx, -7, -9 + by, 4, 4, '#ffffff');
        px(ctx, 3, -9 + by, 4, 4, '#ffffff');
        px(ctx, -6, -8 + by, 2, 2, eyeC);
        px(ctx, 4, -8 + by, 2, 2, eyeC);
      }

      if (cfg.mouth === 'smile') {
        px(ctx, -1, -4 + by, 2, 1, '#8c4b4b');
      } else if (cfg.mouth === 'happy') {
        px(ctx, -2, -4 + by, 4, 2, '#d96c75');
        px(ctx, -1, -4 + by, 2, 1, '#ffb3ba');
      } else if (cfg.mouth === 'cat') {
        px(ctx, -2, -4 + by, 1, 1, '#8c4b4b');
        px(ctx, 0, -4 + by, 1, 1, '#8c4b4b');
        px(ctx, 2, -4 + by, 1, 1, '#8c4b4b');
        px(ctx, -1, -3 + by, 1, 1, '#8c4b4b');
        px(ctx, 1, -3 + by, 1, 1, '#8c4b4b');
      } else if (cfg.mouth === 'surprised') {
        px(ctx, -1, -4 + by, 2, 2, '#8c4b4b');
      } else {
        px(ctx, -2, -4 + by, 4, 1, '#754646');
      }

      if (isSleep) {
        const zOff = Math.floor(frame / 18) % 3;
        ctx.fillStyle = '#5da9e9';
        ctx.font = 'bold 7px monospace';
        ctx.fillText('z', 10, -14 - zOff);
        if (zOff >= 1) ctx.fillText('Z', 14, -19 - zOff);
      }

      /* === LỚP 6: TÓC MÁI & TÓC TRƯỚC (Front Hair) === */
      outlinedBox(ctx, -10, -19 + by, 20, 6, hair, hairOut);
      px(ctx, -7, -18 + by, 14, 2, hairHi);

      if (cfg.frontHair === 'blunt') {
        px(ctx, -9, -13 + by, 18, 3, hair);
        px(ctx, -10, -13 + by, 2, 9, hair);
        px(ctx, 8, -13 + by, 2, 9, hair);
        px(ctx, -11, -13 + by, 1, 8, hairOut);
        px(ctx, 10, -13 + by, 1, 8, hairOut);
      } else if (cfg.frontHair === 'airy') {
        for (let i = -8; i <= 6; i += 4) px(ctx, i, -13 + by, 2, 4, hair);
        px(ctx, -10, -13 + by, 2, 8, hair);
        px(ctx, 8, -13 + by, 2, 8, hair);
      } else if (cfg.frontHair === 'side_swept') {
        px(ctx, -8, -13 + by, 16, 2, hair);
        px(ctx, 1, -11 + by, 8, 4, hair);
        px(ctx, -10, -13 + by, 2, 7, hair);
      } else if (cfg.frontHair === 'parted') {
        px(ctx, -9, -13 + by, 7, 3, hair);
        px(ctx, 2, -13 + by, 7, 3, hair);
        px(ctx, -10, -11 + by, 2, 8, hair);
        px(ctx, 8, -11 + by, 2, 8, hair);
      } else if (cfg.frontHair === 'tomboy') {
        px(ctx, -9, -13 + by, 4, 3, hair);
        px(ctx, -3, -13 + by, 5, 2, hair);
        px(ctx, 4, -13 + by, 5, 3, hair);
      } else if (cfg.frontHair === 'boy_spiky') {
        px(ctx, -9, -13 + by, 3, 4, hair);
        px(ctx, -4, -13 + by, 3, 3, hair);
        px(ctx, 1, -13 + by, 3, 4, hair);
        px(ctx, 6, -13 + by, 3, 3, hair);
      }

      /* === LỚP 7: PHỤ KIỆN ĐẦU + MẶT/CỔ === */
      if (cfg.headAcc === 'hair_bow') {
        outlinedBox(ctx, 5, -16 + by, 6, 4, acc, accOut);
        px(ctx, 7, -15 + by, 2, 2, '#ffffff');
        px(ctx, 6, -12 + by, 1, 2, accShade);
        px(ctx, 9, -12 + by, 1, 2, accShade);
      } else if (cfg.headAcc === 'cat_ears') {
        outlinedBox(ctx, -9, -23 + by, 4, 4, acc, accOut);
        outlinedBox(ctx, 5, -23 + by, 4, 4, acc, accOut);
        px(ctx, -8, -22 + by, 2, 2, '#ffb8c6');
        px(ctx, 6, -22 + by, 2, 2, '#ffb8c6');
      } else if (cfg.headAcc === 'bunny_ears') {
        outlinedBox(ctx, -8, -27 + by, 3, 8, acc, accOut);
        outlinedBox(ctx, 5, -27 + by, 3, 8, acc, accOut);
        px(ctx, -7, -25 + by, 1, 5, '#ffb8c6');
        px(ctx, 6, -25 + by, 1, 5, '#ffb8c6');
      } else if (cfg.headAcc === 'beret') {
        outlinedBox(ctx, -11, -22 + by, 22, 4, acc, accOut);
        px(ctx, -2, -24 + by, 4, 2, accOut);
      } else if (cfg.headAcc === 'headband') {
        px(ctx, -10, -18 + by, 20, 2, acc);
        outlinedBox(ctx, -3, -21 + by, 6, 3, acc, accOut);
      } else if (cfg.headAcc === 'halo') {
        px(ctx, -7, -25 + by, 14, 2, '#ffe853');
        px(ctx, -5, -26 + by, 10, 1, '#fff8bd');
      }

      if (cfg.extraAcc === 'glasses') {
        ctx.strokeStyle = '#2d2733';
        ctx.lineWidth = 1;
        ctx.strokeRect(-8.5, -9.5 + by, 5, 5);
        ctx.strokeRect(2.5, -9.5 + by, 5, 5);
        px(ctx, -3, -7 + by, 6, 1, '#2d2733');
      } else if (cfg.extraAcc === 'sunglasses') {
        px(ctx, -8, -9 + by, 5, 4, '#24202b');
        px(ctx, 3, -9 + by, 5, 4, '#24202b');
        px(ctx, -3, -8 + by, 6, 1, '#24202b');
        px(ctx, -7, -8 + by, 2, 1, '#706b80');
        px(ctx, 4, -8 + by, 2, 1, '#706b80');
      } else if (cfg.extraAcc === 'choker') {
        px(ctx, -3, -1 + by, 6, 2, '#24202b');
        px(ctx, -1, -1 + by, 2, 1, '#ffd438');
      } else if (cfg.extraAcc === 'scarf') {
        outlinedBox(ctx, -7, -1 + by, 14, 3, acc, accOut);
        outlinedBox(ctx, 3, 2 + by, 3, 5, accShade, accOut);
      }

      /* === LỚP 8: HIỆU ỨNG PRO 10K (Aura Particles) === */
      if (cfg.aura !== 'none') {
        const p = frame * 0.06;
        if (cfg.aura === 'sparkles') {
          px(ctx, -16 + Math.sin(p) * 2, -18 + Math.cos(p) * 2, 2, 2, cfg.auraColor);
          px(ctx, 14 + Math.cos(p) * 2, -6 + Math.sin(p) * 2, 2, 2, cfg.auraColor);
          px(ctx, -13 + Math.cos(p + 1) * 2, 6, 2, 2, '#ffffff');
        } else if (cfg.aura === 'petals') {
          px(ctx, -15 + ((frame * 0.35) % 26), -22 + ((frame * 0.5) % 34), 2, 2, '#ffb3c6');
          px(ctx, 14 - ((frame * 0.25) % 24), -16 + ((frame * 0.45) % 32), 2, 2, '#ffd1dc');
        } else if (cfg.aura === 'fireflies') {
          px(ctx, -16 + Math.sin(p * 1.4) * 3, -10 + Math.cos(p * 1.4) * 5, 2, 2, '#d9ff66');
          px(ctx, 14 + Math.cos(p) * 3, -20 + Math.sin(p) * 5, 2, 2, '#fff599');
        } else if (cfg.aura === 'hearts') {
          px(ctx, -15, -20 + Math.sin(p) * 2, 2, 2, '#ff6699');
          px(ctx, 13, -14 + Math.cos(p) * 2, 2, 2, '#ff85ad');
        }
      }

      ctx.restore();
    }
  };

  /* -------------------- 4. GIAO DIỆN XƯỞNG PHỐI SKIN -------------------- */
  class SkinStudioManager {
    constructor() {
      this.config = loadSavedConfig();
      this.state = { pose: 'idle', direction: 'right', frame: 0 };
      this.canvas = null;
      this.ctx = null;
      this.animationId = null;
      this.isSaving = false;
    }

    isProUser() {
      if (window.HanHub && typeof window.HanHub.isPro === 'function') return window.HanHub.isPro();
      const chip = document.getElementById('hanVipChip');
      return !!(chip && !chip.hidden);
    }

    open(initialConfig = null) {
      if (document.getElementById('skin-studio-modal')) return;
      this.config = initialConfig ? Object.assign(defaultConfig(), initialConfig) : loadSavedConfig();

      const modal = document.createElement('div');
      modal.id = 'skin-studio-modal';
      modal.innerHTML = `
        <div class="studio-container">
          <div class="studio-header">
            <div class="studio-title-box">
              <span class="studio-badge">Pony Town Studio</span>
              <span class="studio-title-text">XƯỞNG PHỐI SKIN — HÂN ACADEMY</span>
            </div>
            <button type="button" class="studio-close-btn" id="studio-close" aria-label="Đóng">✕</button>
          </div>

          <div class="studio-body">
            <div class="studio-left-panel">
              <div class="preview-canvas-box">
                <canvas id="skin-studio-canvas" width="64" height="64"></canvas>
              </div>

              <div class="pose-card">
                <div class="pose-title">Tư thế &amp; Hành động</div>
                <div class="pose-grid">
                  <button type="button" class="pose-btn on" data-pose="idle">Đứng</button>
                  <button type="button" class="pose-btn" data-pose="walk">Đi bộ</button>
                  <button type="button" class="pose-btn" data-pose="sit">Ngồi</button>
                  <button type="button" class="pose-btn" data-pose="sleep">Ngủ</button>
                  <button type="button" class="pose-btn" data-pose="wave">Vẫy tay</button>
                  <button type="button" class="pose-btn" data-pose="read">Đọc sách</button>
                  <button type="button" class="pose-btn" data-pose="heart">Thả tim</button>
                </div>
              </div>

              <div class="preview-tools-row">
                <button type="button" class="tool-btn" id="btn-flip">Lật trái/phải ↔</button>
                <button type="button" class="tool-btn btn-random" id="btn-random">Ngẫu nhiên 🎲</button>
              </div>

              <div class="studio-status-msg" id="studio-status" role="status" aria-live="polite"></div>
            </div>

            <div class="studio-right-panel">
              <div class="studio-tabs-bar" id="studio-tabs">
                <div class="studio-tab on" data-tab="body">Thân</div>
                <div class="studio-tab" data-tab="hair">Tóc</div>
                <div class="studio-tab" data-tab="face">Mắt &amp; Mặt</div>
                <div class="studio-tab" data-tab="outfit">Đồ</div>
                <div class="studio-tab" data-tab="accessories">Phụ kiện</div>
                <div class="studio-tab" data-tab="aura">Hiệu ứng</div>
              </div>
              <div class="studio-content-pane" id="studio-content"></div>
            </div>
          </div>

          <div class="studio-footer">
            <button type="button" class="studio-cancel-btn" id="studio-cancel">Đóng</button>
            <button type="button" class="studio-save-btn" id="studio-save">Lưu &amp; Mặc Skin ✨</button>
          </div>
        </div>
      `;

      document.body.appendChild(modal);
      this.canvas = document.getElementById('skin-studio-canvas');
      this.ctx = this.canvas.getContext('2d');

      this.bindEvents();
      this.switchTab('body');
      this.startLoop();
    }

    setStatus(text, kind = '') {
      const el = document.getElementById('studio-status');
      if (!el) return;
      el.textContent = text;
      el.dataset.kind = kind;
    }

    bindEvents() {
      document.getElementById('studio-close').addEventListener('click', () => this.close());
      document.getElementById('studio-cancel').addEventListener('click', () => this.close());

      document.querySelectorAll('.pose-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          document.querySelectorAll('.pose-btn').forEach(b => b.classList.remove('on'));
          btn.classList.add('on');
          this.state.pose = btn.dataset.pose;
        });
      });

      document.getElementById('btn-flip').addEventListener('click', () => {
        this.state.direction = this.state.direction === 'right' ? 'left' : 'right';
      });

      document.getElementById('btn-random').addEventListener('click', () => this.randomize());

      document.getElementById('studio-tabs').addEventListener('click', (e) => {
        const tab = e.target.closest('.studio-tab');
        if (!tab) return;
        document.querySelectorAll('.studio-tab').forEach(t => t.classList.remove('on'));
        tab.classList.add('on');
        this.switchTab(tab.dataset.tab);
      });

      document.getElementById('studio-save').addEventListener('click', () => this.save());
    }

    switchTab(tabId) {
      const pane = document.getElementById('studio-content');
      pane.innerHTML = '';

      if (tabId === 'body') {
        this.renderGroup(pane, 'Tông màu da', ASSETS.body, 'skinColor', 'body');
        this.renderColorPicker(pane, 'Màu da tự do', 'skinColor', PALETTES.skin);
      } else if (tabId === 'hair') {
        this.renderGroup(pane, 'Tóc mái (Tóc trước)', ASSETS.frontHair, 'frontHair');
        this.renderGroup(pane, 'Tóc sau', ASSETS.backHair, 'backHair');
        this.renderColorPicker(pane, 'Màu tóc', 'hairColor', PALETTES.hair);
      } else if (tabId === 'face') {
        this.renderGroup(pane, 'Kiểu mắt', ASSETS.eyes, 'eyes');
        this.renderColorPicker(pane, 'Màu mắt', 'eyesColor', PALETTES.eyes);
        this.renderGroup(pane, 'Kiểu miệng', ASSETS.mouth, 'mouth');
        this.renderGroup(pane, 'Má hồng & Chi tiết', ASSETS.blush, 'blush');
      } else if (tabId === 'outfit') {
        this.renderGroup(pane, '9 Phong cách trang phục', ASSETS.outfit, 'outfit');
        this.renderColorPicker(pane, 'Màu áo chính', 'outfitColor', PALETTES.outfit);
        this.renderColorPicker(pane, 'Màu phụ / Nơ', 'outfitSecondaryColor', PALETTES.outfitSecondary);
        this.renderGroup(pane, 'Giày & Tất', ASSETS.footwear, 'footwear');
        this.renderColorPicker(pane, 'Màu giày', 'footwearColor', PALETTES.footwear);
      } else if (tabId === 'accessories') {
        this.renderGroup(pane, 'Phụ kiện đầu & tóc', ASSETS.headAcc, 'headAcc');
        this.renderGroup(pane, 'Kính · Cổ · Balo', ASSETS.extraAcc, 'extraAcc');
        this.renderColorPicker(pane, 'Màu phụ kiện', 'accessoriesColor', PALETTES.accessories);
      } else if (tabId === 'aura') {
        this.renderGroup(pane, 'Hiệu ứng Pro 10k', ASSETS.aura, 'aura');
        this.renderColorPicker(pane, 'Màu hiệu ứng', 'auraColor', PALETTES.aura);
      }
    }

    renderGroup(container, title, items, configKey, type = null) {
      const group = document.createElement('div');
      group.className = 'section-group';
      group.innerHTML = `<div class="section-title">${title}</div>`;

      const grid = document.createElement('div');
      grid.className = 'patterns-grid';

      items.forEach(item => {
        const card = document.createElement('div');
        const isActive = (type === 'body')
          ? (this.config.skinColor === item.color)
          : (this.config[configKey] === item.id);
        card.className = `pattern-card ${isActive ? 'on' : ''}`;

        const thumb = document.createElement('canvas');
        thumb.className = 'pattern-thumb';
        thumb.width = 48;
        thumb.height = 48;
        const tCtx = thumb.getContext('2d');
        tCtx.imageSmoothingEnabled = false;

        const previewCfg = Object.assign({}, this.config);
        if (type === 'body') previewCfg.skinColor = item.color;
        else previewCfg[configKey] = item.id;
        window.HanSkinRenderer.draw(tCtx, 24, 28, previewCfg, { frame: 0, pose: 'idle' });

        card.appendChild(thumb);
        const lbl = document.createElement('div');
        lbl.className = 'pattern-label';
        lbl.textContent = item.name;
        card.appendChild(lbl);

        card.addEventListener('click', () => {
          group.querySelectorAll('.pattern-card').forEach(c => c.classList.remove('on'));
          card.classList.add('on');
          if (type === 'body') this.config.skinColor = item.color;
          else this.config[configKey] = item.id;
        });

        grid.appendChild(card);
      });

      group.appendChild(grid);
      container.appendChild(group);
    }

    renderColorPicker(container, labelText, configKey, palette) {
      const panel = document.createElement('div');
      panel.className = 'color-panel';
      const row = document.createElement('div');
      row.className = 'color-row';
      row.innerHTML = `<div class="color-header">${labelText}</div>`;

      const swatches = document.createElement('div');
      swatches.className = 'swatches-box';

      const customPicker = document.createElement('input');
      customPicker.type = 'color';
      customPicker.className = 'picker-input';
      customPicker.value = this.config[configKey] || '#ffffff';

      palette.forEach(color => {
        const s = document.createElement('div');
        s.className = `swatch-item ${this.config[configKey] === color ? 'on' : ''}`;
        s.style.backgroundColor = color;
        s.addEventListener('click', () => {
          swatches.querySelectorAll('.swatch-item').forEach(x => x.classList.remove('on'));
          s.classList.add('on');
          this.config[configKey] = color;
          customPicker.value = color;
        });
        swatches.appendChild(s);
      });

      customPicker.addEventListener('input', (e) => {
        this.config[configKey] = e.target.value;
        swatches.querySelectorAll('.swatch-item').forEach(x => x.classList.remove('on'));
      });

      const pickerBox = document.createElement('div');
      pickerBox.className = 'custom-picker-box';
      pickerBox.appendChild(customPicker);

      row.appendChild(swatches);
      row.appendChild(pickerBox);
      panel.appendChild(row);
      container.appendChild(panel);
    }

    randomize() {
      const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
      this.config.skinColor = pick(ASSETS.body).color;
      this.config.backHair = pick(ASSETS.backHair).id;
      this.config.frontHair = pick(ASSETS.frontHair).id;
      this.config.hairColor = pick(PALETTES.hair);
      this.config.eyes = pick(ASSETS.eyes).id;
      this.config.eyesColor = pick(PALETTES.eyes);
      this.config.mouth = pick(ASSETS.mouth).id;
      this.config.blush = pick(ASSETS.blush).id;
      this.config.outfit = pick(ASSETS.outfit).id;
      this.config.outfitColor = pick(PALETTES.outfit);
      this.config.outfitSecondaryColor = pick(PALETTES.outfitSecondary);
      this.config.footwear = pick(ASSETS.footwear).id;
      this.config.footwearColor = pick(PALETTES.footwear);
      this.config.headAcc = pick(ASSETS.headAcc).id;
      this.config.extraAcc = pick(ASSETS.extraAcc).id;
      this.config.accessoriesColor = pick(PALETTES.accessories);
      this.config.aura = this.isProUser() ? pick(ASSETS.aura).id : 'none';
      this.config.auraColor = pick(PALETTES.aura);

      const activeTab = document.querySelector('.studio-tab.on');
      if (activeTab) this.switchTab(activeTab.dataset.tab);
    }

    startLoop() {
      const tick = () => {
        this.state.frame++;
        this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
        window.HanSkinRenderer.draw(this.ctx, 32, 36, this.config, this.state);
        this.animationId = requestAnimationFrame(tick);
      };
      tick();
    }

    async save() {
      if (this.isSaving) return;

      if (this.config.aura !== 'none' && !this.isProUser()) {
        this.setStatus('🔒 Hiệu ứng Aura dành cho gói Pro 10k.', 'error');
        if (window.HanHub && typeof window.HanHub.openProPopup === 'function') {
          window.HanHub.openProPopup();
        }
        return;
      }

      this.isSaving = true;
      const saveBtn = document.getElementById('studio-save');
      saveBtn.disabled = true;
      saveBtn.textContent = 'Đang lưu... ⏳';

      try {
        saveLocalConfig(this.config);

        this.setStatus('Đang xuất ảnh nhân vật…');
        const expCanvas = document.createElement('canvas');
        expCanvas.width = 128;
        expCanvas.height = 128;
        const eCtx = expCanvas.getContext('2d');
        eCtx.imageSmoothingEnabled = false;
        eCtx.scale(2, 2);
        window.HanSkinRenderer.draw(eCtx, 32, 36, this.config, { frame: 0, pose: 'idle', direction: 'right' });

        const blob = await new Promise((res, rej) =>
          expCanvas.toBlob(b => (b ? res(b) : rej(new Error('Không xuất được PNG'))), 'image/png')
        );

        this.setStatus('Đang tải ảnh lên Cloudinary…');
        const fd = new FormData();
        fd.append('file', blob, 'han_skin.png');
        fd.append('upload_preset', CLOUD_PRESET);

        const cloudRes = await fetch(CLOUD_UPLOAD_URL, { method: 'POST', body: fd });
        const cloudData = await cloudRes.json();
        if (!cloudRes.ok || !cloudData.secure_url) {
          throw new Error((cloudData.error && cloudData.error.message) || 'Upload Cloudinary thất bại');
        }

        const skinUrl = cloudData.secure_url;
        const renderUrl = typeof window.hanSkinRender === 'function' ? window.hanSkinRender(skinUrl) : skinUrl;

        const token = localStorage.getItem(TOKEN_KEY) || '';
        if (token && typeof window.apiUrl === 'function') {
          this.setStatus('Đang đồng bộ lên tài khoản…');
          const res = await fetch(window.apiUrl('/api/skin/save'), {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: 'Bearer ' + token
            },
            body: JSON.stringify({
              slot: 0,
              name: '',
              skin_url: skinUrl,
              skin_public_id: cloudData.public_id || '',
              skin_config: this.config,
              is_circle: false,
              aura: this.config.aura || 'none'
            })
          });
          if (!res.ok) {
            console.warn('[SkinStudio] /api/skin/save trả mã:', res.status);
          }
        }

        if (window.supabase && window.supabase.auth) {
          const { data: { user } } = await window.supabase.auth.getUser();
          if (user) {
            await window.supabase.from('user_skins').upsert({
              user_id: user.id,
              skin_config: this.config,
              skin_url: skinUrl,
              updated_at: new Date().toISOString()
            });
          }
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

        this.setStatus('✅ Đã lưu & mặc skin thành công!', 'ok');
        setTimeout(() => this.close(), 550);
      } catch (err) {
        console.error('[SkinStudio] Lỗi lưu skin:', err);
        this.setStatus('Lỗi lưu skin: ' + (err.message || 'thử lại sau'), 'error');
      } finally {
        this.isSaving = false;
        saveBtn.disabled = false;
        saveBtn.textContent = 'Lưu & Mặc Skin ✨';
      }
    }

    close() {
      if (this.animationId) cancelAnimationFrame(this.animationId);
      const modal = document.getElementById('skin-studio-modal');
      if (modal) modal.remove();
    }
  }

  window.HanSkinStudio = {
    open: function (initialConfig = null) {
      const studio = new SkinStudioManager();
      studio.open(initialConfig);
      return studio;
    },
    getConfig: loadSavedConfig
  };

  // Đè hàm mở Xưởng cũ và chặn sự kiện click ở pha capture
  function hijackOldStudio() {
    if (window.HanHub && typeof window.HanHub.openStudio === 'function' && !window.HanHub.__skinV2) {
      window.HanHub.openStudio = function () {
        if (typeof window.HanHub.hide === 'function') window.HanHub.hide();
        window.HanSkinStudio.open();
      };
      window.HanHub.__skinV2 = true;
    }
  }

  document.addEventListener('click', (e) => {
    const t = e.target.closest && e.target.closest('[data-shell-view="skin"], [data-hub-go="studio"]');
    if (!t) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (window.HanHub && typeof window.HanHub.hide === 'function') window.HanHub.hide();
    window.HanSkinStudio.open();
  }, true);

  // Bấm sang tab khác trên thanh điều hướng thì đóng Xưởng Skin và Luxury (pha capture)
  document.addEventListener('click', (e) => {
    const tab = e.target.closest && e.target.closest('#shellNav .shell-tab');
    if (!tab || tab.matches('[data-shell-view="skin"]')) return;
    // Bấm hộ nút ✕ để chạy đúng close() của từng modal (dừng cả vòng lặp hoạt ảnh)
    ['lux-close', 'studio-close'].forEach((id) => {
      const btn = document.getElementById(id);
      if (btn) btn.click();
    });
  }, true);

  document.addEventListener('DOMContentLoaded', () => {
    hijackOldStudio();
    setTimeout(hijackOldStudio, 600);
  });
})();