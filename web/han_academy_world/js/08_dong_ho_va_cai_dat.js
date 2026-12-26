'use strict';
/* ===== ĐỒNG HỒ TRONG GAME (1s = 1p) & CƯ DÂN SỐNG CÓ LỊCH TRÌNH THỰC TẾ ===== */
(()=>{
const CLK_KEY='han_clock_v1';
const DAYS=['Thứ 2','Thứ 3','Thứ 4','Thứ 5','Thứ 6','Thứ 7','CN'];
const DAYS_S=['T2','T3','T4','T5','T6','T7','CN'];
const SPEEDS=[1,5,20,60];

const CLK={
  min:410, // Mặc định 06:50 Thứ 2 để vừa vào thấy cư dân ra khỏi nhà đi làm/đi học
  day:0,   // 0=Thứ 2 .. 5=Thứ 7, 6=CN
  speed:1,
  _saveT:0,
  _uiT:0,
  load(){
    try{
      const s=JSON.parse(localStorage.getItem(CLK_KEY)||'null');
      if(s&&typeof s.min=='number'){
        this.min=((s.min%1440)+1440)%1440;
        this.day=((s.day|0)%7+7)%7;
        this.speed=SPEEDS.includes(s.speed)?s.speed:1;
      }
    }catch(e){}
  },
  save(){
    try{localStorage.setItem(CLK_KEY,JSON.stringify({min:+this.min.toFixed(2),day:this.day,speed:this.speed}))}catch(e){}
  },
  hour(){return this.min/60},
  isWeekend(){return this.day>=5},
  hhmm(){
    const m=Math.floor(this.min)%1440,hh=Math.floor(m/60),mm=m%60;
    return String(hh).padStart(2,'0')+':'+String(mm).padStart(2,'0');
  },
  period(){
    const h=this.hour();
    if(h<5.5)return'đêm khuya';
    if(h<11)return'buổi sáng';
    if(h<13.5)return'buổi trưa';
    if(h<17.5)return'buổi chiều';
    if(h<21.5)return'buổi tối';
    return'đêm muộn';
  },
  syncUI(){
    const p=$('#clkPill'),sp=$('#clkSpd');
    if(p)p.textContent=(this.hour()<5.5||this.hour()>=19?'🌙 ':'☀️ ')+DAYS_S[this.day]+' '+this.hhmm();
    if(sp){sp.textContent='⏩ '+this.speed+'×';sp.classList.toggle('on',this.speed>1)}
  },
  advance(mins){
    this.min+=mins;
    while(this.min>=1440){this.min-=1440;this.day=(this.day+1)%7}
    while(this.min<0){this.min+=1440;this.day=(this.day+6)%7}
  },
  step(dt){
    // 1 giây thật = 1 phút game * speed
    const dMin=dt*this.speed;
    this.advance(dMin);
    if((this._uiT+=dt)>=.25){this._uiT=0;this.syncUI()}
    if((this._saveT+=dt)>=3.5){this._saveT=0;this.save()}
    return dMin;
  },
  cycleSpeed(){
    const i=(SPEEDS.indexOf(this.speed)+1)%SPEEDS.length;
    this.speed=SPEEDS[i];
    this.syncUI();this.save();
    UI.toast('⏩ Tốc độ đồng hồ: '+this.speed+'× ('+this.speed+' phút game / giây thật)');
  },
  nextDay(){
    this.day=(this.day+1)%7;
    this.syncUI();this.save();
    LIFE.onJump(2);
    UI.toast('📅 Đã chuyển sang '+DAYS[this.day]+(this.isWeekend()?' (Cuối tuần · Nghỉ làm)':' (Ngày thường)'));
  },
  jumpMinutes(m){
    const stepM=1; // mô phỏng từng phút để người dân đi theo đúng vỉa hè/cầu, không nhảy cóc giữa đường
    for(let i=0;i<m;i++){this.advance(stepM);LIFE.tick(stepM)}
    this.syncUI();this.save();
    LIFE.syncCurrentMap();
    UI.toast('🕒 Đã tua tới '+DAYS[this.day]+' · '+this.hhmm());
  }
};
CLK.load();
window.HAN_CLOCK=CLK;
addEventListener('pagehide',()=>CLK.save());

/* --- 1. ĐỒ THỊ ĐI BỘ: VỈA HÈ + VẠCH NGÃ TƯ + 4 CÂY CẦU + CẦU GỖ --- */
const NAV={
  nodes:[],adj:[],ready:false,cache:{},
  addN(x,y,tg){const id=this.nodes.length;this.nodes.push({x,y,tg});this.adj.push([]);return id},
  addE(a,b,mult){
    if(a==b)return;
    const d=Math.hypot(this.nodes[a].x-this.nodes[b].x,this.nodes[a].y-this.nodes[b].y)*(mult||1);
    this.adj[a].push([b,d]);this.adj[b].push([a,d]);
  },
  build(){
    if(this.ready)return;this.ready=true;
    const N=this;
    // 1. Sinh chuỗi nút vỉa hè 2 bên cho toàn bộ 15 tuyến đường cong/thẳng trong GEO.ROADS
    GEO.ROADS.forEach((rd,ri)=>{
      const off=rd.w/2+.42;
      rd.seg.forEach((seg,si)=>{
        let len=0,px0=0,py0=0;
        for(let k=0;k<=16;k++){
          const q=GEO.sampleSeg(seg,k/16);
          if(k)len+=Math.hypot(q.x-px0,q.y-py0);
          px0=q.x;py0=q.y;
        }
        const steps=Math.max(4,Math.round(len/3.2));
        for(const side of[-1,1]){
          let prev=-1;
          for(let k=0;k<=steps;k++){
            const q=GEO.sampleSeg(seg,k/steps);
            const wx=q.x-q.ty*side*off,wy=q.y+q.tx*side*off;
            if(wx<2||wx>117||wy<2||wy>94){prev=-1;continue}
            const id=N.addN(wx,wy,'sw');
            if(prev>=0)N.addE(prev,id,1);
            prev=id;
          }
        }
      });
    });
    // 2. Hành lang đi bộ 2 mép trên 4 cây cầu lớn bắc qua sông
    GEO.BRIDGES.forEach(b=>{
      for(const sgn of[-1,1]){
        const by=b.y+sgn*(b.h/2-.35);
        const n0=N.addN(b.x0-.5,by,'br'),n1=N.addN((b.x0+b.x1)/2,by,'br'),n2=N.addN(b.x1+.5,by,'br');
        N.addE(n0,n1,1);N.addE(n1,n2,1);
        [n0,n2].forEach(eid=>{
          const e=N.nodes[eid];
          N.nearestList(e.x,e.y,'sw',2,4.8).forEach(ci=>N.addE(eid,ci,1));
        });
      }
    });
    // 3. Cầu gỗ từ Bờ Tây sang Đảo Công viên Đom Đóm
    const wb=GEO.WOOD_BR;
    const w0=N.addN(wb.x0-1.5,wb.y,'wbr'),w1=N.addN(wb.x0+.5,wb.y,'wbr'),w2=N.addN(wb.x1+.5,wb.y,'wbr'),w3=N.addN(61.0,65.5,'park');
    N.addE(w0,w1,1);N.addE(w1,w2,1);N.addE(w2,w3,1);
    N.nearestList(N.nodes[w0].x,N.nodes[w0].y,'sw',2,4.8).forEach(ci=>N.addE(w0,ci,1));
    // 4. Nối vạch qua đường ngựa vằn CHỈ tại 29 ngã ba/ngã tư (GEO.INTERS)
    GEO.INTERS.forEach(it=>{
      const near=[];
      for(let i=0;i<N.nodes.length;i++){
        const nd=N.nodes[i];
        if(nd.tg=='sw'&&Math.hypot(nd.x-it.x,nd.y-it.y)<=3.7)near.push(i);
      }
      for(let i=0;i<near.length;i++)for(let j=i+1;j<near.length;j++){
        const u=near[i],v=near[j];
        if(Math.hypot(N.nodes[u].x-N.nodes[v].x,N.nodes[u].y-N.nodes[v].y)<=5.5)N.addE(u,v,1.18);
      }
    });
  },
  nearestList(x,y,tg,k,maxD){
    const arr=[];
    for(let i=0;i<this.nodes.length;i++){
      const nd=this.nodes[i];
      if(tg&&nd.tg!=tg)continue;
      const d=Math.hypot(nd.x-x,nd.y-y);
      if(d<=maxD)arr.push([d,i]);
    }
    arr.sort((a,b)=>a[0]-b[0]);
    return arr.slice(0,k).map(z=>z[1]);
  },
  nearest(x,y){
    let bi=0,bd=1e9;
    for(let i=0;i<this.nodes.length;i++){
      const d=Math.hypot(this.nodes[i].x-x,this.nodes[i].y-y);
      if(d<bd){bd=d;bi=i}
    }
    return bi;
  },
  findPath(x0,y0,x1,y1){
    this.build();
    const s=this.nearest(x0,y0),t=this.nearest(x1,y1);
    const ck=s+'_'+t;
    let mid=this.cache[ck];
    if(!mid){
      const n=this.nodes.length,dist=new Float32Array(n).fill(1e9),prev=new Int32Array(n).fill(-1),vis=new Uint8Array(n);
      dist[s]=0;
      const pq=[[0,s]];
      while(pq.length){
        let bi=0;for(let i=1;i<pq.length;i++)if(pq[i][0]<pq[bi][0])bi=i;
        const[d,u]=pq.splice(bi,1)[0];
        if(vis[u])continue;vis[u]=1;
        if(u==t)break;
        for(const[v,w]of this.adj[u]){
          const nd=d+w;
          if(nd<dist[v]){dist[v]=nd;prev[v]=u;pq.push([nd,v])}
        }
      }
      mid=[];
      if(prev[t]>=0||s==t){
        let u=t;while(u>=0){mid.push([this.nodes[u].x*T,this.nodes[u].y*T]);u=prev[u]}
        mid.reverse();
      }
      this.cache[ck]=mid;
    }
    const pts=[[x0*T,y0*T],...mid,[x1*T,y1*T]];
    // Loại bỏ điểm quá sát nhau (< 6px) để di chuyển mượt
    const out=[pts[0]];
    for(let i=1;i<pts.length;i++){
      const p=out[out.length-1];
      if(Math.hypot(pts[i][0]-p[0],pts[i][1]-p[1])>6)out.push(pts[i]);
    }
    return out;
  }
};

/* --- 2. TỌA ĐỘ CỬA VÀO & VỊ TRÍ ĐỨNG/NGỒI/XẾP HÀNG TRONG TỪNG TÒA NHÀ --- */
const PLACES={
  school:     {map:'school',     door:[16.5,8.6],  nm:'Trường Hân Academy',
    staff:  [[6.5,5.2,0,0],[14.2,6.4,0,0]],
    student:[[3.2,8.9,1,1],[8.2,8.9,1,1],[3.2,11.3,1,1],[8.2,11.3,1,1],[13.2,12.4,1,1],[23.6,8.4,1,1]],
    queue:  [[25.8,18.4,1,0],[27.2,18.4,1,0]],
    leisure:[[7.5,19.4,0,1],[23.5,13.0,0,1],[22.2,20.8,0,1]]},
  hospital:   {map:'hospital',   door:[30.5,8.6],  nm:'Bệnh viện Đa khoa',
    staff:  [[12.5,4.8,0,0],[9.8,5.8,0,0]],
    queue:  [[12.5,7.4,1,0],[12.5,8.6,1,0],[12.5,9.8,1,0]],
    leisure:[[18.8,11.2,0,0]]},
  police:     {map:'police',     door:[40.2,28.1], nm:'Đồn Công an · CSGT',
    staff:  [[7.5,5.0,0,0],[10.2,6.2,0,0]],
    queue:  [[7.5,7.8,1,0],[7.5,9.0,1,0]],
    leisure:[[5.5,16.8,0,1]]},
  market:     {map:'market',     door:[10.5,75.4], nm:'Chợ Truyền thống',
    staff:  [[5.5,5.2,0,0],[20.5,5.2,0,0]],
    queue:  [[5.5,8.2,1,0],[6.8,8.2,1,0],[20.5,8.2,1,0],[19.2,8.2,1,0],[5.5,14.8,1,0],[20.5,14.8,1,0],[12.5,9.5,0,0]],
    leisure:[[13.5,11.5,0,0],[12.0,14.0,0,0]]},
  minimart:   {map:'minimart',   door:[94.0,64.4], nm:'Siêu thị Mini 24/7',
    staff:  [[6.0,4.2,0,0]],
    queue:  [[6.0,7.0,1,0],[6.0,8.2,1,0],[7.4,7.0,1,0],[11.0,12.5,1,0],[16.5,12.5,1,0],[5.5,12.5,1,0]],
    leisure:[[14.0,7.5,0,0]]},
  bank:       {map:'bank',       door:[23.5,76.0], nm:'Ngân hàng Trung tâm',
    staff:  [[8.5,5.0,0,0]],
    queue:  [[8.5,8.2,1,0],[8.5,9.4,1,0],[8.5,10.6,1,0]],
    leisure:[[4.5,14.5,0,1]]},
  admin:      {map:'admin',      door:[27.5,42.8], nm:'Trung tâm Hành chính',
    staff:  [[12.5,5.0,0,0],[5.5,10.0,0,0]],
    queue:  [[12.5,8.2,1,0],[12.5,9.4,1,0]],
    leisure:[[5.5,16.5,0,1],[19.5,16.5,0,1]]},
  hr_office:  {map:'hr_office',  door:[40.0,8.6],  nm:'Công ty Nhân sự Hân Corp',
    staff:  [[12.5,4.8,0,0],[4.5,12.2,1,1]],
    queue:  [[12.5,8.0,1,0],[12.5,9.2,1,0]],
    leisure:[[5.5,16.0,0,1],[19.5,16.0,0,1]]},
  cafe:       {map:'cafe',       door:[26.5,61.8], nm:'Quán Café Ven Sông',
    staff:  [[9.0,5.2,0,0]],
    queue:  [[5.5,7.2,1,0],[7.0,7.2,1,0]],
    leisure:[[3.2,11.2,0,1],[5.8,11.2,0,1],[9.2,11.2,0,1],[11.8,11.2,0,1],[18.2,8.2,0,1],[20.8,8.2,0,1]]},
  hotel_lobby:{map:'hotel_lobby',door:[10.0,39.8], nm:'Khách sạn Hân Grand Hotel',
    staff:  [[13.0,5.0,0,0]],
    queue:  [[13.0,8.2,1,0],[13.0,9.4,1,0]],
    leisure:[[4.8,11.5,0,1],[21.2,11.5,0,1]]},
  cinema:     {map:'cinema',     door:[40.5,76.0], nm:'Rạp Chiếu Phim Cinema',
    staff:  [[6.5,17.0,0,0]],
    queue:  [[6.5,19.4,1,0],[21.5,19.4,1,0]],
    leisure:[[7.0,8.2,1,1],[8.5,8.2,1,1],[18.0,8.2,1,1],[19.5,8.2,1,1],[7.0,10.8,1,1],[18.0,10.8,1,1]]},
  billiards:  {map:'billiards',  door:[11.0,48.3], nm:'CLB Bi-a & Arcade',
    staff:  [[12.5,5.6,0,0]],
    queue:  [[12.5,7.0,1,0]],
    leisure:[[7.0,10.2,1,0],[18.0,10.2,1,0],[5.0,16.5,0,1],[20.0,16.5,0,1]]},
  lib:        {map:'lib',        door:[23.0,28.0], nm:'Thư viện Tri thức & Nhà sách',
    staff:  [[24.0,6.2,0,0]],
    queue:  [[15.0,10.0,1,0]],
    leisure:[[3.0,10.7,1,1],[6.6,12.4,1,1],[21.0,12.4,1,1],[26.8,11.7,1,1],[6.3,17.0,0,1],[10.2,19.4,0,1]]},
  lux:        {map:'lux',        door:[32.0,28.0], nm:'Đại lộ Luxury',
    staff:  [[12.0,5.0,0,0]],
    queue:  [[11.5,8.5,1,0]],
    leisure:[[5.5,10.0,0,1],[17.5,10.0,0,1]]},
  park:       {map:'city',       door:[61.0,65.5], nm:'Công viên Đom Đóm',
    leisure:[[57.0,67.0,0,1],[65.0,67.0,0,1],[61.0,73.0,0,1],[59.5,69.0,0,0],[62.5,69.0,0,0]]}
};

const homeDoorOf=pid=>{
  const pl=GEO.PLOTS.find(p=>p.id==pid);
  if(!pl)return[88.4,37.6];
  // Mép trước cổng nhà nối thẳng ra vỉa hè
  return[+(pl.x+.5).toFixed(2),+(pl.y+1.25).toFixed(2)];
};

/* --- 3. HỒ SƠ 16 CƯ DÂN SỐNG CÓ LỊCH (KHÔNG TRÙNG NHÀ TRỪ 2 GIA ĐÌNH) --- */
const PROFILES=[
  {id:'c01',n:'Cô Lan',       plotId:2,  fam:'Nhà số 02 (mẹ Minh)',     job:'Giáo viên',         role:'staff',       work:'school',      lunch:'market',   hobby:'cafe',      off:5,  hair:'#a84a3e',shirt:'#f4efe6',pants:'#1e3a8a'},
  {id:'c02',n:'Minh',         plotId:2,  fam:'Nhà số 02 (con Cô Lan)',  job:'Học sinh lớp 12',   role:'student',     work:'school',      lunch:'school',   hobby:'billiards', off:8,  hair:'#2b2030',shirt:'#3d526b',pants:'#5b4a52'},
  {id:'c03',n:'Thầy Khoa',    plotId:3,  fam:'',                        job:'Giáo viên Tin học', role:'staff',       work:'school',      lunch:'cafe',     hobby:'lib',       off:12, hair:'#8c5a3c',shirt:'#5a8f58',pants:'#2f4157'},
  {id:'c04',n:'Bác sĩ Hùng',  plotId:4,  fam:'Nhà số 04 (bố Vy)',       job:'Bác sĩ (Ca ngày)',  role:'shift_day',   work:'hospital',    lunch:'minimart', hobby:'market',    off:0,  hair:'#2b2030',shirt:'#f8fafc',pants:'#38bdf8'},
  {id:'c05',n:'Vy',           plotId:4,  fam:'Nhà số 04 (con BS Hùng)', job:'Học sinh lớp 12',   role:'student',     work:'school',      lunch:'school',   hobby:'park',      off:15, hair:'#d9a93a',shirt:'#7a5aa0',pants:'#5b4a52'},
  {id:'c06',n:'Y tá Thảo',    plotId:5,  fam:'',                        job:'Y tá (Ca đêm)',     role:'shift_night', work:'hospital',    lunch:'market',   hobby:'cafe',      off:10, hair:'#8c5a3c',shirt:'#bae6fd',pants:'#f8fafc'},
  {id:'c07',n:'Trung úy Bảo', plotId:6,  fam:'',                        job:'Công an (Ca ngày)', role:'shift_day',   work:'police',      lunch:'minimart', hobby:'cafe',      off:4,  hair:'#6b4028',shirt:'#d9b65c',pants:'#8c6d2c'},
  {id:'c08',n:'Thượng sĩ Đạt',plotId:7,  fam:'',                        job:'Công an (Ca đêm)',  role:'shift_night', work:'police',      lunch:'minimart', hobby:'park',      off:14, hair:'#2b2030',shirt:'#d9b65c',pants:'#8c6d2c'},
  {id:'c09',n:'Quân',         plotId:8,  fam:'',                        job:'Học sinh lớp 12',   role:'student',     work:'school',      lunch:'minimart', hobby:'cinema',    off:18, hair:'#2b2030',shirt:'#a84a3e',pants:'#3d526b'},
  {id:'c10',n:'Cô Ngọc',      plotId:9,  fam:'',                        job:'Tiểu thương Chợ',   role:'staff',       work:'market',      lunch:'market',   hobby:'park',      off:2,  hair:'#6b4028',shirt:'#0284c7',pants:'#1e293b'},
  {id:'c11',n:'Nam',          plotId:10, fam:'',                        job:'Thu ngân Mini 24/7',role:'staff',       work:'minimart',    lunch:'minimart', hobby:'billiards', off:6,  hair:'#2b2030',shirt:'#16a34a',pants:'#1e293b'},
  {id:'c12',n:'Minh Thư',     plotId:11, fam:'',                        job:'Giao dịch viên NH', role:'staff',       work:'bank',        lunch:'market',   hobby:'lux',       off:20, hair:'#6b4028',shirt:'#1e3a8a',pants:'#1e293b'},
  {id:'c13',n:'Anh Phúc',     plotId:12, fam:'',                        job:'Cán bộ Hành chính', role:'staff',       work:'admin',       lunch:'market',   hobby:'cafe',      off:24, hair:'#3b2a24',shirt:'#a82c2c',pants:'#2b2030'},
  {id:'c14',n:'Huy',          plotId:13, fam:'',                        job:'Chuyên viên HR',    role:'staff',       work:'hr_office',   lunch:'minimart', hobby:'cinema',    off:16, hair:'#3b2a24',shirt:'#1e293b',pants:'#0f172a'},
  {id:'c15',n:'Nhi',          plotId:16, fam:'',                        job:'Pha chế Café',      role:'staff',       work:'cafe',        lunch:'market',   hobby:'cinema',    off:22, hair:'#6b4028',shirt:'#f5d86a',pants:'#3d526b'},
  {id:'c16',n:'Mai Anh',      plotId:18, fam:'',                        job:'Lễ tân Khách sạn',  role:'staff',       work:'hotel_lobby', lunch:'minimart', hobby:'park',      off:28, hair:'#d9a93a',shirt:'#991b1b',pants:'#1e293b'}
];

/* --- 4. LỊCH TRÌNH THEO GIỜ & THỨ (NGÀY THƯỜNG / CUỐI TUẦN / CA TRỰC 24/7) --- */
function targetFor(c,min,wknd){
  const m=((min-c.off)%1440+1440)%1440; // áp độ lệch 0–30 phút riêng của từng người
  // Ca đêm (Công an & Bệnh viện trực 24/7 kể cả cuối tuần): 18:30–06:30 làm, 06:30–16:00 về nhà ngủ, 16:00–18:00 đi chợ/ăn
  if(c.role=='shift_night'){
    if(m>=18*60+30||m<6*60+30)return{loc:c.work,act:'night_shift',slot:'staff'};
    if(m<16*60)return{loc:'home',act:'sleep',slot:'home'};
    if(m<17*60+45)return{loc:c.lunch,act:'lunch',slot:'queue'};
    return{loc:c.work,act:'night_shift',slot:'staff'};
  }
  // Ca ngày (Công an & Bệnh viện trực 24/7 kể cả cuối tuần): 06:00 dậy đi trực, 06:15–18:00 trực, 18:00–20:30 chợ/giải trí, 21:30 ngủ
  if(c.role=='shift_day'){
    if(m<6*60+35)return{loc:'home',act:m<6*60?'sleep':'morning_prep',slot:'home'};
    if(m<11*60+30)return{loc:c.work,act:'work',slot:'staff'};
    if(m<12*60+45)return{loc:c.lunch,act:'lunch',slot:'queue'};
    if(m<18*60)return{loc:c.work,act:'work',slot:'staff'};
    if(m<20*60+30)return{loc:c.hobby,act:'leisure',slot:c.hobby=='market'?'queue':'leisure'};
    return{loc:'home',act:'sleep',slot:'home'};
  }
  // Cuối tuần (Thứ 7 & CN): nghỉ làm/nghỉ học, đi chợ sáng & giải trí chiều tối
  if(wknd){
    if(m<7*60+30)return{loc:'home',act:'sleep',slot:'home'};
    if(m<10*60+30)return{loc:c.lunch=='school'?'market':c.lunch,act:'weekend_shop',slot:'queue'};
    if(m<13*60+30)return{loc:'home',act:'home_rest',slot:'home'};
    if(m<20*60+30)return{loc:c.hobby,act:'weekend_play',slot:'leisure'};
    return{loc:'home',act:'sleep',slot:'home'};
  }
  // Ngày thường (Thứ 2 – Thứ 6): 6:00 dậy, 6:35–7:30 ra khỏi nhà đi làm/đi học -> 11:30–13:00 ăn trưa -> 17:00 tan làm -> 18:00–21:00 chợ/giải trí -> 22:00 ngủ
  if(m<6*60+35)return{loc:'home',act:m<6*60?'sleep':'morning_prep',slot:'home'};
  if(m<11*60+30)return{loc:c.work,act:c.role=='student'?'study':'work',slot:c.role=='student'?'student':'staff'};
  if(m<13*60)return{loc:c.lunch,act:'lunch',slot:c.lunch==c.work?(c.role=='student'?'queue':'staff'):'queue'};
  if(m<17*60)return{loc:c.work,act:c.role=='student'?'study':'work',slot:c.role=='student'?'student':'staff'};
  if(m<18*60)return{loc:'home',act:'after_work',slot:'home'};
  if(m<21*60)return{loc:c.hobby,act:'leisure',slot:c.hobby=='market'||c.hobby=='minimart'?'queue':'leisure'};
  return{loc:'home',act:'sleep',slot:'home'};
}

/* --- 5. LỜI THOẠI ĐỘNG THEO VIỆC ĐANG LÀM & GIỜ TRONG NGÀY --- */
function makeDialogue(c){
  const tm=CLK.hhmm(),pr=CLK.period(),wk=CLK.isWeekend();
  const destNm=c.dest=='home'?('Nhà số '+String(c.plotId).padStart(2,'0')):(PLACES[c.dest]?PLACES[c.dest].nm:c.dest);
  if(c.state=='walk'){
    if(c.act=='work'||c.act=='study'||c.act=='night_shift'){
      return['Chào bạn! Đã '+tm+' rồi, mình đang đi bộ qua vỉa hè tới '+destNm+' cho kịp giờ '+(c.role=='student'?'vào lớp!':'làm việc!')];
    }
    if(c.act=='lunch')return['Trưa '+tm+' rồi, đói bụng quá! Mình đang ra '+destNm+' mua đồ ăn trưa đây.'];
    if(c.act=='sleep'||c.act=='after_work')return['Đã '+tm+' ('+pr+'), mình đang đi bộ về '+destNm+' nghỉ ngơi thôi.'];
    return[wk?'Cuối tuần '+tm+' thảnh thơi quá, mình đang đi chơi ở '+destNm+' nè!':'Tan làm rồi ('+tm+'), mình đi dạo qua '+destNm+' thư giãn chút!'];
  }
  if(c.act=='night_shift')return['Mình là '+c.n+' ('+c.job+'). Bây giờ là '+tm+' '+pr+', vẫn trực ca đêm 24/7 phục vụ bà con!'];
  if(c.act=='study')return['Suỵt! Đang giờ học ('+tm+') ở Trường Hân Academy, ngồi nghe giảng kẻo bị ghi sổ đầu bài! 📚'];
  if(c.act=='work')return['Chào bạn! Mình là '+c.n+' — '+c.job+'. Giờ là '+tm+' '+pr+', cần hỗ trợ gì cứ bấm [E] tại quầy nhé!'];
  if(c.act=='lunch')return['Giờ nghỉ trưa ('+tm+') ở '+destNm+' đông vui ghê, mình đang xếp hàng mua đồ ăn trưa! 🍱'];
  if(c.act=='weekend_shop')return['Sáng cuối tuần ('+tm+') đi '+destNm+' mua đồ tươi ngon cho cả tuần!'];
  if(c.act=='weekend_play'||c.act=='leisure')return[pr[0].toUpperCase()+pr.slice(1)+' ('+tm+') thư giãn ở '+destNm+' đúng sở thích luôn! ✨'];
  return['Chào bạn! Chúc bạn một '+pr+' vui vẻ lúc '+tm+' nhé!'];
}

/* --- 6. QUẢN LÝ 16 CƯ DÂN SỐNG (WALKING TRÊN PHỐ & SINH HOẠT TRONG TÒA NHÀ) --- */
const LIFE={
  list:[],
  init(){
    NAV.build();
    this.list=PROFILES.map(p=>{
      const hd=homeDoorOf(p.plotId);
      const tg=targetFor(p,CLK.min,CLK.isWeekend());
      const c={
        ...p,
        homeDoor:hd,
        loc:tg.loc,dest:tg.loc,act:tg.act,slot:tg.slot,
        state:tg.loc=='park'?'indoor':'indoor', // ban đầu đặt đúng vị trí theo giờ hiện tại
        path:[],pi:0,
        x:(tg.loc=='home'?hd[0]:PLACES[tg.loc].door[0])*T,
        y:(tg.loc=='home'?hd[1]:PLACES[tg.loc].door[1])*T,
        dir:0,mv:0,sit:0,sp:48 // 48 px / phút game (~1.5 ô/phút game)
      };
      // Nếu lúc khởi tạo đang là khung giờ đi làm (06:00–07:20), cho xuất phát từ cửa nhà đi tới nơi làm ngay!
      if(CLK.min>=360&&CLK.min<=445&&tg.loc!='home'){
        c.loc='home';c.x=hd[0]*T;c.y=hd[1]*T;
        this.startWalk(c,tg.loc,tg.act,tg.slot);
      }
      return c;
    });
  },
  doorCoords(loc,c){
    if(loc=='home')return c.homeDoor;
    return PLACES[loc]?PLACES[loc].door:c.homeDoor;
  },
  startWalk(c,toLoc,act,slot){
    const fromPt=c.state=='walk'?[c.x/T,c.y/T]:this.doorCoords(c.loc,c);
    const toPt=this.doorCoords(toLoc,c);
    c.path=NAV.findPath(fromPt[0],fromPt[1],toPt[0],toPt[1]);
    c.pi=1;c.x=c.path[0][0];c.y=c.path[0][1];
    c.dest=toLoc;c.act=act;c.slot=slot;c.state='walk';c.sit=0;c.mv=1;
  },
  tick(dMin){
    if(!this.list.length)this.init();
    const min=CLK.min,wknd=CLK.isWeekend();
    for(const c of this.list){
      // Kiểm tra lịch xem có cần đổi điểm đến không
      const tg=targetFor(c,min,wknd);
      if(tg.loc!=c.dest){
        this.startWalk(c,tg.loc,tg.act,tg.slot);
      }else{
        c.act=tg.act;c.slot=tg.slot;
      }
      if(c.state!='walk')continue;
      // Nếu người chơi đang nói chuyện với cư dân này thì tạm đứng yên
      if(ENGINE.bub&&ENGINE.bub.n==c.n){c.mv=0;continue}
      // Di chuyển theo các bước nhỏ (tối đa 12px/substep) để không bao giờ nhảy cóc qua ngã tư hay cầu
      let rem=c.sp*dMin;
      while(rem>0&&c.pi<c.path.length){
        const pt=c.path[c.pi],dx=pt[0]-c.x,dy=pt[1]-c.y,dist=Math.hypot(dx,dy);
        if(dist<=rem){
          c.x=pt[0];c.y=pt[1];rem-=dist;c.pi++;
          if(dist>.5)c.dir=Math.abs(dx)>Math.abs(dy)?(dx<0?2:3):(dy<0?1:0);
        }else{
          const step=Math.min(rem,12);
          c.x+=dx/dist*step;c.y+=dy/dist*step;rem-=step;
          c.dir=Math.abs(dx)>Math.abs(dy)?(dx<0?2:3):(dy<0?1:0);
        }
      }
      c.mv=1;
      if(c.pi>=c.path.length){
        // Đã tới đúng cửa đích -> biến khỏi phố, vào trong tòa nhà (hoặc về nhà ngủ)!
        c.loc=c.dest;c.state='indoor';c.mv=0;c.path=[];c.pi=0;
      }
    }
  },
  onJump(mins){this.tick(mins);this.syncCurrentMap()},
  syncCurrentMap(){
    const m=ENGINE.m;if(!m)return;
    if(!m._baseNs)m._baseNs=m.ns.filter(n=>!n._life);
    const live=[];
    if(m.id=='city'){
      // Trên phố: chỉ hiện cư dân đang đi bộ giữa các điểm HOẶC đang dạo chơi ngoài Công viên Đom Đóm
      const parkSlots=PLACES.park.leisure;let pi=0;
      for(const c of this.list){
        if(c.state=='walk'){
          live.push({
            _life:1,cid:c.id,n:c.n,x:c.x,y:c.y,dir:c.dir,mv:c.mv,sit:0,
            hair:c.hair,shirt:c.shirt,pants:c.pants,say:makeDialogue(c),ln:0
          });
        }else if(c.loc=='park'){
          const sl=parkSlots[pi++%parkSlots.length];
          live.push({
            _life:1,cid:c.id,n:c.n,x:sl[0]*T,y:sl[1]*T,dir:sl[2],mv:0,sit:sl[3],
            hair:c.hair,shirt:c.shirt,pants:c.pants,say:makeDialogue(c),ln:0
          });
        }
      }
      m.ns=live; // Thay thế 12 NPC đi lặp vô nghĩa cũ trên phố bằng 16 cư dân sống có lịch!
      return;
    }
    // Trong tòa nhà nội thất: hiện tất cả cư dân đang ở bên trong tòa nhà này (đứng quầy, ngồi lớp, xếp hàng!)
    let plKey=null;
    for(const k in PLACES)if(PLACES[k].map==m.id){plKey=k;break}
    if(!plKey)return;
    const pl=PLACES[plKey],used={staff:0,student:0,queue:0,leisure:0};
    for(const c of this.list){
      if(c.state!='indoor'||c.loc!=plKey)continue;
      const bucket=pl[c.slot]||pl.queue||pl.leisure||pl.staff;
      if(!bucket||!bucket.length)continue;
      const idx=used[c.slot]=(used[c.slot]||0);
      const sl=bucket[idx%bucket.length];
      used[c.slot]=idx+1;
      // Nếu cùng 1 slot có >1 người, lệch nhẹ 14px theo hàng ngang/dọc để không đè nhau
      const extra=Math.floor(idx/bucket.length);
      live.push({
        _life:1,cid:c.id,n:c.n,
        x:(sl[0]+extra*.6)*T,y:(sl[1]+extra*.4)*T,
        dir:sl[2],mv:0,sit:sl[3],
        hair:c.hair,shirt:c.shirt,pants:c.pants,say:makeDialogue(c),ln:0
      });
    }
    // Giữ lại các NPC đặc biệt (như Hân AI, Thủ thư, Quản lý) nếu không bị trùng tên/vị trí quá sát
    const kept=m._baseNs.filter(bn=>!live.some(ln=>Math.hypot(ln.x-bn.x,ln.y-bn.y)<24));
    m.ns=kept.concat(live);
  }
};
window.HAN_LIFE=LIFE;

/* --- 7. GẮN HOOK VÀO ENGINE & NÚT ĐIỀU KHIỂN ĐỒNG HỒ --- */
MAPS.city.npc=[]; // Tắt 12 NPC ping-pong cũ
const _ldL=ENGINE.load;
ENGINE.load=function(id,...a){
  _ldL.call(this,id,...a);
  if(!LIFE.list.length)LIFE.init();
  LIFE.syncCurrentMap();
};
let _syncAcc=0;
const _updL=ENGINE.update;
ENGINE.update=function(dt){
  const dMin=CLK.step(dt);
  LIFE.tick(dMin);
  // Đồng bộ mượt vị trí cư dân vào map hiện tại (Lite mode vẫn nhẹ vì chỉ ~16 phần tử!)
  if(this.m&&this.m.id=='city'){
    LIFE.syncCurrentMap();
  }else if((_syncAcc+=dt)>=.5){
    _syncAcc=0;LIFE.syncCurrentMap();
  }
  _updL.call(this,dt);
};
// Khi bấm [E] nói chuyện với cư dân sống -> cập nhật lời thoại đúng giờ & hoạt động ngay lúc bấm
const _useL=ENGINE.use;
ENGINE.use=function(){
  const t=this.tg();
  if(t&&t.t=='npc'&&t.o&&t.o._life){
    const c=LIFE.list.find(x=>x.id==t.o.cid);
    if(c)t.o.say=makeDialogue(c);
  }
  return _useL.call(this);
};

// Đã ẩn các nút thử nghiệm thời gian (1×, +1h, bấm đổi ngày) khỏi bản phát hành
CLK.speed=1;
if($('#clkSpd'))$('#clkSpd').style.display='none';
if($('#clkPlus'))$('#clkPlus').style.display='none';
if($('#clkPill')){$('#clkPill').onclick=null;$('#clkPill').style.cursor='default';$('#clkPill').title='Đồng hồ trong game';}
CLK.syncUI();
})();

