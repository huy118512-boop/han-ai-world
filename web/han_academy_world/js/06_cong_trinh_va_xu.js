'use strict';
/* ===== HỆ THỐNG CÔNG TRÌNH HÀNH CHÍNH, AN NINH, Y TẾ, TÀI CHÍNH & TIỆN ÍCH ĐÔ THỊ ===== */
(()=>{
const CKEY='han_civic_v2';
const VOTES_INIT=[
  {id:'firework',n:'🎆 Lễ hội Pháo hoa Ven Sông cuối tuần',v:42},
  {id:'race',    n:'🏎️ Giải Đua Siêu xe Đại lộ Ven Biển',v:35},
  {id:'music',   n:'🎸 Đêm Nhạc Acoustic trên Đảo Đom Đóm',v:28},
  {id:'home',    n:'🏡 Triển lãm Kiến trúc Nhà đẹp Hân Academy',v:19}
];
const PAINTS=[
  {n:'Màu gốc',c:''},
  {n:'Đen nhám',c:'#22242a'},
  {n:'Trắng ngọc',c:'#f4f6fa'},
  {n:'Đỏ Ferrari',c:'#e62020'},
  {n:'Vàng Lambo',c:'#f2d024'},
  {n:'Xanh Emerald',c:'#1f9d68'},
  {n:'Tím Luxury',c:'#7c4dff'},
  {n:'Hồng Pastel',c:'#f48fb1'},
  {n:'Bạc Chrome',c:'#cfd8e3'}
];
const NEONS=['#00f0ff','#ff38c8','#38ff7a','#ffe638','#ff5538','#a855f7'];

// Mảng dữ liệu cấu trúc chuẩn cho toàn bộ 10 công trình mới (5 trọng điểm có nội thất + 5 mặt phố tương tác nhanh)
const CIVIC_BUILDINGS=[
  // 5 CÔNG TRÌNH TRỌNG ĐIỂM (BƯỚC VÀO ĐƯỢC BÊN TRONG — 0% ĐÈ NHÀ, 0% LẤN ĐƯỜNG)
  {id:'admin',   kind:'admin_hq',    tx:27.5,ty:41.0, sp:[27.5,42.8], map:'admin',      col:'#d94646', s:'🏛️ Hành chính', l:'Tòa nhà Chính trị · Trung tâm Hành chính', gp:'Đối diện Quảng trường', d:'Cột đá trắng & cột cờ tung bay — cấp Thẻ Công dân, Bằng lái A2/B2, xem Luật & Bỏ phiếu sự kiện tuần.'},
  {id:'police',  kind:'police_hq',   tx:40.2,ty:26.2, sp:[40.2,28.1], map:'police',     col:'#2563eb', s:'🚔 Đồn CSGT',   l:'Đồn Cảnh sát & Trụ sở CSGT',             gp:'Sát đầu Cầu Đèn LED',   d:'2 xe tuần tra nháy đèn — nộp phạt nguội bằng Xu Học Viện, nhận thưởng Gương mẫu, xem 2 chốt CSGT & phòng tạm giữ 15s.'},
  {id:'hospital',kind:'hospital_hq', tx:30.5,ty:7.0,  sp:[30.5,9.8],  map:'hospital',   col:'#0ea5e9', s:'🏥 Bệnh viện',  l:'Bệnh viện Đa khoa & Phòng Tâm lý Hân AI', gp:'Bờ Tây Bắc (gần Thư viện)', d:'Hồi phục 100% Năng lượng/Trạng thái sau khi đi mưa hoặc thức đêm, và trò chuyện tại Phòng Tâm lý Hân AI.'},
  {id:'bank',    kind:'bank_hq',     tx:23.5,ty:74.2, sp:[23.5,76.0], map:'bank',       col:'#d97706', s:'🏦 Ngân hàng',  l:'Ngân hàng Trung tâm Hân Academy',        gp:'Đại lộ Nam Bờ Tây',     d:'Quản lý Ví Xu Học Viện toàn thành phố, ATM ngoài vỉa hè, quy đổi điểm sang Xu, gửi tiết kiệm nhận lãi & lịch sử thu chi.'},
  {id:'garage',  kind:'garage_hq',   tx:32.5,ty:73.2, sp:[32.5,75.4], map:'garage_tune',col:'#10b981', s:'⛽ Xăng & Độ xe',l:'Trạm Xăng / Sạc EV & Gara Độ Xe',       gp:'Gần Showroom Bờ Tây',   d:'Đổ xăng / sạc pin VinF VF3, đổi 8 màu sơn xe hot, gắn Biển số tùy chỉnh (43A-999.99) & bật Đèn gầm Neon chạy đêm.'},
  // 5 CÔNG TRÌNH MẶT PHỐ (TƯƠNG TÁC NHANH [E] NGAY TRƯỚC CỬA)
  {id:'fire',    kind:'fire_hq',     tx:13.0,ty:56.5, sp:[13.0,58.4], map:'fire_station',         col:'#ef4444', s:'🚒 Cứu hỏa',    l:'Trạm Cứu hỏa Thành phố',                 gp:'Vành đai Bờ Tây',       d:'Xe cứu hỏa đỏ rực — bấm [E] bật còi hú đèn nháy hoặc nhận nhiệm vụ mini dập đám cháy kiếm Xu Học Viện.'},
  {id:'marina',  kind:'marina_dock', tx:67.2,ty:38.5, sp:[67.8,38.8], map:null,         col:'#06b6d4', s:'⛵ Bến Du Thuyền',l:'Bến Du Thuyền Ven Sông',               gp:'Bờ Đông (giữa Cầu 2 & 3)',d:'Cầu gỗ vươn ra sông cùng du thuyền trắng — bấm [E] lên boong ngắm Cầu Đèn LED & bật chế độ Chụp ảnh Check-in (ẩn HUD).'},
  {id:'cinema',  kind:'cinema_hq',   tx:10.0,ty:74.2, sp:[10.0,76.0], map:'cinema',         col:'#a855f7', s:'🎬 Rạp Neon',   l:'Rạp Phim Neon Bờ Tây',                gp:'Đại lộ Nam Ven Sông',   d:'Biển đèn Neon sáng rực ban đêm — bấm [E] mua nhanh Bắp rang bơ 🍿 & Soda cầm tay.'}, // gợi ý mới ở phía tây Vành đai, tên riêng để khỏi nhầm với rạp ở module 31
  {id:'bball',   kind:'bball_court', tx:94.5,ty:88.0, sp:[94.5,90.0], map:null,         col:'#f97316', s:'🏀 Sân Bóng rổ',l:'Khu Thể thao & Sân Bóng rổ Ven Biển',    gp:'Khu Thể thao Nam Bờ Đông',d:'Sân bóng rổ nửa sân + xà đơn ngoài trời thoáng rộng — bấm [E] chơi mini-game ném bóng rổ kiếm Xu Học Viện.'}, // gợi ý mới ở bãi đất Đông Nam
  {id:'minimart',kind:'minimart_hq', tx:94.0,ty:62.6, sp:[94.0,64.4], map:'minimart',         col:'#22c55e', s:'🏪 Mini 24/7',  l:'Siêu thị Mini 24/7 Ven Biển',            gp:'Bờ Đông Thành phố',     d:'Sáng đèn suốt đêm — bấm [E] mua nhanh đồ ăn vặt, nước uống hoặc vật phẩm trang trí cầm tay.'}
];
window.CIVIC_BUILDINGS=CIVIC_BUILDINGS;
// Nguồn toạ độ duy nhất cho các file khác (07, 17b, 31)
function getBuildingPos(id){
  const b=CIVIC_BUILDINGS.find(v=>v.id===id||v.kind===id); // tìm theo id hoặc tên kind
  if(!b)return null; // không có thì trả null
  return{id:b.id,kind:b.kind,map:b.map,tx:b.tx,ty:b.ty,sp:b.sp.slice(),x:(b.tx+.5)*T,y:(b.ty+1)*T}; // bản sao: toạ độ ô và px
}
window.getBuildingPos=getBuildingPos; // export helper

let st={
  xu:300,savings:0,lastInt:Date.now(),txLog:[{t:'Khởi tạo Ví Xu Học Viện (Mục 10.10)',d:'+300 Xu',amt:300,bld:'bank',ts:Date.now()}],
  energy:100,
  citizenId:0,licA2:0,licB2:0,voted:'',votes:VOTES_INIT.map(x=>({...x})),
  rewardCount:0,modelCitizen:0,finePaid:0,teaUntil:0,
  tune:{color:'',plate:'43A-999.99',neon:0,neonCol:'#00f0ff',fuel:100},
  bballBest:0,fireDone:0,
  limits:{}
};
try{
  const s=JSON.parse(localStorage.getItem(CKEY)||'null');
  if(s){
    Object.assign(st,s);
    if(!Array.isArray(st.votes)||st.votes.length!=4)st.votes=VOTES_INIT.map(x=>({...x}));
    if(!Array.isArray(st.txLog))st.txLog=[];
    st.tune=Object.assign({color:'',plate:'43A-999.99',neon:0,neonCol:'#00f0ff',fuel:100},s.tune||{});
    if(!st.limits||typeof st.limits!='object')st.limits={};
    st.teaUntil=0;
  }
}catch(e){}
const saveC=()=>{try{localStorage.setItem(CKEY,JSON.stringify({...st,teaUntil:0}))}catch(e){}};
const syncHudStat=()=>{
  const el=$('#hudStat');if(!el)return;
  const eCol=st.energy>50?'#86efac':(st.energy>25?'#f5d86a':'#ff7b72');
  el.innerHTML='<span>🪙 <b>'+(st.xu|0)+'</b> Xu</span><span>⚡ <b style="color:'+eCol+'">'+Math.round(st.energy)+'%</b></span>'+(st.tune.plate?'<span>🪪 <b>'+st.tune.plate+'</b></span>':'');
};
const _txListeners=[];
const inferBldId=(meta)=>{
  if(meta&&meta.buildingId)return String(meta.buildingId);
  if(window.HAN_CIVIC&&window.HAN_CIVIC.open&&window.HAN_CIVIC.kind)return String(window.HAN_CIVIC.kind);
  if(typeof ENGINE!=='undefined'&&ENGINE.m&&ENGINE.m.id)return String(ENGINE.m.id);
  return 'city';
};
const addXu=(amt,note,meta)=>{
  amt=Math.trunc(amt)||0;
  if(!amt)return;
  const bld=inferBldId(meta),ts=Date.now();
  st.xu=Math.max(0,(st.xu|0)+amt);
  const entry={t:String(note||'Giao dịch Xu'),d:(amt>=0?'+':'')+amt+' Xu',amt,bld,ts};
  st.txLog.unshift(entry);
  if(st.txLog.length>40)st.txLog.length=40;
  saveC();syncHudStat();
  if(!(meta&&meta.skipRpc)){
    for(let i=0;i<_txListeners.length;i++){
      try{_txListeners[i](entry,meta||{})}catch(e){console.warn('[HAN_WALLET]',e)}
    }
  }
};
const todayKey=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
const fmtWait=sec=>sec>=60?(Math.floor(sec/60)+'p '+String(sec%60).padStart(2,'0')+'s'):(sec+'s');
const WALLET={
  get(){return st.xu|0},
  has(cost){return (st.xu|0)>=cost},
  add(amt,note,meta){addXu(amt,note,meta);return true},
  spend(cost,note,meta){
    cost=Math.max(0,Math.trunc(cost)||0);
    if((st.xu|0)<cost){
      UI.toast('❌ Không đủ tiền! Cần '+cost+' Xu (Ví hiện có '+(st.xu|0)+' Xu).');
      ITM.snd(210,.12,'sawtooth',.06);
      return false;
    }
    if(cost>0)addXu(-cost,note,meta);
    return true;
  },
  onTx(fn){if(typeof fn==='function')_txListeners.push(fn)},
  setBalanceFromServer(bal,sav){
    if(Number.isFinite(+bal))st.xu=Math.max(0,Math.trunc(+bal));
    if(sav!==undefined&&Number.isFinite(+sav))st.savings=Math.max(0,Math.trunc(+sav));
    saveC();syncHudStat();
  },
  getSavings(){return st.savings|0},
  setSavings(v,touchTime){
    st.savings=Math.max(0,Math.trunc(+v||0));
    if(touchTime)st.lastInt=Date.now();
    saveC();
  },
  getTxLog(){return st.txLog.slice()},
  _rec(key){
    const td=todayKey();
    let r=st.limits[key];
    if(!r||typeof r!='object')r={d:td,c:0,t:0};
    if(r.d!==td){r.d=td;r.c=0}
    st.limits[key]=r;
    return r;
  },
  check(key,cdSec,maxDay,label){
    const r=this._rec(key),now=Date.now();
    if(maxDay>0&&r.c>=maxDay)return{ok:false,msg:'⏳ '+label+': Đã hết giới hạn '+maxDay+' lần/ngày. Quay lại vào ngày mai nhé!'};
    if(cdSec>0&&r.t>0){
      const rem=Math.ceil((r.t+cdSec*1000-now)/1000);
      if(rem>0)return{ok:false,msg:'⏳ '+label+': Vui lòng chờ thêm '+fmtWait(rem)+' nữa!'};
    }
    return{ok:true,left:maxDay>0?(maxDay-r.c):999};
  },
  mark(key){
    const r=this._rec(key);
    r.c++;r.t=Date.now();
    saveC();
  },
  useQuota(key,cdSec,maxDay,label){
    const chk=this.check(key,cdSec,maxDay,label);
    if(!chk.ok){UI.toast(chk.msg);ITM.snd(210,.1,'sawtooth',.05);return false}
    this.mark(key);
    return true;
  },
  status(key,cdSec,maxDay){
    const r=this._rec(key),now=Date.now();
    const rem=cdSec>0&&r.t>0?Math.max(0,Math.ceil((r.t+cdSec*1000-now)/1000)):0;
    const parts=[];
    if(maxDay>0)parts.push('Hôm nay: '+r.c+'/'+maxDay);
    if(rem>0)parts.push('Chờ '+fmtWait(rem));
    return parts.join(' · ');
  },
  getFuel(){return st.tune.fuel},
  setFuel(val){
    st.tune.fuel=Math.max(0,Math.min(100,val));
    saveC();
    if(window.HAN_DRIVE)window.HAN_DRIVE.syncSpd();
  }
};
window.HAN_WALLET=WALLET;

/* ===== DAILY QUESTS: 3 mục tiêu luân phiên theo ngày + thưởng Xu ===== */
const DAILY_QUESTS=[
  {id:'red',label:'🚦 Dừng đèn đỏ đúng vạch',hint:'Lái xe và dừng đúng vạch khi đèn đỏ.',reward:25},
  {id:'book',label:'📚 Đọc 1 sách ở Thư viện',hint:'Mở một quyển sách bên trong Thư viện.',reward:25},
  {id:'bball',label:'🏀 Ném trúng rổ 1 lần',hint:'Canh vùng xanh trong mini-game bóng rổ.',reward:25}
];
const DAILY=(()=>{
  let panel=null,collapsed=false,ctlWatched=false;
  // Đặt bảng ngay dưới #ctl (không cao hơn vị trí gốc), tự cập nhật khi #ctl xuống dòng
  const placePanel=()=>{
    const ctl=document.getElementById('ctl');if(!panel||!ctl)return;
    const r=ctl.getBoundingClientRect();
    panel.style.top=''; // về top gốc trong CSS (72px, màn nhỏ 58px + tai thỏ)
    const base=parseFloat(getComputedStyle(panel).top)||0;
    if(r.height)panel.style.top=Math.max(base,Math.ceil(r.bottom)+8)+'px';
    if(!ctlWatched&&window.ResizeObserver){ctlWatched=true;new ResizeObserver(placePanel).observe(ctl)}
  };
  window.addEventListener('resize',placePanel);
  const state=()=>{
    const day=todayKey();
    if(!st.daily||st.daily.day!==day||!st.daily.done||typeof st.daily.done!=='object'){
      st.daily={day,done:{},bonus:0};saveC();
    }
    return st.daily;
  };
  const render=()=>{
    const q=state(),count=DAILY_QUESTS.filter(x=>q.done[x.id]).length;
    if(!panel){
      const css=document.createElement('style');
      css.textContent='#dailyPanel{position:fixed;top:72px;right:8px;z-index:14;width:min(242px,calc(100vw - 16px));box-sizing:border-box;padding:8px 9px;background:rgba(30,22,40,.93);border:2px solid #d9a93a;border-radius:6px;box-shadow:0 6px 20px rgba(0,0,0,.42);color:#fff4de;font:12px/1.35 Segoe UI,Arial,sans-serif;user-select:none}#dailyPanel .dq-head{display:flex;align-items:center;justify-content:space-between;gap:8px;color:#f5d86a;font-weight:bold}#dailyPanel .dq-toggle{min-width:26px;min-height:24px;padding:0 6px;background:#3a2b42;border-color:#d9a93a}#dailyPanel .dq-list{display:grid;gap:5px;margin-top:7px}#dailyPanel .dq-item{display:flex;align-items:flex-start;gap:6px;padding:5px 6px;background:rgba(255,255,255,.055);border-radius:4px}#dailyPanel .dq-mark{width:16px;flex:none;font-weight:bold;color:#f5d86a}#dailyPanel .dq-item.done .dq-mark{color:#86efac}#dailyPanel .dq-name{font-weight:bold}#dailyPanel .dq-hint{opacity:.72;font-size:10.5px;margin-top:1px}#dailyPanel .dq-foot{margin-top:6px;color:#f5d86a;font-size:10.5px}#dailyPanel.collapsed .dq-list,#dailyPanel.collapsed .dq-foot{display:none}body.photo-mode #dailyPanel{display:none!important}@media(max-width:840px){#dailyPanel{top:calc(58px + var(--sat,0px));right:calc(6px + var(--sar,0px));width:min(220px,calc(100vw - 12px))}}';
      document.head.append(css);panel=document.createElement('div');panel.id='dailyPanel';document.body.append(panel);
    }
    panel.classList.toggle('collapsed',collapsed);
    panel.innerHTML='<div class="dq-head"><span>🎯 NHIỆM VỤ HÔM NAY · '+count+'/3</span><button type="button" class="dq-toggle">'+(collapsed?'+':'−')+'</button></div>'+
      '<div class="dq-list">'+DAILY_QUESTS.map(x=>'<div class="dq-item '+(q.done[x.id]?'done':'')+'"><span class="dq-mark">'+(q.done[x.id]?'✓':'○')+'</span><div><div class="dq-name">'+x.label+'</div><div class="dq-hint">'+x.hint+'</div></div></div>').join('')+'</div>'+
      '<div class="dq-foot">Mỗi mục tiêu: +25 Xu'+(q.bonus?' · Đã nhận thưởng đủ bộ +50 Xu':' · Hoàn thành cả 3: +50 Xu')+'</div>';
    panel.querySelector('.dq-toggle').onclick=()=>{collapsed=!collapsed;render()};
    placePanel();
  };
  const complete=id=>{
    const task=DAILY_QUESTS.find(x=>x.id===id);if(!task)return false;
    const q=state();if(q.done[id])return false;
    q.done[id]=1;saveC();WALLET.add(task.reward,'Nhiệm vụ ngày: '+task.label.replace(/^\S+\s*/,''));
    UI.toast('✅ Hoàn thành nhiệm vụ: '+task.label+' · +'+task.reward+' Xu!');
    if(DAILY_QUESTS.every(x=>q.done[x.id])&&!q.bonus){q.bonus=1;saveC();WALLET.add(50,'Thưởng hoàn thành đủ 3 nhiệm vụ ngày');UI.toast('🏆 Hoàn thành cả 3 nhiệm vụ hôm nay · thưởng thêm +50 Xu!')}
    render();return true;
  };
  render();return{complete,refresh:render};
})();
window.HAN_DAILY=DAILY;

// Lưu màu gốc cho 18 xe & áp dụng màu sơn tùy chỉnh nếu đã lưu
if(window.HAN_VEHICLES){
  window.HAN_VEHICLES.forEach(v=>{if(!v._origC1)v._origC1=v.c1});
}
const applyVehiclePaint=()=>{
  if(!window.HAN_DRIVE||!window.HAN_DRIVE.spec)return;
  const sp=window.HAN_DRIVE.spec();
  if(sp)sp.c1=st.tune.color||sp._origC1;
};

/* ===== HÀM VẼ THAM SỐ CHO NGOẠI THẤT 5 CÔNG TRÌNH TRỌNG ĐIỂM ===== */
function drawFacadeBase(g,W,H,wall,trim,signBg,signTxt,winCols){
  OL(g,8,62,W-16,H-70,wall);
  R(g,10,H-22,W-20,14,'#c7c0b4');
  R(g,10,62,W-20,16,trim);
  OL(g,26,64,W-52,13,signBg);
  g.font="bold 8px  'Segoe UI',Roboto,Arial,sans-serif";g.textAlign='center';g.fillStyle='#fff6d6';
  g.fillText(signTxt,W>>1,73);
  (winCols||[]).forEach(([x,y,w,h])=>{
    OL(g,x,y,w,h,'#395066');R(g,x+2,y+2,w-4,h-4,'#88c4dc');R(g,x+4,y+4,5,h-8,'#e2f8ff');
    R(g,x+(w>>1),y+2,2,h-4,'#395066');
  });
}

/* A. TÒA NHÀ CHÍNH TRỊ / TRUNG TÂM HÀNH CHÍNH */
KIND.admin_hq={
  w:256,h:216,sh:0,lt:[0,-60,104,.6],
  cols:o=>[[o.x-122,o.y-125,o.x-14,o.y-4],[o.x+14,o.y-125,o.x+122,o.y-4]], // va chạm phủ ~85% tường (sâu 125px), khe cửa 28px
  d(g){
    OL(g,10,196,236,16,'#cfc8bc');R(g,14,200,228,12,'#dfd8cc');R(g,20,204,216,8,'#ece6dc');
    OL(g,14,72,228,126,'#ede8de');R(g,16,74,224,10,'#d9d2c4');R(g,16,184,224,12,'#c7bfb0');
    [28,58,176,206].forEach(x=>[96,140].forEach(y=>{
      OL(g,x,y,22,28,'#4f6d85');R(g,x+2,y+2,18,24,'#8ec4dc');R(g,x+4,y+4,5,18,'#dff6ff');
      R(g,x+10,y+2,2,24,'#ede8de');R(g,x+2,y+13,18,2,'#ede8de');
    }));
    OL(g,108,144,40,52,'#5e3420');R(g,111,147,16,46,'#7d4a2e');R(g,129,147,16,46,'#7d4a2e');
    R(g,123,170,2,5,'#f5d86a');R(g,131,170,2,5,'#f5d86a');
    OL(g,100,152,5,8,'#f5d86a');OL(g,151,152,5,8,'#f5d86a');
    [22,52,88,160,196,226].forEach(cx=>{
      OL(g,cx,74,10,122,'#f7f4ec');R(g,cx+2,76,2,118,'#ffffff');R(g,cx+6,76,2,118,'#d6cfc2');
      OL(g,cx-2,70,14,5,'#e0c268');OL(g,cx-2,192,14,5,'#cfc7b8');
    });
    for(let i=0;i<26;i++){const ins=6+i*4.5,y=68-i*2;OL(g,ins,y,256-ins*2,3,'#e6dfd3')}
    OL(g,6,66,244,7,'#d9cfbe');R(g,8,68,240,2,'#f5d86a');
    disc(g,128,44,11,OUT);disc(g,128,44,10,'#c92a2a');
    R(g,126,38,4,12,'#f5d86a');R(g,122,42,12,4,'#f5d86a');
    OL(g,58,78,140,15,'#8f2424');R(g,60,80,136,11,'#a82c2c');R(g,60,80,136,1,'#f5d86a');R(g,60,90,136,1,'#f5d86a');
    g.font="bold 8px  'Segoe UI',Roboto,Arial,sans-serif";g.textAlign='center';g.fillStyle='#fff6cc';g.fillText('TRUNG TÂM HÀNH CHÍNH',128,88);
  }
};
KIND.flagpole={
  w:64,h:126,col:[8,6],sh:10,dyn:1,
  d(g,o,t){
    OL(g,10,114,24,10,'#d9d2c5');OL(g,14,106,16,9,'#ece6dc');
    OL(g,20,8,4,100,'#c4ccd6');R(g,21,10,1,96,'#ffffff');disc(g,22,6,4,OUT);disc(g,22,6,3,'#f5d86a');
    for(let x=0;x<34;x++){
      const dy=Math.round(Math.sin(t*5.2-x*.22)*2.6);
      R(g,24+x,12+dy,1,22,'#da251d');if(x%9==0)R(g,24+x,12+dy,2,22,'rgba(0,0,0,.12)');
    }
    const sy=Math.round(Math.sin(t*5.2-16*.22)*2.6);
    R(g,39,18+sy,4,10,'#ffff00');R(g,36,21+sy,10,4,'#ffff00');R(g,37,25+sy,2,3,'#ffff00');R(g,43,25+sy,2,3,'#ffff00');
  }
};

/* B. ĐỒN CẢNH SÁT & TRỤ SỞ CSGT (2 XE TUẦN TRA NHÁY ĐÈN) */
KIND.police_hq={
  w:204,h:198,sh:0,dyn:1,lt:[0,-55,88,.55],
  cols:o=>[[o.x-96,o.y-117,o.x-14,o.y-4],[o.x+14,o.y-117,o.x+96,o.y-4]], // va chạm phủ ~85% tường (sâu 117px), khe cửa 28px
  d(g,o,t){
    const red=(t*8|0)%2;
    drawFacadeBase(g,204,198,'#eef2f7','#1e3a6e','#0f244d','ĐỒN CẢNH SÁT · CSGT',[[20,94,36,28],[148,94,36,28],[20,144,36,24],[148,144,36,24]]);
    R(g,10,78,184,4,'#f5d86a');R(g,10,132,184,6,'#2563eb');
    OL(g,4,50,196,14,'#182d57');R(g,6,52,192,2,'#4f7cd6');
    OL(g,82,36,40,14,'#1a1e2a');
    R(g,85,39,16,8,red?'#ff3636':'#1f2937');R(g,103,39,16,8,red?'#1f2937':'#3b82f6');
    OL(g,93,88,18,20,'#f5d86a');R(g,96,91,12,14,'#1e3a6e');R(g,100,94,4,8,'#f5d86a');
    OL(g,80,142,44,50,'#1e3a6e');R(g,83,145,18,44,'#a4d6ec');R(g,103,145,18,44,'#a4d6ec');
    OL(g,74,188,56,6,'#d9e0ea');
  }
};
KIND.cop_parked={
  w:68,h:40,col:[26,10],sh:22,dyn:1,act:'open_police',lab:'Trụ sở CSGT · Tra cứu nhanh',
  d(g,o,t){
    const red=((t*8+(o.o.ph||0))|0)%2;
    OL(g,4,16,60,14,'#f4f6fa');R(g,4,22,60,4,'#2563eb');
    OL(g,16,8,34,9,'#f4f6fa');R(g,19,10,28,6,'#88c2dc');R(g,22,11,6,4,'#e4f8ff');R(g,32,10,2,6,OUT);
    OL(g,28,4,10,4,'#1e2028');R(g,29,5,4,2,red?'#ff3636':'#3b82f6');R(g,33,5,4,2,red?'#3b82f6':'#ff3636');
    R(g,22,23,20,2,'#f5d86a');
    disc(g,16,30,6,OUT);disc(g,16,30,3,'#cbd5e1');disc(g,52,30,6,OUT);disc(g,52,30,3,'#cbd5e1');
    R(g,61,19,3,4,'#fff8d6');R(g,4,19,3,4,'#e82c2c');
  }
};

/* C. BỆNH VIỆN ĐA KHOA & PHÒNG TÂM LÝ HÂN AI + XE CỨU THƯƠNG */
KIND.hospital_hq={
  w:224,h:202,sh:0,dyn:1,lt:[0,-55,96,.55],
  cols:o=>[[o.x-106,o.y-120,o.x-14,o.y-4],[o.x+14,o.y-120,o.x+106,o.y-4]], // va chạm phủ ~85% tường (sâu 120px), khe cửa 28px
  d(g,o,t){
    drawFacadeBase(g,224,202,'#f7fafc','#0ea5e9','#0369a1','BỆNH VIỆN · TÂM LÝ HÂN AI',[[20,96,38,28],[166,96,38,28],[20,144,38,26],[166,144,38,26]]);
    OL(g,4,50,216,14,'#0284c7');R(g,6,52,212,2,'#7dd3fc');
    // Chữ thập đỏ phát sáng nhẹ trên mái
    OL(g,96,22,32,30,'#ffffff');
    R(g,108,26,8,22,'#ef4444');R(g,101,33,22,8,'#ef4444');
    // Mái hiên sảnh cấp cứu + cửa kính tự động
    OL(g,76,126,72,10,'#0284c7');R(g,78,128,68,3,'#bae6fd');
    OL(g,86,136,52,58,'#0369a1');R(g,89,139,22,52,'#bae6fd');R(g,113,139,22,52,'#bae6fd');
    OL(g,78,190,68,6,'#e2e8f0');
  }
};
KIND.ambulance_parked={
  w:74,h:44,col:[30,10],sh:24,dyn:1,act:'open_hospital',lab:'Cấp cứu · Hồi phục nhanh',
  d(g,o,t){
    const fl=(t*7|0)%2;
    OL(g,4,12,66,20,'#ffffff');R(g,4,22,66,4,'#ef4444');R(g,4,26,66,2,'#0ea5e9');
    OL(g,48,14,18,9,'#88c4dc');R(g,50,15,6,6,'#e2f8ff');
    // Chữ thập đỏ bên hông
    R(g,24,14,4,10,'#ef4444');R(g,21,17,10,4,'#ef4444');
    // Đèn ưu tiên nháy trên nóc
    OL(g,44,7,10,5,'#1e2028');R(g,45,8,8,3,fl?'#ff3636':'#7dd3fc');
    disc(g,18,34,6,OUT);disc(g,18,34,3,'#cbd5e1');disc(g,56,34,6,OUT);disc(g,56,34,3,'#cbd5e1');
  }
};

/* D. NGÂN HÀNG TRUNG TÂM + MÁY ATM NGOÀI VỈA HÈ */
KIND.bank_hq={
  w:216,h:198,sh:0,lt:[0,-55,92,.55],
  cols:o=>[[o.x-102,o.y-117,o.x-14,o.y-4],[o.x+14,o.y-117,o.x+102,o.y-4]], // va chạm phủ ~85% tường (sâu 117px), khe cửa 28px
  d(g){
    drawFacadeBase(g,216,198,'#cbd5e1','#334155','#1e293b','NGÂN HÀNG TRUNG TÂM',[[18,92,46,78],[152,92,46,78]]);
    OL(g,4,48,208,16,'#1e293b');R(g,6,50,204,3,'#f5d86a');
    // Huy hiệu đồng Xu vàng lớn trên nóc
    disc(g,108,36,12,OUT);disc(g,108,36,10,'#eab308');disc(g,108,36,7,'#fde047');
    g.font="bold 10px  'Segoe UI',Roboto,Arial,sans-serif";g.textAlign='center';g.fillStyle='#78350f';g.fillText('₫',108,40);
    // Cột đá xám + cửa kính xoay sang trọng
    [68,140].forEach(cx=>{OL(g,cx,78,8,112,'#94a3b8');R(g,cx+2,80,2,108,'#e2e8f0')});
    OL(g,84,136,48,54,'#1e293b');R(g,87,139,20,48,'#93c5fd');R(g,109,139,20,48,'#93c5fd');
    OL(g,78,188,60,6,'#94a3b8');
  }
};
KIND.atm_kiosk={
  w:28,h:48,col:[11,6],sh:10,lt:[0,-26,40,.45],act:'open_bank',lab:'Máy ATM · Ví Xu Học Viện',
  d(g){
    OL(g,3,4,22,42,'#1e3a8a');R(g,5,6,18,8,'#f5d86a');
    g.font="bold 7px  'Segoe UI',Roboto,Arial,sans-serif";g.textAlign='center';g.fillStyle='#1e293b';g.fillText('ATM',14,13);
    OL(g,6,17,16,12,'#38bdf8');R(g,8,19,12,8,'#bae6fd');
    R(g,6,32,16,4,'#94a3b8');R(g,7,38,14,3,'#0f172a');
  }
};

/* E. TRẠM XĂNG / TRẠM SẠC EV & GARA ĐỘ XE */
KIND.garage_hq={
  w:236,h:198,sh:0,lt:[0,-55,96,.6],
  cols:o=>[[o.x-112,o.y-117,o.x-14,o.y-4],[o.x+14,o.y-117,o.x+112,o.y-4]], // va chạm phủ ~85% tường (sâu 117px), khe cửa 28px
  d(g){
    drawFacadeBase(g,236,198,'#374151','#059669','#064e3b','TRẠM XĂNG · SẠC EV · ĐỘ XE',[]);
    OL(g,4,46,228,18,'#047857');R(g,6,48,224,3,'#f5d86a');R(g,6,60,224,3,'#34d399');
    // Khoang nâng xe Gara bên trái
    OL(g,16,96,64,90,'#1f2937');R(g,20,100,56,82,'#334155');
    R(g,24,104,48,8,'#f59e0b');R(g,30,118,36,4,'#94a3b8');R(g,30,164,36,6,'#ef4444');
    // Cửa vào phòng độ xe ở giữa
    OL(g,94,132,48,58,'#111827');R(g,97,135,42,52,'#6ee7b7');R(g,117,135,2,52,'#111827');
    // 2 Trụ bơm xăng (đỏ) & 2 Trụ sạc EV (xanh ngọc) bên phải
    OL(g,154,132,18,52,'#dc2626');R(g,157,136,12,10,'#fef08a');R(g,172,146,4,18,'#111827');
    OL(g,180,132,18,52,'#0ea5e9');R(g,183,136,12,10,'#e0f2fe');R(g,186,154,6,8,'#38bdf8');
    OL(g,204,132,18,52,'#10b981');R(g,207,136,12,10,'#d1fae5');R(g,210,154,6,8,'#34d399');
  }
};
KIND.tune_pad={
  w:128,h:48,col:null,act:'open_garage',lab:'Trạm Xăng / Sạc EV & Độ Xe',
  d(g){
    R(g,4,4,120,40,'rgba(16,185,129,.22)');
    R(g,4,4,120,2,'#34d399');R(g,4,42,120,2,'#34d399');R(g,4,4,2,40,'#34d399');R(g,122,4,2,40,'#34d399');
    g.font="bold 8px  'Segoe UI',Roboto,Arial,sans-serif";g.textAlign='center';g.fillStyle='#fef08a';
    g.fillText('⛽ BƠM · ⚡ SẠC · 🎨 ĐỘ XE',64,27);
  }
};

/* ===== 5 CÔNG TRÌNH MẶT PHỐ (TƯƠNG TÁC NHANH [E] NGAY TRƯỚC CỬA) ===== */
/* 1. TRẠM CỨU HỎA + XE CỨU HỎA + ĐÁM CHÁY MINI */
KIND.fire_hq={
  w:196,h:182,sh:0,lt:[0,-45,80,.5],
  cols:o=>[[o.x-92,o.y-103,o.x-14,o.y-4],[o.x+14,o.y-103,o.x+92,o.y-4]], // va chạm phủ ~85% tường (sâu 103px), khe cửa 28px
  d(g){
    drawFacadeBase(g,196,182,'#b91c1c','#7f1d1d','#450a0a','TRẠM CỨU HỎA · 114',[[16,90,34,26],[146,90,34,26]]);
    OL(g,4,48,188,16,'#991b1b');R(g,6,50,184,3,'#fde047');
    // Cửa vòm cuốn lớn cho xe cứu hỏa
    OL(g,58,96,80,82,'#374151');
    for(let y=102;y<174;y+=8)R(g,62,y,72,2,'#6b7280');
    R(g,58,174,80,4,'#fde047');
  }
};
KIND.fire_truck={
  w:84,h:46,col:[34,10],sh:26,dyn:1,act:'open_fire',lab:'Xe Cứu hỏa 114',
  d(g,o,t){
    const fl=(t*10|0)%2;
    OL(g,4,12,76,22,'#dc2626');R(g,4,22,76,3,'#fde047');
    OL(g,56,14,20,10,'#bae6fd'); // kính cabin
    // Thang cứu hỏa bạc trên nóc
    OL(g,8,6,46,6,'#cbd5e1');for(let x=12;x<52;x+=6)R(g,x,7,2,4,'#64748b');
    OL(g,60,6,10,5,'#1e2028');R(g,61,7,8,3,fl?'#ff3636':'#fde047');
    disc(g,20,36,7,OUT);disc(g,20,36,4,'#cbd5e1');disc(g,64,36,7,OUT);disc(g,64,36,4,'#cbd5e1');
  }
};
KIND.mini_fire={
  w:44,h:44,col:null,dyn:1,act:'extinguish_fire',lab:'Dập đám cháy (+120 Xu)',
  d(g,o,t){
    const f=(t*12|0)%3;
    disc(g,22,34,14,'rgba(239,68,68,.45)');
    for(let i=0;i<5;i++){
      const fx=12+i*5,fh=12+((i*7+f*5)%12);
      R(g,fx,36-fh,5,fh,'#ef4444');R(g,fx+1,36-fh+3,3,fh-4,'#f97316');R(g,fx+2,36-fh+6,2,Math.max(2,fh-8),'#fef08a');
    }
  }
};

/* 2. BẾN DU THUYỀN VEN SÔNG (CẦU GỖ + DU THUYỀN TRẮNG) */
KIND.marina_dock={
  w:176,h:96,col:[18,14],sh:0,dyn:1,act:'open_marina',lab:'Bước lên Du thuyền · Check-in Cầu LED',
  d(g,o,t){
    const bob=Math.sin(t*2.2)*2;
    // Cầu gỗ vươn từ bờ Đông ra mặt sông
    OL(g,96,38,76,28,'#9a6b43');
    for(let x=100;x<170;x+=8)R(g,x,39,1,26,'#6b4028');
    [102,134,164].forEach(px=>{OL(g,px,32,5,8,'#5c351e');OL(g,px,62,5,8,'#5c351e')});
    // Du thuyền trắng sang trọng neo đậu bên trái cầu gỗ
    g.save();g.translate(0,bob);
    R(g,6,64,96,6,'rgba(224,242,254,.55)'); // gợn sóng quanh thân thuyền
    OL(g,10,44,86,20,'#f8fafc');R(g,10,56,86,5,'#1d4ed8');R(g,10,53,86,2,'#f5d86a');
    OL(g,24,26,56,18,'#ffffff');R(g,30,30,44,9,'#38bdf8');R(g,34,31,12,6,'#e0f2fe');
    OL(g,44,14,18,12,'#f1f5f9');R(g,52,4,2,10,'#94a3b8');R(g,54,4,8,4,'#ef4444');
    g.restore();
  }
};

/* 3. RẠP CHIẾU PHIM VEN SÔNG (NEON SÁNG RỰC BAN ĐÊM + POSTER) */
KIND.cinema_hq={
  w:188,h:182,sh:0,dyn:1,lt:[0,-48,96,.65],
  cols:o=>[[o.x-88,o.y-103,o.x-14,o.y-4],[o.x+14,o.y-103,o.x+88,o.y-4]], // va chạm phủ ~85% tường (sâu 103px), khe cửa 28px
  d(g,o,t){
    const neon=((t*3|0)%2)?'#f472b6':'#38bdf8';
    drawFacadeBase(g,188,182,'#312e81','#1e1b4b','#0f172a','RẠP NEON · CINEMA',[]); // bảng hiệu theo tên mới
    OL(g,10,40,168,24,'#1e1b4b');R(g,12,42,164,2,neon);R(g,12,60,164,2,neon);
    for(let x=16;x<172;x+=12){R(g,x,45,3,3,((x+((t*6|0)*12))%24)?'#fde047':'#f472b6')}
    // 2 Poster phim pixel hai bên
    [[18,90,34,48,'#ef4444','#fde047'],[136,90,34,48,'#3b82f6','#67e8f9']].forEach(([x,y,w,h,c1,c2])=>{
      OL(g,x,y,w,h,'#f5d86a');R(g,x+2,y+2,w-4,h-4,c1);disc(g,x+17,y+18,8,c2);R(g,x+6,y+34,22,3,'#fff');
    });
    // Quầy vé + cửa kính thảm đỏ
    OL(g,66,118,56,58,'#1e1b4b');R(g,70,122,48,50,'#a855f7');R(g,74,158,40,16,'#dc2626');
  }
};

/* 4. KHU THỂ THAO & SÂN BÓNG RỔ VEN BIỂN (VẼ SÂN PHẲNG + CỘT RỔ + XÀ ĐƠN) */
KIND.bball_court={
  w:196,h:126,col:null,dyn:1,act:'open_bball',lab:'Chơi Ném Bóng Rổ Mini (+50 Xu)',
  d(g){
    // Cột bóng rổ + bảng rổ kính + vành cam
    OL(g,94,10,8,44,'#475569');OL(g,76,4,44,24,'#f8fafc');R(g,86,12,24,12,'#ef4444');R(g,88,14,20,8,'#f8fafc');
    R(g,91,24,14,3,'#f97316');R(g,93,27,10,5,'rgba(255,255,255,.75)');
    // Xà đơn ngoài trời bên phải
    OL(g,156,18,4,36,'#334155');OL(g,184,18,4,36,'#334155');OL(g,156,18,32,3,'#94a3b8');
  },
  gd(g,o){
    const x=o.x-98,y=o.y-92,W=196,H=108;
    OL(g,x,y,W,H,'#c26a3a');R(g,x+4,y+4,W-8,H-8,'#d97742');
    // Vạch kẻ trắng sân bóng rổ + khu vực hình thang + vạch 3 điểm
    g.strokeStyle='#fff4de';g.lineWidth=2;
    g.strokeRect(x+8,y+8,W-16,H-16);
    g.fillStyle='#2563eb';g.fillRect(x+70,y+8,56,42);g.strokeRect(x+70,y+8,56,42);
    g.beginPath();g.arc(x+98,y+18,62,0.18,Math.PI-0.18);g.stroke();
  }
};

/* 5. SIÊU THỊ MINI 24/7 (BỜ ĐÔNG) */
KIND.minimart_hq={
  w:176,h:168,sh:0,lt:[0,-45,86,.6],
  cols:o=>[[o.x-82,o.y-91,o.x-14,o.y-4],[o.x+14,o.y-91,o.x+82,o.y-4]], // va chạm phủ ~85% tường (sâu 91px), khe cửa 28px
  d(g){
    drawFacadeBase(g,176,168,'#f8fafc','#16a34a','#14532d','MINI MART · 24/7',[[16,92,46,56],[114,92,46,56]]);
    OL(g,4,46,168,18,'#15803d');R(g,6,50,164,4,'#ef4444');R(g,6,56,164,4,'#f97316');R(g,6,61,164,3,'#ffffff');
    // Hàng hóa bày trong tủ kính
    [22,34,46,120,132,144].forEach((x,i)=>{R(g,x,110,8,10,['#ef4444','#f59e0b','#3b82f6','#ec4899','#22c55e','#a855f7'][i]);R(g,x,126,8,10,'#fde047')});
    OL(g,68,106,40,56,'#15803d');R(g,71,109,16,50,'#bae6fd');R(g,89,109,16,50,'#bae6fd');
  }
};

/* ===== ĐỒ NỘI THẤT CHO 5 CÔNG TRÌNH TRỌNG ĐIỂM ===== */
KIND.admin_desk={
  w:104,h:54,col:[48,18],sh:36,act:'open_admin',lab:'Quầy Hành chính (Thẻ · Bằng lái · Bỏ phiếu)',
  d(g){
    OL(g,2,18,100,34,'#6b3d24');OL(g,0,14,104,7,'#b88258');R(g,2,15,100,2,'#e0b084');
    R(g,12,26,80,18,'#854e30');R(g,16,28,72,2,'#f5d86a');
    OL(g,18,2,20,14,'#252a36');R(g,20,4,16,10,'#7cd0e8');
    OL(g,66,4,18,12,'#f4efe6');OL(g,44,6,16,8,'#a82c2c');R(g,46,8,12,4,'#f5d86a');
  }
};
KIND.law_board={
  w:64,h:74,col:[28,8],sh:18,act:'open_admin_law',lab:'Xem Luật Thành phố & Bỏ phiếu',
  d(g){
    OL(g,6,60,6,12,'#5e3420');OL(g,52,60,6,12,'#5e3420');
    OL(g,2,4,60,58,'#7d4c2f');R(g,5,7,54,52,'#f4efe2');
    R(g,5,7,54,11,'#a82c2c');g.font="bold 7px  'Segoe UI',Roboto,Arial,sans-serif";g.textAlign='center';g.fillStyle='#fff4de';g.fillText('LUẬT & BẦU CỬ',32,15);
    [23,33,43,51].forEach((y,i)=>{R(g,9,y,8,5,['#467349','#2563eb','#d9a93a','#a84a3e'][i]);R(g,20,y+1,34-i*4,3,'#7a7468')});
  }
};
KIND.police_desk={
  w:104,h:54,col:[48,18],sh:36,act:'open_police',lab:'Quầy CSGT (Nộp phạt · Nhận thưởng Xu)',
  d(g){
    OL(g,2,18,100,34,'#1e3a6e');OL(g,0,14,104,7,'#3b69b8');R(g,2,15,100,2,'#7aa8f8');R(g,10,28,84,3,'#f5d86a');
    OL(g,16,2,22,14,'#1c202c');R(g,18,4,18,10,'#52c468');OL(g,68,2,22,14,'#1c202c');R(g,70,4,18,10,'#59d0ff');
    OL(g,44,4,16,10,'#f5d86a');R(g,46,6,12,6,'#1e3a6e');
  }
};
KIND.radar_board={
  w:68,h:68,col:[30,8],sh:18,dyn:1,act:'open_police_posts',lab:'Xem Bản đồ 2 Chốt CSGT',
  d(g,o,t){
    OL(g,2,4,64,58,'#1c2436');R(g,5,7,58,46,'#0f2c26');
    for(let x=15;x<60;x+=12)R(g,x,7,1,46,'rgba(82,196,104,.22)');
    for(let y=17;y<52;y+=12)R(g,5,y,58,1,'rgba(82,196,104,.22)');
    const blink=(t*5|0)%2;disc(g,22,22,3,blink?'#ff4d4d':'#f5d86a');disc(g,48,38,3,blink?'#3b82f6':'#f5d86a');
  }
};
KIND.cell_bar={
  w:32,h:44,col:[16,8],sh:0,
  d(g){R(g,0,0,32,5,'#3a4152');R(g,0,39,32,5,'#3a4152');for(let x=3;x<30;x+=7){OL(g,x,4,3,36,'#7d889c');R(g,x+1,5,1,34,'#cbd5e1')}}
};
KIND.cell_gate={
  w:32,h:44,col:null,dyn:1,act:'cell_info',lab:'Cửa Phòng Tạm Giữ',
  d(g){
    const locked=CIVIC.teaLeft()>0;R(g,0,0,32,5,'#3a4152');
    if(locked){R(g,0,39,32,5,'#3a4152');for(let x=3;x<30;x+=7){OL(g,x,4,3,36,'#a83232');R(g,x+1,5,1,34,'#ff8080')}}
    else OL(g,0,4,5,36,'#467349');
  }
};
KIND.hosp_desk={
  w:104,h:54,col:[48,18],sh:36,act:'open_hospital',lab:'Lễ tân Y tế (Hồi phục Năng lượng)',
  d(g){
    OL(g,2,18,100,34,'#f1f5f9');OL(g,0,14,104,7,'#0ea5e9');R(g,46,28,12,12,'#ef4444');R(g,49,25,6,18,'#ef4444');
    OL(g,16,2,20,13,'#1e293b');R(g,18,4,16,9,'#7dd3fc');
  }
};
KIND.hosp_bed={
  w:48,h:56,col:[20,14],sh:18,act:'heal_now',lab:'Nằm giường hồi sức (+100% Năng lượng)',
  d(g){
    OL(g,4,4,40,48,'#e2e8f0');OL(g,6,8,36,40,'#ffffff');OL(g,10,10,28,8,'#e0f2fe');
    OL(g,6,22,36,24,'#38bdf8');R(g,8,22,32,3,'#ffffff');
  }
};
// Đèn đứng trong phòng: không khai báo 'lt' nên không phát chùm sáng như đèn đường
KIND.hosp_lamp={
  w:20,h:40,col:[7,6],sh:8,
  d(g){
    OL(g,8,14,4,22,'#64748b');OL(g,4,35,12,4,'#475569');OL(g,3,3,14,12,'#fef3c7');
  }
};
KIND.psych_sofa={
  w:68,h:40,col:[28,10],sh:24,act:'open_psych',lab:'Phòng Tư vấn Tâm lý Hân AI',
  d(g){
    OL(g,4,4,60,32,'#f2b6c8');R(g,8,8,52,12,'#ffd6e2');R(g,8,22,52,10,'#e89bb4');
    OL(g,0,12,8,22,'#d98aa4');OL(g,60,12,8,22,'#d98aa4');
  }
};
KIND.bank_desk={
  w:112,h:58,col:[52,18],sh:36,act:'open_bank',lab:'Quầy Ngân hàng (Ví Xu Học Viện)',
  d(g){
    OL(g,2,20,108,36,'#334155');OL(g,0,16,112,6,'#d9a93a');
    // Vách kính giao dịch
    R(g,6,2,100,14,'rgba(186,230,253,.55)');R(g,6,2,100,2,'#f8fafc');R(g,38,2,2,14,'#64748b');R(g,72,2,2,14,'#64748b');
  }
};
KIND.vault_door={
  w:64,h:64,col:[28,10],sh:16,act:'open_bank_save',lab:'Két sắt VIP · Gửi tiết kiệm Xu',
  d(g){
    OL(g,4,4,56,56,'#475569');R(g,8,8,48,48,'#94a3b8');
    disc(g,32,32,16,OUT);disc(g,32,32,14,'#cbd5e1');disc(g,32,32,6,'#f5d86a');
    R(g,22,31,20,2,'#334155');R(g,31,22,2,20,'#334155');
  }
};
KIND.tune_lift={
  w:96,h:56,col:[40,14],sh:22,act:'open_garage',lab:'Khoang Độ xe & Sạc Pin',
  d(g){
    OL(g,4,10,88,40,'#334155');R(g,8,14,80,32,'#475569');
    R(g,14,18,68,6,'#f59e0b');R(g,14,34,68,6,'#f59e0b');
    OL(g,2,4,8,48,'#ef4444');OL(g,86,4,8,48,'#ef4444');
  }
};

/* ===== 5 BẢN ĐỒ NỘI THẤT TRỌNG ĐIỂM ===== */

/* ===== ĐỒ NỘI THẤT NÂNG CẤP CHO CÁC NHÀ KINH DOANH ===== */
KIND.bank_ticket={
  w:28,h:46,col:[10,6],sh:10,act:'bank_take_num',lab:'Máy lấy số thứ tự Ngân hàng',
  d(g){
    OL(g,4,4,20,40,'#1e293b');R(g,6,6,16,12,'#38bdf8');R(g,8,8,12,8,'#e0f2fe');
    R(g,8,22,12,4,'#f5d86a');OL(g,9,28,10,8,'#f8fafc');
  }
};
KIND.mart_freezer={
  w:64,h:36,col:[28,12],sh:18,act:'open_minimart',lab:'Tủ đông Kem & Nước giải khát (+Năng lượng)',
  d(g){
    OL(g,2,6,60,26,'#e2e8f0');R(g,4,8,56,16,'#bae6fd');R(g,6,10,22,12,'#e0f2fe');R(g,34,10,24,12,'#e0f2fe');
    R(g,10,13,6,6,'#f472b6');R(g,18,13,6,6,'#fde047');R(g,38,13,6,6,'#38bdf8');R(g,48,13,6,6,'#4ade80');
    R(g,2,26,60,4,'#0ea5e9');
  }
};
KIND.mart_basket={
  w:24,h:24,col:[8,6],sh:8,
  d(g){OL(g,3,8,18,13,'#16a34a');R(g,5,10,14,9,'#22c55e');R(g,7,4,10,4,'#14532d');R(g,9,6,6,2,'#f8fafc')}
};
KIND.fire_locker={
  w:48,h:58,col:[20,8],sh:14,act:'fire_wear_gear',lab:'Tủ đồ Cứu hỏa 114 (Mặc đồng phục / Diễn tập)',
  d(g){
    OL(g,2,4,44,52,'#991b1b');
    [4,18,32].forEach(x=>{OL(g,x,6,12,48,'#dc2626');R(g,x+2,10,8,3,'#7f1d1d');R(g,x+8,28,2,6,'#fde047')});
  }
};
KIND.rod_rack={
  w:54,h:54,col:[22,8],sh:14,act:'open_fishing',lab:'Giá Cần Câu Tre & Carbon VIP',
  d(g){
    OL(g,2,40,50,12,'#78350f');R(g,4,42,46,3,'#b45309');
    for(let i=0;i<6;i++){
      const x=8+i*7;
      R(g,x,6,2,36,i%2?'#fef08a':'#38bdf8');
      R(g,x-1,34,4,4,'#ef4444');
    }
  }
};
KIND.fish_tank={
  w:96,h:56,col:[44,12],sh:20,dyn:1,act:'open_fishing',lab:'Bể Cá Cảnh & Cá Giống Đa Dạng',
  d(g,o,t){
    OL(g,2,4,92,48,'#1e293b');R(g,5,7,86,34,'#0284c7');R(g,5,7,86,10,'#38bdf8');
    R(g,5,36,86,5,'#e8d59a');
    for(let x=14;x<84;x+=18){const sw=Math.sin(t*3+x)*2;R(g,x+sw,26,3,12,'#22c55e')}
    [['#f97316',12,18,18],['#fde047',24,25,-14],['#f472b6',16,28,22],['#ef4444',30,15,-16]].forEach(([col,y,sp,dir],i)=>{
      const fx=10+((t*Math.abs(sp)+i*23)%72);
      const px=dir>0?fx:(82-fx);
      OL(g,px,y,8,4,col);R(g,dir>0?px-2:px+8,y+1,2,2,col);
    });
  }
};
KIND.fishing_pier_spot={
  w:44,h:36,col:null,dyn:1,act:'open_fishing',lab:'Bến Câu Cá Ven Sông (Thả cần [E])',
  d(g,o,t){
    OL(g,4,14,14,14,'#78350f');R(g,6,16,10,10,'#38bdf8');
    R(g,18,6,2,22,'#fef08a');R(g,20,6,14,1,'#e2e8f0');
    const bob=Math.sin(t*4)*2;
    disc(g,34,18+bob,3,'#ef4444');R(g,33,15+bob,2,2,'#ffffff');
  }
};
KIND.job_board={
  w:68,h:62,col:[30,8],sh:16,act:'open_hr',lab:'Bảng Việc Làm Hân Corp (Nhận Job kiếm Xu)',
  d(g){
    OL(g,2,4,64,52,'#1e3a8a');R(g,5,7,58,46,'#f8fafc');R(g,5,7,58,10,'#2563eb');
    g.font="bold 7px 'Segoe UI',Roboto,Arial,sans-serif";g.textAlign='center';g.fillStyle='#fff';g.fillText('VIỆC LÀM +XU',34,14);
    [[9,21,'#fde047'],[26,21,'#86efac'],[43,21,'#bae6fd'],[9,36,'#fecaca'],[26,36,'#e9d5ff'],[43,36,'#fed7aa']].forEach(([x,y,c])=>OL(g,x,y,14,11,c));
  }
};
KIND.biza_board={
  w:64,h:62,col:[28,8],sh:16,act:'open_biza_rank',lab:'Bảng Xếp Hạng Cơ Thủ Bi-a',
  d(g){
    OL(g,2,4,60,52,'#064e3b');R(g,5,7,54,46,'#0f172a');R(g,5,7,54,10,'#10b981');
    g.font="bold 7px 'Segoe UI',Roboto,Arial,sans-serif";g.textAlign='center';g.fillStyle='#fff';g.fillText('TOP BI-A',32,14);
    [22,31,40].forEach((y,i)=>{R(g,9,y,6,5,['#f5d86a','#cbd5e1','#d97706'][i]);R(g,19,y+1,34-i*5,3,'#6ee7b7')});
  }
};
KIND.espresso_bar={
  w:48,h:44,col:[20,10],sh:16,act:'open_cafe_brew',lab:'Máy Pha Chế (Mini-game Barista +60 Xu)',
  d(g){
    OL(g,4,18,40,24,'#6b4028');R(g,6,20,36,3,'#b58059');
    OL(g,10,4,28,16,'#94a3b8');R(g,12,6,24,4,'#e2e8f0');R(g,14,12,6,6,'#ef4444');R(g,26,12,8,6,'#f4efe6');
  }
};

MAPS.admin={
  n:'Trung tâm Hành chính · Tòa nhà Chính trị',w:26,h:20,sp:[13,18],rk:RK,base:'wa',
  fill:[['m',1,3,24,16],['c',11,5,4,13],['u',11,18,4,2],['n',2,9,7,7],['n',17,9,7,7]],
  obj:[
    ['admin_desk',6.0,6.2],['admin_desk',13.0,6.2],['admin_desk',20.0,6.2],
    ['law_board',2.5,4.2],['law_board',23.5,4.2],['paint',13.0,2.2],
    ['bench',5.0,11.5],['bench',5.0,14.5],['bench',21.0,11.5],['bench',21.0,14.5],
    ['bank_ticket',9.5,11.5],
    ['sofa',5.5,17.0,{c:'#8f2424'}],['sofa',20.5,17.0,{c:'#8f2424'}],
    ['plant',1.8,4.8],['plant',24.2,4.8],['vase',9.5,6.2],['vase',16.5,6.2]
  ],
  door:[[11,18.4,4,1.6,'city',27.5,42.3,'Ra Quảng trường Trung tâm']],
  npc:[
    {n:'Thị trưởng Thành phố',x:13.0,y:5.0,say:['Chào công dân! Quầy giữa cấp Thẻ Công dân, quầy trái làm Bằng lái, quầy phải Đăng ký xe & Bỏ phiếu!'],hair:'#2b2030',shirt:'#f4efe6',pants:'#1e3a6e'},
    {n:'Cán bộ Thẻ & Bằng lái',x:6.0,y:5.0,say:['Bấm [E] tại quầy để cấp Thẻ Công dân & thi Bằng lái A2/B2 ngay!'],hair:'#6b4028',shirt:'#a82c2c',pants:'#2b2030'},
    {n:'Cán bộ Đăng ký Xe',x:20.0,y:5.0,say:['Muốn kiểm tra chỉ số văn minh hoặc bỏ phiếu sự kiện tuần? Cứ bấm [E] nhé!'],hair:'#2b2030',shirt:'#1e3a6e',pants:'#1e293b'}
  ]
};

MAPS.police={
  n:'Đồn Cảnh sát & Trụ sở CSGT',w:26,h:20,sp:[13,18],rk:null,base:'wp',
  fill:[['p',1,3,24,16],['b',10,6,6,12],['u',11,18,4,2],['o',17,3,8,7]],
  obj:[
    ['police_desk',7.5,6.2],['radar_board',3.5,4.5],['law_board',12.5,4.2],
    ['desk',4.5,12],['chair',4.5,13.2],['sofa',5.5,16.8,{c:'#2563eb'}],['plant',1.8,17.5],['plant',23.5,17.5],
    ['cell_bar',17,4],['cell_bar',17,5],['cell_bar',17,6],['cell_bar',17,7],['cell_bar',17,8],['cell_bar',17,9],
    ['cell_bar',18,9.5],['cell_bar',19,9.5],['cell_gate',20,9.5],['cell_gate',21,9.5],['cell_bar',22,9.5],['cell_bar',23,9.5],['cell_bar',24,9.5],
    ['teaset',21.0,6.5],['cushion',19.2,6.8],['cushion',22.8,6.8],['bench',21.0,4.5]
  ],
  door:[[11,18.4,4,1.6,'city',40.5,28.1,'Ra đầu Cầu Đèn LED']],
  npc:[
    {n:'Cảnh sát trưởng',x:7.5,y:5.0,say:['Chào công dân! Bấm [E] tại quầy để nộp phạt nguội hoặc nhận thưởng Xu Học Viện!','Vi phạm quá 3 lần chưa nộp phạt là mời sang phòng bên phải ngồi uống trà 15 giây đó nhé ☕'],hair:'#2b2030',shirt:'#d9b65c',pants:'#8c6d2c'}
  ]
};

MAPS.hospital={
  n:'Bệnh viện Đa khoa & Phòng Tâm lý Hân AI',w:26,h:20,sp:[13,18],rk:null,base:'wh',
  fill:[['fh',0,3,26,17],['b',11,5,4,13],['u',11,18,4,2],['n',16,4,8,12]],
  obj:[
    ['hosp_desk',13.0,5.8],['paint',13.0,2.2],
    ['hosp_bed',3.5,8.5],['hosp_bed',7.5,8.5],['hosp_bed',3.5,14.0],['hosp_bed',7.5,14.0],
    ['psych_sofa',20.0,8.5],['table',20.0,12.0],['plant',17.0,5.2],['plant',23.2,5.2],['hosp_lamp',17.2,12.0],['vase',22.8,12.0],
    ['plant',1.8,17.5],['plant',23.5,17.5]
  ],
  door:[[11,18.4,4,1.6,'city',30.5,9.8,'Ra Bờ Tây Bắc']],
  npc:[
    {n:'Y tá Thảo',x:13.0,y:4.8,say:['Đi mưa hay thức đêm mệt rồi phải không? Bấm [E] tại quầy hoặc giường để hồi 100% Năng lượng nhé! 💙'],hair:'#6b4028',shirt:'#f8fafc',pants:'#38bdf8'},
    {n:'Hân AI Tâm lý',x:20.0,y:7.2,say:['Chào cậu! Ngồi xuống ghế hồng bấm [E] để tâm sự cùng Hân AI bất cứ lúc nào nhé 🌸'],hair:'#2b2030',shirt:'#f2b6c8',pants:'#f4efe6'}
  ]
};

MAPS.bank={
  n:'Ngân hàng Trung tâm Hân Academy',w:26,h:20,sp:[13,18],rk:null,base:'wb',
  fill:[['m',1,3,24,16],['c',10,6,6,12],['u',11,18,4,2],['b',17,4,7,7]],
  obj:[
    ['bank_desk',6.0,6.2],['bank_desk',13.5,6.2],['vault_door',21.0,6.2],
    ['atm_kiosk',2.5,11.0],['atm_kiosk',2.5,14.0],['bank_ticket',9.2,11.0],
    ['bench',19.5,12.5],['sofa',5.5,16.5,{c:'#1e3a8a'}],['sofa',20.5,16.5,{c:'#1e3a8a'}],
    ['plant',1.8,4.8],['plant',24.2,17.5],['plant',1.8,17.5],['vase',17.2,6.2],
    ['clock',13,2.2], // đồng hồ
    ['paint',9,2.2], // tranh ngân hàng
    ['atm_kiosk',23.6,14.0], // ATM bên phải
    ['bench',8.5,16.2], // ghế chờ giữa
    ['vase',24.0,6.2], // bình hoa
  ],
  door:[[11,18.4,4,1.6,'city',23.5,76.0,'Ra Đại lộ Nam']],
  npc:[
    {n:'Giao dịch viên Ngân hàng',x:6.0,y:5.0,say:['Chào mừng đến Ngân hàng Trung tâm! Bấm [E] tại quầy hoặc máy ATM để quản lý Ví Xu Học Viện nhé 💰'],hair:'#2b2030',shirt:'#1e3a8a',pants:'#1e293b'},
    {n:'Chuyên viên Tín dụng',x:13.5,y:5.0,say:['Bấm [E] lấy số thứ tự hoặc gửi tiết kiệm nhận lãi +5% định kỳ nha!'],hair:'#6b4028',shirt:'#334155',pants:'#0f172a'},
    {n:'Bảo vệ Ngân hàng',x:15.5,y:16.8,say:['Chào bạn, xin vui lòng lấy số thứ tự ở máy.'],hair:'#2b2030',shirt:'#1e293b',pants:'#0f172a'}, // NPC Bảo vệ Ngân hàng
    {n:'Khách hàng gửi tiền',x:9.5,y:13.5,w:1,say:['Mình đang chờ đến lượt gửi tiết kiệm.'],hair:'#8c5a3c',shirt:'#f59e0b',pants:'#374151'}, // NPC Khách hàng gửi tiền
  ]
};

MAPS.garage_tune={
  n:'Trạm Xăng / Sạc EV & Gara Độ Xe',w:24,h:18,sp:[12,16],rk:null,base:'wf',
  fill:[['fc',1,3,22,14],['u',10,16,4,2]],
  obj:[
    ['tune_lift',12,8.0],['tune_lift',5.5,11.5],['tune_lift',18.5,11.5],
    ['crate',2.5,5.0],['crate',21.5,5.0],['barrel',3.5,15.2],['barrel',20.5,15.2]
  ],
  door:[[10,16.4,4,1.6,'city',32.5,75.4,'Ra Trạm Xăng & Độ Xe']],
  npc:[
    {n:'Thợ Độ Xe Minh',x:12,y:6.2,say:['Muốn đổi sơn 8 màu hot, gắn biển số 43A-999.99 hay bật Đèn gầm Neon? Bấm [E] tại khoang nâng nhé! 🔧'],hair:'#2b2030',shirt:'#059669',pants:'#1f2937'}
  ]
};

/* ===== ĐẶT TOÀN BỘ 10 CÔNG TRÌNH + PHỤ KIỆN LÊN BẢN ĐỒ THÀNH PHỐ ===== */
// Đổi GEO.PLOTS thành các hộp theo đơn vị ô [x1,y1,x2,y2]
function plotRects(){
  return Object.values(GEO.PLOTS||{}).filter(Boolean).map(p=>{ // duyệt từng lô đất
    const x=Array.isArray(p)?p[0]:(p.x??p.tx),y=Array.isArray(p)?p[1]:(p.y??p.ty); // góc trên trái
    const w=Array.isArray(p)?p[2]:p.w,h=Array.isArray(p)?p[3]:p.h; // bề rộng và cao
    const k=Math.max(x,y,w,h)>400?1/T:1; // số > 400 coi là px thì đổi sang ô
    return[x*k,y*k,(x+w)*k,(y+h)*k]; // hộp của lô
  });
}
// Vùng [x1,y1,x2,y2] (ô) có nền hợp lệ, không đè lô đất hay vật khác không?
function areaFree(r,surfs,selfKind){
  for(let x=r[0]*T;x<=r[2]*T;x+=8)for(let y=r[1]*T;y<=r[3]*T;y+=8){ // lấy mẫu mỗi 8px
    if(!surfs.includes(CITY.surfAt(x,y)))return false; // dính đường, nước... thì loại
  }
  const hit=q=>r[0]<q[2]&&r[2]>q[0]&&r[1]<q[3]&&r[3]>q[1]; // hai hộp có chồng nhau không
  if(plotRects().some(hit))return false; // trùng lô đất thì loại
  const others=MAPS.city.obj.concat(CIVIC_BUILDINGS.map(b=>[b.kind,b.tx,b.ty])); // mọi vật đã khai báo
  return !others.some(([k,tx,ty])=>{ // né từng vật
    if(k===selfKind)return false; // bỏ qua chính nó
    const K=KIND[k]||{},hw=(K.w||16)/2/T,h=(K.h||16)/T; // nửa rộng và cao theo ô
    return hit([tx+.5-hw,ty+1-h,tx+.5+hw,ty+1]); // chồng lên thì loại
  });
}
// Dời công trình tới chỗ trống gần toạ độ gợi ý nhất
function settle(id,left,up,down,surfs,extra){
  const b=CIVIC_BUILDINGS.find(v=>v.id===id); // công trình cần đặt
  const list=[]; // các độ lệch sẽ thử
  for(let dy=-14;dy<=14;dy+=.5)for(let dx=-14;dx<=14;dx+=.5)list.push([dx,dy]); // bán kính 14 ô, bước nửa ô
  list.sort((p,q)=>Math.hypot(...p)-Math.hypot(...q)); // gần trước, xa sau
  const ok=list.find(([dx,dy])=>{ // tìm độ lệch đầu tiên đạt
    const tx=b.tx+dx,ty=b.ty+dy; // toạ độ thử
    if(extra&&!extra(tx,ty))return false; // điều kiện riêng
    return areaFree([tx+.5-left,ty+1-up,tx+.5+left,ty+1+down],surfs,b.kind); // kiểm tra cả khuôn viên
  });
  if(!ok){console.warn('[06] Không tìm được chỗ trống cho',id);return} // giữ toạ độ gợi ý
  b.tx+=ok[0];b.ty+=ok[1];b.sp=[b.sp[0]+ok[0],b.sp[1]+ok[1]]; // cập nhật vị trí và điểm đứng
}
try{ // lỗi dữ liệu bản đồ thì vẫn giữ toạ độ gợi ý, game không sập
settle('bball',98/T,92/T,2,[0]); // sân bóng: toàn bộ phải là cỏ (surfAt==0)
settle('cinema',94/T,103/T,2,[0,2],(tx,ty)=>{ // rạp: cỏ hoặc vỉa hè
  const bank=CIVIC_BUILDINGS.find(v=>v.id==='bank'); // lấy vị trí ngân hàng
  const half=KIND.bank_hq.w/2/T; // nửa bề rộng ngân hàng
  return Math.abs(ty-bank.ty)>12||Math.abs(tx-bank.tx)>=94/T+half+1; // cách ngân hàng ít nhất 1 ô
});
}catch(e){console.warn('[06] Lỗi khi tìm chỗ trống:',e)} // ghi log để sửa

CIVIC_BUILDINGS.forEach(b=>MAPS.city.obj.push([b.kind,b.tx,b.ty]));
MAPS.city.obj.push(
  ['flagpole',32.6,42.6],
  ['law_board',23.2,41.8],
  ['cop_parked',38.0,28.0,{ph:0}],
  ['cop_parked',42.2,28.0,{ph:1}],
  ['ambulance_parked',34.6,7.8], // lùi 0.4 ô, đáy xe vừa chạm mép y=8.8
  ['atm_kiosk',27.2,75.0],
  ['tune_pad',32.5,74.8],
  ['fire_truck',16.2,58.6],
  ['fishing_pier_spot',75.6,69.8]
);

/* ===== ĐĂNG KÝ TỰ ĐỘNG 10 CÔNG TRÌNH LÊN BẢN ĐỒ THẾ GIỚI ([M]) ===== */
if(WMAP&&WMAP._z){
  const MW=380,MH=240,sx=tx=>tx/GEO.W*MW,sy=ty=>ty/GEO.H*MH;
  CIVIC_BUILDINGS.forEach(b=>{
    const x=sx(b.tx),y=sy(b.ty);
    WMAP._z.push({id:b.id,open:1,to:['city',b.sp[0],b.sp[1]],l:b.l,s:b.s,gp:b.gp,tx:b.tx,ty:b.ty,col:b.col,d:b.d,x,y,hv:0,rc:[x-20,y-16,40,32]});
  });
}

/* ===== LÕI TƯƠNG TÁC CIVIC (UI MODAL + MINI-GAMES + PHOTO MODE + NEON UNDERGLOW) ===== */
let fireMission=null,bballAnim=0,bballPos=0,bballDir=1,bballScore=0;

const CIVIC={
  open:0,kind:'',tab:0,photoMode:0,
  getDocs(){return{citizenId:!!st.citizenId,licA2:!!st.licA2,licB2:!!st.licB2,modelCitizen:!!st.modelCitizen}},
  indoorPos(id){
    const b=CIVIC_BUILDINGS.find(x=>x.map==id);
    return b?[b.tx,b.ty]:null;
  },
  civIndex(){
    const base=Math.round((window.HAN_CSGT?window.HAN_CSGT.score:100)*.72);
    const docs=(st.citizenId?10:0)+(st.licA2?9:0)+(st.licB2?9:0);
    return Math.max(0,Math.min(100,base+docs));
  },
  teaLeft(){return Math.max(0,Math.ceil(st.teaUntil-ENGINE.t))},
  close(){this.open=0;bballAnim=0;$('#civic').style.display='none'},
  openUI(kind,t){this.open=1;this.kind=kind;this.tab=t||0;ENGINE.keys={};this.render();$('#civic').style.display='block'},
  sendToTeaRoom(){
    if(window.HAN_DRIVE&&window.HAN_DRIVE.inCar)window.HAN_DRIVE.dismount();
    st.teaUntil=ENGINE.t+15; // 15 giây ngồi "uống trà" theo yêu cầu
    UI.toast('🚨 Vi phạm quá 3 lần chưa nộp phạt! Mời vào phòng tạm giữ ngồi "uống trà" 15 giây!');
    ENGINE.go('police',21.0,7.5);
  },
  healNow(){
    st.energy=100;saveC();syncHudStat();
    [523,659,784].forEach((f,i)=>setTimeout(()=>ITM.snd(f,.14,'sine',.08),i*80));
    ITM.burst(10,'♥','#38bdf8');
    UI.toast('💙 Đã hồi phục 100% Năng lượng & Trạng thái tinh thần!');
  },
  startFireMission(){
    const q=WALLET.check('fire_miss',60,5,'Nhiệm vụ Cứu hỏa 114');
    if(!q.ok){UI.toast(q.msg);return}
    this.close();
    if(ENGINE.m&&ENGINE.m.id=='city'){
      ENGINE.m.objs=ENGINE.m.objs.filter(o=>o.k!='mini_fire');
      const spots=[[17.5,52.5],[17.5,60.5],[21.5,58.5],[15.5,47.5]];
      const p=spots[Math.random()*spots.length|0];
      fireMission={x:p[0],y:p[1]};
      ENGINE.m.objs.push({k:'mini_fire',x:(p[0]+.5)*T,y:(p[1]+1)*T,o:{},w:44,h:44});
      ITM.snd(880,.14,'square',.07);setTimeout(()=>ITM.snd(660,.16,'square',.07),160);
      UI.toast('🔥 Nhiệm vụ 114: Có đám cháy nhỏ gần Vành đai Tây ('+p[0].toFixed(0)+','+p[1].toFixed(0)+')! Lại gần bấm [E] để dập lửa (+120 Xu)!');
    }
  },
  extinguishFire(o){
    if(ENGINE.m)ENGINE.m.objs=ENGINE.m.objs.filter(x=>x!==o);
    fireMission=null;st.fireDone++;
    WALLET.mark('fire_miss');
    WALLET.add(120,'Dập đám cháy 114',{buildingId:'fire'});
    ITM.burst(14,'~','#38bdf8');
    [523,659,784,1046].forEach((f,i)=>setTimeout(()=>ITM.snd(f,.12,'triangle',.08),i*70));
    UI.toast('🚒 Tuyệt vời! Đã dập tắt đám cháy thành công · Thưởng +120 Xu Học Viện!');
  },
  togglePhoto(on){
    this.photoMode=on===undefined?(this.photoMode?0:1):on;
    document.body.classList.toggle('photo-mode',!!this.photoMode);
    if(this.photoMode){
      if(window.HAN_DRIVE&&window.HAN_DRIVE.inCar)window.HAN_DRIVE.dismount();
      ENGINE.p.x=66.0*T;ENGINE.p.y=38.6*T;ENGINE.p.dir=2;
      UI.toast('⛵ Đã lên boong Du thuyền ngắm Cầu Đèn LED · Chế độ Chụp ảnh Check-in!');
    }else{
      ENGINE.p.x=68.2*T;ENGINE.p.y=39.2*T;
    }
  },
  render(){
    const box=$('#civic'),cs=window.HAN_CSGT||{score:100,fines:0,posts:[],rotT:30};
    let h='';
    /* --- A. TRUNG TÂM HÀNH CHÍNH --- */
    if(this.kind=='admin'){
      const ci=this.civIndex(),totV=st.votes.reduce((a,b)=>a+b.v,0)||1;
      const budgetHtml=(window.HAN_ECON&&window.HAN_ECON.renderBudgetCard)?window.HAN_ECON.renderBudgetCard('admin'):'';
      h='<h3><span>🏛️ TRUNG TÂM HÀNH CHÍNH THÀNH PHỐ</span><button id="cvX">✕ Đóng</button></h3>'+
        '<div class="tabs"><button class="'+(this.tab==0?'on':'')+'" id="at0">📜 Luật & Ngân sách</button>'+
        '<button class="'+(this.tab==1?'on':'')+'" id="at1">🗳️ Bỏ phiếu Sự kiện</button>'+
        '<button class="'+(this.tab==2?'on':'')+'" id="at2">🪪 Thẻ Công dân & Bằng lái</button></div>';
      if(this.tab==0){
        h+=budgetHtml;
        h+='<div class="card"><b>🌟 CHỈ SỐ VĂN MINH CÔNG DÂN: '+ci+'/100</b><div class="meter"><i style="width:'+ci+'%"></i></div>'+
           'Điểm gương mẫu CSGT: <b>'+cs.score+'/100</b> · Lỗi chưa nộp: <b>'+cs.fines+'</b> · Ví: <b>'+st.xu+' Xu</b><br>'+
           '<span class="badge '+(st.citizenId?'ok':'no')+'">Thẻ Công dân</span>'+
           '<span class="badge '+(st.licA2?'ok':'no')+'">Bằng A2 (PKL)</span>'+
           '<span class="badge '+(st.licB2?'ok':'no')+'">Bằng B2/S (Siêu xe)</span></div>';
        h+='<div class="card"><b>📜 BỘ LUẬT THÀNH PHỐ HÂN ACADEMY</b><br>'+
           '1. Đi đúng làn bên phải trên 14 Đại lộ & 4 cây cầu lớn.<br>'+
           '2. Dừng đèn đỏ đúng vạch tại 27 ngã ba/ngã tư (+5 điểm gương mẫu).<br>'+
           '3. Không chạy xe trên vỉa hè phố đi bộ & nhường người đi bộ.<br>'+
           '4. Bắt buộc có <b>Bằng A2</b> (PKL) & <b>Bằng B2/S</b> (Ô tô/Siêu xe).<br>'+
           '5. Vi phạm <b>quá 3 lần</b> chưa nộp phạt bị mời về Đồn CSGT ngồi <b>"uống trà" 15 giây</b>!</div>';
      }else if(this.tab==1){
        h+='<div class="card"><b>🗳️ BÌNH CHỌN SỰ KIỆN TUẦN NÀY</b>'+(st.voted?' · <span class="badge ok">Đã bình chọn</span>':'')+'</div>';
        st.votes.forEach(item=>{
          const pct=Math.round(item.v/totV*100),mine=st.voted==item.id;
          h+='<div class="card"><div style="display:flex;justify-content:space-between;align-items:center;gap:6px"><b>'+item.n+'</b>'+
             '<button data-vote="'+item.id+'" class="'+(mine?'on':'')+'">'+(mine?'✓ Đã chọn':'Bỏ phiếu')+'</button></div>'+
             '<div class="vrow"><div class="vbar"><i style="width:'+pct+'%"></i></div><span><b>'+pct+'%</b> ('+item.v+')</span></div></div>';
        });
      }else{
        h+=budgetHtml;
        h+='<div class="idcard"><div class="ava">🪪</div><div style="flex:1"><b>THẺ CÔNG DÂN HÂN ACADEMY</b><br>Họ tên: <b id="cidName"></b> <button id="cidRename" style="padding:2px 8px;margin-left:4px">✏️ Đổi tên</button> · Nhà số 01<br>'+
           (st.citizenId?'<span class="badge ok">ĐÃ CẤP · #HA-2026-001</span>':'<span class="badge no">CHƯA CẤP · Miễn phí lần đầu (0 Xu)</span>')+
           (st.modelCitizen?'<span class="badge ok">🏅 GƯƠNG MẪU</span>':'')+'</div>'+
           '<button id="mkCid" class="'+(st.citizenId?'':'on')+'">'+(st.citizenId?'✓ Đã có':'Cấp thẻ (0 Xu)')+'</button></div>';
        h+='<div class="card" style="display:flex;justify-content:space-between;align-items:center;gap:8px">'+
           '<div><b>🏍️ Bằng lái Hạng A2 (Mô tô & PKL)</b><br>Trạng thái: '+(st.licA2?'<span class="badge ok">HỢP LỆ</span>':'<span class="badge no">CHƯA CÓ</span>')+'</div>'+
           '<button id="mkA2" class="'+(st.licA2?'':'on')+'">'+(st.licA2?'✓ Hợp lệ':'Thi & Cấp A2')+'</button></div>';
        h+='<div class="card" style="display:flex;justify-content:space-between;align-items:center;gap:8px">'+
           '<div><b>🏎️ Bằng lái Hạng B2 / S (Ô tô & Siêu xe)</b><br>Trạng thái: '+(st.licB2?'<span class="badge ok">HỢP LỆ</span>':'<span class="badge no">CHƯA CÓ</span>')+'</div>'+
           '<button id="mkB2" class="'+(st.licB2?'':'on')+'">'+(st.licB2?'✓ Hợp lệ':'Thi & Cấp B2')+'</button></div>';
      }
      box.innerHTML=h;
      $('#cvX').onclick=()=>this.close();
      $('#at0').onclick=()=>{this.tab=0;this.render()};
      $('#at1').onclick=()=>{this.tab=1;this.render()};
      $('#at2').onclick=()=>{this.tab=2;this.render()};
      box.querySelectorAll('[data-vote]').forEach(b=>b.onclick=()=>{
        const id=b.dataset.vote;
        if(!st.citizenId)return UI.toast('🪪 Cần cấp Thẻ Công dân trước khi bỏ phiếu sự kiện tuần!');
        if(st.voted){const old=st.votes.find(x=>x.id==st.voted);if(old&&old.v>0)old.v--}
        st.voted=id;const nw=st.votes.find(x=>x.id==id);if(nw)nw.v++;
        saveC();ITM.snd(640,.1,'triangle',.08);UI.toast('🗳️ Đã ghi nhận phiếu bầu sự kiện tuần!');this.render();
      });
      if($('#cidName'))$('#cidName').textContent=window.HAN_GET_PLAYER_NAME?window.HAN_GET_PLAYER_NAME():'Công dân';
      if($('#cidRename'))$('#cidRename').onclick=()=>{if(window.HAN_PROMPT_PLAYER_NAME)window.HAN_PROMPT_PLAYER_NAME(()=>this.render())};
      if($('#mkCid'))$('#mkCid').onclick=()=>{if(st.citizenId)return;st.citizenId=1;saveC();ITM.snd(740,.12,'triangle',.09);UI.toast('🪪 Đã cấp miễn phí Thẻ Công dân #HA-2026-001 (Mục 10.3)!');this.render()};
      if($('#mkA2'))$('#mkA2').onclick=()=>{if(st.licA2)return;if(!st.citizenId)return UI.toast('🪪 Hãy cấp Thẻ Công dân (0 Xu) trước khi làm Bằng lái A2!');st.licA2=1;saveC();ITM.snd(780,.14,'triangle',.09);UI.toast('🏍️ Đã cấp Bằng lái Hạng A2 (PKL)!');this.render()};
      if($('#mkB2'))$('#mkB2').onclick=()=>{if(st.licB2)return;if(!st.citizenId)return UI.toast('🪪 Hãy cấp Thẻ Công dân (0 Xu) trước khi làm Bằng lái B2!');st.licB2=1;saveC();ITM.snd(820,.14,'triangle',.09);UI.toast('🏎️ Đã cấp Bằng lái Hạng B2/S (Siêu xe)!');this.render()};
      return;
    }

    /* --- B. ĐỒN CẢNH SÁT & TRỤ SỞ CSGT --- */
    if(this.kind=='police'){
      const fineCost=cs.fines*80,canReward=cs.score>=95&&cs.fines==0;
      h='<h3><span>🚔 ĐỒN CẢNH SÁT & TRỤ SỞ CSGT</span><button id="cvX">✕ Đóng</button></h3>'+
        '<div class="tabs"><button class="'+(this.tab==0?'on':'')+'" id="pt0">💳 Phạt nguội & Thưởng Xu</button>'+
        '<button class="'+(this.tab==1?'on':'')+'" id="pt1">📡 Bản đồ 2 Chốt CSGT</button></div>';
      if(this.tab==0){
        h+='<div class="card"><b>📊 HỒ SƠ GIAO THÔNG</b> · Ví hiện có: <b>'+st.xu+' Xu</b><br>'+
           'Điểm gương mẫu: <b>'+cs.score+'/100</b> · Lỗi chưa nộp: <b>'+cs.fines+'/3</b> (quá 3 lỗi -> uống trà 15s)<br>'+
           'Danh hiệu: '+(st.modelCitizen?'<span class="badge ok">🏅 CÔNG DÂN GƯƠNG MẪU</span>':'<span class="badge no">Chưa nhận</span>')+'</div>';
        h+='<div class="card" style="display:flex;justify-content:space-between;align-items:center;gap:8px">'+
           '<div><b>💳 Nộp phạt nguội ('+fineCost+' Xu)</b><br>'+(cs.fines>0?'Xóa sạch '+cs.fines+' lỗi vi phạm & khôi phục 100 điểm gương mẫu.':'Bạn không có lỗi phạt nguội nào.')+'</div>'+
           '<button id="payFine" class="'+(cs.fines>0?'on':'')+'" '+(cs.fines>0?'':'disabled')+'>'+(cs.fines>0?'Nộp '+fineCost+' Xu':'✓ Sạch lỗi')+'</button></div>';
        h+='<div class="card" style="display:flex;justify-content:space-between;align-items:center;gap:8px">'+
           '<div><b>🏅 Nhận thưởng Công dân Gương mẫu (+200 Xu)</b><br>Điều kiện: Điểm gương mẫu ≥ 95 và 0 lỗi chưa nộp.</div>'+
           '<button id="getRew" class="'+(canReward?'on':'')+'" '+(canReward?'':'disabled')+'>Nhận +200 Xu</button></div>';
      }else{
        const posts=cs.posts||[],sec=Math.max(1,Math.ceil(cs.rotT||30));
        h+='<div class="card"><b>📡 RADAR 2 CHỐT CSGT LƯU ĐỘNG</b> · Đổi vị trí sau: <b>'+sec+' giây</b></div>';
        posts.forEach((p0,i)=>h+='<div class="card"><b>👮 Chốt #'+(i+1)+': '+p0.n+'</b><br>Tọa độ: ('+p0.cx.toFixed(1)+', '+p0.cy.toFixed(1)+')</div>');
        h+='<div class="card"><b>🚔 Xe tuần tra lưu động:</b> Trục Cầu Đèn LED ('+(cs.patrol.x/T).toFixed(1)+', '+(cs.patrol.y/T).toFixed(1)+')</div>';
      }
      box.innerHTML=h;
      $('#cvX').onclick=()=>this.close();
      $('#pt0').onclick=()=>{this.tab=0;this.render()};
      $('#pt1').onclick=()=>{this.tab=1;this.render()};
      if($('#payFine'))$('#payFine').onclick=()=>{
        if(cs.fines<=0)return;
        if(!WALLET.spend(fineCost,'Nộp phạt nguội CSGT ('+cs.fines+' lỗi)',{buildingId:'police'}))return;
        st.finePaid+=cs.fines;cs.fines=0;cs.score=100;saveC();
        ITM.snd(760,.12,'triangle',.08);UI.toast('✅ Đã nộp đủ '+fineCost+' Xu phạt nguội vào Ngân sách Nhà nước!');this.render();
      };
      if($('#getRew'))$('#getRew').onclick=()=>{
        if(!canReward)return;
        if(!WALLET.useQuota('pol_rew',0,1,'Thưởng Công dân Gương mẫu'))return;
        st.modelCitizen=1;st.rewardCount++;ENGINE.p.rk=Math.min(3,Math.max(ENGINE.p.rk,2));
        WALLET.add(200,'Thưởng Công dân Gương mẫu CSGT',{buildingId:'police'});
        [523,659,784,1046].forEach((f,i)=>setTimeout(()=>ITM.snd(f,.14,'triangle',.08),i*80));
        ITM.burst(10,'★','#f5d86a');UI.toast('🏅 Nhận thưởng +200 Xu Học Viện & Huy hiệu Gương mẫu! (1 lần/ngày)');this.render();
      };
      return;
    }

    /* --- C. BỆNH VIỆN ĐA KHOA & PHÒNG TÂM LÝ HÂN AI --- */
    if(this.kind=='hospital'||this.kind=='psych'){
      const isP=this.kind=='psych';
      h='<h3><span>'+(isP?'🌸 PHÒNG TƯ VẤN TÂM LÝ HÂN AI':'🏥 BỆNH VIỆN ĐA KHOA HÂN ACADEMY')+'</span><button id="cvX">✕ Đóng</button></h3>';
      h+='<div class="card"><b>⚡ NĂNG LƯỢNG & TRẠNG THÁI HIỆN TẠI: '+Math.round(st.energy)+'/100%</b>'+
         '<div class="meter"><i style="width:'+Math.round(st.energy)+'%"></i></div>'+
         'Đi ngoài mưa hoặc thức đêm khuya lâu sẽ làm giảm Năng lượng. Nghỉ ngơi tại Bệnh viện sẽ hồi đầy 100% miễn phí!</div>';
      h+='<div class="card" style="display:flex;justify-content:space-between;align-items:center;gap:8px">'+
         '<div><b>💙 Hồi sức & Phục hồi Năng lượng</b><br>Nghỉ ngơi, bổ sung vitamin & hồi đầy 100% thể lực ngay lập tức.</div>'+
         '<button id="hHeal" class="on">Hồi phục 100%</button></div>';
      h+='<div class="card" style="display:flex;justify-content:space-between;align-items:center;gap:8px">'+
         '<div><b>🌸 Trò chuyện cùng Hân AI Tâm lý</b><br>Không gian lắng nghe ấm áp, giải tỏa áp lực học tập & thi cử (kết nối hook Hân AI).</div>'+
         '<button id="hPsych" class="on">Mở Chat Hân AI</button></div>';
      box.innerHTML=h;
      $('#cvX').onclick=()=>this.close();
      $('#hHeal').onclick=()=>{this.healNow();this.render()};
      $('#hPsych').onclick=()=>{
        const handled=UI.act('open_han_psych',{from:'hospital_psych_room',energy:100});
        if(handled){this.healNow();UI.toast('🌸 Hân AI: "Cậu vất vả rồi, kể cho Hân nghe hôm nay thế nào nhé!"');}
        this.close();
      };
      return;
    }

    /* --- D. NGÂN HÀNG TRUNG TÂM · VÍ XU HỌC VIỆN --- */
    if(this.kind=='bank'){
      if(window.HAN_ECON&&typeof window.HAN_ECON.renderBankModal==='function'){
        return window.HAN_ECON.renderBankModal(box,this);
      }
      const interest=st.savings>0?Math.max(10,Math.round(st.savings*.05)):0;
      h='<h3><span>🏦 NGÂN HÀNG TRUNG TÂM · VÍ XU HỌC VIỆN</span><button id="cvX">✕ Đóng</button></h3>'+
        '<div class="card"><b>🪙 SỐ DƯ VÍ XU: '+st.xu+' Xu</b> · <b>🔐 Tiết kiệm: '+st.savings+' Xu</b></div>';
      const convSt=WALLET.status('bank_conv',120,2),intSt=WALLET.status('bank_int',180,3);
      h+='<div class="card" style="display:flex;justify-content:space-between;align-items:center;gap:8px">'+
         '<div><b>📚 Quy đổi Điểm Học tập / Gương mẫu → Xu</b><br>Đổi điểm tích lũy thành <b>+150 Xu</b>.<br><small>'+convSt+'</small></div>'+
         '<button id="bkConv" class="on">Đổi +150 Xu</button></div>';
      h+='<div class="card"><b>🔐 Két sắt Tiết kiệm VIP (Lãi định kỳ +5%)</b><br><small>'+intSt+'</small>'+
         '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px">'+
         '<button id="bkDep">Gửi +200 Xu</button><button id="bkWdr">Rút tất cả</button>'+
         '<button id="bkInt" class="'+(st.savings>0?'on':'')+'" '+(st.savings>0?'':'disabled')+'>Nhận lãi (+'+interest+' Xu)</button></div></div>';
      h+='<div class="card"><b>🧾 Lịch sử Thu / Chi gần đây</b><div class="txlist">'+
         st.txLog.map(x=>'<div>• '+x.t+': <b>'+x.d+'</b></div>').join('')+'</div></div>';
      box.innerHTML=h;
      $('#cvX').onclick=()=>this.close();
      $('#bkConv').onclick=()=>{if(!WALLET.useQuota('bank_conv',120,2,'Quy đổi Xu Ngân hàng'))return;WALLET.add(150,'Quy đổi điểm Học tập & Gương mẫu',{buildingId:'bank'});ITM.snd(780,.12,'triangle',.08);UI.toast('🪙 Đã quy đổi +150 Xu Học Viện!');this.render()};
      $('#bkDep').onclick=()=>{if(!WALLET.spend(200,'Gửi tiết kiệm Ngân hàng',{buildingId:'bank'}))return;st.savings+=200;st.lastInt=Date.now();saveC();this.render()};
      $('#bkWdr').onclick=()=>{if(st.savings<=0)return UI.toast('Chưa có Xu trong két tiết kiệm!');const a=st.savings;st.savings=0;WALLET.add(a,'Rút tiết kiệm Ngân hàng',{buildingId:'bank',taxable:false});this.render()};
      $('#bkInt').onclick=()=>{if(st.savings<=0)return;if(!WALLET.useQuota('bank_int',180,3,'Nhận lãi tiết kiệm'))return;st.lastInt=Date.now();WALLET.add(interest,'Lãi suất tiết kiệm định kỳ',{buildingId:'bank'});ITM.burst(8,'★','#f5d86a');UI.toast('💰 Đã nhận +'+interest+' Xu lãi tiết kiệm!');this.render()};
      return;
    }

    /* --- E. TRẠM XĂNG / SẠC EV & GARA ĐỘ XE --- */
    if(this.kind=='garage'){
      const sp=window.HAN_DRIVE&&window.HAN_DRIVE.spec?window.HAN_DRIVE.spec():{n:'Xe của bạn',k:'super'};
      const isEv=sp.id=='vf3'||sp.id=='cyber';
      h='<h3><span>⛽ TRẠM XĂNG · SẠC EV & GARA ĐỘ XE</span><button id="cvX">✕ Đóng</button></h3>';
      h+='<div class="card" style="display:flex;justify-content:space-between;align-items:center;gap:8px">'+
         '<div><b>'+(isEv?'⚡ Sạc đầy Pin EV ('+sp.n+')':'⛽ Đổ đầy bình Xăng ('+sp.n+')')+'</b><br>'+
         'Mức hiện tại: <b>'+Math.round(st.tune.fuel)+'%</b> · Giá chuẩn Mục 10.8: <b>20 Xu</b></div>'+
         '<button id="gFuel" class="on">'+(isEv?'⚡ Sạc 100% (20 Xu)':'⛽ Đổ đầy (20 Xu)')+'</button></div>';
      h+='<div class="card" style="display:flex;justify-content:space-between;align-items:center;gap:8px">'+
         '<div><b>🫧 Rửa xe bọt tuyết bóng loáng ('+sp.n+')</b><br>Xịt bọt tuyết khử bụi & đánh bóng thân xe · Giá: <b>20 Xu</b></div>'+
         '<button id="gWash" class="on">🫧 Rửa xe (20 Xu)</button></div>';
      h+='<div class="card"><b>🎨 Đổi màu sơn xe (8 màu hot · miễn phí thử ngay)</b><div class="swatches">'+
         PAINTS.map(p=>'<div class="sw'+(st.tune.color==p.c?' on':'')+'" title="'+p.n+'" data-col="'+p.c+'" style="background:'+(p.c||'linear-gradient(135deg,#888,#eee)')+'"></div>').join('')+
         '</div><small>Đang chọn: <b>'+(PAINTS.find(p=>p.c==st.tune.color)||{n:'Màu gốc'}).n+'</b></small></div>';
      h+='<div class="card" style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">'+
         '<div><b>🪪 Gắn Biển số tùy chỉnh</b> (hiện ngay trên HUD xe)</div>'+
         '<div style="display:flex;gap:6px"><input id="gPlate" class="plate-in" maxlength="12" value="'+st.tune.plate+'"><button id="gPlateOk" class="on">Lưu biển số</button></div></div>';
      h+='<div class="card"><b>🌈 Đèn gầm Neon chạy đêm</b> '+
         '<button id="gNeon" class="'+(st.tune.neon?'on':'')+'" style="margin-left:8px">'+(st.tune.neon?'💡 ĐANG BẬT':'TẮT')+'</button>'+
         '<div class="swatches" style="margin-top:8px">'+
         NEONS.map(c=>'<div class="sw'+(st.tune.neonCol==c?' on':'')+'" data-nc="'+c+'" style="background:'+c+'"></div>').join('')+'</div></div>';
      box.innerHTML=h;
      $('#cvX').onclick=()=>this.close();
      $('#gPlate').onkeydown=$('#gPlate').onkeyup=e=>e.stopPropagation();
      $('#gFuel').onclick=()=>{
        if(!WALLET.spend(20,isEv?'Sạc đầy pin EV':'Đổ đầy xăng',{buildingId:'garage'}))return;
        WALLET.setFuel(100);
        ITM.snd(680,.14,'sine',.08);UI.toast(isEv?'⚡ Đã sạc đầy 100% pin! (-20 Xu)':'⛽ Đã đổ đầy 100% bình xăng! (-20 Xu)');this.render();
      };
      $('#gWash').onclick=()=>{
        if(!WALLET.spend(20,'Rửa xe bọt tuyết tại Gara',{buildingId:'garage'}))return;
        ITM.snd(420,.14,'sine',.08);setTimeout(()=>ITM.snd(580,.18,'sine',.07),120);
        ITM.burst(12,'🫧','#7dd3fc');UI.toast('🫧 Đã xịt bọt tuyết & rửa xe bóng loáng như mới! (-20 Xu)');this.render();
      };
      box.querySelectorAll('[data-col]').forEach(el=>el.onclick=()=>{
        st.tune.color=el.dataset.col;applyVehiclePaint();saveC();
        ITM.snd(580,.08,'triangle',.07);UI.toast('🎨 Đã sơn xe màu '+(PAINTS.find(p=>p.c==st.tune.color)||{n:'Gốc'}).n+'!');this.render();
      });
      $('#gPlateOk').onclick=()=>{
        const val=($('#gPlate').value||'').trim().toUpperCase().slice(0,12)||'43A-999.99';
        st.tune.plate=val;saveC();syncHudStat();if(window.HAN_DRIVE)window.HAN_DRIVE.syncSpd();
        ITM.snd(740,.1,'triangle',.08);UI.toast('🪪 Đã gắn biển số: '+val);
      };
      $('#gNeon').onclick=()=>{st.tune.neon=st.tune.neon?0:1;saveC();UI.toast(st.tune.neon?'🌈 Đã BẬT Đèn gầm Neon!':'🌈 Đã TẮT Đèn gầm Neon');this.render()};
      box.querySelectorAll('[data-nc]').forEach(el=>el.onclick=()=>{st.tune.neonCol=el.dataset.nc;st.tune.neon=1;saveC();this.render()});
      return;
    }

    /* --- 1. TRẠM CỨU HỎA 114 --- */
    if(this.kind=='fire'){
      h='<h3><span>🚒 TRẠM CỨU HỎA THÀNH PHỐ · 114</span><button id="cvX">✕ Đóng</button></h3>'+
        '<div class="card"><b>🚨 Thử còi hú & đèn ưu tiên xe cứu hỏa</b><br>Kích hoạt tiếng còi 114 đặc trưng ngay tại sân trạm. '+
        '<button id="fSiren" style="margin-top:6px">🔊 Bật còi hú 114</button></div>'+
        '<div class="card"><b>🔥 Nhiệm vụ Mini: Dập đám cháy (+120 Xu Học Viện)</b><br>Đã hoàn thành: <b>'+st.fireDone+' lần</b>.<br>'+
        '<button id="fMiss" class="on" style="margin-top:6px">'+(fireMission?'🔥 Đang có đám cháy ngoài đường!':'🚒 Nhận nhiệm vụ dập lửa')+'</button></div>';
      box.innerHTML=h;
      $('#cvX').onclick=()=>this.close();
      $('#fSiren').onclick=()=>{
        [720,980,720,980].forEach((f,i)=>setTimeout(()=>ITM.snd(f,.18,'sawtooth',.06),i*190));
        UI.toast('🚨 Wiu~ Wiu~ Xe cứu hỏa 114 sẵn sàng xuất phát!');
      };
      $('#fMiss').onclick=()=>this.startFireMission();
      return;
    }

    /* --- 3. RẠP CHIẾU PHIM VEN SÔNG --- */
    if(this.kind=='cinema'){
      h='<h3><span>🎬 RẠP CHIẾU PHIM VEN SÔNG · CINEMA</span><button id="cvX">✕ Đóng</button></h3>'+
        '<div class="card">Ví hiện có: <b>'+st.xu+' Xu</b> · Chọn mua đồ ăn vặt cầm tay ngay trước rạp:</div>'+
        '<div class="card" style="display:flex;justify-content:space-between;align-items:center">'+
        '<div><b>🍿 Bắp rang bơ nóng hổi</b> · 25 Xu</div><button id="cPop" class="on">Mua & Cầm tay</button></div>'+
        '<div class="card" style="display:flex;justify-content:space-between;align-items:center">'+
        '<div><b>🥤 Soda chanh bạc hà</b> · 20 Xu</div><button id="cSoda" class="on">Mua & Cầm tay</button></div>';
      box.innerHTML=h;
      $('#cvX').onclick=()=>this.close();
      $('#cPop').onclick=()=>{if(ITM.held)return UI.toast('Tay đang cầm đồ — bấm [Q] bỏ trước khi mua!');if(!WALLET.spend(25,'Mua Bắp rang bơ tại Rạp Phim'))return;ITM.give('popcorn');this.close()};
      $('#cSoda').onclick=()=>{if(ITM.held)return UI.toast('Tay đang cầm đồ — bấm [Q] bỏ trước khi mua!');if(!WALLET.spend(20,'Mua Soda tại Rạp Phim'))return;ITM.give('soda');this.close()};
      return;
    }

    /* --- 4. MINI-GAME SÂN BÓNG RỔ VEN BIỂN --- */
    if(this.kind=='bball'){
      bballAnim=1;
      h='<h3><span>🏀 MINI-GAME NÉM BÓNG RỔ VEN BIỂN</span><button id="cvX">✕ Đóng</button></h3>'+
        '<div class="card">Canh thanh vàng rơi đúng vào <b>vùng màu xanh lá ở giữa</b> rồi bấm <b>NÉM BÓNG!</b><br>'+
        'Mỗi quả vào rổ thưởng ngay <b>+50 Xu Học Viện</b> · Kỷ lục chuỗi: <b>'+st.bballBest+'</b> · Chuỗi hiện tại: <b id="bbSc">'+bballScore+'</b>'+
        '<div class="bbbar"><div class="bbzone"></div><div class="bbcur" id="bbCur"></div></div>'+
        '<button id="bbShoot" class="on" style="width:100%;padding:8px;font-size:13px">🏀 NÉM BÓNG! [Space]</button></div>';
      box.innerHTML=h;
      $('#cvX').onclick=()=>this.close();
      $('#bbShoot').onclick=()=>{
        if(bballPos>=40&&bballPos<=60){
          bballScore++;if(bballScore>st.bballBest)st.bballBest=bballScore;
          if(window.HAN_DAILY)window.HAN_DAILY.complete('bball');
          saveC();
          ITM.snd(880,.14,'triangle',.09);ITM.burst(10,'🏀','#f97316');
          const q=WALLET.check('bball_rew',8,10,'Thưởng Ném bóng rổ');
          if(q.ok){WALLET.mark('bball_rew');WALLET.add(50,'Ném bóng rổ vào rổ (chuỗi '+bballScore+')');UI.toast('🏀 SWISH! Vào rổ cực đẹp · +50 Xu! ('+WALLET.status('bball_rew',8,10)+')')}
          else UI.toast('🏀 SWISH! Vào rổ (chỉ tính kỷ lục · '+q.msg.replace('⏳ ','')+')');
        }else{
          bballScore=0;ITM.snd(210,.15,'sawtooth',.06);UI.toast('😅 Hụt rổ rồi, thử canh lại vùng xanh nhé!');
        }
        const s=$('#bbSc');if(s)s.textContent=bballScore;
      };
      return;
    }

    /* --- 5. SIÊU THỊ MINI 24/7 (GIÁ CHUẨN MỤC 10.8: 5–15 XU) --- */
    if(this.kind=='minimart'){
      const goods=[
        ['icecream','🍦 Que kem ốc quế',5],['soda','🥤 Soda chanh bạc hà',8],['boba','🧋 Trà sữa trân châu',10],
        ['sandwich','🥪 Bánh mì kẹp',12],['flower','💐 Bó hoa dại',12],['cup_noodle','🍜 Mì ly nóng ca đêm',15],
        ['lantern','🏮 Đèn lồng giấy',15],['firefly_jar','✨ Hũ đom đóm',15]
      ];
      h='<h3><span>🏪 SIÊU THỊ MINI 24/7 VEN BIỂN</span><button id="cvX">✕ Đóng</button></h3>'+
        '<div class="card">Ví hiện có: <b>'+st.xu+' Xu</b> · Mở cửa 24/7 (Giá tiêu dùng Mục 10.8: <b>5–15 Xu</b>):</div><div class="grid2">';
      goods.forEach(([id,nm,pr])=>{
        h+='<div class="card" style="display:flex;justify-content:space-between;align-items:center;padding:6px 10px;margin-bottom:0">'+
           '<span><b>'+nm+'</b><br>'+pr+' Xu</span><button data-buy="'+id+'" data-pr="'+pr+'" class="on">Mua</button></div>';
      });
      h+='</div>';
      box.innerHTML=h;
      $('#cvX').onclick=()=>this.close();
      box.querySelectorAll('[data-buy]').forEach(b=>b.onclick=()=>{
        const pr=+b.dataset.pr;
        if(ITM.held)return UI.toast('Tay đang cầm đồ — bấm [Q] bỏ trước khi mua!');
        const id=b.dataset.buy;
        if(!WALLET.spend(pr,'Mua '+CI(id).n+' tại Siêu thị Mini 24/7',{buildingId:'minimart'}))return;
        ITM.give(id);
        if(['boba','cup_noodle','icecream','sandwich','soda'].includes(id)){
          st.energy=Math.min(100,st.energy+25);saveC();syncHudStat();
          UI.toast('⚡ Đã mua '+CI(id).n+' (-'+pr+' Xu · +25% Năng lượng)!');
        }
        this.close();
      });
    }
  }
};
window.HAN_CIVIC=CIVIC;

/* ===== HOOKS ENGINE: CỬA 5 TÒA NHÀ + PHÒNG TẠM GIỮ 15S + ĐÈN NHÁY & NEON UNDERGLOW (STRICT CULLING) ===== */
const _ldC=ENGINE.load;
ENGINE.load=function(id,...a){
  // Nội thất Rạp Phim khai báo ở module khác: đồng bộ cửa thoát theo vị trí mới trước khi tải
  if(id=='cinema'&&MAPS.cinema&&MAPS.cinema.door){
    const c=CIVIC_BUILDINGS.find(b=>b.id=='cinema');
    MAPS.cinema.door.forEach(d=>{if(d[4]=='city'){d[5]=c.sp[0];d[6]=c.sp[1]}});
  }
  _ldC.call(this,id,...a);
  if(id=='city'){
    CIVIC_BUILDINGS.forEach(b=>{
      if(!b.map)return;
      this.m.doors.push({x:(b.tx+.5)*T-14,y:(b.ty+1)*T-10,w:28,h:24,to:b.map,sx:MAPS[b.map].sp[0],sy:MAPS[b.map].sp[1]-.5,l:b.s});
    });
  }
  if(id=='city'){
    this.m.objs.filter(o=>o.k==='bball_court'||o.k==='cinema_hq').forEach(o=>{ // soát 2 công trình vừa dời
      const r=o.k==='cinema_hq'?[o.x-94,o.y-103,o.x+94,o.y]:[o.x-98,o.y-92,o.x+98,o.y+16]; // khuôn viên px
      const own=c=>o.k==='cinema_hq'&&c[3]===o.y-4&&(c[0]===o.x-88||c[0]===o.x+14); // va chạm của chính rạp
      if(this.m.sol.some(c=>!own(c)&&c[0]<r[2]&&c[2]>r[0]&&c[1]<r[3]&&c[3]>r[1]))console.warn('[06] Còn đè m.sol:',o.k,o.x/T,o.y/T); // báo nếu còn đè
    });
  }
  applyVehiclePaint();
  syncHudStat();
};

// Cho phép bấm [E] mở Trạm Xăng & Độ xe ngay cả khi ĐANG LÁI XE đậu trên ô tune_pad!
const _useC=ENGINE.use;
ENGINE.use=function(){
  if(window.HAN_DRIVE&&window.HAN_DRIVE.inCar&&this.m&&this.m.id=='city'){
    const v=window.HAN_DRIVE.v;
    if(v&&Math.hypot(v.x-(32.5+.5)*T,v.y-(74.8+1)*T)<74)return CIVIC.openUI('garage',0);
  }
  const t=this.tg();
  if(t&&t.t=='act'&&KIND[t.o.k]){
    const ac=KIND[t.o.k].act;
    if(ac=='open_admin')return CIVIC.openUI('admin',0);
    if(ac=='open_admin_law')return CIVIC.openUI('admin',1);
    if(ac=='open_police')return CIVIC.openUI('police',0);
    if(ac=='open_police_posts')return CIVIC.openUI('police',1);
    if(ac=='open_hospital')return CIVIC.openUI('hospital',0);
    if(ac=='heal_now')return CIVIC.healNow();
    if(ac=='open_psych')return CIVIC.openUI('psych',0);
    if(ac=='open_bank')return CIVIC.openUI('bank',0);
    if(ac=='open_bank_save')return CIVIC.openUI('bank',0);
    if(ac=='open_garage')return CIVIC.openUI('garage',0);
    if(ac=='open_fire')return CIVIC.openUI('fire',0);
    if(ac=='extinguish_fire')return CIVIC.extinguishFire(t.o);
    if(ac=='open_marina')return CIVIC.togglePhoto();
    if(ac=='open_cinema')return CIVIC.openUI('cinema',0);
    if(ac=='open_bball')return CIVIC.openUI('bball',0);
    if(ac=='open_minimart')return CIVIC.openUI('minimart',0);
    if(ac=='cell_info'){
      const rem=CIVIC.teaLeft();
      if(rem>0){
        if(WALLET.has(50)&&WALLET.spend(50,'Bảo lãnh ra khỏi phòng tạm giữ CSGT',{buildingId:'police'})){
          st.teaUntil=0;if(window.HAN_CSGT){window.HAN_CSGT.fines=0;window.HAN_CSGT.score=Math.max(85,window.HAN_CSGT.score)}
          const tb=$('#teaBox');if(tb)tb.style.display='none';
          UI.toast('🔓 Đã nộp 50 Xu bảo lãnh! Cửa phòng tạm giữ đã mở ngay lập tức.');
        }else UI.toast('🔒 Đang tạm giữ uống trà — còn '+rem+' giây nữa cửa tự mở!');
      }else UI.toast('🚪 Cửa phòng tạm giữ đang mở rộng — đi thẳng xuống dưới để ra ngoài!');
      return;
    }
  }
  return _useC.call(this);
};

// Khóa cửa phòng tạm giữ trong 15 giây
const _hitC=ENGINE.hit;
ENGINE.hit=function(x,y){
  if(_hitC.call(this,x,y))return 1;
  if(this.m&&this.m.id=='police'&&CIVIC.teaLeft()>0){
    if(x+6>20*T&&x-6<22*T&&y>9.2*T&&y-5<10.7*T)return 1;
  }
  return 0;
};

// Cập nhật đếm ngược 15s uống trà, Năng lượng, Xăng/Pin, Bằng lái & thanh mini-game Bóng rổ
let teaWasOn=0,licWarnCd=0,hudTick=0,fuelSaveT=0;
const _updC=ENGINE.update;
ENGINE.update=function(dt){
  _updC.call(this,dt);
  if(licWarnCd>0)licWarnCd-=dt;
  // Mini-game bóng rổ animation
  if(bballAnim&&CIVIC.open&&CIVIC.kind=='bball'){
    bballPos+=bballDir*dt*115;
    if(bballPos>=96){bballPos=96;bballDir=-1}else if(bballPos<=0){bballPos=0;bballDir=1}
    const cur=$('#bbCur');if(cur)cur.style.left=bballPos+'%';
  }
  // Giảm nhẹ Năng lượng khi đi khuya (night) và giảm nhẹ xăng/pin khi lái xe
  if(this.m&&this.m.d.out&&LIGHTING.eff()=='night'&&this.p.mv){
    st.energy=Math.max(10,st.energy-dt*.35);
  }
  // Đi bộ ngoài trời khi mưa sẽ hao năng lượng nhẹ; cầm Ô che mưa thì được bảo vệ.
  const hasUmbrella=!!(ITM.held&&ITM.held.itemId=='umbrella_hand');
  if(this.m&&this.m.d.out&&WX.k=='rain'&&this.p.mv&&!hasUmbrella&&!(window.HAN_DRIVE&&window.HAN_DRIVE.inCar)){
    st.energy=Math.max(10,st.energy-dt*.45);
  }
  // Xăng/Pin giảm khi xe đang chạy; về 0 thì DRV giới hạn tốc độ còn 30%.
  if(window.HAN_DRIVE&&window.HAN_DRIVE.inCar&&window.HAN_DRIVE.v&&Math.abs(window.HAN_DRIVE.v.spd)>20&&st.tune.fuel>0){
    const beforeFuel=st.tune.fuel;st.tune.fuel=Math.max(0,st.tune.fuel-dt*.18);fuelSaveT+=dt;
    if(fuelSaveT>=5||st.tune.fuel<=0){saveC();fuelSaveT=0}
    if(beforeFuel>0&&st.tune.fuel<=0)UI.toast('🪫 Đã hết Xăng/Pin! Xe chỉ còn chạy ở 30% tốc độ — hãy ghé Trạm Xăng / Sạc EV.');
  }
  if((hudTick+=dt)>1.2){hudTick=0;syncHudStat()}

  // Đồng hồ đếm ngược 15 giây uống trà
  const rem=CIVIC.teaLeft(),tb=$('#teaBox');
  if(rem>0){
    teaWasOn=1;
    if(tb){tb.style.display='block';tb.innerHTML='☕ <b>PHÒNG TẠM GIỮ "UỐNG TRÀ" CSGT</b> · Còn <b>'+rem+' giây</b><br><small>Lại bàn trà bấm [E] thưởng trà trong lúc chờ hết giờ nhé!</small>'}
  }else if(teaWasOn){
    teaWasOn=0;
    if(tb)tb.style.display='none';
    if(window.HAN_CSGT){window.HAN_CSGT.fines=0;window.HAN_CSGT.score=Math.max(80,window.HAN_CSGT.score)}
    ITM.snd(660,.16,'triangle',.08);
    UI.toast('🔓 Đã hết 15 giây uống trà! Cửa phòng tạm giữ đã mở.');
  }

  // Kiểm tra Bằng lái A2/B2 khi chạy ngang chốt CSGT
  if(licWarnCd<=0&&window.HAN_DRIVE&&window.HAN_DRIVE.inCar&&this.m&&this.m.id=='city'&&window.HAN_CSGT){
    const v=window.HAN_DRIVE.v,sp=window.HAN_DRIVE.spec();
    if(v&&sp&&Math.abs(v.spd)>24){
      const near=window.HAN_CSGT.nearEnforcement(v.x/T,v.y/T);
      if(near){
        const bike=(sp.k=='scooter'||sp.k=='pkl');
        if(bike&&!st.licA2){licWarnCd=28;window.HAN_CSGT.cite('Chưa có Bằng lái A2 ('+sp.n+') — làm tại Trung tâm Hành chính!',10)}
        else if(!bike&&!st.licB2){licWarnCd=28;window.HAN_CSGT.cite('Chưa có Bằng lái B2/S ('+sp.n+') — làm tại Trung tâm Hành chính!',10)}
      }
    }
  }
};

// Hiển thị Biển số tùy chỉnh & mức Xăng/Pin ngay trên HUD xe (#spd)
if(window.HAN_DRIVE){
  const _syncSpd=window.HAN_DRIVE.syncSpd.bind(window.HAN_DRIVE);
  window.HAN_DRIVE.syncSpd=function(road){
    _syncSpd(road);
    if(this.inCar&&this.v){
      const sp=this.spec(),isEv=sp&&(sp.id=='vf3'||sp.id=='cyber');
      $('#spdn').textContent=sp.n+' ['+st.tune.plate+'] · '+(isEv?'⚡':'⛽')+Math.round(st.tune.fuel)+'%';
      if(st.tune.fuel<=0){$('#spds').textContent='🪫 Hết '+(isEv?'Pin':'Xăng')+' · giới hạn 30% tốc độ';$('#spds').className='slow'}
    }
  };
  const _selV=window.HAN_DRIVE.select.bind(window.HAN_DRIVE);
  window.HAN_DRIVE.select=function(id){_selV(id);applyVehiclePaint()};
}

// Hiệu ứng Đèn gầm Neon, Đèn nháy xe cảnh sát/cứu thương/cứu hỏa & Chữ thập đỏ Bệnh viện — STRICT VIEWPORT CULLING!
const _fxC=ITM.drawFx;
ITM.drawFx=function(g){
  _fxC.call(this,g);
  const m=ENGINE.m;if(!m)return;
  const cx=ENGINE.cam.x|0,cy=ENGINE.cam.y|0,t=ENGINE.t,mode=LIGHTING.eff();
  const inView=(x,y,r)=>x+r>cx&&x-r<cx+VW&&y+r>cy&&y-r<cy+VH;

  // 1. Đèn gầm Neon xe người chơi (nổi bật nhất khi chạy chiều/đêm, cắt ngoài viewport)
  if(st.tune.neon&&window.HAN_DRIVE&&window.HAN_DRIVE.v&&window.HAN_DRIVE.v.map==m.id){
    const v=window.HAN_DRIVE.v;
    if(inView(v.x,v.y,60)){
      g.save();g.globalCompositeOperation='lighter';
      g.globalAlpha=mode=='night'?.65:(mode=='sunset'?.42:.22);
      g.fillStyle=st.tune.neonCol||'#00f0ff';
      g.beginPath();g.ellipse(v.x,v.y-5,34,14,0,0,6.28);g.fill();
      g.restore();
    }
  }

  // 2. Đèn nháy xe CSGT đậu, Xe Cứu thương, Xe Cứu hỏa & Chữ thập đỏ Bệnh viện (Strict Viewport Culling)
  if(m.id=='city'){
    const red=(t*8|0)%2;
    g.save();g.globalCompositeOperation='lighter';
    const glowSpot=(x,y,r,col,al)=>{
      if(!inView(x,y,r))return;
      const gr=g.createRadialGradient(x,y,2,x,y,r);
      gr.addColorStop(0,col);gr.addColorStop(1,'rgba(0,0,0,0)');
      g.globalAlpha=al;g.fillStyle=gr;g.fillRect(x-r,y-r,r*2,r*2);
    };
    // 2 xe CSGT đậu trước Đồn
    glowSpot(38.7*T,28.7*T,26,red?'#ff3636':'#3b82f6',mode=='day'?.22:.48);
    glowSpot(43.3*T,28.7*T,26,red?'#3b82f6':'#ff3636',mode=='day'?.22:.48);
    // Chữ thập đỏ Bệnh viện & xe cứu thương ban đêm
    if(mode!='day'){
      glowSpot(31.0*T,2.5*T,34,'#ef4444',.55);
      const c=getBuildingPos('cinema'); // vị trí rạp hiện tại
      if(c)glowSpot(c.x,c.y-130,52,red?'#f472b6':'#38bdf8',.42); // neon rạp ở ngang bảng đèn
      glowSpot(28.0*T,39.5*T,68,'#fff3c4',.32); // Đèn rọi mặt tiền Tòa nhà Hành chính
    }
    // Đèn nháy xe cứu hỏa và xe cứu thương theo đúng object trên bản đồ
    m.objs.forEach(o=>{ // duyệt vật trên bản đồ
      if(o.k==='fire_truck')glowSpot(o.x+23,o.y-37,26,red?'#ff3636':'#fde047',mode=='day'?.18:.42); // đèn nóc xe cứu hỏa
      else if(o.k==='ambulance_parked'&&mode!='day')glowSpot(o.x+12,o.y-35,24,red?'#ff3636':'#7dd3fc',.42); // đèn nóc xe cứu thương
    });
    g.restore();g.globalAlpha=1;
  }
};

// Hook CSGT.cite: Vi phạm quá 3 lần (> 3) -> mời vào phòng tạm giữ uống trà 15 giây!
if(window.HAN_CSGT){
  const _cite=window.HAN_CSGT.cite.bind(window.HAN_CSGT);
  window.HAN_CSGT.cite=function(reason,penalty){
    const prev=this.fines;
    _cite(reason,penalty);
    if(this.fines>prev&&this.fines>3&&CIVIC.teaLeft()<=0){
      setTimeout(()=>CIVIC.sendToTeaRoom(),1000);
    }
  };
}

// Nút Chụp ảnh & Thoát chế độ Check-in Bến Du Thuyền
$('#photoExit').onclick=()=>CIVIC.togglePhoto(0);
$('#photoSnap').onclick=()=>{
  ITM.fl=.95;ITM.snd(1800,.04,'square',.08);setTimeout(()=>ITM.snd(900,.05,'square',.06),60);
  UI.toast('📸 Tách! Đã chụp ảnh Check-in siêu đẹp tại Bến Du Thuyền!');
};
addEventListener('keydown',e=>{
  if(e.key=='Escape'){if(CIVIC.open)CIVIC.close();if(CIVIC.photoMode)CIVIC.togglePhoto(0)}
  if(e.key==' '&&CIVIC.open&&CIVIC.kind=='bball'){e.preventDefault();const b=$('#bbShoot');if(b)b.click()}
});
syncHudStat();
})();