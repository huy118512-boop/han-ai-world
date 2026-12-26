(() => {
  "use strict";

  /*
   * TÀI KHOẢN — menu avatar (góc phải header), Hồ sơ, Cài đặt, Trợ giúp, Đăng xuất.
   * index.html đã có đủ HTML/CSS cho các phần này nhưng chưa có JS nào gắn vào,
   * nên bấm avatar không có phản ứng. File này bổ sung phần đó.
   * Nạp SAU app.js (dùng authFetch/clearAuthSession/showToast của app.js nếu có).
   */

  const TOKEN_KEY = "giahan_auth_token_v1";
  const USER_KEY = "giahan_auth_user_v1";
  const AVATAR_MAX_CHARS = 700_000; // backend giới hạn 750_000
  const AVATAR_SIZE = 256;

  const $ = (id) => document.getElementById(id);
  const state = { profile: null, pendingAvatar: undefined, loading: null };

  // API_BASE do app.js khai báo (const toàn cục); đặt tên khác để không bị TDZ/shadow.
  const BASE = (() => {
    try { return typeof API_BASE === "string" && API_BASE ? API_BASE : location.origin; }
    catch (_) { return location.origin; }
  })();

  function toast(msg) {
    if (typeof window.showToast === "function") return window.showToast(msg);
    try { if (typeof showToast === "function") return showToast(msg); } catch (_) {}
  }

  async function api(path, opts = {}) {
    const token = localStorage.getItem(TOKEN_KEY) || "";
    const headers = new Headers(opts.headers || {});
    if (opts.body && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
    if (token) headers.set("Authorization", "Bearer " + token);
    const res = await fetch(BASE + path, { ...opts, headers, credentials: "same-origin" });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.detail || `Lỗi ${res.status}`);
    return data;
  }

  function cachedUser() {
    try { return JSON.parse(localStorage.getItem(USER_KEY) || "null"); } catch (_) { return null; }
  }

  /* ---------- hiển thị avatar / tên ---------- */
  function paintAvatar(el, profile) {
    if (!el) return;
    const name = (profile?.display_name || profile?.username || "H").trim();
    const url = profile?.avatar_data_url;
    if (url) {
      el.textContent = "";
      const img = document.createElement("img");
      img.src = url;
      img.alt = "Avatar";
      img.style.cssText = "width:100%;height:100%;object-fit:cover;border-radius:inherit;display:block";
      img.onerror = () => { img.remove(); el.textContent = name.slice(0, 1).toUpperCase(); };
      el.appendChild(img);
    } else {
      el.textContent = name.slice(0, 1).toUpperCase() || "H";
    }
  }

  function paintAll() {
    const p = state.profile || cachedUser() || {};
    paintAvatar($("accountMenuAvatar"), p);
    paintAvatar($("accountMenuAvatarLarge"), p);
    const dn = $("accountMenuDisplayName");
    const un = $("accountMenuUsername");
    if (dn) dn.textContent = p.display_name || p.username || "Tài khoản";
    if (un) un.textContent = p.username ? "@" + p.username : "@username";
  }

  async function loadProfile(force = false) {
    if (!localStorage.getItem(TOKEN_KEY)) { state.profile = null; paintAll(); return null; }
    if (state.loading && !force) return state.loading;
    state.loading = (async () => {
      try {
        const d = await api("/api/profile", { cache: "no-store" });
        state.profile = d.profile;
      } catch (_) {
        // giữ dữ liệu cũ / cache; không làm hỏng UI khi mạng lỗi
      } finally {
        state.loading = null;
        paintAll();
      }
      return state.profile;
    })();
    return state.loading;
  }

  /* ---------- menu ---------- */
  function menuOpen() { return $("accountMenu")?.classList.contains("open"); }
  function setMenu(open) {
    $("accountMenu")?.classList.toggle("open", open);
    $("accountMenuBtn")?.setAttribute("aria-expanded", open ? "true" : "false");
    if (open) { paintAll(); void loadProfile(); }
  }

  /* ---------- modal helper ---------- */
  const openModal = (el) => el?.classList.add("open");
  const closeModal = (el) => el?.classList.remove("open");

  /* ---------- hồ sơ ---------- */
  function fillProfileForm() {
    const p = state.profile || cachedUser() || {};
    state.pendingAvatar = undefined;
    paintAvatar($("profileAvatarPreview"), p);
    const name = $("profileDisplayName");
    if (name) name.value = p.display_name || p.username || "";
    const un = $("profileUsername");
    if (un) un.textContent = p.username ? "@" + p.username : "@username";
    setProfileStatus("");
  }

  function setProfileStatus(text, ok = true) {
    const s = $("profileSaveStatus");
    if (!s) return;
    s.textContent = text;
    s.className = "admin-status " + (text ? (ok ? "success" : "error") : "");
  }

  async function openProfile() {
    setMenu(false);
    fillProfileForm();
    openModal($("profileModal"));
    await loadProfile(true);
    if (!state.pendingAvatar) fillProfileForm();
  }

  function fileToAvatarDataUrl(file) {
    return new Promise((resolve, reject) => {
      if (!file || !file.type.startsWith("image/")) return reject(new Error("Hãy chọn một file ảnh."));
      const reader = new FileReader();
      reader.onerror = () => reject(new Error("Không đọc được ảnh."));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error("Ảnh không hợp lệ."));
        img.onload = () => {
          const side = Math.min(img.width, img.height);
          const sx = (img.width - side) / 2;
          const sy = (img.height - side) / 2;
          const canvas = document.createElement("canvas");
          canvas.width = canvas.height = AVATAR_SIZE;
          canvas.getContext("2d").drawImage(img, sx, sy, side, side, 0, 0, AVATAR_SIZE, AVATAR_SIZE);
          let q = 0.86;
          let out = canvas.toDataURL("image/jpeg", q);
          while (out.length > AVATAR_MAX_CHARS && q > 0.4) {
            q -= 0.1;
            out = canvas.toDataURL("image/jpeg", q);
          }
          if (out.length > AVATAR_MAX_CHARS) return reject(new Error("Ảnh hơi lớn, hãy chọn ảnh nhỏ hơn."));
          resolve(out);
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  async function onAvatarPicked(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    try {
      const dataUrl = await fileToAvatarDataUrl(file);
      state.pendingAvatar = dataUrl;
      paintAvatar($("profileAvatarPreview"), { ...(state.profile || {}), avatar_data_url: dataUrl });
      setProfileStatus("Đã chọn ảnh. Bấm “Lưu hồ sơ” để áp dụng.");
    } catch (e) {
      setProfileStatus(e.message || "Không xử lý được ảnh.", false);
    }
  }

  async function saveProfile() {
    const btn = $("saveProfileBtn");
    const displayName = ($("profileDisplayName")?.value || "").trim();
    const body = { display_name: displayName };
    // Backend ghi avatar = None nếu thiếu field, nên luôn gửi lại ảnh hiện có.
    body.avatar_data_url = state.pendingAvatar !== undefined
      ? state.pendingAvatar
      : (state.profile?.avatar_data_url ?? null);
    if (btn) btn.disabled = true;
    setProfileStatus("Đang lưu…");
    try {
      const d = await api("/api/profile", { method: "POST", body: JSON.stringify(body) });
      state.profile = d.profile;
      state.pendingAvatar = undefined;
      paintAll();
      paintAvatar($("profileAvatarPreview"), state.profile);
      setProfileStatus("Đã lưu hồ sơ.");
      toast("Đã lưu hồ sơ");
    } catch (e) {
      setProfileStatus(e.message || "Không lưu được hồ sơ.", false);
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  /* ---------- đăng xuất ---------- */
  async function logout() {
    setMenu(false);
    try { await api("/api/auth/logout", { method: "POST" }); } catch (_) {}
    state.profile = null;
    try { if (typeof clearAuthSession === "function") clearAuthSession(); else {
      localStorage.removeItem(TOKEN_KEY); localStorage.removeItem(USER_KEY); location.reload();
    } } catch (_) { localStorage.removeItem(TOKEN_KEY); localStorage.removeItem(USER_KEY); location.reload(); }
    paintAll();
    toast("Đã đăng xuất khỏi Hân");
  }

  /* ---------- gắn sự kiện ---------- */
  function init() {
    const btn = $("accountMenuBtn");
    if (!btn) return;
    btn.setAttribute("aria-haspopup", "menu");
    btn.setAttribute("aria-expanded", "false");

    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      setMenu(!menuOpen());
    });

    document.addEventListener("click", (e) => {
      if (!menuOpen()) return;
      const menu = $("accountMenu");
      if (menu && !menu.contains(e.target) && !btn.contains(e.target)) setMenu(false);
    });

    document.addEventListener("keydown", (e) => {
      if (e.key !== "Escape") return;
      if (menuOpen()) setMenu(false);
      closeModal($("profileModal"));
    });

    $("accountMenuProfileBtn")?.addEventListener("click", openProfile);
    $("accountMenuSettingsBtn")?.addEventListener("click", () => {
      setMenu(false);
      $("settingsBtn")?.click(); // dùng đúng handler mở Cài đặt sẵn có của app.js
    });
    $("accountMenuHelpBtn")?.addEventListener("click", () => {
      setMenu(false);
      openModal($("aboutModal"));
    });
    $("accountMenuLogoutBtn")?.addEventListener("click", logout);

    $("closeProfile")?.addEventListener("click", () => closeModal($("profileModal")));
    $("profileModal")?.addEventListener("click", (e) => {
      if (e.target === $("profileModal")) closeModal($("profileModal"));
    });
    $("closeAbout")?.addEventListener("click", () => closeModal($("aboutModal")));
    $("aboutModal")?.addEventListener("click", (e) => {
      if (e.target === $("aboutModal")) closeModal($("aboutModal"));
    });

    const pick = () => $("profileAvatarInput")?.click();
    $("profileAvatarPreview")?.addEventListener("click", pick);
    $("chooseProfileAvatarBtn")?.addEventListener("click", pick);
    $("profileAvatarInput")?.addEventListener("change", onAvatarPicked);
    $("saveProfileBtn")?.addEventListener("click", saveProfile);

    paintAll();
    void loadProfile();
  }

  window.taiKhoan = { reload: () => loadProfile(true), openProfile };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
})();
