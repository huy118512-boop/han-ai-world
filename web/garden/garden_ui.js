(() => {
  'use strict';
  if (window.GardenUI) return;

  const core = window.GardenCore;
  const render = window.GardenRender;
  const audio = window.GardenAudio;
  const social = window.GardenSocial;
  const $ = (id) => document.getElementById(id);

  let selectedPlotIdx = null;
  let plantKindTab = 'tree';
  let familyFilter = 'all';
  let moodFilter = 'all';
  let searchQuery = '';
  let breathTimer = 0;
  let pomoTimer = 0;
  let toastTimer = 0;
  let paused = false;

  function toast(msg) {
    const el = $('gToast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('is-on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('is-on'), 2800);
  }

  function esc(s) {
    return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function syncHud() {
    const st = core.state;
    const now = new Date();
    const m = core.getMoodObj();
    if ($('gClockBadge')) $('gClockBadge').textContent = '🕒 ' + String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0');
    if ($('gWaterBadge')) $('gWaterBadge').textContent = '💧 ' + st.water;
    if ($('gSunBadge')) $('gSunBadge').textContent = '☀️ ' + st.sunDrops;
    if ($('gXuBadge')) $('gXuBadge').textContent = '💰 ' + core.getWalletXu();
    if ($('gMoodIcon')) $('gMoodIcon').textContent = m.icon;
    if ($('gMoodText')) $('gMoodText').textContent = m.label;
    if ($('gAudioBtn')) $('gAudioBtn').textContent = audio.isEnabled() ? '🔊' : '🔇';

    const vb = $('gVisitBanner');
    if (vb) {
      vb.hidden = !st.visitingFriend;
      if (st.visitingFriend && $('gVisitLabel')) {
        $('gVisitLabel').textContent = '🌿 Đang thăm vườn của @' + st.visitingFriend.username;
      }
    }
  }

  function hidePopover() { const p = $('gPlantPopover'); if (p) p.hidden = true; }
  function openSheet(title, html) {
    hidePopover();
    const sh = $('gSheet');
    if (!sh) return;
    $('gSheetTitle').textContent = title;
    $('gSheetBody').innerHTML = html;
    sh.hidden = false;
  }
  function closeSheet() {
    const sh = $('gSheet');
    if (sh) sh.hidden = true;
    document.querySelectorAll('.g-dock-btn').forEach((b) => b.classList.remove('is-active'));
  }

  function paintSpeciesThumbs() {
    document.querySelectorAll('canvas[data-thumb]').forEach((cv) => {
      const spr = render.buildPlantSprite(cv.dataset.thumb, 5);
      const g = cv.getContext('2d');
      g.clearRect(0, 0, cv.width, cv.height);
      g.drawImage(spr, 0, 0, cv.width, cv.height);
    });
  }

  function renderPlantPicker(targetPlotIdx, isCodex) {
    if (targetPlotIdx != null) {
      selectedPlotIdx = targetPlotIdx;
      plantKindTab = core.state.plots[targetPlotIdx]?.slotKind || 'tree';
      familyFilter = 'all';
    }
    const families = plantKindTab === 'tree' ? core.TREE_FAMILIES : core.FLOWER_FAMILIES;
    const list = core.SPECIES_LIST.filter((sp) => {
      if (sp.kind !== plantKindTab) return false;
      if (familyFilter !== 'all' && sp.family !== familyFilter) return false;
      if (moodFilter !== 'all' && sp.mood !== moodFilter) return false;
      if (searchQuery && !sp.name.toLowerCase().includes(searchQuery.toLowerCase())) return false;
      return true;
    });

    const html = `
      <div class="g-filter-row">
        <button type="button" class="g-chip ${plantKindTab === 'tree' ? 'is-on' : ''}" data-kind="tree">🌳 Cây (100)</button>
        <button type="button" class="g-chip ${plantKindTab === 'flower' ? 'is-on' : ''}" data-kind="flower">🌸 Hoa (100)</button>
        <select class="g-select" id="gFamilySel" style="max-width:170px">
          <option value="all">Tất cả 10 họ</option>
          ${families.map((f) => `<option value="${f.id}" ${familyFilter === f.id ? 'selected' : ''}>${esc(f.name)}</option>`).join('')}
        </select>
        <input type="search" class="g-input" id="gSpeciesSearch" value="${esc(searchQuery)}" placeholder="Tìm trong 200 loài..." style="max-width:190px">
      </div>
      <div class="g-filter-row">
        <button type="button" class="g-chip ${moodFilter === 'all' ? 'is-on' : ''}" data-mfilter="all">Mọi tâm trạng (${list.length})</button>
        ${core.MOODS.map((m) => `<button type="button" class="g-chip ${moodFilter === m.id ? 'is-on' : ''}" data-mfilter="${m.id}">${m.icon} ${m.label}</button>`).join('')}
      </div>
      <div class="g-species-grid">
        ${list.map((sp) => `
          <div class="g-species-card" ${isCodex ? '' : `data-pick-species="${sp.id}"`}>
            <canvas width="144" height="144" data-thumb="${sp.id}"></canvas>
            <div class="g-species-name">${esc(sp.name)}</div>
            <div class="g-species-meta">${sp.price} Xu · ${esc(sp.familyName)}</div>
          </div>`).join('')}
      </div>`;
    openSheet(isCodex ? '📖 Sổ tay 200 loài thực vật' : '🌱 Chọn hạt giống (100 Cây · 100 Hoa)', html);
    paintSpeciesThumbs();

    const body = $('gSheetBody');
    body.querySelectorAll('[data-kind]').forEach((b) => b.addEventListener('click', () => { plantKindTab = b.dataset.kind; familyFilter = 'all'; renderPlantPicker(selectedPlotIdx, isCodex); }));
    body.querySelector('#gFamilySel')?.addEventListener('change', (e) => { familyFilter = e.target.value; renderPlantPicker(selectedPlotIdx, isCodex); });
    body.querySelectorAll('[data-mfilter]').forEach((b) => b.addEventListener('click', () => { moodFilter = b.dataset.mfilter; renderPlantPicker(selectedPlotIdx, isCodex); }));
    body.querySelector('#gSpeciesSearch')?.addEventListener('input', (e) => { searchQuery = e.target.value || ''; renderPlantPicker(selectedPlotIdx, isCodex); });
    if (!isCodex) {
      body.querySelectorAll('[data-pick-species]').forEach((card) => {
        card.addEventListener('click', () => {
          const idx = selectedPlotIdx != null ? selectedPlotIdx : core.state.plots.findIndex((p) => !p.plant && p.slotKind === plantKindTab);
          if (idx < 0) return toast('Đã đầy ô trồng loại này.');
          const res = core.plantSeed(idx, card.dataset.pickSpecies);
          toast(res.msg);
          if (res.ok) closeSheet();
        });
      });
    }
  }


  function renderGraphicsSheet() {
    const cur = core.state.graphicsTier || 'ultra25d';
    const html = `
      <div class="g-row-card">
        <span>Chọn mức đồ họa phù hợp với thiết bị (từ <b>2D Dỏm</b> siêu nhẹ tới <b>2.5D Xịn Ultra</b> sắc nét 60 FPS):</span>
      </div>
      <div class="g-qual-grid">
        ${core.GRAPHICS_TIERS.map((t) => `
          <button type="button" class="g-qual-card ${t.id === cur ? 'is-on' : ''}" data-pick-tier="${t.id}">
            <b>${t.icon} ${esc(t.label)}</b>
            <small>${esc(t.desc)}</small>
          </button>`).join('')}
      </div>`;
    openSheet('⚙️ Cài đặt Đồ họa (2D Dỏm → 2.5D Xịn)', html);
    $('gSheetBody').querySelectorAll('[data-pick-tier]').forEach((b) => {
      b.addEventListener('click', () => {
        core.setGraphicsTier(b.dataset.pickTier);
        render.clearCache?.();
        const t = core.getGraphicsTierObj();
        toast(t.icon + ' Đã chuyển đồ họa sang: ' + t.label);
        renderGraphicsSheet();
      });
    });
  }

  function renderMoodPicker() {
    const cur = core.state.mood;
    const html = `<div class="g-mood-grid">
      ${core.MOODS.map((m) => `
        <button type="button" class="g-mood-card ${m.id === cur ? 'is-on' : ''}" data-set-mood="${m.id}">
          <span>${m.icon}</span><b>${m.label}</b><small>${esc(m.tip)}</small>
        </button>`).join('')}
    </div>`;
    openSheet('Check-in tâm trạng 1 chạm', html);
    $('gSheetBody').querySelectorAll('[data-set-mood]').forEach((b) => {
      b.addEventListener('click', () => { core.setMood(b.dataset.setMood); toast('Đã đổi thời tiết theo tâm trạng.'); closeSheet(); });
    });
  }

  function renderReleaseSheet(startMode) {
    const mode = startMode || 'lantern';
    const html = `
      <div class="g-filter-row">
        <button type="button" class="g-chip ${mode === 'lantern' ? 'is-on' : ''}" data-rel-mode="lantern">🏮 Đèn Trời</button>
        <button type="button" class="g-chip ${mode === 'breath' ? 'is-on' : ''}" data-rel-mode="breath">🌬️ Hít thở 4-4-4-4</button>
        <button type="button" class="g-chip ${mode === 'pomo' ? 'is-on' : ''}" data-rel-mode="pomo">🍅 Pomodoro</button>
        <button type="button" class="g-chip ${mode === 'journal' ? 'is-on' : ''}" data-rel-mode="journal">📓 Nhật ký</button>
      </div>
      <div id="gRelPanel"></div>`;
    openSheet('✨ Góc Tĩnh Tâm & Giải Tỏa', html);
    const body = $('gSheetBody');
    const panel = $('gRelPanel');

    const showTab = (m) => {
      body.querySelectorAll('[data-rel-mode]').forEach((b) => b.classList.toggle('is-on', b.dataset.relMode === m));
      if (m === 'lantern') {
        panel.innerHTML = `<textarea class="g-textarea" id="gLanternInput" rows="3" placeholder="Gõ điều đang làm bạn nặng lòng để thả lên bầu trời (chỉ lưu trên máy)..."></textarea>
          <div class="g-filter-row" style="margin-top:8px"><button type="button" class="g-btn-primary" id="gSendLanternBtn">🏮 Thả đèn lên trời</button></div>`;
        panel.querySelector('#gSendLanternBtn')?.addEventListener('click', () => {
          const res = core.releaseLantern($('gLanternInput')?.value || '');
          if (!res.ok) return toast(res.msg);
          if (!res.safe) alert(res.supportMsg);
          else toast(res.msg);
          closeSheet();
        });
      } else if (m === 'breath') {
        panel.innerHTML = `
          <div class="g-breath-ring" id="gBreathRing"><b id="gBreathPhase">Hít vào 4s</b><small id="gBreathSec">60s</small></div>
          <div class="g-filter-row" style="justify-content:center">
            <button type="button" class="g-btn-primary" id="gStartBreathBtn">Bắt đầu 60 giây (4-4-4-4)</button>
          </div>`;
        panel.querySelector('#gStartBreathBtn')?.addEventListener('click', () => {
          clearInterval(breathTimer);
          let elapsed = 0;
          const ring = $('gBreathRing'), phase = $('gBreathPhase'), sec = $('gBreathSec');
          const updatePhase = () => {
            const step = Math.floor((elapsed % 16) / 4);
            const labels = ['Hít vào 4s', 'Giữ hơi 4s', 'Thở ra 4s', 'Thả lỏng 4s'];
            if (phase) phase.textContent = labels[step];
            if (ring) ring.classList.toggle('is-expand', step === 0 || step === 1);
            if (sec) sec.textContent = (60 - elapsed) + 's';
          };
          updatePhase();
          breathTimer = setInterval(() => {
            elapsed += 1;
            if (elapsed >= 60) {
              clearInterval(breathTimer);
              const r = core.claimBreathReward();
              toast(r.msg); closeSheet();
            } else updatePhase();
          }, 1000);
        });
      } else if (m === 'pomo') {
        panel.innerHTML = `
          <div class="g-row-card">
            <div><b>🍅 Phiên tập trung Pomodoro</b><br><small style="color:#bae6fd">Hoàn thành nhận +20 Giọt Nắng (tối đa 5 lần/ngày)</small></div>
            <b id="gPomoClock" style="font-size:20px;color:#fde047">25:00</b>
          </div>
          <div class="g-filter-row" style="margin-top:8px">
            <button type="button" class="g-btn-primary" id="gPomo25Btn">▶️ 25 phút</button>
            <button type="button" class="g-btn-ghost" id="gPomo5Btn">⚡ Test nhanh 1 phút</button>
          </div>`;
        const runPomo = (secs) => {
          clearInterval(pomoTimer);
          let left = secs;
          const paint = () => {
            if ($('gPomoClock')) $('gPomoClock').textContent = String(Math.floor(left / 60)).padStart(2, '0') + ':' + String(left % 60).padStart(2, '0');
          };
          paint();
          pomoTimer = setInterval(() => {
            left -= 1; paint();
            if (left <= 0) { clearInterval(pomoTimer); const r = core.claimPomodoroReward(); toast(r.msg); }
          }, 1000);
        };
        panel.querySelector('#gPomo25Btn')?.addEventListener('click', () => runPomo(25 * 60));
        panel.querySelector('#gPomo5Btn')?.addEventListener('click', () => runPomo(60));
      } else {
        const listHtml = core.state.journal.slice(0, 6).map((j) => `<div class="g-row-card"><div><b>${esc(j.at)}</b><div>${esc(j.text)}</div></div></div>`).join('');
        panel.innerHTML = `<textarea class="g-textarea" id="gJournalInput" rows="2" placeholder="Viết 1 dòng nhật ký cảm xúc (lưu riêng trên máy, +15 Nước)..."></textarea>
          <div class="g-filter-row" style="margin:8px 0"><button type="button" class="g-btn-primary" id="gSaveJournalBtn">💾 Lưu nhật ký</button></div>
          <div style="display:flex;flex-direction:column;gap:6px">${listHtml || '<small style="color:#94a3b8">Chưa có dòng nhật ký nào.</small>'}</div>`;
        panel.querySelector('#gSaveJournalBtn')?.addEventListener('click', () => {
          const res = core.addJournalEntry($('gJournalInput')?.value || '');
          if (!res.ok) return toast(res.msg);
          if (!res.safe) alert(res.supportMsg);
          else toast(res.msg);
          showTab('journal');
        });
      }
    };

    body.querySelectorAll('[data-rel-mode]').forEach((b) => b.addEventListener('click', () => showTab(b.dataset.relMode)));
    showTab(mode);
  }

  function renderSceneAndShopSheet() {
    const st = core.state;
    const html = `
      <div class="g-filter-row"><span class="g-chip is-on">🏞️ 12 Bối cảnh khu vườn</span></div>
      <div class="g-mood-grid">
        ${core.SCENES.map((sc) => {
          const unlocked = st.unlockedScenes.includes(sc.id);
          return `<button type="button" class="g-mood-card ${sc.id === st.sceneId ? 'is-on' : ''}" data-pick-scene="${sc.id}">
            <span>${unlocked ? '🏞️' : '🔒'}</span><b>${esc(sc.label)}</b>
            <small>${sc.id === st.sceneId ? 'Đang dùng' : (unlocked ? 'Đã mở' : sc.price + ' Xu')}</small>
          </button>`;
        }).join('')}
      </div>
      <div class="g-filter-row" style="margin-top:6px"><span class="g-chip is-on">🛍️ Cửa hàng trang trí & Thú cưng</span></div>
      <div class="g-mood-grid">
        ${core.DECOR_SHOP.map((d) => {
          const owned = st.ownedDecor.includes(d.id);
          return `<button type="button" class="g-mood-card ${owned ? 'is-on' : ''}" data-buy-decor="${d.id}">
            <b>${esc(d.name)}</b><small>${owned ? 'Đã đặt trong vườn' : d.price + ' Xu'}</small>
          </button>`;
        }).join('')}
      </div>`;
    openSheet('🏞️ Bối cảnh (12) & Cửa hàng trang trí', html);
    $('gSheetBody').querySelectorAll('[data-pick-scene]').forEach((b) => {
      b.addEventListener('click', () => { const r = core.unlockOrSelectScene(b.dataset.pickScene); toast(r.msg); renderSceneAndShopSheet(); });
    });
    $('gSheetBody').querySelectorAll('[data-buy-decor]').forEach((b) => {
      b.addEventListener('click', () => { const r = core.buyDecor(b.dataset.buyDecor); toast(r.msg); renderSceneAndShopSheet(); });
    });
  }

  function renderSocialSheet() {
    const html = `
      <div class="g-row-card">
        <div style="flex:1">
          <b>🤝 Ghé thăm vườn bạn bè</b><br>
          <small style="color:#bae6fd">Chỉ hiện cây và cảnh — nhật ký & tâm trạng luôn riêng tư.</small>
        </div>
      </div>
      <div class="g-filter-row">
        <input type="text" class="g-input" id="gFriendUserIn" placeholder="Nhập @username bạn bè (vd: trung, minh)..." style="flex:1">
        <button type="button" class="g-btn-primary" id="gVisitGoBtn">🌿 Ghé thăm</button>
      </div>
      <div class="g-filter-row"><span class="g-chip is-on">💌 Mẫu thiệp chúc có sẵn (chống spam)</span></div>
      ${social.GREETING_TEMPLATES.map((t, i) => `<div class="g-row-card"><span>${esc(t)}</span></div>`).join('')}`;
    openSheet('🤝 Bạn bè & Tưới hộ', html);
    $('gVisitGoBtn')?.addEventListener('click', async () => {
      const r = await social.visitFriend($('gFriendUserIn')?.value || '');
      toast(r.msg);
      if (r.ok) closeSheet();
    });
  }

  function showPlantPopover(plotIdx, clientX, clientY) {
    const plot = core.state.plots[plotIdx];
    if (!plot || !plot.plant) return;
    selectedPlotIdx = plotIdx;
    const sp = core.getSpecies(plot.plant.speciesId);
    const pop = $('gPlantPopover');
    if (!pop) return;
    $('gPopTitle').textContent = sp.name;
    $('gPopSub').textContent = 'Cấp ' + plot.plant.stage + '/5 · ' + (plot.plant.dormant ? 'Đang ngủ đông (chạm chăm để thức dậy)' : sp.familyName);
    $('gPopBarFill').style.width = Math.min(100, (plot.plant.stage / 5) * 100) + '%';
    const ready = plot.plant.stage >= 5;
    $('gActHarvest').hidden = !ready;
    $('gActToCity').hidden = !ready;
    pop.style.left = Math.max(130, Math.min(window.innerWidth - 130, clientX)) + 'px';
    pop.style.top = Math.max(96, clientY) + 'px';
    pop.hidden = false;
  }

  function bindEvents() {
    $('gMoodOpenBtn')?.addEventListener('click', renderMoodPicker);
    $('gAudioBtn')?.addEventListener('click', () => {
      const on = audio.toggle();
      syncHud();
      toast(on ? '🔊 Đã bật âm thanh khu vườn!' : '🔇 Đã tắt âm thanh.');
    });
    $('gPerfBtn')?.addEventListener('click', renderGraphicsSheet);
    $('gSheetClose')?.addEventListener('click', closeSheet);

    $('gVisitWaterBtn')?.addEventListener('click', () => toast(social.helpWaterFriend().msg));
    $('gVisitCardBtn')?.addEventListener('click', () => {
      const html = social.GREETING_TEMPLATES.map((t, i) => `<button type="button" class="g-row-card" style="width:100%;cursor:pointer;color:#fff;text-align:left" data-send-card="${i}">${esc(t)}</button>`).join('');
      openSheet('💌 Chọn thiệp chúc treo lên cây', html);
      $('gSheetBody').querySelectorAll('[data-send-card]').forEach((b) => {
        b.addEventListener('click', () => { toast(social.sendGreetingCard(b.dataset.sendCard).msg); closeSheet(); });
      });
    });
    $('gVisitBackBtn')?.addEventListener('click', () => { social.leaveFriendGarden(); toast('🏠 Đã quay về khu vườn của bạn.'); });

    document.querySelectorAll('.g-dock-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tab = btn.dataset.gTab;
        document.querySelectorAll('.g-dock-btn').forEach((b) => b.classList.toggle('is-active', b === btn));
        if (tab === 'plant') renderPlantPicker(null, false);
        else if (tab === 'release') renderReleaseSheet('lantern');
        else if (tab === 'scene') renderSceneAndShopSheet();
        else if (tab === 'social') renderSocialSheet();
        else if (tab === 'codex') renderPlantPicker(null, true);
      });
    });

    const careAction = (act) => {
      if (selectedPlotIdx == null) return;
      const res = core.carePlant(selectedPlotIdx, act);
      toast(res.msg || (res.leveledUp ? '✨ Cây đã lên Cấp ' + res.stage + '!' : 'Đã chăm sóc!'));
      hidePopover();
    };
    $('gActWater')?.addEventListener('click', () => careAction('water'));
    $('gActSun')?.addEventListener('click', () => careAction('sun'));
    $('gActPrune')?.addEventListener('click', () => careAction('prune'));
    $('gActHarvest')?.addEventListener('click', () => { if (selectedPlotIdx != null) { toast(core.harvestPlant(selectedPlotIdx, false).msg); hidePopover(); } });
    $('gActToCity')?.addEventListener('click', () => { if (selectedPlotIdx != null) { toast(core.harvestPlant(selectedPlotIdx, true).msg); hidePopover(); } });

    const canvas = $('gardenCanvas');
    canvas?.addEventListener('pointermove', (e) => {
      const rect = canvas.getBoundingClientRect();
      render.setPointer((e.clientX - rect.left) / rect.width, (e.clientY - rect.top) / rect.height);
    });
    canvas?.addEventListener('click', (e) => {
      if (core.state.visitingFriend) return;
      const rect = canvas.getBoundingClientRect();
      const nx = (e.clientX - rect.left) / rect.width;
      const ny = (e.clientY - rect.top) / rect.height;

      // 1. Chạm vật dụng chăm cây & Góc tĩnh tâm của bối cảnh
      const sc = core.getSceneObj();
      if (Math.hypot(sc.toolPos[0] - nx, sc.toolPos[1] - ny) < 0.08) { toast(core.useSceneTool().msg); return; }
      if (Math.hypot(sc.calmPos[0] - nx, sc.calmPos[1] - ny) < 0.08) { renderReleaseSheet('breath'); return; }

      // 2. Chạm thú cưng (mèo)
      if (core.state.ownedDecor.includes('deco_cat') && Math.hypot(0.28 - nx, 0.85 - ny) < 0.06) {
        audio.play('pet'); toast('🐱 Mèo Mướp kêu grừ grừ thích thú!'); return;
      }

      // 3. Chạm ô đất trồng cây / hoa
      let hit = -1, best = 0.085;
      core.state.plots.forEach((p, idx) => {
        const d = Math.hypot(p.nx - nx, p.ny - ny);
        if (d < best) { best = d; hit = idx; }
      });
      if (hit < 0) return hidePopover();
      if (core.state.plots[hit].plant) showPlantPopover(hit, e.clientX, e.clientY);
      else renderPlantPicker(hit, false);
    });

    // Onboarding 3 bước
    const steps = [
      ['Bước 1/3', 'Check-in tâm trạng', 'Chọn 1 trong 5 cảm xúc ở góc trên phải để bầu trời và thời tiết phản chiếu bạn.'],
      ['Bước 2/3', 'Trồng 100 Cây & 100 Hoa', 'Chạm vào ô đất trống để chọn hạt giống từ kho 200 loài thực vật.'],
      ['Bước 3/3', 'Góc tĩnh tâm & Dụng cụ', 'Chạm vật dụng bên trái để lấy nước, chạm Góc tĩnh tâm bên phải để Hít thở 4-4-4-4 hoặc bật Pomodoro.']
    ];
    let stepIdx = 0;
    const ob = $('gOnboarding');
    if (ob && !core.state.onboarded) {
      ob.hidden = false;
      const paintStep = () => {
        $('gOnboardStep').textContent = steps[stepIdx][0];
        $('gOnboardTitle').textContent = steps[stepIdx][1];
        $('gOnboardDesc').textContent = steps[stepIdx][2];
      };
      paintStep();
      $('gOnboardNext')?.addEventListener('click', () => {
        stepIdx += 1;
        if (stepIdx >= steps.length) { ob.hidden = true; core.state.onboarded = true; core.save(); }
        else paintStep();
      });
      $('gOnboardSkip')?.addEventListener('click', () => { ob.hidden = true; core.state.onboarded = true; core.save(); });
    }

    if (core.state.wokeUpFromDormant) {
      setTimeout(() => toast('🌿 Chào mừng bạn quay lại! Cây đã ngủ đông an toàn, chạm để đánh thức nhé.'), 600);
    }

    document.addEventListener('visibilitychange', () => { paused = document.hidden; });
    core.subscribe(syncHud);
    syncHud();
  }

  function loop(now) {
    if (!paused) render.renderFrame($('gardenCanvas'), now);
    requestAnimationFrame(loop);
  }

  window.addEventListener('DOMContentLoaded', () => {
    bindEvents();
    requestAnimationFrame(loop);
  });
})();
