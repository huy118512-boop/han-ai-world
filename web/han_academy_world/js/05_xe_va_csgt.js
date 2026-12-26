'use strict';
/* ===== HỆ THỐNG 18 XE SANG, SIÊU XE & PKL — 4 MẶT PIXEL ART RIÊNG BIỆT (OFFSCREENCANVAS, KHÔNG ROTATE) ===== */
(()=>{
const VKEY='han_vehicle_v1';
const GROUPS=[
  {id:0,n:'Tất cả (18)'},
  {id:1,n:'🏍️ PKL & Tay ga (5)'},
  {id:2,n:'🚙 Phổ thông & Điện (3)'},
  {id:3,n:'🚘 Xe Sang & Thể thao (5)'},
  {id:4,n:'👑 Chủ tịch & Siêu xe (5)'}
];
const DIRS=['right','down','left','up'];
const DIR_LAB={right:'Ngang Phải',down:'Mặt Trước',left:'Ngang Trái',up:'Mặt Sau'};
const LEGACY_DIR={E:'right',W:'left',S:'down',N:'up',right:'right',left:'left',down:'down',up:'up'};

/* Bảng thông số 18 mẫu xe — bộ vẽ Procedural 4 mặt dùng chung */
const VEHICLES=[
  // Nhóm 1: Xe Máy Lớn (PKL & Tay ga sang — 5 mẫu)
  {id:'vespa',  n:'Vespa Classic',  grp:1,k:'scooter',c1:'#f3e6cf',c2:'#c8a87a',acc:'#d9a93a',max:172,kmh:95, accR:240,trn:5.6,snd:'horn',pitch:660,helm:'3/4',hl:'#f4efe6',tag:'Tay ga cổ điển'},
  {id:'sh',     n:'SH Luxury',      grp:1,k:'scooter',c1:'#f4f6fa',c2:'#262832',acc:'#d9a93a',max:192,kmh:118,accR:270,trn:5.5,snd:'horn',pitch:620,helm:'3/4',hl:'#2b2e38',tag:'Tay ga sang'},
  {id:'z1000',  n:'Kawa Z1000',     grp:1,k:'pkl',    c1:'#42c248',c2:'#20242c',acc:'#7ef57a',max:268,kmh:260,accR:410,trn:5.4,snd:'rev', pitch:138,helm:'full',hl:'#242830',dual:1,tag:'PKL Naked · Đèn đôi'},
  {id:'ducati', n:'Ducat V4',       grp:1,k:'pkl',    c1:'#de2626',c2:'#1f2128',acc:'#f5d86a',max:288,kmh:299,accR:450,trn:5.4,snd:'rev', pitch:152,helm:'full',hl:'#c92222',dual:1,tag:'PKL Superbike V4'},
  {id:'s1000rr',n:'BMW S1000RR',    grp:1,k:'pkl',    c1:'#f3f6fc',c2:'#2262c8',acc:'#de2c36',max:292,kmh:305,accR:460,trn:5.5,snd:'rev', pitch:162,helm:'full',hl:'#2262c8',dual:1,tag:'PKL Cá mập · Đèn đôi'},
  // Nhóm 2: Phổ thông & Xe điện (3 mẫu)
  {id:'vf3',    n:'VinF VF3',       grp:2,k:'mini',   c1:'#f2c840',c2:'#262934',acc:'#4eb8d6',max:178,kmh:105,accR:250,trn:4.8,snd:'horn',pitch:520,tag:'Mini vuông · LED chữ V'},
  {id:'civic',  n:'Honda Civic RS', grp:2,k:'sedan',  c1:'#c92c2c',c2:'#3c4250',acc:'#22252e',max:218,kmh:210,accR:305,trn:4.4,snd:'horn',pitch:450,wing:1,tag:'Sedan thể thao'},
  {id:'cyber',  n:'MG Cyberster',   grp:2,k:'conv',   c1:'#d93648',c2:'#272b36',acc:'#e8edf5',max:248,kmh:245,accR:370,trn:4.6,snd:'horn',pitch:490,tag:'Mui trần điện'},
  // Nhóm 3: Xe Sang & Thể thao (5 mẫu)
  {id:'xc90',   n:'Volvo XC90',     grp:3,k:'suv',    c1:'#4a5b6e',c2:'#2a3240',acc:'#dce6f0',max:224,kmh:220,accR:300,trn:4.1,snd:'horn',pitch:380,tag:'SUV Bắc Âu'},
  {id:'m3',     n:'BMW M3',         grp:3,k:'sport',  c1:'#247a6c',c2:'#1e222a',acc:'#de3232',max:262,kmh:280,accR:390,trn:4.6,snd:'rev', pitch:118,wing:1,dualEx:1,tag:'Lưới tản nhiệt đôi'},
  {id:'sclass', n:'Merz S-Class',   grp:3,k:'lux',    c1:'#222530',c2:'#3b4050',acc:'#dce4ee',max:242,kmh:250,accR:330,trn:4.1,snd:'horn',pitch:340,dualEx:1,tag:'Sedan hạng sang'},
  {id:'r8',     n:'Audi R8',        grp:3,k:'super',  c1:'#cfd6e2',c2:'#282c36',acc:'#e03232',max:286,kmh:320,accR:435,trn:4.7,snd:'rev', pitch:128,wing:1,dualEx:1,tag:'V10 Thể thao'},
  {id:'p911',   n:'Pors 911',       grp:3,k:'sport',  c1:'#e06034',c2:'#252832',acc:'#f4efe6',max:282,kmh:310,accR:430,trn:4.8,snd:'rev', pitch:134,wing:1,dualEx:1,tag:'Bo cong · Đèn tròn'},
  // Nhóm 4: Chủ tịch & Siêu xe (5 mẫu)
  {id:'maybach',n:'Maybach S680',   grp:4,k:'lux',    c1:'#20222a',c2:'#dfc488',acc:'#f5e2b0',max:248,kmh:250,accR:345,trn:3.9,snd:'horn',pitch:310,len:1,twoTone:1,dualEx:1,tag:'Chủ tịch 2 tông màu'},
  {id:'phantom',n:'Rols Phantom',   grp:4,k:'rolls',  c1:'#2c213a',c2:'#e8eff7',acc:'#f5d86a',max:244,kmh:250,accR:330,trn:3.8,snd:'horn',pitch:285,len:1,dualEx:1,tag:'Ca-lăng bạc bề thế'},
  {id:'sf90',   n:'Ferr SF90',      grp:4,k:'super',  c1:'#e62020',c2:'#1e2028',acc:'#f5d86a',max:306,kmh:340,accR:485,trn:4.8,snd:'rev', pitch:144,wing:1,dualEx:1,tag:'Siêu xe Hybrid'},
  {id:'lambo',  n:'Lambo Revuelto', grp:4,k:'super',  c1:'#c8f028',c2:'#1c1e26',acc:'#f5d020',max:314,kmh:350,accR:500,trn:4.8,snd:'rev', pitch:122,wing:1,dualEx:1,tag:'V12 Góc cạnh neon'},
  {id:'h2r',    n:'Kawa H2R Carbon',grp:4,k:'pkl',    c1:'#222630',c2:'#36e658',acc:'#66ff80',max:322,kmh:360,accR:530,trn:5.5,snd:'rev', pitch:172,helm:'full',hl:'#1e222a',dual:1,tag:'PKL Carbon Siêu tốc'}
];
const VBY=Object.fromEntries(VEHICLES.map(v=>[v.id,v]));
const isBike=v=>v.k=='scooter'||v.k=='pkl';
const shade=(c,k)=>'#'+[1,3,5].map(i=>Math.max(0,Math.min(255,parseInt(c.substr(i,2),16)+k)).toString(16).padStart(2,'0')).join('');

/* Tạo OffscreenCanvas sắc nét (fallback sang Canvas thường nếu trình duyệt cũ) */
const mkOff=(w,h)=>{
  const c=typeof OffscreenCanvas!='undefined'?new OffscreenCanvas(w,h):document.createElement('canvas');
  c.width=w;c.height=h;
  const g=c.getContext('2d');
  g.imageSmoothingEnabled=false;
  return[c,g];
};

/* Kích thước chuẩn 4 mặt của từng dòng xe */
function vehDims(v,dir){
  const bike=isBike(v),horiz=(dir=='right'||dir=='left');
  if(bike)return horiz?[42,30]:[20,38];
  if(horiz)return [v.len?64:(v.k=='mini'?48:56),34];
  return [v.len?36:(v.k=='mini'?32:34),v.len?50:(v.k=='mini'?44:48)];
}

/* Phản quang chéo trên kính chắn gió / cửa kính hông */
function glassShine(g,x,y,w,h){
  R(g,x,y,w,h,'#72aec8');
  for(let i=0;i<h-1;i++){
    const sx=x+2+i;
    if(sx<x+w-1)R(g,sx,y+1+i,2,1,'#dff6ff');
    if(sx+4<x+w-1&&i<h-2)R(g,sx+4,y+1+i,1,1,'#bce8f8');
  }
}

/* Vẽ nhân vật ngồi trên Xe Máy / PKL hoặc Mui Trần đúng 4 hướng */
function drawRiderRight(g,x,y,v,seatedCar){
  if(seatedCar){ // Đầu & vai nhân vật ngồi trong MG Cyberster mui trần (hướng phải)
    OL(g,x-3,y-3,6,4,'#c0504a');
    OL(g,x-3,y-9,6,6,'#f5d3b3');
    R(g,x-4,y-11,8,3,'#3b2a24');R(g,x-4,y-8,2,3,'#3b2a24');R(g,x+1,y-7,1,1,OUT);
    return;
  }
  const lean=v.k=='pkl'?1:0;
  OL(g,x-3,y+2,5,6,'#3d526b');R(g,x-2,y+7,5,2,'#2b2030'); // chân + giày
  OL(g,x-4+lean,y-6,6,8,'#c0504a'); // áo khoác
  R(g,x+2+lean,y-4,6,2,'#c0504a');R(g,x+7+lean,y-4,2,2,'#f5d3b3'); // tay nắm ghi-đông
  const hx=x-2+lean*2,hy=y-13;
  OL(g,hx-1,hy,8,7,v.hl||'#2b2e38'); // mũ bảo hiểm
  if(v.helm=='full'){
    R(g,hx+3,hy+2,4,3,'#1a2230');R(g,hx+4,hy+2,2,1,'#9fd0e0'); // kính fullface
    R(g,hx,hy+1,6,1,v.acc||'#f5d86a'); // sọc tem
  }else{
    R(g,hx+2,hy+2,5,4,'#f5d3b3');R(g,hx+5,hy+3,1,1,OUT); // mặt lộ ra (mũ 3/4)
    R(g,hx+2,hy+1,5,2,'#9fd0e0'); // kính chắn gió 3/4
  }
}
function drawRiderVert(g,cx,y,v,dir,seatedCar){
  if(seatedCar){
    OL(g,cx-4,y-2,8,4,'#c0504a');
    OL(g,cx-3,y-8,6,6,'#f5d3b3');R(g,cx-4,y-10,8,3,'#3b2a24');
    if(dir=='up')R(g,cx-3,y-8,6,6,'#3b2a24');
    else{R(g,cx-2,y-6,1,1,OUT);R(g,cx+1,y-6,1,1,OUT)}
    return;
  }
  // Tay cầm lái + thân áo
  R(g,cx-7,y+2,14,2,'#4a4e5a');
  OL(g,cx-4,y-3,8,8,'#c0504a');
  if(dir=='up'){
    R(g,cx-3,y+5,6,3,'#3d526b'); // quần + ngồi yên
    OL(g,cx-4,y-10,8,7,v.hl||'#2b2e38'); // sau gáy mũ bảo hiểm
    R(g,cx-2,y-9,4,1,v.acc||'#f5d86a'); // sọc tem sau mũ
    if(v.helm=='3/4')R(g,cx-3,y-4,6,1,'#3b2a24'); // lộ tóc gáy mũ 3/4
  }else{
    R(g,cx-4,y+5,3,3,'#3d526b');R(g,cx+1,y+5,3,3,'#3d526b');
    OL(g,cx-4,y-10,8,7,v.hl||'#2b2e38');
    if(v.helm=='full'){
      R(g,cx-3,y-7,6,3,'#1a2230');R(g,cx-2,y-7,2,1,'#9fd0e0');R(g,cx-2,y-9,4,1,v.acc||'#f5d86a');
    }else{
      R(g,cx-3,y-6,6,3,'#f5d3b3');R(g,cx-2,y-5,1,1,OUT);R(g,cx+1,y-5,1,1,OUT);
      R(g,cx-3,y-8,6,2,'#9fd0e0');
    }
  }
}

/* Vẽ bánh xe có 2 frame mâm xoay nhẹ khi chạy */
function drawWheel(g,cx,cy,r,acc,wf){
  disc(g,cx,cy,r,OUT);
  disc(g,cx,cy,r-2,'#9ca6b6');
  R(g,cx-1,cy-1,2,2,'#363a46');
  if(wf&1){
    R(g,cx-r+2,cy,r*2-3,1,'#e2e8f0');
    R(g,cx,cy-r+2,1,r*2-3,acc||'#e2e8f0');
  }else{
    R(g,cx-2,cy-2,2,1,'#e2e8f0');R(g,cx+1,cy+1,2,1,'#e2e8f0');
    R(g,cx+1,cy-2,1,2,acc||'#e2e8f0');R(g,cx-2,cy+1,1,2,acc||'#e2e8f0');
  }
}

/* ===== 1. MẶT TRƯỚC (down — xe chạy về phía dưới màn hình) ===== */
function drawDown(g,W,H,v,rider){
  const bike=isBike(v),cx=W>>1,d1=shade(v.c1,-30),l1=shade(v.c1,26);
  if(bike){
    // Bánh trước + phuộc
    R(g,cx-2,27,4,10,OUT);R(g,cx-1,28,2,8,'#4e5360');
    R(g,cx-4,24,2,8,'#8f97a6');R(g,cx+2,24,2,8,'#8f97a6');
    // Ghi-đông + gương chiếu hậu 2 bên
    R(g,2,15,16,2,'#3d424e');
    OL(g,1,12,3,2,'#8fb8cc');OL(g,W-4,12,3,2,'#8fb8cc');
    // Yếm trước / đầu đèn PKL
    OL(g,cx-5,16,10,12,v.c1);R(g,cx-4,18,8,7,v.c2);
    if(v.k=='pkl'){
      R(g,cx-7,19,2,5,v.c1);R(g,cx+5,19,2,5,v.c1); // yếm hông thể thao
      if(v.id=='h2r'){R(g,cx-9,20,2,2,v.c2);R(g,cx+7,20,2,2,v.c2)} // cánh gió carbon H2R
      glassShine(g,cx-3,13,6,4); // kính chắn gió
      // Đầu đèn đôi sắc nét (S1000RR / Z1000 / Ducat V4 / H2R)
      R(g,cx-4,19,3,3,'#e8fbff');R(g,cx+1,19,3,3,'#e8fbff');
      R(g,cx-3,20,1,1,'#fff');R(g,cx+2,20,1,1,'#fff');
    }else{
      // Vespa / SH tay ga sang
      R(g,cx-3,17,6,3,'#fff6c8');R(g,cx-1,21,2,4,v.acc);
    }
    if(rider)drawRiderVert(g,cx,14,v,'down',0);
    return;
  }

  // Ô TÔ MẶT TRƯỚC (góc 3/4 trực diện)
  const isSup=v.k=='super',isMini=v.k=='mini',isConv=v.k=='conv',isRol=v.k=='rolls';
  const pad=3,bw=W-pad*2,bh=H-10;
  // Bánh xe 4 góc nhô nhẹ
  R(g,1,H-16,3,10,OUT);R(g,W-4,H-16,3,10,OUT);R(g,1,10,3,8,OUT);R(g,W-4,10,3,8,OUT);
  // Gương chiếu hậu 2 bên
  OL(g,0,18,3,4,v.twoTone?v.c2:v.c1);OL(g,W-3,18,3,4,v.twoTone?v.c2:v.c1);
  // Thân xe
  OL(g,pad,5,bw,bh,v.c1);
  if(v.twoTone){R(g,pad,5,bw,22,v.c2);R(g,pad,27,bw,1,v.acc)} // Maybach 2 tông rõ rệt
  R(g,pad,H-8,bw,3,d1); // cản dưới
  // Mui xe + kính chắn gió phản quang chéo
  const gx=pad+3,gw=bw-6;
  if(isConv){
    R(g,gx,9,gw,13,'#241f2d'); // khoang mui trần
    glassShine(g,gx,20,gw,6); // kính lái nghiêng
    if(rider)drawRiderVert(g,cx,18,v,'down',1);
  }else{
    OL(g,gx,7,gw,12,v.twoTone||isMini?v.c2:l1); // nóc xe
    glassShine(g,gx,17,gw,9); // kính chắn gió phản quang chéo
  }
  // Nắp capo + chi tiết đặc trưng từng hãng
  if(isRol){
    R(g,pad+4,27,bw-8,9,v.c2); // nắp capo bạc Rolls
    R(g,cx-1,H-14,2,2,'#f5d86a'); // biểu tượng vàng
  }else if(isSup){
    R(g,pad+4,28,4,4,v.c2);R(g,W-pad-8,28,4,4,v.c2); // khe hút gió capo siêu xe
  }else if(v.id=='p911'){
    R(g,pad+2,27,3,8,l1);R(g,W-pad-5,27,3,8,l1); // hốc đèn bo tròn
  }

  // Cụm đèn pha & lưới tản nhiệt đặc trưng
  const ly=H-13;
  if(v.id=='vf3'){
    R(g,pad+1,ly,5,4,'#fff8c8');R(g,W-pad-6,ly,5,4,'#fff8c8');
    // Dải LED chữ V đặc trưng VinFast
    R(g,pad+6,ly+1,bw-12,1,'#fff');
    R(g,cx-3,ly+1,2,2,'#4eb8d6');R(g,cx+1,ly+1,2,2,'#4eb8d6');R(g,cx-1,ly+2,2,2,'#fff');
  }else if(v.id=='m3'){
    R(g,pad+1,ly,6,3,'#e8fbff');R(g,W-pad-7,ly,6,3,'#e8fbff');
    // Lưới tản nhiệt đôi BMW
    OL(g,cx-5,ly-1,4,6,'#181b22');OL(g,cx+1,ly-1,4,6,'#181b22');
    R(g,cx-5,ly-1,4,1,'#dce6f2');R(g,cx+1,ly-1,4,1,'#dce6f2');
  }else if(isRol){
    R(g,pad+1,ly,6,4,'#fff8d6');R(g,W-pad-7,ly,6,4,'#fff8d6');
    // Mặt ca-lăng bạc dọc Rolls-Royce
    OL(g,cx-6,ly-2,12,7,'#e8eff8');
    for(let x=cx-5;x<=cx+5;x+=2)R(g,x,ly-1,1,5,'#8e98aa');
  }else if(v.id=='p911'){
    // Đèn mắt tròn Porsche 911
    disc(g,pad+4,ly+1,3,OUT);disc(g,pad+4,ly+1,2,'#fff8d6');
    disc(g,W-pad-4,ly+1,3,OUT);disc(g,W-pad-4,ly+1,2,'#fff8d6');
    R(g,cx-6,ly+2,12,3,'#1e212a');
  }else if(v.id=='lambo'){
    // Hốc gió góc cạnh + đèn chữ Y sắc lẹm
    R(g,pad+1,ly,7,3,'#e8fbff');R(g,W-pad-8,ly,7,3,'#e8fbff');
    R(g,pad+2,ly+3,8,3,'#181a22');R(g,W-pad-10,ly+3,8,3,'#181a22');
    R(g,cx-4,ly+2,8,4,'#181a22');R(g,cx-1,ly,2,2,'#f5d020');
  }else if(v.id=='sf90'){
    R(g,pad+1,ly,6,3,'#e8fbff');R(g,W-pad-7,ly,6,3,'#e8fbff');
    R(g,pad+3,ly+3,bw-6,3,'#181a22');R(g,cx-1,ly-1,2,3,'#f5d86a'); // khiên vàng Ferrari
  }else if(v.id=='r8'){
    R(g,pad+1,ly,6,3,'#e8fbff');R(g,W-pad-7,ly,6,3,'#e8fbff');
    OL(g,cx-6,ly+1,12,4,'#1c1f28');R(g,cx-4,ly,8,1,'#e2e8f2');
  }else if(v.id=='maybach'||v.id=='sclass'){
    R(g,pad+1,ly,6,3,'#fff8d6');R(g,W-pad-7,ly,6,3,'#fff8d6');
    OL(g,cx-6,ly,12,4,'#343946');for(let y=ly+1;y<ly+4;y+=2)R(g,cx-5,y,10,1,'#dce4ee');
    R(g,cx-1,ly-2,2,2,'#f5e2b0');
  }else{
    R(g,pad+1,ly,6,3,'#fff6c8');R(g,W-pad-7,ly,6,3,'#fff6c8');
    R(g,cx-6,ly+1,12,3,'#242834');R(g,cx-5,ly+2,10,1,v.acc);
  }
}

/* ===== 2. MẶT SAU (up — xe chạy lên trên màn hình) ===== */
function drawUp(g,W,H,v,rider){
  const bike=isBike(v),cx=W>>1,d1=shade(v.c1,-30),l1=shade(v.c1,26);
  if(bike){
    // Bánh sau bản to (PKL 8px, tay ga 6px)
    const tw=v.k=='pkl'?8:6;
    OL(g,cx-(tw>>1),25,tw,11,'#22242c');
    R(g,cx-(tw>>1)+1,26,tw-2,9,'#3a3e4a');
    // Ống xả ở đuôi xe
    R(g,cx+(tw>>1)+1,27,2,6,'#8d96a6');R(g,cx+(tw>>1)+1,32,2,2,'#22252e');
    if(v.k=='pkl'){R(g,cx-(tw>>1)-3,27,2,6,'#8d96a6');R(g,cx-(tw>>1)-3,32,2,2,'#22252e')}
    // Đuôi xe + yên + đèn hậu giữa đuôi + biển số mini
    OL(g,cx-5,15,10,11,v.c1);R(g,cx-4,15,8,5,'#20222a'); // yên xe
    if(v.id=='h2r'){R(g,cx-8,18,3,2,v.c2);R(g,cx+5,18,3,2,v.c2)}
    R(g,cx-3,22,6,3,'#e82c2c');R(g,cx-1,23,2,1,'#ff8a8a'); // cụm đèn hậu đỏ giữa đuôi
    R(g,cx-2,26,4,2,'#f4efe6'); // biển số mini
    if(rider)drawRiderVert(g,cx,14,v,'up',0);
    return;
  }

  // Ô TÔ MẶT SAU
  const isSup=v.k=='super',isMini=v.k=='mini',isConv=v.k=='conv';
  const pad=3,bw=W-pad*2,bh=H-10;
  R(g,1,H-16,3,10,OUT);R(g,W-4,H-16,3,10,OUT);R(g,1,10,3,8,OUT);R(g,W-4,10,3,8,OUT);
  OL(g,0,15,3,4,v.twoTone?v.c2:v.c1);OL(g,W-3,15,3,4,v.twoTone?v.c2:v.c1); // gương chiếu hậu 2 bên
  OL(g,pad,5,bw,bh,v.c1);
  if(v.twoTone){R(g,pad,5,bw,22,v.c2);R(g,pad,27,bw,1,v.acc)}
  const gx=pad+3,gw=bw-6;
  if(isConv){
    R(g,gx,12,gw,13,'#241f2d');
    glassShine(g,gx,9,gw,4);
    if(rider)drawRiderVert(g,cx,19,v,'up',1);
  }else{
    OL(g,gx,7,gw,13,v.twoTone||isMini?v.c2:l1); // nóc xe
    glassShine(g,gx,20,gw,8); // kính sau phản quang chéo
  }
  // Cánh gió thể thao (siêu xe & thể thao)
  if(v.wing){
    OL(g,pad+1,H-17,bw-2,3,v.c2);
    R(g,pad+4,H-14,2,3,OUT);R(g,W-pad-6,H-14,2,3,OUT);
  }
  // Cản sau + đèn hậu đỏ + biển số mini + ống xả
  const ly=H-12;
  R(g,pad,H-9,bw,4,d1); // cản sau
  R(g,pad+1,ly,7,3,'#e82c2c');R(g,W-pad-8,ly,7,3,'#e82c2c'); // cụm đèn hậu đỏ
  if(isSup||v.id=='maybach'||v.id=='p911'||v.id=='vf3')R(g,pad+8,ly+1,bw-16,1,'#ff4a4a'); // dải LED hậu nối liền
  OL(g,cx-4,H-10,8,4,'#f4efe6');R(g,cx-3,H-9,6,1,'#3d526b'); // biển số mini
  // Ống xả (ống pô) tại đúng cản sau
  if(v.dualEx){
    OL(g,pad+4,H-6,4,2,'#9aa4b4');OL(g,W-pad-8,H-6,4,2,'#9aa4b4');
  }else{
    OL(g,W-pad-8,H-6,4,2,'#9aa4b4');
  }
}

/* ===== 3. MẶT NGANG PHẢI (right — 2 frame mâm xoay) ===== */
function drawRight(g,W,H,v,rider,wf){
  const bike=isBike(v),d1=shade(v.c1,-30),l1=shade(v.c1,28);
  if(bike){
    // 2 bánh xe máy có mâm xoay nhẹ (wf 0/1)
    drawWheel(g,9,23,5,v.acc,wf);
    drawWheel(g,33,23,5,v.acc,wf);
    // Ống pô (bên trái đuôi xe)
    OL(g,2,20,11,3,'#6b7280');R(g,2,20,3,2,'#c0c8d4');
    if(v.k=='scooter'){
      OL(g,7,13,21,9,v.c1);R(g,8,19,19,2,v.c2); // thân bầu Vespa/SH
      OL(g,26,8,7,15,v.c1);R(g,28,10,4,9,v.c2); // yếm trước
      OL(g,9,10,13,4,'#3b2a24'); // yên da
      R(g,25,6,6,3,'#5b4a52');R(g,32,9,3,4,'#fff6c8'); // ghi-đông + đèn pha
    }else{
      OL(g,7,13,24,8,v.c1);R(g,12,16,14,4,v.c2); // thân + động cơ PKL
      OL(g,24,9,11,10,v.c1);R(g,26,10,7,3,v.acc); // đầu đèn thể thao
      glassShine(g,28,6,5,4); // kính chắn gió
      if(v.id=='h2r'){R(g,30,12,5,2,v.c2);R(g,9,12,5,2,v.c2)} // cánh gió H2R
      OL(g,10,11,10,3,'#1e2028');R(g,34,12,3,3,'#e8fbff'); // yên + LED
    }
    R(g,6,14,2,3,'#e82c2c'); // đèn hậu
    if(rider)drawRiderRight(g,16,14,v,0);
    return;
  }

  // Ô TÔ MẶT NGANG PHẢI
  const isSup=v.k=='super',isMini=v.k=='mini',isSuv=v.k=='suv',isConv=v.k=='conv',isRol=v.k=='rolls';
  const by=isSup?16:(isMini||isSuv?11:13),bh=isSup?11:(isMini||isSuv?16:14);
  OL(g,3,by,W-6,bh,v.c1);
  if(v.twoTone){R(g,3,by,W-6,5,v.c2);R(g,3,by+5,W-6,1,v.acc)} // Maybach 2 tông rõ rệt
  if(isRol){R(g,W-19,by,16,5,v.c2);R(g,W-4,by-2,2,2,'#f5d86a')} // Rolls capo bạc + biểu tượng vàng
  if(isSup){
    // Dáng mũi nhọn gầm siêu thấp cho Lambo / Ferr / R8
    R(g,W-10,by,7,2,d1);R(g,W-7,by+2,4,2,v.c1);
    R(g,3,by+bh-2,W-6,2,'#1b1d24'); // líp gầm thể thao
  }else{
    R(g,3,by+bh-3,W-6,3,d1);
  }
  // Mui xe + cửa kính hông + cột B + tay nắm cửa + gương hông
  if(isConv){
    R(g,14,by-3,W-28,4,'#241f2d');
    OL(g,W-21,by-6,4,7,'#a6d8eb');R(g,W-20,by-5,1,4,'#fff');
    R(g,W-20,by+1,3,2,v.c2); // gương hông
    if(rider)drawRiderRight(g,(W>>1)-2,by+1,v,1);
  }else{
    const rx=isMini?8:(isSup?16:(isSuv?9:13)),rw=isMini?W-20:(isSup?W-33:(isSuv?W-23:W-28)),ry=isSup?9:(isMini||isSuv?4:5),rh=by-ry+1;
    OL(g,rx,ry,rw,rh,v.twoTone||isMini?v.c2:v.c1);
    glassShine(g,rx+3,ry+2,rw-6,rh-3);
    R(g,rx+(rw>>1),ry+2,2,rh-3,OUT); // cột B
    if(isSuv)R(g,rx+rw-9,ry+2,2,rh-3,OUT);
    // Tay nắm cửa & gương chiếu hậu hông
    R(g,rx+(rw>>1)-5,by+3,3,1,'#e2e8f0');
    if(!isMini&&!isSup)R(g,rx+(rw>>1)+4,by+3,3,1,'#e2e8f0');
    OL(g,rx+rw-2,by-1,3,2,v.twoTone?v.c2:v.c1);
    if(v.wing){OL(g,3,by-4,8,2,v.c2);R(g,5,by-2,2,3,OUT)} // cánh gió thể thao
    if(isSup)R(g,rx+4,by+2,9,5,v.c2); // hốc gió hông siêu xe
  }
  // Chi tiết đặc trưng hông
  if(v.id=='vf3'){R(g,W-5,by+2,2,6,v.acc);R(g,5,by+1,W-10,1,l1)}
  if(v.id=='p911'){disc(g,W-6,by+2,2,'#fff8d6')}
  // 2 bánh xe có hiệu ứng mâm xoay nhẹ (wf 0/1)
  const w1=isMini?12:14,w2=W-(isMini?12:15),wr=isMini?5:6;
  drawWheel(g,w1,27,wr,v.acc,wf);
  drawWheel(g,w2,27,wr,v.acc,wf);
  // Ống xả hông sau + đèn pha + đèn hậu
  R(g,1,by+bh-4,3,2,'#9aa4b4');
  R(g,W-5,by+3,3,4,isSup?'#e8fbff':'#fff6c8');
  R(g,2,by+3,3,4,'#e82c2c');
}

/* ===== BỘ CACHE OFFSCREENCANVAS 4 MẶT (KHÔNG DÙNG ctx.rotate) ===== */
const VC={};
function buildVehFace(v,dir,rider,wf){
  const[W,H]=vehDims(v,dir);
  if(dir=='left'){
    // Lật ngang chuẩn pixel bằng scale(-1, 1) từ bộ vẽ right
    const rSpr=getVehSpr(v,'right',rider,wf);
    const[c,g]=mkOff(W,H);
    g.translate(W,0);g.scale(-1,1);g.drawImage(rSpr,0,0);
    return c;
  }
  const[c,g]=mkOff(W,H);
  if(dir=='down')drawDown(g,W,H,v,rider);
  else if(dir=='up')drawUp(g,W,H,v,rider);
  else drawRight(g,W,H,v,rider,wf||0);
  return c;
}
function getVehSpr(v,dir,rider,wf){
  const f=(dir=='right'||dir=='left')?(wf?1:0):0;
  const k=v.id+'_'+v.c1+'_'+dir+'_'+(rider?1:0)+'_'+f;
  return VC[k]||(VC[k]=buildVehFace(v,dir,rider,f));
}
// Pre-cache sẵn 4 mặt cho cả 18 xe vào OffscreenCanvas
VEHICLES.forEach(v=>DIRS.forEach(d=>{getVehSpr(v,d,0,0);getVehSpr(v,d,1,0)}));

/* ===== SHOWROOM XE SANG & PKL (Mặt tiền Phố Thương mại) ===== */
KIND.showroom={
  w:256,h:192,sh:0,
  cols:o=>[[o.x-124,o.y-76,o.x-26,o.y-6],[o.x+26,o.y-76,o.x+124,o.y-6]],
  d(g,o){
    const W=256;
    OL(g,6,68,W-12,118,'#2c3040');
    R(g,6,68,W-12,10,'#1e212d');R(g,6,78,W-12,3,'#d9a93a');
    OL(g,46,38,164,28,'#1c1828');R(g,48,40,160,24,'#262038');R(g,48,40,160,2,'#f5d86a');R(g,48,62,160,2,'#f5d86a');
    g.font="bold 12px  'Segoe UI',Roboto,Arial,sans-serif";g.textAlign='center';g.fillStyle='#f5d86a';g.fillText('SHOWROOM XE & PKL',128,56);
    [[14,88,88,76],[154,88,88,76]].forEach(([x,y,w,h])=>{
      OL(g,x,y,w,h,'#5a8ea8');R(g,x+2,y+2,w-4,h-4,'#8bc0d8');
      R(g,x+6,y+4,12,h-8,'rgba(255,255,255,.22)');R(g,x+22,y+4,4,h-8,'rgba(255,255,255,.16)');
      R(g,x+2,y+h-18,w-4,16,'#3a3e4d');
    });
    g.drawImage(getVehSpr(VBY.lambo,'right',0,0),30,120);
    g.drawImage(getVehSpr(VBY.ducati,'left',0,0),177,124);
    OL(g,106,112,44,74,'#1c202c');R(g,110,116,17,66,'#9ad0e6');R(g,129,116,17,66,'#9ad0e6');
    R(g,112,118,4,40,'rgba(255,255,255,.3)');R(g,131,118,4,40,'rgba(255,255,255,.3)');
    OL(g,100,180,56,6,'#d9a93a');
  }
};
MAPS.city.obj=MAPS.city.obj.filter(o=>!(o[0]=='tree'&&Math.abs(o[1]-38)<5&&Math.abs(o[2]-60.2)<5));
MAPS.city.obj.push(['showroom',38.0,61.0]);

/* ===== ĐỐI TƯỢNG HIỂN THỊ TRÊN MAP (Xe người chơi + Vệt bánh xe) ===== */
KIND.vskid={w:1,h:1,dyn:1,d(){},gd(g,o,t){DRV.drawSkids(g)}};
KIND.pveh={w:84,h:60,dyn:1,d(g,o,t){DRV.drawVeh(g,o,t)}};

/* ===== AUDIO: NẸT PÔ, CÒI SANG, VA CHẠM, LÙI XE, SANG SỐ & CÒI CSGT ===== */
const VAUD={
  ac:null,
  ctx(){return this.ac||(this.ac=new(window.AudioContext||window.webkitAudioContext)())},
  // Tiếng cửa xe: mở = cạch nhẹ + bản lề, đóng = "rầm" trầm + chốt khóa
  door(open){
    try{
      const a=this.ctx(),now=a.currentTime;
      const o=a.createOscillator(),gn=a.createGain();
      o.type='triangle';
      o.frequency.setValueAtTime(open?210:140,now);
      o.frequency.exponentialRampToValueAtTime(open?330:70,now+.12);
      gn.gain.setValueAtTime(.001,now);gn.gain.linearRampToValueAtTime(open?.08:.14,now+.015);gn.gain.exponentialRampToValueAtTime(.001,now+.16);
      o.connect(gn);gn.connect(a.destination);o.start(now);o.stop(now+.18);
      const buf=a.createBuffer(1,a.sampleRate*.07,a.sampleRate),d=buf.getChannelData(0);
      for(let i=0;i<d.length;i++)d[i]=(Math.random()*2-1)*Math.exp(-i/(d.length*.2));
      const ns=a.createBufferSource(),nf=a.createBiquadFilter(),ng=a.createGain();
      ns.buffer=buf;nf.type=open?'highpass':'lowpass';nf.frequency.value=open?1800:700;ng.gain.value=open?.12:.2;
      ns.connect(nf);nf.connect(ng);ng.connect(a.destination);ns.start(open?now+.02:now);
      if(!open){ // chốt khóa "tách"
        const k=a.createOscillator(),kg=a.createGain();
        k.type='square';k.frequency.value=1500;
        kg.gain.setValueAtTime(.05,now+.1);kg.gain.exponentialRampToValueAtTime(.001,now+.14);
        k.connect(kg);kg.connect(a.destination);k.start(now+.1);k.stop(now+.15);
      }
    }catch(e){}
  },
  rev(pitch){
    try{
      const a=this.ctx(),now=a.currentTime;
      [1,1.505].forEach((m,idx)=>{
        const o=a.createOscillator(),f=a.createBiquadFilter(),gn=a.createGain();
        o.type=idx?'triangle':'sawtooth';
        o.frequency.setValueAtTime(pitch*m*.85,now);
        o.frequency.exponentialRampToValueAtTime(pitch*m*2.45,now+.16);
        o.frequency.exponentialRampToValueAtTime(pitch*m*1.05,now+.48);
        f.type='lowpass';f.frequency.setValueAtTime(750,now);f.frequency.exponentialRampToValueAtTime(2200,now+.16);f.frequency.exponentialRampToValueAtTime(480,now+.48);
        gn.gain.setValueAtTime(.001,now);gn.gain.linearRampToValueAtTime(idx?.11:.13,now+.04);gn.gain.exponentialRampToValueAtTime(.001,now+.5);
        o.connect(f);f.connect(gn);gn.connect(a.destination);o.start(now);o.stop(now+.52);
      });
      const buf=a.createBuffer(1,a.sampleRate*.09,a.sampleRate),d=buf.getChannelData(0);
      for(let i=0;i<d.length;i++)d[i]=(Math.random()*2-1)*Math.exp(-i/(d.length*.25));
      const ns=a.createBufferSource(),nf=a.createBiquadFilter(),ng=a.createGain();
      ns.buffer=buf;nf.type='bandpass';nf.frequency.value=520;ng.gain.value=.14;
      ns.connect(nf);nf.connect(ng);ng.connect(a.destination);ns.start(now+.22);
    }catch(e){}
  },
  horn(pitch){
    try{
      const a=this.ctx(),now=a.currentTime;
      [0,.19].forEach((off,k)=>{
        [1,1.25].forEach(m=>{
          const o=a.createOscillator(),gn=a.createGain();
          o.type='triangle';o.frequency.setValueAtTime(pitch*m,now+off);
          gn.gain.setValueAtTime(.001,now+off);gn.gain.linearRampToValueAtTime(.09,now+off+.02);
          gn.gain.setValueAtTime(.085,now+off+(k?.16:.11));gn.gain.exponentialRampToValueAtTime(.001,now+off+(k?.24:.15));
          o.connect(gn);gn.connect(a.destination);o.start(now+off);o.stop(now+off+(k?.25:.16));
        });
      });
    }catch(e){}
  },
  drift(){
    try{
      const a=this.ctx(),now=a.currentTime;
      const buf=a.createBuffer(1,a.sampleRate*.14,a.sampleRate),d=buf.getChannelData(0);
      for(let i=0;i<d.length;i++)d[i]=(Math.random()*2-1)*Math.sin(i/d.length*Math.PI);
      const ns=a.createBufferSource(),f=a.createBiquadFilter(),gn=a.createGain();
      ns.buffer=buf;f.type='bandpass';f.frequency.value=1450;f.Q.value=4;gn.gain.value=.045;
      ns.connect(f);f.connect(gn);gn.connect(a.destination);ns.start(now);
    }catch(e){}
  },
  bump(){
    try{
      const a=this.ctx(),now=a.currentTime,o=a.createOscillator(),gn=a.createGain();
      o.type='sine';o.frequency.setValueAtTime(135,now);o.frequency.exponentialRampToValueAtTime(42,now+.12);
      gn.gain.setValueAtTime(.14,now);gn.gain.exponentialRampToValueAtTime(.001,now+.13);
      o.connect(gn);gn.connect(a.destination);o.start(now);o.stop(now+.14);
    }catch(e){}
  },
  shift(up){
    try{
      const a=this.ctx(),now=a.currentTime,o=a.createOscillator(),gn=a.createGain();
      o.type='triangle';o.frequency.setValueAtTime(up?190:150,now);o.frequency.exponentialRampToValueAtTime(up?280:105,now+.06);
      gn.gain.setValueAtTime(.045,now);gn.gain.exponentialRampToValueAtTime(.001,now+.07);
      o.connect(gn);gn.connect(a.destination);o.start(now);o.stop(now+.08);
    }catch(e){}
  },
  revBeep(){
    try{
      const a=this.ctx(),now=a.currentTime,o=a.createOscillator(),gn=a.createGain();
      o.type='sine';o.frequency.setValueAtTime(980,now);
      gn.gain.setValueAtTime(.045,now);gn.gain.exponentialRampToValueAtTime(.001,now+.11);
      o.connect(gn);gn.connect(a.destination);o.start(now);o.stop(now+.12);
    }catch(e){}
  },
  blink(hi){
    try{
      const a=this.ctx(),now=a.currentTime,o=a.createOscillator(),gn=a.createGain();
      o.type='square';o.frequency.setValueAtTime(hi?1150:820,now);
      gn.gain.setValueAtTime(.032,now);gn.gain.exponentialRampToValueAtTime(.001,now+.026);
      o.connect(gn);gn.connect(a.destination);o.start(now);o.stop(now+.03);
    }catch(e){}
  },
  whistle(){ // Còi tuýt CSGT + còi hú wiu-wiu
    try{
      const a=this.ctx(),now=a.currentTime;
      // Tuýt còi CSGT (2 nhịp)
      [0,.18].forEach(off=>{
        const o=a.createOscillator(),gn=a.createGain();
        o.type='sine';o.frequency.setValueAtTime(2450,now+off);
        o.frequency.linearRampToValueAtTime(2720,now+off+.06);
        o.frequency.linearRampToValueAtTime(2380,now+off+.13);
        gn.gain.setValueAtTime(.001,now+off);gn.gain.linearRampToValueAtTime(.09,now+off+.02);
        gn.gain.exponentialRampToValueAtTime(.001,now+off+.15);
        o.connect(gn);gn.connect(a.destination);o.start(now+off);o.stop(now+off+.16);
      });
      // Còi hú xe tuần tra CSGT (wiu-wiu)
      const s=a.createOscillator(),sg=a.createGain();
      s.type='triangle';
      s.frequency.setValueAtTime(640,now+.28);
      s.frequency.linearRampToValueAtTime(1020,now+.52);
      s.frequency.linearRampToValueAtTime(640,now+.78);
      sg.gain.setValueAtTime(.001,now+.28);sg.gain.linearRampToValueAtTime(.06,now+.34);
      sg.gain.exponentialRampToValueAtTime(.001,now+.82);
      s.connect(sg);sg.connect(a.destination);s.start(now+.28);s.stop(now+.84);
    }catch(e){}
  }
};

/* ===== ĐỒNG BỘ TỌA ĐỘ HIỆU ỨNG & HITBOX THEO ĐỦ 4 MẶT (up / down / left / right) ===== */
function anchors(v,sp){
  const bike=isBike(sp),d=v.dir,x=v.x,y=v.y;
  const[W,H]=vehDims(sp,d),hw=W/2;
  if(d=='right'){
    return{
      ldx:1,ldy:0,
      lights:bike?[[x+hw-4,y-14]]:[[x+hw-4,y-14],[x+hw-4,y-8]],
      tails:bike?[[x-hw+6,y-14]]:[[x-hw+3,y-14],[x-hw+3,y-8]],
      exhaust:[[x-hw+2,y-8,-1,0]],
      wheels:bike?[[x-hw+9,y-4]]:[[x-hw+13,y-3],[x-hw+13,y-8]],
      horn:[x+hw-2,y-12]
    };
  }
  if(d=='left'){
    return{
      ldx:-1,ldy:0,
      lights:bike?[[x-hw+4,y-14]]:[[x-hw+4,y-14],[x-hw+4,y-8]],
      tails:bike?[[x+hw-6,y-14]]:[[x+hw-3,y-14],[x+hw-3,y-8]],
      exhaust:[[x+hw-2,y-8,1,0]],
      wheels:bike?[[x+hw-9,y-4]]:[[x+hw-13,y-3],[x+hw-13,y-8]],
      horn:[x-hw+2,y-12]
    };
  }
  if(d=='down'){
    return{
      ldx:0,ldy:1,
      lights:bike?[[x,y-16]]:[[x-hw+7,y-10],[x+hw-7,y-10]],
      tails:bike?[[x,y-22]]:[[x-hw+7,y-H+10],[x+hw-7,y-H+10]],
      exhaust:bike?[[x+4,y-H+14,0,-1]]:(sp.dualEx?[[x-hw+8,y-H+6,0,-1],[x+hw-8,y-H+6,0,-1]]:[[x+hw-8,y-H+6,0,-1]]),
      wheels:bike?[[x,y-H+12]]:[[x-hw+5,y-H+14],[x+hw-5,y-H+14]],
      horn:[x,y-8]
    };
  }
  return{
    ldx:0,ldy:-1,
    lights:bike?[[x,y-H+14]]:[[x-hw+7,y-H+8],[x+hw-7,y-H+8]],
    tails:bike?[[x,y-15]]:[[x-hw+7,y-10],[x+hw-7,y-10]],
    exhaust:bike?(sp.k=='pkl'?[[x-5,y-6,0,1],[x+5,y-6,0,1]]:[[x+4,y-6,0,1]]):(sp.dualEx?[[x-hw+9,y-5,0,1],[x+hw-9,y-5,0,1]]:[[x+hw-9,y-5,0,1]]),
    wheels:bike?[[x,y-4]]:[[x-hw+5,y-5],[x+hw-5,y-5]],
    horn:[x,y-H+6]
  };
}

function aiCarBox(c){
  const h=c.ax=='h',D=VD[c.ty];
  if(h)return[c.x-c.hl+3,c.y-6,c.x+c.hl-3,c.y+12];
  const hw=(D.v[0]>>1)-3;
  return[c.x-hw,c.y-c.hl+4,c.x+hw,c.y+c.hl-2];
}
function playerVehBox(x,y,dir,sp){
  const bike=isBike(sp),h=(dir=='right'||dir=='left');
  const hw=bike?(h?10:6):(h?(sp.len?20:(sp.k=='mini'?14:17)):11);
  const hh=bike?(h?6:9):(h?8:(sp.len?15:13));
  return[x-hw,y-hh,x+hw,y];
}
/* Hitbox THÂN XE khi đậu (người đi bộ không được lọt vào): khớp đúng vehDims() — sprite neo đáy-giữa tại (x,y) */
function vehBodyBox(x,y,dir,sp){
  const[W,H]=vehDims(sp,dir);
  return[x-W/2,y-H,x+W/2,y];
}
const boxOverlap=(a,b)=>a[2]>b[0]&&a[0]<b[2]&&a[3]>b[1]&&a[1]<b[3];

const NPC_REACT_FAST=['Ối, đi chậm thôi bạn ơi!','Cẩn thận ngã tư nha!','Chờ mình qua đường với!'];
const NPC_REACT_FLEX=['Xe xịn dữ trời! ✨','Pô nghe đã tai ghê! 🔥','Đỉnh quá bạn ơi!'];

/* ===== CÔNG AN GIAO THÔNG (CSGT): CHỐT NGÃ TƯ + XE TUẦN TRA + BẮT LỖI LUẬT ===== */
KIND.csgt={
  w:28,h:40,col:[7,6],sh:9,dyn:1,act:'talk_csgt',lab:'Hỏi CSGT về luật phố',
  d(g,o,t){
    const alert=CSGT.alertT>0,wave=alert?((t*10|0)%2):((t*2.5|0)%2);
    // Chân + quần vàng cát CSGT + giày đen
    OL(g,10,30,3,8,'#c9a452');OL(g,15,30,3,8,'#c9a452');
    R(g,10,36,3,2,'#1e2028');R(g,15,36,3,2,'#1e2028');
    // Áo đồng phục vàng cát + dây đeo chéo trắng + cấp hàm đỏ
    OL(g,9,20,10,10,'#d9b65c');
    R(g,10,20,2,2,'#d93636');R(g,16,20,2,2,'#d93636');
    R(g,10,21,8,1,'#f4f4f0');R(g,13,22,2,7,'#f4f4f0');
    // Tay trái + Tay phải cầm gậy chỉ huy trắng-đỏ
    OL(g,6,21,3,7,'#d9b65c');OL(g,19,21-(wave?3:0),3,7,'#d9b65c');
    const by=wave?12:17;
    OL(g,21,by,2,10,'#e83232');R(g,21,by+2,2,2,'#fff');R(g,21,by+6,2,2,'#fff');
    // Đầu + Mũ kê-pi vàng-đỏ CSGT
    OL(g,10,12,8,8,'#f5d3b3');R(g,12,15,1,1,OUT);R(g,15,15,1,1,OUT);
    OL(g,9,7,10,5,'#d9b65c');R(g,9,11,10,2,'#a82828');R(g,13,9,2,2,'#f5d86a');
    // Nháy xanh-đỏ trên đầu khi đang thổi phạt
    if(alert){
      const red=(t*12|0)%2;
      R(g,8,2,12,3,red?'#ff3b3b':'#3b82f6');
      R(g,12,0,4,2,'#fff');
    }
  }
};
KIND.pcop={
  w:68,h:40,col:[24,10],sh:22,dyn:1,
  d(g,o,t){
    const dir=CSGT.patrol.dir,h=(dir=='right'||dir=='left');
    const red=(t*10|0)%2,cA=red?'#ff3636':'#3b82f6',cB=red?'#3b82f6':'#ff3636';
    if(h){
      g.save();
      if(dir=='left'){g.translate(68,0);g.scale(-1,1)}
      OL(g,4,16,60,14,'#f4f6fa');R(g,4,22,60,4,'#2563eb'); // thân trắng sọc xanh CSGT
      OL(g,16,8,34,9,'#f4f6fa');glassShine(g,19,10,28,6);R(g,32,10,2,6,OUT);
      // Đèn ưu tiên xanh-đỏ trên nóc
      OL(g,28,4,10,4,'#1e2028');R(g,29,5,4,2,cA);R(g,33,5,4,2,cB);
      // Chữ CSGT + bánh xe + đèn pha/hậu
      R(g,22,23,20,2,'#f5d86a');
      drawWheel(g,16,30,6,'#f4f6fa',(t*10|0)&1);drawWheel(g,52,30,6,'#f4f6fa',(t*10|0)&1);
      R(g,61,19,3,4,'#fff8d6');R(g,4,19,3,4,'#e82c2c');
      g.restore();
    }else{
      const S=dir=='down';
      OL(g,17,4,34,34,'#f4f6fa');R(g,17,16,34,5,'#2563eb');
      OL(g,21,8,26,18,'#e8eef6');glassShine(g,22,S?18:9,24,7);
      OL(g,27,12,14,4,'#1e2028');R(g,28,13,6,2,cA);R(g,34,13,6,2,cB);
      R(g,15,24,3,10,OUT);R(g,50,24,3,10,OUT);
      R(g,20,S?31:32,6,3,S?'#fff8d6':'#e82c2c');R(g,42,S?31:32,6,3,S?'#fff8d6':'#e82c2c');
    }
  }
};
// Đặt 2 chốt CSGT tại ngã tư Đại lộ trung tâm
// Chốt CSGT lưu động (luân phiên ngẫu nhiên 2 ngã ba/ngã tư mỗi 50s — lúc có chỗ này, lúc có chỗ kia!)

const CSGT={
  score:100,fines:0,cd:0,alertT:0,holdT:0,swTime:0,wwTime:0,wrongWay:0,praisedCd:0,lastInter:-1,
  posts:[],rotT:0, // Luôn chỉ có đúng 2 chốt CSGT trực ngẫu nhiên trong 27 ngã ba/ngã tư, đổi chỗ mỗi 50 giây!
  patrol:{rt:4,dist:1450,dr:-1,x:54*T,y:29.3*T,dx:-1,dy:0,dir:'left',sp:58},
  rotatePosts(silent){
    // Chọn ngẫu nhiên 2 giao lộ khác nhau từ danh sách các ngã tư/ngã ba trọng điểm
    const pool=[0,2,3,4,5,10,12,13,14,16,17,19,20,21,25]; // gồm cả 8 ngã tư có đèn (0,2,3,5,10,12,14,17)
    const p1=pool[Math.random()*pool.length|0];
    let p2=pool[Math.random()*pool.length|0];
    if(p2==p1)p2=pool[(pool.indexOf(p1)+3)%pool.length];
    this.posts=[p1,p2].map(idx=>{
      const it=GEO.INTERS[idx],d=it.t==4?2.55:2.25;
      return{idx,x:it.x-d,y:it.y-d,cx:it.x,cy:it.y,n:it.n};
    });
    this.rotT=50+Math.random()*20;
    if(ENGINE.m&&ENGINE.m.id=='city')this.syncOfficers(ENGINE.m);
    if(!silent&&DRV.inCar){
      UI.toast('👮 Chốt CSGT vừa luân phiên sang: '+this.posts[0].n+' & '+this.posts[1].n);
    }
  },
  syncOfficers(m){
    if(!m||m.id!='city')return;
    if(!this.posts.length)this.rotatePosts(1);
    m.objs=m.objs.filter(o=>o.k!='csgt');
    this.posts.forEach((pt,i)=>{
      m.objs.push({k:'csgt',x:(pt.x+.5)*T,y:(pt.y+1)*T,o:{id:i+1,n:pt.n},w:28,h:40});
    });
  },
  tlHide(){const e=this._tlEl;if(e&&e.style.display!='none')e.style.display='none'}, // ẩn thẻ đèn khi không lái xe / không gần ngã tư có đèn
  tlCard(){ // thẻ nhỏ phía trên thanh tốc độ: trạng thái đèn theo hướng xe + đếm ngược giây
    const v=DRV.v,bar=$('#spd');if(!DRV.inCar||!v||v.map!='city'||!bar){this.tlHide();return} // chỉ hiện khi đang lái xe ngoài phố
    const vx=v.x/T,vy=v.y/T,ca=Math.cos(v.ang),sa=Math.sin(v.ang);let best=null,bd=6.5; // bd = bán kính 6.5 ô
    for(const it of GEO.INTERS){if(!it.tl)continue; // chỉ xét ngã tư có đèn
      const d=Math.hypot(it.x-vx,it.y-vy),fwd=(it.x-vx)*ca+(it.y-vy)*sa; // fwd>0: ngã tư đang ở phía trước xe
      if(d<bd&&fwd>-1.2){bd=d;best=it}} // lấy ngã tư gần nhất, bỏ ngã tư đã vượt qua
    if(!best){this.tlHide();return} // không có ngã tư nào trong tầm -> ẩn
    let e=this._tlEl;
    if(!e){e=this._tlEl=document.createElement('div');e.id='tlCard'; // tạo thẻ một lần duy nhất
      e.style.cssText='position:fixed;z-index:60;pointer-events:none;padding:5px 12px;border-radius:12px;font:700 14px/1.2 "Segoe UI",Roboto,Arial,sans-serif;color:#fff;border:2px solid #fff8;box-shadow:0 2px 8px #0006;transform:translateX(-50%);white-space:nowrap';
      document.body.appendChild(e)}
    const horiz=(v.dir=='right'||v.dir=='left'),S=GEO.TL.state(ENGINE.t,horiz?'h':'v'),sec=Math.ceil(S.left-1e-6); // trục theo hướng xe + số giây còn lại
    const txt=S.st==0?'🟢 Đèn Xanh: '+sec+'s':S.st==1?'🟡 Sắp Đỏ: '+sec+'s':'🔴 Đèn Đỏ - Dừng lại: '+sec+'s'; // 3 trạng thái đúng mẫu yêu cầu
    if(e.textContent!=txt){e.textContent=txt;e.style.background=S.st==0?'#1f9d4d':S.st==1?'#d9a006':'#d63a30'} // chỉ ghi DOM khi chữ đổi
    const r=bar.getBoundingClientRect();e.style.left=(r.left+r.width/2)+'px';e.style.bottom=(innerHeight-r.top+8)+'px'; // đặt ngay trên thanh tốc độ
    e.style.display='block';
  },
  nearEnforcement(tx,ty){
    // Chỉ bị thổi phạt khi đang chạy gần 1 trong 2 chốt CSGT đang trực HOẶC gần xe tuần tra (bán kính ~9.5 ô)!
    for(const pt of this.posts)if(Math.hypot(tx-pt.cx,ty-pt.cy)<9.5)return pt.n;
    if(Math.hypot(tx-this.patrol.x/T,ty-this.patrol.y/T)<8.5)return'Xe tuần tra CSGT';
    return null;
  },
  banner(htmlTxt,ok){
    const e=$('#pol');if(!e)return;
    e.innerHTML=htmlTxt;e.className='bx'+(ok?' ok':'');e.style.display='block';
    clearTimeout(this._tm);this._tm=setTimeout(()=>e.style.display='none',3600);
  },
  cite(reason,penalty){
    if(this.cd>0)return;
    this.cd=10;this.alertT=3.2;this.holdT=1.2;this.fines++;
    this.score=Math.max(0,this.score-(penalty||10));
    VAUD.whistle();
    const v=DRV.v;
    if(v){v.spd*=.15;v.vx*=.15;v.vy*=.15;v.braking=1}
    this.banner('🚔 <b>CSGT TUÝT CÒI:</b> '+reason+' (Điểm gương mẫu: <b>'+this.score+'/100</b> · Lỗi: '+this.fines+')',0);
  },
  praise(){
    if(this.praisedCd>0)return;
    this.praisedCd=16;this.score=Math.min(100,this.score+5);
    if(window.HAN_DAILY)window.HAN_DAILY.complete('red');
    this.banner('👮 <b>CSGT:</b> Dừng đèn đỏ đúng vạch, chấp hành rất tốt! 👍 (+5 điểm gương mẫu: <b>'+this.score+'/100</b>)',1);
  },
  ensurePatrol(m){
    if(!m||m.id!='city')return;
    this.syncOfficers(m);
    let po=m.objs.find(o=>o.k=='pcop');
    if(!po){po={k:'pcop',x:this.patrol.x,y:this.patrol.y,o:{},w:68,h:40};m.objs.push(po)}
    po.x=this.patrol.x;po.y=this.patrol.y;
  },
  step(dt){
    if(this.cd>0)this.cd-=dt;
    if(this.alertT>0)this.alertT-=dt;
    if(this.holdT>0)this.holdT-=dt;
    if(this.praisedCd>0)this.praisedCd-=dt;
    const m=ENGINE.m;if(!m||m.id!='city')return;

    // Luân phiên đổi chốt CSGT sau mỗi 50–70 giây (lúc có chỗ này, lúc có chỗ kia!)
    if((this.rotT-=dt)<=0)this.rotatePosts(0);

    // Xe tuần tra CSGT bám đúng làn phải theo đường cong trục Cầu 2 (Route 4)
    const pt=this.patrol,rt4=GEO.initRoutes()[pt.rt],stH=GEO.TL.state(ENGINE.t,'h').st; // trạng thái đèn trục ngang theo GEO.TL (14s/3s/10s)
    let sp=pt.sp;
    if(stH&&this.alertT<=0){
      for(let ii=0;ii<GEO.INTERS.length;ii++){
        const it=GEO.INTERS[ii];if(!it.tl)continue; // ngã ba / giao lộ nhỏ không có đèn -> xe tuần tra chạy thẳng
        const rx=it.x*T-pt.x,ry=it.y*T-pt.y,fwd=rx*pt.dx+ry*pt.dy,lat=Math.abs(rx*(-pt.dy)+ry*pt.dx);
        if(lat<42&&fwd>50&&fwd<120){sp=Math.min(sp,fwd<66?0:(fwd-66)*1.5);break}
      }
    }
    if(this.alertT>0)sp=105;
    if(DRV.v&&DRV.v.map=='city'){
      const rx=DRV.v.x-pt.x,ry=DRV.v.y-pt.y,a=rx*pt.dx+ry*pt.dy,l=Math.abs(rx*(-pt.dy)+ry*pt.dx);
      if(a>4&&a<66&&l<24)sp=0;
    }
    pt.dist+=pt.dr*sp*dt;
    if(pt.dist<48){pt.dist=48;pt.dr=1}
    else if(pt.dist>rt4.len-48){pt.dist=rt4.len-48;pt.dr=-1}
    const pq=GEO.sampleRoute(pt.rt,pt.dist,pt.dr,22);
    pt.x=pq.x;pt.y=pq.y;pt.dx=pq.dx;pt.dy=pq.dy;
    pt.dir=Math.abs(pt.dx)>=Math.abs(pt.dy)?(pt.dx>=0?'right':'left'):(pt.dy>=0?'down':'up');
    const po=m.objs.find(o=>o.k=='pcop');if(po){po.x=pt.x;po.y=pt.y}

    if(!DRV.inCar||!DRV.v||DRV.v.map!='city')return;
    const v=DRV.v,spec=DRV.spec(),tx=v.x/T,ty=v.y/T;
    const onRoad=DRV.onAsphalt(v.x,v.y);
    const nearCop=this.nearEnforcement(tx,ty);
    const inYardArea=(Math.abs(tx-HX)<=5&&Math.abs(ty-HY)<=5)||(Math.abs(tx-38)<=6&&Math.abs(ty-62)<=5)||(tx>=101&&tx<=109);

    // 1. Chạy trên vỉa hè: CHỈ bị thổi nếu đang có chốt CSGT hoặc xe tuần tra gần đó!
    if(!onRoad&&!inYardArea&&nearCop){
      const fastOnWalk=Math.abs(v.spd)>56;
      if(Math.abs(v.spd)>16)this.swTime+=dt*(fastOnWalk?2.2:1);
      else this.swTime=Math.max(0,this.swTime-dt*1.5);
      if(this.swTime>2.8){
        this.swTime=0;
        this.cite('Chạy xe trên vỉa hè gần '+nearCop+'!',10);
      }
    }else{
      this.swTime=Math.max(0,this.swTime-dt*2);
    }

    // 2. Kiểm tra vượt đèn đỏ tại các ngã ba/ngã tư (CHỈ thổi phạt nếu ngã đó đang có CSGT trực hoặc xe tuần tra gần đó!)
    let curIn=-1;
    for(let i=0;i<GEO.INTERS.length;i++){
      const it=GEO.INTERS[i];
      if(Math.abs(tx-it.x)<1.6&&Math.abs(ty-it.y)<1.6){curIn=i;break}
    }
    const horiz=(v.dir=='right'||v.dir=='left');
    const tlS=GEO.TL.state(ENGINE.t,horiz?'h':'v'),stDir=tlS.st; // trạng thái đèn theo hướng xe đang chạy
    const hasTL=curIn>=0&&!!GEO.INTERS[curIn].tl; // ngã tư đang đứng có đèn không (tl:1)
    const grace=tlS.st==2&&tlS.since<1.5; // ân hạn 1.5s đầu khi đèn vừa chuyển đỏ: không phạt oan
    if(hasTL&&curIn!=this.lastInter&&Math.abs(v.spd)>28&&stDir==2&&!grace&&nearCop){
      this.cite('Vượt đèn đỏ tại '+GEO.INTERS[curIn].n+'!',15);
    }
    if(curIn<0&&stDir==2&&Math.abs(v.spd)<4&&nearCop){
      // Dừng đèn đỏ đúng vạch trước chốt CSGT đang trực -> được khen thưởng +5 điểm!
      for(const p0 of this.posts){
        if(!GEO.INTERS[p0.idx].tl)continue; // chốt đặt ở ngã không đèn thì không có "đèn đỏ" để khen
        const d=Math.hypot(tx-p0.cx,ty-p0.cy);
        if(d>1.8&&d<4.6){this.praise();break}
      }
    }
    this.lastInter=curIn;

    // 3. Quá tốc độ ngay trước mặt chốt CSGT đang trực
    if(nearCop&&onRoad&&Math.abs(v.spd)>spec.max*.54){
      this.cite('Chạy quá tốc độ qua chốt '+nearCop+'!',10);
    }

    // 4. Đi ngược chiều (chỉ nhắc/thổi nếu gần chốt CSGT)
    this.wrongWay=0;
    if(onRoad&&v.spd>28&&curIn<0){
      const nr=GEO.nearestRoad(v.x,v.y);
      if(nr&&nr.d>9&&nr.d<46){
        const ca=Math.cos(v.ang),sa=Math.sin(v.ang);
        const side=(v.x-nr.p.x)*(-sa)+(v.y-nr.p.y)*ca;
        if(side<-9){
          this.wrongWay=1;
          if(nearCop){
            this.wwTime+=dt;
            if(this.wwTime>3.0){this.wwTime=0;this.cite('Đi ngược chiều gần '+nearCop+'!',10)}
          }
        }else this.wwTime=Math.max(0,this.wwTime-dt*2);
      }
    }else this.wwTime=Math.max(0,this.wwTime-dt*2);
  },
  drawLights(g,t){
    const m=ENGINE.m;if(!m||m.id!='city')return;
    const red=(t*10|0)%2,col=red?'rgba(255,55,55,.45)':'rgba(60,130,255,.45)';
    const pt=this.patrol;
    g.save();g.globalCompositeOperation='lighter';
    const gr=g.createRadialGradient(pt.x,pt.y-24,2,pt.x,pt.y-24,this.alertT>0?48:28);
    gr.addColorStop(0,col);gr.addColorStop(1,'rgba(0,0,0,0)');
    g.fillStyle=gr;g.fillRect(pt.x-48,pt.y-72,96,96);
    if(this.alertT>0){
      this.posts.forEach(p0=>{
        const x=(p0.x+.5)*T,y=(p0.y+1)*T;
        const g2=g.createRadialGradient(x,y-22,2,x,y-22,36);
        g2.addColorStop(0,col);g2.addColorStop(1,'rgba(0,0,0,0)');
        g.fillStyle=g2;g.fillRect(x-36,y-58,72,72);
      });
    }
    g.restore();
  }
};

/* ===== LÕI ĐIỀU KHIỂN: BÁM DÍNH ĐƯỜNG + HỘP SỐ 5 CẤP + SỐ LÙI R + GIA TỐC ĐẦM → PHÓNG NHANH ===== */
// Ngưỡng tỉ lệ tốc độ cho 5 cấp số tiến (lúc đầu chậm đầm, số cao phóng nhanh)
const GEAR_CAPS=[0, .24, .44, .65, .84, 1.0];
const GEAR_TORQ=[0, .74, .92, 1.08, 1.24, 1.38]; // Số 1 đề-pa rất êm, số 4-5 bứt tốc mạnh!

const DRV={
  inCar:0,v:null,skids:[],fx:[],waves:[],lastDriftSnd:0,revCd:0,bumpCd:0,pedCd:0,revBeepT:0,shake:0,spaceHold:0,
  gTab:0,gOpen:0,gDir:0,lastNight:0,wPhase:0,ctrl:'A',gearCap:5,forceRev:0,gearCur:0,shifter:'D',sig:0,sigOn:0,sigT:0,sigAng:0,parkWarnCd:0,nRev:0,
  save(){
    if(!this.v)return;
    try{localStorage.setItem(VKEY,JSON.stringify({id:this.v.id,x:Math.round(this.v.x),y:Math.round(this.v.y),dir:this.v.dir,ang:+this.v.ang.toFixed(2),lights:this.v.lights?1:0,map:this.v.map,ctrl:this.ctrl}))}catch(e){}
  },
  loadSaved(){
    try{
      const s=JSON.parse(localStorage.getItem(VKEY)||'null');
      if(s&&s.ctrl)this.ctrl=s.ctrl=='B'?'B':'A';
      if(s&&VBY[s.id])return{id:s.id,x:s.x,y:s.y,vx:0,vy:0,spd:0,ang:s.ang||0,dir:LEGACY_DIR[s.dir]||'right',lights:!!s.lights,map:s.map||'city',braking:0,drifting:0,rev:0};
    }catch(e){}
    return{id:'lambo',x:46.5*T,y:39*T,vx:0,vy:0,spd:0,ang:-Math.PI/2,dir:'up',lights:0,map:'city',braking:0,drifting:0,rev:0};
  },
  spec(){return this.v?VBY[this.v.id]:null},
  outdoor(m){return !!(m&&(m.id=='city'||m.id=='plaza'||m.id=='park'||m.id=='home0'))},
  toggleCtrl(){
    this.ctrl=this.ctrl=='A'?'B':'A';
    this.save();this.syncSpd();
    UI.toast(this.ctrl=='A'?'🎮 Kiểu A: Dễ lái bám đường (WASD đi hướng nào rẽ hướng đó)':'🎡 Kiểu B: Vô-lăng thật (W ga · S phanh/lùi · A/D đánh lái)');
  },
  setShifter(g,silent){
    if(!['P','R','N','D'].includes(g))return;
    const prev=this.shifter;
    this.shifter=g;
    this.forceRev=(g=='R')?1:0;
    if(g=='P'&&this.v){this.v.spd=0;this.v.vx=0;this.v.vy=0}
    if(!silent&&prev!=g){
      VAUD.shift(g=='D'||g=='N');
      const msg={
        P:'🅿️ Cần số: P (Đỗ xe · Khóa phanh tay)',
        R:'🔙 Cần số: R (Số Lùi · Đèn lùi sáng)',
        N:'⚙️ Cần số: N (Số Mo · Đạp ga nẹt pô tại chỗ!)',
        D:'🚗 Cần số: D (Số Tiến 1→'+this.gearCap+')'
      }[g];
      UI.toast(msg);
    }
    this.syncSpd();
  },
  moveShifter(delta){
    const ord=['P','R','N','D'],i=ord.indexOf(this.shifter);
    const ni=Math.max(0,Math.min(3,i+delta));
    if(ni!=i)this.setShifter(ord[ni]);
  },
  setSignal(s){
    this.sig=(this.sig===s)?0:s;
    this.sigT=0;this.sigOn=this.sig?1:0;
    this.sigAng=this.v?this.v.ang:0;
    if(this.sig)VAUD.blink(1);
    const lb={0:'Tắt xi-nhan','-1':'◀ Bật Xi-nhan Trái','1':'▶ Bật Xi-nhan Phải','2':'⚠️ Bật Đèn Khẩn cấp (4 góc)'}[String(this.sig)];
    UI.toast(lb);
    this.syncSpd();
  },
  shiftUp(){
    if(this.shifter!='D'){this.setShifter('D');return}
    if(this.gearCap<5){this.gearCap++;VAUD.shift(1);UI.toast('⚙️ Lên Số tối đa: Số '+this.gearCap+(this.gearCap==5?' (Hết ga!)':''));this.syncSpd()}
  },
  shiftDown(){
    if(this.shifter!='D'){this.moveShifter(-1);return}
    if(this.gearCap>1){this.gearCap--;VAUD.shift(0);UI.toast('⚙️ Hạ Số tối đa: Số '+this.gearCap);this.syncSpd()}
    else{this.setShifter('R')}
  },
  setGear(n){
    this.shifter='D';this.forceRev=0;this.gearCap=Math.max(1,Math.min(5,n));VAUD.shift(1);
    UI.toast('⚙️ Cần số D · Giới hạn Số '+this.gearCap);this.syncSpd();
  },
  toggleReverse(on){
    const want=on===undefined?(this.shifter!='R'):!!on;
    this.setShifter(want?'R':'D');
  },
  hitType(x,y,dir,sp,ignoreDyn){
    const m=ENGINE.m;if(!m)return'wall';
    const b=playerVehBox(x,y,dir,sp);
    if(b[0]<8||b[2]>m.W-8||b[1]<8||b[3]+4>m.H-8)return'wall';
    const pts=[[b[0],b[1]],[b[2],b[1]],[b[0],b[3]],[b[2],b[3]],[x,b[1]],[x,b[3]]];
    for(const[cx,cy]of pts){
      if(m.ch){if(CITY.isWater(cx,cy))return'wall'}
      else{const k=(m.g[cy/T|0]||[])[cx/T|0];if(k==null||k=='h'||k=='q')return'wall'}
    }
    for(const c of m.sol)if(boxOverlap(b,c))return'wall';
    if(!ignoreDyn){
      if(m.cars)for(const c of m.cars)if(boxOverlap(b,aiCarBox(c)))return'car';
      if(m.ns)for(const n of m.ns){const nb=[n.x-7,n.y-8,n.x+7,n.y];if(boxOverlap(b,nb))return'npc'}
    }
    return 0;
  },
  hit(x,y,dir,sp){return !!this.hitType(x,y,dir,sp,false)},
  findSpot(tx,ty,sp,preferRoad){
    const m=ENGINE.m;if(!m)return[tx,ty];
    if(!this.hit(tx,ty,'right',sp)&&(!preferRoad||(m.g[ty/T|0]||[])[tx/T|0]=='a'))return[tx,ty];
    for(let r=1;r<=10;r++){
      for(let a=0;a<12;a++){
        const ag=a/12*6.283,nx=tx+Math.cos(ag)*r*22,ny=ty+Math.sin(ag)*r*22;
        if(!this.hit(nx,ny,'right',sp)){
          if(!preferRoad||r>3||(m.g[ny/T|0]||[])[nx/T|0]=='a')return[nx,ny];
        }
      }
    }
    return[tx,ty];
  },
  select(id){
    const sp=VBY[id];if(!sp)return;
    const m=ENGINE.m;
    if(!this.outdoor(m)){UI.toast('Hãy ra ngoài đường/sân nhà để gọi xe!');return}
    const p=ENGINE.p;
    if(this.inCar&&this.v){
      this.v.id=id;this.v.spd=Math.max(-sp.max*.22,Math.min(this.v.spd,sp.max*.58));
    }else{
      let gx=p.x,gy=p.y+28;
      if(m.id=='city'&&Math.hypot(p.x/T-HX,p.y/T-HY)<12){gx=(HX+3)*T;gy=(HY+2.6)*T}
      else if(m.id=='city'&&Math.hypot(p.x/T-38,p.y/T-61.5)<10){gx=38.5*T;gy=64.5*T}
      const[sx,sy]=this.findSpot(gx,gy,sp,m.id=='city');
      this.v={id,x:sx,y:sy,vx:0,vy:0,spd:0,ang:0,dir:'right',lights:LIGHTING.eff()!='day',map:m.id,braking:0,drifting:0,rev:0};
    }
    this.ensureObj();this.save();this.closeGar();this.syncSpd();
    UI.toast('🔑 Đã chọn '+sp.n+' · Bấm [E] gần xe để lái!');
  },
  ensureObj(){
    const m=ENGINE.m;if(!m||!this.outdoor(m))return;
    if(!m.objs.some(o=>o.k=='vskid'))m.objs.push({k:'vskid',x:0,y:0,o:{},w:1,h:1});
    let po=m.objs.find(o=>o.k=='pveh');
    if(this.v&&this.v.map==m.id){
      if(!po){po={k:'pveh',x:this.v.x,y:this.v.y,o:{},w:84,h:60};m.objs.push(po)}
      po.x=this.v.x;po.y=this.v.y;
    }else if(po){m.objs.splice(m.objs.indexOf(po),1)}
    CSGT.ensurePatrol(m);
  },
  /* ===== CỬA XE (chỉ ô tô 4 bánh): doorOpen = cửa trước, rearDoorOpen = cửa sau, doorHold = người chơi giữ mở bằng [O] ===== */
  doorT:0,doorHold:0,
  isCar(){return !!(this.inCar&&this.v&&!isBike(this.spec()))},
  kmhNow(){
    const v=this.v;if(!v)return 0;const sp=this.spec();
    return Math.round(Math.min(1,Math.abs(v.spd||0)/(sp.max*.58))*sp.kmh);
  },
  // Tọa độ thế giới của cửa trước (rear=0) / cửa sau (rear=1) để đặt người & thú cưng
  doorPos(rear){
    const v=this.v,sp=this.spec();if(!v)return[0,0];
    const[W,H]=vehDims(sp,v.dir),d=v.dir;
    if(d=='right'||d=='left'){const sg=d=='right'?1:-1;return[v.x+sg*W*(rear?-.14:.1),v.y+4]}
    return[v.x+(rear?1:-1)*(W/2+8),v.y-H*.3];
  },
  toggleDoor(){
    const v=this.v;if(!v||v.map!=ENGINE.m.id)return;
    const sp=this.spec();if(isBike(sp)){UI.toast('🚪 Xe máy không có cửa');return}
    if(this.inCar){if(this.kmhNow()>=8){UI.toast('🚪 Dừng xe (<8 km/h) mới mở được cửa');return}}
    else if(Math.hypot(ENGINE.p.x-v.x,ENGINE.p.y-v.y)>=64)return;
    this.doorHold=this.doorHold?0:1;this.doorT=0;
    v.doorOpen=v.rearDoorOpen=this.doorHold;
    VAUD.door(!!this.doorHold);
    UI.toast(this.doorHold?'🚪 Chế độ Mở cửa xe: BẬT ([O] để đóng)':'🚪 Đã đóng cửa xe');
    this.syncSpd();
  },
  setDoors(front,rear,autoCloseSec){
    const v=this.v;if(!v)return;
    if(!!v.doorOpen!=!!front||!!v.rearDoorOpen!=!!rear)VAUD.door(!!(front||rear));
    v.doorOpen=front?1:0;v.rearDoorOpen=rear?1:0;this.doorT=autoCloseSec||0;
  },
  stepDoors(dt){
    const v=this.v;if(!v||!(v.doorOpen||v.rearDoorOpen))return;
    if(this.doorHold||this.anim)return;   // đang bước vào xe: giữ cửa mở đến khi xong
    if(this.inCar&&Math.abs(v.spd||0)>5)this.doorT=Math.min(this.doorT,.001); // bắt đầu nhấn ga -> đóng ngay
    if(this.doorT>0){this.doorT-=dt;if(this.doorT>0)return}
    this.setDoors(0,0,0);
  },
  // Vẽ cánh cửa bật mở ~45° theo 4 hướng (g đã translate về tâm sprite)
  drawDoors(g,s,v,sp){
    if(isBike(sp)||!(v.doorOpen||v.rearDoorOpen))return;
    const hw=s.width/2,hh=s.height/2,d=v.dir,body=sp.c1,edge=shade(sp.c1,-52),glass='#bae6fd',inner=shade(sp.c1,-24);
    const poly=(pts,fill,stroke)=>{g.beginPath();pts.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));g.closePath();g.fillStyle=fill;g.fill();if(stroke){g.strokeStyle=stroke;g.lineWidth=1;g.stroke()}};
    if(d=='right'||d=='left'){
      const sg=d=='right'?1:-1,ty=-hh*.22,by=hh*.38,L=hw*.3;
      [[v.rearDoorOpen,-.1*hw*sg],[v.doorOpen,.36*hw*sg]].forEach(([on,hx])=>{
        if(!on)return;
        const fx=hx-sg*L*.7,dy=L*.5; // mép tự do: lùi ra sau và lệch về phía người xem
        poly([[hx,ty],[fx,ty+dy],[fx,by+dy],[hx,by]],body,edge);
        poly([[hx-sg*1,ty+2],[fx+sg*1,ty+dy+2],[fx+sg*1,ty+dy+(by-ty)*.42],[hx-sg*1,ty+(by-ty)*.42]],glass,edge);
        g.fillStyle=inner;g.fillRect(Math.min(hx,fx)+ (sg>0?0:0),by+dy-1,Math.abs(fx-hx),1); // gờ dưới cánh cửa
      });
    }else{
      // Nhìn trước/sau: cửa trước ở mép trái, cửa sau ở mép phải; cánh cửa bật chéo ra ngoài
      const fr=d=='down'?1:-1; // xe đi xuống: đầu xe ở đáy sprite
      [[v.doorOpen,-1,fr*hh*.12],[v.rearDoorOpen,1,-fr*hh*.2]].forEach(([on,side,yc])=>{
        if(!on)return;
        const xe=side*hw,xo=xe+side*9,y1=yc-7,y2=yc+7;
        poly([[xe,y1],[xo,y1-4],[xo,y2-4],[xe,y2]],body,edge);
        poly([[xe+side,y1+1],[xo-side,y1-2],[xo-side,yc-1],[xe+side,yc+1]],glass,edge);
      });
    }
  },
  // Đầu thú cưng ló ra cửa kính sau (hoặc ghế phụ xe mui trần)
  drawPetHeads(g,s,v,sp){
    const P=window.HAN_PETS;if(!P||!P.carPets||isBike(sp)||!this.inCar)return;
    const pets=P.carPets();if(!pets.length)return;
    const hw=s.width/2,hh=s.height/2,d=v.dir,conv=v.k=='conv'||sp.k=='conv',side=(d=='right'||d=='left'),sg=d=='right'?1:-1;
    pets.slice(0,2).forEach((pt,i)=>{
      let x,y;
      if(side){x=(conv?.1:-.38)*hw*sg-i*sg*7;y=-hh*(conv?.3:.26)}
      else{x=(conv?.32:.0)*hw+(i?-8:0);y=-hh*(conv?.12:.05)}
      const c1=pt.c1,c2=pt.c2,ac=pt.acc;
      R(g,x-4,y-4,8,7,c1);                           // đầu
      if(pt.type==='cat'){R(g,x-4,y-7,2,3,c1);R(g,x+2,y-7,2,3,c1);R(g,x-3,y-6,1,1,ac);R(g,x+2,y-6,1,1,ac)}
      else if(pt.type==='dog'){R(g,x-5,y-4,2,5,ac);R(g,x+3,y-4,2,5,ac);R(g,x-1,y-1,2,2,c2)}
      else if(pt.type==='bird'){R(g,x-1,y-6,2,2,c1);R(g,x+(sg>0?4:-6),y-2,2,1,ac)}
      else{R(g,x-4,y-7,2,3,c1);R(g,x+2,y-7,2,3,c1)}
      R(g,x-2,y-2,1,1,'#2b2030');R(g,x+1,y-2,1,1,'#2b2030'); // mắt
    });
  },
  anim:null,
  mount(){
    if(!this.v||this.v.map!=ENGINE.m.id||this.anim||this.inCar)return;
    ENGINE.p.sit=0;ITM.closeRead();UI.menuClose();this.closeGar();
    const sp=this.spec();
    if(isBike(sp)){this._finishMount(0);return}   // xe máy: không có cửa -> lên thẳng
    // Ô tô: mở cửa trước (+ cửa sau nếu có thú cưng), người trượt/bước nhanh ~0.25s tới đúng tọa độ cửa trước rồi mới vào khoang
    const P=window.HAN_PETS,pets=!!(P&&P.hasFollowers&&P.hasFollowers());
    this.setDoors(1,pets,0);
    if(pets)P.board();
    const p=ENGINE.p,fp=this.doorPos(0);
    this.anim={kind:'in',t:0,dur:.25,x0:p.x,y0:p.y,x1:fp[0],y1:fp[1],pets};
    if(typeof p.dir=='number'){const dx=fp[0]-p.x,dy=fp[1]-p.y;p.dir=Math.abs(dx)>Math.abs(dy)?(dx<0?2:3):(dy<0?1:0)}
    p.mv=1;
  },
  stepAnim(dt){
    const a=this.anim;if(!a)return;
    const p=ENGINE.p,v=this.v;
    if(!v||v.map!=ENGINE.m.id){this.anim=null;p.mv=0;if(v)this.setDoors(0,0,0);return}
    a.t+=dt;const k=Math.min(1,a.t/a.dur),e=k*k*(3-2*k);
    p.x=a.x0+(a.x1-a.x0)*e;p.y=a.y0+(a.y1-a.y0)*e;p.mv=k<1?1:0;
    if(k>=1){this.anim=null;this._finishMount(a.pets)}
  },
  _finishMount(pets){
    const v=this.v;if(!v)return;
    this.inCar=1;this.shifter='D';this.forceRev=0;this.gearCap=5;this.nRev=0;
    ENGINE.p.sit=0;ENGINE.p.mv=0;ENGINE.p.x=v.x;ENGINE.p.y=v.y;
    if(!isBike(this.spec()))this.setDoors(1,pets,this.doorHold?0:.3);   // vào xong -> tự đóng cửa sau ~0.3s
    if(LIGHTING.eff()!='day')v.lights=1;
    const sp=this.spec();
    if(sp.snd=='rev')VAUD.rev(sp.pitch*.85);else VAUD.horn(sp.pitch);
    $('#hint').style.display='none';
    this.syncSpd();
    UI.toast('🚗 Lái '+sp.n+' · Đề-pa êm, giữ ga sang số 1→5 · [R] Lùi · [C] Đổi kiểu lái');
  },
  dismount(){
    if(!this.inCar||!this.v||this.anim)return;
    this.inCar=0;this.shifter='P';this.forceRev=0;this.sig=0;this.sigOn=0;this.nRev=0;this.v.vx=this.v.vy=this.v.spd=0;this.v.braking=0;this.v.drifting=0;this.v.rev=0;
    const p=ENGINE.p,v=this.v,sp=this.spec(),vb=vehBodyBox(v.x,v.y,v.dir,sp);
    const offs=[[0,22],[0,-26],[-30,0],[30,0],[-24,20],[24,20],[-24,-22],[24,-22]];
    const car=!isBike(sp);
    if(car){ // mở cả hai cửa: người bước ra cạnh cửa trước, thú cưng nhảy xuống từ cửa sau
      const fp=this.doorPos(0),hz=(v.dir=='right'||v.dir=='left');
      // mép NGOÀI cửa trước: xe ngang -> lùi xuống dưới thân xe; xe dọc doorPos đã nằm ngoài thân sẵn
      offs.unshift([fp[0]-v.x,(hz?vb[3]+8:fp[1])-v.y]);
      this.setDoors(1,(window.HAN_PETS&&HAN_PETS.hasRiders&&HAN_PETS.hasRiders())?1:0,this.doorHold?0:.6);   // đóng cửa lại sau 0.6s
      if(window.HAN_PETS&&HAN_PETS.unboard)HAN_PETS.unboard();
    }
    let placed=0;
    for(const[ox,oy]of offs){
      const px=v.x+ox,py=v.y+oy,pb=[px-6,py-5,px+6,py];
      if(!boxOverlap(pb,vb)&&!ENGINE.hit(px,py)){p.x=px;p.y=py;placed=1;break}
    }
    if(!placed){p.x=v.x;p.y=vb[3]+10}
    if(!matchMedia('(pointer:coarse)').matches)$('#hint').style.display='block';
    this.save();this.syncSpd();UI.toast('🅿️ Đã đậu '+this.spec().n);
  },
  toggleLights(){
    if(!this.v)return;
    this.v.lights=!this.v.lights;this.save();this.syncSpd();
    ITM.snd(this.v.lights?740:520,.05,'sine',.06);
    UI.toast(this.v.lights?'💡 Đèn pha: BẬT':'💡 Đèn pha: TẮT');
  },
  honkOrRev(){
    if(!this.v||this.revCd>0)return;
    const sp=this.spec(),v=this.v,A=anchors(v,sp);
    this.revCd=.38;
    if(sp.snd=='rev'){
      VAUD.rev(sp.pitch);
      A.exhaust.forEach(([ex,ey,dx,dy])=>{
        for(let i=0;i<7;i++){
          const perp=(Math.random()-.5)*28,spd=36+Math.random()*54;
          this.fx.push({x:ex,y:ey,vx:dx*spd+(-dy)*perp,vy:dy*spd+dx*perp-4,t:.32+Math.random()*.24,max:.56,c:i<4?(i%2?'#ff9a2e':'#fff07a'):'#dcd8d0',sz:i<4?3:4});
        }
      });
      UI.toast('🔥 '+sp.n+' nẹt pô GẦM VANG!');
    }else{
      VAUD.horn(sp.pitch);
      const[hx,hy]=A.horn;
      this.waves.push({x:hx,y:hy,r:6,t:.55,max:.55,c:'#f5d86a'});
      setTimeout(()=>{if(this.v)this.waves.push({x:hx,y:hy,r:6,t:.55,max:.55,c:'#fff4de'})},140);
      UI.toast('📯 '+sp.n+': Bíp bíp!');
    }
    const m=ENGINE.m;
    if(m&&m.ns){
      for(const n of m.ns){
        const d=Math.hypot(n.x-v.x,n.y-v.y);
        if(d<115){
          n.pz=Math.max(n.pz||0,1.4);n.dir=v.x<n.x?2:3;
          if(!ENGINE.bub)ENGINE.bub={s:NPC_REACT_FLEX[Math.random()*NPC_REACT_FLEX.length|0],x:n.x,y:n.y,t:2.6,n:n.n};
          break;
        }
      }
    }
  },
  onAsphalt(x,y){
    const m=ENGINE.m;if(!m)return 0;
    // Gara trong nhà (home0) & lối trước cửa Nhà số 01 được tính như mặt đường êm
    if(m.id=='home0'&&x>=1*T&&x<=8*T&&y>=10*T&&y<=17.5*T)return 1;
    if(m.id=='city'&&Math.abs(x-(HX+.5)*T)<2.5*T&&y>=(HY-.5)*T&&y<=(HY+3.5)*T)return 1;
    if(m.ch&&CITY.isRoad(x,y))return 1;
    const tx=x/T|0,ty=y/T|0;
    if(!m.ch&&(m.g[ty]||[])[tx]=='a')return 1;
    try{const s=JSON.parse(localStorage.getItem('han_build')||'null');if(s&&s.paths&&s.paths.some(p=>p[0]==m.id&&p[1]==tx&&p[2]==ty&&p[3]==20))return 1}catch(e){}
    return 0;
  },
  stepNpcs(dt){
    const m=ENGINE.m;if(!m||!m.ns||!this.v||this.v.map!=m.id)return;
    const v=this.v,sp=this.spec(),vb=playerVehBox(v.x,v.y,v.dir,sp),moving=this.inCar&&Math.abs(v.spd)>20;
    for(const n of m.ns){
      const dx=n.x-v.x,dy=n.y-v.y,dist=Math.hypot(dx,dy);
      if(moving&&dist<74){
        const ca=Math.cos(v.ang)*(v.spd<0?-1:1),sa=Math.sin(v.ang)*(v.spd<0?-1:1);
        const fwd=dx*ca+dy*sa;
        if(fwd>-8||dist<44){
          n.pz=Math.max(n.pz||0,1.1);
          const side=(dx*(-sa)+dy*ca)>=0?1:-1;
          const sx=(-sa*side)*48*dt,sy=(ca*side)*48*dt;
          const nx=n.x+sx,ny=n.y+sy,nb=[nx-7,ny-8,nx+7,ny];
          if(!ENGINE.hit(nx,ny)&&!(m.ch&&CITY.isRoad(nx,ny))&&!boxOverlap(nb,vb)){n.x=nx;n.y=ny;n.mv=1}
          n.dir=v.x<n.x?2:3;
          if(dist<56&&!ENGINE.bub&&Math.random()<dt*2.5){
            ENGINE.bub={s:NPC_REACT_FAST[Math.random()*NPC_REACT_FAST.length|0],x:n.x,y:n.y,t:2.4,n:n.n};
          }
        }
      }else if(!moving&&dist<44){
        const nb=[n.x-7,n.y-8,n.x+7,n.y];
        if(boxOverlap(nb,[vb[0]-4,vb[1]-4,vb[2]+4,vb[3]+4])){
          const push=dist>1?1/dist:1;
          const nx=n.x+dx*push*30*dt,ny=n.y+dy*push*30*dt;
          if(!ENGINE.hit(nx,ny)&&!(m.ch&&CITY.isRoad(nx,ny))){n.x=nx;n.y=ny}
        }
      }
    }
  },
  /* BÁM DÍNH NGUYÊN LÀN ĐƯỜNG: chỉ giữ thẳng góc xe theo đúng mạch đường (không kéo lệch ra mép ngoài, vượt lên/đổi làn tự do!) */
  roadStick(v,dt,strength,steering){
    if(ENGINE.m&&ENGINE.m.ch&&this.onAsphalt(v.x,v.y)){
      const nr=GEO.nearestRoad(v.x,v.y,v.ang);
      if(nr&&nr.d<68){
        const dot=Math.cos(v.ang)*nr.p.tx+Math.sin(v.ang)*nr.p.ty;
        const sgn=dot>=0?1:-1,tx=nr.p.tx*sgn,ty=nr.p.ty*sgn;
        const roadAng=Math.atan2(ty,tx);
        const diff=Math.atan2(Math.sin(roadAng-v.ang),Math.cos(roadAng-v.ang));
        // Chỉ dính khi xe đang hướng thẳng cùng mạch đường (~30°), giữ nguyên vị trí làn hiện tại
        if(Math.abs(diff)<0.52){
          v.ang+=diff*Math.min(1,dt*Math.max(10,strength));
          return;
        }
      }
    }
    const snapped=Math.round(v.ang/(Math.PI/2))*(Math.PI/2);
    const diff=Math.atan2(Math.sin(snapped-v.ang),Math.cos(snapped-v.ang));
    if(Math.abs(diff)<0.35)v.ang+=diff*Math.min(1,dt*strength);
  },
  /* Tính cấp số hiện tại (1..5) theo tỉ lệ tốc độ -> trả về [số, hệ số lực kéo] */
  gearInfo(absSpd,fullMax){
    const r=absSpd/Math.max(1,fullMax);
    let g=1;
    for(let i=1;i<=5;i++)if(r>GEAR_CAPS[i-1]+.01)g=i;
    g=Math.min(g,this.gearCap);
    return[g,GEAR_TORQ[g]];
  },
  step(dt){
    if(this.revCd>0)this.revCd-=dt;
    if(this.bumpCd>0)this.bumpCd-=dt;
    if(this.pedCd>0)this.pedCd-=dt;
    if(this.shake>0)this.shake=Math.max(0,this.shake-dt);
    this.fx.forEach(f=>{f.x+=f.vx*dt;f.y+=f.vy*dt;f.vx*=.92;f.vy*=.92;f.t-=dt});
    this.fx=this.fx.filter(f=>f.t>0);
    this.waves.forEach(w=>{w.r+=52*dt;w.t-=dt});
    this.waves=this.waves.filter(w=>w.t>0);
    this.skids.forEach(s=>s.t-=dt);
    this.skids=this.skids.filter(s=>s.t>0);
    this.stepNpcs(dt);
    this.stepDoors(dt);
    CSGT.step(dt);

    const nt=LIGHTING.eff()!='day';
    if(nt&&!this.lastNight&&this.v&&this.inCar){this.v.lights=1;this.syncSpd()}
    this.lastNight=nt;
    if(!this.inCar||!this.v)return;

    const v=this.v,sp=this.spec(),m=ENGINE.m;
    // Nếu CSGT vừa tuýt còi yêu cầu dừng kiểm tra -> phanh giữ ngắn 1.5s
    if(CSGT.holdT>0){
      v.spd*=.85;v.vx*=.85;v.vy*=.85;v.braking=1;this.syncSpd(this.onAsphalt(v.x,v.y));return;
    }

    const kx=(ENGINE.keys.d||ENGINE.keys.ArrowRight?1:0)-(ENGINE.keys.a||ENGINE.keys.ArrowLeft?1:0)+ENGINE.joy.x;
    const ky=(ENGINE.keys.s||ENGINE.keys.ArrowDown?1:0)-(ENGINE.keys.w||ENGINE.keys.ArrowUp?1:0)+ENGINE.joy.y;
    const inLen=Math.hypot(kx,ky),hasIn=inLen>.15;
    const hb=!!(ENGINE.keys[' ']||this.spaceHold);
    const road=this.onAsphalt(v.x,v.y);

    // Tốc độ tối đa dễ kiểm soát hơn (~58% bản gốc), trên vỉa hè giới hạn chậm 32% để đậu xe an toàn
    const fullMax=sp.max*.58;
    const fuelFactor=(window.HAN_WALLET&&window.HAN_WALLET.getFuel?window.HAN_WALLET.getFuel():100)<=0?.30:1;
    const roadCap=fullMax*GEAR_CAPS[this.gearCap];
    const maxF=(road?roadCap:Math.min(roadCap,fullMax*.32))*fuelFactor;
    const maxR=fullMax*(road?.26:.22)*fuelFactor;

    // Đường cong tăng tốc: LÚC ĐẦU CHẬM (số 1-2 đầm tay), LÚC SAU PHÓNG NHANH (số 3-5 vọt mạnh)
    const[curG,torq]=this.gearInfo(Math.abs(v.spd),fullMax);
    if(v.spd>8&&curG!=this.gearCur&&this.gearCur>0){
      VAUD.shift(curG>this.gearCur);
      // Khi sang số cao (3->4->5) trên siêu xe/PKL: phụt nhẹ 1 chút khói bô
      if(curG>this.gearCur&&curG>=4&&sp.snd=='rev'){
        const A=anchors(v,sp);
        A.exhaust.forEach(([ex,ey,dx,dy])=>this.fx.push({x:ex,y:ey,vx:dx*32,vy:dy*32-4,t:.25,max:.25,c:'#ffcf70',sz:3}));
      }
    }
    this.gearCur=v.spd>4?curG:0;
    const baseAcc=sp.accR*.46*torq; // đề-pa cực êm, càng lên số cao càng bứt tốc mạnh!

    if(this.parkWarnCd>0)this.parkWarnCd-=dt;
    // Nhịp nháy xi-nhan (0.42s) + tiếng tách-tách rơ-le + tự tắt sau khi rẽ xong góc > 70°
    if(this.sig){
      this.sigT+=dt;
      if(this.sigT>=.42){
        this.sigT=0;this.sigOn=this.sigOn?0:1;
        VAUD.blink(this.sigOn);
        this.syncSigUI();
      }
      if((this.sig==-1||this.sig==1)&&Math.abs(v.spd)>24){
        const turned=Math.abs(Math.atan2(Math.sin(v.ang-this.sigAng),Math.cos(v.ang-this.sigAng)));
        if(turned>1.22){this.sig=0;this.sigOn=0;this.syncSigUI()}
      }
    }else if(this.sigOn){this.sigOn=0;this.syncSigUI()}

    v.braking=0;v.drifting=0;this.nRev=Math.max(0,this.nRev-dt*2.4);

    if(this.shifter=='P'){
      // Số P (Đỗ xe): Khóa phanh tay hoàn toàn
      v.braking=1;v.spd=0;v.vx=0;v.vy=0;
      if(hasIn&&this.parkWarnCd<=0){this.parkWarnCd=2.2;UI.toast('🅿️ Đang gài số P (Đỗ) — bấm [J] hoặc [R] để gạt cần số!')}
    }else if(this.shifter=='N'){
      // Số N (Mo): Xe trôi tự do, đạp ga chỉ nẹt pô / vọt vòng tua RPM tại chỗ!
      if(v.spd>0)v.spd=Math.max(0,v.spd-65*dt);
      else if(v.spd<0)v.spd=Math.min(0,v.spd+65*dt);
      if(hasIn){
        this.nRev=Math.min(1,this.nRev+dt*4.5);
        if(this.revCd<=0&&this.nRev>.75)this.honkOrRev();
      }
    }else if(hb){
      v.braking=1;
      if(v.spd>0)v.spd=Math.max(0,v.spd-320*dt);
      else v.spd=Math.min(0,v.spd+320*dt);
      if(Math.abs(v.spd)>40){
        v.drifting=1;
        if(this.ctrl=='B'){
          if(Math.abs(kx)>.15)v.ang+=kx*sp.trn*.65*dt*(v.spd>=0?1:-1);
        }else if(hasIn){
          const ta=Math.atan2(ky,kx),da=Math.atan2(Math.sin(ta-v.ang),Math.cos(ta-v.ang));
          v.ang+=Math.sign(da)*Math.min(Math.abs(da),sp.trn*1.15*dt);
        }
        const A=anchors(v,sp);
        if(road){
          A.wheels.forEach(([wx,wy])=>this.skids.push({x:wx,y:wy,t:4.5}));
          if(this.skids.length>260)this.skids.splice(0,this.skids.length-260);
        }
        A.wheels.forEach(([wx,wy])=>{
          this.fx.push({x:wx+(Math.random()-.5)*4,y:wy+(Math.random()-.5)*3,vx:-A.ldx*16+(Math.random()-.5)*14,vy:-A.ldy*16-9-Math.random()*8,t:.45+Math.random()*.25,max:.7,c:'#f2f0ec',sz:4});
        });
        if(ENGINE.t-this.lastDriftSnd>.24){this.lastDriftSnd=ENGINE.t;VAUD.drift()}
      }
    }else if(this.ctrl=='B'){
      /* ===== KIỂU B: VÔ-LĂNG NHẠY & MƯỢT (W ga · S phanh/lùi · A/D đánh lái) ===== */
      let throt=-ky;const steer=kx;
      // Chỉ bấm A/D (hoặc ←/→): tự nhấn ga nhẹ để xe chạy luôn, không đứng yên xoay tại chỗ
      if(!this.forceRev&&Math.abs(steer)>.15&&Math.abs(throt)<=.15&&v.spd>=-6)throt=.7;
      if(this.forceRev){
        if(Math.abs(throt)>.15||Math.abs(steer)>.15){
          if(v.spd>4){v.braking=1;v.spd=Math.max(0,v.spd-420*dt)}
          else{v.braking=1;v.spd=Math.max(-maxR,v.spd-sp.accR*.45*dt)}
        }else v.spd=Math.min(0,v.spd+220*dt);
      }else if(throt>.15){
        if(v.spd<-6){v.braking=1;v.spd=Math.min(0,v.spd+420*dt)}
        else{
          if(v.spd<maxF)v.spd=Math.min(maxF,v.spd+baseAcc*1.2*throt*dt);
          else v.spd=Math.max(maxF,v.spd-240*dt);
        }
      }else if(throt<-.15){
        if(v.spd>6){v.braking=1;v.spd=Math.max(0,v.spd-460*dt)}
        else{v.braking=1;v.spd=Math.max(-maxR,v.spd+sp.accR*.42*throt*dt)}
      }else{
        if(v.spd>0)v.spd=Math.max(0,v.spd-(road?160:220)*dt);
        else if(v.spd<0)v.spd=Math.min(0,v.spd+(road?180:240)*dt);
      }
      if(Math.abs(steer)>.15){
        const spdFactor=Math.min(1,Math.abs(v.spd)/28+.3);
        v.ang+=steer*sp.trn*.95*spdFactor*(v.spd<-4?-1:1)*dt;
      }else if(road&&Math.abs(v.spd)>20){
        this.roadStick(v,dt,3.2,false);
      }
    }else{
      /* ===== KIỂU A: SIÊU DỄ LÁI (Bấm hướng nào cua mượt hướng đó · Số R lùi đánh lái tự do) ===== */
      if(this.forceRev){
        // Đang gài cần số R: giữ W/S lùi êm, giữ A/D xoay đuôi xe tự do
        if(hasIn){
          v.braking=1;
          v.spd=Math.max(-maxR,v.spd-sp.accR*.45*dt);
          if(Math.abs(kx)>.15)v.ang-=kx*sp.trn*.78*dt;
        }else v.spd=Math.min(0,v.spd+220*dt);
      }else if(hasIn){
        const ta=Math.atan2(ky,kx);
        const da=Math.atan2(Math.sin(ta-v.ang),Math.cos(ta-v.ang));
        const absDa=Math.abs(da);
        if(v.spd<-4){
          v.spd=Math.min(0,v.spd+440*dt);
        }else if(absDa>2.45&&v.spd>48){
          // Đang phóng nhanh mà bấm ngược lại: phanh gấp cực ăn rồi quay đầu mượt (không nhảy số lùi nhầm!)
          v.braking=1;
          v.spd=Math.max(0,v.spd-520*dt);
          v.ang+=Math.sign(da||1)*Math.min(absDa,11.5*dt);
        }else{
          // Cua cực nhạy & mượt (11.5 rad/s), tự hãm nhẹ khi cua gắt để không văng khỏi ngã tư
          const trn=Math.max(10.5,sp.trn*2.4);
          v.ang+=Math.sign(da)*Math.min(absDa,trn*dt);
          const turnCap=absDa>.75?Math.max(55,maxF*.68):maxF;
          if(v.spd<turnCap)v.spd=Math.min(turnCap,v.spd+baseAcc*1.25*dt);
          else v.spd=Math.max(turnCap,v.spd-260*dt);
        }
      }else{
        // Nhả phím dừng êm gọn, không trôi quá đà
        if(v.spd>0)v.spd=Math.max(0,v.spd-(road?185:240)*dt);
        else if(v.spd<0)v.spd=Math.min(0,v.spd+(road?200:250)*dt);
      }
    }
    v.rev=v.spd<-3||this.forceRev?1:0;

    // Tiếng bíp lùi xe khi đang lùi
    if(v.spd<-4){
      this.revBeepT-=dt;
      if(this.revBeepT<=0){this.revBeepT=.55;VAUD.revBeep()}
    }else this.revBeepT=0;

    // Bám mặt đường rất chắc khi chạy bình thường (grip=14), trượt ngang khi Drift (grip=2.6)
    const tx=Math.cos(v.ang)*v.spd,ty=Math.sin(v.ang)*v.spd,grip=v.drifting?2.8:22;
    v.vx+=(tx-v.vx)*Math.min(1,dt*grip);
    v.vy+=(ty-v.vy)*Math.min(1,dt*grip);
    if(Math.abs(v.spd)<1&&!hasIn){v.vx*=.75;v.vy*=.75}

    // Chuyển mặt sắc nét 4 chiều (up / down / left / right)
    const ax=Math.abs(Math.cos(v.ang)),ay=Math.abs(Math.sin(v.ang));
    let nextDir=v.dir;
    if(ax>ay+.12)nextDir=Math.cos(v.ang)>=0?'right':'left';
    else if(ay>ax+.12)nextDir=Math.sin(v.ang)>=0?'down':'up';
    if(nextDir!=v.dir)v.dir=nextDir;

    if(Math.abs(v.spd)>5)this.wPhase+=Math.abs(v.spd)*dt*.11;

    let nx=v.x+v.vx*dt,ny=v.y+v.vy*dt;

    // Va chạm thật với tường/cây, xe AI & người đi bộ + trượt mép mềm
    let hx=this.hitType(nx,v.y,v.dir,sp,false);
    if(!hx){v.x=nx}
    else if(hx=='wall'&&Math.abs(v.vy)<18){
      if(!this.hit(nx,v.y+4,v.dir,sp)){v.x=nx;v.y+=4;hx=0}
      else if(!this.hit(nx,v.y-4,v.dir,sp)){v.x=nx;v.y-=4;hx=0}
      else{v.vx=0;v.spd*=.4}
    }else{
      v.vx=0;
      if(hx=='npc'){v.spd=0;v.braking=1}else v.spd*=.22;
    }

    let hy=this.hitType(v.x,ny,v.dir,sp,false);
    if(!hy){v.y=ny}
    else if(hy=='wall'&&Math.abs(v.vx)<18){
      if(!this.hit(v.x+4,ny,v.dir,sp)){v.x+=4;v.y=ny;hy=0}
      else if(!this.hit(v.x-4,ny,v.dir,sp)){v.x-=4;v.y=ny;hy=0}
      else{v.vy=0;v.spd*=.4}
    }else{
      v.vy=0;
      if(hy=='npc'){v.spd=0;v.braking=1}else v.spd*=.22;
    }

    const hitKind=hx||hy;
    if(hitKind=='car'&&this.bumpCd<=0){
      this.bumpCd=.5;this.shake=.22;VAUD.bump();
      CSGT.cite('Va chạm phương tiện đang lưu thông!',10);
    }else if(hitKind=='npc'&&this.pedCd<=0){
      this.pedCd=1.2;UI.toast('🛑 Phanh tự động: Nhường người đi bộ!');
    }

    ENGINE.p.x=v.x;ENGINE.p.y=v.y;ENGINE.p.mv=0;ENGINE.p.sit=0;
    // CHẠY XE ĐÂM THẲNG VÀO NHÀ SỐ 01 -> TỰ ĐỘNG VÀO GARA TRONG NHÀ!
    if(m.id=='city'&&!ENGINE.fade.ph&&Math.abs(v.x-(HX+.5)*T)<42&&v.y<(HY+1.35)*T&&v.y>(HY-.6)*T&&v.spd>4){
      this.enterGarage=1;v.spd=0;v.vx=0;v.vy=0;
      ENGINE.go('home0',4.5,14.5);
      return;
    }
    // LÁI XE TỪ GARA TRONG NHÀ RA CỬA CUỐN (y >= 16.3*T) -> RA PHỐ NGAY TRƯỚC NHÀ SỐ 01!
    if(m.id=='home0'&&!ENGINE.fade.ph&&v.x>=1.5*T&&v.x<=7.5*T&&v.y>=16.2*T&&Math.abs(v.spd)>4){
      this.exitGarage=1;v.spd=0;v.vx=0;v.vy=0;
      ENGINE.go('city',HX+.5,HY+2.8);
      return;
    }
    const po=m.objs.find(o=>o.k=='pveh');if(po){po.x=v.x;po.y=v.y}
    this.syncSpd(road);
  },
  drawSkids(g){
    if(!this.skids.length)return;
    for(const s of this.skids){
      g.fillStyle='rgba(20,18,26,'+Math.min(.42,s.t*.11).toFixed(2)+')';
      g.fillRect(s.x-1,s.y-1,3,3);
    }
  },
  drawVeh(g,o,t){
    if(!this.v)return;
    const v=this.v,sp=this.spec(),wf=(this.inCar&&Math.abs(v.spd)>5)?(this.wPhase|0)&1:0;
    const s=getVehSpr(sp,v.dir,this.inCar,wf);
    const ox=42-(s.width>>1),oy=60-s.height;
    const vib=this.inCar&&Math.abs(v.spd)>10?((t*24|0)%2?0:-1):0;
    // Nghiêng thân xe mượt theo đúng độ nghiêng của đường cong / đường chéo
    const baseA=v.dir=='right'?0:(v.dir=='left'?Math.PI:(v.dir=='down'?Math.PI/2:-Math.PI/2));
    const tilt=Math.max(-.55,Math.min(.55,Math.atan2(Math.sin(v.ang-baseA),Math.cos(v.ang-baseA))));
    g.save();
    g.translate(42,60-s.height/2+vib);
    if(Math.abs(tilt)>.03)g.rotate(tilt);
    g.fillStyle='rgba(18,14,30,0.34)';
    g.beginPath();g.ellipse(0,s.height/2-2,(s.width>>1)-2,5,0,0,6.3);g.fill();
    g.drawImage(s,-s.width/2,-s.height/2);
    if(this.inCar&&(v.braking||v.rev)){
      const col=v.rev?'#ffffff':'#ff2a2a';
      const sx=-s.width/2,sy=-s.height/2;
      if(v.dir=='right')R(g,sx+1,sy+15,4,6,col);
      else if(v.dir=='left')R(g,sx+s.width-5,sy+15,4,6,col);
      else if(v.dir=='up'){
        if(isBike(sp))R(g,-3,sy+21,6,4,col);
        else{R(g,sx+4,sy+s.height-12,8,4,col);R(g,sx+s.width-12,sy+s.height-12,8,4,col)}
      }
    }
    // Đèn xi-nhan vàng cam nhấp nháy trực tiếp trên thân xe (đủ 4 mặt up/down/left/right)
    if(this.sig&&this.sigOn){
      const sx=-s.width/2,sy=-s.height/2,L=(this.sig==-1||this.sig==2),Rt=(this.sig==1||this.sig==2);
      const col='#ffb020',hi='#fff3b0';
      if(v.dir=='down'){
        // Nhìn từ trước: Trái của tài xế là bên PHẢI màn hình, Phải của tài xế là bên TRÁI màn hình
        if(L){R(g,sx+s.width-8,sy+s.height-13,5,4,col);R(g,sx+s.width-7,sy+s.height-12,3,2,hi)}
        if(Rt){R(g,sx+3,sy+s.height-13,5,4,col);R(g,sx+4,sy+s.height-12,3,2,hi)}
      }else if(v.dir=='up'){
        // Nhìn từ sau: Trái của tài xế là bên TRÁI màn hình, Phải là bên PHẢI màn hình
        if(L){R(g,sx+3,sy+s.height-12,5,4,col);R(g,sx+4,sy+s.height-11,3,2,hi)}
        if(Rt){R(g,sx+s.width-8,sy+s.height-12,5,4,col);R(g,sx+s.width-7,sy+s.height-11,3,2,hi)}
      }else if(v.dir=='right'){
        // Chạy sang phải: phía trước bên phải, phía sau bên trái
        if(L||Rt){R(g,sx+s.width-6,sy+14,5,4,col);R(g,sx+2,sy+14,5,4,col);R(g,sx+s.width-5,sy+15,3,2,hi);R(g,sx+3,sy+15,3,2,hi)}
      }else if(v.dir=='left'){
        if(L||Rt){R(g,sx+1,sy+14,5,4,col);R(g,sx+s.width-7,sy+14,5,4,col);R(g,sx+2,sy+15,3,2,hi);R(g,sx+s.width-6,sy+15,3,2,hi)}
      }
    }
    this.drawDoors(g,s,v,sp);
    this.drawPetHeads(g,s,v,sp);
    g.restore();
  },
  drawFx(g){
    CSGT.drawLights(g,ENGINE.t);
    const m=ENGINE.m;if(!m||!this.v||this.v.map!=m.id)return;
    const v=this.v,sp=this.spec(),bike=isBike(sp),mode=LIGHTING.eff(),A=anchors(v,sp);
    if(v.lights){
      const night=mode=='night',str=night?.54:(mode=='sunset'?.35:.15);
      const ca=Math.cos(v.ang),sa=Math.sin(v.ang),px=-sa,py=ca;
      const len=bike?118:142,spread=bike?20:30;
      g.save();g.globalCompositeOperation='lighter';
      A.lights.forEach(([ox,oy])=>{
        const ex=ox+ca*len,ey=oy+sa*len;
        const gr=g.createLinearGradient(ox,oy,ex,ey);
        gr.addColorStop(0,'rgba('+(bike?'215,248,255':'255,244,190')+','+str+')');
        gr.addColorStop(.6,'rgba('+(bike?'170,228,255':'255,225,140')+','+(str*.42)+')');
        gr.addColorStop(1,'rgba(255,220,140,0)');
        g.fillStyle=gr;
        g.beginPath();g.moveTo(ox,oy);g.lineTo(ex+px*spread,ey+py*spread);g.lineTo(ex-px*spread,ey-py*spread);g.closePath();g.fill();
      });
      g.restore();
    }
    if(this.inCar&&(v.braking||v.rev)){
      g.save();g.globalCompositeOperation='lighter';
      A.tails.forEach(([rx,ry])=>{
        const gr=g.createRadialGradient(rx,ry,1,rx,ry,18);
        if(v.rev){gr.addColorStop(0,'rgba(255,255,255,.85)');gr.addColorStop(1,'rgba(220,235,255,0)')}
        else{gr.addColorStop(0,'rgba(255,48,38,.9)');gr.addColorStop(1,'rgba(255,30,20,0)')}
        g.fillStyle=gr;g.fillRect(rx-18,ry-18,36,36);
      });
      g.restore();
    }
    // Quầng sáng vàng cam đèn xi-nhan (có Strict Viewport Culling)
    if(this.sig&&this.sigOn){
      const cx=ENGINE.cam.x|0,cy=ENGINE.cam.y|0;
      if(v.x+60>cx&&v.x-60<cx+VW&&v.y+60>cy&&v.y-60<cy+VH){
        const ca=Math.cos(v.ang),sa=Math.sin(v.ang),rx=-sa,ry=ca;
        const pts=[];
        if(this.sig==-1||this.sig==2)pts.push([v.x+ca*16-rx*11,v.y+sa*16-ry*11-8],[v.x-ca*16-rx*11,v.y-sa*16-ry*11-8]);
        if(this.sig==1||this.sig==2)pts.push([v.x+ca*16+rx*11,v.y+sa*16+ry*11-8],[v.x-ca*16+rx*11,v.y-sa*16+ry*11-8]);
        g.save();g.globalCompositeOperation='lighter';
        pts.forEach(([px,py])=>{
          const gr=g.createRadialGradient(px,py,1,px,py,16);
          gr.addColorStop(0,'rgba(255,180,35,.92)');gr.addColorStop(1,'rgba(255,140,0,0)');
          g.fillStyle=gr;g.fillRect(px-16,py-16,32,32);
        });
        g.restore();
      }
    }
    for(const f of this.fx){
      g.globalAlpha=Math.max(0,f.t/f.max);
      R(g,f.x-f.sz/2,f.y-f.sz/2,f.sz,f.sz,f.c);
    }
    g.globalAlpha=1;
    for(const w of this.waves){
      g.save();g.strokeStyle=w.c;g.globalAlpha=Math.max(0,w.t/w.max);g.lineWidth=1.5;
      g.beginPath();g.arc(w.x,w.y,w.r,0,6.28);g.stroke();g.restore();
    }
  },
  syncSigUI(){
    const bl=$('#bSigL'),br=$('#bSigR'),bh=$('#bSigH');
    if(!bl)return;
    bl.classList.toggle('lit',!!(this.sigOn&&(this.sig==-1||this.sig==2)));
    br.classList.toggle('lit',!!(this.sigOn&&(this.sig==1||this.sig==2)));
    bh.classList.toggle('lit',!!(this.sigOn&&this.sig==2));
  },
  syncSpd(road){
    const bar=$('#spd'),sh=$('#shifter');
    if(!this.inCar||!this.v){bar.classList.remove('on');if(sh)sh.classList.remove('on');CSGT.tlHide();return}
    bar.classList.add('on');
    {const bd=$('#bDoor');if(bd){const car=!isBike(this.spec());bd.style.display=car?'':'none';bd.classList.toggle('lit',!!this.doorHold);bd.classList.toggle('on',!!this.doorHold)}}
    if(sh){
      sh.classList.add('on');
      const posY={P:12,R:31,N:51,D:70}[this.shifter]||70;
      const kn=$('#shKnob');if(kn){kn.style.top=posY+'px';kn.textContent=this.shifter}
      sh.querySelectorAll('.sh-labels button').forEach(b=>b.classList.toggle('on',b.dataset.g==this.shifter));
    }
    this.syncSigUI();
    const sp=this.spec(),fullMax=sp.max*.58,ratio=Math.min(1,Math.abs(this.v.spd)/fullMax);
    const kmh=Math.round(ratio*sp.kmh);
    $('#spdv').textContent=kmh;
    $('#spdn').textContent=sp.n+' · Gương mẫu '+CSGT.score;
    const gEl=$('#spdg');
    const[curG]=this.gearInfo(Math.abs(this.v.spd),fullMax);
    if(this.shifter=='P'){gEl.textContent='P';gEl.className='gear park'}
    else if(this.shifter=='N'){gEl.textContent='N';gEl.className='gear park'}
    else if(this.shifter=='R'||this.v.rev){gEl.textContent='R';gEl.className='gear rev'}
    else if(Math.abs(this.v.spd)<2){gEl.textContent='D';gEl.className='gear'}
    else{gEl.textContent='D'+curG;gEl.className='gear'+(curG>=4?' hi':'')}
    // Thanh vòng tua RPM theo từng cấp số (và vọt mạnh khi nẹt pô ở số N!)
    const rpmEl=$('#spdr');
    if(rpmEl){
      let rpmPct=8;
      if(this.shifter=='N'){rpmPct=Math.round(12+this.nRev*88)}
      else if(this.shifter!='P'&&Math.abs(this.v.spd)>=2){
        const prevCap=this.v.rev?0:GEAR_CAPS[Math.max(0,curG-1)],curCap=this.v.rev?.26:GEAR_CAPS[curG];
        rpmPct=Math.min(100,Math.max(18,Math.round(((ratio-prevCap)/Math.max(.08,curCap-prevCap))*100)));
      }
      rpmEl.style.width=rpmPct+'%';
    }
    const onR=road===undefined?this.onAsphalt(this.v.x,this.v.y):road;
    const sEl=$('#spds');
    if(this.shifter=='P'){sEl.textContent='🅿️ Số Đỗ (P) · Khóa phanh tay';sEl.className='slow'}
    else if(this.shifter=='N'){sEl.textContent='⚙️ Số Mo (N) · Đạp ga nẹt pô!';sEl.className='slow'}
    else if(this.v.drifting){sEl.textContent='💨 Đang Drift!';sEl.className='slow'}
    else if(this.v.rev){sEl.textContent='🔙 Số Lùi (R) · Bíp bíp';sEl.className='slow'}
    else if(!onR){
      const warn=CSGT.swTime>1.2;
      sEl.textContent=warn?'⚠️ CSGT để ý: Không chạy trên lề!':'🅿️ Trên lề (chậm · chỉ đậu xe)';
      sEl.className=warn?'warn':'slow';
    }else if(CSGT.wrongWay){
      sEl.textContent='⚠️ Đi ngược chiều! Sang làn bên phải';
      sEl.className='warn';
    }else{
      sEl.textContent='🛣️ Đúng làn phải · D (1–'+this.gearCap+')';
      sEl.className='';
    }
    if($('#bRv'))$('#bRv').classList.toggle('on',this.shifter=='R');
    $('#bM').textContent=this.ctrl=='A'?'🎮 A':'🎡 B';
    $('#bM').classList.toggle('on',this.ctrl=='B');
    $('#bL').classList.toggle('on',!!this.v.lights);
    $('#bH').textContent=sp.snd=='rev'?'🔥':'📯';
    CSGT.tlCard(); // cập nhật thẻ đèn giao thông + đếm ngược mỗi lần cập nhật HUD
  },
  openGar(){
    if(!this.outdoor(ENGINE.m)){UI.toast('Ra ngoài đường hoặc sân nhà để mở Gara xe!');return}
    this.gOpen=1;ENGINE.keys={};this.renderGar();$('#gar').style.display='block';
  },
  closeGar(){this.gOpen=0;$('#gar').style.display='none'},
  renderGar(){
    const box=$('#gar');box.innerHTML='';
    const viewDir=DIRS[this.gDir%4];
    const hd=document.createElement('div');hd.className='gh';
    hd.innerHTML='<b>🏎️ SHOWROOM & GARA XE SANG · PKL (18 MẪU)</b>';
    const act=document.createElement('div');act.className='gha';
    const rotBtn=document.createElement('button');rotBtn.className='grot';
    rotBtn.textContent='↻ Xoay xem 4 mặt ('+DIR_LAB[viewDir]+')';
    rotBtn.onclick=()=>{this.gDir=(this.gDir+1)%4;this.renderGar()};
    const xBtn=document.createElement('button');xBtn.textContent='✕ Đóng';xBtn.onclick=()=>this.closeGar();
    act.append(rotBtn,xBtn);hd.append(act);box.append(hd);

    const tabs=document.createElement('div');tabs.className='gtabs';
    GROUPS.forEach(gr=>{
      const b=document.createElement('button');b.textContent=gr.n;if(this.gTab==gr.id)b.className='on';
      b.onclick=()=>{this.gTab=gr.id;this.renderGar()};tabs.append(b);
    });
    box.append(tabs);

    const grid=document.createElement('div');grid.className='ggrid';
    VEHICLES.filter(v=>!this.gTab||v.grp==this.gTab).forEach(v=>{
      const card=document.createElement('button');card.className='gcard'+(this.v&&this.v.id==v.id?' on':'');
      const [pc,pg]=mk(68,52);
      const spr=getVehSpr(v,viewDir,isBike(v)||v.k=='conv',0);
      pg.drawImage(spr,(68-spr.width)>>1,(52-spr.height)>>1);
      const info=document.createElement('div');info.className='ginfo';
      const pct=Math.round((v.kmh/360)*100);
      info.innerHTML='<b>'+v.n+'</b><small>'+v.tag+'</small><small>⚡ '+v.kmh+' km/h · '+(v.snd=='rev'?'🔥 Nẹt pô':'📯 Còi sang')+'</small><div class="gbar"><i style="width:'+pct+'%"></i></div>';
      card.append(pc,info);
      card.onclick=()=>this.select(v.id);
      grid.append(card);
    });
    box.append(grid);
  }
};

