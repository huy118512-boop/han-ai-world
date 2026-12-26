'use strict';
/* ===== MODULE 24: NHÀ THỜ LỚN · CHÙA CỔ · NGHĨA TRANG NHÂN DÂN & NGHĨA TRANG LIỆT SĨ =====
   - Kiến trúc trang nghiêm, sắc nét 2.5D (bevel shading, Math.round, 0 shadowBlur -> 60 FPS).
   - 4 địa điểm độc lập trên bản đồ thành phố & Map [M]:
     1. Nhà thờ Lớn (Cathedral): tháp chuông, kính màu, ghế gỗ, đàn organ, rung chuông & điều ước Noel.
     2. Chùa Cổ (Pagoda): mái ngói cong, cổng Tam Quan, đại hồng chung, chính điện, cầu bình an.
     3. Nghĩa trang Nhân dân: khuôn viên yên tĩnh, hàng mộ ngay ngắn, đặt hoa trắng & thắp hương.
     4. Nghĩa trang Liệt sĩ: Đài Tưởng niệm "TỔ QUỐC GHI CÔNG", cờ đỏ sao vàng, hai hàng bia mộ
        ngôi sao vàng thẳng tắp, thắp hương, dâng hoa cúc vàng & dành khoảnh khắc mặc niệm tri ân. */
