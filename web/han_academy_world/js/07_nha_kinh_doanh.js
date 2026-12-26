'use strict';
/* ===== MỞ RỘNG ĐÔ THỊ: TƯ TRANG BỆNH VIỆN · CLB BI-A 2D · CHỢ · NHÂN SỰ · CHUNG CƯ · ĐỒ CÂU CÁ · TRƯỜNG HỌC ===== */
(()=>{
const EKEY='han_city_exp_v1';
let exp={job:'',jobShifts:0,rod:0,bait:5,fishCaught:0,bizaCleared:0,aptRent:0};
try{const s=JSON.parse(localStorage.getItem(EKEY)||'null');if(s)Object.assign(exp,s)}catch(e){}
const saveE=()=>{try{localStorage.setItem(EKEY,JSON.stringify(exp))}catch(e){}};

// Dùng chung 1 Ví Xu duy nhất (window.HAN_WALLET) với CIVIC — không bao giờ lệch dữ liệu localStorage!
const getXu=()=>window.HAN_WALLET?window.HAN_WALLET.get():0;
const deltaXu=(amt,note)=>window.HAN_WALLET?(amt<0?window.HAN_WALLET.spend(-amt,note):window.HAN_WALLET.add(amt,note)):false;

/* ===== 1. TƯ TRANG BỆNH VIỆN (MÁY ECG, TỦ THUỐC, CÂY TRUYỀN DỊCH, XE LĂN) ===== */
KIND.med_cabinet={
  w:44,h:60,col:[18,8],sh:14,act:'open_med_gear',lab:'Tủ Tư trang Bệnh viện (Đồ Bác sĩ · Y cụ)',
  d(g){
    OL(g,2,4,40,54,'#e2e8f0');R(g,4,6,36,50,'#f8fafc');
    OL(g,6,8,32,22,'#bae6fd');R(g,10,12,6,6,'#ef4444');R(g,20,12,6,6,'#38bdf8');R(g,28,12,6,6,'#22c55e');
    R(g,10,21,8,5,'#f59e0b');R(g,22,21,10,5,'#ffffff');
    R(g,19,35,6,14,'#ef4444');R(g,15,39,14,6,'#ef4444');
  }
};
KIND.ecg_mon={
  w:34,h:48,col:[14,6],sh:10,dyn:1,act:'heal_now',lab:'Máy đo Nhịp tim ECG',
  d(g,o,t){
    OL(g,4,34,26,12,'#cbd5e1');OL(g,14,22,6,12,'#64748b');
    OL(g,2,4,30,20,'#1e293b');R(g,4,6,26,16,'#064e3b');
    const px=(t*18|0)%22;
    R(g,5,14,24,1,'#10b981');R(g,5+px,9,2,8,'#4ade80');R(g,7+px,12,2,5,'#86efac');
  }
};
KIND.iv_stand={
  w:20,h:52,col:[6,5],sh:8,
  d(g){
    R(g,9,6,2,40,'#94a3b8');R(g,4,44,12,3,'#475569');R(g,5,6,10,2,'#94a3b8');
    OL(g,4,9,5,10,'#bae6fd');R(g,5,13,3,5,'#38bdf8');
  }
};
KIND.wheelchair={
  w:32,h:34,col:[12,6],sh:12,seat:1,
  d(g){
    disc(g,12,24,8,OUT);disc(g,12,24,6,'#94a3b8');disc(g,12,24,3,'#334155');
    OL(g,8,6,14,14,'#1d4ed8');R(g,20,14,8,12,'#475569');disc(g,26,28,3,OUT);
  }
};
// Bổ sung tư trang y tế vào bên trong Bệnh viện (MAPS.hospital)
MAPS.hospital.obj.push(
  ['med_cabinet',1.8,5.2],['med_cabinet',9.2,5.2],
  ['ecg_mon',5.5,8.2],['iv_stand',2.0,8.8],['iv_stand',9.0,14.2],['wheelchair',14.5,14.5]
);

/* ===== 2. NGOẠI THẤT & NỘI THẤT 6 CÔNG TRÌNH MỚI ===== */
function drawBigSign(g,W,y,bg,txt){
  OL(g,16,y,W-32,14,bg);g.font="bold 8px  'Segoe UI',Roboto,Arial,sans-serif";g.textAlign='center';g.fillStyle='#fff6d6';g.fillText(txt,W>>1,y+10);
}

/* A. CLB BI-A & GIẢI TRÍ (BILLIARDS) */
KIND.billiards_hq={
  w:212,h:186,sh:0,dyn:1,lt:[0,-45,92,.6],
  cols:o=>[[o.x-98,o.y-113,o.x-14,o.y-4],[o.x+14,o.y-113,o.x+98,o.y-4]], // va chạm phủ ~85% tường (sâu 113px), khe cửa 28px
  d(g,o,t){
    const neon=((t*3|0)%2)?'#34d399':'#a855f7';
    OL(g,8,54,196,124,'#1e1b4b');R(g,10,56,192,16,'#312e81');
    R(g,10,54,192,2,neon);R(g,10,72,192,2,neon);
    drawBigSign(g,212,56,'#064e3b','CLB BI-A · BILLIARDS CLUB');
    // Bi số 8 trang trí trên nóc
    disc(g,106,36,14,OUT);disc(g,106,36,12,'#111827');disc(g,106,35,5,'#f8fafc');
    g.font="bold 8px  'Segoe UI',Roboto,Arial,sans-serif";g.textAlign='center';g.fillStyle='#111827';g.fillText('8',106,38);
    [[20,90,48,46],[144,90,48,46]].forEach(([x,y,w,h])=>{
      OL(g,x,y,w,h,'#10b981');R(g,x+2,y+2,w-4,h-4,'#065f46');
      disc(g,x+14,y+22,4,'#f8fafc');disc(g,x+26,y+18,4,'#ef4444');disc(g,x+34,y+26,4,'#f59e0b');
    });
    OL(g,82,118,48,58,'#111827');R(g,85,121,20,52,'#6ee7b7');R(g,107,121,20,52,'#6ee7b7');
  }
};
KIND.pool_table={
  w:92,h:54,col:[42,18],sh:34,act:'open_biza',lab:'Chơi Bi-a 2D Mô phỏng (+Xu)',
  d(g){
    OL(g,2,6,88,42,'#6b4028');R(g,6,10,80,34,'#15803d');R(g,8,12,76,30,'#16a34a');
    [[6,10],[46,10],[86,10],[6,44],[46,44],[86,44]].forEach(([x,y])=>disc(g,x,y,3,'#111827'));
    disc(g,26,27,3,'#ffffff');disc(g,58,27,3,'#ef4444');disc(g,64,23,3,'#f59e0b');disc(g,64,31,3,'#3b82f6');disc(g,70,27,3,'#111827');
  }
};
KIND.arcade_cab={
  w:32,h:54,col:[13,8],sh:12,dyn:1,act:'play_arcade',lab:'Chơi Máy Game Arcade (+40 Xu)',
  d(g,o,t){
    const c=((t*4|0)%2)?'#38bdf8':'#f472b6';
    OL(g,4,4,24,48,'#312e81');R(g,6,6,20,8,c);
    OL(g,7,16,18,14,'#0f172a');R(g,9,18,14,10,'#1e293b');R(g,11+((t*6|0)%8),21,4,4,'#fde047');
    R(g,6,32,20,4,'#4f46e5');R(g,10,31,2,3,'#ef4444');R(g,18,32,3,2,'#22c55e');
  }
};
MAPS.billiards={
  n:'CLB Bi-a & Giải trí Đêm Hân Academy',w:26,h:20,sp:[13,17.5],rk:null,base:'wc',
  fill:[['fd',1,3,24,16],['b',3,5,20,12],['u',11,18,4,2]],
  obj:[
    ['pool_table',7.0,8.2],['pool_table',18.0,8.2],['pool_table',12.5,13.6],
    ['arcade_cab',2.5,5.0],['arcade_cab',23.0,5.0],['arcade_cab',2.5,14.5],['arcade_cab',23.0,14.5],
    ['counter',12.5,4.8],['biza_board',7.0,4.2],['sofa',5.0,16.5,{c:'#7a5aa0'}],['sofa',20.0,16.5,{c:'#7a5aa0'}],
    ['plant',1.8,17.5],['plant',23.8,17.5],
    ['pool_table',5.0,13.0], // bàn bi-a thứ tư
    ['pool_table',20.0,13.0], // bàn bi-a thứ năm
    ['stool',10.8,6.2], // ghế bar
    ['stool',12.5,6.2], // ghế bar
    ['stool',14.2,6.2], // ghế bar
    ['vend',23.3,9.8], // máy bán nước
  ],
  door:[[11,18.4,4,1.6,'city',11.0,48.3,'Ra Vành đai Tây']],
  npc:[
    {n:'Chủ CLB Bi-a',x:11.9,y:6.2,say:['Chào cơ thủ! Lại bất kỳ bàn Bi-a nào bấm [E] để đánh Bi-a 2D mô phỏng vật lý thật nhé! 🎱'],hair:'#2b2030',shirt:'#059669',pants:'#1e293b'},
    {n:'Khách chơi bi-a',x:12.5,y:10.5,w:1,say:['Cú này mà vào thì mình thắng ván rồi!'],hair:'#2b2030',shirt:'#a84a3e',pants:'#1e293b'}, // NPC Khách chơi bi-a
  ]
};

/* B. KHU CHỢ TRUYỀN THỐNG (CÁ · THỊT · RAU CỦ · ĐỒ THIẾT YẾU) */
KIND.market_hq={
  w:230,h:186,sh:0,lt:[0,-45,92,.55],
  cols:o=>[[o.x-108,o.y-108,o.x-14,o.y-4],[o.x+14,o.y-108,o.x+108,o.y-4]], // va chạm phủ ~85% tường (sâu 108px), khe cửa 28px
  d(g){
    OL(g,8,60,214,118,'#fef3c7');
    // Mái ngói đỏ truyền thống + mái bạt sọc sạp chợ
    OL(g,4,34,222,28,'#b91c1c');R(g,6,36,218,4,'#ef4444');
    drawBigSign(g,230,42,'#7f1d1d','CHỢ THÀNH PHỐ · CÁ · THỊT · THIẾT YẾU');
    // 3 sạp hàng mở ngoài trời: Sạp Cá (xanh), Sạp Thịt (đỏ), Sạp Rau củ (xanh lá)
    [[16,86,60,82,'#0284c7','#bae6fd','CÁ TƯƠI'],[85,86,60,82,'#dc2626','#fecaca','THỊT TƯƠI'],[154,86,60,82,'#16a34a','#bbf7d0','RAU & ĐỒ']].forEach(([x,y,w,h,c1,c2,lb])=>{
      OL(g,x,y,w,16,c1);for(let sx=x+2;sx<x+w-4;sx+=10)R(g,sx,y+2,5,12,'#ffffff');
      OL(g,x+2,y+18,w-4,46,c2);OL(g,x,y+52,w,26,'#92400e');
      g.font="bold 7px  'Segoe UI',Roboto,Arial,sans-serif";g.textAlign='center';g.fillStyle='#fef3c7';g.fillText(lb,x+(w>>1),y+68);
    });
  }
};

/* C. CÔNG TY NHÂN SỰ HÂN CORP */
KIND.hr_hq={
  w:210,h:198,sh:0,lt:[0,-55,90,.55],
  cols:o=>[[o.x-98,o.y-132,o.x-14,o.y-4],[o.x+14,o.y-132,o.x+98,o.y-4]], // va chạm phủ ~85% tường (sâu 132px), khe cửa 28px
  d(g){
    OL(g,8,44,194,146,'#1e293b');R(g,10,46,190,14,'#0f172a');
    drawBigSign(g,210,47,'#1d4ed8','CÔNG TY NHÂN SỰ · HÂN CORP');
    // Vách kính văn phòng xanh hiện đại
    for(let y=70;y<128;y+=28)for(let x=18;x<182;x+=36){
      OL(g,x,y,30,22,'#38bdf8');R(g,x+2,y+2,26,18,'#7dd3fc');R(g,x+4,y+4,6,14,'#e0f2fe');
    }
    OL(g,82,134,46,56,'#0f172a');R(g,85,137,19,50,'#bae6fd');R(g,106,137,19,50,'#bae6fd');
    OL(g,74,186,62,6,'#cbd5e1');
  }
};
KIND.hr_desk={
  w:104,h:54,col:[48,18],sh:36,act:'open_hr',lab:'Quầy Nhân sự (Xin việc · Làm ca nhận Lương Xu)',
  d(g){
    OL(g,2,18,100,34,'#1e293b');OL(g,0,14,104,7,'#38bdf8');R(g,12,26,80,4,'#f5d86a');
    OL(g,18,2,22,14,'#0f172a');R(g,20,4,18,10,'#7dd3fc');OL(g,66,2,22,14,'#0f172a');R(g,68,4,18,10,'#86efac');
  }
};
MAPS.hr_office={
  n:'Công ty Nhân sự & Việc làm Hân Corp',w:26,h:20,sp:[13,17.5],rk:null,base:'wp',
  fill:[['m',1,3,24,16],['b',10,6,6,12],['n',17,8,7,8],['u',11,18,4,2]],
  obj:[
    ['hr_desk',12.5,6.0],['job_board',5.5,4.5],['job_board',19.5,4.5],
    ['desk',4.5,11.0],['chair',4.5,12.2],
    ['desk',20.5,11.5],['chair',20.5,10.2],['chair',20.5,12.8],
    ['sofa',5.5,16.0,{c:'#1d4ed8'}],['sofa',19.5,16.5,{c:'#1d4ed8'}],
    ['plant',1.8,4.8],['plant',23.5,4.8],['plant',1.8,17.5],['plant',23.5,17.5],
    ['clock',13,2.2], // đồng hồ
    ['paint',8.5,2.2], // tranh văn phòng
    ['paint',17.5,2.2], // tranh văn phòng
    ['desk',7.8,10.5], // bàn tuyển dụng thêm
    ['chair',7.8,11.7], // ghế nhân viên
    ['rack',2.6,8.0], // tủ hồ sơ
    ['vend',2.2,13.5], // máy bán nước
    ['rack',23.4,17.0], // kệ hồ sơ
  ],
  door:[[11,18.4,4,1.6,'city',40.0,8.6,'Ra Đại lộ Bắc']],
  npc:[
    {n:'Giám đốc Nhân sự',x:12.5,y:4.8,say:['Chào ứng viên! Xem Bảng Việc Làm hoặc bấm [E] tại quầy để chọn nghề & làm ca nhận lương Xu nhé! 💼'],hair:'#2b2030',shirt:'#1e293b',pants:'#0f172a'},
    {n:'Chuyên viên Phỏng vấn',x:20.5,y:10.0,say:['Phòng phỏng vấn ở đây sẵn sàng chào đón ứng viên tài năng của Hân Academy!'],hair:'#6b4028',shirt:'#2563eb',pants:'#1e293b'},
    {n:'Nhân viên Tuyển dụng',x:7.8,y:9.6,say:['Mình đang sàng lọc hồ sơ, bạn xem Bảng Việc Làm nhé!'],hair:'#2b2030',shirt:'#2563eb',pants:'#1e293b'}, // NPC Nhân viên Tuyển dụng
    {n:'Ứng viên chờ phỏng vấn',x:8.0,y:15.0,w:1,say:['Hồi hộp quá, sắp tới lượt phỏng vấn rồi!'],hair:'#6b4028',shirt:'#f2829a',pants:'#3d526b'}, // NPC Ứng viên chờ phỏng vấn
  ]
};

/* D. TÒA CHUNG CƯ CAO CẤP SKYVIEW */
KIND.apt_hq={
  w:216,h:230,sh:0,lt:[0,-60,96,.6],
  cols:o=>[[o.x-100,o.y-181,o.x-14,o.y-4],[o.x+14,o.y-181,o.x+100,o.y-4]], // va chạm phủ ~85% tường (sâu 181px), khe cửa 28px
  d(g){
    OL(g,10,18,196,204,'#f1f5f9');R(g,12,20,192,16,'#334155');
    drawBigSign(g,216,22,'#0f172a','CHUNG CƯ CAO CẤP · SKYVIEW');
    // 4 tầng căn hộ có ban công lan can
    for(let fl=0;fl<4;fl++){
      const y=46+fl*32;
      [22,82,142].forEach(x=>{
        OL(g,x,y,50,22,'#475569');R(g,x+2,y+2,46,18,'#7dd3fc');R(g,x+4,y+4,8,14,'#e0f2fe');
        OL(g,x-2,y+16,54,6,'#cbd5e1');R(g,x,y+18,50,2,'#94a3b8');
      });
    }
    // Sảnh lễ tân tầng trệt
    OL(g,76,174,64,48,'#1e293b');R(g,80,178,26,42,'#bae6fd');R(g,110,178,26,42,'#bae6fd');
    OL(g,68,166,80,8,'#d97706');
  }
};
KIND.apt_elev={
  w:48,h:58,col:[20,8],sh:14,act:'open_apt',lab:'Thang máy Chung cư (Thuê phòng · Nghỉ ngơi)',
  d(g){
    OL(g,2,4,44,52,'#475569');R(g,6,14,17,40,'#cbd5e1');R(g,25,14,17,40,'#cbd5e1');
    OL(g,14,6,20,6,'#0f172a');R(g,18,8,12,2,'#4ade80');
  }
};
/* E. KHU BÁN ĐỒ CÂU CÁ VEN SÔNG */
KIND.fishing_hq={
  w:176,h:154,sh:0,lt:[0,-40,78,.5],
  cols:o=>[[o.x-82,o.y-86,o.x-14,o.y-4],[o.x+14,o.y-86,o.x+82,o.y-4]], // va chạm phủ ~85% tường (sâu 86px), khe cửa 28px
  d(g){
    OL(g,8,54,160,92,'#92400e');R(g,10,56,156,88,'#b45309');
    OL(g,4,34,168,22,'#0369a1');R(g,6,36,164,4,'#38bdf8');
    drawBigSign(g,176,38,'#0c4a6e','ĐỒ CÂU CÁ · CÂU SÔNG');
    // Giá trưng bày cần câu + phao + xô cá
    for(let x=20;x<66;x+=10){R(g,x,72,2,54,'#fef08a');R(g,x-1,120,4,4,'#ef4444')}
    OL(g,72,82,42,60,'#1e293b');R(g,75,85,36,54,'#7dd3fc');
    OL(g,122,92,36,42,'#0284c7');R(g,126,98,28,28,'#bae6fd');disc(g,140,112,6,'#f97316');
  }
};

/* F. NGÔI TRƯỜNG HỌC VIỆN HÂN ACADEMY (📚 HỌC TẬP · 🎮 GIẢI TRÍ · 🌳 SINH HOẠT) */
KIND.school_hq={
  w:292,h:210,sh:0,lt:[0,-55,112,.6],
  cols:o=>[[o.x-138,o.y-125,o.x-14,o.y-4],[o.x+14,o.y-125,o.x+138,o.y-4]], // va chạm phủ ~85% tường (sâu 125px), khe cửa 28px
  d(g){
    OL(g,10,64,272,138,'#fef3c7');R(g,12,184,268,16,'#d6d3d1');
    // Mái đỏ + Tháp đồng hồ giữa mái
    OL(g,6,38,280,28,'#b91c1c');R(g,8,40,276,4,'#ef4444');
    OL(g,120,6,52,38,'#fde68a');OL(g,114,2,64,8,'#991b1b');
    disc(g,146,24,11,OUT);disc(g,146,24,9,'#ffffff');R(g,145,18,2,7,OUT);R(g,145,24,6,2,OUT);
    drawBigSign(g,292,46,'#1e3a8a','TRƯỜNG HỌC VIỆN HÂN ACADEMY');
    // 2 hàng cửa sổ lớp học
    [24,64,200,240].forEach(x=>[82,132].forEach(y=>{
      OL(g,x,y,30,32,'#78350f');R(g,x+2,y+2,26,28,'#93c5fd');R(g,x+4,y+4,6,22,'#e0f2fe');
      R(g,x+14,y+2,2,28,'#78350f');R(g,x+2,y+15,26,2,'#78350f');
    }));
    // Cổng vòm vào trường rộng rãi
    OL(g,116,134,60,66,'#78350f');R(g,120,138,25,58,'#92400e');R(g,147,138,25,58,'#92400e');
    OL(g,108,194,76,8,'#e7e5e4');
  }
};
KIND.blackboard={
  w:96,h:48,col:[44,6],sh:10,act:'school_study',lab:'📚 Học tập trên lớp (+60 Xu)',
  d(g){
    OL(g,2,4,92,40,'#78350f');R(g,5,7,86,34,'#14532d');
    g.font="bold 7px  'Segoe UI',Roboto,Arial,sans-serif";g.textAlign='center';g.fillStyle='#f8fafc';
    g.fillText('TOÁN · LÝ · HÓA 12',48,19);g.fillText('Δ=b²-4ac · F=ma',48,31);
  }
};
KIND.pc_desk={
  w:54,h:42,col:[24,12],sh:18,dyn:1,act:'school_pc',lab:'💻 Phòng máy tính (Code AI +70 Xu)',
  d(g,o,t){
    OL(g,2,18,50,22,'#475569');R(g,4,20,46,6,'#94a3b8');
    [8,30].forEach(x=>{
      OL(g,x,4,16,12,'#0f172a');R(g,x+2,6,12,8,'#0284c7');
      R(g,x+3,8+((t*4|0)%4),8,1,'#4ade80');
    });
  }
};
KIND.piano_kb={
  w:58,h:38,col:[26,10],sh:16,act:'school_music',lab:'🎵 Phòng Âm nhạc (Chơi Piano)',
  d(g){
    OL(g,2,4,54,24,'#1e1b4b');R(g,4,14,50,12,'#ffffff');
    for(let x=8;x<50;x+=7)R(g,x,14,3,7,'#111827');
    OL(g,6,28,4,8,'#1e1b4b');OL(g,48,28,4,8,'#1e1b4b');
  }
};
KIND.school_screen={
  w:84,h:48,col:[38,8],sh:12,dyn:1,act:'open_cinema',lab:'🎬 Góc Rạp phim Học đường',
  d(g,o,t){
    OL(g,2,4,80,40,'#1e1b4b');R(g,5,7,74,34,'#0f172a');
    const c=['#38bdf8','#f472b6','#fde047'][(t*2|0)%3];
    disc(g,42,24,10,c);R(g,39,20,8,8,'#ffffff');
  }
};
KIND.canteen_desk={
  w:96,h:54,col:[44,18],sh:34,act:'open_minimart',lab:'🍱 Căn tin Trường học (Mua đồ ăn vặt)',
  d(g){
    OL(g,2,18,92,34,'#d97706');OL(g,0,14,96,6,'#fef3c7');
    R(g,10,4,24,10,'#38bdf8');R(g,42,4,24,10,'#f472b6');R(g,72,4,16,10,'#22c55e');
  }
};

// Bản đồ Trường Học viện 32x24 với đủ 3 khu: 📚 Học tập · 🎮 Giải trí · 🌳 Sinh hoạt!
MAPS.school={
  n:'Trường Học viện Hân Academy (Học tập · Thư viện · Giải trí)',w:34,h:26,sp:[17,23.2],rk:RK,base:'h',
  fill:[
    ['p',1,3,32,22],
    // Khu 1 (Trái trên): 📚 Lớp học (6 bàn đôi), Bàn thí nghiệm STEM & Phòng máy tính
    ['w',2,4,15,10],
    // Khu 2 (Phải trên): 📖 Thư viện mini + 🎮 Giải trí (Arcade, Âm nhạc, Nghệ thuật, Rạp phim)
    ['b',19,4,13,10],
    // Khu 3 (Dưới): 🌳 Sân trường, Vườn xanh, Sân bóng rổ & Căn tin rộng
    ['g',2,16,10,8],['o',12,15,9,9],['n',21,16,11,8],
    ['u',15,24,4,2]
  ],
  obj:[
    // 📚 KHU HỌC TẬP: Bảng đen + 6 Bàn đôi học sinh (2 dãy x 3 hàng) + Bàn thí nghiệm + 2 Bàn máy tính
    ['blackboard',6.5,4.2],['podium',6.5,5.6],
    ['desk_school',4.0,7.8],['chair',3.2,8.9],['chair',4.8,8.9],
    ['desk_school',9.0,7.8],['chair',8.2,8.9],['chair',9.8,8.9],
    ['desk_school',4.0,10.2],['chair',3.2,11.3],['chair',4.8,11.3],
    ['desk_school',9.0,10.2],['chair',8.2,11.3],['chair',9.8,11.3],
    ['desk_school',4.0,12.6],['chair',3.2,13.7],['chair',4.8,13.7],
    ['desk_school',9.0,12.6],['chair',8.2,13.7],['chair',9.8,13.7],
    // Góc STEM & Phòng máy tính
    ['shelf',13.0,4.2],['shelf',15.5,4.2],
    ['desk_lab',14.2,7.4],['stool',13.4,8.5],['stool',15.0,8.5],
    ['pc_desk',13.2,11.2],['chair',13.2,12.4],
    ['pc_desk',15.6,11.2],['chair',15.6,12.4],
    // 📖 GÓC ĐỌC SÁCH & 🎮 GIẢI TRÍ (Phải trên)
    ['shelf',20.5,4.2],['desk_carrel',20.5,7.2],['chair',20.5,8.4],
    ['desk_long',24.8,7.2],['chair',23.6,8.4],['chair',26.0,8.4],
    ['arcade_cab',28.6,5.0],['arcade_cab',30.6,5.0],
    ['piano_kb',29.2,8.6],['guitar',31.2,8.8],
    ['easel',30.6,12.2],
    ['school_screen',23.5,11.2],['sofa',23.5,13.0,{c:'#7a5aa0'}],
    // 🌳 KHU SINH HOẠT: Vườn trường có bàn tròn ngoài trời + Sân bóng rổ + Căn tin nhiều kiểu bàn
    ['tree',3.8,18.0],['planter',7.5,17.2],['bench',7.5,19.4],['planter',4.2,22.2],
    ['desk_round',8.8,22.2],['chair',7.4,22.6],['chair',10.2,22.6],
    ['bball_court',16.5,21.0],
    ['canteen_desk',26.5,17.0],
    ['table',23.5,20.2],['chair',22.2,20.8],['chair',24.8,20.8],
    ['table',29.0,20.2],['chair',27.7,20.8],['chair',30.3,20.8],
    ['desk_round',24.0,23.0],['chair',22.6,23.3],['chair',25.4,23.3],
    ['table',29.0,23.0],['chair',27.7,23.5],['chair',30.3,23.5],
    ['plant',1.8,23.5],['plant',31.5,23.5]
  ],
  door:[[15,24.4,4,1.6,'city',16.5,8.6,'Ra cổng Trường Hân Academy']],
  npc:[
    {n:'Cô Giáo Minh',x:6.5,y:5.6,say:['Chào em! Lớp học đã mở rộng 6 bàn đôi, thêm bàn thí nghiệm Lý-Hóa và phòng máy tính rồi nhé!'],hair:'#2b2030',shirt:'#f4efe6',pants:'#1e3a8a'},
    {n:'CLB Học sinh',x:24.8,y:9.2,say:['Khu này vừa có bàn đọc dài, bàn tự học vách ngăn, vừa có Arcade, Piano & Rạp phim học đường!'],hair:'#6b4028',shirt:'#a855f7',pants:'#1e293b'},
    {n:'Cô Căn tin',x:26.5,y:18.4,say:['Ra chơi rồi! Căn tin mới kê thêm nhiều bàn ăn và bàn tròn ngoài vườn cho cả lớp ngồi chung nha!'],hair:'#8c5a3c',shirt:'#d97706',pants:'#3d526b'}
  ]
};

/* ===== 3. ĐĂNG KÝ 6 CÔNG TRÌNH MỚI LÊN BẢN ĐỒ THÀNH PHỐ & WORLD MAP [M] ===== */
const NEW_BLDS=[
  {id:'billiards',kind:'billiards_hq',tx:11.0,ty:46.5,sp:[11.0,48.3],map:'billiards',col:'#10b981',s:'🎱 CLB Bi-a',    l:'CLB Bi-a & Giải trí Hân Club',        gp:'Vành đai Bờ Tây',     d:'Bước vào trong để chơi mô phỏng Bi-a 2D vật lý thật & máy game Arcade kiếm Xu Học Viện!'},
  {id:'market',   kind:'market_hq',   tx:10.5,ty:73.5,sp:[10.5,75.4],map:'market',       col:'#dc2626',s:'🐟 Chợ Phố',     l:'Chợ Truyền thống Thành phố',          gp:'Bờ Tây Nam',          d:'Sạp cá tươi, thịt tươi, rau củ sạch & đồ thiết yếu (bộ sơ cứu, ô che mưa) mở cửa mỗi ngày.'},
  {id:'hr',       kind:'hr_hq',       tx:40.0,ty:7.0, sp:[40.0,8.6], map:'hr_office',col:'#2563eb',s:'🏢 Nhân sự',     l:'Công ty Nhân sự Hân Corp',            gp:'Đại lộ Bắc Bờ Tây',   d:'Trung tâm tuyển dụng & việc làm — chọn nghề, làm ca nhanh nhận lương Xu Học Viện.'},
  {id:'apt',      kind:'apt_hq',      tx:9.5, ty:87.5,sp:[9.5,89.4], map:'apartment',col:'#f59e0b',s:'🏙️ Chung cư',    l:'Tòa Chung cư Cao cấp Skyview',        gp:'Vành đai Tây Nam',    d:'Chung cư cư dân có sảnh bảo vệ, hòm thư, thang máy & các Căn hộ Mini hoàn chỉnh như ngôi nhà thu nhỏ (phòng khách, bếp, ngủ, WC).'},
  {id:'fishing',  kind:'fishing_hq',  tx:79.3,ty:68.0,sp:[79.8,70.2],map:'fishing_shop',       col:'#0284c7',s:'🎣 Đồ Câu Cá',   l:'Tiệm Đồ Câu & Bến Câu Cá Ven Sông',   gp:'Bờ Đông Ven Sông',    d:'Mua cần câu tre/Carbon VIP, mồi câu & ra bến cầu gỗ ven sông thả cần câu cá kiếm Xu!'},
  {id:'school',   kind:'school_hq',   tx:16.5,ty:7.0, sp:[16.5,8.6], map:'school',   col:'#eab308',s:'🏫 Trường Học',  l:'Trường Học viện Hân Academy',         gp:'Đại lộ Bắc Bờ Tây',   d:'Đầy đủ 3 khu: 📚 Học tập (Lớp, Thư viện, Phòng máy) · 🎮 Giải trí (Arcade, Nhạc, Vẽ, Phim) · 🌳 Sinh hoạt (Sân, Căn tin, Vườn, Thể thao).'}
];

window.HAN_BIZ_BLDS=(window.HAN_BIZ_BLDS||[]).concat(NEW_BLDS);
NEW_BLDS.forEach(b=>{
  MAPS.city.obj.push([b.kind,b.tx,b.ty]);
  if(window.CIVIC_BUILDINGS)window.CIVIC_BUILDINGS.push(b);
  if(WMAP&&WMAP._z){
    const MW=380,MH=240,x=b.tx/GEO.W*MW,y=b.ty/GEO.H*MH;
    WMAP._z.push({id:b.id,open:1,to:['city',b.sp[0],b.sp[1]],l:b.l,s:b.s,gp:b.gp,tx:b.tx,ty:b.ty,col:b.col,d:b.d,x,y,hv:0,rc:[x-20,y-16,40,32]});
  }
});

/* ===== 4. MÔ PHỎNG BI-A 2D VẬT LÝ THẬT (CANVAS POOL SIMULATOR) ===== */
let bizaRaf=0;
function openBizaModal(){
  const box=$('#civic');
  window.HAN_CIVIC.open=1;window.HAN_CIVIC.kind='biza';ENGINE.keys={};
  box.innerHTML=
    '<h3><span>🎱 MÔ PHỎNG BI-A 2D VẬT LÝ THẬT (+30 XU / BI)</span><button id="cvX">✕ Đóng</button></h3>'+
    '<div class="card" style="text-align:center;padding:6px">Kéo ngược chuột từ <b>Bi Trắng</b> để ngắm hướng & chỉnh lực, thả ra để đánh! · Đã dọn bàn: <b>'+exp.bizaCleared+'</b> · Điểm ván: <b id="bzPt">0</b>'+
    '<canvas id="bizaCv" width="360" height="200"></canvas>'+
    '<div style="display:flex;justify-content:center;gap:8px;margin-top:4px"><button id="bzReset">🔄 Xếp lại bi</button><small style="align-self:center">Bi trắng rơi lỗ sẽ tự đặt lại</small></div></div>';
  box.style.display='block';
  const cvB=$('#bizaCv'),g=cvB.getContext('2d'),W=360,H=200,RAD=8;
  const POCKETS=[[12,12],[W/2,10],[W-12,12],[12,H-12],[W/2,H-10],[W-12,H-12]];
  let balls=[],score=0,drag=null,mx=0,my=0;
  const reset=()=>{
    score=0;$('#bzPt').textContent='0';
    balls=[
      {x:95,y:100,vx:0,vy:0,c:'#ffffff',cue:1},
      {x:235,y:100,vx:0,vy:0,c:'#facc15'},
      {x:251,y:91, vx:0,vy:0,c:'#3b82f6'},
      {x:251,y:109,vx:0,vy:0,c:'#ef4444'},
      {x:267,y:82, vx:0,vy:0,c:'#a855f7'},
      {x:267,y:100,vx:0,vy:0,c:'#111827'},
      {x:267,y:118,vx:0,vy:0,c:'#f97316'}
    ];
  };
  reset();
  const posB=e=>{const r=cvB.getBoundingClientRect();return[(e.clientX-r.left)/r.width*W,(e.clientY-r.top)/r.height*H]};
  const moving=()=>balls.some(b=>Math.hypot(b.vx,b.vy)>.12);
  cvB.onpointerdown=e=>{
    if(moving())return;
    const[x,y]=posB(e);drag={x,y};mx=x;my=y;cvB.setPointerCapture(e.pointerId);
  };
  cvB.onpointermove=e=>{if(!drag)return;[mx,my]=posB(e)};
  cvB.onpointerup=()=>{
    if(!drag)return;
    const cue=balls.find(b=>b.cue);
    if(cue){
      const dx=drag.x-mx,dy=drag.y-my,len=Math.min(120,Math.hypot(dx,dy));
      if(len>6){
        const ang=Math.atan2(dy,dx),pwr=len*.135;
        cue.vx=Math.cos(ang)*pwr;cue.vy=Math.sin(ang)*pwr;
        ITM.snd(320,.06,'triangle',.09);
      }
    }
    drag=null;
  };
  $('#bzReset').onclick=reset;
  $('#cvX').onclick=()=>{cancelAnimationFrame(bizaRaf);window.HAN_CIVIC.close()};

  function tick(){
    if(!window.HAN_CIVIC.open||window.HAN_CIVIC.kind!='biza')return;
    bizaRaf=requestAnimationFrame(tick);
    // Vật lý va chạm bi & băng
    for(const b of balls){
      b.x+=b.vx;b.y+=b.vy;b.vx*=.985;b.vy*=.985;
      if(Math.abs(b.vx)<.04)b.vx=0;if(Math.abs(b.vy)<.04)b.vy=0;
      if(b.x<12+RAD){b.x=12+RAD;b.vx=Math.abs(b.vx)*.85}
      if(b.x>W-12-RAD){b.x=W-12-RAD;b.vx=-Math.abs(b.vx)*.85}
      if(b.y<12+RAD){b.y=12+RAD;b.vy=Math.abs(b.vy)*.85}
      if(b.y>H-12-RAD){b.y=H-12-RAD;b.vy=-Math.abs(b.vy)*.85}
    }
    // Va chạm đàn hồi giữa các bi
    for(let i=0;i<balls.length;i++)for(let j=i+1;j<balls.length;j++){
      const a=balls[i],b=balls[j],dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy);
      if(d>0&&d<RAD*2){
        const nx=dx/d,ny=dy/d,ov=(RAD*2-d)/2;
        a.x-=nx*ov;a.y-=ny*ov;b.x+=nx*ov;b.y+=ny*ov;
        const dv=(a.vx-b.vx)*nx+(a.vy-b.vy)*ny;
        if(dv>0){
          a.vx-=dv*nx*.96;a.vy-=dv*ny*.96;b.vx+=dv*nx*.96;b.vy+=dv*ny*.96;
          if(dv>1.2)ITM.snd(680,.03,'sine',.06);
        }
      }
    }
    // Kiểm tra rơi lỗ
    for(let i=balls.length-1;i>=0;i--){
      const b=balls[i];
      if(POCKETS.some(([px,py])=>Math.hypot(b.x-px,b.y-py)<14)){
        if(b.cue){b.x=95;b.y=100;b.vx=0;b.vy=0;UI.toast('⚪ Bi trắng rơi lỗ — đặt lại vị trí!')}
        else{
          balls.splice(i,1);score+=10;$('#bzPt').textContent=score;
          ITM.snd(880,.1,'triangle',.08);
          if(window.HAN_WALLET&&window.HAN_WALLET.check('biza_pot',0,10,'Thưởng Bi-a').ok){window.HAN_WALLET.mark('biza_pot');deltaXu(30,'Đánh Bi-a vào lỗ')}
          if(balls.length==1){
            exp.bizaCleared++;saveE();
            if(window.HAN_WALLET&&window.HAN_WALLET.check('biza_clr',60,2,'Dọn bàn Bi-a').ok){window.HAN_WALLET.mark('biza_clr');deltaXu(150,'Dọn sạch bàn Bi-a!');UI.toast('🏆 Dọn sạch bàn Bi-a! Thưởng nóng +150 Xu Học Viện!')}
            else UI.toast('🏆 Dọn sạch bàn Bi-a! (Đã hết lượt thưởng Xu hôm nay)');
            setTimeout(reset,900);
          }
        }
      }
    }
    // Vẽ bàn Bi-a
    g.fillStyle='#15803d';g.fillRect(0,0,W,H);
    g.strokeStyle='#166534';g.lineWidth=12;g.strokeRect(6,6,W-12,H-12);
    g.strokeStyle='rgba(255,255,255,.18)';g.lineWidth=1;g.beginPath();g.moveTo(95,12);g.lineTo(95,H-12);g.stroke();
    POCKETS.forEach(([px,py])=>{g.fillStyle='#090d14';g.beginPath();g.arc(px,py,11,0,6.28);g.fill()});
    // Tia ngắm + cơ Bi-a
    const cue=balls.find(b=>b.cue);
    if(drag&&cue&&!moving()){
      const dx=drag.x-mx,dy=drag.y-my,len=Math.min(120,Math.hypot(dx,dy)),ang=Math.atan2(dy,dx);
      g.save();g.strokeStyle='rgba(255,255,255,.55)';g.setLineDash([4,4]);g.lineWidth=1.5;
      g.beginPath();g.moveTo(cue.x,cue.y);g.lineTo(cue.x+Math.cos(ang)*140,cue.y+Math.sin(ang)*140);g.stroke();
      g.setLineDash([]);g.strokeStyle='#d9a070';g.lineWidth=4;
      g.beginPath();g.moveTo(cue.x-Math.cos(ang)*(14+len*.35),cue.y-Math.sin(ang)*(14+len*.35));
      g.lineTo(cue.x-Math.cos(ang)*(95+len*.35),cue.y-Math.sin(ang)*(95+len*.35));g.stroke();
      g.restore();
    }
    balls.forEach(b=>{
      g.fillStyle='rgba(0,0,0,.35)';g.beginPath();g.arc(b.x+2,b.y+2,RAD,0,6.28);g.fill();
      g.fillStyle=b.c;g.beginPath();g.arc(b.x,b.y,RAD,0,6.28);g.fill();
      g.fillStyle='rgba(255,255,255,.45)';g.beginPath();g.arc(b.x-2,b.y-2,2.5,0,6.28);g.fill();
    });
  }
  tick();
}

/* ===== 5. CÁC MENU TƯƠNG TÁC MỚI (TƯ TRANG BỆNH VIỆN · CHỢ · NHÂN SỰ · CHUNG CƯ · CÂU CÁ) ===== */
function openExpModal(kind){
  const box=$('#civic'),xu=getXu();
  window.HAN_CIVIC.open=1;window.HAN_CIVIC.kind=kind;ENGINE.keys={};
  let h='';
  if(kind=='med_gear'){
    h='<h3><span>🏥 TƯ TRANG & ĐỒNG PHỤC BỆNH VIỆN</span><button id="cvX">✕ Đóng</button></h3>'+
      '<div class="card"><b>👨‍⚕️ Mặc Đồng phục Y tế ngay lập tức:</b><div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px">'+
      '<button id="wearDoc" class="on">🩺 Áo Blouse Bác sĩ</button><button id="wearNur" class="on">💉 Đồng phục Y tá</button><button id="wearNorm">👕 Về trang phục thường</button></div></div>'+
      '<div class="card"><b>🩹 Lấy Tư trang & Y cụ cầm tay (Miễn phí cho Công dân):</b><div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px">'+
      '<button id="getAid" class="on">🩹 Bộ sơ cứu Y tế</button><button id="getVit" class="on">💊 Thuốc bổ Năng lượng</button></div></div>';
    box.innerHTML=h;box.style.display='block';
    $('#cvX').onclick=()=>window.HAN_CIVIC.close();
    $('#wearDoc').onclick=()=>{ENGINE.p.style={hair:'#2b2030',shirt:'#f8fafc',pants:'#38bdf8'};UI.toast('🩺 Đã mặc Áo Blouse Bác sĩ!');window.HAN_CIVIC.close()};
    $('#wearNur').onclick=()=>{ENGINE.p.style={hair:'#6b4028',shirt:'#bae6fd',pants:'#f8fafc'};UI.toast('💉 Đã mặc Đồng phục Y tá!');window.HAN_CIVIC.close()};
    $('#wearNorm').onclick=()=>{ENGINE.p.style={hair:'#3b2a24',shirt:'#c0504a',pants:'#3d526b'};UI.toast('👕 Đã đổi lại trang phục thường!');window.HAN_CIVIC.close()};
    $('#getAid').onclick=()=>{ITM.give('first_aid');window.HAN_CIVIC.close()};
    $('#getVit').onclick=()=>{ITM.give('med_kit');window.HAN_CIVIC.close()};
    return;
  }
  if(kind=='market'){
    const items=[
      ['veggies','🥬 Rau củ tươi vườn nhà',5],['fruit_plate','🍎 Trái cây tươi theo mùa',8],['sandwich','🍞 Bánh mì nóng giòn',8],
      ['fresh_fish','🐟 Cá tươi sống',12],['first_aid','🩹 Bộ sơ cứu thiết yếu',12],['fresh_meat','🥩 Thịt tươi sạch',15],
      ['umbrella_hand','☂️ Ô che mưa',15],['lantern','🔦 Đèn pin / Đèn lồng',15]
    ];
    h='<h3><span>🐟 CHỢ TRUYỀN THỐNG THÀNH PHỐ</span><button id="cvX">✕ Đóng</button></h3>'+
      '<div class="card">Ví hiện có: <b>'+xu+' Xu</b> · Thực phẩm tươi sống & nhu yếu phẩm (Giá chuẩn Mục 10.8: <b>5–15 Xu</b>):</div><div class="grid2">';
    items.forEach(([id,nm,pr])=>h+='<div class="card" style="display:flex;justify-content:space-between;align-items:center;margin-bottom:0"><span><b>'+nm+'</b><br>'+pr+' Xu</span><button data-mk="'+id+'" data-pr="'+pr+'" class="on">Mua</button></div>');
    h+='</div>';
    box.innerHTML=h;box.style.display='block';
    $('#cvX').onclick=()=>window.HAN_CIVIC.close();
    box.querySelectorAll('[data-mk]').forEach(b=>b.onclick=()=>{
      const pr=+b.dataset.pr,id=b.dataset.mk;
      if(ITM.held)return UI.toast('Tay đang cầm đồ — bấm [Q] bỏ trước khi mua!');
      if(!window.HAN_WALLET||!window.HAN_WALLET.spend(pr,'Mua '+CI(id).n+' tại Chợ Thành phố',{buildingId:'market'}))return;
      ITM.give(id);window.HAN_CIVIC.close();
    });
    return;
  }
  if(kind=='hr'){
    if(window.HAN_ECON&&typeof window.HAN_ECON.openHr==='function')return window.HAN_ECON.openHr();
    return;
  }
  if(kind=='apt'){
    h='<h3><span>🏙️ CHUNG CƯ CAO CẤP SKYVIEW · THANG MÁY</span><button id="cvX">✕ Đóng</button></h3>'+
      '<div class="card">Trạng thái: '+(exp.aptRent?'<span class="badge ok">ĐÃ THUÊ CĂN HỘ SKYVIEW</span>':'<span class="badge no">Khách tham quan</span>')+' · Ví: <b>'+xu+' Xu</b></div>'+
      '<div class="card" style="display:flex;justify-content:space-between;align-items:center"><div><b>🔑 Thuê Căn hộ Cao cấp Skyview (200 Xu)</b><br>Nghỉ ngơi hồi 100% Năng lượng miễn phí bất cứ lúc nào.</div>'+
      '<button id="rentApt" class="'+(exp.aptRent?'':'on')+'">'+(exp.aptRent?'✓ Đã thuê':'Thuê 200 Xu')+'</button></div>'+
      '<div class="card" style="display:flex;justify-content:space-between;align-items:center"><div><b>🛏️ Nghỉ ngơi tại Căn hộ</b><br>Hồi đầy 100% năng lượng ngay lập tức.</div><button id="restApt" class="on">💙 Nghỉ ngơi</button></div>';
    box.innerHTML=h;box.style.display='block';
    $('#cvX').onclick=()=>window.HAN_CIVIC.close();
    $('#rentApt').onclick=()=>{if(exp.aptRent)return;if(getXu()<200)return UI.toast('Cần 200 Xu để thuê căn hộ!');exp.aptRent=1;saveE();deltaXu(-200,'Thuê căn hộ Chung cư Skyview');UI.toast('🏙️ Chúc mừng! Bạn đã sở hữu thẻ cư dân Skyview!');openExpModal('apt')};
    $('#restApt').onclick=()=>{window.HAN_CIVIC.healNow();window.HAN_CIVIC.close()};
    return;
  }
  if(kind=='fishing'){
    h='<h3><span>🎣 TIỆM ĐỒ CÂU & CÂU CÁ VEN SÔNG</span><button id="cvX">✕ Đóng</button></h3>'+
      '<div class="card">Cần câu: <b>'+(exp.rod==2?'Cần Carbon VIP':exp.rod==1?'Cần câu Tre':'Chưa mua')+'</b> · Mồi câu: <b>'+exp.bait+'</b> · Đã câu: <b>'+exp.fishCaught+' con</b> · Ví: <b>'+xu+' Xu</b></div>'+
      '<div class="card" style="display:flex;gap:6px;flex-wrap:wrap">'+
      '<button id="buyRod1">🎋 Mua Cần Tre (80 Xu)</button><button id="buyRod2" class="on">🎣 Cần Carbon VIP (200 Xu)</button><button id="buyBait">🪱 Mua +5 Mồi (30 Xu)</button><button id="holdRod">✋ Cầm cần câu</button></div>'+
      '<div class="card" style="display:flex;justify-content:space-between;align-items:center"><div><b>🌊 Thả cần Câu cá ngay bờ sông!</b><br>Dùng 1 mồi câu để câu Cá chép, Cá lóc, Cá Koi vàng & bán kiếm Xu!</div>'+
      '<button id="castFish" class="on">🎣 Thả cần ngay!</button></div>';
    box.innerHTML=h;box.style.display='block';
    $('#cvX').onclick=()=>window.HAN_CIVIC.close();
    $('#buyRod1').onclick=()=>{if(exp.rod>=1)return UI.toast('Bạn đã có Cần câu rồi!');if(!deltaXu(-80,'Mua Cần câu Tre'))return;exp.rod=1;saveE();UI.toast('🎋 Đã mua Cần câu Tre! (-80 Xu)');openExpModal('fishing')};
    $('#buyRod2').onclick=()=>{if(exp.rod>=2)return UI.toast('Bạn đã có Cần Carbon VIP rồi!');if(!deltaXu(-200,'Mua Cần Carbon VIP'))return;exp.rod=2;saveE();UI.toast('🎣 Đã mua Cần Carbon VIP! (-200 Xu)');openExpModal('fishing')};
    $('#buyBait').onclick=()=>{if(!deltaXu(-30,'Mua 5 Mồi câu'))return;exp.bait+=5;saveE();UI.toast('🪱 Đã mua thêm +5 mồi câu! (-30 Xu)');openExpModal('fishing')};
    $('#holdRod').onclick=()=>{ITM.give('fishing_rod');window.HAN_CIVIC.close()};
    $('#castFish').onclick=()=>{
      if(exp.rod<=0)return UI.toast('Hãy mua ít nhất 1 Cần câu trước khi thả cần nhé!');
      if(exp.bait<=0)return UI.toast('Hết mồi rồi, mua thêm mồi câu nhé!');
      if(window.HAN_WALLET&&!window.HAN_WALLET.useQuota('fish_cast',15,15,'Câu cá ven sông'))return;
      exp.bait--;exp.fishCaught++;saveE();
      const pool=exp.rod==2?[['🐟 Cá Chép',70],['🐠 Cá Diêu Hồng',95],['🐡 Cá Lóc Lớn',130],['🐉 Cá Koi Vàng Hiếm!',220]]:[['🐟 Cá Rô',55],['🐟 Cá Chép',75],['🐠 Cá Diêu Hồng',95]];
      const catchIt=pool[Math.random()*pool.length|0];
      deltaXu(catchIt[1],'Câu được '+catchIt[0]);
      ITM.snd(720,.12,'sine',.08);ITM.burst(10,'~','#38bdf8');
      UI.toast('🎣 GIẬT CẦN! Câu được '+catchIt[0]+' · Bán tại bến nhận +'+catchIt[1]+' Xu!');
      openExpModal('fishing');
    };
  }
}

/* ===== 6. HOOK TƯƠNG TÁC [E] CHO TOÀN BỘ CÔNG TRÌNH MỚI ===== */
const _useE=ENGINE.use;
ENGINE.use=function(){
  const t=this.tg();
  if(t&&t.t=='act'&&KIND[t.o.k]){
    const ac=KIND[t.o.k].act;
    if(ac=='open_med_gear')return openExpModal('med_gear');
    if(ac=='open_biza')return openBizaModal();
    if(ac=='open_market')return openExpModal('market');
    if(ac=='open_hr')return openExpModal('hr');
    if(ac=='open_apt')return openExpModal('apt');
    if(ac=='open_fishing')return openExpModal('fishing');
    if(ac=='play_arcade'){
      if(window.HAN_WALLET&&!window.HAN_WALLET.useQuota('arcade_play',45,6,'Chơi máy Arcade'))return;
      deltaXu(40,'Chơi máy game Arcade');ITM.snd(880,.1,'square',.06);ITM.burst(8,'★','#f472b6');
      UI.toast('🕹️ Phá đảo máy game Arcade! Thưởng +40 Xu ('+window.HAN_WALLET.status('arcade_play',45,6)+')');return;
    }
    if(ac=='school_study'){
      if(window.HAN_WALLET&&!window.HAN_WALLET.useQuota('school_study',60,5,'Học trên lớp'))return;
      deltaXu(60,'Học tập trên lớp Học viện');ITM.snd(660,.12,'triangle',.08);ITM.burst(8,'★','#f5d86a');
      UI.toast('📚 Hoàn thành tiết học Toán – Lý – Hóa! Thưởng +60 Xu ('+window.HAN_WALLET.status('school_study',60,5)+')');return;
    }
    if(ac=='school_pc'){
      if(window.HAN_WALLET&&!window.HAN_WALLET.useQuota('school_pc',60,5,'Thực hành Phòng máy'))return;
      deltaXu(70,'Thực hành Phòng máy tính');ITM.snd(740,.12,'triangle',.08);ITM.burst(8,'✦','#38bdf8');
      UI.toast('💻 Hoàn thành bài lab Lập trình AI! Thưởng +70 Xu ('+window.HAN_WALLET.status('school_pc',60,5)+')');return;
    }
    if(ac=='school_music'){
      [262,330,392,523,659].forEach((f,i)=>setTimeout(()=>ITM.snd(f,.3,'sine',.08),i*110));
      ITM.burst(8,'♪','#f5d86a');UI.toast('🎵 Đang biểu diễn bản nhạc Piano siêu chill tại Phòng Âm nhạc!');return;
    }
  }
  return _useE.call(this);
};
})();