DRV.v=DRV.loadSaved();

/* ===== HOOK VÀO ENGINE, UI & BÀN PHÍM HIỆN CÓ ===== */
const gBtn=document.createElement('button');gBtn.id='garBtn';gBtn.textContent='🔑 Xe';
gBtn.onclick=()=>DRV.gOpen?DRV.closeGar():DRV.openGar();
$('#ctl').append(gBtn);

$('#bGp').onclick=()=>DRV.shiftUp();
$('#bGn').onclick=()=>DRV.shiftDown();
if($('#bRv'))$('#bRv').onclick=()=>DRV.toggleReverse();
$('#bM').onclick=()=>DRV.toggleCtrl();
$('#bL').onclick=()=>DRV.toggleLights();
$('#bH').onclick=()=>DRV.honkOrRev();
$('#bE').onclick=()=>DRV.dismount();
{ // Nút 🚪 Cửa trên thanh điều khiển #spd (tạo bằng JS, nhân bản kiểu từ nút #bE)
  const be=$('#bE');
  if(be&&!$('#bDoor')){
    const b=be.cloneNode(false);b.id='bDoor';b.title='Mở/đóng cửa xe [O]';b.textContent='🚪 Cửa';
    b.onclick=()=>DRV.toggleDoor();be.parentNode.insertBefore(b,be.nextSibling);
  }
}
$('#bSigL').onclick=()=>DRV.setSignal(-1);
$('#bSigR').onclick=()=>DRV.setSignal(1);
$('#bSigH').onclick=()=>DRV.setSignal(2);
document.querySelectorAll('#shifter .sh-labels button').forEach(b=>b.onclick=()=>DRV.setShifter(b.dataset.g));
{
  const gate=$('#shGate'),ord=['P','R','N','D'];
  let drag=0;
  const pick=e=>{
    const r=gate.getBoundingClientRect(),f=Math.max(0,Math.min(.999,(e.clientY-r.top)/r.height));
    const g=ord[f*4|0];if(g!=DRV.shifter)DRV.setShifter(g);
  };
  gate.onpointerdown=e=>{gate.setPointerCapture(e.pointerId);drag=1;pick(e)};
  gate.onpointermove=e=>{if(drag)pick(e)};
  gate.onpointerup=gate.onpointercancel=()=>{drag=0};
}
const bD=$('#bD');
bD.onpointerdown=e=>{e.preventDefault();DRV.spaceHold=1};
bD.onpointerup=bD.onpointercancel=bD.onpointerleave=()=>{DRV.spaceHold=0};