(() => {
  if (window.HAN_SACRED) return;

  const TS = (typeof T === 'number') ? T : 32;
  const rnd = Math.round;
  const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const toast = (m) => { if (typeof UI !== 'undefined' && UI.toast) UI.toast(m); };
  const snd = (f, d, ty, v) => { if (typeof ITM !== 'undefined' && ITM.snd) ITM.snd(f, d, ty, v); };

  // Tọa độ trên đất trống: Nhà thờ & Chùa ở dải đất rìa Tây, hai Nghĩa trang ở khu Đông Nam (phía Nam Trục Ngang 4)
  const CATH_TX = 4.0, CATH_TY = 54.0;
  const PAGO_TX = 4.0, PAGO_TY = 70.0;
  const CIV_CEM_TX = 80.0, CIV_CEM_TY = 90.0;
  const MAR_CEM_TX = 86.0, MAR_CEM_TY = 90.0;

  const TRIBUTE_KEY = 'han_sacred_tribute_v1';
  const tributeState = (() => {
    const def = { wishes: [], martyrsVisits: 0, incenseLit: 0, flowersOffered: 0 };
    try { return Object.assign(def, JSON.parse(localStorage.getItem(TRIBUTE_KEY) || '{}')); } catch (e) { return def; }
  })();
  const saveTribute = () => { try { localStorage.setItem(TRIBUTE_KEY, JSON.stringify(tributeState)); } catch (e) {} };

  function box(g, x, y, w, h, fill, bd) {
    x = rnd(x); y = rnd(y); w = rnd(w); h = rnd(h);
    if (w <= 0 || h <= 0) return;
    g.fillStyle = fill; g.fillRect(x, y, w, h);
    if (h >= 5 && w >= 5) {
      g.fillStyle = 'rgba(255,255,255,0.20)'; g.fillRect(x + 1, y + 1, w - 2, 1);
      g.fillStyle = 'rgba(0,0,0,0.16)'; g.fillRect(x + 1, y + h - 2, w - 2, 1);
    }
    g.strokeStyle = bd || '#1e293b'; g.lineWidth = 1;
    g.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  }

  function drawStar(g, cx, cy, r, col) {
    g.fillStyle = col || '#facc15';
    g.beginPath();
    for (let i = 0; i < 10; i++) {
      const ang = -Math.PI / 2 + (Math.PI * i) / 5;
      const rr = (i % 2 === 0) ? r : r * 0.42;
      const sx = cx + Math.cos(ang) * rr, sy = cy + Math.sin(ang) * rr;
      if (i === 0) g.moveTo(sx, sy); else g.lineTo(sx, sy);
    }
    g.closePath();
    g.fill();
  }

  function playBell(baseFreq) {
    // Tiếng chuông ngân vang nhẹ nhàng bằng Web Audio API
    snd(baseFreq, 0.45, 'sine', 0.08);
    setTimeout(() => snd(baseFreq * 1.5, 0.35, 'triangle', 0.04), 90);
    setTimeout(() => snd(baseFreq * 2.0, 0.25, 'sine', 0.025), 180);
  }

  function grantGratitudeBadge() {
    try {
      const key = 'han_badges_v1';
      const arr = JSON.parse(localStorage.getItem(key) || '[]');
      if (!arr.some((b) => b.id === 'uong_nuoc_nho_nguon')) {
        arr.push({ id: 'uong_nuoc_nho_nguon', name: '⭐ Uống nước nhớ nguồn (Tri ân Liệt sĩ)', at: new Date().toISOString() });
        localStorage.setItem(key, JSON.stringify(arr));
      }
    } catch (e) {}
  }

  /* --- 1. ĐĂNG KÝ ĐỒ HỌA 2.5D SẮC NÉT CHO 4 CÔNG TRÌNH & NỘI THẤT --- */
  function registerKindsAndMaps() {
    if (typeof KIND !== 'undefined') {
      // === A. TÒA NGOÀI TRỜI ===
      if (!KIND.cathedral_bld) {
        KIND.cathedral_bld = {
          w: 184, h: 164, col: [84, 28], sh: 44, lt: [0, -56, 98, 0.6],
          d(g) {
            g.fillStyle = 'rgba(0,0,0,0.18)'; g.fillRect(14, 62, 160, 96);
            // Thân nhà thờ đá kem cổ điển Gothic
            box(g, 14, 56, 156, 102, '#efe7d8', '#786b59');
            // 2 tháp chuông nhọn hai bên
            box(g, 18, 22, 34, 40, '#e5dac7', '#786b59');
            box(g, 132, 22, 34, 40, '#e5dac7', '#786b59');
            // Mái nhọn tháp chuông màu xanh đen châu Âu + thánh giá vàng
            [[35, 22], [149, 22]].forEach(([tx, ty]) => {
              g.fillStyle = '#334155';
              g.beginPath(); g.moveTo(tx, 2); g.lineTo(tx - 19, ty); g.lineTo(tx + 19, ty); g.closePath(); g.fill();
              g.strokeStyle = '#0f172a'; g.lineWidth = 1; g.stroke();
              g.fillStyle = '#facc15'; g.fillRect(tx - 1, 0, 2, 7); g.fillRect(tx - 3, 2, 6, 2);
            });
            // Mái giữa + cửa sổ hoa hồng kính màu
            box(g, 52, 38, 80, 22, '#475569', '#1e293b');
            g.fillStyle = '#1e3a8a'; g.beginPath(); g.arc(92, 76, 14, 0, Math.PI * 2); g.fill();
            g.fillStyle = '#f59e0b'; g.beginPath(); g.arc(92, 76, 8, 0, Math.PI * 2); g.fill();
            g.fillStyle = '#ef4444'; g.beginPath(); g.arc(92, 76, 4, 0, Math.PI * 2); g.fill();
            g.strokeStyle = '#334155'; g.lineWidth = 1.4; g.beginPath(); g.arc(92, 76, 14, 0, Math.PI * 2); g.stroke();
            // Biển tên & Cửa gỗ vòm lớn
            box(g, 44, 44, 96, 14, '#1e293b', '#0f172a');
            g.fillStyle = '#fef08a'; g.font = "bold 8.5px 'Segoe UI',Arial,sans-serif"; g.textAlign = 'center';
            g.fillText('NHÀ THỜ LỚN', 92, 54);
            box(g, 72, 102, 40, 56, '#5c3520', '#2b180e');
            box(g, 76, 106, 15, 48, '#78350f', '#2b180e');
            box(g, 93, 106, 15, 48, '#78350f', '#2b180e');
            // 2 cửa kính màu hai cánh
            [28, 140].forEach((x) => {
              box(g, x, 84, 16, 42, '#38bdf8', '#1e3a8a');
              g.fillStyle = '#facc15'; g.fillRect(x + 4, 90, 8, 10);
              g.fillStyle = '#f472b6'; g.fillRect(x + 4, 104, 8, 12);
            });
          }
        };
      }

      if (!KIND.pagoda_bld) {
        KIND.pagoda_bld = {
          w: 184, h: 150, col: [84, 26], sh: 42, lt: [0, -50, 92, 0.56],
          d(g) {
            g.fillStyle = 'rgba(0,0,0,0.18)'; g.fillRect(14, 56, 160, 88);
            // Tường vàng đất ấm + cột gỗ đỏ son
            box(g, 16, 56, 152, 88, '#f0d89a', '#6b4f2a');
            [26, 54, 122, 150].forEach((x) => box(g, x, 60, 8, 82, '#991b1b', '#450a0a'));
            // Mái ngói cong 2 tầng truyền thống Việt Nam
            box(g, 6, 40, 172, 18, '#a63426', '#450a0a');
            box(g, 28, 22, 128, 18, '#b83d2d', '#450a0a');
            // Đao góc cong vàng đồng + nóc mái
            g.fillStyle = '#eab308';
            g.fillRect(4, 38, 176, 2); g.fillRect(26, 20, 132, 2);
            g.fillRect(24, 17, 5, 4); g.fillRect(155, 17, 5, 4);
            // Hoành phi tên Chùa
            box(g, 48, 44, 88, 14, '#7f1d1d', '#450a0a');
            g.fillStyle = '#fde047'; g.font = "bold 8.5px 'Segoe UI',Arial,sans-serif"; g.textAlign = 'center';
            g.fillText('CHÙA AN LẠC', 92, 54);
            // Cửa gỗ chạm + Lư hương đá trước sân
            box(g, 72, 86, 40, 56, '#78350f', '#451a03');
            box(g, 84, 128, 16, 14, '#cbd5e1', '#475569');
            g.fillStyle = '#ef4444'; g.fillRect(91, 124, 2, 4);
          }
        };
      }

      if (!KIND.civil_cem_gate) {
        KIND.civil_cem_gate = {
          w: 156, h: 120, col: [70, 22], sh: 34, lt: [0, -40, 74, 0.45],
          d(g) {
            g.fillStyle = 'rgba(0,0,0,0.16)'; g.fillRect(12, 48, 136, 68);
            // Hàng rào đá xám & 2 trụ cổng thanh tịnh
            box(g, 8, 58, 38, 56, '#cbd5e1', '#475569');
            box(g, 110, 58, 38, 56, '#cbd5e1', '#475569');
            box(g, 42, 34, 14, 82, '#94a3b8', '#334155');
            box(g, 100, 34, 14, 82, '#94a3b8', '#334155');
            box(g, 34, 22, 88, 18, '#475569', '#1e293b');
            g.fillStyle = '#f8fafc'; g.font = "bold 8px 'Segoe UI',Arial,sans-serif"; g.textAlign = 'center';
            g.fillText('NGHĨA TRANG NHÂN DÂN', 78, 34);
            // Cổng sắt mở nhẹ nhìn vào vườn xanh
            box(g, 56, 66, 44, 48, '#1e293b', '#0f172a');
            g.fillStyle = '#22c55e'; g.fillRect(60, 72, 36, 38);
          }
        };
      }

      if (!KIND.martyrs_cem_gate) {
        KIND.martyrs_cem_gate = {
          w: 176, h: 136, col: [80, 24], sh: 38, lt: [0, -48, 88, 0.55],
          d(g) {
            g.fillStyle = 'rgba(0,0,0,0.18)'; g.fillRect(12, 54, 156, 78);
            // Cổng Nghĩa trang Liệt sĩ trang nghiêm ốp đá sáng & cờ Tổ quốc
            box(g, 8, 66, 36, 64, '#e2e8f0', '#64748b');
            box(g, 132, 66, 36, 64, '#e2e8f0', '#64748b');
            box(g, 42, 36, 16, 94, '#f8fafc', '#64748b');
            box(g, 118, 36, 16, 94, '#f8fafc', '#64748b');
            // Mái cổng đỏ thẫm + chữ vàng "NGHĨA TRANG LIỆT SĨ"
            box(g, 28, 18, 120, 22, '#b91c1c', '#7f1d1d');
            g.fillStyle = '#fde047'; g.font = "bold 8.5px 'Segoe UI',Arial,sans-serif"; g.textAlign = 'center';
            g.fillText('★ NGHĨA TRANG LIỆT SĨ ★', 88, 32);
            // Cờ đỏ sao vàng 2 bên trụ cổng
            [[24, 24], [140, 24]].forEach(([fx, fy]) => {
              g.fillStyle = '#cbd5e1'; g.fillRect(fx, fy, 2, 42);
              g.fillStyle = '#dc2626'; g.fillRect(fx + 2, fy, 16, 11);
              drawStar(g, fx + 10, fy + 5.5, 3.6, '#facc15');
            });
            // Thấy thấp thoáng Đài Tổ quốc Ghi công bên trong
            box(g, 76, 56, 24, 72, '#e2e8f0', '#475569');
            drawStar(g, 88, 68, 5, '#eab308');
          }
        };
      }

      // === B. ĐỒ NỘI THẤT & TƯỢNG ĐÀI TRANG NGHIÊM ===
      if (!KIND.cath_altar) {
        KIND.cath_altar = {
          w: 108, h: 54, col: [50, 16], sh: 26,
          act: 'open_cathedral', lab: 'Bàn Thờ Lớn · Rung chuông Nhà thờ & Viết điều ước Noel [E]',
          d(g) {
            box(g, 4, 18, 100, 32, '#f8fafc', '#94a3b8');
            box(g, 10, 14, 88, 8, '#b91c1c', '#7f1d1d');
            // Thánh giá vàng & nến sáng 2 bên
            g.fillStyle = '#eab308'; g.fillRect(52, 2, 4, 14); g.fillRect(48, 5, 12, 3);
            [20, 30, 78, 88].forEach((x) => {
              box(g, x, 6, 4, 9, '#fef9c3', '#ca8a04');
              g.fillStyle = '#f59e0b'; g.fillRect(x + 1, 3, 2, 3);
            });
          }
        };
      }
      if (!KIND.cath_pew) {
        KIND.cath_pew = {
          w: 76, h: 24, col: [34, 8], sh: 10,
          d(g) {
            box(g, 2, 4, 72, 8, '#6b3e26', '#2b180e');
            box(g, 2, 12, 72, 9, '#854d2e', '#2b180e');
          }
        };
      }
      if (!KIND.cath_organ) {
        KIND.cath_organ = {
          w: 64, h: 56, col: [28, 12], sh: 18,
          d(g) {
            box(g, 4, 24, 56, 28, '#5c3520', '#2b180e');
            box(g, 10, 36, 44, 8, '#f8fafc', '#64748b'); // phím đàn
            for (let x = 8; x < 54; x += 6) {
              box(g, x, 4 + Math.abs(x - 30) * 0.25, 4, 22 - Math.abs(x - 30) * 0.25, '#eab308', '#854d0e');
            }
          }
        };
      }
      if (!KIND.cath_xmas_tree) {
        KIND.cath_xmas_tree = {
          w: 40, h: 58, col: [14, 10], sh: 14,
          d(g) {
            box(g, 16, 44, 8, 12, '#78350f', '#451a03');
            g.fillStyle = '#14532d';
            g.beginPath(); g.moveTo(20, 8); g.lineTo(4, 46); g.lineTo(36, 46); g.closePath(); g.fill();
            g.fillStyle = '#166534';
            g.beginPath(); g.moveTo(20, 4); g.lineTo(7, 34); g.lineTo(33, 34); g.closePath(); g.fill();
            drawStar(g, 20, 5, 5, '#fde047');
            [[14, 24, '#ef4444'], [25, 28, '#fde047'], [12, 38, '#38bdf8'], [26, 40, '#ef4444'], [20, 18, '#fde047']].forEach(([x, y, c]) => {
              g.fillStyle = c; g.fillRect(x, y, 3, 3);
            });
          }
        };
      }
      if (!KIND.pagoda_altar) {
        KIND.pagoda_altar = {
          w: 108, h: 56, col: [50, 16], sh: 26,
          act: 'open_pagoda', lab: 'Chính Điện Chùa An Lạc · Thỉnh chuông & Cầu bình an [E]',
          d(g) {
            box(g, 4, 18, 100, 34, '#7f1d1d', '#450a0a');
            box(g, 8, 14, 92, 6, '#eab308', '#854d0e');
            // Tượng vàng trang nghiêm & lư đồng
            g.fillStyle = '#facc15'; g.beginPath(); g.arc(54, 10, 7, 0, Math.PI * 2); g.fill();
            box(g, 46, 16, 16, 14, '#ca8a04', '#713f12');
            box(g, 48, 30, 12, 10, '#d97706', '#78350f');
            // Hoa sen 2 bên
            [20, 88].forEach((x) => {
              g.fillStyle = '#f472b6'; g.beginPath(); g.arc(x, 22, 6, 0, Math.PI * 2); g.fill();
            });
          }
        };
      }
      if (!KIND.pagoda_bell) {
        KIND.pagoda_bell = {
          w: 44, h: 52, col: [18, 12], sh: 16,
          act: 'ring_pagoda_bell', lab: 'Đại Hồng Chung · Thỉnh chuông Chùa cầu an [E]',
          d(g) {
            box(g, 4, 4, 36, 8, '#78350f', '#451a03');
            box(g, 6, 12, 4, 36, '#78350f', '#451a03');
            box(g, 34, 12, 4, 36, '#78350f', '#451a03');
            // Quả chuông đồng cổ
            box(g, 14, 14, 16, 24, '#b45309', '#451a03');
            box(g, 12, 34, 20, 6, '#d97706', '#451a03');
          }
        };
      }
      if (!KIND.pagoda_cushion) {
        KIND.pagoda_cushion = {
          w: 28, h: 20, col: [10, 6], sh: 6,
          d(g) { box(g, 4, 4, 20, 12, '#b45309', '#78350f'); }
        };
      }
      if (!KIND.civil_grave) {
        KIND.civil_grave = {
          w: 40, h: 44, col: [16, 12], sh: 10,
          act: 'pay_civil_respect', lab: 'Phần mộ yên nghỉ · Đặt hoa trắng & Thắp hương [E]',
          d(g) {
            box(g, 4, 18, 32, 22, '#cbd5e1', '#64748b');
            box(g, 10, 4, 20, 16, '#94a3b8', '#475569');
            // Bình hoa trắng nhỏ
            g.fillStyle = '#ffffff'; g.fillRect(17, 22, 6, 5);
            g.fillStyle = '#22c55e'; g.fillRect(19, 27, 2, 4);
          }
        };
      }
      if (!KIND.martyr_monument) {
        KIND.martyr_monument = {
          w: 120, h: 128, col: [54, 22], sh: 36, lt: [0, -56, 100, 0.62],
          act: 'open_martyrs_tribute', lab: 'Đài Tưởng niệm TỔ QUỐC GHI CÔNG · Dâng hương & Mặc niệm [E]',
          d(g) {
            // Bậc tam cấp đá hoa cương trang nghiêm
            box(g, 6, 98, 108, 26, '#cbd5e1', '#475569');
            box(g, 16, 84, 88, 16, '#e2e8f0', '#64748b');
            // Trụ đài cao vút + dòng chữ TỔ QUỐC GHI CÔNG
            box(g, 42, 12, 36, 74, '#f8fafc', '#64748b');
            box(g, 46, 20, 28, 56, '#b91c1c', '#7f1d1d');
            drawStar(g, 60, 32, 7.5, '#facc15');
            g.fillStyle = '#fde047'; g.font = "bold 5.5px 'Segoe UI',Arial,sans-serif"; g.textAlign = 'center';
            g.fillText('TỔ QUỐC', 60, 52);
            g.fillText('GHI CÔNG', 60, 62);
            // Lư hương đồng lớn phía trước + 2 bó hoa cúc vàng
            box(g, 50, 88, 20, 14, '#d97706', '#78350f');
            g.fillStyle = '#ef4444'; g.fillRect(58, 84, 4, 4);
            [26, 84].forEach((x) => {
              box(g, x, 92, 10, 10, '#facc15', '#a16207');
              g.fillStyle = '#15803d'; g.fillRect(x + 2, 101, 6, 3);
            });
          }
        };
      }
      if (!KIND.martyr_grave) {
        KIND.martyr_grave = {
          w: 40, h: 44, col: [16, 12], sh: 10,
          act: 'open_martyrs_tribute', lab: 'Phần mộ Anh hùng Liệt sĩ · Thắp nén hương tri ân [E]',
          d(g) {
            box(g, 4, 18, 32, 22, '#f1f5f9', '#64748b');
            box(g, 10, 4, 20, 16, '#e2e8f0', '#475569');
            // Ngôi sao vàng trên bia mộ Liệt sĩ & hoa cúc vàng
            drawStar(g, 20, 11, 4.2, '#eab308');
            g.fillStyle = '#facc15'; g.fillRect(16, 23, 8, 5);
            g.fillStyle = '#dc2626'; g.fillRect(19, 20, 2, 3);
          }
        };
      }
      if (!KIND.ancestral_tomb) {
        KIND.ancestral_tomb = {
          w: 118, h: 96, col: [52, 22], sh: 30, lt: [0, -40, 82, 0.5],
          act: 'open_ancestral_tomb', lab: 'Khu Mộ Tổ Chung & Bia Đá Ghi Danh · Khắc tên dòng họ, tảo mộ & thắp hương [E]',
          d(g) {
            // Bậc nền đá xanh & tường bao cánh cung truyền thống Việt Nam
            box(g, 4, 68, 110, 24, '#cbd5e1', '#475569');
            box(g, 10, 18, 98, 52, '#94a3b8', '#334155');
            box(g, 16, 24, 86, 42, '#e2e8f0', '#64748b');
            // Mái vòm lăng mộ đá chạm hoa văn vàng đồng
            box(g, 34, 8, 50, 16, '#7f1d1d', '#450a0a');
            g.fillStyle = '#eab308'; g.fillRect(32, 7, 54, 2);
            // Bia đá trung tâm "MỘ TỔ"
            box(g, 43, 24, 32, 34, '#334155', '#0f172a');
            g.fillStyle = '#fde047'; g.font = "bold 7.5px 'Segoe UI',Arial,sans-serif"; g.textAlign = 'center';
            g.fillText('BIA MỘ TỔ', 59, 37);
            g.fillStyle = '#cbd5e1'; g.font = "5.5px 'Segoe UI',Arial,sans-serif";
            g.fillText('CHUNG CÁC HỌ', 59, 48);
            // Bàn đá bày lư hương & 2 lọ hoa cúc vàng
            box(g, 46, 62, 26, 14, '#cbd5e1', '#475569');
            box(g, 54, 58, 10, 8, '#d97706', '#78350f');
            g.fillStyle = '#ef4444'; g.fillRect(58, 54, 2, 4);
            [24, 84].forEach((x) => {
              box(g, x, 64, 10, 10, '#facc15', '#a16207');
              g.fillStyle = '#15803d'; g.fillRect(x + 2, 73, 6, 3);
            });
          }
        };
      }
      if (!KIND.vn_flagpole) {
        KIND.vn_flagpole = {
          w: 36, h: 74, col: [8, 8], sh: 10,
          d(g) {
            box(g, 10, 62, 16, 10, '#cbd5e1', '#475569');
            g.fillStyle = '#e2e8f0'; g.fillRect(17, 6, 2, 58);
            g.fillStyle = '#dc2626'; g.fillRect(19, 8, 16, 11);
            drawStar(g, 27, 13.5, 3.6, '#facc15');
          }
        };
      }
    }

    // === C. 4 BẢN ĐỒ NỘI THẤT / KHUÔN VIÊN ĐẦY ĐẶN, TRANG NGHIÊM ===
    if (typeof MAPS !== 'undefined') {
      if (!MAPS.cathedral) {
        MAPS.cathedral = {
          n: 'Nhà thờ Lớn Hân Academy', w: 26, h: 20, sp: [13, 17.2], rk: null, base: 'h',
          fill: [['o', 1, 3, 24, 15], ['c', 11, 5, 4, 13], ['u', 11, 18, 4, 2]],
          obj: [
            ['cath_altar', 13.0, 5.6],
            ['cath_xmas_tree', 7.5, 5.4], ['cath_xmas_tree', 18.5, 5.4],
            ['cath_organ', 3.4, 5.8], ['cath_organ', 22.6, 5.8],
            // 8 hàng ghế gỗ đối xứng 2 bên lối thảm đỏ
            ['cath_pew', 7.2, 9.0],  ['cath_pew', 18.8, 9.0],
            ['cath_pew', 7.2, 11.0], ['cath_pew', 18.8, 11.0],
            ['cath_pew', 7.2, 13.0], ['cath_pew', 18.8, 13.0],
            ['cath_pew', 7.2, 15.0], ['cath_pew', 18.8, 15.0],
            ['plant', 2.2, 10.0], ['plant', 23.8, 10.0],
            ['plant', 2.2, 16.0], ['plant', 23.8, 16.0]
          ],
          door: [[11, 18.4, 4, 1.6, 'city', CATH_TX, CATH_TY + 2.5, 'Ra sân Nhà thờ Lớn']],
          npc: [
            { n: 'Cha xứ Minh', x: 13 * TS, y: 4.5 * TS, dir: 0, hair: '#334155', shirt: '#111827', pants: '#0f172a', say: ['Chúc con một mùa Giáng sinh an lành và năm mới 2027 tràn đầy hy vọng! Bấm [E] tại Bàn thờ để rung chuông hoặc gửi điều ước.'] },
            { n: 'Ca đoàn Lan', x: 5.2 * TS, y: 6.8 * TS, dir: 3, hair: '#451a03', shirt: '#991b1b', pants: '#1e293b', say: ['Đêm Noel ở đây ấm áp lắm, tiếng chuông ngân vang khắp cả thành phố!'] }
          ]
        };
      }

      if (!MAPS.pagoda) {
        MAPS.pagoda = {
          n: 'Chùa An Lạc', w: 26, h: 20, sp: [13, 17.2], rk: null, base: 'h',
          fill: [['w', 1, 3, 24, 15], ['c', 11, 6, 4, 12], ['u', 11, 18, 4, 2]],
          obj: [
            ['pagoda_altar', 13.0, 5.6],
            ['pagoda_bell', 4.2, 6.2],
            ['pagoda_bell', 21.8, 6.2],
            // Hàng bồ đoàn lễ Phật trang nghiêm
            ['pagoda_cushion', 9.0, 9.6], ['pagoda_cushion', 13.0, 9.6], ['pagoda_cushion', 17.0, 9.6],
            ['pagoda_cushion', 9.0, 11.6], ['pagoda_cushion', 13.0, 11.6], ['pagoda_cushion', 17.0, 11.6],
            ['pagoda_cushion', 9.0, 13.6], ['pagoda_cushion', 13.0, 13.6], ['pagoda_cushion', 17.0, 13.6],
            ['table', 4.6, 12.2], ['chair', 3.5, 12.5], ['chair', 5.7, 12.5],
            ['table', 21.4, 12.2], ['chair', 20.3, 12.5], ['chair', 22.5, 12.5],
            ['plant', 2.2, 5.2], ['plant', 23.8, 5.2],
            ['plant', 2.2, 16.0], ['plant', 23.8, 16.0]
          ],
          door: [[11, 18.4, 4, 1.6, 'city', PAGO_TX, PAGO_TY + 2.5, 'Ra cổng Tam Quan Chùa']],
          npc: [
            { n: 'Sư thầy Thích Tâm An', x: 13 * TS, y: 4.5 * TS, dir: 0, hair: '#d97706', shirt: '#b45309', pants: '#78350f', say: ['A Di Đà Phật. Mời thí chủ bấm [E] tại Chính điện hoặc Đại Hồng Chung để thỉnh chuông cầu bình an, thi cử hanh thông!'] }
          ]
        };
      }

      if (!MAPS.civil_cemetery) {
        MAPS.civil_cemetery = {
          n: 'Nghĩa trang Nhân dân Thành phố', w: 26, h: 20, sp: [13, 17.4], rk: null, base: 'h',
          fill: [['g', 1, 3, 24, 15], ['o', 11, 5, 4, 13], ['u', 11, 18, 4, 2]],
          obj: [
            // Trung tâm phía trên: Khu Mộ Tổ Dòng Họ trang nghiêm
            ['ancestral_tomb', 13.0, 6.0],
            // 2 khu mộ bình yên, cây xanh bao quanh
            ['civil_grave', 4.5, 6.8], ['civil_grave', 7.5, 6.8], ['civil_grave', 18.5, 6.8], ['civil_grave', 21.5, 6.8],
            ['civil_grave', 4.5, 9.6], ['civil_grave', 7.5, 9.6], ['civil_grave', 18.5, 9.6], ['civil_grave', 21.5, 9.6],
            ['civil_grave', 4.5, 13.0], ['civil_grave', 7.5, 13.0], ['civil_grave', 18.5, 13.0], ['civil_grave', 21.5, 13.0],
            ['plant', 2.0, 5.0], ['plant', 24.0, 5.0], ['plant', 2.0, 10.5], ['plant', 24.0, 10.5],
            ['plant', 2.0, 16.0], ['plant', 24.0, 16.0], ['plant', 10.0, 5.2], ['plant', 16.0, 5.2]
          ],
          door: [[11, 18.4, 4, 1.6, 'city', CIV_CEM_TX, CIV_CEM_TY + 2.4, 'Ra khỏi Nghĩa trang Nhân dân']],
          npc: [
            { n: 'Bác Bảo vệ Hòa', x: 9.8 * TS, y: 15.8 * TS, dir: 0, hair: '#64748b', shirt: '#475569', pants: '#1e293b', say: ['Khu này luôn giữ yên tĩnh và sạch sẽ. Cháu có thể bấm [E] đặt cành hoa trắng cầu bình an cho người đã khuất.'] }
          ]
        };
      }

      if (!MAPS.martyrs_cemetery) {
        MAPS.martyrs_cemetery = {
          n: 'Nghĩa trang Liệt sĩ — Tổ quốc Ghi công', w: 28, h: 22, sp: [14, 19.4], rk: null, base: 'h',
          fill: [['g', 1, 3, 26, 17], ['o', 12, 5, 4, 15], ['o', 9, 4, 10, 5], ['u', 12, 20, 4, 2]],
          obj: [
            // Trung tâm: Đài Tưởng niệm TỔ QUỐC GHI CÔNG & 2 cột cờ Tổ quốc
            ['martyr_monument', 14.0, 7.2],
            ['vn_flagpole', 9.2, 6.4], ['vn_flagpole', 18.8, 6.4],
            // 16 phần mộ Anh hùng Liệt sĩ xếp 2 cánh thẳng hàng tăm tắp, trang nghiêm
            ['martyr_grave', 4.0, 10.2], ['martyr_grave', 7.0, 10.2], ['martyr_grave', 9.8, 10.2],
            ['martyr_grave', 18.2, 10.2], ['martyr_grave', 21.0, 10.2], ['martyr_grave', 24.0, 10.2],
            ['martyr_grave', 4.0, 13.4], ['martyr_grave', 7.0, 13.4], ['martyr_grave', 9.8, 13.4],
            ['martyr_grave', 18.2, 13.4], ['martyr_grave', 21.0, 13.4], ['martyr_grave', 24.0, 13.4],
            ['martyr_grave', 4.0, 16.6], ['martyr_grave', 7.0, 16.6],
            ['martyr_grave', 21.0, 16.6], ['martyr_grave', 24.0, 16.6],
            // Hàng cây xanh trang nghiêm bao quanh
            ['plant', 2.0, 5.2], ['plant', 26.0, 5.2], ['plant', 2.0, 11.2], ['plant', 26.0, 11.2],
            ['plant', 2.0, 17.6], ['plant', 26.0, 17.6], ['plant', 10.8, 17.6], ['plant', 17.2, 17.6]
          ],
          door: [[12, 20.4, 4, 1.6, 'city', MAR_CEM_TX, MAR_CEM_TY + 2.4, 'Ra khỏi Nghĩa trang Liệt sĩ']],
          npc: [
            { n: 'Bác Cựu chiến binh Hùng', x: 10.8 * TS, y: 8.6 * TS, dir: 3, hair: '#cbd5e1', shirt: '#166534', pants: '#14532d', say: ['Chào cháu! Dù ở ngoài đời hay trong thế giới số, thế hệ trẻ không bao giờ được quên các Anh hùng Liệt sĩ đã hy sinh vì độc lập Tổ quốc. Hãy bấm [E] trước Đài Tưởng niệm để dâng hương nhé!'] }
          ]
        };
      }
    }

    // Đăng ký 4 điểm lên Bản đồ dịch chuyển nhanh [M]
    if (typeof WMAP !== 'undefined' && WMAP && Array.isArray(WMAP._z) && typeof GEO !== 'undefined') {
      const addZ = (id, tx, ty, l, s, gp, col, d) => {
        if (WMAP._z.some((z) => z.id === id)) return;
        const x = tx / GEO.W * 380, y = ty / GEO.H * 240;
        WMAP._z.push({ id, open: 1, to: ['city', tx, ty + 2.5], l, s, gp, tx, ty, col, d, x, y, hv: 0, rc: [x - 20, y - 16, 40, 32] });
      };
      addZ('cathedral', CATH_TX, CATH_TY, 'Nhà thờ Lớn Hân Academy', '⛪ Nhà thờ Lớn', 'Khu Văn hóa – Tâm linh', '#475569', 'Kiến trúc Gothic, tháp chuông Noel, rung chuông & gửi điều ước bình an.');
      addZ('pagoda', PAGO_TX, PAGO_TY, 'Chùa An Lạc', '🛕 Chùa An Lạc', 'Khu Văn hóa – Tâm linh', '#b45309', 'Ngôi chùa cổ thanh tịnh, thỉnh Đại Hồng Chung & cầu bình an, thi cử đỗ đạt.');
      addZ('civil_cemetery', CIV_CEM_TX, CIV_CEM_TY, 'Nghĩa trang Nhân dân', '🕊️ Nghĩa trang Nhân dân', 'Khu Tưởng niệm Nam', '#64748b', 'Khuôn viên yên nghỉ thanh tịnh của người dân thành phố.');
      addZ('martyrs_cemetery', MAR_CEM_TX, MAR_CEM_TY, 'Nghĩa trang Liệt sĩ — Tổ quốc Ghi công', '⭐ Nghĩa trang Liệt sĩ', 'Khu Tưởng niệm Nam', '#b91c1c', 'Nơi dâng hương, đặt vòng hoa cúc vàng và mặc niệm tri ân các Anh hùng Liệt sĩ Việt Nam.');
    }
  }

  function placeSacredOnCity(m) {
    if (!m || m.id !== 'city') return;
    const put = (k, tx, ty, toMap, sx, sy, lbl) => {
      if (!KIND[k]) return;
      if (!m.objs.some((o) => o.k === k)) {
        const K = KIND[k];
        const ob = { k, x: (tx + 0.5) * TS, y: (ty + 1) * TS, o: {}, w: K.w, h: K.h };
        m.objs.push(ob);
        m.sol.push([ob.x - K.col[0], ob.y - K.col[1], ob.x + K.col[0], ob.y]);
        if (K.lt) m.lights.push({ x: ob.x + K.lt[0], y: ob.y + K.lt[1], r: K.lt[2], a: K.lt[3] });
      }
      if (Array.isArray(MAPS.city && MAPS.city.door) && !MAPS.city.door.some((d) => d[4] === toMap)) {
        MAPS.city.door.push([tx - 1, ty + 0.6, 3, 1.4, toMap, sx, sy, lbl]);
      }
    };
    put('cathedral_bld', CATH_TX, CATH_TY, 'cathedral', 13, 16.8, 'Vào Nhà thờ Lớn');
    put('pagoda_bld', PAGO_TX, PAGO_TY, 'pagoda', 13, 16.8, 'Vào Chùa An Lạc');
    put('civil_cem_gate', CIV_CEM_TX, CIV_CEM_TY, 'civil_cemetery', 13, 17.0, 'Vào Nghĩa trang Nhân dân');
    put('martyrs_cem_gate', MAR_CEM_TX, MAR_CEM_TY, 'martyrs_cemetery', 14, 19.0, 'Vào Nghĩa trang Liệt sĩ');
  }

  /* --- 2. CÁC MODAL TƯƠNG TÁC TRANG NGHIÊM --- */
  function openCathedralModal() {
    const boxEl = document.getElementById('civic');
    if (!boxEl || !window.HAN_CIVIC) return;
    window.HAN_CIVIC.open = 1; window.HAN_CIVIC.kind = 'cathedral';
    if (typeof ENGINE !== 'undefined') ENGINE.keys = {};

    boxEl.innerHTML =
      '<h3><span>⛪ NHÀ THỜ LỚN HÂN ACADEMY</span><button id="cvX">✕ Đóng</button></h3>' +
      '<div class="card" style="padding:10px">' +
      '<div style="display:flex;gap:6px;flex-wrap:wrap">' +
      '<button id="ctBell" class="on">🔔 Rung chuông Nhà thờ</button>' +
      '<button id="ctWish">🎄 Viết điều ước Giáng sinh & Năm mới 2027</button>' +
      '</div></div>' +
      (tributeState.wishes.length
        ? '<div class="card" style="margin-top:6px;padding:10px"><b>📜 Điều ước gần đây của bạn</b>' +
          tributeState.wishes.slice(0, 4).map((w) => '<div style="font-size:12px;margin-top:4px">✨ ' + esc(w) + '</div>').join('') + '</div>'
        : '');
    boxEl.style.display = 'block';
    boxEl.querySelector('#cvX').onclick = () => window.HAN_CIVIC.close();
    boxEl.querySelector('#ctBell').onclick = () => {
      playBell(330);
      toast('🔔 Tiếng chuông Nhà thờ ngân vang khắp phố mùa Giáng sinh!');
    };
    boxEl.querySelector('#ctWish').onclick = () => {
      const w = (prompt('Nhập điều ước Giáng sinh & Năm mới 2027 của bạn:', 'Chúc gia đình bình an và thi đỗ nguyện vọng 1 năm 2027!') || '').trim();
      if (!w) return;
      tributeState.wishes.unshift(w.slice(0, 140));
      tributeState.wishes = tributeState.wishes.slice(0, 10);
      saveTribute();
      playBell(440);
      toast('🎄 Điều ước của bạn đã được treo lên cây thông Nhà thờ!');
      openCathedralModal();
    };
  }

  function openPagodaModal() {
    const boxEl = document.getElementById('civic');
    if (!boxEl || !window.HAN_CIVIC) return;
    window.HAN_CIVIC.open = 1; window.HAN_CIVIC.kind = 'pagoda';
    if (typeof ENGINE !== 'undefined') ENGINE.keys = {};

    const blessings = [
      'Tâm an vạn sự an — Học hành tấn tới, vững tâm trước mọi kỳ thi.',
      'Gia đạo bình an, sức khỏe dồi dào, gặp nhiều quý nhân phù trợ.',
      'Kiên trì bền chí, công thành danh toại, vạn sự hanh thông.'
    ];
    boxEl.innerHTML =
      '<h3><span>🛕 CHÙA AN LẠC</span><button id="cvX">✕ Đóng</button></h3>' +
      '<div class="card" style="padding:10px">' +
      '<div style="display:flex;gap:6px;flex-wrap:wrap">' +
      '<button id="pgIncense" class="on">🪔 Thắp hương cầu bình an (Miễn phí)</button>' +
      '<button id="pgBell">🔔 Thỉnh Đại Hồng Chung</button>' +
      '<button id="pgBless">🪷 Xin lời chúc bình an</button>' +
      '</div></div>';
    boxEl.style.display = 'block';
    boxEl.querySelector('#cvX').onclick = () => window.HAN_CIVIC.close();
    boxEl.querySelector('#pgIncense').onclick = () => {
      playBell(220);
      toast('🪔 Bạn đã thành tâm dâng hương cầu bình an cho gia đình và thành phố.');
    };
    boxEl.querySelector('#pgBell').onclick = () => {
      playBell(174);
      toast('🔔 Tiếng Đại Hồng Chung trầm ấm lan tỏa khắp không gian thanh tịnh.');
    };
    boxEl.querySelector('#pgBless').onclick = () => {
      toast('🪷 Lời chúc: "' + blessings[Math.floor(Math.random() * blessings.length)] + '"');
    };
  }

  function openMartyrsTributeModal() {
    const boxEl = document.getElementById('civic');
    if (!boxEl || !window.HAN_CIVIC) return;
    window.HAN_CIVIC.open = 1; window.HAN_CIVIC.kind = 'martyrs_tribute';
    if (typeof ENGINE !== 'undefined') ENGINE.keys = {};

    boxEl.innerHTML =
      '<h3><span>⭐ ĐÀI TƯỞNG NIỆM TỔ QUỐC GHI CÔNG</span><button id="cvX">✕ Đóng</button></h3>' +
      '<div class="card" style="padding:11px;border-left:3px solid #dc2626">' +
      '<b>Đời đời nhớ ơn các Anh hùng Liệt sĩ đã hy sinh vì độc lập, tự do của Tổ quốc Việt Nam.</b>' +
      '<div style="font-size:12px;opacity:.9;margin-top:5px">Số lượt dâng hương của bạn: <b>' + tributeState.incenseLit + '</b> · Vòng hoa cúc vàng: <b>' + tributeState.flowersOffered + '</b></div>' +
      '</div>' +
      '<div class="card" style="margin-top:6px;padding:10px;display:flex;gap:7px;flex-wrap:wrap">' +
      '<button id="mtIncense" class="on">🪔 Thắp hương tri ân (Miễn phí)</button>' +
      '<button id="mtFlower" class="on">🌼 Dâng vòng hoa cúc vàng</button>' +
      '<button id="mtSilence">🫡 Dành khoảnh khắc mặc niệm (5 giây)</button>' +
      '</div>' +
      '<div id="mtNote" style="margin-top:8px;font-size:12px;text-align:center;color:#fde047"></div>';

    boxEl.style.display = 'block';
    boxEl.querySelector('#cvX').onclick = () => window.HAN_CIVIC.close();
    boxEl.querySelector('#mtIncense').onclick = () => {
      tributeState.incenseLit++;
      tributeState.martyrsVisits++;
      saveTribute();
      grantGratitudeBadge();
      playBell(260);
      if (typeof ITM !== 'undefined' && ITM.burst) ITM.burst(8, '🪔', '#fde047');
      toast('🪔 Đã thắp nén hương thành kính trước Đài Tưởng niệm Tổ quốc Ghi công.');
      openMartyrsTributeModal();
    };
    boxEl.querySelector('#mtFlower').onclick = () => {
      tributeState.flowersOffered++;
      saveTribute();
      grantGratitudeBadge();
      playBell(294);
      if (typeof ITM !== 'undefined' && ITM.burst) ITM.burst(8, '🌼', '#facc15');
      toast('🌼 Đã đặt vòng hoa cúc vàng trang nghiêm tưởng nhớ các Anh hùng Liệt sĩ.');
      openMartyrsTributeModal();
    };
    boxEl.querySelector('#mtSilence').onclick = () => {
      const note = boxEl.querySelector('#mtNote');
      let sec = 5;
      if (note) note.textContent = '🫡 Đang mặc niệm tưởng nhớ các Anh hùng Liệt sĩ... (' + sec + 's)';
      const iv = setInterval(() => {
        sec--;
        if (sec > 0) {
          if (note) note.textContent = '🫡 Đang mặc niệm tưởng nhớ các Anh hùng Liệt sĩ... (' + sec + 's)';
        } else {
          clearInterval(iv);
          grantGratitudeBadge();
          if (note) note.textContent = '⭐ Xin nghiêng mình kính cẩn tri ân. Đã ghi nhận huy hiệu "Uống nước nhớ nguồn".';
          toast('⭐ Xin nghiêng mình tri ân các Anh hùng Liệt sĩ Việt Nam.');
        }
      }, 1000);
    };
  }

  /* --- 3. HOOK VÀO ENGINE --- */
  registerKindsAndMaps();

  if (typeof ENGINE !== 'undefined') {
    const _ld = ENGINE.load;
    ENGINE.load = function (id, ...a) {
      const r = _ld.call(this, id, ...a);
      placeSacredOnCity(this.m);
      return r;
    };
    if (ENGINE.m) placeSacredOnCity(ENGINE.m);

    const _use = ENGINE.use;
    ENGINE.use = function () {
      const t = this.tg ? this.tg() : null;
      if (t && t.t === 'act' && t.o && typeof KIND !== 'undefined' && KIND[t.o.k]) {
        const ac = KIND[t.o.k].act;
        if (ac === 'open_cathedral') { openCathedralModal(); return; }
        if (ac === 'open_pagoda') { openPagodaModal(); return; }
        if (ac === 'ring_pagoda_bell') { playBell(174); toast('🔔 Tiếng Đại Hồng Chung ngân vang bình an.'); return; }
        if (ac === 'pay_civil_respect') {
          playBell(240);
          toast('🕊️ Đã đặt cành hoa trắng và thắp nén hương cầu bình an cho người đã khuất.');
          return;
        }
        if (ac === 'open_martyrs_tribute') { openMartyrsTributeModal(); return; }
        if (ac === 'open_ancestral_tomb') {
          if (window.HAN_HOME_ALTAR && window.HAN_HOME_ALTAR.openTomb) { window.HAN_HOME_ALTAR.openTomb(); return; }
          playBell(240); toast('🕯️ Đã thắp hương kính viếng Mộ Tổ dòng họ.'); return;
        }
      }
      return _use.apply(this, arguments);
    };
  }

  window.HAN_SACRED = { openCathedral: openCathedralModal, openPagoda: openPagodaModal, openMartyrs: openMartyrsTributeModal };
})();