let UZOOM=1;
function fit(){
 Z=(innerWidth<720?1.5:2)*UZOOM;
 VW=Math.ceil(innerWidth/Z);VH=Math.ceil(innerHeight/Z);
 const dpr=ENGINE.lite()?1:Math.min(2,window.devicePixelRatio||1);
 const sc=ENGINE.lite()?1:Math.max(1,Z*dpr);
 cv.width=Math.ceil(VW*sc);cv.height=Math.ceil(VH*sc);
}
$('#pf').addEventListener('change',()=>{fit();if(ENGINE.m&&ENGINE.m.ch)ENGINE.m.ch={};UI.toast($('#pf').value=='lite'?'⚡ Đã chuyển sang chế độ Máy yếu (Lite)':'✨ Đã bật đồ họa Siêu nét (Ultra HD)!')});
function setZoom(v){
 UZOOM=Math.max(.55,Math.min(1.85,+v.toFixed(2)));
 fit();
 if(ENGINE.m){
  const m=ENGINE.m,p=ENGINE.p;
  ENGINE.cam.x=m.W<=VW?(m.W-VW)/2:Math.max(0,Math.min(m.W-VW,p.x-VW/2));
  ENGINE.cam.y=m.H<=VH?(m.H-VH)/2:Math.max(0,Math.min(m.H-VH,p.y-VH/2-10));
 }
 const zb=$('#zmLab');if(zb)zb.textContent=Math.round(UZOOM*100)+'%';
}
{
 const zm=document.createElement('button');zm.textContent='🔍−';zm.title='Thu nhỏ (Lăn chuột xuống / [)';zm.onclick=()=>setZoom(UZOOM-.15);
 const zl=document.createElement('button');zl.id='zmLab';zl.textContent='100%';zl.title='Đặt lại góc nhìn 100%';zl.onclick=()=>setZoom(1);
 const zp=document.createElement('button');zp.textContent='🔍+';zp.title='Phóng to (Lăn chuột lên / ])';zp.onclick=()=>setZoom(UZOOM+.15);
 $('#ctl').append(zm,zl,zp);
 cv.addEventListener('wheel',e=>{if(WMAP.on())return;e.preventDefault();setZoom(UZOOM+(e.deltaY<0?.12:-.12))},{passive:false});
 addEventListener('keydown',e=>{if(e.target.tagName=='INPUT'||WMAP.on())return;if(e.key=='[')setZoom(UZOOM-.15);if(e.key==']')setZoom(UZOOM+.15)});
}
addEventListener('resize',fit);fit();UI.init();ENGINE.load('city',...MAPS.city.sp);requestAnimationFrame(n=>ENGINE.loop(n)); // khởi động ở Quảng trường