const _hitFoot=ENGINE.hit;
ENGINE.hit=function(x,y){
  if(_hitFoot.call(this,x,y))return 1;
  const m=this.m;if(!m)return 0;
  const pb=[x-6,y-5,x+6,y];
  if(m.cars)for(const c of m.cars)if(boxOverlap(pb,aiCarBox(c)))return 1;
  if(!DRV.inCar&&DRV.v&&DRV.v.map==m.id&&boxOverlap(pb,vehBodyBox(DRV.v.x,DRV.v.y,DRV.v.dir,DRV.spec())))return 1;
  return 0;
};

const _loadV=ENGINE.load;
ENGINE.load=function(id,...a){
  const keepIn=(DRV.enterGarage&&id=='home0')||(DRV.exitGarage&&id=='city');
  if(DRV.inCar&&!keepIn)DRV.dismount();
  _loadV.call(this,id,...a);
  const out=DRV.outdoor(this.m);
  gBtn.style.display=out?'inline-block':'none';
  if(DRV.enterGarage&&id=='home0'&&DRV.v){
    DRV.enterGarage=0;DRV.inCar=1;
    DRV.v.map='home0';DRV.v.x=4.5*T;DRV.v.y=14.2*T;DRV.v.dir='up';DRV.v.ang=-Math.PI/2;DRV.v.spd=DRV.v.vx=DRV.v.vy=0;
    this.p.x=DRV.v.x;this.p.y=DRV.v.y;
    DRV.ensureObj();DRV.save();DRV.syncSpd(1);
    UI.toast('🚗 Đã chạy xe thẳng vào Gara trong Nhà số 01! Bấm [E] xuống xe hoặc lùi xuống dưới để ra phố.');
    return;
  }
  if(DRV.exitGarage&&id=='city'&&DRV.v){
    DRV.exitGarage=0;DRV.inCar=1;
    DRV.v.map='city';DRV.v.x=(HX+.5)*T;DRV.v.y=(HY+2.9)*T;DRV.v.dir='down';DRV.v.ang=Math.PI/2;DRV.v.spd=DRV.v.vx=DRV.v.vy=0;
    this.p.x=DRV.v.x;this.p.y=DRV.v.y;
    DRV.ensureObj();DRV.save();DRV.syncSpd(1);
    UI.toast('🚗 Đã lái xe từ Gara ra đường phố (Nhà số 01)!');
    return;
  }
  if(out&&DRV.v&&DRV.v.map==id){
    const[sx,sy]=DRV.findSpot(DRV.v.x,DRV.v.y,DRV.spec(),false);
    DRV.v.x=sx;DRV.v.y=sy;
  }
  DRV.ensureObj();
};

