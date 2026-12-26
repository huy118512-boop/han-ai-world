(() => {
  'use strict';
  if (window.GardenRender) return;

  const core = window.GardenCore;
  const spriteCache = new Map();
  let bgCache = null;
  let bgCacheKey = '';

  const pointer = { nx: 0.5, ny: 0.5 };
  const smoothPtr = { nx: 0.5, ny: 0.5 };
  const dog = { nx: 0.72, ny: 0.85 };

  const stars = Array.from({ length: 68 }, (_, i) => ({
    x: ((i * 73) % 1000) / 1000, y: ((i * 197) % 440) / 1000, r: 0.7 + (i % 3) * 0.55, ph: i * 0.7
  }));
  const clouds = Array.from({ length: 6 }, (_, i) => ({
    x: i * 0.21, y: 0.11 + (i % 3) * 0.065, s: 0.75 + (i % 3) * 0.28, spd: 0.005 + (i % 3) * 0.003
  }));
  const butterflies = Array.from({ length: 8 }, (_, i) => ({
    x: 0.12 + i * 0.11, y: 0.56 + (i % 3) * 0.055, ph: i * 1.1, col: i % 2 ? '#fde047' : '#f9a8d4'
  }));
  const fireflies = Array.from({ length: 22 }, (_, i) => ({
    x: ((i * 137) % 960) / 1000, y: 0.45 + ((i * 89) % 440) / 1000, ph: i * 0.9
  }));
  const petals = Array.from({ length: 20 }, (_, i) => ({
    x: ((i * 91) % 1000) / 1000, y: ((i * 67) % 1000) / 1000, ph: i * 0.8, depth: 0.6 + (i % 3) * 0.35
  }));

  function seededRand(seed) {
    let s = seed >>> 0;
    return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  }

  function tierLevel() {
    const id = core.state.graphicsTier || 'ultra25d';
    if (id === 'low2d') return 0;
    if (id === 'std2d') return 1;
    if (id === 'nice25d') return 2;
    return 3; // ultra25d
  }

  /* ==================== 10 HỌ HOA VẼ RIÊNG SẮC NÉT ==================== */
  function drawFlowerFamily(g, cx, cy, r, fam, colors, rand, lvl) {
    const [cDark, cMain, cLight] = colors;
    if (fam === 'rose_spiral') {
      // 3 vòng cánh xoắn ốc lồng nhau có viền sáng
      for (let ring = 0; ring < 3; ring++) {
        const cnt = 7 - ring;
        const rr = r * (1.05 - ring * 0.26);
        for (let i = 0; i < cnt; i++) {
          const a = (i / cnt) * Math.PI * 2 + ring * 0.55;
          const px = cx + Math.cos(a) * rr * 0.36;
          const py = cy + Math.sin(a) * rr * 0.36;
          g.fillStyle = ring === 0 ? cLight : (ring === 1 ? cMain : cDark);
          g.beginPath(); g.arc(px, py, rr * 0.48, 0, Math.PI * 2); g.fill();
          if (lvl >= 2) { g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 0.65; g.stroke(); }
        }
      }
      g.fillStyle = cDark; g.beginPath(); g.arc(cx, cy, r * 0.16, 0, Math.PI * 2); g.fill();
    } else if (fam === 'sun_ray') {
      // 18 cánh tia dài + nhụy hạt chấm nổi
      for (let i = 0; i < 18; i++) {
        const a = (i / 18) * Math.PI * 2;
        g.fillStyle = i % 2 === 0 ? cMain : cLight;
        g.beginPath(); g.ellipse(cx + Math.cos(a) * r * 0.78, cy + Math.sin(a) * r * 0.78, r * 0.52, r * 0.16, a, 0, Math.PI * 2); g.fill();
      }
      g.fillStyle = '#451a03'; g.beginPath(); g.arc(cx, cy, r * 0.44, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#92400e';
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2;
        g.beginPath(); g.arc(cx + Math.cos(a) * r * 0.22, cy + Math.sin(a) * r * 0.22, 1.3, 0, Math.PI * 2); g.fill();
      }
    } else if (fam === 'lotus_water') {
      // Lá sen tròn có gân + 2 tầng cánh nhọn ôm đài nhụy vàng
      g.fillStyle = '#0f766e'; g.beginPath(); g.ellipse(cx, cy + r * 0.68, r * 1.45, r * 0.46, 0, 0, Math.PI * 2); g.fill();
      g.strokeStyle = '#5eead4'; g.lineWidth = 0.7;
      g.beginPath(); g.moveTo(cx - r * 0.9, cy + r * 0.68); g.lineTo(cx + r * 0.9, cy + r * 0.68); g.stroke();
      for (let i = -3; i <= 3; i++) {
        const a = -Math.PI / 2 + i * 0.34;
        g.fillStyle = Math.abs(i) % 2 === 0 ? cMain : cLight;
        g.beginPath(); g.ellipse(cx + Math.cos(a) * r * 0.48, cy + Math.sin(a) * r * 0.38, r * 0.28, r * 0.64, a + Math.PI / 2, 0, Math.PI * 2); g.fill();
      }
      g.fillStyle = '#fde047'; g.beginPath(); g.arc(cx, cy, r * 0.25, 0, Math.PI * 2); g.fill();
    } else if (fam === 'lavender_spike') {
      // 3 cành bông thẳng xếp dày nụ nhỏ
      for (const ox of [-r * 0.55, 0, r * 0.55]) {
        const hMul = ox === 0 ? 1.15 : 0.85;
        for (let k = 0; k < 7; k++) {
          g.fillStyle = k % 2 === 0 ? cMain : cLight;
          g.beginPath(); g.arc(cx + ox + (k % 2 ? 2.5 : -2.5), cy + r * 0.6 - k * (r * 0.25 * hMul), r * 0.22, 0, Math.PI * 2); g.fill();
        }
      }
    } else if (fam === 'lily_bell') {
      // 6 cánh loa kèn nhọn có đốm + 3 sợi nhụy vươn dài
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 - Math.PI / 2;
        g.fillStyle = i % 2 === 0 ? cLight : cMain;
        g.beginPath();
        g.moveTo(cx, cy);
        g.quadraticCurveTo(cx + Math.cos(a - 0.28) * r * 0.75, cy + Math.sin(a - 0.28) * r * 0.75, cx + Math.cos(a) * r * 1.15, cy + Math.sin(a) * r * 1.15);
        g.quadraticCurveTo(cx + Math.cos(a + 0.28) * r * 0.75, cy + Math.sin(a + 0.28) * r * 0.75, cx, cy);
        g.fill();
      }
      g.strokeStyle = '#fde047'; g.lineWidth = 1;
      for (let s = -1; s <= 1; s++) {
        g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + s * 6, cy - r * 0.55); g.stroke();
        g.fillStyle = '#ea580c'; g.beginPath(); g.arc(cx + s * 6, cy - r * 0.55, 1.8, 0, Math.PI * 2); g.fill();
      }
    } else if (fam === 'five_petal') {
      // 5 cánh hình trái tim đối xứng + tâm màu nổi
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
        const px = cx + Math.cos(a) * r * 0.58, py = cy + Math.sin(a) * r * 0.58;
        g.fillStyle = cMain;
        g.beginPath(); g.arc(px, py, r * 0.44, 0, Math.PI * 2); g.fill();
        g.fillStyle = cLight;
        g.beginPath(); g.arc(px - Math.cos(a) * 2, py - Math.sin(a) * 2, r * 0.22, 0, Math.PI * 2); g.fill();
      }
      g.fillStyle = '#fef08a'; g.beginPath(); g.arc(cx, cy, r * 0.24, 0, Math.PI * 2); g.fill();
    } else if (fam === 'hydrangea_ball') {
      // Bó cầu tròn 20 bông nhỏ 4 cánh
      for (let i = 0; i < 20; i++) {
        const a = rand() * Math.PI * 2, d = Math.sqrt(rand()) * r * 0.85;
        g.fillStyle = i % 3 === 0 ? cDark : (i % 3 === 1 ? cMain : cLight);
        g.beginPath(); g.arc(cx + Math.cos(a) * d, cy + Math.sin(a) * d, r * 0.30, 0, Math.PI * 2); g.fill();
      }
    } else if (fam === 'orchid_arch') {
      // Hoa Lan: 3 đài sau + 2 cánh rộng hai bên + môi hoa chấm nổi
      for (let i = 0; i < 3; i++) {
        const a = -Math.PI / 2 + i * ((Math.PI * 2) / 3);
        g.fillStyle = cDark;
        g.beginPath(); g.ellipse(cx + Math.cos(a) * r * 0.6, cy + Math.sin(a) * r * 0.6, r * 0.24, r * 0.56, a + Math.PI / 2, 0, Math.PI * 2); g.fill();
      }
      for (const side of [-1, 1]) {
        g.fillStyle = cLight;
        g.beginPath(); g.ellipse(cx + side * r * 0.56, cy - r * 0.08, r * 0.52, r * 0.36, side * 0.2, 0, Math.PI * 2); g.fill();
      }
      g.fillStyle = '#fde047'; g.beginPath(); g.ellipse(cx, cy + r * 0.22, r * 0.26, r * 0.32, 0, 0, Math.PI * 2); g.fill();
    } else if (fam === 'meadow_mix') {
      // Khóm hoa đồng nội 4 bông nhỏ nghiêng ngả tự nhiên
      const pts = [[-r * 0.7, 4], [0, -5], [r * 0.75, 2], [-r * 0.25, -10]];
      pts.forEach(([ox, oy], idx) => {
        const rr = r * 0.42;
        for (let p = 0; p < 5; p++) {
          const a = (p / 5) * Math.PI * 2;
          g.fillStyle = idx % 2 ? cMain : cLight;
          g.beginPath(); g.arc(cx + ox + Math.cos(a) * rr * 0.65, cy + oy + Math.sin(a) * rr * 0.65, rr * 0.45, 0, Math.PI * 2); g.fill();
        }
        g.fillStyle = '#fef08a'; g.beginPath(); g.arc(cx + ox, cy + oy, rr * 0.35, 0, Math.PI * 2); g.fill();
      });
    } else {
      // night_lantern: Hoa dạ quang phát sáng hào quang radialGradient
      if (lvl >= 1) {
        const gr = g.createRadialGradient(cx, cy, 1, cx, cy, r * 1.9);
        gr.addColorStop(0, 'rgba(125,211,252,0.82)'); gr.addColorStop(1, 'rgba(125,211,252,0)');
        g.fillStyle = gr; g.beginPath(); g.arc(cx, cy, r * 1.9, 0, Math.PI * 2); g.fill();
      }
      g.fillStyle = cLight; g.beginPath(); g.ellipse(cx, cy, r * 0.52, r * 0.78, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#fff'; g.beginPath(); g.arc(cx, cy - r * 0.1, r * 0.24, 0, Math.PI * 2); g.fill();
      g.strokeStyle = cMain; g.lineWidth = 1.1; g.stroke();
    }
  }

  /* ==================== 10 HỌ CÂY VẼ RIÊNG SẮC NÉT ==================== */
  function drawMapleLeaf(g, x, y, r, col) {
    g.fillStyle = col;
    g.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
      const rad = i % 2 === 0 ? r : r * 0.44;
      const px = x + Math.cos(a) * rad, py = y + Math.sin(a) * rad;
      if (i === 0) g.moveTo(px, py); else g.lineTo(px, py);
    }
    g.closePath(); g.fill();
  }

  function drawTreeFamily(g, cx, baseY, stage, sp, rand, lvl) {
    const [cDark, cMain, cLight] = sp.colors;
    const h = 34 + stage * 19;
    const fam = sp.family;

    if (fam === 'bonsai_pot') {
      // Chậu gốm 2.5D có viền miệng + thân xoắn gấp khúc + tán đĩa mây
      g.fillStyle = '#7c2d12'; g.fillRect(cx - 24, baseY - 14, 48, 15);
      g.fillStyle = '#b45309'; g.fillRect(cx - 27, baseY - 17, 54, 5);
      g.strokeStyle = '#fde047'; g.lineWidth = 0.9; g.strokeRect(cx - 24, baseY - 14, 48, 15);
      const py = baseY - 16;
      g.strokeStyle = sp.trunk || '#43302b'; g.lineWidth = 5 + stage * 1.4; g.lineCap = 'round';
      g.beginPath();
      g.moveTo(cx, py);
      g.bezierCurveTo(cx - 26, py - h * 0.3, cx + 24, py - h * 0.55, cx - 6, py - h * 0.85);
      g.stroke();
      if (stage >= 2) {
        const pads = [[cx - 24, py - h * 0.48, 22], [cx + 22, py - h * 0.62, 20], [cx - 4, py - h * 0.88, 26]];
        pads.forEach(([px, ppy, pr]) => {
          g.fillStyle = cDark; g.beginPath(); g.ellipse(px, ppy + 3, pr, pr * 0.44, 0, 0, Math.PI * 2); g.fill();
          g.fillStyle = cMain; g.beginPath(); g.ellipse(px, ppy, pr * 0.92, pr * 0.38, 0, 0, Math.PI * 2); g.fill();
          g.fillStyle = cLight; g.beginPath(); g.ellipse(px - 3, ppy - 3, pr * 0.58, pr * 0.24, 0, 0, Math.PI * 2); g.fill();
        });
      }
      return;
    }

    if (fam === 'bamboo_node') {
      // 3 thân tre đốt song song + lá nhọn hình nan quạt
      for (const ox of [-11, 0, 11]) {
        const bh = h * (ox === 0 ? 1.06 : 0.88);
        g.strokeStyle = '#15803d'; g.lineWidth = 5.2; g.lineCap = 'round';
        g.beginPath(); g.moveTo(cx + ox, baseY); g.lineTo(cx + ox * 1.18, baseY - bh); g.stroke();
        g.strokeStyle = '#bbf7d0'; g.lineWidth = 1.3;
        for (let y = baseY - 14; y > baseY - bh; y -= 15) {
          g.beginPath(); g.moveTo(cx + ox - 3.2, y); g.lineTo(cx + ox + 3.2, y); g.stroke();
        }
      }
      if (stage >= 2) {
        for (let i = 0; i < 10 + stage * 3; i++) {
          const lx = cx + (rand() - 0.5) * 38, ly = baseY - h * (0.50 + rand() * 0.50);
          g.fillStyle = i % 2 ? cMain : cLight;
          g.beginPath(); g.ellipse(lx, ly, 13, 2.8, (rand() - 0.5) * 1.3, 0, Math.PI * 2); g.fill();
        }
      }
      return;
    }

    // Rễ bạnh nổi cho Cổ Thụ
    if (fam === 'ancient_oak') {
      g.strokeStyle = sp.trunk || '#3b281c'; g.lineWidth = 4.5 + stage; g.lineCap = 'round';
      g.beginPath(); g.moveTo(cx - 20, baseY + 2); g.quadraticCurveTo(cx - 8, baseY - 10, cx, baseY - 18); g.stroke();
      g.beginPath(); g.moveTo(cx + 20, baseY + 2); g.quadraticCurveTo(cx + 8, baseY - 10, cx, baseY - 18); g.stroke();
    }

    // Thân cây Bezier có highlight nắng
    g.strokeStyle = sp.trunk || '#5c4033';
    g.lineWidth = (fam === 'ancient_oak' ? 8 : 4.2) + stage * 2.1;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(cx, baseY);
    g.bezierCurveTo(cx - 11, baseY - h * 0.35, cx + 10, baseY - h * 0.7, cx, baseY - h);
    g.stroke();
    if (lvl >= 1) {
      g.strokeStyle = 'rgba(255,255,255,0.20)'; g.lineWidth = 1.6;
      g.beginPath();
      g.moveTo(cx + 2, baseY - 4);
      g.bezierCurveTo(cx - 8, baseY - h * 0.35, cx + 11, baseY - h * 0.7, cx + 1, baseY - h + 4);
      g.stroke();
    }

    if (stage < 2) return;

    if (fam === 'pine_tier') {
      const tiers = 2 + stage;
      for (let t = 0; t < tiers; t++) {
        const ty = baseY - h * 0.32 - t * (h * 0.16);
        const tw = (28 + stage * 5) * (1 - t / (tiers + 1.15));
        g.fillStyle = t % 2 === 0 ? cDark : cMain;
        g.beginPath(); g.moveTo(cx, ty - 28); g.lineTo(cx - tw, ty + 6); g.lineTo(cx + tw, ty + 6); g.closePath(); g.fill();
        if (lvl >= 2) {
          g.fillStyle = 'rgba(255,255,255,0.22)';
          g.beginPath(); g.moveTo(cx, ty - 28); g.lineTo(cx - tw * 0.4, ty - 8); g.lineTo(cx + tw * 0.4, ty - 8); g.closePath(); g.fill();
        }
      }
    } else if (fam === 'palm_sea') {
      // Khứa ngấn trên thân dừa + 8 tàu lá cong rũ + chùm dừa
      for (let i = 0; i < 8; i++) {
        const a = -Math.PI + (i / 7) * Math.PI;
        g.strokeStyle = i % 2 ? cMain : cDark; g.lineWidth = 5.5;
        g.beginPath(); g.moveTo(cx, baseY - h);
        g.quadraticCurveTo(cx + Math.cos(a) * 26, baseY - h - 16, cx + Math.cos(a) * 46, baseY - h + 12);
        g.stroke();
      }
      if (stage >= 4) {
        g.fillStyle = '#65a30d';
        g.beginPath(); g.arc(cx - 5, baseY - h + 6, 4.5, 0, Math.PI * 2); g.arc(cx + 5, baseY - h + 7, 4.5, 0, Math.PI * 2); g.fill();
      }
    } else if (fam === 'cascade_vine') {
      // Vòm lá đỉnh + 11 dải dây hoa rủ thuôn nhọn
      g.fillStyle = cDark; g.beginPath(); g.ellipse(cx, baseY - h - 4, 34 + stage * 3, 14, 0, 0, Math.PI * 2); g.fill();
      for (let i = 0; i < 11; i++) {
        const vx = cx - 35 + i * 7, vy = baseY - h - 4 + Math.abs(i - 5) * 2;
        const len = 24 + stage * 8.5 - Math.abs(i - 5) * 3;
        g.strokeStyle = i % 2 ? cMain : cLight; g.lineWidth = 4.2;
        g.beginPath(); g.moveTo(vx, vy); g.lineTo(vx + Math.sin(i) * 4, vy + len); g.stroke();
      }
    } else if (fam === 'maple_star') {
      // Lá phong xẻ 5 cánh sắc nét
      const cnt = 14 + stage * 5;
      const spread = 18 + stage * 8.5;
      for (let i = 0; i < cnt; i++) {
        const a = rand() * Math.PI * 2, d = Math.sqrt(rand()) * spread;
        const px = cx + Math.cos(a) * d, py = baseY - h * 0.88 + Math.sin(a) * d * 0.64;
        drawMapleLeaf(g, px, py, 8 + rand() * 5, sp.colors[i % 3]);
      }
    } else {
      // blossom_spread, ancient_oak, fruit_crown, astral_glow — mỗi họ có chi tiết đặc trưng riêng
      const puffCount = (fam === 'ancient_oak' ? 9 : 6) + stage * 3;
      const spread = (fam === 'ancient_oak' ? 25 : 17) + stage * 8.5;
      const layers = lvl === 0 ? 1 : 3;
      for (let pass = 0; pass < layers; pass++) {
        for (let i = 0; i < puffCount; i++) {
          const ang = (i / puffCount) * Math.PI * 2 + pass * 0.42;
          const dist = (0.18 + rand() * 0.82) * spread;
          const px = cx + Math.cos(ang) * dist;
          const py = (baseY - h * 0.88) + Math.sin(ang) * dist * 0.60 - pass * 4.5;
          const pr = (9 + rand() * 10) * (0.55 + stage * 0.12);
          g.fillStyle = sp.colors[pass] || cMain;
          g.beginPath(); g.arc(px, py, pr, 0, Math.PI * 2); g.fill();

          if (fam === 'blossom_spread' && pass === layers - 1 && stage >= 4 && i % 2 === 0) {
            g.fillStyle = '#fff1f2'; g.beginPath(); g.arc(px, py, 2.3, 0, Math.PI * 2); g.fill();
          }
          if (fam === 'fruit_crown' && pass === layers - 1 && stage >= 4 && i % 3 === 0) {
            g.fillStyle = '#ef4444'; g.beginPath(); g.arc(px, py + 4, 4.4, 0, Math.PI * 2); g.fill();
            g.fillStyle = '#fff'; g.beginPath(); g.arc(px - 1.3, py + 2.6, 1.3, 0, Math.PI * 2); g.fill();
          }
          if (fam === 'astral_glow' && pass === layers - 1 && i % 3 === 0) {
            if (lvl >= 1) {
              const gr = g.createRadialGradient(px, py, 1, px, py, 16);
              gr.addColorStop(0, 'rgba(103,232,249,0.85)'); gr.addColorStop(1, 'rgba(103,232,249,0)');
              g.fillStyle = gr; g.beginPath(); g.arc(px, py, 16, 0, Math.PI * 2); g.fill();
            }
            g.fillStyle = '#e0f2fe'; g.beginPath(); g.arc(px, py + 5, 3.2, 0, Math.PI * 2); g.fill();
          }
        }
      }
      if (fam === 'ancient_oak' && stage >= 4) {
        // Hốc cây cổ thụ + dây rêu rủ nhẹ
        g.fillStyle = '#1c1917'; g.beginPath(); g.ellipse(cx, baseY - h * 0.42, 4, 6.5, 0, 0, Math.PI * 2); g.fill();
      }
    }
  }

  function buildPlantSprite(speciesId, stage) {
    const lvl = tierLevel();
    const key = speciesId + '_s' + stage + '_q' + (lvl === 0 ? 0 : 1);
    if (spriteCache.has(key)) return spriteCache.get(key);

    const sp = core.getSpecies(speciesId);
    const size = 180;
    const cv = document.createElement('canvas');
    cv.width = size * 2; cv.height = size * 2;
    const g = cv.getContext('2d');
    g.scale(2, 2);

    const rand = seededRand(sp.seed + stage * 997);
    const cx = size * 0.5, baseY = size - 16;

    // 2D Dỏm tắt bóng đổ; từ 2D Chuẩn trở lên bật bóng radialGradient
    if (lvl >= 1) {
      const sh = g.createRadialGradient(cx, baseY + 2, 2, cx, baseY + 2, 34 + stage * 6);
      sh.addColorStop(0, 'rgba(2, 12, 27, 0.46)'); sh.addColorStop(1, 'rgba(2, 12, 27, 0)');
      g.fillStyle = sh; g.beginPath(); g.ellipse(cx, baseY + 2, 34 + stage * 6, 9 + stage * 1.4, 0, 0, Math.PI * 2); g.fill();
    }

    if (sp.kind === 'flower') {
      const h = 24 + stage * 12;
      g.strokeStyle = sp.stem || '#16a34a'; g.lineWidth = 2.2 + stage * 0.45; g.lineCap = 'round';
      g.beginPath(); g.moveTo(cx, baseY); g.bezierCurveTo(cx - 8, baseY - h * 0.4, cx + 6, baseY - h * 0.75, cx, baseY - h); g.stroke();
      for (const side of [-1, 1]) {
        g.fillStyle = sp.stem || '#22c55e';
        g.beginPath(); g.ellipse(cx + side * 10, baseY - h * 0.45, 7 + stage * 1.6, 4.5, side * 0.45, 0, Math.PI * 2); g.fill();
      }
      if (stage >= 3) {
        const r = 8 + (stage - 2) * 3.8;
        drawFlowerFamily(g, cx, baseY - h, r, sp.family, sp.colors, rand, lvl);
        if (stage >= 5) {
          drawFlowerFamily(g, cx - 19, baseY - h + 13, r * 0.72, sp.family, sp.colors, rand, lvl);
          drawFlowerFamily(g, cx + 19, baseY - h + 11, r * 0.72, sp.family, sp.colors, rand, lvl);
        }
      } else {
        g.fillStyle = sp.colors[1]; g.beginPath(); g.arc(cx, baseY - h, 4 + stage * 1.5, 0, Math.PI * 2); g.fill();
      }
    } else {
      drawTreeFamily(g, cx, baseY, stage, sp, rand, lvl);
    }

    if (spriteCache.size > 160) spriteCache.clear();
    spriteCache.set(key, cv);
    return cv;
  }

  /* ==================== NỀN 4 TẦNG PARALLAX + PHẢN CHIẾU HỒ + TIA NẮNG ==================== */
  function drawSkyLayer(g, w, h, hr, scene, lvl, pxOff) {
    const isNight = hr >= 19 || hr < 5.5 || scene.id === 'star_garden';
    if (lvl === 0) {
      g.fillStyle = isNight ? '#0a192f' : '#38bdf8';
      g.fillRect(0, 0, w, h * 0.58);
      return isNight;
    }

    const sky = g.createLinearGradient(0, 0, 0, h * 0.58);
    if (isNight) { sky.addColorStop(0, '#040b16'); sky.addColorStop(1, scene.skyTop); }
    else if (hr < 8 || hr >= 17) { sky.addColorStop(0, '#1e3a5f'); sky.addColorStop(0.58, '#fb923c'); sky.addColorStop(1, '#fde68a'); }
    else { sky.addColorStop(0, '#0284c7'); sky.addColorStop(1, '#bae6fd'); }
    g.fillStyle = sky; g.fillRect(0, 0, w, h * 0.60);

    const orbX = w * 0.80 + pxOff * 6, orbY = h * 0.17;
    const orbG = g.createRadialGradient(orbX, orbY, 4, orbX, orbY, 48);
    orbG.addColorStop(0, isNight ? 'rgba(224,242,254,0.96)' : 'rgba(254,240,138,0.96)');
    orbG.addColorStop(1, 'rgba(254,240,138,0)');
    g.fillStyle = orbG; g.beginPath(); g.arc(orbX, orbY, 48, 0, Math.PI * 2); g.fill();

    if (isNight) {
      stars.forEach((st) => {
        g.fillStyle = 'rgba(255,255,255,0.82)';
        g.beginPath(); g.arc(st.x * w + pxOff * 4, st.y * h, st.r, 0, Math.PI * 2); g.fill();
      });
    }
    return isNight;
  }

  function drawHillsAndClouds(g, w, h, scene, lvl, t, pxOff, isNight) {
    if (lvl >= 2 && !isNight) {
      g.fillStyle = 'rgba(255,255,255,0.28)';
      clouds.forEach((cl) => {
        const cx = (((cl.x + t * cl.spd) % 1.25) - 0.12) * w + pxOff * 10;
        const cy = cl.y * h;
        const rx = 38 * cl.s, ry = 14 * cl.s;
        g.beginPath();
        g.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
        g.ellipse(cx - rx * 0.5, cy + 4, rx * 0.65, ry * 0.75, 0, 0, Math.PI * 2);
        g.ellipse(cx + rx * 0.55, cy + 5, rx * 0.6, ry * 0.7, 0, 0, Math.PI * 2);
        g.fill();
      });
    }

    // Đồi xa (lớp 1)
    if (lvl >= 2) {
      g.fillStyle = 'rgba(15, 42, 62, 0.55)';
      g.beginPath();
      g.moveTo(-40, h * 0.54);
      g.quadraticCurveTo(w * 0.30 + pxOff * 10, h * 0.28, w * 0.62 + pxOff * 10, h * 0.47);
      g.quadraticCurveTo(w * 0.85 + pxOff * 10, h * 0.32, w + 40, h * 0.50);
      g.lineTo(w + 40, h); g.lineTo(-40, h); g.closePath();
      g.fill();
    }

    // Đồi gần (lớp 2)
    g.fillStyle = scene.hill;
    g.beginPath();
    g.moveTo(-40, h * 0.56);
    g.quadraticCurveTo(w * 0.25 + pxOff * 18, h * 0.36, w * 0.52 + pxOff * 18, h * 0.50);
    g.quadraticCurveTo(w * 0.78 + pxOff * 18, h * 0.34, w + 40, h * 0.53);
    g.lineTo(w + 40, h); g.lineTo(-40, h); g.closePath();
    g.fill();
  }

  function drawLakeAndReflections(g, w, h, scene, lvl, t, pxOff, isNight) {
    const lakeY = h * 0.50, lakeH = h * 0.13;
    if (lvl === 0) {
      g.fillStyle = scene.water;
      g.fillRect(0, lakeY, w, lakeH);
      return;
    }

    const lake = g.createLinearGradient(0, lakeY, 0, lakeY + lakeH);
    lake.addColorStop(0, scene.water);
    lake.addColorStop(1, '#082f49');
    g.fillStyle = lake;
    g.fillRect(0, lakeY, w, lakeH);

    // 2.5D Xịn Ultra: Phản chiếu mặt trăng/trời + gợn sóng lăn tăn
    if (lvl >= 3) {
      const refX = w * 0.80 + pxOff * 6;
      for (let i = 0; i < 6; i++) {
        const ry = lakeY + 8 + i * 10;
        const rw = 26 - i * 2 + Math.sin(t * 2.5 + i) * 6;
        g.fillStyle = isNight ? 'rgba(224,242,254,0.22)' : 'rgba(254,240,138,0.26)';
        g.beginPath(); g.ellipse(refX + Math.sin(t * 2 + i) * 4, ry, rw, 2.2, 0, 0, Math.PI * 2); g.fill();
      }
      g.strokeStyle = 'rgba(255,255,255,0.14)'; g.lineWidth = 1;
      for (let r = 0; r < 9; r++) {
        const wx = ((r * 137 + t * 18) % w), wy = lakeY + 10 + (r % 4) * 14;
        g.beginPath(); g.moveTo(wx, wy); g.lineTo(wx + 24, wy); g.stroke();
      }
    }

    // Cá Koi (từ 2D Chuẩn trở lên)
    if (lvl >= 1) {
      for (let i = 0; i < 4; i++) {
        const kx = ((t * 24 + i * 240) % (w + 80)) - 40;
        const ky = h * (0.535 + (i % 2) * 0.035) + Math.sin(t * 2 + i) * 3;
        g.fillStyle = i % 2 === 0 ? '#f97316' : '#fef08a';
        g.beginPath(); g.ellipse(kx, ky, 9, 3.2, 0, 0, Math.PI * 2); g.fill();
      }
    }
  }

  function drawGroundAndPerspective(g, w, h, scene, lvl, pxOff, isNight) {
    const gY = h * 0.57;
    if (lvl === 0) {
      g.fillStyle = scene.soil;
      g.fillRect(0, gY, w, h * 0.43);
      return;
    }

    const soilG = g.createLinearGradient(0, gY, 0, h);
    soilG.addColorStop(0, scene.soil);
    soilG.addColorStop(1, '#1e293b');
    g.fillStyle = soilG;
    g.fillRect(0, gY, w, h * 0.43);

    // 2.5D Đẹp & Xịn: Bờ đá ven hồ + Hàng rào gỗ phối cảnh tạo chiều sâu
    if (lvl >= 2) {
      for (let x = -20; x < w + 30; x += 34) {
        g.fillStyle = (x % 68 === 0) ? '#64748b' : '#475569';
        g.beginPath(); g.ellipse(x + pxOff * 22, gY + 2, 18, 6.5, 0, 0, Math.PI * 2); g.fill();
      }
      // Hàng rào gỗ nhỏ hai bên mép vườn
      g.strokeStyle = 'rgba(120, 53, 15, 0.72)'; g.lineWidth = 3;
      g.beginPath(); g.moveTo(0, gY + 14); g.lineTo(w * 0.16, gY + 14); g.moveTo(w * 0.84, gY + 14); g.lineTo(w, gY + 14); g.stroke();
      for (let fx = 12; fx < w * 0.16; fx += 22) { g.fillStyle = '#78350f'; g.fillRect(fx, gY + 6, 5, 16); }
      for (let fx = w * 0.85; fx < w - 6; fx += 22) { g.fillStyle = '#78350f'; g.fillRect(fx, gY + 6, 5, 16); }
    }

    // Kiến trúc đặc trưng bối cảnh
    if (scene.id === 'wooden_yard') {
      const hx = w * 0.04 + pxOff * 16, hy = h * 0.41;
      g.fillStyle = '#78350f'; g.fillRect(hx, hy, 86, 62);
      g.fillStyle = '#451a03'; g.beginPath(); g.moveTo(hx - 10, hy); g.lineTo(hx + 43, hy - 34); g.lineTo(hx + 96, hy); g.fill();
      g.fillStyle = isNight ? '#fef08a' : '#bae6fd'; g.fillRect(hx + 30, hy + 18, 24, 20);
      if (lvl >= 3 && isNight) {
        const wg = g.createRadialGradient(hx + 42, hy + 28, 4, hx + 42, hy + 28, 75);
        wg.addColorStop(0, 'rgba(254,240,138,0.42)'); wg.addColorStop(1, 'rgba(254,240,138,0)');
        g.fillStyle = wg; g.beginPath(); g.arc(hx + 42, hy + 28, 75, 0, Math.PI * 2); g.fill();
      }
    } else if (scene.id === 'lake_pier') {
      g.fillStyle = '#78350f'; g.fillRect(w * 0.80 + pxOff * 18, h * 0.55, w * 0.16, 12);
    }
  }

  function drawSceneInteractiveSpots(g, w, h, scene, pxOff) {
    const spots = [
      { pos: scene.toolPos, label: scene.toolLabel, col: '#38bdf8' },
      { pos: scene.calmPos, label: scene.calmLabel, col: '#facc15' }
    ];
    spots.forEach((sp) => {
      const sx = sp.pos[0] * w + pxOff * 22, sy = sp.pos[1] * h;
      g.fillStyle = 'rgba(10, 27, 44, 0.84)';
      g.beginPath(); g.roundRect(sx - 56, sy - 13, 112, 24, 12); g.fill();
      g.strokeStyle = sp.col; g.lineWidth = 1.2; g.stroke();
      g.fillStyle = '#f8fafc'; g.font = '700 10.5px "Be Vietnam Pro", sans-serif'; g.textAlign = 'center';
      g.fillText(sp.label, sx, sy + 2.5);
    });
  }

  function drawDecorAndPets(g, w, h, ownedDecor, t, lvl, pxOff) {
    const has = (id) => Array.isArray(ownedDecor) && ownedDecor.includes(id);
    if (has('deco_stones')) {
      g.fillStyle = 'rgba(203,213,225,0.45)';
      for (let i = 0; i < 6; i++) {
        g.beginPath(); g.ellipse(w * (0.46 + (i % 2) * 0.04) + pxOff * 26, h * (0.66 + i * 0.04), 16, 6, 0, 0, Math.PI * 2); g.fill();
      }
    }
    if (has('deco_lantern')) {
      const lx = w * 0.31 + pxOff * 22, ly = h * 0.59;
      g.fillStyle = '#64748b'; g.fillRect(lx - 6, ly - 18, 12, 18);
      if (lvl >= 1) {
        const gr = g.createRadialGradient(lx, ly - 16, 2, lx, ly - 16, lvl >= 3 ? 38 : 20);
        gr.addColorStop(0, 'rgba(253,224,71,0.82)'); gr.addColorStop(1, 'rgba(253,224,71,0)');
        g.fillStyle = gr; g.beginPath(); g.arc(lx, ly - 16, lvl >= 3 ? 38 : 20, 0, Math.PI * 2); g.fill();
      }
    }
    if (has('deco_pond')) {
      const px = w * 0.50 + pxOff * 24, py = h * 0.66;
      g.fillStyle = '#0284c7'; g.beginPath(); g.ellipse(px, py, 22, 9, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#f472b6'; g.beginPath(); g.arc(px, py - 2, 4.5, 0, Math.PI * 2); g.fill();
    }
    if (has('deco_cat')) {
      const cx = w * 0.28 + pxOff * 28, cy = h * 0.85;
      g.fillStyle = '#f59e0b'; g.beginPath(); g.ellipse(cx, cy, 13, 8, 0, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.arc(cx - 10, cy - 4, 6, 0, Math.PI * 2); g.fill();
      if (lvl >= 1) {
        g.fillStyle = '#e2e8f0'; g.font = '700 9px sans-serif'; g.textAlign = 'center';
        g.fillText('💤', cx - 10, cy - 13 - Math.sin(t * 2) * 2);
      }
    }
    if (has('deco_dog')) {
      if (lvl >= 1) {
        dog.nx += (pointer.nx - dog.nx) * 0.025;
        dog.ny += (Math.max(0.64, Math.min(0.88, pointer.ny)) - dog.ny) * 0.025;
      }
      const dx = dog.nx * w + pxOff * 28, dy = dog.ny * h;
      g.fillStyle = '#d97706'; g.beginPath(); g.ellipse(dx, dy, 12, 7.5, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#fef3c7'; g.beginPath(); g.arc(dx + 9, dy - 5, 6, 0, Math.PI * 2); g.fill();
    }
  }

  function renderFrame(canvas, nowMs) {
    const st = core.state;
    const lvl = tierLevel();
    const tier = core.getGraphicsTierObj();
    const isVisit = !!st.visitingFriend;
    const activePlots = isVisit ? st.visitingFriend.plots : st.plots;
    const activeDecor = isVisit ? st.visitingFriend.ownedDecor : st.ownedDecor;
    const scene = core.getSceneObj();
    const mood = core.getMoodObj();

    const dpr = Math.min(window.devicePixelRatio || 1, tier.dpr || 2);
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(320, Math.round(rect.width));
    const h = Math.max(240, Math.round(rect.height));
    const cw = Math.round(w * dpr), ch = Math.round(h * dpr);
    if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; }

    // Smooth Parallax offset (chỉ bật ở 2.5D Xịn Ultra)
    if (lvl >= 3) {
      smoothPtr.nx += (pointer.nx - smoothPtr.nx) * 0.06;
      smoothPtr.ny += (pointer.ny - smoothPtr.ny) * 0.06;
    } else {
      smoothPtr.nx = 0.5; smoothPtr.ny = 0.5;
    }
    const pxOff = lvl >= 3 ? (smoothPtr.nx - 0.5) : 0;

    const g = canvas.getContext('2d');
    g.save();
    g.scale(dpr, dpr);

    const now = new Date();
    const hr = now.getHours() + now.getMinutes() / 60;
    const t = nowMs * 0.001;

    const isNight = drawSkyLayer(g, w, h, hr, scene, lvl, pxOff);
    drawHillsAndClouds(g, w, h, scene, lvl, t, pxOff, isNight);
    drawLakeAndReflections(g, w, h, scene, lvl, t, pxOff, isNight);
    drawGroundAndPerspective(g, w, h, scene, lvl, pxOff, isNight);

    if (!isVisit) drawSceneInteractiveSpots(g, w, h, scene, pxOff);
    drawDecorAndPets(g, w, h, activeDecor, t, lvl, pxOff);

    // Các ô trồng cây & hoa (sắp theo độ sâu Y — 2.5D depth sorting)
    activePlots.forEach((plot, idx) => {
      const isFlower = plot.slotKind === 'flower';
      const depthShift = isFlower ? 30 : 22;
      const px = plot.nx * w + pxOff * depthShift;
      const py = plot.ny * h;

      g.strokeStyle = isFlower ? 'rgba(249,168,212,0.58)' : 'rgba(125,211,252,0.58)';
      g.lineWidth = 1.6;
      g.beginPath(); g.ellipse(px, py + 4, isFlower ? 38 : 46, isFlower ? 13 : 16, 0, 0, Math.PI * 2); g.stroke();

      if (plot.plant) {
        const sp = core.getSpecies(plot.plant.speciesId);
        const spr = buildPlantSprite(sp.id, plot.plant.stage);
        let sway = lvl === 0 ? 0 : Math.sin(t * (mood.weather === 'breeze' ? 3.2 : 1.4) + idx) * (mood.weather === 'breeze' ? 5.5 : 2.5);
        if (lvl >= 2 && mood.id === 'happy' && isFlower) sway += (pointer.nx - plot.nx) * 14;
        const drawW = 148;
        g.drawImage(spr, px - drawW * 0.5 + sway, py - drawW + 22, drawW, drawW);
        if (plot.plant.dormant) {
          g.fillStyle = '#bae6fd'; g.font = '700 11px sans-serif'; g.textAlign = 'center';
          g.fillText('💤 Ngủ đông', px, py - drawW + 30);
        } else if (plot.plant.stage >= 5) {
          g.fillStyle = '#fde047'; g.beginPath(); g.arc(px, py - drawW + 28, 4.5, 0, Math.PI * 2); g.fill();
        }
      } else if (!isVisit) {
        g.fillStyle = 'rgba(248,250,252,0.72)';
        g.font = '600 11px "Be Vietnam Pro", sans-serif'; g.textAlign = 'center';
        g.fillText(isFlower ? '+ Hoa' : '+ Cây', px, py + 8);
      }
    });

    // Tia nắng xiên (God-rays) ban ngày — đặc trưng 2.5D Xịn Ultra
    if (lvl >= 3 && !isNight && (mood.weather === 'clear' || mood.weather === 'sunny')) {
      g.save();
      g.globalCompositeOperation = 'lighter';
      for (let b = 0; b < 3; b++) {
        const bx = w * (0.58 + b * 0.14) + pxOff * 12;
        const beam = g.createLinearGradient(bx, 0, bx - 140, h * 0.85);
        beam.addColorStop(0, 'rgba(254, 249, 195, 0.14)');
        beam.addColorStop(1, 'rgba(254, 249, 195, 0)');
        g.fillStyle = beam;
        g.beginPath();
        g.moveTo(bx, 0); g.lineTo(bx + 68, 0);
        g.lineTo(bx - 80, h * 0.88); g.lineTo(bx - 160, h * 0.88);
        g.closePath(); g.fill();
      }
      g.restore();
    }

    // Thời tiết phản chiếu 5 tâm trạng (từ 2D Chuẩn trở lên)
    if (lvl >= 1 && (mood.weather === 'drizzle' || mood.weather === 'mist')) {
      const count = lvl === 1 ? 30 : 72;
      g.strokeStyle = mood.weather === 'drizzle' ? 'rgba(186,230,253,0.45)' : 'rgba(255,255,255,0.20)';
      g.lineWidth = 1.2;
      for (let i = 0; i < count; i++) {
        const rx = ((i * 97 + t * 140) % w), ry = ((i * 53 + t * 420) % (h * 0.86));
        g.beginPath(); g.moveTo(rx, ry); g.lineTo(rx - 3, ry + 11); g.stroke();
      }
      if (mood.weather === 'mist') {
        g.fillStyle = 'rgba(226,232,240,0.14)'; g.fillRect(0, h * 0.45, w, h * 0.25);
      }
    } else if (lvl >= 2 && (mood.weather === 'breeze' || lvl >= 3)) {
      const pCount = mood.weather === 'breeze' ? petals.length : 8;
      for (let i = 0; i < pCount; i++) {
        const pt = petals[i];
        const px = ((pt.x * w + t * 48 * pt.depth) % w);
        const py = ((pt.y * h + Math.sin(t * 1.8 + pt.ph) * 18) % (h * 0.85));
        g.fillStyle = 'rgba(251, 207, 232, 0.72)';
        g.beginPath(); g.ellipse(px, py, 4.5 * pt.depth, 2.2 * pt.depth, t + pt.ph, 0, Math.PI * 2); g.fill();
      }
    }

    // Bướm ban ngày / Đom đóm ban đêm (từ 2.5D Đẹp trở lên)
    if (lvl >= 2) {
      if (isNight) {
        fireflies.forEach((ff) => {
          const fx = (ff.x + Math.sin(t * 0.7 + ff.ph) * 0.03) * w;
          const fy = (ff.y + Math.cos(t * 0.6 + ff.ph) * 0.025) * h;
          const a = 0.35 + 0.65 * Math.abs(Math.sin(t * 2.2 + ff.ph));
          const gr = g.createRadialGradient(fx, fy, 0.5, fx, fy, 11);
          gr.addColorStop(0, 'rgba(254,240,138,' + a.toFixed(2) + ')'); gr.addColorStop(1, 'rgba(254,240,138,0)');
          g.fillStyle = gr; g.beginPath(); g.arc(fx, fy, 11, 0, Math.PI * 2); g.fill();
        });
      } else {
        butterflies.forEach((bf) => {
          const bx = (bf.x + Math.sin(t * 0.5 + bf.ph) * 0.08) * w;
          const by = (bf.y + Math.cos(t * 0.9 + bf.ph) * 0.04) * h;
          g.fillStyle = bf.col;
          g.beginPath(); g.ellipse(bx, by, 5.2, 3, Math.sin(t * 12) * 0.5, 0, Math.PI * 2); g.fill();
        });
      }
    }

    // Đèn trời bay lên
    for (let i = st.lanterns.length - 1; i >= 0; i--) {
      const ln = st.lanterns[i];
      ln.y -= ln.vy * 0.016;
      ln.x += Math.sin(t * 1.4 + ln.sway) * 0.0008;
      ln.alpha -= 0.0014;
      if (ln.alpha <= 0.02 || ln.y < 0.04) { st.lanterns.splice(i, 1); continue; }
      const lx = ln.x * w, ly = ln.y * h;
      if (lvl >= 1) {
        const gr = g.createRadialGradient(lx, ly, 2, lx, ly, 28);
        gr.addColorStop(0, 'rgba(251,146,60,' + (ln.alpha * 0.85).toFixed(2) + ')');
        gr.addColorStop(1, 'rgba(251,146,60,0)');
        g.fillStyle = gr; g.beginPath(); g.arc(lx, ly, 28, 0, Math.PI * 2); g.fill();
      }
      g.fillStyle = 'rgba(254,215,170,' + ln.alpha.toFixed(2) + ')';
      g.fillRect(lx - 7, ly - 10, 14, 18);
    }

    g.restore();
  }

  window.GardenRender = {
    renderFrame, buildPlantSprite,
    setPointer(nx, ny) { pointer.nx = nx; pointer.ny = ny; },
    clearCache() { spriteCache.clear(); bgCache = null; bgCacheKey = ''; }
  };
})();