/* ===== RELEASE UI CONTROLLER (MENU ☰, CÀI ĐẶT, MODAL SYNC, TÊN CÔNG DÂN, MÀN CHÀO) ===== */
(()=>{
  const NAME_KEY='han_player_name';
  const INTRO_KEY='han_intro_done';

  window.HAN_GET_PLAYER_NAME=()=>{
    try{return (localStorage.getItem(NAME_KEY)||'').trim()||'Công dân mới';}
    catch(e){return 'Công dân mới';}
  };
  window.HAN_PROMPT_PLAYER_NAME=(onDone)=>{
    const cur=window.HAN_GET_PLAYER_NAME();
    const nv=prompt('Nhập họ tên hiển thị trên Thẻ Công dân của bạn:',cur==='Công dân mới'?'':cur);
    if(nv&&nv.trim()){
      const cleanName=nv.trim().slice(0,32);
      try{localStorage.setItem(NAME_KEY,cleanName);}catch(e){}
      UI.toast('🪪 Đã lưu tên công dân: '+cleanName);
      if(typeof onDone==='function')onDone(cleanName);
    }
  };

  // Đổi nhãn rõ nghĩa cho nút Ở chung trên thẻ chỉ đường
  const gpsCo=$('#gpsCo');
  if(gpsCo){gpsCo.textContent='🤝 Ở chung nhà';gpsCo.title='Chia sẻ hoặc nhập mã ở chung nhà với bạn bè';}

  // Đổi nhãn nút "🤝 Nhà" trên thanh PC (và chuyển vào Cài đặt để gọn)
  const ctlBtns=[...document.querySelectorAll('#ctl button')];
  const colivCtlBtn=ctlBtns.find(b=>b.textContent.includes('Nhà'));
  if(colivCtlBtn){colivCtlBtn.textContent='🤝 Ở chung nhà';colivCtlBtn.style.display='none';}

  // Tạo nút Menu ☰ cho điện thoại
  const menuBtn=document.createElement('button');
  menuBtn.id='menuToggleBtn';
  menuBtn.textContent='☰';
  menuBtn.setAttribute('aria-label','Mở menu chức năng');
  menuBtn.title='Menu chức năng';
  $('#ctl').prepend(menuBtn);

  // Tạo nút Cài đặt trên thanh PC
  const setBtn=document.createElement('button');
  setBtn.id='setBtn';
  setBtn.textContent='⚙ Cài đặt';
  setBtn.title='Cài đặt ánh sáng, đồ họa, ở chung nhà & tên công dân';
  $('#ctl').append(setBtn);

  // Menu sổ xuống trên điện thoại
  const mobMenu=document.createElement('div');
  mobMenu.id='mobileMenu';
  mobMenu.innerHTML=
    '<button data-m="map">🗺 Bản đồ Thế giới</button>'+
    '<button data-m="car">🔑 Gara & Chọn xe</button>'+
    '<button data-m="build">🔨 Xây dựng nhà</button>'+
    '<button data-m="coliv">🤝 Ở chung nhà với bạn</button>'+
    '<button data-m="set">⚙ Cài đặt hiển thị</button>';
  document.body.append(mobMenu);

  // Hộp thoại Cài đặt (gom Thời gian ngày/đêm, Chất lượng đồ họa, Ở chung nhà, Đổi tên)
  const setModal=document.createElement('div');
  setModal.id='settingsModal';
  setModal.className='bx';
  setModal.setAttribute('role','dialog');
  setModal.setAttribute('aria-label','Cài đặt');
  setModal.innerHTML=
    '<h3><span>⚙ CÀI ĐẶT</span><button id="setX">✕ Đóng</button></h3>'+
    '<div class="srow"><div class="sdesc"><b>Ánh sáng ngày / đêm</b>Chọn tự động theo giờ hoặc cố định buổi</div>'+
      '<select id="setLight"><option value="auto">Tự động theo giờ</option><option value="day">Ban ngày (Sáng)</option><option value="sunset">Hoàng hôn (Chiều)</option><option value="night">Ban đêm (Tối)</option></select></div>'+
    '<div class="srow"><div class="sdesc"><b>Chất lượng đồ họa</b>Giảm xuống Tiết kiệm nếu máy bị giật</div>'+
      '<select id="setGfx"><option value="lite">Tiết kiệm (Máy yếu)</option><option value="auto">Tự động</option><option value="high">Nét cao (Đầy đủ)</option></select></div>'+
    '<div class="srow"><div class="sdesc"><b>Ở chung nhà với bạn bè</b>Lấy hoặc nhập mã để ở chung Nhà số 01</div>'+
      '<button id="setColiv">Mở bảng</button></div>'+
    '<div class="srow"><div class="sdesc"><b>Tên trên Thẻ Công dân</b>Hiện tại: <span id="setCurName" style="color:#fff4de;font-weight:bold"></span></div>'+
      '<button id="setName">✏️ Đổi tên</button></div>';
  document.body.append(setModal);

  function openSettings(){
    mobMenu.classList.remove('open');
    ENGINE.keys={};
    $('#setLight').value=LIGHTING.mode||'auto';
    $('#setGfx').value=$('#pf')?$('#pf').value:'high';
    $('#setCurName').textContent=window.HAN_GET_PLAYER_NAME();
    setModal.style.display='block';
    syncModalState();
  }
  function closeSettings(){
    setModal.style.display='none';
    syncModalState();
  }
  setBtn.onclick=openSettings;
  $('#setX').onclick=closeSettings;
  $('#setLight').onchange=e=>{LIGHTING.mode=e.target.value;};
  $('#setGfx').onchange=e=>{
    if($('#pf')){$('#pf').value=e.target.value;$('#pf').dispatchEvent(new Event('change'));}
  };
  $('#setColiv').onclick=()=>{closeSettings();if(window.HAN_COLIV)window.HAN_COLIV.show();};
  $('#setName').onclick=()=>window.HAN_PROMPT_PLAYER_NAME(()=>{$('#setCurName').textContent=window.HAN_GET_PLAYER_NAME();});

  menuBtn.onclick=e=>{e.stopPropagation();mobMenu.classList.toggle('open');};
  document.addEventListener('pointerdown',e=>{
    if(mobMenu.classList.contains('open')&&!mobMenu.contains(e.target)&&e.target!==menuBtn){
      mobMenu.classList.remove('open');
    }
  });
  mobMenu.onclick=e=>{
    const btn=e.target.closest('button[data-m]');
    if(!btn)return;
    const act=btn.dataset.m;
    mobMenu.classList.remove('open');
    if(act==='map')WMAP.toggle();
    else if(act==='car'){
      if(window.HAN_DRIVE){window.HAN_DRIVE.gOpen?window.HAN_DRIVE.closeGar():window.HAN_DRIVE.openGar();}
      else if($('#garBtn'))$('#garBtn').click();
    }
    else if(act==='build'){
      const b=[...document.querySelectorAll('#ctl button')].find(x=>x.textContent.includes('Xây'));
      if(b)b.click();
    }
    else if(act==='coliv'&&window.HAN_COLIV)window.HAN_COLIV.toggle();
    else if(act==='set')openSettings();
  };

  // Đóng Cài đặt bằng phím Esc
  addEventListener('keydown',e=>{
    if(e.key==='Escape'&&setModal.style.display==='block'){closeSettings();}
  });

  // [A.2 & A.3] Tự động ẩn HUD, joystick, E/Dùng/Q, #pr khi bất kỳ cửa sổ nào mở
  function isAnyModalOpen(){
    if($('#wm')&&$('#wm').classList.contains('show'))return true;
    const ids=['#gar','#civic','#coliv','#hm','#mn','#settingsModal','#welcomeModal'];
    for(const s of ids){
      const el=$(s);
      if(el&&el.style.display&&el.style.display!=='none')return true;
    }
    return false;
  }
  function syncModalState(){
    const on=isAnyModalOpen();
    document.body.classList.toggle('modal-open',on);
    if(on){
      mobMenu.classList.remove('open');
      if($('#pr'))$('#pr').style.display='none';
    }
  }
  const _origPrompt=UI.prompt.bind(UI);
  UI.prompt=function(s){
    if(isAnyModalOpen()){if($('#pr'))$('#pr').style.display='none';return;}
    _origPrompt(s);
  };
  setInterval(syncModalState,120);

  // [B.5] Màn chào ngắn cho người mới vào
  let seenIntro=false;
  try{seenIntro=!!localStorage.getItem(INTRO_KEY);}catch(e){}
  if(!seenIntro){
    const wm=document.createElement('div');
    wm.id='welcomeModal';
    wm.className='bx';
    wm.setAttribute('role','dialog');
    wm.setAttribute('aria-label','Chào mừng tới Hân Academy');
    wm.innerHTML=
      '<h3><span>👋 Chào mừng tới Hân Academy</span></h3>'+
      '<ul>'+
        '<li><b>Cách di chuyển:</b> Dùng phím <b>WASD / mũi tên</b> (máy tính) hoặc <b>joystick góc trái</b> (điện thoại).</li>'+
        '<li><b>Cách tương tác:</b> Lại gần người, cửa hoặc đồ vật rồi bấm <b>[E]</b>.</li>'+
        '<li><b>Mục tiêu đầu tiên:</b> Đi theo mũi tên vàng về <b>Nhà số 01</b> để nhận nhà riêng, sau đó ghé <b>Trung tâm Hành chính</b> làm Thẻ Công dân.</li>'+
      '</ul>'+
      '<label for="introName" style="display:block;margin-bottom:4px;color:#f5d86a;font-weight:bold">Tên trên Thẻ Công dân của bạn:</label>'+
      '<input id="introName" maxlength="32" placeholder="Nhập tên của bạn (có thể đổi sau trong Cài đặt)">'+
      '<button id="introStart" class="on" style="width:100%;font-weight:bold">🚀 Bắt đầu khám phá</button>';
    document.body.append(wm);
    wm.style.display='block';
    ENGINE.keys={};
    syncModalState();
    const inp=$('#introName');
    inp.onkeydown=inp.onkeyup=e=>e.stopPropagation();
    $('#introStart').onclick=()=>{
      const nm=inp.value.trim();
      if(nm){try{localStorage.setItem(NAME_KEY,nm.slice(0,32));}catch(e){}}
      try{localStorage.setItem(INTRO_KEY,'1');}catch(e){}
      wm.style.display='none';
      syncModalState();
    };
  }
})();