const _tgV=ENGINE.tg;
ENGINE.tg=function(){
  if(DRV.inCar)return null;
  const base=_tgV.call(this);
  if(DRV.v&&DRV.v.map==this.m.id){
    const d=Math.hypot(this.p.x-DRV.v.x,this.p.y-DRV.v.y);
    if(d<=56&&(!base||d-18<base.d))return{d:d-18,t:'veh',o:DRV.v,l:'Lái '+DRV.spec().n};
  }
  return base;
};
const _useV=ENGINE.use;
ENGINE.use=function(){
  if(DRV.anim)return;
  if(DRV.inCar)return DRV.dismount();
  const t=this.tg();
  if(t&&t.t=='veh')return DRV.mount();
  if(t&&t.t=='act'&&KIND[t.o.k]&&KIND[t.o.k].act=='open_showroom')return DRV.openGar();
  if(t&&t.t=='act'&&KIND[t.o.k]&&KIND[t.o.k].act=='talk_csgt'){
    CSGT.banner('👮 <b>CSGT:</b> Hiện chốt trực ở <b>'+CSGT.posts.map(p=>p.n).join(' & ')+'</b> (đổi chốt mỗi ~1 phút). Điểm gương mẫu: <b>'+CSGT.score+'/100</b>',1);
    return;
  }
  return _useV.call(this);
};