/* ===== NỘI THẤT CHI TIẾT: RẠP PHIM · SHOWROOM TRƯNG BÀY XE · TIỆM SỬA & RỬA XE · SIÊU THỊ · CỨU HỎA · CHỢ · ĐỒ CÂU ===== */
(()=>{
let curMovie=0,washFxT=0;
const MOVIES=[
  ['🚀 DU HÀNH VŨ TRỤ HÂN AI','#0f172a','#38bdf8','#facc15'],
  ['🏎️ TỐC ĐỘ ĐẠI LỘ VEN BIỂN','#1e1b4b','#f43f5e','#fde047'],
  ['🕵️ THÁM TỬ BÓNG ĐÊM','#111827','#a855f7','#e2e8f0'],
  ['🌸 MÙA HÈ ĐÀ NẴNG','#0c4a6e','#22d3ee','#fb923c']
];

/* --- 1. ĐỒ TRANG TRÍ RẠP CHIẾU PHIM --- */
KIND.cinema_bigscreen={
  w:288,h:92,col:[140,8],sh:10,dyn:1,act:'next_movie',lab:'Đổi phim đang chiếu 🎬',
  d(g,o,t){
    const mv=MOVIES[curMovie%MOVIES.length];
    OL(g,4,4,280,82,'#1e1b4b');R(g,8,8,272,74,mv[1]);
    // Cảnh phim chuyển động sống động trên màn hình lớn!
    const px=((t*48)%240)|0;
    for(let i=0;i<14;i++)R(g,12+((i*23+px)%260),14+(i*11%48),3,2,mv[2]);
    disc(g,40+((t*32)%200),42+Math.sin(t*3)*10,12,mv[3]);
    disc(g,220-((t*24)%180),48+Math.cos(t*2)*8,9,mv[2]);
    R(g,8,64,272,18,'rgba(0,0,0,.55)');
    g.font="bold 10px  'Segoe UI',Roboto,Arial,sans-serif";g.textAlign='center';g.fillStyle='#fef08a';
    g.fillText('ĐANG CHIẾU: '+mv[0]+'  [E: Đổi phim]',144,76);
    // Rèm nhung đỏ 2 bên màn chiếu
    R(g,4,4,14,82,'#991b1b');R(g,8,4,3,82,'#dc2626');
    R(g,270,4,14,82,'#991b1b');R(g,277,4,3,82,'#dc2626');
  }
};
KIND.cinema_seat={
  w:28,h:28,col:[11,6],sh:8,seat:1,
  d(g){
    OL(g,4,3,20,13,'#991b1b');R(g,6,5,16,9,'#dc2626');R(g,6,5,16,2,'#f87171');
    OL(g,3,15,22,9,'#7f1d1d');R(g,5,16,18,6,'#b91c1c');
    OL(g,1,12,4,12,'#450a0a');OL(g,23,12,4,12,'#450a0a');
  }
};
KIND.popcorn_stand={
  w:96,h:54,col:[44,16],sh:28,act:'open_cinema',lab:'Quầy Bắp rang bơ 🍿 & Nước ngọt',
  d(g){
    OL(g,2,20,92,32,'#991b1b');OL(g,0,16,96,6,'#fde047');
    // Tủ kính máy nổ bắp rang bơ màu đỏ-vàng
    OL(g,8,2,28,16,'#dc2626');R(g,11,4,22,11,'#bae6fd');
    for(let x=13;x<31;x+=4)disc(g,x,12-(x%3),2,'#fef08a');
    // Máy rót nước ngọt 3 vòi + hộp bắp rang
    OL(g,44,3,24,14,'#1e293b');R(g,47,6,5,7,'#ef4444');R(g,54,6,5,7,'#38bdf8');R(g,61,6,5,7,'#22c55e');
    OL(g,74,6,14,11,'#e63946');R(g,77,6,3,11,'#fff');R(g,82,6,3,11,'#fff');
  }
};
KIND.projector_booth={
  w:44,h:34,col:[18,8],sh:10,dyn:1,lt:[0,-12,72,.45],
  d(g,o,t){
    OL(g,4,8,36,22,'#1e293b');R(g,8,12,28,14,'#334155');
    disc(g,14,10,6,OUT);disc(g,14,10,4,'#94a3b8');
    disc(g,30,10,6,OUT);disc(g,30,10,4,'#94a3b8');
    R(g,18,2,8,6,((t*6|0)%2)?'#fef08a':'#38bdf8');
  }
};
KIND.movie_poster={
  w:32,h:44,col:null,
  d(g,o){
    const c1=(o.o&&o.o.c1)||'#ef4444',c2=(o.o&&o.o.c2)||'#fde047';
    OL(g,2,2,28,40,'#f5d86a');R(g,4,4,24,36,c1);disc(g,16,18,7,c2);R(g,7,30,18,3,'#ffffff');R(g,9,35,14,2,'#e2e8f0');
  }
};

MAPS.cinema={
  n:'Rạp Chiếu Phim Hân Cinema (Phòng Chiếu VIP & Quầy Bắp)',w:28,h:22,sp:[14,19.5],rk:null,base:'wc',
  fill:[['b',1,3,26,18],['c',2,5,24,11],['e',13,5,2,11],['p',2,16,24,5],['u',12,20,4,2]],
  obj:[
    ['cinema_bigscreen',14.0,4.6],
    ['movie_poster',3.0,3.2,{c1:'#ef4444',c2:'#fde047'}],['movie_poster',25.0,3.2,{c1:'#3b82f6',c2:'#67e8f9'}],
    ['movie_poster',2.0,16.5,{c1:'#a855f7',c2:'#f472b6'}],['movie_poster',26.0,16.5,{c1:'#10b981',c2:'#fde047'}],
    // 3 hàng ghế đỏ VIP có lối đi thảm đỏ ở giữa (ngồi xem phim thật được!)
    ...[4,5.5,7,8.5,10,11.5, 16.5,18,19.5,21,22.5,24].map(x=>['cinema_seat',x,8.2]),
    ...[4,5.5,7,8.5,10,11.5, 16.5,18,19.5,21,22.5,24].map(x=>['cinema_seat',x,10.8]),
    ...[4,5.5,7,8.5,10,11.5, 16.5,18,19.5,21,22.5,24].map(x=>['cinema_seat',x,13.4]),
    ['projector_booth',14.0,15.6],
    ['popcorn_stand',6.5,18.2],['popcorn_stand',21.5,18.2],
    ['plant',1.8,19.5],['plant',26.2,19.5],['lamp',12.0,6.5],['lamp',16.0,6.5]
  ],
  door:[[12,20.4,4,1.6,'city',17.3,76.0,'Ra Đại lộ Nam']],
  npc:[
    {n:'Nhân viên Quầy Bắp',x:6.5,y:17.0,say:['Mời bạn mua Bắp rang bơ nóng hổi & Soda rồi lên hàng ghế đỏ ngồi xem phim nhé! 🍿'],hair:'#2b2030',shirt:'#dc2626',pants:'#1e293b'},
    {n:'Soát vé Cinema',x:16.5,y:18.5,say:['Phòng chiếu IMAX đang mở! Lại màn hình bấm [E] để đổi bộ phim yêu thích nhé 🎬'],hair:'#6b4028',shirt:'#312e81',pants:'#111827'}
  ]
};

/* --- 2. SHOWROOM / GARA MUA XE TRƯNG BÀY 8 SIÊU XE & PKL THẬT --- */
KIND.show_car={
  w:88,h:56,col:[32,14],sh:28,dyn:1,act:'buy_show_car',lab:'Xem & Chọn lái xe trưng bày 🏎️',
  d(g,o,t){
    // Bục trưng bày phát sáng LED viền vàng sang trọng
    OL(g,4,16,80,36,'#1e293b');R(g,6,18,76,32,'#334155');
    R(g,6,18,76,2,'#f5d86a');R(g,6,48,76,2,'#38bdf8');
    const vid=(o.o&&o.o.vid)||'lambo',v=window.HAN_VBY&&window.HAN_VBY[vid];
    if(v&&window.HAN_GET_VEH_SPR){
      const dir=(o.o&&o.o.dir)||'right';
      const spr=window.HAN_GET_VEH_SPR(v,dir,0,0);
      g.drawImage(spr,(88-spr.width)>>1,28-(spr.height>>1));
      g.font="bold 7px  'Segoe UI',Roboto,Arial,sans-serif";g.textAlign='center';g.fillStyle='#fef08a';
      g.fillText(v.n,44,47);
    }
  }
};
KIND.showroom_desk={
  w:104,h:54,col:[48,16],sh:32,act:'open_showroom_all',lab:'Lễ tân Showroom (Xem đủ 18 mẫu Xe)',
  d(g){
    OL(g,2,18,100,34,'#1e293b');OL(g,0,14,104,6,'#f5d86a');R(g,10,26,84,4,'#38bdf8');
    OL(g,18,2,22,14,'#0f172a');R(g,20,4,18,10,'#38bdf8');OL(g,64,2,22,14,'#0f172a');R(g,66,4,18,10,'#fde047');
  }
};

MAPS.showroom={
  n:'Showroom Siêu Xe & PKL Hân Motors (Trưng bày trực tiếp)',w:28,h:22,sp:[14,19.5],rk:null,base:'h',
  fill:[['m',1,3,26,18],['b',2,4,24,14],['c',12,4,4,16],['u',12,20,4,2]],
  obj:[
    ['showroom_desk',14.0,5.2],['clock',14.0,2.2],['paint',7.5,2.2],['paint',20.5,2.2],
    // 8 bục trưng bày 8 siêu xe & PKL hot nhất (lại gần từng chiếc bấm [E] để lấy lái ngay!)
    ['show_car',5.5,8.2,{vid:'lambo',dir:'right'}],['show_car',10.2,8.2,{vid:'sf90',dir:'right'}],
    ['show_car',17.8,8.2,{vid:'phantom',dir:'left'}],['show_car',22.5,8.2,{vid:'maybach',dir:'left'}],
    ['show_car',5.5,13.5,{vid:'p911',dir:'right'}],['show_car',10.2,13.5,{vid:'vf3',dir:'right'}],
    ['show_car',17.8,13.5,{vid:'h2r',dir:'left'}],['show_car',22.5,13.5,{vid:'ducati',dir:'left'}],
    ['sofa',5.5,18.2,{c:'#334155'}],['sofa',22.5,18.2,{c:'#334155'}],
    ['plant',1.8,4.8],['plant',26.2,4.8],['plant',1.8,19.5],['plant',26.2,19.5]
  ],
  door:[[12,20.4,4,1.6,'city',38.0,63.2,'Ra Phố Showroom']],
  npc:[
    {n:'Tư vấn Showroom',x:14.0,y:4.0,say:['Chào mừng đến Hân Motors! 8 siêu xe & PKL đang trưng bày sẵn trên bục, lại gần chiếc nào bấm [E] lấy lái thử ngay nhé! 🏎️'],hair:'#2b2030',shirt:'#1e293b',pants:'#0f172a'},
    {n:'Sale Siêu Xe',x:8.0,y:11.0,say:['Bên trái là Lambo Revuelto, Ferr SF90, Pors 911 & VF3; bên phải là Phantom, Maybach, H2R & Ducat V4!'],hair:'#d9a93a',shirt:'#b91c1c',pants:'#1e293b'}
  ]
};

/* --- 3. NÂNG CẤP TIỆM SỬA XE & RỬA XE (ĐẦY ĐỦ DỤNG CỤ + NHÂN VIÊN RỬA XE & THỢ SỬA XE) --- */
KIND.car_wash_bay={
  w:116,h:76,col:[48,14],sh:18,dyn:1,act:'wash_car_now',lab:'Rửa Xe Bọt Tuyết Siêu Sạch (20 Xu) 🫧',
  d(g,o,t){
    // Sàn khoang rửa xe có rãnh thoát nước xanh & cổng vòi phun nước
    OL(g,2,10,112,62,'#0c4a6e');R(g,5,13,106,56,'#0284c7');
    for(let x=12;x<104;x+=12)R(g,x,16,3,50,'#0369a1');
    // Khung vòm rửa xe tự động + vòi phun bọt tuyết động
    OL(g,6,4,104,12,'#f59e0b');R(g,10,6,96,4,'#fef08a');
    g.font="bold 7px  'Segoe UI',Roboto,Arial,sans-serif";g.textAlign='center';g.fillStyle='#1e293b';g.fillText('KHOANG RỬA XE BỌT TUYẾT',58,13);
    // Xe đang đậu trong khoang rửa + tia nước + bọt xà phòng bay!
    if(window.HAN_VBY&&window.HAN_GET_VEH_SPR){
      const spr=window.HAN_GET_VEH_SPR(window.HAN_VBY.sclass,'right',0,0);
      g.drawImage(spr,(116-spr.width)>>1,26);
    }
    for(let i=0;i<8;i++){
      const bx=16+((i*13+(t*24|0))%84),by=22+((i*9+(t*18|0))%36);
      disc(g,bx,by,washFxT>0?4:2,'rgba(224,242,254,.85)');
    }
  }
};
KIND.tool_chest={
  w:44,h:46,col:[18,8],sh:12,act:'open_garage',lab:'Tủ Dụng Cụ Sửa Xe (Cờ-lê · Tua-vít · Độ xe)',
  d(g){
    OL(g,2,4,40,40,'#b91c1c');R(g,4,6,36,4,'#ef4444');
    [12,20,28,36].forEach(y=>{R(g,5,y,34,5,'#991b1b');R(g,16,y+1,12,2,'#e2e8f0')});
    // Cờ-lê & búa đặt trên nóc tủ
    R(g,8,1,12,2,'#cbd5e1');R(g,24,1,10,2,'#f59e0b');
  }
};
KIND.tire_rack={
  w:52,h:46,col:[22,8],sh:12,act:'open_garage',lab:'Giá Lốp & Mâm Xe Thể Thao',
  d(g){
    OL(g,2,6,48,38,'#334155');R(g,4,10,44,3,'#94a3b8');R(g,4,26,44,3,'#94a3b8');
    [10,22,34,42].forEach(x=>{
      disc(g,x,18,6,OUT);disc(g,x,18,4,'#1e293b');disc(g,x,18,2,'#f5d86a');
      disc(g,x,34,6,OUT);disc(g,x,34,4,'#1e293b');disc(g,x,34,2,'#cbd5e1');
    });
  }
};
KIND.air_comp={
  w:34,h:38,col:[13,8],sh:10,act:'repair_car_now',lab:'Máy Bơm Lốp & Sửa Chữa Nhanh',
  d(g){
    OL(g,4,14,26,18,'#2563eb');R(g,6,16,22,4,'#60a5fa');
    OL(g,10,6,14,8,'#1e293b');disc(g,17,10,3,'#fef08a');
    disc(g,8,33,4,OUT);disc(g,26,33,4,OUT);
  }
};
KIND.lift_car={
  w:96,h:60,col:[40,14],sh:22,act:'repair_car_now',lab:'Cầu Nâng Sửa Xe & Bảo Dưỡng',
  d(g){
    OL(g,4,10,88,44,'#334155');R(g,8,14,80,36,'#475569');
    R(g,14,18,68,6,'#f59e0b');R(g,14,38,68,6,'#f59e0b');
    OL(g,2,4,8,52,'#ef4444');OL(g,86,4,8,52,'#ef4444');
    if(window.HAN_VBY&&window.HAN_GET_VEH_SPR){
      const spr=window.HAN_GET_VEH_SPR(window.HAN_VBY.m3,'right',0,0);
      g.drawImage(spr,(96-spr.width)>>1,16);
    }
  }
};

// Nâng cấp toàn diện MAPS.garage_tune (Tiệm Sửa Xe, Độ Xe & Rửa Xe)
MAPS.garage_tune={
  n:'Tiệm Sửa Xe · Rửa Xe Bọt Tuyết & Gara Độ Xe',w:28,h:20,sp:[14,17.5],rk:null,base:'h',
  fill:[['p',1,3,26,16],['b',15,4,11,8],['u',12,18,4,2]],
  obj:[
    // Khu trái: Cầu nâng sửa xe + Dụng cụ sửa chữa (Tủ đồ nghề, Giá lốp, Máy nén khí, Bàn kỹ thuật)
    ['lift_car',6.5,8.2],['tune_lift',6.5,13.8],
    ['tool_chest',2.5,5.0],['tool_chest',10.8,5.0],
    ['tire_rack',6.5,4.8],['air_comp',11.8,9.5],['air_comp',2.5,14.2],
    // Khu phải: Khoang Rửa Xe Bọt Tuyết + Thùng xà phòng & Dụng cụ rửa xe
    ['car_wash_bay',20.5,8.6],
    ['barrel',15.8,14.2],['barrel',25.2,14.2],['crate',17.5,15.5],['tool_chest',23.5,15.5],
    ['clock',14.0,2.2],['plant',1.8,17.5],['plant',26.2,17.5]
  ],
  door:[[12,18.4,4,1.6,'city',32.5,75.4,'Ra Trạm Xăng & Độ Xe']],
  npc:[
    {n:'Thợ Độ Xe Minh',x:6.5,y:11.6,say:['Muốn đổi 8 màu sơn, gắn biển số VIP hay bật Đèn gầm Neon? Bấm [E] vào cầu nâng hoặc tủ đồ nghề nhé! 🔧'],hair:'#2b2030',shirt:'#059669',pants:'#1f2937'},
    {n:'Anh Hùng · Thợ Sửa Xe',x:4.2,y:6.6,say:['Đang kiểm tra gầm & bơm lốp chiếc BMW M3 trên cầu nâng! Bấm [E] máy bơm hoặc cầu nâng để bảo dưỡng xe miễn phí nhé 🛠️'],hair:'#3b2a24',shirt:'#2563eb',pants:'#1e293b'},
    {n:'Anh Tú · Nhân viên Rửa Xe',x:20.5,y:12.6,say:['Xe bám bụi rồi hả bạn? Lại Khoang Rửa Xe bấm [E] để mình xịt bọt tuyết rửa bóng loáng chỉ 20 Xu nhé! 🫧🚿'],hair:'#6b4028',shirt:'#0ea5e9',pants:'#1e3a8a'}
  ]
};

/* --- 4. NỘI THẤT SIÊU THỊ MINI 24/7, TRẠM CỨU HỎA, CHỢ TRUYỀN THỐNG, TIỆM ĐỒ CÂU --- */
KIND.mart_shelf={
  w:58,h:48,col:[26,10],sh:14,act:'open_minimart',lab:'Kệ Hàng Siêu Thị 24/7 (Mua đồ)',
  d(g){
    OL(g,2,4,54,42,'#e2e8f0');R(g,4,16,50,3,'#94a3b8');R(g,4,30,50,3,'#94a3b8');
    [8,18,28,38,46].forEach((x,i)=>{
      R(g,x,7,6,9,['#ef4444','#f59e0b','#3b82f6','#22c55e','#ec4899'][i]);
      R(g,x,20,6,9,['#38bdf8','#a855f7','#fde047','#ef4444','#22c55e'][i]);
      R(g,x,34,6,9,['#f97316','#22c55e','#3b82f6','#f472b6','#eab308'][i]);
    });
  }
};
MAPS.minimart={
  n:'Siêu thị Mini 24/7 Ven Biển',w:22,h:18,sp:[11,15.5],rk:null,base:'wm',
  fill:[['fm',1,3,20,14],['u',9,16,4,2]],
  obj:[
    ['counter',5.5,5.2],['fridge',14.5,4.8],['fridge',17.0,4.8],['fridge',19.5,4.8],
    ['mart_shelf',4.5,9.5],['mart_shelf',10.0,9.5],['mart_shelf',15.5,9.5],
    ['mart_shelf',4.5,13.5],['mart_freezer',11.0,13.5],['mart_freezer',17.5,13.5],
    ['mart_basket',7.5,15.8],['mart_basket',14.5,15.8],
    ['plant',1.8,15.5],['plant',20.2,15.5]
  ],
  door:[[9,16.4,4,1.6,'city',94.0,64.4,'Ra Bờ Đông']],
  npc:[
    {n:'Thu ngân 24/7',x:5.5,y:4.2,say:['Mini Mart mở 24/7! Đồ ăn thức uống ở đây mua xong sẽ hồi ngay Năng lượng luôn nhé 🏪⚡'],hair:'#2b2030',shirt:'#16a34a',pants:'#1e293b'},
    {n:'Nhân viên Xếp hàng',x:13.0,y:8.2,w:1,say:['Tủ đông kem mới về hàng, mát lạnh cực đã!'],hair:'#8c5a3c',shirt:'#22c55e',pants:'#1e293b'}
  ]
};

MAPS.fire_station={
  n:'Trạm Cứu Hỏa Thành Phố · 114',w:24,h:18,sp:[12,15.5],rk:null,base:'wf',
  fill:[['fc',1,3,22,14],['c',2,4,9,10],['n',14,9,8,7],['u',10,16,4,2]],
  obj:[
    ['fire_truck',6.5,9.5],['fire_locker',15.0,4.8],['fire_locker',18.2,4.8],['tool_chest',21.2,5.0],
    ['bed_single',16.0,11.5],['bed_single',19.8,11.5],['sofa',17.5,15.2,{c:'#dc2626'}],
    ['desk',12.2,6.2],['chair',12.2,7.4],['plant',2.2,15.5],
    ['rack',8.8,5.0], // giá treo vòi rồng
    ['clock',12.2,2.2], // đồng hồ treo tường
    ['paint',19,2.2], // tranh khen thưởng
    ['fire_locker',3.2,5.0], // tủ đồ bảo hộ thêm
    ['stack',9.4,5.3], // chồng vòi cuộn
    ['mini_fire',3.0,13.4], // đám cháy tập luyện
    ['table',17.0,8.3], // bàn họp đội
    ['chair',15.8,8.9], // ghế họp
    ['chair',18.2,8.9], // ghế họp
    ['fridge',22.0,8.6], // tủ lạnh khu bếp
    ['cart',9.5,14.5], // xe đẩy dụng cụ
    ['barrel',2.3,15.0], // thùng phuy nước
  ],
  door:[[10,16.4,4,1.6,'city',13.0,58.4,'Ra Vành đai Tây']],
  npc:[
    {n:'Đội trưởng Cứu hỏa 114',x:12.2,y:5.0,say:['Chào chiến sĩ! Bấm [E] vào Xe cứu hỏa để làm nhiệm vụ dập lửa (+120 Xu) hoặc mở Tủ đồ mặc đồng phục 114 nhé! 🚒'],hair:'#2b2030',shirt:'#dc2626',pants:'#1f2937'},
    {n:'Lính Cứu hỏa Nam',x:18.0,y:13.6,say:['Phòng nghỉ trực ca có giường và tủ đồ bảo hộ ngay đây, lúc nào mệt cứ nghỉ nhé!'],hair:'#3b2a24',shirt:'#ef4444',pants:'#1f2937'},
    {n:'Lính Cứu hỏa Nữ',x:9.5,y:12.0,w:1,say:['Mình vừa tập dập lửa xong, bạn thử đám cháy tập luyện ở góc trái xem!'],hair:'#3b2a24',shirt:'#ef4444',pants:'#1f2937'}, // NPC Lính Cứu hỏa Nữ
  ]
};

KIND.market_stall={
  w:84,h:52,col:[38,14],sh:22,act:'open_market',lab:'Sạp Chợ Tươi Sống (Cá · Thịt · Rau củ)',
  d(g,o){
    const c=(o.o&&o.o.c)||'#0284c7',lb=(o.o&&o.o.lb)||'SẠP CHỢ';
    OL(g,2,4,80,14,c);for(let x=6;x<78;x+=12)R(g,x,6,6,10,'#ffffff');
    OL(g,4,18,76,30,'#92400e');R(g,6,20,72,12,'#fef3c7');
    g.font="bold 8px  'Segoe UI',Roboto,Arial,sans-serif";g.textAlign='center';g.fillStyle='#fff4de';g.fillText(lb,42,42);
  }
};
MAPS.market={
  n:'Khu Chợ Truyền Thống Thành Phố (Cá · Thịt · Rau · Trái cây · Gia vị)',w:26,h:20,sp:[13,17.5],rk:null,base:'wk',
  fill:[['fw',1,3,24,16],['p',10,4,6,14],['u',11,18,4,2]],
  obj:[
    ['market_stall',5.0,6.2,{c:'#0284c7',lb:'🐟 SẠP CÁ TƯƠI'}],
    ['market_stall',13.0,6.2,{c:'#ea580c',lb:'🍎 TRÁI CÂY TƯƠI'}],
    ['market_stall',21.0,6.2,{c:'#dc2626',lb:'🥩 SẠP THỊT SẠCH'}],
    ['market_stall',5.0,13.2,{c:'#16a34a',lb:'🥬 SẠP RAU CỦ'}],
    ['market_stall',13.0,12.2,{c:'#9333ea',lb:'🧂 GIA VỊ & ĐỒ KHÔ'}],
    ['market_stall',21.0,13.2,{c:'#d97706',lb:'☂️ ĐỒ THIẾT YẾU'}],
    ['crate',2.0,9.5],['crate',24.0,9.5],['barrel',1.8,17.2],['barrel',24.2,17.2],
    ['market_stall',7.0,16.5,{c:'#0891b2',lb:'🍞 BÁNH MÌ'}], // sạp bánh mì thêm
    ['market_stall',19.0,16.5,{c:'#be185d',lb:'🥤 NƯỚC MÍA'}], // sạp nước mía thêm
    ['cart',8.5,9.5], // xe đẩy hàng
    ['cart',17.5,9.5], // xe đẩy hàng
    ['stack',3.0,16.5], // chồng thùng
    ['stack',22.5,16.5], // chồng thùng
    ['mart_basket',7.5,9.8], // giỏ đi chợ
    ['mart_basket',18.5,9.8], // giỏ đi chợ
  ],
  door:[[11,18.4,4,1.6,'city',10.5,75.4,'Ra Bờ Tây Nam']],
  npc:[
    {n:'Cô Bán Cá',x:5.0,y:4.8,say:['Cá tươi mới đánh bắt sáng nay! Bấm [E] tại sạp để mua nhé 🐟'],hair:'#6b4028',shirt:'#0284c7',pants:'#1e293b'},
    {n:'Chú Bán Thịt',x:21.0,y:4.8,say:['Thịt tươi sạch, rau củ xanh và ô che mưa đủ cả! 🥩'],hair:'#2b2030',shirt:'#dc2626',pants:'#374151'},
    {n:'Bà Bán Rau',x:5.0,y:11.8,say:['Rau củ vườn nhà hái sáng sớm, tươi giòn lắm con ơi! 🥬'],hair:'#bdb4a4',shirt:'#16a34a',pants:'#374151'},
    {n:'Cô Bán Trái Cây',x:13.0,y:4.8,say:['Cam xoàn, dâu tây, xoài chín ngọt lịm luôn! 🍎'],hair:'#8c5a3c',shirt:'#ea580c',pants:'#3d526b'},
    {n:'Chị Đi Chợ',x:9.2,y:10.0,w:1,say:['Chợ hôm nay đông vui quá, đủ hết món ngon!'],hair:'#6b4028',shirt:'#f2829a',pants:'#3d526b'},
    {n:'Anh Giao Hàng',x:16.8,y:14.5,w:1,say:['Đang gom đơn thực phẩm tươi giao cho quán Café nè!'],hair:'#2b2030',shirt:'#f59e0b',pants:'#1e293b'},
    {n:'Bác Bán Bánh Mì',x:7.0,y:15.0,say:['Bánh mì nóng giòn đây, bấm E ở sạp mua nhé!'],hair:'#bdb4a4',shirt:'#0891b2',pants:'#374151'}, // NPC Bác Bán Bánh Mì
    {n:'Cô Bán Nước Mía',x:19.0,y:15.0,say:['Nước mía mát lạnh, giải khát liền!'],hair:'#6b4028',shirt:'#be185d',pants:'#3d526b'}, // NPC Cô Bán Nước Mía
  ]
};

KIND.fishing_stall={
  w:84,h:52,col:[38,14],sh:22,act:'open_fishing',lab:'Quầy Đồ Câu & Thả Cần Câu Cá 🎣',
  d(g){
    OL(g,2,4,80,14,'#0369a1');for(let x=6;x<78;x+=12)R(g,x,6,6,10,'#bae6fd');
    OL(g,4,18,76,30,'#78350f');R(g,6,20,72,12,'#fef08a');
    g.font="bold 8px  'Segoe UI',Roboto,Arial,sans-serif";g.textAlign='center';g.fillStyle='#fff4de';g.fillText('🎣 CẦN CÂU & MỒI',42,42);
  }
};
MAPS.fishing_shop={
  n:'Tiệm Đồ Câu Cá & Bể Cá Ven Sông',w:22,h:18,sp:[11,15.5],rk:null,base:'h',
  fill:[['fp',1,3,20,14],['u',9,16,4,2]],
  obj:[
    ['fishing_stall',6.0,6.2],['rod_rack',15.5,5.2],['rod_rack',19.0,5.2],
    ['fish_tank',16.5,10.5],['fishing_stall',6.0,12.0],
    ['barrel',19.5,14.2],['crate',14.5,14.2],['plant',1.8,15.5],['plant',20.2,15.5],
    ['fish_tank',11.0,4.8], // bể cá cảnh giữa tiệm
    ['rod_rack',2.6,9.0], // giá cần câu bên trái
    ['mart_basket',9.0,10.5], // giỏ mồi câu
    ['cart',12.5,10.0], // xe đẩy mồi câu
    ['bonsai',2.5,5.0], // chậu bonsai
    ['clock',11,2.2], // đồng hồ
    ['paint',6,2.2], // tranh cá chép
    ['paint',16,2.2] // tranh bến câu
  ],
  door:[[9,16.4,4,1.6,'city',79.8,70.2,'Ra Bến Câu Cá Ven Sông']],
  npc:[
    {n:'Chủ Tiệm Đồ Câu',x:6.0,y:4.8,say:['Bấm [E] chọn Cần câu Tre/Carbon VIP, xem Bể Cá cảnh hoặc bước ra bến cầu gỗ ven sông ngoài cửa để thả cần nhé! 🎣'],hair:'#8c5a3c',shirt:'#0284c7',pants:'#1e293b'},
    {n:'Khách mua cần câu',x:10.0,y:9.5,w:1,say:['Cần carbon này nhẹ thật, chắc cuối tuần mình ra bến thử!'],hair:'#2b2030',shirt:'#16a34a',pants:'#374151'},
    {n:'Cậu bé xem cá',x:12.8,y:8.0,w:1,say:['Bể cá này có cá lóc đẹp quá trời!'],hair:'#6b4028',shirt:'#f59e0b',pants:'#1e293b'}
  ]
};

/* --- 5. GẮN CỬA VÀO SHOWROOM TRÊN MAP THÀNH PHỐ & TƯƠNG TÁC [E] MỚI --- */
const _ldI=ENGINE.load;
ENGINE.load=function(id,...a){
  _ldI.call(this,id,...a);
  if(id=='city'){
    this.m.doors.push({x:(38.0+.5)*T-14,y:(61.0+1)*T-10,w:28,h:24,to:'showroom',sx:14,sy:19.0,l:'🏎️ Showroom Xe'});
  }
};
const _updI=ENGINE.update;
ENGINE.update=function(dt){_updI.call(this,dt);if(washFxT>0)washFxT=Math.max(0,washFxT-dt)};

const _useI=ENGINE.use;
ENGINE.use=function(){
  const t=this.tg();
  if(t&&t.t=='act'&&KIND[t.o.k]){
    const ac=KIND[t.o.k].act;
    if(ac=='next_movie'){
      curMovie=(curMovie+1)%MOVIES.length;
      ITM.snd(620,.08,'triangle',.08);
      UI.toast('🎬 Đã đổi sang phim: '+MOVIES[curMovie][0]);
      return;
    }
    if(ac=='buy_show_car'){
      const vid=t.o.o&&t.o.o.vid;
      if(vid&&window.HAN_VBY&&window.HAN_VBY[vid]&&window.HAN_DRIVE){
        const sp=window.HAN_VBY[vid];
        window.HAN_DRIVE.v={id:vid,x:38.5*T,y:64.5*T,vx:0,vy:0,spd:0,ang:0,dir:'right',lights:0,map:'city',braking:0,drifting:0,rev:0};
        window.HAN_DRIVE.save();
        ITM.snd(760,.12,'triangle',.09);
        UI.toast('🔑 Đã chọn '+sp.n+'! Xe đã được đánh sẵn ra cửa Showroom ngoài phố để bạn lái!');
      }
      return;
    }
    if(ac=='open_showroom_all'){
      if(window.HAN_DRIVE){
        window.HAN_DRIVE.gOpen=1;ENGINE.keys={};window.HAN_DRIVE.renderGar();$('#gar').style.display='block';
      }
      return;
    }
    if(ac=='wash_car_now'){
      if(!window.HAN_WALLET||!window.HAN_WALLET.spend(20,'Rửa xe bọt tuyết tại Gara'))return;
      washFxT=3.5;
      ITM.snd(420,.14,'sine',.08);setTimeout(()=>ITM.snd(580,.18,'sine',.07),120);
      ITM.burst(14,'🫧','#7dd3fc');
      UI.toast('🫧 Anh Tú đã xịt bọt tuyết & rửa xe bóng loáng như mới! (-20 Xu)');
      return;
    }
    if(ac=='repair_car_now'){
      if(window.HAN_WALLET)window.HAN_WALLET.setFuel(100);
      ITM.snd(680,.1,'triangle',.08);setTimeout(()=>ITM.snd(880,.12,'triangle',.08),110);
      ITM.burst(10,'🔧','#fde047');
      UI.toast('🛠️ Anh Hùng đã kiểm tra gầm, bơm lốp & bảo dưỡng xe 100% hoàn hảo!');
      return;
    }
  }
  return _useI.call(this);
};
})();