/* ===== V2 INTERACTIONS: GÕ CỬA NHÀ CƯ DÂN, MÁY LẤY SỐ, TỦ ĐỒ CỨU HỎA, BXH BI-A, MINI-GAME PHA CHẾ CAFÉ, MẸO MỞ PHÒNG NHÀ 01 ===== */
(()=>{
  const tip=document.createElement('div');
  tip.id='homeRoomTip';
  tip.className='bx';
  tip.style.cssText='position:fixed;left:50%;top:58px;transform:translateX(-50%);z-index:14;display:none;max-width:92vw;text-align:center;background:rgba(33,24,40,.94);border:2px solid #f5d86a';
  tip.innerHTML='💡 <b>Mẹo Nhà số 01:</b> Bấm trực tiếp vào phòng tối 🔒 (hoặc đến trước cửa bấm <b>[E]</b>) để mở cửa vào phòng! <button id="homeTipX" style="margin-left:6px;padding:2px 8px">Đã hiểu</button>';
  document.body.append(tip);
  let homeTipDismissed=false;
  $('#homeTipX').onclick=()=>{homeTipDismissed=true;tip.style.display='none'};

  const _ldTip=ENGINE.load;
  ENGINE.load=function(id,...a){
    _ldTip.call(this,id,...a);
    const inH=id&&String(id).startsWith('home');
    tip.style.display=(inH&&!homeTipDismissed)?'block':'none';
  };

  function openCafeBrew(){
    const box=$('#civic');
    window.HAN_CIVIC.open=1;window.HAN_CIVIC.kind='cafe_brew';ENGINE.keys={};
    const recipes=[
      {n:'Trà sữa Trân châu đường đen',steps:['🧋 Chọn ly','🍵 Rót trà sữa','⚫ Thêm trân châu']},
      {n:'Cà phê Sữa đá Sài Gòn',steps:['☕ Chiết Espresso','🥛 Thêm sữa đặc','🧊 Cho đá viên']},
      {n:'Matcha Latte kem muối',steps:['🍵 Đánh bột Matcha','🥛 Rót sữa tươi','☁️ Phủ kem muối']}
    ];
    const rec=recipes[Math.random()*recipes.length|0];
    let step=0;
    const renderBrew=()=>{
      const stTxt=window.HAN_WALLET?window.HAN_WALLET.status('cafe_brew',45,6):'';
      box.innerHTML=
        '<h3><span>☕ MINI-GAME PHA CHẾ BARISTA</span><button id="cvX">✕ Đóng</button></h3>'+
        '<div class="card">Khách gọi món: <b>'+rec.n+'</b><br>Thực hiện đúng thứ tự 3 bước pha chế để nhận <b>+60 Xu</b>! <small>'+stTxt+'</small></div>'+
        '<div class="card"><b>Tiến độ:</b> '+rec.steps.map((s,i)=>'<span class="badge '+(i<step?'ok':'no')+'">'+(i+1)+'. '+s+'</span>').join(' ')+'</div>'+
        '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px">'+
        rec.steps.map((s,i)=>'<button data-st="'+i+'" class="'+(i==step?'on':'')+'" style="flex:1;min-width:120px">'+s+'</button>').join('')+
        '</div>';
      box.style.display='block';
      $('#cvX').onclick=()=>window.HAN_CIVIC.close();
      box.querySelectorAll('[data-st]').forEach(b=>b.onclick=()=>{
        const idx=+b.dataset.st;
        if(idx!==step){
          ITM.snd(220,.1,'sawtooth',.06);
          UI.toast('❌ Sai bước rồi! Hãy làm theo thứ tự từ bước '+(step+1)+' nhé.');
          return;
        }
        step++;
        ITM.snd(520+step*120,.1,'triangle',.08);
        if(step>=rec.steps.length){
          if(!window.HAN_WALLET||window.HAN_WALLET.useQuota('cafe_brew',45,6,'Pha chế Barista')){
            if(window.HAN_WALLET)window.HAN_WALLET.add(60,'Pha chế '+rec.n);
            ITM.burst(10,'☕','#f5d86a');
            UI.toast('🎉 Pha chế thành công '+rec.n+'! Nhận thưởng +60 Xu!');
          }
          window.HAN_CIVIC.close();
        }else renderBrew();
      });
    };
    renderBrew();
  }

  function openBizaRank(){
    const box=$('#civic');
    window.HAN_CIVIC.open=1;window.HAN_CIVIC.kind='biza_rank';ENGINE.keys={};
    let cleared=0;
    try{const e=JSON.parse(localStorage.getItem('han_exp_v1')||'null');if(e)cleared=e.bizaCleared||0}catch(e){}
    const me=window.HAN_GET_PLAYER_NAME?window.HAN_GET_PLAYER_NAME():'Bạn';
    const rows=[
      {n:'Trần Minh Khôi',c:18},{n:'Lê Thảo Vy',c:14},{n:'Nguyễn Quốc Bảo',c:11},{n:me+' (Bạn)',c:cleared,me:1}
    ].sort((a,b)=>b.c-a.c);
    box.innerHTML=
      '<h3><span>🏆 BẢNG XẾP HẠNG CƠ THỦ BI-A</span><button id="cvX">✕ Đóng</button></h3>'+
      '<div class="card">Dọn sạch bàn Bi-a 2D tại CLB để leo hạng và nhận thưởng Xu Học Viện!</div>'+
      rows.map((r,i)=>'<div class="card" style="display:flex;justify-content:space-between;align-items:center;'+(r.me?'border-color:#f5d86a;background:rgba(90,55,66,.85)':'')+'"><span><b>#'+(i+1)+' '+r.n+'</b></span><b>🎱 '+r.c+' bàn</b></div>').join('');
    box.style.display='block';
    $('#cvX').onclick=()=>window.HAN_CIVIC.close();
  }

  const _useV2=ENGINE.use;
  ENGINE.use=function(){
    const t=this.tg();
    if(t&&t.t=='act'&&KIND[t.o.k]){
      const ac=KIND[t.o.k].act;
      if(ac=='knock_nvilla'){
        const num=t.o.o&&t.o.o.num?String(t.o.o.num).padStart(2,'0'):'??';
        ITM.snd(190,.06,'square',.06);setTimeout(()=>ITM.snd(190,.06,'square',.06),110);
        UI.toast('🚪 Cốc cốc! Nhà số '+num+' là nhà cư dân trang trí. Bạn có thể vào Nhà số 01 hoặc thuê phòng Khách sạn / Chung cư!');
        return;
      }
      if(ac=='bank_take_num'){
        const num=100+(Math.random()*899|0);
        ITM.snd(880,.09,'sine',.07);
        UI.toast('🎫 Đã lấy số thứ tự #'+num+'! Mời bạn lại quầy Ngân hàng bấm [E] để giao dịch.');
        return;
      }
      if(ac=='fire_wear_gear'){
        ENGINE.p.style={hair:'#2b2030',shirt:'#dc2626',pants:'#1f2937'};
        ITM.snd(660,.1,'triangle',.08);
        UI.toast('🚒 Đã mặc Đồng phục Lính Cứu Hỏa 114! Lại gần Xe cứu hỏa bấm [E] để nhận nhiệm vụ dập lửa.');
        return;
      }
      if(ac=='open_biza_rank')return openBizaRank();
      if(ac=='open_cafe_brew')return openCafeBrew();
    }
    return _useV2.call(this);
  };
})();