const _updV=ENGINE.update;
ENGINE.update=function(dt){
  if(DRV.anim){   // đang bước vào cửa xe: khóa input, chỉ chạy hoạt ảnh
    const svK={...this.keys},svJ={...this.joy};
    ['w','a','s','d','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].forEach(k=>this.keys[k]=0);
    this.joy={x:0,y:0};this.armed=0;
    _updV.call(this,dt);
    this.keys=svK;this.joy=svJ;
    DRV.stepAnim(dt);DRV.step(dt);
    return;
  }
  if(DRV.inCar){
    const svK={...this.keys},svJ={...this.joy};
    ['w','a','s','d','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].forEach(k=>this.keys[k]=0);
    this.joy={x:0,y:0};this.armed=0;
    _updV.call(this,dt);
    this.keys=svK;this.joy=svJ;
    DRV.step(dt);
    const v=DRV.v,m=this.m;
    const shk=DRV.shake>0?(Math.random()-.5)*6*(DRV.shake/.22):0;
    const tx=v.x+v.vx*.2-VW/2+shk,ty=v.y+v.vy*.2-VH/2-10+shk;
    this.cam.x+=(tx-this.cam.x)*Math.min(1,dt*8);this.cam.y+=(ty-this.cam.y)*Math.min(1,dt*8);
    this.cam.x=m.W<=VW?(m.W-VW)/2:Math.max(0,Math.min(m.W-VW,this.cam.x));
    this.cam.y=m.H<=VH?(m.H-VH)/2:Math.max(0,Math.min(m.H-VH,this.cam.y));
    UI.prompt('');
  }else{
    _updV.call(this,dt);
    DRV.step(dt);
  }
};

const _chibiV=chibi;
chibi=function(g,X,Y,c,t){
  if(DRV.inCar&&c&&c.isPl)return;
  return _chibiV(g,X,Y,c,t);
};

const _fxV=ITM.drawFx;
ITM.drawFx=function(g){
  _fxV.call(this,g);
  DRV.drawFx(g);
  if(window.HAN_COLIV)window.HAN_COLIV.drawGuide(g);
};

addEventListener('keydown',e=>{
  if(e.ctrlKey||e.metaKey||e.altKey)return;
  if(e.target.tagName=='INPUT'||e.target.tagName=='TEXTAREA'||e.target.tagName=='SELECT'||e.target.isContentEditable||WMAP.on())return;
  const k=e.key.length==1?e.key.toLowerCase():e.key;
  if(k=='Escape'&&DRV.gOpen){DRV.closeGar();return}
  if(k=='g'&&!e.repeat){DRV.gOpen?DRV.closeGar():DRV.openGar();return}
  if(DRV.inCar&&!e.repeat){
    if(k=='c'){DRV.toggleCtrl();return}
    if(k=='z'){DRV.setSignal(-1);return}
    if(k=='x'){DRV.setSignal(1);return}
    if(k=='v'){DRV.setSignal(2);return}
    if(k=='u'){DRV.moveShifter(-1);return}
    if(k=='j'){DRV.moveShifter(1);return}
    if(k=='p'){DRV.setShifter('P');return}
    if(k=='n'){DRV.setShifter('N');return}
    if(k=='r'){DRV.toggleReverse();return}
    if(k>='1'&&k<='5'){DRV.setGear(+k);return}
    if(k=='='||k=='+'){DRV.shiftUp();return}
    if(k=='-'||k=='_'){DRV.shiftDown();return}
  }
  if(k=='o'&&!e.repeat&&DRV.v&&!String(ENGINE.m.id).startsWith('home'))DRV.toggleDoor();
  if(k=='l'&&!e.repeat&&(DRV.inCar||(DRV.v&&DRV.v.map==ENGINE.m.id&&Math.hypot(ENGINE.p.x-DRV.v.x,ENGINE.p.y-DRV.v.y)<64))){e.preventDefault();DRV.toggleLights()}
  if(k=='h'&&!e.repeat&&DRV.inCar)DRV.honkOrRev();
  if(k==' '&&DRV.inCar)e.preventDefault();
});
addEventListener('pagehide',()=>DRV.save());
window.HAN_VEHICLES=VEHICLES;window.HAN_VBY=VBY;window.HAN_GET_VEH_SPR=getVehSpr;
window.HAN_DRIVE=DRV;
window.HAN_CSGT=CSGT;
})();