/* ===== PHÂN BIỆT RÕ: KHÁCH SẠN (LỄ TÂN -> HÀNH LANG PHÒNG) & CHUNG CƯ (MỖI CĂN HỘ LÀ 1 NGÔI NHÀ MINI) ===== */
(()=>{
let hotelBooked='';

/* --- 1. ĐỒ NỘI THẤT KHÁCH SẠN & CHUNG CƯ --- */
KIND.hotel_hq={
  w:224,h:218,sh:0,lt:[0,-60,104,.65],
  cols:o=>[[o.x-106,o.y-168,o.x-14,o.y-4],[o.x+14,o.y-168,o.x+106,o.y-4]], // va chạm phủ ~85% tường (sâu 168px), khe cửa 28px
  d(g){
    OL(g,10,22,204,188,'#fef3c7');R(g,12,24,200,18,'#78350f');
    // Vương miện 5 sao vàng trên nóc khách sạn
    OL(g,66,6,92,16,'#451a03');
    g.font="bold 9px  'Segoe UI',Roboto,Arial,sans-serif";g.textAlign='center';g.fillStyle='#fde047';g.fillText('★ ★ ★ ★ ★',112,17);
    OL(g,26,26,172,14,'#991b1b');g.font="bold 8px  'Segoe UI',Roboto,Arial,sans-serif";g.fillStyle='#fff6d6';g.fillText('KHÁCH SẠN · HÂN GRAND HOTEL',112,36);
    // 3 tầng cửa sổ phòng khách sạn ánh vàng sang trọng
    for(let fl=0;fl<3;fl++){
      const y=48+fl*32;
      [22,68,120,166].forEach(x=>{
        OL(g,x,y,36,22,'#78350f');R(g,x+2,y+2,32,18,'#93c5fd');R(g,x+4,y+4,7,14,'#fef08a');
      });
    }
    // Mái hiên thảm đỏ đón khách + cửa xoay sảnh lễ tân
    OL(g,66,144,92,12,'#991b1b');R(g,68,146,88,3,'#fde047');
    OL(g,82,156,60,52,'#451a03');R(g,86,160,24,46,'#fde68a');R(g,114,160,24,46,'#fde68a');
    R(g,88,204,48,8,'#dc2626');R(g,90,204,44,2,'#fde047');
  }
};
KIND.hotel_desk={
  w:116,h:54,col:[54,18],sh:34,act:'open_hotel_desk',lab:'Quầy Lễ tân Khách sạn (Check-in Thuê phòng)',
  d(g){
    OL(g,2,18,112,34,'#78350f');OL(g,0,14,116,6,'#f5d86a');R(g,10,26,96,16,'#92400e');R(g,14,28,88,2,'#fde047');
    OL(g,16,3,22,12,'#1e293b');R(g,18,5,18,8,'#7dd3fc');
    // Chuông lễ tân vàng ở giữa quầy + sổ đăng ký
    disc(g,58,12,4,OUT);disc(g,58,12,3,'#fde047');
    OL(g,78,4,20,10,'#fef3c7');
  }
};
KIND.luggage_cart={
  w:36,h:44,col:[14,8],sh:12,
  d(g){
    OL(g,4,34,28,6,'#991b1b');R(g,6,8,2,26,'#f5d86a');R(g,28,8,2,26,'#f5d86a');R(g,6,6,24,3,'#f5d86a');
    OL(g,9,20,10,14,'#3b82f6');OL(g,20,23,8,11,'#d97706');
    disc(g,8,41,2,OUT);disc(g,28,41,2,OUT);
  }
};
KIND.apt_mailboxes={
  w:58,h:46,col:[26,8],sh:12,act:'apt_mail',lab:'Hòm thư Cư dân Chung cư 📬',
  d(g){
    OL(g,2,4,54,40,'#475569');
    for(let r=0;r<3;r++)for(let c=0;c<4;c++){
      R(g,6+c*12,8+r*11,9,8,'#cbd5e1');R(g,8+c*12,10+r*11,5,1,'#1e293b');
    }
  }
};
KIND.apt_door_sign={
  w:44,h:28,col:null,
  d(g,o){
    const txt=(o.o&&o.o.t)||'P.101';
    OL(g,4,6,36,16,'#1e3a8a');R(g,6,8,32,12,'#2563eb');
    g.font="bold 8px  'Segoe UI',Roboto,Arial,sans-serif";g.textAlign='center';g.fillStyle='#fef08a';g.fillText(txt,22,17);
  }
};

/* --- 2. KHÁCH SẠN 5 SAO: TẦNG 1 SẢNH LỄ TÂN -> ĐI VÀO TẦNG PHÒNG NGHỈ RIÊNG --- */
MAPS.hotel_lobby={
  n:'Khách sạn Hân Grand Hotel · Sảnh Lễ tân (Tầng 1)',w:26,h:20,sp:[13,17.5],rk:null,base:'wb',
  fill:[['m',1,3,24,16],['c',10,5,6,13],['e',9,5,1,13],['e',16,5,1,13],['n',2,9,6,7],['n',18,9,6,7],['u',11,18,4,2],['u',11,3,4,1]],
  obj:[
    ['hotel_desk',13.0,6.2],['clock',13.0,2.2],['paint',7.5,2.2],['paint',18.5,2.2],
    ['luggage_cart',8.5,14.5],['luggage_cart',17.5,14.5],
    ['sofa',4.8,11.5,{c:'#991b1b'}],['table',4.8,13.5],['sofa',21.2,11.5,{c:'#991b1b'}],['table',21.2,13.5],
    ['apt_door_sign',13.0,3.6,{t:'LÊN PHÒNG'}],
    ['plant',1.8,4.8],['plant',24.2,4.8],['plant',1.8,17.5],['plant',24.2,17.5],['vase',9.5,6.2],['vase',16.5,6.2]
  ],
  door:[
    [11,18.4,4,1.6,'city',10.0,39.8,'Ra Vành đai Tây'],
    [11,3.0,4,1.2,'hotel_rooms',14,17.2,'Lên Hành lang Phòng Khách sạn']
  ],
  npc:[
    {n:'Lễ tân Khách sạn',x:13.0,y:5.0,say:['Chào mừng quý khách đến Hân Grand Hotel! Bấm [E] tại quầy để Check-in thuê phòng, rồi đi thẳng lên cửa trên cùng vào dãy phòng nghỉ nhé! 🛎️'],hair:'#2b2030',shirt:'#991b1b',pants:'#1e293b'},
    {n:'Bellboy Hành lý',x:9.2,y:13.5,say:['Để em xách hành lý lên phòng giúp quý khách ạ! 🧳'],hair:'#6b4028',shirt:'#b45309',pants:'#1e293b'},
    {n:'Khách du lịch',x:13.0,y:12.0,w:1,say:['Phòng khách sạn này nhìn ra sông đẹp thật!'],hair:'#8c5a3c',shirt:'#f59e0b',pants:'#3d526b'}, // NPC Khách du lịch
  ]
};

// Tầng phòng Khách sạn: Hành lang thảm đỏ ở giữa + 4 phòng nghỉ riêng biệt (101, 102, 201, 202)
MAPS.hotel_rooms={
  n:'Khách sạn Hân Grand Hotel · Tầng 2 (Phòng 101–202)',w:28,h:20,sp:[14,17.5],rk:null,base:'wb',
  fill:[
    ['w',1,3,26,16],
    // Hành lang thảm đỏ chạy dọc giữa tầng
    ['c',12,3,4,16],['e',11,3,1,16],['e',16,3,1,16],
    // 4 phòng khách sạn riêng 2 bên
    ['n',2,4,8,6],['n',18,4,8,6],['n',2,12,8,6],['n',18,12,8,6],
    // Vách tường ngăn giữa phòng trên & phòng dưới + ngăn hành lang (chừa cửa 2 ô vào từng phòng)
    ['h',1,10,10,1],['h',17,10,10,1],
    ['h',10,3,1,3],['h',10,8,1,6],['h',10,16,1,3],
    ['h',17,3,1,3],['h',17,8,1,6],['h',17,16,1,3],
    ['u',12,18,4,2]
  ],
  obj:[
    // Biển số 4 phòng khách sạn
    ['apt_door_sign',10.5,6.2,{t:'P.101'}],['apt_door_sign',17.5,6.2,{t:'P.102'}],
    ['apt_door_sign',10.5,14.2,{t:'P.201'}],['apt_door_sign',17.5,14.2,{t:'P.202'}],
    // Phòng 101 (Trái trên - Standard)
    ['bed_double',4.8,6.0],['night',2.5,5.5],['tv',8.2,5.0],['toilet',2.5,9.0],['sink',4.8,9.0],
    // Phòng 102 (Phải trên - Standard)
    ['bed_double',23.2,6.0],['night',25.5,5.5],['tv',19.8,5.0],['toilet',25.5,9.0],['sink',23.2,9.0],
    // Phòng 201 (Trái dưới - Suite VIP)
    ['bed_canopy',4.8,14.0],['sofa',8.0,15.5,{c:'#7a5aa0'}],['bathtub',3.2,17.2],['toilet',7.5,17.2],
    // Phòng 202 (Phải dưới - Suite VIP)
    ['bed_round',23.2,14.0],['sofa',20.0,15.5,{c:'#d97706'}],['bathtub',24.8,17.2],['toilet',20.5,17.2],
    ['plant',12.2,4.2],['plant',15.8,4.2]
  ],
  door:[[12,18.4,4,1.6,'hotel_lobby',13,4.6,'Xuống Sảnh Lễ tân'],[12,3.0,4,1.2,'hotel_rooms2',14,17.2,'Lên Tầng 3 VIP (P.301–402)']],
  npc:[
    {n:'Nhân viên Buồng phòng',x:14.0,y:9.5,say:['Cả 4 phòng 101, 102 (Standard) và 201, 202 (Suite VIP) đều đã dọn sạch tinh tươm, bấm [E] vào giường để nằm ngủ nghỉ nhé! 🛏️'],hair:'#6b4028',shirt:'#e2e8f0',pants:'#334155'}
  ]
};


MAPS.hotel_rooms2={
  n:'Khách sạn Hân Grand Hotel · Tầng 3 VIP & Penthouse (P.301–402)',w:28,h:20,sp:[14,17.5],rk:null,base:'wb',
  fill:[
    ['w',1,3,26,16],['c',12,3,4,16],['e',11,3,1,16],['e',16,3,1,16],
    ['n',2,4,8,6],['n',18,4,8,6],['n',2,12,8,6],['n',18,12,8,6],
    ['wb',1,10,10,1],['wb',17,10,10,1],
    ['wb',10,3,1,3],['wb',10,8,1,6],['wb',10,16,1,3],
    ['wb',17,3,1,3],['wb',17,8,1,6],['wb',17,16,1,3],
    ['u',12,18,4,2]
  ],
  obj:[
    ['apt_door_sign',10.5,6.2,{t:'P.301'}],['apt_door_sign',17.5,6.2,{t:'P.302'}],
    ['apt_door_sign',10.5,14.2,{t:'P.401'}],['apt_door_sign',17.5,14.2,{t:'P.402'}],
    ['bed_canopy',4.8,6.0],['tv',8.2,5.0],['bathtub',3.0,9.0],['toilet',7.5,9.0],
    ['bed_round',23.2,6.0],['tv',19.8,5.0],['bathtub',24.8,9.0],['toilet',20.5,9.0],
    ['bed_canopy',4.8,14.0],['sofa',8.0,15.5,{c:'#d97706'}],['teaset',5.0,17.0],['plant',2.2,17.2],
    ['bed_round',23.2,14.0],['sofa',20.0,15.5,{c:'#7a5aa0'}],['teaset',23.0,17.0],['plant',25.8,17.2]
  ],
  door:[[12,18.4,4,1.6,'hotel_rooms',14,4.8,'Xuống Tầng 2 Khách sạn']],
  npc:[{n:'Quản gia Tầng VIP',x:14.0,y:9.5,say:['Chào mừng lên Tầng 3 VIP & Penthouse! Cả 4 phòng P.301–402 đều có bồn tắm & trà đạo riêng.'],hair:'#2b2030',shirt:'#1e293b',pants:'#0f172a'}]
};

/* --- 3. CHUNG CƯ SKYVIEW: SẢNH CƯ DÂN -> VÀO CÁC CĂN HỘ MINI (MỖI CĂN LÀ 1 NGÔI NHÀ MINI ĐẦY ĐỦ!) --- */
MAPS.apartment={
  n:'Chung cư Skyview · Sảnh Cư dân & Hành lang Căn hộ',w:26,h:18,sp:[13,15.5],rk:null,base:'wb',
  fill:[['m',1,3,24,14],['p',2,4,22,12],['c',11,5,4,11],['u',11,16,4,2],['u',4,3,3,1],['u',19,3,3,1]],
  obj:[
    ['apt_elev',13.0,4.8],['paint',13.0,2.2],
    ['apt_mailboxes',4.5,10.5],['apt_mailboxes',21.5,10.5],
    ['apt_door_sign',5.5,3.8,{t:'CH 101'}],['apt_door_sign',20.5,3.8,{t:'CH 202'}],
    ['bench',6.5,14.2],['bench',19.5,14.2],
    ['plant',1.8,4.8],['plant',24.2,4.8],['plant',1.8,15.5],['plant',24.2,15.5]
  ],
  door:[
    [11,16.4,4,1.6,'city',9.5,89.4,'Ra Vành đai Tây Nam'],
    [4,3.0,3,1.2,'apt_home1',11,15.2,'Vào Căn hộ Mini 101 (Nhà Mini Ấm Cúng)'],
    [19,3.0,3,1.2,'apt_home2',12,15.2,'Vào Căn hộ Mini 202 (Penthouse Mini)']
  ],
  npc:[
    {n:'Chú Bảo vệ Chung cư',x:9.2,y:13.0,say:['Chào cư dân! Chung cư khác khách sạn nhé: đi vào cửa CH 101 bên trái hoặc CH 202 bên phải là 2 ngôi nhà mini đủ phòng khách, bếp, ngủ, WC & ban công luôn! 🏙️'],hair:'#3b2a24',shirt:'#1d4ed8',pants:'#1e293b'}
  ]
};

// Căn hộ Mini 101: NGÔI NHÀ MINI HOÀN CHỈNH (Phòng khách + Bếp ăn + Phòng ngủ riêng + Nhà tắm WC + Ban công nhỏ)
MAPS.apt_home1={
  n:'Chung cư Skyview · Căn hộ Mini 101 (Ngôi nhà Mini)',w:22,h:18,sp:[11,15.5],rk:null,base:'h',
  fill:[
    ['w',1,3,20,14],
    // Khu Phòng ngủ (Trái trên) + Khu WC (Phải trên) có vách ngăn
    ['n',2,4,8,6],['p',14,4,7,6],
    // Khu Phòng khách (Trái dưới) + Khu Bếp & Bàn ăn (Phải dưới)
    ['n',2,11,8,5],['o',13,11,8,5],
    ['h',1,10,6,1],['h',10,3,1,4],['h',13,3,1,4],['h',16,10,5,1],
    ['u',9,16,4,2]
  ],
  obj:[
    // Phòng ngủ mini: giường đôi + tủ đèn ngủ + tủ quần áo + bàn học laptop
    ['bed_double',4.8,6.2],['night',2.5,5.5],['wardrobe',8.4,5.4],['desk',4.5,9.0],['laptop',4.5,8.6],['chair',4.5,9.8],
    // Nhà tắm & WC mini: bồn tắm + bồn cầu + lavabo gương + máy giặt
    ['bathtub',16.2,5.6],['toilet',19.5,5.6],['sink',16.0,9.0],['washer',19.5,9.0],
    // Phòng khách mini: TV + Loa + Bàn trà + Sofa
    ['tv',5.5,11.6],['speaker',2.5,11.8],['table',5.5,13.6],['sofa',5.5,15.2,{c:'#3d7391'}],
    // Khu Bếp & Ăn mini: Tủ lạnh + Bếp nấu + Tủ bếp rửa chén + Bàn ăn 2 ghế
    ['fridge',14.5,11.8],['stove',17.2,11.8],['kcabinet',19.6,11.8],
    ['table',16.8,14.8],['chair',15.5,15.2],['chair',18.1,15.2],
    ['plant',1.8,15.6],['plant',20.2,15.6],['clock',11.5,2.2]
  ],
  door:[[9,16.4,4,1.6,'apartment',5.5,4.8,'Ra Hành lang Chung cư']],
  npc:[]
};

// Căn hộ Mini 202: PENTHOUSE MINI CAO CẤP (Đủ Phòng khách VIP + Bếp + Phòng ngủ Luxury + WC + Ban công Chill)
MAPS.apt_home2={
  n:'Chung cư Skyview · Căn hộ Mini 202 (Penthouse Mini)',w:24,h:18,sp:[12,15.5],rk:null,base:'h',
  fill:[
    ['m',1,3,22,14],
    ['n',2,4,9,6],['p',16,4,7,6],
    ['b',2,11,9,5],['w',14,11,9,5],
    ['h',1,10,7,1],['h',11,3,1,4],['h',15,3,1,4],['h',18,10,5,1],
    ['u',10,16,4,2]
  ],
  obj:[
    // Phòng ngủ Penthouse: Giường Luxury màn rủ + Bàn trang điểm + Tủ quần áo + Gương
    ['bed_canopy',5.5,6.4],['night',2.5,5.6],['wardrobe',9.4,5.4],['vanity',5.5,9.2],
    // Nhà tắm & WC: Bồn tắm + Bồn cầu + Lavabo + Máy giặt
    ['bathtub',18.2,5.6],['toilet',21.5,5.6],['sink',18.0,9.0],['washer',21.5,9.0],
    // Phòng khách sang trọng: TV + Loa + Bàn trà đạo + Sofa
    ['tv',6.0,11.6],['speaker',2.6,11.8],['speaker',9.4,11.8],['teaset',6.0,13.6],['sofa',6.0,15.3,{c:'#7a5aa0'}],
    // Bếp hiện đại + Bàn ăn + Góc Chill ban công mini
    ['fridge',15.5,11.8],['stove',18.2,11.8],['kcabinet',21.0,11.8],
    ['table',18.0,14.8],['chair',16.7,15.2],['chair',19.3,15.2],
    ['plant',1.8,15.6],['plant',22.2,15.6],['clock',13.0,2.2]
  ],
  door:[[10,16.4,4,1.6,'apartment',20.5,4.8,'Ra Hành lang Chung cư']],
  npc:[]
};

/* --- 4. ĐẶT KHÁCH SẠN LÊN THÀNH PHỐ & BẢN ĐỒ [M] --- */
const HOTEL_B={id:'hotel',kind:'hotel_hq',tx:10.0,ty:38.0,sp:[10.0,39.8],map:'hotel_lobby',col:'#b91c1c',s:'🏨 Khách sạn',l:'Khách sạn 5 Sao Hân Grand Hotel',gp:'Vành đai Bờ Tây',d:'Vào Sảnh Lễ tân tầng 1 để Check-in, sau đó đi lên Hành lang tầng trên với 4 phòng nghỉ Standard & Suite VIP.'};
(window.HAN_BIZ_BLDS=window.HAN_BIZ_BLDS||[]).push(HOTEL_B);
MAPS.city.obj.push(['hotel_hq',HOTEL_B.tx,HOTEL_B.ty]);
if(window.CIVIC_BUILDINGS)window.CIVIC_BUILDINGS.push(HOTEL_B);
if(WMAP&&WMAP._z){
  const MW=380,MH=240,x=HOTEL_B.tx/GEO.W*MW,y=HOTEL_B.ty/GEO.H*MH;
  WMAP._z.push({id:HOTEL_B.id,open:1,to:['city',HOTEL_B.sp[0],HOTEL_B.sp[1]],l:HOTEL_B.l,s:HOTEL_B.s,gp:HOTEL_B.gp,tx:HOTEL_B.tx,ty:HOTEL_B.ty,col:HOTEL_B.col,d:HOTEL_B.d,x,y,hv:0,rc:[x-20,y-16,40,32]});
}

/* --- 5. MENU LỄ TÂN KHÁCH SẠN & THANG MÁY CHUNG CƯ --- */
function openHotelDesk(){
  const box=$('#civic');
  window.HAN_CIVIC.open=1;window.HAN_CIVIC.kind='hotel_desk';ENGINE.keys={};
  const xu=window.HAN_WALLET?window.HAN_WALLET.get():0;
  box.innerHTML=
    '<h3><span>🛎️ LỄ TÂN KHÁCH SẠN · HÂN GRAND HOTEL</span><button id="cvX">✕ Đóng</button></h3>'+
    '<div class="card">Ví hiện có: <b>'+xu+' Xu</b> · Phòng đang đặt: <b>'+(hotelBooked||'Chưa đặt phòng')+'</b><br>Chọn hạng phòng Check-in rồi lên tầng trên vào đúng phòng của bạn nhé!</div>'+
    '<div class="card" style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap"><div><b>🛏️ Standard (P.101–102)</b><br>60 Xu/ngày · Hồi 100% Năng lượng</div><div style="display:flex;gap:4px"><button id="bkStd" class="on">1 ngày (60)</button><button id="bkStd3">3 ngày (150)</button></div></div>'+
    '<div class="card" style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap"><div><b>👑 Suite VIP & Penthouse (P.201–402)</b><br>120 Xu/ngày · Giường Luxury + Bồn tắm</div><div style="display:flex;gap:4px"><button id="bkVip" class="on">1 ngày (120)</button><button id="bkVip7">7 ngày (680)</button></div></div>'+
    '<div class="card" style="display:flex;gap:6px"><button id="goHRooms" class="on" style="flex:1">🛗 Tầng 2 (P.101–202)</button><button id="goHRooms2" style="flex:1">👑 Tầng 3 VIP (P.301–402)</button></div>';
  box.style.display='block';
  $('#cvX').onclick=()=>window.HAN_CIVIC.close();
  const charge=(cost,name)=>{
    if(!window.HAN_WALLET||!window.HAN_WALLET.spend(cost,'Thuê '+name+' tại Hân Grand Hotel'))return;
    hotelBooked=name;window.HAN_CIVIC.healNow();window.HAN_CIVIC.close();
    UI.toast('🛎️ Check-in thành công '+name+' (-'+cost+' Xu)! Mời lên tầng phòng nghỉ ngơi.');
    ENGINE.go('hotel_rooms',14,17.2);
  };
  $('#bkStd').onclick=()=>charge(60,'Standard 101 (1 ngày)');$('#bkStd3').onclick=()=>charge(150,'Standard 102 (3 ngày)');$('#bkVip7').onclick=()=>charge(680,'Penthouse 402 (7 ngày)');$('#goHRooms2').onclick=()=>{window.HAN_CIVIC.close();ENGINE.go('hotel_rooms2',14,17.2)};
  $('#bkVip').onclick=()=>charge(120,'Phòng Suite VIP 201');
  $('#goHRooms').onclick=()=>{window.HAN_CIVIC.close();ENGINE.go('hotel_rooms',14,17.2)};
}

function openAptElevator(){
  const box=$('#civic');
  window.HAN_CIVIC.open=1;window.HAN_CIVIC.kind='apt_elev';ENGINE.keys={};
  box.innerHTML=
    '<h3><span>🛗 THANG MÁY CHUNG CƯ SKYVIEW</span><button id="cvX">✕ Đóng</button></h3>'+
    '<div class="card">Mỗi căn hộ chung cư là một <b>ngôi nhà mini hoàn chỉnh</b> (Phòng khách, Bếp, Phòng ngủ riêng, Nhà tắm WC):</div>'+
    '<div class="card" style="display:flex;justify-content:space-between;align-items:center"><div><b>🏠 Căn hộ Mini 101 · Nhà Mini Ấm Cúng</b><br>Đầy đủ Phòng khách, Bếp ăn, Phòng ngủ, WC & Máy giặt</div><button id="goA1" class="on">Vào CH 101</button></div>'+
    '<div class="card" style="display:flex;justify-content:space-between;align-items:center"><div><b>🏙️ Căn hộ Mini 202 · Penthouse Mini</b><br>Giường Luxury màn rủ, Bàn trà đạo, Bếp & Bồn tắm VIP</div><button id="goA2" class="on">Vào CH 202</button></div>';
  box.style.display='block';
  $('#cvX').onclick=()=>window.HAN_CIVIC.close();
  $('#goA1').onclick=()=>{window.HAN_CIVIC.close();ENGINE.go('apt_home1',11,15.2)};
  $('#goA2').onclick=()=>{window.HAN_CIVIC.close();ENGINE.go('apt_home2',12,15.2)};
}

const _useHA=ENGINE.use;
ENGINE.use=function(){
  const t=this.tg();
  if(t&&t.t=='act'&&KIND[t.o.k]){
    const ac=KIND[t.o.k].act;
    if(ac=='open_hotel_desk')return openHotelDesk();
    if(ac=='open_apt')return openAptElevator();
    if(ac=='apt_mail'){UI.toast('📬 Hòm thư Cư dân Chung cư Skyview: Không có hóa đơn điện nước mới!');return}
  }
  return _useHA.call(this);
};

/* --- CỬA THOÁT: MỘT NGUỒN TỌA ĐỘ LÀ CIVIC_BUILDINGS[].sp ---
   Đọc trễ bằng getter nên công trình do file nạp sau đăng ký vẫn được nhận.
   Số ghi trong MAPS.*.door chỉ còn là dự phòng khi không tìm thấy công trình. */
const EXIT_IDS={billiards:['billiards'],market:['market'],hr_office:['hr','hr_office'],apartment:['apt','apartment'],
  fishing_shop:['fishing','fishing_shop'],school:['school'],hotel_lobby:['hotel','hotel_lobby'],
  minimart:['minimart','mart'],fire_station:['fire_station','fire'],garage_tune:['garage_tune','garage'],
  cinema:['cinema']};
function getExitPos(id){
  const ids=EXIT_IDS[id]||[id];
  // Ưu tiên CIVIC_BUILDINGS; nếu chưa nạp thì dùng danh sách của chính file này
  for(const list of [window.CIVIC_BUILDINGS,window.HAN_BIZ_BLDS]){
    if(!Array.isArray(list))continue;
    const b=list.find(v=>v&&v.map===id)||list.find(v=>v&&ids.includes(v.id));
    if(b&&Array.isArray(b.sp)&&b.sp.length>=2&&b.sp.slice(0,2).every(Number.isFinite))return [b.sp[0],b.sp[1]];
  }
  return null;
}
Object.keys(EXIT_IDS).forEach(id=>{
  ((MAPS[id]&&MAPS[id].door)||[]).forEach(door=>{
    if(door[4]!=='city')return; // giữ nguyên cửa nối giữa các phòng
    [5,6].forEach(k=>{
      let fallback=door[k];
      Object.defineProperty(door,k,{enumerable:true,configurable:true,
        get(){const p=getExitPos(id);return p?p[k-5]:fallback},
        set(v){fallback=v}});
    });
  });
});
window.getExitPos=getExitPos;
})();