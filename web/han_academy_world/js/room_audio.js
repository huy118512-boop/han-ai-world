(() => {
  'use strict';
  if (window.HAN_ROOM_AUDIO) return;

  const STORAGE_KEY = 'han_room_audio_v5';
  const CUSTOM_KEY = 'han_room_audio_custom_v3';
  const REPO_BASE_RAW = 'https://raw.githubusercontent.com/huy118512-boop/han-assets/ch%C3%ADnh/';
  const REPO_BASE_CDN = 'https://cdn.jsdelivr.net/gh/huy118512-boop/han-assets@ch%C3%ADnh/';
  const AMBIENT_DIR = 'âm thanh/môi trường xung quanh/';

  // ===== 1. CÒI HÚ XE ƯU TIÊN / NHÀ NƯỚC (5 LOẠI · CÔNG TẮC BẬT/TẮT LẶP LIÊN TỤC · PHÍM [J]) =====
  const SIREN_CATALOG = {
    siren_police:     { label: '🚔 Còi hú Công an / CSCĐ',      file: 'coi-hu-cong-an.mp3',     vol: 0.65, f1: 680, f2: 920, speed: 320 },
    siren_gov:        { label: '🏛️ Còi hú Xe Nhà nước',         file: 'coi-hu-nha-nuoc.mp3',    vol: 0.62, f1: 580, f2: 860, speed: 380 },
    siren_ambulance:  { label: '🚑 Còi hú Xe Cứu thương 115',   file: 'coi-hu-cuu-thuong.mp3',  vol: 0.65, f1: 660, f2: 880, speed: 480 },
    siren_fire:       { label: '🚒 Còi hú Xe Cứu hỏa',          file: 'coi-hu-cuu-hoa.mp3',     vol: 0.66, f1: 520, f2: 780, speed: 420 },
    siren_coastguard: { label: '⚓ Còi hú Cảnh sát biển',       file: 'coi-hu-csb.mp3',         vol: 0.62, f1: 600, f2: 840, speed: 450 }
  };

  // ===== 2. CÒI RIÊNG TỪNG CHIẾC XE BÌNH THƯỜNG (10 LOẠI · BẤM 1 CHẠM · PHÍM [H]) =====
  const HORN_CATALOG = {
    horn_50cc:      { label: '🛵 Còi xe 50cc',             file: 'coi-xe-50cc.mp3',        vol: 0.56, freqs: [520],           wave: 'square',   dur: 0.22 },
    horn_scooter:   { label: '🛵 Còi xe tay ga',           file: 'coi-xe-tay-ga.mp3',      vol: 0.54, freqs: [580],           wave: 'triangle', dur: 0.20 },
    horn_moto:      { label: '🏍️ Còi mô tô PKL',           file: 'coi-moto-pkl.mp3',       vol: 0.60, freqs: [440, 554],      wave: 'sawtooth', dur: 0.28 },
    horn_car:       { label: '🚗 Còi ô tô con',            file: 'coi-o-to.mp3',           vol: 0.58, freqs: [400, 500],      wave: 'sawtooth', dur: 0.30 },
    horn_suv:       { label: '🚙 Còi xe SUV / Bán tải',    file: 'coi-xe-suv.mp3',         vol: 0.60, freqs: [360, 450],      wave: 'sawtooth', dur: 0.34 },
    horn_bus:       { label: '🚌 Còi xe buýt / Xe khách',  file: 'coi-xe-buyt.mp3',        vol: 0.62, freqs: [260, 325],      wave: 'sawtooth', dur: 0.45 },
    horn_shipi:     { label: '📦 Còi xe Shipper Shopi',    file: 'coi-xe-shopi.mp3',       vol: 0.52, freqs: [620],           wave: 'square',   dur: 0.18 },
    horn_truck:     { label: '🚚 Còi xe tải / Đông lạnh',  file: 'coi-xe-tai.mp3',         vol: 0.62, freqs: [220, 275],      wave: 'sawtooth', dur: 0.50 },
    horn_container: { label: '🚛 Còi hơi Container 40ft',  file: 'coi-hoi-container.mp3',  vol: 0.68, freqs: [165, 208, 247], wave: 'sawtooth', dur: 0.72 },
    horn_bike:      { label: '🚲 Chuông xe đạp',           file: 'chuong-xe-dap.mp3',      vol: 0.50, freqs: [1320, 1760],    wave: 'sine',     dur: 0.35 }
  };

  // ===== 3. KHO 107 ÂM THANH MÔI TRƯỜNG & CHI TIẾT (TỔNG 122 ÂM THANH) =====
  const SOUND_CATALOG = {
    // --- A. PHÒNG & KHU CÔNG CỘNG (18) ---
    room_cafe:        { group: 'room', label: '☕ Quán Café',                file: 'cafe-nhac-nen.mp3',      loop: true,  vol: 0.42 },
    room_restaurant:  { group: 'room', label: '🍜 Nhà hàng',                 file: 'nha-hang-nen.mp3',       loop: true,  vol: 0.42 },
    room_hotel:       { group: 'room', label: '🏨 Khách sạn / Sảnh',         file: 'khach-san-sanh.mp3',     loop: true,  vol: 0.38 },
    room_cinema:      { group: 'room', label: '🎬 Rạp Chiếu Phim IMAX',      file: 'rap-chieu-phim.mp3',     loop: true,  vol: 0.46 },
    room_library:     { group: 'room', label: '📚 Thư viện · Mưa rơi',       file: 'mua.mp3',                loop: true,  vol: 0.40 },
    room_study:       { group: 'room', label: '📖 Phòng học · Chim hót',     file: 'chim-hot.mp3',           loop: true,  vol: 0.38 },
    room_classroom:   { group: 'room', label: '🏫 Lớp học · Gió nhẹ',        file: 'gio.mp3',                loop: true,  vol: 0.36 },
    room_culture:     { group: 'room', label: '🏛️ Trung tâm Văn hóa',        file: 'trung-tam-van-hoa.mp3',  loop: true,  vol: 0.40 },
    room_night_city:  { group: 'room', label: '🌃 Phố Đêm',                  file: 'ban-dem.mp3',            loop: true,  vol: 0.42 },
    room_city:        { group: 'room', label: '🏙️ Thành phố ban ngày',       file: 'gio.mp3',                loop: true,  vol: 0.36 },
    room_beach:       { group: 'room', label: '🌊 Bãi biển / Cảng biển',     file: 'song-bien.mp3',          loop: true,  vol: 0.42 },
    room_snow_park:   { group: 'room', label: '❄️ Công viên Tuyết',          file: 'tuyet-roi.mp3',          loop: true,  vol: 0.42 },
    room_church:      { group: 'room', label: '⛪ Nhà thờ Lớn',              file: 'nha-tho-nen.mp3',        loop: true,  vol: 0.36 },
    room_pagoda:      { group: 'room', label: '🛕 Chùa An Lạc',              file: 'chua-tinh-lang.mp3',     loop: true,  vol: 0.36 },
    room_vet_spa:     { group: 'room', label: '🩺 Thú y & Spa',              file: 'thu-y-spa.mp3',          loop: true,  vol: 0.38 },
    room_post:        { group: 'room', label: '📮 Bưu điện & Shipper',       file: 'buu-dien-nen.mp3',       loop: true,  vol: 0.36 },
    room_factory:     { group: 'room', label: '🔬 Nhà máy Chip HânTech',     file: 'nha-may-nen.mp3',        loop: true,  vol: 0.34 },
    room_depot:       { group: 'room', label: '🚛 Kho Container',            file: 'bai-container.mp3',      loop: true,  vol: 0.34 },

    // --- B. ĐƯỜNG PHỐ, TÒA NHÀ & CHUÔNG (11) ---
    street_crowd:     { group: 'city', label: '🗣️ Tiếng người ồn ào',        file: 'nguoi-on-ao.mp3',        loop: false, vol: 0.42 },
    street_market:    { group: 'city', label: '🛍️ Chợ / Phố đông vui',       file: 'pho-dong-vui.mp3',       loop: false, vol: 0.42 },
    building_chatter: { group: 'city', label: '🏢 Sảnh tòa nhà / Hành lang', file: 'sanh-toa-nha.mp3',       loop: false, vol: 0.38 },
    cafe_clink:       { group: 'city', label: '☕ Tiếng ly tách quán Café',  file: 'tieng-ly-cafe.mp3',      loop: false, vol: 0.42 },
    rest_kitchen:     { group: 'city', label: '🍳 Tiếng bếp & bát đĩa NH',   file: 'tieng-bep-nha-hang.mp3', loop: false, vol: 0.42 },
    cinema_intro:     { group: 'city', label: '🎞️ Tiếng máy chiếu / Rạp',    file: 'tieng-rap-phim.mp3',     loop: false, vol: 0.50 },
    church_bell:      { group: 'city', label: '🔔 Tiếng chuông Nhà thờ',     file: 'chuong-nha-tho.mp3',     loop: false, vol: 0.65 },
    temple_bell:      { group: 'city', label: '🛎️ Tiếng chuông Chùa',        file: 'chuong-chua.mp3',        loop: false, vol: 0.60 },
    court_gavel:      { group: 'city', label: '🔨 Tiếng búa Tòa án',         file: 'bua-toa-an.mp3',         loop: false, vol: 0.62 },
    festival_fw:      { group: 'city', label: '🎆 Pháo hoa / Lễ hội',        file: 'phao-hoa.mp3',           loop: false, vol: 0.58 },
    sea_waves:        { group: 'city', label: '🌊 Tiếng sóng biển vỗ',       file: 'song-bien.mp3',          loop: false, vol: 0.46 },

    // --- C. ĐỘNG CƠ XE TỪNG CHIẾC (14) ---
    veh_50cc:         { group: 'veh',  label: '🛵 Động cơ 50cc',             file: 'xe-50cc.mp3',            loop: false, vol: 0.55 },
    veh_scooter:      { group: 'veh',  label: '🛵 Động cơ tay ga',           file: 'xe-tay-ga.mp3',          loop: false, vol: 0.52 },
    veh_exhaust:      { group: 'veh',  label: '🔥 Xe độ pô nổ',              file: 'xe-po-no.mp3',           loop: false, vol: 0.62 },
    veh_moto:         { group: 'veh',  label: '🏍️ Động cơ Mô tô PKL',        file: 'moto-pkl.mp3',           loop: false, vol: 0.62 },
    veh_car:          { group: 'veh',  label: '🚗 Ô tô con lướt qua',        file: 'o-to-luot.mp3',          loop: false, vol: 0.55 },
    veh_bus:          { group: 'veh',  label: '🚌 Động cơ Xe buýt',          file: 'xe-buyt.mp3',            loop: false, vol: 0.58 },
    veh_shipi:        { group: 'veh',  label: '📦 Xe giao hàng Shopi',       file: 'xe-shopi.mp3',           loop: false, vol: 0.50 },
    veh_truck:        { group: 'veh',  label: '🚚 Xe tải / Đông lạnh',       file: 'xe-dong-lanh.mp3',       loop: false, vol: 0.60 },
    veh_container:    { group: 'veh',  label: '🚛 Động cơ Container 40ft',   file: 'container-40ft.mp3',     loop: false, vol: 0.65 },
    veh_police:       { group: 'veh',  label: '🚔 Xe Công an chạy qua',      file: 'coi-cong-an.mp3',        loop: false, vol: 0.64 },
    veh_ambulance:    { group: 'veh',  label: '🚑 Xe Cấp cứu 115',           file: 'coi-cap-cuu.mp3',        loop: false, vol: 0.62 },
    veh_firetruck:    { group: 'veh',  label: '🚒 Xe Cứu hỏa',               file: 'coi-cuu-hoa.mp3',        loop: false, vol: 0.64 },
    engine_idle:      { group: 'veh',  label: '⚙️ Động cơ nổ máy / Ga nhẹ',  file: 'dong-co-no.mp3',         loop: false, vol: 0.55 },
    street_horn:      { group: 'veh',  label: '📯 Còi xe đường phố',         file: 'coi-xe-pho.mp3',         loop: false, vol: 0.55 },

    // --- D. CHÓ, MÈO & ĐỘNG VẬT (14) ---
    animal_dog:       { group: 'pet',  label: '🐶 Chó sủa',                  file: 'cho-sua.mp3',            loop: false, vol: 0.55 },
    animal_puppy:     { group: 'pet',  label: '🐕 Chó con rên / sủa nhẹ',    file: 'cho-con.mp3',            loop: false, vol: 0.50 },
    animal_cat:       { group: 'pet',  label: '🐱 Mèo kêu meo meo',          file: 'meo-keu.mp3',            loop: false, vol: 0.52 },
    animal_purr:      { group: 'pet',  label: '🐈 Mèo gừ gừ (Spa)',          file: 'meo-gu.mp3',             loop: false, vol: 0.45 },
    animal_bird:      { group: 'pet',  label: '🐦 Chim hót',                 file: 'chim-hot.mp3',           loop: false, vol: 0.48 },
    animal_pigeon:    { group: 'pet',  label: '🕊️ Chim bồ câu vỗ cánh',      file: 'bo-cau.mp3',             loop: false, vol: 0.46 },
    animal_seagull:   { group: 'pet',  label: '🪶 Hải âu ngoài biển',        file: 'hai-au.mp3',             loop: false, vol: 0.48 },
    animal_rooster:   { group: 'pet',  label: '🐓 Gà gáy sáng',              file: 'ga-gay.mp3',             loop: false, vol: 0.52 },
    animal_duck:      { group: 'pet',  label: '🦆 Vịt kêu',                  file: 'vit-keu.mp3',            loop: false, vol: 0.50 },
    animal_cow:       { group: 'pet',  label: '🐄 Bò kêu',                   file: 'bo-keu.mp3',             loop: false, vol: 0.50 },
    animal_pig:       { group: 'pet',  label: '🐖 Lợn kêu',                  file: 'lon-keu.mp3',            loop: false, vol: 0.48 },
    animal_frog:      { group: 'pet',  label: '🐸 Ếch / Nhái đêm',           file: 'ech-dem.mp3',            loop: false, vol: 0.48 },
    animal_cricket:   { group: 'pet',  label: '🦗 Dế kêu đêm',               file: 'de-keu.mp3',             loop: false, vol: 0.44 },
    animal_cicada:    { group: 'pet',  label: '🪲 Ve sầu mùa hè',            file: 've-he.mp3',              loop: false, vol: 0.45 },

    // --- E. BƯỚC CHÂN ĐI BỘ & CHUYỂN ĐỘNG (9) ---
    step_asphalt:     { group: 'step', label: '👟 Bước chân đường nhựa',     file: 'buoc-chan-nhua.mp3',     loop: false, vol: 0.34 },
    step_grass:       { group: 'step', label: '🌿 Bước chân bãi cỏ',         file: 'buoc-chan-co.mp3',       loop: false, vol: 0.34 },
    step_sand:        { group: 'step', label: '🏖️ Bước chân cát biển',       file: 'buoc-chan-cat.mp3',      loop: false, vol: 0.36 },
    step_wood:        { group: 'step', label: '🪵 Bước chân sàn gỗ',         file: 'buoc-chan-go.mp3',       loop: false, vol: 0.36 },
    step_tile:        { group: 'step', label: '🏛️ Bước chân sàn gạch/sảnh',  file: 'buoc-chan-gach.mp3',     loop: false, vol: 0.34 },
    step_snow:        { group: 'step', label: '❄️ Bước chân trên tuyết',     file: 'buoc-chan-tuyet.mp3',    loop: false, vol: 0.36 },
    step_water:       { group: 'step', label: '💦 Lội nước ven biển/mưa',    file: 'buoc-chan-nuoc.mp3',     loop: false, vol: 0.40 },
    step_run:         { group: 'step', label: '🏃 Chạy bộ nhanh',            file: 'chay-bo.mp3',            loop: false, vol: 0.38 },
    step_jump:        { group: 'step', label: '⬆️ Nhảy / Tiếp đất',          file: 'nhay-len.mp3',           loop: false, vol: 0.40 },

    // --- F. BIỂN, LƯỚT SÓNG & HÀNG HẢI (8) ---
    sea_surf:         { group: 'sea',  label: '🏄 Lướt sóng rẽ nước',        file: 'luot-song.mp3',          loop: false, vol: 0.56 },
    sea_jetski:       { group: 'sea',  label: '🚤 Cano / Mô tô nước',        file: 'cano-luot-nuoc.mp3',     loop: false, vol: 0.58 },
    sea_ship_horn:    { group: 'sea',  label: '🚢 Còi tàu thủy / Cảng biển', file: 'coi-tau-bien.mp3',       loop: false, vol: 0.64 },
    sea_splash:       { group: 'sea',  label: '🌊 Nhảy ùm xuống nước',       file: 'nhay-xuong-nuoc.mp3',    loop: false, vol: 0.56 },
    sea_swim:         { group: 'sea',  label: '🏊 Quạt nước bơi lội',        file: 'boi-loi.mp3',            loop: false, vol: 0.46 },
    sea_harbor:       { group: 'sea',  label: '⚓ Không khí cảng & neo tàu', file: 'cang-bien-nen.mp3',      loop: false, vol: 0.44 },
    sea_wind:         { group: 'sea',  label: '💨 Gió biển thổi rì rào',     file: 'gio-bien-manh.mp3',      loop: false, vol: 0.46 },
    sea_fishing:      { group: 'sea',  label: '🎣 Thả cần & kéo cá',         file: 'tha-can-cau.mp3',        loop: false, vol: 0.50 },

    // --- G. THỜI TIẾT & THIÊN NHIÊN CHI TIẾT (8) ---
    wx_thunder:       { group: 'wx',   label: '⚡ Sấm sét đánh rền trời',    file: 'sam-set.mp3',            loop: false, vol: 0.66 },
    wx_storm:         { group: 'wx',   label: '🌪️ Mưa bão gió giật mạnh',    file: 'mua-bao.mp3',            loop: false, vol: 0.54 },
    wx_drizzle:       { group: 'wx',   label: '🌦️ Mưa phùn tí tách',         file: 'mua-phun.mp3',           loop: false, vol: 0.42 },
    wx_rain_roof:     { group: 'wx',   label: '🪟 Mưa rơi trên mái/kính',    file: 'mua-mai-nha.mp3',        loop: false, vol: 0.46 },
    wx_wind_trees:    { group: 'wx',   label: '🍃 Gió thổi lá cây xào xạc',  file: 'gio-la-xao-xac.mp3',     loop: false, vol: 0.42 },
    wx_fire_crackle:  { group: 'wx',   label: '🔥 Lửa trại / Lò sưởi',       file: 'lua-trai.mp3',           loop: false, vol: 0.48 },
    wx_fountain:      { group: 'wx',   label: '⛲ Đài phun nước sân trường', file: 'dai-phun-nuoc.mp3',      loop: false, vol: 0.44 },
    wx_stream:        { group: 'wx',   label: '🏞️ Suối / Sông chảy róc rách',file: 'suoi-chay.mp3',          loop: false, vol: 0.44 },

    // --- H. VƯỜN 2D, NÔNG TRẠI & CHĂM THÚ CƯNG (7) ---
    farm_water:       { group: 'farm', label: '🚿 Tưới cây Vườn 2D',         file: 'tuoi-cay.mp3',           loop: false, vol: 0.52 },
    farm_dig:         { group: 'farm', label: '🌱 Xới đất / Trồng hạt',      file: 'xuc-dat.mp3',            loop: false, vol: 0.50 },
    farm_harvest:     { group: 'farm', label: '🧺 Thu hoạch nông sản',       file: 'thu-hoach.mp3',          loop: false, vol: 0.56 },
    farm_levelup:     { group: 'farm', label: '🌸 Cây nở hoa / Lên cấp',     file: 'cay-lon-len.mp3',        loop: false, vol: 0.56 },
    pet_eat:          { group: 'farm', label: '🦴 Thú cưng ăn hạt/uống',     file: 'thu-cung-an.mp3',        loop: false, vol: 0.48 },
    pet_bath:         { group: 'farm', label: '🛁 Tắm & sấy lông Spa Thú y', file: 'tam-thu-cung.mp3',       loop: false, vol: 0.50 },
    pet_happy:        { group: 'farm', label: '💛 Vuốt ve thú cưng vui',     file: 'vuot-ve-thu-cung.mp3',   loop: false, vol: 0.50 },

    // --- I. KINH TẾ, CỬA, HỌC TẬP & THIẾT BỊ (18) ---
    econ_coin:        { group: 'life', label: '💰 Tiền Xu leng keng',        file: 'tien-xu-keng.mp3',       loop: false, vol: 0.56 },
    econ_cashreg:     { group: 'life', label: '🧾 Máy tính tiền quầy hàng',  file: 'may-tinh-tien.mp3',      loop: false, vol: 0.54 },
    econ_sign:        { group: 'life', label: '✍️ Ký giấy nhượng bộ/nhận',   file: 'ky-giay-to.mp3',         loop: false, vol: 0.50 },
    econ_stamp:       { group: 'life', label: '🏛️ Đóng dấu đỏ Nhà nước',     file: 'dong-dau-do.mp3',        loop: false, vol: 0.54 },
    econ_box:         { group: 'life', label: '📦 Mở thùng hàng Shopi',      file: 'mo-thung-hang.mp3',      loop: false, vol: 0.50 },
    door_open:        { group: 'life', label: '🚪 Mở cửa tòa nhà',           file: 'mo-cua.mp3',             loop: false, vol: 0.46 },
    door_close:       { group: 'life', label: '🚪 Đóng cửa tòa nhà',         file: 'dong-cua.mp3',           loop: false, vol: 0.46 },
    door_elevator:    { group: 'life', label: '🛗 Tiếng Ting thang máy',     file: 'thang-may-ting.mp3',     loop: false, vol: 0.52 },
    veh_brake:        { group: 'life', label: '🛑 Phanh xe két lốp',         file: 'phanh-xe-ket.mp3',       loop: false, vol: 0.58 },
    dev_noti:         { group: 'life', label: '📱 Ting thông báo Smartphone',file: 'thong-bao-dt.mp3',       loop: false, vol: 0.52 },
    dev_ring:         { group: 'life', label: '📞 Chuông điện thoại/Jitsi',  file: 'chuong-dien-thoai.mp3',  loop: false, vol: 0.54 },
    dev_typing:       { group: 'life', label: '⌨️ Gõ bàn phím Laptop 2D',    file: 'go-ban-phim.mp3',        loop: false, vol: 0.44 },
    dev_click:        { group: 'life', label: '🖱️ Click chuột máy tính',     file: 'click-chuot.mp3',        loop: false, vol: 0.42 },
    study_pomo:       { group: 'life', label: '⏰ Chuông hết giờ Pomodoro',  file: 'chuong-pomodoro.mp3',    loop: false, vol: 0.60 },
    study_page:       { group: 'life', label: '📖 Lật trang sách Thư viện',  file: 'lat-trang-sach.mp3',     loop: false, vol: 0.46 },
    study_write:      { group: 'life', label: '✏️ Bút viết sột soạt',        file: 'viet-but-giay.mp3',      loop: false, vol: 0.42 },
    cafe_pour:        { group: 'life', label: '☕ Rót cà phê phin & đá',     file: 'rot-ca-phe.mp3',         loop: false, vol: 0.48 },
    cinema_popcorn:   { group: 'life', label: '🍿 Máy nổ bắp & xé vé rạp',   file: 'an-bap-rang.mp3',        loop: false, vol: 0.48 }
  };

  const PUBLIC_VENUES = [
    { key: 'room_cafe',       label: '☕ Quán Café' },
    { key: 'room_restaurant', label: '🍜 Nhà hàng' },
    { key: 'room_cinema',     label: '🎬 Rạp Chiếu Phim' },
    { key: 'room_hotel',      label: '🏨 Khách sạn' },
    { key: 'room_culture',    label: '🏛️ Trung tâm Văn hóa' },
    { key: 'room_library',    label: '📚 Thư viện' },
    { key: 'room_study',      label: '📖 Phòng học' },
    { key: 'room_beach',      label: '🌊 Bãi biển / Cảng' },
    { key: 'room_night_city', label: '🌃 Phố Đêm' },
    { key: 'room_city',       label: '🏙️ Đường phố / TP' }
  ];

  const ROOM_TO_SOUND = {
    cafe: 'room_cafe', coffee: 'room_cafe',
    restaurant: 'room_restaurant', nha_hang: 'room_restaurant',
    hotel: 'room_hotel',
    han_cinema: 'room_cinema', cinema: 'room_cinema',
    library: 'room_library', study: 'room_study', classroom: 'room_classroom',
    culture: 'room_culture', night_city: 'room_night_city',
    city: 'room_city', beach: 'room_beach', snow_park: 'room_snow_park',
    church: 'room_church', pagoda: 'room_pagoda',
    vet: 'room_vet_spa', post: 'room_post',
    chip: 'room_factory', depot: 'room_depot'
  };

  const TOTAL_SOUNDS = Object.keys(SIREN_CATALOG).length + Object.keys(HORN_CATALOG).length + Object.keys(SOUND_CATALOG).length;

  const state = {
    enabled: false,
    sfxEnabled: true,
    footstepsEnabled: true,
    volume: 0.45,
    preferCdn: true,
    currentRoom: 'city',
    currentKey: 'room_city',
    activeTab: 'sirens',
    searchQuery: '',
    selectedVenue: 'room_cafe',
    selectedHorn: 'horn_50cc',
    lastSirenKey: 'siren_police',
    activeSirenKey: '',
    sirenAudio: null,
    sirenSynthTimer: 0,
    playlistIdx: 0,
    sourceLabel: 'Chưa phát',
    bgAudio: null,
    fadeTimer: 0,
    ctx: null,
    ambTimer: 0,
    lastStepX: null,
    lastStepY: null,
    lastStepAt: 0,
    uiHost: null,
    panelOpen: false,
    customTracks: {}
  };

  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
    if (saved && typeof saved === 'object') {
      if (typeof saved.enabled === 'boolean') state.enabled = saved.enabled;
      if (typeof saved.sfxEnabled === 'boolean') state.sfxEnabled = saved.sfxEnabled;
      if (typeof saved.footstepsEnabled === 'boolean') state.footstepsEnabled = saved.footstepsEnabled;
      if (typeof saved.volume === 'number') state.volume = Math.max(0, Math.min(1, saved.volume));
      if (typeof saved.preferCdn === 'boolean') state.preferCdn = saved.preferCdn;
      if (saved.selectedHorn && HORN_CATALOG[saved.selectedHorn]) state.selectedHorn = saved.selectedHorn;
      if (saved.lastSirenKey && SIREN_CATALOG[saved.lastSirenKey]) state.lastSirenKey = saved.lastSirenKey;
    }
    const savedCustom = JSON.parse(localStorage.getItem(CUSTOM_KEY) || 'null');
    if (savedCustom && typeof savedCustom === 'object') state.customTracks = savedCustom;
  } catch (_) {}

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        enabled: state.enabled, sfxEnabled: state.sfxEnabled,
        footstepsEnabled: state.footstepsEnabled,
        volume: state.volume, preferCdn: state.preferCdn,
        selectedHorn: state.selectedHorn, lastSirenKey: state.lastSirenKey
      }));
    } catch (_) {}
  }

  function saveCustomTracks() {
    try {
      const persist = {};
      Object.entries(state.customTracks).forEach(([vk, list]) => {
        if (!Array.isArray(list)) return;
        const clean = list.filter((it) => it && !it.isBlob);
        if (clean.length) persist[vk] = clean;
      });
      localStorage.setItem(CUSTOM_KEY, JSON.stringify(persist));
    } catch (_) {}
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function getAudioCtx() {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!state.ctx) state.ctx = new AudioCtx();
    if (state.ctx.state === 'suspended') void state.ctx.resume().catch(() => {});
    return state.ctx;
  }

  function resolveRoomKey(mapId) {
    const id = String(mapId || 'city').toLowerCase();
    if (SOUND_CATALOG[id]) return id;
    if (ROOM_TO_SOUND[id]) return ROOM_TO_SOUND[id];
    if (id.includes('cafe') || id.includes('coffee')) return 'room_cafe';
    if (id.includes('rest') || id.includes('nha_hang')) return 'room_restaurant';
    if (id.includes('hotel')) return 'room_hotel';
    if (id.includes('cinema') || id.includes('movie')) return 'room_cinema';
    if (id.includes('lib')) return 'room_library';
    if (id.includes('study') || id.includes('pomo')) return 'room_study';
    if (id.includes('class') || id.includes('room')) return 'room_classroom';
    if (id.includes('culture')) return 'room_culture';
    if (id.includes('beach') || id.includes('sea')) return 'room_beach';
    if (id.includes('church')) return 'room_church';
    if (id.includes('pagoda') || id.includes('temple')) return 'room_pagoda';
    if (id.includes('vet') || id.includes('spa')) return 'room_vet_spa';
    if (id.includes('post')) return 'room_post';
    if (id.includes('chip') || id.includes('factory')) return 'room_factory';
    if (id.includes('depot') || id.includes('container')) return 'room_depot';
    if (id.includes('snow') || id.includes('xmas')) return 'room_snow_park';
    if (id.includes('night')) return 'room_night_city';
    return 'room_city';
  }

  function buildUrlsFromInput(rawSrc) {
    const s = String(rawSrc || '').trim();
    if (!s) return [];
    if (/^(https?:|blob:|data:)/i.test(s)) return [s];
    const rel = s.includes('/') ? s.replace(/^\/+/, '') : (AMBIENT_DIR + s);
    const encoded = encodeURI(rel);
    const primary = (state.preferCdn ? REPO_BASE_CDN : REPO_BASE_RAW) + encoded;
    const fallback = (state.preferCdn ? REPO_BASE_RAW : REPO_BASE_CDN) + encoded;
    return [primary, fallback];
  }

  /* ==================== CÒI HÚ XE ƯU TIÊN (CÔNG TẮC ON/OFF) ==================== */
  function stopSiren(silentRender) {
    if (state.sirenSynthTimer) { clearInterval(state.sirenSynthTimer); state.sirenSynthTimer = 0; }
    if (state.sirenAudio) { try { state.sirenAudio.pause(); state.sirenAudio.currentTime = 0; } catch (_) {} }
    state.activeSirenKey = '';
    if (!silentRender) renderWidget();
  }

  function startSirenSynthLoop(sirenCfg) {
    if (state.sirenSynthTimer) clearInterval(state.sirenSynthTimer);
    let hi = false;
    const beep = () => {
      if (!state.activeSirenKey) { clearInterval(state.sirenSynthTimer); state.sirenSynthTimer = 0; return; }
      const ctx = getAudioCtx();
      if (!ctx) return;
      const now = ctx.currentTime;
      const dur = (sirenCfg.speed || 380) / 1000;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(hi ? sirenCfg.f2 : sirenCfg.f1, now);
      g.gain.setValueAtTime(Math.max(0.005, state.volume * 0.11), now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + dur * 0.96);
      osc.connect(g); g.connect(ctx.destination);
      osc.start(now); osc.stop(now + dur);
      hi = !hi;
    };
    beep();
    state.sirenSynthTimer = setInterval(beep, sirenCfg.speed || 380);
  }

  function toggleSiren(sirenKey) {
    const key = SIREN_CATALOG[sirenKey] ? sirenKey : (state.lastSirenKey || 'siren_police');
    if (state.activeSirenKey === key) { stopSiren(false); return false; }
    stopSiren(true);
    state.activeSirenKey = key;
    state.lastSirenKey = key;
    saveState();

    const cfg = SIREN_CATALOG[key];
    const urls = buildUrlsFromInput(cfg.file);
    if (!state.sirenAudio) {
      state.sirenAudio = new Audio();
      state.sirenAudio.loop = true;
      state.sirenAudio.crossOrigin = 'anonymous';
    }
    const el = state.sirenAudio;
    el.volume = Math.max(0.05, Math.min(1, state.volume * (cfg.vol / 0.55)));
    el.src = urls[0] || '';
    el.play().catch(() => {
      if (urls[1]) {
        el.src = urls[1];
        el.play().catch(() => startSirenSynthLoop(cfg));
      } else {
        startSirenSynthLoop(cfg);
      }
    });
    renderWidget();
    return true;
  }

  /* ==================== CÒI RIÊNG TỪNG CHIẾC XE BÌNH THƯỜNG ==================== */
  function playHornSynth(cfg) {
    const ctx = getAudioCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const dur = cfg.dur || 0.28;
    const freqs = cfg.freqs || [440];
    freqs.forEach((f) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = cfg.wave || 'sawtooth';
      osc.frequency.setValueAtTime(f, now);
      g.gain.setValueAtTime(Math.max(0.005, state.volume * 0.14 / freqs.length), now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      osc.connect(g); g.connect(ctx.destination);
      osc.start(now); osc.stop(now + dur + 0.02);
    });
  }

  function honkVehicle(hornKey) {
    const key = HORN_CATALOG[hornKey] ? hornKey : (state.selectedHorn || 'horn_50cc');
    state.selectedHorn = key;
    saveState();
    const cfg = HORN_CATALOG[key];
    const urls = buildUrlsFromInput(cfg.file);
    const vol = Math.max(0.05, Math.min(1, state.volume * (cfg.vol / 0.5)));
    const el = new Audio();
    el.crossOrigin = 'anonymous';
    el.volume = vol;
    el.src = urls[0] || '';
    el.play().catch(() => {
      if (urls[1]) {
        const el2 = new Audio();
        el2.crossOrigin = 'anonymous';
        el2.volume = vol;
        el2.src = urls[1];
        el2.play().catch(() => playHornSynth(cfg));
      } else {
        playHornSynth(cfg);
      }
    });
    renderWidget();
  }

  /* ==================== NHẠC NỀN, SFX & BƯỚC CHÂN TỰ ĐỘNG ==================== */
  function ensureBgAudio() {
    if (state.bgAudio) return state.bgAudio;
    const el = new Audio();
    el.preload = 'none';
    el.crossOrigin = 'anonymous';
    el.volume = 0;
    el.addEventListener('ended', () => {
      const list = state.customTracks[state.currentKey] || [];
      if (state.enabled && list.length > 1) {
        state.playlistIdx = (state.playlistIdx + 1) % list.length;
        playRoom(state.currentKey, state.playlistIdx);
      } else if (state.enabled) {
        el.currentTime = 0;
        el.play().catch(() => {});
      }
    });
    state.bgAudio = el;
    return el;
  }

  function fadeBgTo(targetVol, durationMs = 520, onDone) {
    const el = state.bgAudio;
    if (!el) { if (onDone) onDone(); return; }
    clearInterval(state.fadeTimer);
    const startVol = el.volume;
    const startAt = performance.now();
    state.fadeTimer = setInterval(() => {
      const p = Math.min(1, (performance.now() - startAt) / Math.max(50, durationMs));
      el.volume = Math.max(0, Math.min(1, startVol + (targetVol - startVol) * p));
      if (p >= 1) {
        clearInterval(state.fadeTimer);
        state.fadeTimer = 0;
        if (onDone) onDone();
      }
    }, 40);
  }

  function playSynthSfx(key) {
    try {
      const ctx = getAudioCtx();
      if (!ctx) return;
      const now = ctx.currentTime;
      const g = ctx.createGain();
      g.gain.setValueAtTime(Math.max(0.004, state.volume * 0.08), now);
      g.connect(ctx.destination);
      const osc = ctx.createOscillator();
      if (key.startsWith('step_')) {
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(key.includes('water') ? 260 : (key.includes('wood') ? 170 : 120), now);
        g.gain.setValueAtTime(Math.max(0.003, state.volume * 0.045), now);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.07);
        osc.connect(g); osc.start(now); osc.stop(now + 0.08);
      } else if (key.includes('coin') || key.includes('noti') || key.includes('elevator') || key.includes('pomo')) {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(880, now);
        osc.frequency.setValueAtTime(1174, now + 0.08);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.35);
        osc.connect(g); osc.start(now); osc.stop(now + 0.38);
      } else if (key.includes('bell') || key.includes('ship_horn')) {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(key.includes('ship') ? 130 : (key.includes('church') ? 523.25 : 392), now);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 1.2);
        osc.connect(g); osc.start(now); osc.stop(now + 1.25);
      } else {
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(340, now);
        osc.frequency.exponentialRampToValueAtTime(220, now + 0.22);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.26);
        osc.connect(g); osc.start(now); osc.stop(now + 0.28);
      }
    } catch (_) {}
  }

  function triggerSfx(key, opts = {}) {
    if (!state.sfxEnabled && !opts.force) return;
    if (HORN_CATALOG[key]) { honkVehicle(key); return; }
    if (SIREN_CATALOG[key]) { toggleSiren(key); return; }
    const item = SOUND_CATALOG[key];
    if (!item) return;
    const vol = Math.max(0, Math.min(1, (opts.volume != null ? opts.volume : item.vol) * state.volume * 1.4));
    const urls = buildUrlsFromInput(item.file);
    if (!urls.length) return;
    const el = new Audio();
    el.crossOrigin = 'anonymous';
    el.volume = vol;
    el.src = urls[0];
    el.play().catch(() => {
      if (urls[1]) {
        const el2 = new Audio();
        el2.crossOrigin = 'anonymous';
        el2.volume = vol;
        el2.src = urls[1];
        el2.play().catch(() => { if (opts.synthFallback !== false) playSynthSfx(key); });
      } else if (opts.synthFallback !== false) {
        playSynthSfx(key);
      }
    });
  }

  function detectFootstepKey(eng) {
    const mapId = String((eng && eng.m && eng.m.id) || state.currentRoom || 'city').toLowerCase();
    if (mapId !== 'city') {
      if (mapId.includes('cafe') || mapId.includes('lib') || mapId.includes('study') || mapId.includes('cinema')) return 'step_wood';
      return 'step_tile';
    }
    const ts = (typeof T === 'number') ? T : 32;
    const tx = (eng && eng.p) ? (eng.p.x / ts) : 50;
    const ty = (eng && eng.p) ? (eng.p.y / ts) : 50;
    if (tx >= 103.5) return 'step_water';
    if (tx >= 98.0) return 'step_sand';
    if (state.currentKey === 'room_snow_park') return 'step_snow';
    // Gần trục đường phố chính thì bước chân nhựa, còn lại bãi cỏ
    if (Math.abs(tx - 60) < 3.5 || Math.abs(ty - 44) < 3.5 || Math.abs(ty - 84) < 3.5) return 'step_asphalt';
    return 'step_grass';
  }

  function playRoom(mapId, trackIdx) {
    const key = resolveRoomKey(mapId);
    const defaultItem = SOUND_CATALOG[key] || SOUND_CATALOG.room_city;
    state.currentRoom = String(mapId || 'city');
    state.currentKey = key;

    if (!state.enabled) {
      if (state.bgAudio) fadeBgTo(0, 240, () => { try { state.bgAudio.pause(); } catch (_) {} });
      state.sourceLabel = 'Đang tắt';
      renderWidget();
      return;
    }

    const customList = state.customTracks[key] || [];
    let urls = [];
    let srcTag = 'GitHub/CDN';
    let useLoop = true;

    if (customList.length > 0) {
      const idx = (typeof trackIdx === 'number' && trackIdx >= 0 && trackIdx < customList.length)
        ? trackIdx : (state.playlistIdx % customList.length);
      state.playlistIdx = idx;
      const chosen = customList[idx];
      urls = buildUrlsFromInput(chosen.src);
      srcTag = chosen.isBlob ? ('Tự thêm · ' + chosen.title) : ('Playlist · ' + chosen.title);
      useLoop = customList.length === 1;
    } else {
      urls = buildUrlsFromInput(defaultItem.file);
      useLoop = true;
    }

    const el = ensureBgAudio();
    el.loop = useLoop;
    const targetVol = Math.max(0, Math.min(1, state.volume * ((defaultItem.vol || 0.42) / 0.45)));

    const tryUrl = (i) => {
      if (i >= urls.length) {
        state.sourceLabel = 'Lo-fi 0₫';
        playSynthSfx(key);
        renderWidget();
        return;
      }
      fadeBgTo(0, 220, () => {
        el.src = urls[i];
        el.currentTime = 0;
        el.play().then(() => {
          state.sourceLabel = srcTag;
          fadeBgTo(targetVol, 550);
          renderWidget();
        }).catch(() => tryUrl(i + 1));
      });
    };

    tryUrl(0);
    renderWidget();
  }

  function addCustomTrack(venueKey, title, src, isBlob) {
    const vk = resolveRoomKey(venueKey);
    const cleanSrc = String(src || '').trim();
    if (!cleanSrc) return false;
    if (!Array.isArray(state.customTracks[vk])) state.customTracks[vk] = [];
    const entry = {
      id: 'ct_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6),
      title: String(title || '').trim() || cleanSrc.split('/').pop().slice(0, 26),
      src: cleanSrc,
      isBlob: !!isBlob
    };
    state.customTracks[vk].push(entry);
    saveCustomTracks();
    state.enabled = true;
    saveState();
    playRoom(vk, state.customTracks[vk].length - 1);
    return true;
  }

  function removeCustomTrack(venueKey, trackId) {
    const list = state.customTracks[venueKey];
    if (!Array.isArray(list)) return;
    state.customTracks[venueKey] = list.filter((x) => x.id !== trackId);
    saveCustomTracks();
    renderWidget();
  }

  function setEnabled(next) {
    state.enabled = !!next;
    saveState();
    playRoom(state.currentKey);
  }

  function setVolume(vol) {
    state.volume = Math.max(0, Math.min(1, Number(vol) || 0));
    saveState();
    if (state.bgAudio && state.enabled && !state.bgAudio.paused) state.bgAudio.volume = state.volume;
    if (state.sirenAudio && state.activeSirenKey && !state.sirenAudio.paused) state.sirenAudio.volume = Math.max(0.05, state.volume);
    renderWidget();
  }

  function startAmbientSpawner() {
    if (state.ambTimer) clearInterval(state.ambTimer);
    state.ambTimer = setInterval(() => {
      if (!state.enabled || !state.sfxEnabled) return;
      if (state.currentKey === 'room_city') {
        const pool = ['veh_50cc', 'veh_scooter', 'veh_car', 'veh_bus', 'veh_truck', 'veh_container', 'veh_shipi', 'street_crowd', 'street_horn', 'animal_dog', 'animal_cat', 'animal_bird', 'animal_pigeon'];
        triggerSfx(pool[Math.floor(Math.random() * pool.length)], { synthFallback: false });
      } else if (state.currentKey === 'room_night_city') {
        const pool = ['animal_dog', 'animal_cat', 'animal_frog', 'animal_cricket', 'veh_50cc', 'veh_exhaust', 'veh_car'];
        triggerSfx(pool[Math.floor(Math.random() * pool.length)], { synthFallback: false });
      } else if (state.currentKey === 'room_beach') {
        const pool = ['sea_waves', 'sea_surf', 'animal_seagull', 'sea_ship_horn', 'sea_wind'];
        triggerSfx(pool[Math.floor(Math.random() * pool.length)], { synthFallback: false });
      } else if (state.currentKey === 'room_cafe') {
        const pool = ['cafe_clink', 'cafe_pour'];
        triggerSfx(pool[Math.floor(Math.random() * pool.length)], { synthFallback: false });
      } else if (state.currentKey === 'room_restaurant') {
        triggerSfx('rest_kitchen', { synthFallback: false });
      } else if (state.currentKey === 'room_library') {
        const pool = ['study_page', 'study_write'];
        triggerSfx(pool[Math.floor(Math.random() * pool.length)], { synthFallback: false });
      }
    }, 10500);
  }

  function hookEngine() {
    if (typeof ENGINE === 'undefined' || !ENGINE) return;
    if (typeof ENGINE.load === 'function' && !ENGINE.load._hanRoomAudioV5Hooked) {
      const origLoad = ENGINE.load;
      ENGINE.load = function (id, ...rest) {
        const res = origLoad.apply(this, [id, ...rest]);
        if (state.enabled && state.sfxEnabled) triggerSfx('door_open', { synthFallback: false });
        playRoom(id);
        const s = String(id || '').toLowerCase();
        if (s.includes('church')) triggerSfx('church_bell', { synthFallback: false });
        else if (s.includes('pagoda')) triggerSfx('temple_bell', { synthFallback: false });
        else if (s.includes('cinema')) triggerSfx('cinema_intro', { synthFallback: false });
        return res;
      };
      ENGINE.load._hanRoomAudioV5Hooked = true;
      if (ENGINE.m && ENGINE.m.id) state.currentRoom = ENGINE.m.id;
    }

    // Hook bước chân đi bộ tự động theo mặt đất
    if (typeof ENGINE.update === 'function' && !ENGINE.update._hanStepHooked) {
      const origUpd = ENGINE.update;
      ENGINE.update = function (dt) {
        const res = origUpd.apply(this, arguments);
        if (state.enabled && state.footstepsEnabled && this.p) {
          const px = this.p.x, py = this.p.y;
          if (state.lastStepX != null && state.lastStepY != null) {
            const dist = Math.hypot(px - state.lastStepX, py - state.lastStepY);
            const now = performance.now();
            if (dist >= 26 && now - state.lastStepAt >= 310) {
              state.lastStepX = px;
              state.lastStepY = py;
              state.lastStepAt = now;
              triggerSfx(detectFootstepKey(this), { synthFallback: true, volume: 0.34 });
            }
          } else {
            state.lastStepX = px;
            state.lastStepY = py;
          }
        }
        return res;
      };
      ENGINE.update._hanStepHooked = true;
    }
  }

  function exportAllFilenamesText() {
    const lines = ['# DANH SÁCH 122 FILE ÂM THANH CHUẨN (âm thanh/ môi trường xung quanh/)'];
    lines.push('\n## CÒI HÚ XE ƯU TIÊN (5)');
    Object.values(SIREN_CATALOG).forEach((v) => lines.push(`- ${v.file}  (${v.label})`));
    lines.push('\n## CÒI XE BÌNH THƯỜNG (10)');
    Object.values(HORN_CATALOG).forEach((v) => lines.push(`- ${v.file}  (${v.label})`));
    const groups = [
      ['room', 'PHÒNG & KHU CÔNG CỘNG (18)'],
      ['city', 'ĐƯỜNG PHỐ, TÒA NHÀ & CHUÔNG (11)'],
      ['veh',  'ĐỘNG CƠ XE TỪNG CHIẾC (14)'],
      ['pet',  'CHÓ, MÈO & ĐỘNG VẬT (14)'],
      ['step', 'BƯỚC CHÂN ĐI BỘ (9)'],
      ['sea',  'BIỂN, LƯỚT SÓNG & HÀNG HẢI (8)'],
      ['wx',   'THỜI TIẾT & THIÊN NHIÊN (8)'],
      ['farm', 'VƯỜN 2D & THÚ CƯNG (7)'],
      ['life', 'KINH TẾ, CỬA, HỌC TẬP & THIẾT BỊ (18)']
    ];
    groups.forEach(([g, title]) => {
      lines.push('\n## ' + title);
      Object.values(SOUND_CATALOG).filter((x) => x.group === g).forEach((v) => lines.push(`- ${v.file}  (${v.label})`));
    });
    return lines.join('\n');
  }

  function renderDrawerBody() {
    const q = state.searchQuery.trim().toLowerCase();
    if (q) {
      const hits = [];
      Object.entries(SIREN_CATALOG).forEach(([k, v]) => {
        if ((v.label + ' ' + v.file).toLowerCase().includes(q)) hits.push({ kind: 'siren', k, v });
      });
      Object.entries(HORN_CATALOG).forEach(([k, v]) => {
        if ((v.label + ' ' + v.file).toLowerCase().includes(q)) hits.push({ kind: 'horn', k, v });
      });
      Object.entries(SOUND_CATALOG).forEach(([k, v]) => {
        if ((v.label + ' ' + v.file).toLowerCase().includes(q)) hits.push({ kind: v.group === 'room' ? 'room' : 'sfx', k, v });
      });
      if (!hits.length) return '<div class="hra-empty">Không tìm thấy âm thanh nào khớp "' + esc(q) + '".</div>';
      return `<div class="hra-grid">${hits.map(({ kind, k, v }) => {
        const attr = kind === 'siren' ? `data-siren-toggle="${k}"` : (kind === 'horn' ? `data-horn-key="${k}"` : (kind === 'room' ? `data-room-key="${k}"` : `data-sfx-key="${k}"`));
        return `<button type="button" class="hra-chip" ${attr}>${v.label} <code>${v.file}</code></button>`;
      }).join('')}</div>`;
    }

    if (state.activeTab === 'sirens') {
      return `
        <div class="hra-sec-title">🚨 Công tắc Còi Hú Xe Ưu Tiên / Nhà Nước (Bật lặp liên tục · Phím [J])</div>
        <div class="hra-siren-list">
          ${Object.entries(SIREN_CATALOG).map(([k, v]) => {
            const on = state.activeSirenKey === k;
            return `
              <div class="hra-siren-row ${on ? 'is-on' : ''}">
                <div><b>${v.label}</b><br><code>${v.file}</code></div>
                <button type="button" class="hra-sw ${on ? 'is-on' : ''}" data-siren-toggle="${k}">${on ? '🚨 ĐANG HÚ (ON)' : '○ TẮT (OFF)'}</button>
              </div>`;
          }).join('')}
        </div>
        <div class="hra-sec-title">📯 Còi Riêng Từng Chiếc Xe Bình Thường (Bấm 1 chạm · Phím [H])</div>
        <div class="hra-grid">
          ${Object.entries(HORN_CATALOG).map(([k, v]) => `
            <button type="button" class="hra-chip ${k === state.selectedHorn ? 'is-active' : ''}" data-horn-key="${k}">${v.label} <code>${v.file}</code></button>
          `).join('')}
        </div>`;
    }

    if (state.activeTab === 'custom') {
      const vk = state.selectedVenue;
      const list = state.customTracks[vk] || [];
      return `
        <div class="hra-custom-box">
          <div class="hra-row">
            <select id="hraVenueSel" class="hra-in">
              ${PUBLIC_VENUES.map((v) => `<option value="${v.key}" ${v.key === vk ? 'selected' : ''}>${v.label} (${(state.customTracks[v.key] || []).length})</option>`).join('')}
            </select>
          </div>
          <div class="hra-row"><input type="text" id="hraCustomTitle" class="hra-in" placeholder="Tên bài nhạc (vd: Lofi Quán Café)"></div>
          <div class="hra-row">
            <input type="text" id="hraCustomSrc" class="hra-in" placeholder="Tên file GitHub (vd: cafe-chill.mp3) hoặc link https://...">
            <button type="button" class="hra-btn is-on" id="hraAddTrackBtn">＋ Thêm</button>
          </div>
          <div class="hra-row">
            <label class="hra-file-btn">📂 Chọn file MP3/WAV từ máy (phát ngay)<input type="file" id="hraLocalFileIn" accept="audio/*" hidden></label>
          </div>
          <div class="hra-sec-title">🎵 Danh sách nhạc tự thêm (${list.length})</div>
          <div class="hra-plist">
            ${list.length ? list.map((it, idx) => `
              <div class="hra-pitem">
                <span><b>${idx + 1}. ${esc(it.title)}</b> <small>${it.isBlob ? '(File máy)' : esc(it.src.slice(0, 28))}</small></span>
                <span class="hra-pacts">
                  <button type="button" class="hra-mini" data-play-custom="${idx}">▶️</button>
                  <button type="button" class="hra-mini is-del" data-del-custom="${esc(it.id)}">✕</button>
                </span>
              </div>`).join('') : '<div class="hra-empty">Chưa có bài nào tự thêm cho khu này.</div>'}
          </div>
        </div>`;
    }

    const grp = state.activeTab;
    const items = Object.entries(SOUND_CATALOG).filter(([, v]) => v.group === grp);
    return `
      <div class="hra-grid">
        ${items.map(([k, v]) => `
          <button type="button" class="hra-chip ${grp === 'room' && k === state.currentKey ? 'is-active' : ''}"
            ${grp === 'room' ? `data-room-key="${k}"` : `data-sfx-key="${k}"`}>
            ${v.label} <code>${v.file}</code>
          </button>`).join('')}
      </div>`;
  }

  let barOpen = false; // thanh âm thanh mặc định thu gọn

  function renderWidget() {
    const host = state.uiHost;
    if (!host) return;
    const cur = SOUND_CATALOG[state.currentKey] || SOUND_CATALOG.room_city;
    const pct = Math.round(state.volume * 100);
    const sirenOn = !!state.activeSirenKey;
    const curHorn = HORN_CATALOG[state.selectedHorn] || HORN_CATALOG.horn_50cc;

    host.classList.toggle('is-min', !barOpen);
    host.innerHTML = `
      <div class="hra-pill">
        <button type="button" class="hra-btn ${sirenOn ? 'is-siren-on' : ''}" id="hraMiniBtn" title="${barOpen ? 'Thu gọn' : 'Mở thanh âm thanh'}">${barOpen ? '✕' : sirenOn ? '🚨' : state.enabled ? '🔊' : '🔇'}</button>
        <button type="button" class="hra-btn ${state.enabled ? 'is-on' : ''}" id="hraToggleBtn">${state.enabled ? '🔊' : '🔇'} ${cur.label}</button>
        <button type="button" class="hra-btn ${sirenOn ? 'is-siren-on' : ''}" id="hraQuickSirenBtn" title="Công tắc Còi hú [J]">${sirenOn ? '🚨 Còi: ON' : '🚨 Còi hú'}</button>
        <button type="button" class="hra-btn" id="hraQuickHornBtn" title="Bóp còi [H]: ${curHorn.label}">📯 Bóp còi</button>
        <input type="range" class="hra-vol" id="hraVolRange" min="0" max="100" value="${pct}" title="Âm lượng ${pct}%">
        <button type="button" class="hra-btn" id="hraDrawerBtn">🎛️ Âm thanh (${TOTAL_SOUNDS})</button>
      </div>
      <div class="hra-drawer" ${state.panelOpen ? '' : 'hidden'}>
        <div class="hra-row" style="margin-bottom:8px">
          <input type="search" id="hraSearchIn" class="hra-in" value="${esc(state.searchQuery)}" placeholder="🔍 Tìm nhanh trong ${TOTAL_SOUNDS} âm thanh hoặc tên file .mp3…">
          <button type="button" class="hra-btn" id="hraCopyAllBtn" title="Chép danh sách 122 tên file chuẩn">📋 Copy 122 tên</button>
        </div>
        <div class="hra-tabs">
          <button type="button" class="hra-tab ${state.activeTab === 'sirens' ? 'is-on' : ''}" data-hra-tab="sirens">🚨 Còi (15)</button>
          <button type="button" class="hra-tab ${state.activeTab === 'custom' ? 'is-on' : ''}" data-hra-tab="custom">➕ Tự thêm</button>
          <button type="button" class="hra-tab ${state.activeTab === 'room' ? 'is-on' : ''}" data-hra-tab="room">🏛️ Phòng (18)</button>
          <button type="button" class="hra-tab ${state.activeTab === 'step' ? 'is-on' : ''}" data-hra-tab="step">👣 Bước chân (9)</button>
          <button type="button" class="hra-tab ${state.activeTab === 'sea' ? 'is-on' : ''}" data-hra-tab="sea">🏄 Biển/Lướt sóng (8)</button>
          <button type="button" class="hra-tab ${state.activeTab === 'wx' ? 'is-on' : ''}" data-hra-tab="wx">⛈️ Thời tiết (8)</button>
          <button type="button" class="hra-tab ${state.activeTab === 'farm' ? 'is-on' : ''}" data-hra-tab="farm">🌱 Vườn/Pet (7)</button>
          <button type="button" class="hra-tab ${state.activeTab === 'life' ? 'is-on' : ''}" data-hra-tab="life">💰 Xu/Cửa/Đời sống (18)</button>
          <button type="button" class="hra-tab ${state.activeTab === 'city' ? 'is-on' : ''}" data-hra-tab="city">🏙️ Phố/Chuông (11)</button>
          <button type="button" class="hra-tab ${state.activeTab === 'veh' ? 'is-on' : ''}" data-hra-tab="veh">🏍️ Động cơ (14)</button>
          <button type="button" class="hra-tab ${state.activeTab === 'pet' ? 'is-on' : ''}" data-hra-tab="pet">🐶 Động vật (14)</button>
        </div>
        ${renderDrawerBody()}
        <div class="hra-foot">
          <label><input type="checkbox" id="hraStepsChk" ${state.footstepsEnabled ? 'checked' : ''}> 👣 Bước chân tự động</label>
          <label><input type="checkbox" id="hraAutoSfxChk" ${state.sfxEnabled ? 'checked' : ''}> 🚦 Tự phát môi trường</label>
          <span class="hra-hint"><code>[J]</code> Còi hú · <code>[H]</code> Bóp còi</span>
        </div>
      </div>`;
  }

  function mountWidget() {
    if (document.getElementById('hanRoomAudioBar')) return;
    const style = document.createElement('style');
    style.textContent = `
      #hanRoomAudioBar { position: fixed; right: 8px; bottom: 45%; z-index: 9850; font-family: "Be Vietnam Pro", Inter, system-ui, sans-serif; color: #f8fafc; }
      #hanRoomAudioBar .hra-pill { max-width: calc(100vw - 16px); }
      #hanRoomAudioBar.is-min .hra-pill > :not(#hraMiniBtn) { display: none; }
      @keyframes hraSirenFlash {
        0%, 100% { background: #dc2626; box-shadow: 0 0 14px rgba(239, 68, 68, 0.85); }
        50%      { background: #2563eb; box-shadow: 0 0 14px rgba(59, 130, 246, 0.85); }
      }
      #hanRoomAudioBar .hra-pill {
        display: flex; align-items: center; gap: 6px; flex-wrap: wrap; padding: 6px 10px; border-radius: 999px;
        background: rgba(12, 31, 48, 0.88); backdrop-filter: blur(14px);
        border: 1.5px solid rgba(56, 189, 248, 0.78);
        box-shadow: 0 8px 24px rgba(2, 12, 27, 0.48), 0 0 16px rgba(56, 189, 248, 0.30);
        font-size: 11.5px;
      }
      #hanRoomAudioBar .hra-btn { border: 0; border-radius: 999px; padding: 4px 10px; cursor: pointer; background: rgba(255,255,255,0.16); color: #fff; font: inherit; font-weight: 700; white-space: nowrap; }
      #hanRoomAudioBar .hra-btn.is-on { background: linear-gradient(135deg, #0ea5e9, #0284c7); }
      #hanRoomAudioBar .hra-btn.is-siren-on { animation: hraSirenFlash 0.7s linear infinite; }
      #hanRoomAudioBar .hra-vol { width: 56px; accent-color: #38bdf8; cursor: pointer; }
      #hanRoomAudioBar .hra-drawer {
        position: absolute; left: 0; bottom: 50px; width: min(580px, 94vw); max-height: 74vh; overflow-y: auto;
        padding: 12px 14px; border-radius: 18px;
        background: rgba(10, 26, 42, 0.96); backdrop-filter: blur(18px);
        border: 1.5px solid rgba(56, 189, 248, 0.82); box-shadow: 0 18px 44px rgba(2, 12, 27, 0.72);
      }
      #hanRoomAudioBar .hra-tabs { display: flex; gap: 5px; flex-wrap: wrap; margin-bottom: 10px; }
      #hanRoomAudioBar .hra-tab { border: 1px solid rgba(125,211,252,0.3); border-radius: 999px; padding: 4px 8px; background: rgba(255,255,255,0.08); color: #e2e8f0; font: inherit; font-size: 10.8px; font-weight: 700; cursor: pointer; }
      #hanRoomAudioBar .hra-tab.is-on { background: linear-gradient(135deg, #0ea5e9, #0284c7); color: #fff; border-color: #bae6fd; }
      #hanRoomAudioBar .hra-sec-title { font-size: 11px; font-weight: 800; color: #7dd3fc; margin: 10px 0 6px; text-transform: uppercase; }
      #hanRoomAudioBar .hra-sec-title:first-child { margin-top: 0; }
      #hanRoomAudioBar .hra-siren-list { display: flex; flex-direction: column; gap: 6px; }
      #hanRoomAudioBar .hra-siren-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 7px 10px; border-radius: 12px; background: rgba(255,255,255,0.07); border: 1px solid rgba(125,211,252,0.28); font-size: 11.5px; }
      #hanRoomAudioBar .hra-siren-row.is-on { border-color: #f87171; background: rgba(220,38,38,0.18); }
      #hanRoomAudioBar .hra-siren-row code { font-size: 9.5px; color: #fde047; }
      #hanRoomAudioBar .hra-sw { border: 1px solid rgba(255,255,255,0.25); border-radius: 999px; padding: 5px 12px; background: rgba(15,23,42,0.75); color: #e2e8f0; font: inherit; font-size: 11px; font-weight: 800; cursor: pointer; }
      #hanRoomAudioBar .hra-sw.is-on { border-color: transparent; color: #fff; animation: hraSirenFlash 0.7s linear infinite; }
      #hanRoomAudioBar .hra-grid { display: flex; flex-wrap: wrap; gap: 5px; }
      #hanRoomAudioBar .hra-chip { border: 1px solid rgba(125,211,252,0.32); border-radius: 10px; padding: 5px 8px; background: rgba(255,255,255,0.07); color: #f8fafc; font: inherit; font-size: 11px; cursor: pointer; display: inline-flex; align-items: center; gap: 5px; }
      #hanRoomAudioBar .hra-chip code { font-size: 9.5px; color: #fde047; background: rgba(0,0,0,0.32); padding: 1px 5px; border-radius: 6px; }
      #hanRoomAudioBar .hra-chip:hover { background: rgba(56,189,248,0.26); }
      #hanRoomAudioBar .hra-chip.is-active { background: linear-gradient(135deg, #0ea5e9, #0284c7); border-color: #bae6fd; font-weight: 700; }
      #hanRoomAudioBar .hra-custom-box { display: flex; flex-direction: column; gap: 7px; }
      #hanRoomAudioBar .hra-row { display: flex; gap: 6px; align-items: center; }
      #hanRoomAudioBar .hra-in { flex: 1; min-width: 0; border: 1px solid rgba(125,211,252,0.4); border-radius: 10px; padding: 6px 9px; background: rgba(15,23,42,0.85); color: #fff; font: inherit; font-size: 11.5px; outline: none; }
      #hanRoomAudioBar .hra-file-btn { display: inline-block; width: 100%; text-align: center; border: 1px dashed rgba(56,189,248,0.65); border-radius: 10px; padding: 6px 10px; font-size: 11.5px; font-weight: 700; color: #bae6fd; cursor: pointer; background: rgba(14,165,233,0.12); }
      #hanRoomAudioBar .hra-plist { display: flex; flex-direction: column; gap: 5px; max-height: 150px; overflow-y: auto; }
      #hanRoomAudioBar .hra-pitem { display: flex; justify-content: space-between; align-items: center; gap: 8px; padding: 6px 9px; border-radius: 10px; background: rgba(255,255,255,0.08); font-size: 11.5px; }
      #hanRoomAudioBar .hra-pitem small { color: #94a3b8; font-size: 10px; }
      #hanRoomAudioBar .hra-pacts { display: flex; gap: 4px; }
      #hanRoomAudioBar .hra-mini { border: 0; border-radius: 7px; padding: 3px 7px; cursor: pointer; background: rgba(56,189,248,0.28); color: #fff; font-size: 11px; }
      #hanRoomAudioBar .hra-mini.is-del { background: rgba(239,68,68,0.38); }
      #hanRoomAudioBar .hra-empty { font-size: 11px; color: #94a3b8; text-align: center; padding: 10px; border: 1px dashed rgba(255,255,255,0.15); border-radius: 10px; }
      #hanRoomAudioBar .hra-foot { display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap; margin-top: 10px; padding-top: 8px; border-top: 1px solid rgba(255,255,255,0.12); font-size: 11px; }
      #hanRoomAudioBar .hra-hint code { color: #fde047; }
      @media (max-width: 899px) {
        #hanRoomAudioBar .hra-drawer { position: fixed; left: 3vw; right: 3vw; bottom: 10px; width: auto; }
      }
      @media (min-width: 900px) {
        #hanRoomAudioBar { left: 340px; right: auto; bottom: 10px; }
        #hanRoomAudioBar .hra-pill { max-width: calc(100vw - 354px); }
        #hanRoomAudioBar .hra-drawer { width: min(580px, calc(100vw - 354px)); }
      }
    `;
    document.head.appendChild(style);

    const bar = document.createElement('div');
    bar.id = 'hanRoomAudioBar';
    document.body.appendChild(bar);
    state.uiHost = bar;
    renderWidget();

    bar.addEventListener('click', (e) => {
      if (e.target.closest('#hraMiniBtn')) { barOpen = !barOpen; if (!barOpen) state.panelOpen = false; renderWidget(); return; }
      if (e.target.closest('#hraToggleBtn')) { setEnabled(!state.enabled); return; }
      if (e.target.closest('#hraQuickSirenBtn')) { toggleSiren(state.activeSirenKey || state.lastSirenKey); return; }
      if (e.target.closest('#hraQuickHornBtn')) { honkVehicle(state.selectedHorn); return; }
      if (e.target.closest('#hraDrawerBtn')) { state.panelOpen = !state.panelOpen; renderWidget(); return; }
      if (e.target.closest('#hraCopyAllBtn')) {
        navigator.clipboard?.writeText(exportAllFilenamesText()).catch(() => {});
        const btn = e.target.closest('#hraCopyAllBtn');
        btn.textContent = '✅ Đã chép!';
        setTimeout(() => { if (btn) btn.textContent = '📋 Copy 122 tên'; }, 1800);
        return;
      }
      const tb = e.target.closest('[data-hra-tab]');
      if (tb) { state.activeTab = tb.dataset.hraTab; state.searchQuery = ''; renderWidget(); return; }
      const st = e.target.closest('[data-siren-toggle]');
      if (st) { toggleSiren(st.dataset.sirenToggle); return; }
      const hk = e.target.closest('[data-horn-key]');
      if (hk) { honkVehicle(hk.dataset.hornKey); return; }
      if (e.target.closest('#hraAddTrackBtn')) {
        const title = document.getElementById('hraCustomTitle')?.value || '';
        const src = document.getElementById('hraCustomSrc')?.value || '';
        if (addCustomTrack(state.selectedVenue, title, src, false)) renderWidget();
        return;
      }
      const pc = e.target.closest('[data-play-custom]');
      if (pc) { state.enabled = true; saveState(); playRoom(state.selectedVenue, Number(pc.dataset.playCustom) || 0); return; }
      const dc = e.target.closest('[data-del-custom]');
      if (dc) { removeCustomTrack(state.selectedVenue, dc.dataset.delCustom); return; }
      const rk = e.target.closest('[data-room-key]');
      if (rk) { state.enabled = true; saveState(); playRoom(rk.dataset.roomKey); return; }
      const sk = e.target.closest('[data-sfx-key]');
      if (sk) triggerSfx(sk.dataset.sfxKey, { force: true });
    });

    bar.addEventListener('input', (e) => {
      if (!e.target) return;
      if (e.target.id === 'hraVolRange') setVolume((Number(e.target.value) || 0) / 100);
      else if (e.target.id === 'hraSearchIn') {
        state.searchQuery = e.target.value || '';
        const pos = e.target.selectionStart;
        renderWidget();
        const inp = document.getElementById('hraSearchIn');
        if (inp) { inp.focus(); try { inp.setSelectionRange(pos, pos); } catch (_) {} }
      }
    });

    bar.addEventListener('change', (e) => {
      if (!e.target) return;
      if (e.target.id === 'hraAutoSfxChk') { state.sfxEnabled = !!e.target.checked; saveState(); }
      else if (e.target.id === 'hraStepsChk') { state.footstepsEnabled = !!e.target.checked; saveState(); }
      else if (e.target.id === 'hraVenueSel') { state.selectedVenue = e.target.value; renderWidget(); }
      else if (e.target.id === 'hraLocalFileIn') {
        const file = e.target.files && e.target.files[0];
        if (!file) return;
        const url = URL.createObjectURL(file);
        const title = (document.getElementById('hraCustomTitle')?.value || '').trim() || file.name.replace(/\.[^.]+$/, '');
        addCustomTrack(state.selectedVenue, title, url, true);
      }
    });

    window.addEventListener('keydown', (e) => {
      if (document.activeElement && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) return;
      if (e.repeat) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return; // không cướp phím tắt trình duyệt
      if (e.defaultPrevented || window.HAN_DRIVE?.inCar) return; // để module xe xử lý [H]/[J]
      if (e.key === 'h' || e.key === 'H') honkVehicle(state.selectedHorn);
      else if (e.key === 'j' || e.key === 'J') toggleSiren(state.activeSirenKey || state.lastSirenKey);
    });
  }

  function bootstrap() {
    mountWidget();
    hookEngine();
    startAmbientSpawner();
    setTimeout(hookEngine, 1200);
    setTimeout(hookEngine, 3000);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bootstrap, { once: true });
  else bootstrap();

  window.HAN_ROOM_AUDIO = {
    playRoom, setEnabled, setVolume, triggerSfx,
    toggleSiren, stopSiren, honkVehicle,
    addCustomTrack, removeCustomTrack,
    exportAllFilenamesText,
    sirens: SIREN_CATALOG,
    horns: HORN_CATALOG,
    catalog: SOUND_CATALOG,
    publicVenues: PUBLIC_VENUES,
    totalCount: TOTAL_SOUNDS
  };
})();