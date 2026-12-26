'use strict';
/* ===== ENGINE ===== */
const CITY_PROPS=new Set([ // các loại vật không được mọc giữa đường / mặt nước
 'tree','bush','palm','lamp','sign','planter','bench', // nhóm đã lọc từ trước
 'tlight','hydrant','trash','vend','bus', // đèn giao thông, trụ nước, thùng rác, máy bán hàng, trạm xe buýt
 'table','chair','umb','xmas_tree' // bàn, ghế, ô che, cây Noel
]); // đóng danh sách
const cv=$('#cv'),ctx=cv.getContext('2d');let VW=0,VH=0,Z=2; // canvas chính, kích thước nhìn, zoom
const ENGINE={m:null,p:{x:0,y:0,dir:0,mv:0,sit:0,cup:0,rk:1},cam:{x:0,y:0},fade:{a:0,ph:0,nx:null},keys:{},joy:{x:0,y:0},armed:0,t:0,bub:null,ff:[],lv:[],last:0,acc:0, // trạng thái engine
 lite(){const v=$('#pf').value;return v=='lite'||(v=='auto'&&((navigator.hardwareConcurrency||8)<=4||(navigator.deviceMemory||8)<=4))}, // máy yếu?
 load(id,sx,sy){const d=MAPS[id],g=[];for(let y=0;y<d.h;y++)g.push(new Array(d.w).fill(d.base));d.fill.forEach(([k,x,y,w,h])=>{for(let j=y;j<y+h;j++)for(let i=x;i<x+w;i++)if(g[j]&&g[j][i]!=null)g[j][i]=k}); // dựng lưới ô
  if(d.gen)d.gen(g,d);/* bộ sinh thành phố */const objs=[],sol=[],lights=[],doors=d.door.map(([x,y,w,h,to,a,b,l])=>({x:x*T,y:y*T,w:w*T,h:h*T,to,sx:a,sy:b,l})); // vật thể, va chạm, đèn, cửa
  const add=(k,tx,ty,o)=>{const K=KIND[k],ob={k,x:(tx+.5)*T,y:(ty+1)*T,o:o||{},w:k=='bld'?o.w*T:K.w,h:K.h};
   if(id=='city'&&CITY_PROPS.has(k) // chỉ lọc prop trang trí trên bản đồ thành phố
    &&(CITY.isRoad(ob.x,ob.y)||CITY.isWater(ob.x,ob.y)))return; // chân vật nằm trên đường hoặc nước thì không đặt
   objs.push(ob);
   const cs=K.cols?K.cols(ob):K.col?[[ob.x-K.col[0],ob.y-K.col[1],ob.x+K.col[0],ob.y]]:[];cs.forEach(c=>sol.push(c)); // va chạm
   if(K.lt)lights.push({x:ob.x+K.lt[0],y:ob.y+K.lt[1],r:K.lt[2],a:K.lt[3]}); // nguồn sáng của vật thể
   if(k=='bld'){ob.spr=null;doors.push({x:ob.x-24,y:ob.y-6,w:48,h:28,to:o.to[0],sx:o.to[1],sy:o.to[2],l:o.nm})}}; // cửa tự sinh dưới mỗi tòa nhà
  d.obj.forEach(([k,tx,ty,o])=>{if(k=='frow'){for(let i=0;i<o.n;i++)add('fence',tx+i,ty)}else add(k,tx,ty,o)}); // 'frow' = hàng rào lặp
  const[sc,sg]=d.gen?[null,null]:mk(d.w*T,d.h*T);for(let y=0;y<(d.gen?0:d.h);y++)for(let x=0;x<d.w;x++){const k=g[y][x];sg.drawImage(TILESET.tile(k,(x*7+y*13+x*y)%4),x*T,y*T);
   if(k=='q')[[0,-1],[0,1],[-1,0],[1,0]].forEach(([a,b],i)=>{const n=(g[y+b]||[])[x+a];if(n&&n!='q'&&n!='w'){R(sg,x*T+(a>0?T-2:0),y*T+(b>0?T-2:0),a?2:T,b?2:T,'#2f6a85')}})} // nền Layer 0 cache + bờ hồ
  const ns=d.npc.map(n=>({...n,x:n.x*T,y:n.y*T,hx:n.x*T,hy:n.y*T,dir:0,mv:0,ln:0,tt:0})); // NPC
  const st=(d.str||[]).map(([a,b,c,e])=>[a*T,b*T,c*T,e*T]); // dây đèn treo
  if(id=='city'){GEO.BRIDGES.forEach(b=>{const x0=(b.x0+1)*T,x1=(b.x1-1)*T,y0=(b.y-b.h/2)*T,y1=(b.y+b.h/2)*T;sol.push([x0,y0-6,x1,y0],[x0,y1,x1,y1+6])});}
  this.m={id,d,g,objs,sol,lights,doors,ns,sc,st,ch:d.gen?{}:null,W:d.w*T,H:d.h*T,cars:d.cars?d.cars():null};this.p.x=sx*T;this.p.y=sy*T;this.p.sit=0;this.armed=0;this.bub=null; // đặt map mới
  this.cam.x=this.p.x-VW/2;this.cam.y=this.p.y-VH/2;UI.hud(d);ITM.seed(this.m);this.ff=[];for(let i=0;i<26;i++)this.ff.push({x:Math.random()*this.m.W,y:Math.random()*this.m.H,a:Math.random()*6.28,s:6+Math.random()*8})}, // đom đóm
 walk(n,dt){const q=n.rt,i=n.ri||0,ex=q[i][0]*T-n.x,ey=q[i][1]*T-n.y,d=Math.hypot(ex,ey); // NPC đi theo tuyến vỉa hè uốn lượn (ping-pong không cắt ngang lòng đường)
  if(n.pz>0){n.pz-=dt;return}if(this.bub&&this.bub.n==n.n)return; // đang nghỉ / đang nói chuyện thì đứng yên
  if(d<2){
   if(n.pp&&q.length>2){
    let dr=n.rd||1,nx=i+dr;
    if(nx>=q.length||nx<0){dr=-dr;nx=i+dr;n.pz=Math.random()<.45?1.5+Math.random()*2.5:0}
    n.rd=dr;n.ri=nx;return;
   }
   n.ri=(i+1)%q.length;n.pz=Math.random()<.4?2+Math.random()*3:0;return;
  }
  const s=(n.sp||24)*dt;n.x+=ex/d*s;n.y+=ey/d*s;n.mv=1;n.dir=Math.abs(ex)>Math.abs(ey)?(ex<0?2:3):(ey<0?1:0)}, // bước đi + hướng nhìn
 go(id,sx,sy){if(this.fade.ph)return;this.fade={a:0,ph:1,nx:[id,sx,sy]}}, // fade 0.25s rồi đổi map
 hit(x,y){const m=this.m,hw=6,hh=5;for(const[cx,cy]of[[x-hw,y-hh],[x+hw,y-hh],[x-hw,y],[x+hw,y]]){if(m.ch){if(cx<8||cy<8||cx>m.W-8||cy>m.H-8||CITY.isWater(cx,cy))return 1}else{const k=(m.g[cy/T|0]||[])[cx/T|0];if(k==null||k=='h'||k=='q'||(k.length==2&&k[0]=='w'))return 1}} // ô chặn
  for(const c of m.sol)if(x+hw>c[0]&&x-hw<c[2]&&y>c[1]&&y-hh<c[3])return 1;return 0}, // khối va chạm
 step(x,y,dx,dy){if(!this.hit(x+dx,y))x+=dx;if(!this.hit(x,y+dy))y+=dy;return[x,y]}, // trượt mép tường theo từng trục
 canSit(){const p=this.p,m=this.m; // có được ngồi bệt xuống đất tại chỗ này không
  if(p.mv||!(m.d.out||m.id=='park'))return false; // đang đi, hoặc không ở ngoài trời / công viên thì không
  if(m.id!=='city')return true; // bản đồ ngoài thành phố giữ như cũ
  const s=CITY.surfAt(p.x,p.y); // đọc loại mặt đất dưới chân
  return s===0||s===3}, // trong thành phố chỉ ngồi trên cỏ (0) hoặc cát (3)
 exitDoor(){const p=this.p,m=this.m,g=12; // tìm cửa thoát đang đứng cạnh; g = lề nới thêm 12px
  if(m.d.out)return null; // ngoài trời thì không có cửa thoát nội thất
  return m.doors.find(d=>MAPS[d.to]&&MAPS[d.to].out // chỉ nhận cửa dẫn ra bản đồ ngoài trời
   &&p.x>d.x-g&&p.x<d.x+d.w+g // chân nằm trong bề ngang vùng cửa
   &&p.y>d.y-g&&p.y<d.y+d.h+g)||null}, // và trong bề dọc vùng cửa
 tg(){const p=this.p,m=this.m,ex=this.exitDoor(); // lấy người chơi, bản đồ, cửa thoát (nếu có)
  if(ex)return{d:0,t:'door',o:ex,l:'Ra ngoài'}; // đứng ở cửa thoát thì cửa luôn được ưu tiên
  const L=[],D=(x,y)=>Math.hypot(p.x-x,p.y-y); // danh sách mục tiêu + hàm đo khoảng cách
  m.ns.forEach(n=>L.push({d:D(n.x,n.y-6),t:'npc',o:n,l:'Nói chuyện với '+n.n}));
  m.objs.forEach(o=>{const K=KIND[o.k];if(K.seat)L.push({d:D(o.x,o.y-6),t:'seat',o,l:'Ngồi xuống'});if(K.act)L.push({d:D(o.x,o.y-6)-14,t:'act',o,l:K.lab})});
  m.doors.forEach(d=>L.push({d:D(d.x+d.w/2,d.y+d.h/2),t:'door',o:d,l:'Vào '+(d.l||'')}));ITM.cands(L,this);L.sort((a,b)=>a.d-b.d);return L[0]&&L[0].d<=48?L[0]:null}, // mục tương tác gần nhất trong 48px
 use(){const p=this.p,t=this.tg();if(p.sit){p.sit=0;p.sleep=0;p.y+=10;return} // đang ngồi/ngủ thì đứng dậy
  if(!t){if(this.canSit())p.sit=1;return} // không có mục tiêu: chỉ ngồi khi đứng đúng chỗ cho phép
  if(t.t=='item')return ITM.take(t.o);if(t.t=='put')return ITM.put(t.o); // nhặt / đặt đồ
  if(t.t=='npc'){const n=t.o;n.dir=p.x<n.x?2:3;this.bub={s:n.say[n.ln++%n.say.length],x:n.x,y:n.y,t:4,n:n.n};UI.act('npc_talk',{npc:n.n})}
  else if(t.t=='seat'){p.sit=1;p.sleep=0;p.x=t.o.x;p.y=t.o.y-4;p.dir=0;p.so=t.o}
  else if(t.t=='act'){const ac=KIND[t.o.k].act;if(ac=='open_menu')UI.menu('cafe');if(ac=='open_books')UI.menu('books',t.o);if(ac=='open_display'){t.o.o.open=1;UI.menu('display',t.o)}UI.act(ac,{x:t.o.x,y:t.o.y})}
  else this.go(t.o.to,t.o.sx,t.o.sy)}, // vào cửa
 update(dt){const p=this.p,m=this.m;this.t+=dt;if(!m)return;ITM.tick(dt);let dx=(this.keys.d||this.keys.ArrowRight?1:0)-(this.keys.a||this.keys.ArrowLeft?1:0)+this.joy.x,dy=(this.keys.s||this.keys.ArrowDown?1:0)-(this.keys.w||this.keys.ArrowUp?1:0)+this.joy.y;
  const l=Math.hypot(dx,dy);p.mv=l>.15&&!this.fade.ph;if(p.mv){ITM.closeRead();UI.menuClose();if(p.sit){p.sit=0;p.sleep=0;p.y+=10}dx/=Math.max(1,l);dy/=Math.max(1,l);const sp=(this.keys.Shift?150:105)*dt;[p.x,p.y]=this.step(p.x,p.y,dx*sp,dy*sp);p.dir=Math.abs(dx)>Math.abs(dy)?(dx<0?2:3):(dy<0?1:0)} // di chuyển + trượt tường
  let over=0;for(const d of m.doors)if(p.x>d.x&&p.x<d.x+d.w&&p.y>d.y&&p.y<d.y+d.h){over=1;if(this.armed&&!this.fade.ph)this.go(d.to,d.sx,d.sy)} // bước vào vùng cửa
  if(!over)this.armed=1;
  m.ns.forEach(n=>{n.mv=0;if(n.rt)return this.walk(n,dt);if(!n.w)return;n.tt-=dt;if(n.tt<=0||n.tx==null){n.tx=n.hx+(Math.random()-.5)*T*8;n.ty=n.hy+(Math.random()-.5)*T*5;n.tt=3+Math.random()*4;n.pause=Math.random()<.4} // NPC đi dạo
   const ex=n.tx-n.x,ey=n.ty-n.y,d=Math.hypot(ex,ey);if(d>4&&!n.pause&&!(this.bub&&this.bub.n==n.n)){const s=28*dt,nx=n.x+ex/d*s,ny=n.y+ey/d*s;if(!this.hit(nx,ny)){n.x=nx;n.y=ny;n.mv=1;n.dir=Math.abs(ex)>Math.abs(ey)?(ex<0?2:3):(ey<0?1:0)}else n.tt=0}});
  if(m.cars)CARS.step(m,dt,this);if(this.bub&&(this.bub.t-=dt)<=0)this.bub=null;
  const tx=p.x-VW/2,ty=p.y-VH/2-10,mw=m.W,mh=m.H;this.cam.x+=(tx-this.cam.x)*Math.min(1,dt*8);this.cam.y+=(ty-this.cam.y)*Math.min(1,dt*8); // camera mượt
  this.cam.x=mw<=VW?(mw-VW)/2:Math.max(0,Math.min(mw-VW,this.cam.x));this.cam.y=mh<=VH?(mh-VH)/2:Math.max(0,Math.min(mh-VH,this.cam.y));
  const f=this.fade;if(f.ph==1){f.a+=dt/.25;if(f.a>=1){f.a=1;f.ph=2;this.load(...f.nx)}}else if(f.ph==2){f.a-=dt/.25;if(f.a<=0){f.a=0;f.ph=0}} // fade vào/ra
  const pr=this.tg();UI.prompt((p.sit?'[E] Đứng dậy':pr?'[E] '+pr.l:(this.canSit()?'[E] Ngồi xuống cỏ':''))+ITM.hint())}, // gợi ý tương tác, dùng chung điều kiện với use()
 draw(){const m=this.m;if(!m)return;const lite=this.lite(),mode=LIGHTING.eff(),cx=this.cam.x|0,cy=this.cam.y|0,t=this.t,sh=LIGHTING.sh[mode],p=this.p,inGarageCar=!!(window.HAN_GARAGE&&window.HAN_GARAGE.isDriving&&window.HAN_GARAGE.isDriving()); // vẽ 1 khung hình; inGarageCar = đang lái siêu xe (module 30)
  const scX=cv.width/VW,scY=cv.height/VH;ctx.setTransform(scX,0,0,scY,0,0);ctx.imageSmoothingEnabled=false;ctx.fillStyle='#1d1a24';ctx.fillRect(0,0,VW,VH);ctx.translate(-cx,-cy);m.ch?CITY.draw(ctx,m,cx,cy,VW,VH):ctx.drawImage(m.sc,0,0); // Layer 0: chunk (thành phố) hoặc canvas cache
  const vis=(o,w,h)=>o.x+w/2>cx&&o.x-w/2<cx+VW&&o.y>cy&&o.y-h<cy+VH,L=[]; // viewport culling
  m.objs.forEach(o=>{const K=KIND[o.k];if(vis(o,o.w+40,o.h+20))L.push({y:K.top?9999:o.y,o,K})});
  m.ns.forEach(n=>{if(n.x>cx-64&&n.x<cx+VW+64&&n.y>cy-64&&n.y<cy+VH+96)L.push({y:n._multiSortY||n.y,n})});if(m.cars)m.cars.forEach(c=>{if(c.x>cx-170&&c.x<cx+VW+170&&c.y>cy-170&&c.y<cy+VH+170)L.push({y:c.y+c.bo,cr:c})});L.push({y:p.sit&&p.so?p.so.y+(p.sleep?5:2):p.y,pl:1});if(this.extras)this.extras.forEach(fn=>fn(L,cx,cy,t,m));L.sort((a,b)=>a.y-b.y); // Y-sorting theo y đáy (kèm thú cưng/động vật từ module ngoài qua ENGINE.extras)
  L.forEach(e=>{if(e.ex)return e.ex();if(e.cr)return CARS.draw(ctx,e.cr,t,sh);if(e.o){const o=e.o,K=e.K;if(K.sh){ctx.fillStyle='rgba(20,15,35,0.28)';ctx.beginPath();ctx.ellipse(o.x+sh[0]*(K.sh>20?2:.5),o.y-1,K.sh*(.7+.3*sh[1]),4*sh[1]+K.sh*.12,0,0,6.3);ctx.fill()} // bóng đổ xiên theo giờ
    const sway=(!lite&&K.sway)?Math.sin(t*1.8+o.x*.02+o.y*.01)*.028:0;
    const ang=(o.o&&o.o.ang?o.o.ang:0)+sway;
    if(ang){ctx.save();ctx.translate(o.x,o.y);ctx.rotate(ang);ctx.translate(-o.x,-o.y)}
    if(o.k=='bld'){if(!o.spr){const[c,g]=mk(o.w,224);K.d(g,o);o.spr=c}ctx.drawImage(o.spr,o.x-o.w/2,o.y-224)}
    else if(K.dyn)ctx.save(),ctx.translate(o.x-K.w/2,o.y-K.h),K.d(ctx,o,t),ctx.restore();
    else{const ky=JSON.stringify({...o.o,ang:0});K.cc=K.cc||{};if(!K.cc[ky]){const[c,g]=mk(K.w,K.h);K.d(g,o);K.cc[ky]=c}ctx.drawImage(K.cc[ky],o.x-K.w/2,o.y-K.h)}
    if(ang)ctx.restore();
    ITM.drawOn(ctx,o,m)} // sprite cache theo loại + tùy chọn màu
   else{const c=e.pl?p:e.n;if(!(e.pl&&p.sleep)){ctx.fillStyle='rgba(20,15,35,0.28)';ctx.beginPath();ctx.ellipse(c.x+sh[0],c.y-1,9,3,0,0,6.3);ctx.fill()}
    if(e.pl&&inGarageCar)return; // ngồi trong xe: không vẽ chibi + đồ cầm tay
    const stP=p.style||{hair:'#3b2a24',shirt:'#c0504a',pants:'#3d526b'};chibi(ctx,c.x,c.y,e.pl?{hair:stP.hair,shirt:stP.shirt,pants:stP.pants,dir:p.dir,mv:p.mv,sit:p.sit,sleep:p.sleep,bedH:p.bedH,cup:p.cup,isPl:1}:{...c},t);if(e.pl)ITM.drawHeld(ctx,p)}}); // nhân vật chibi + đồ đang cầm
  m.st.forEach(([x1,y1,x2,y2])=>{for(let x=x1;x<=x2;x+=4){const y=y1+Math.sin((x-x1)/(x2-x1)*Math.PI)*8;R(ctx,x,y,2,1,'#5b4a52')}for(let x=x1;x<=x2;x+=24){const y=y1+Math.sin((x-x1)/(x2-x1)*Math.PI)*8;R(ctx,x,y+1,3,3,['#f2c76a','#f2b6c8','#bfe3f2'][(x/24|0)%3])}}); // dây đèn treo Phố Café
  if(!lite&&m.d.out){
   // 1. Bóng mây khổng lồ trôi chầm chậm trên mặt đất (ban ngày & chiều)
   if(mode!='night'){
    ctx.fillStyle='rgba(18,32,48,'+(mode=='day'?'.065':'.05')+')';
    for(let ci=0;ci<6;ci++){
     const mx=((ci*710+t*14)%(m.W+420))-210,my=((ci*430+t*5)%(m.H+260))-130;
     if(mx+180>cx&&mx-180<cx+VW&&my+95>cy&&my-95<cy+VH){
      ctx.beginPath();ctx.ellipse(mx,my,130,62,.12,0,6.28);ctx.ellipse(mx+70,my-18,90,48,.1,0,6.28);ctx.fill();
     }
    }
   }
   // 2. Chim hải âu bay lượn ven sông & bãi biển
   if(mode!='night'&&m.id=='city'){
    for(let bi=0;bi<7;bi++){
     const bx=1600+((bi*340+t*(22+bi%3*6))%2200),by=220+bi*360+Math.sin(t*1.2+bi*2)*35;
     if(bx>cx-20&&bx<cx+VW+20&&by>cy-20&&by<cy+VH+20){
      const fl=Math.sin(t*7+bi*1.7)*3;
      ctx.fillStyle='rgba(20,30,45,.18)';ctx.fillRect((bx+14)|0,(by+42)|0,6,2);
      ctx.strokeStyle='#fffaf2';ctx.lineWidth=1.4;ctx.beginPath();
      ctx.moveTo(bx-5,by+fl);ctx.quadraticCurveTo(bx-2,by-3,bx,by);ctx.quadraticCurveTo(bx+2,by-3,bx+5,by+fl);ctx.stroke();
     }
    }
   }
   // 3. Lá xanh & cánh hoa nhẹ bay trong gió
   if(mode=='day'){
    while(this.lv.length<14)this.lv.push({x:cx+Math.random()*VW,y:cy-10,s:8+Math.random()*11,c:Math.random()<.7?'#7ec468':'#ffd0dc'});
    this.lv.forEach(v=>{v.x+=v.s*.018+Math.sin(t*2+v.s)*.15;v.y+=v.s*.012;if(v.y>cy+VH)v.y=cy-10;if(v.x>cx+VW)v.x=cx;R(ctx,v.x,v.y,2.2,1.5,v.c)});
   }
  }
  ctx.setTransform(scX,0,0,scY,0,0);const tn=LIGHTING.tint[mode];if(tn){ctx.fillStyle=tn;ctx.globalAlpha=m.d.out?1:.5;ctx.fillRect(0,0,VW,VH);ctx.globalAlpha=1}
  // Tia nắng vàng xiên góc lúc hoàng hôn (Golden Hour)
  if(mode=='sunset'&&!lite&&m.d.out){
   ctx.save();ctx.globalCompositeOperation='lighter';
   const sg=ctx.createLinearGradient(0,0,VW*.85,VH*.85);
   sg.addColorStop(0,'rgba(255,195,95,.22)');sg.addColorStop(.55,'rgba(255,140,65,.08)');sg.addColorStop(1,'rgba(255,110,50,0)');
   ctx.fillStyle=sg;ctx.fillRect(0,0,VW,VH);ctx.restore();
  }
  ctx.translate(-cx,-cy);if(mode!='day'){const k=mode=='night'?1:.42;ctx.globalCompositeOperation='lighter';
   m.objs.forEach(o=>{
    if(o.k=='bld'&&vis(o,o.w,224)){o.wins.forEach(([a,b,w,h])=>{R(ctx,o.x-o.w/2+a,o.y-224+b,w,h,'rgba(255,205,110,'+.78*k+')');if(!lite)LIGHTING.glow(ctx,o.x-o.w/2+a+w/2,o.y-224+b+h+14,38,.38*k)})}
    // Biệt thự ven biển (nvilla) cũng sáng rực cửa sổ & đèn hiên vào buổi tối!
    if(o.k=='nvilla'&&vis(o,160,158)){
     const ox=o.x-80,oy=o.y-158;
     [[26,82,30,22],[104,82,30,22],[36,32,30,14],[94,32,30,14]].forEach(([a,b,w,h])=>R(ctx,ox+a,oy+b,w,h,'rgba(255,210,120,'+.65*k+')'));
     if(!lite){LIGHTING.glow(ctx,ox+60,oy+120,26,.45*k);LIGHTING.glow(ctx,ox+100,oy+120,26,.45*k)}
    }
   });
   ITM.lights(ctx,m,k,lite);if(m.cars)CARS.lights(ctx,m.cars,cx,cy,VW,VH,k,lite);
   // ĐÈN ĐƯỜNG CHIẾU RỌI HÌNH NÓN XUỐNG MẶT ĐẤT (như đèn pha ô tô!) + vầng sáng trên vỉa hè/lòng đường
   m.objs.forEach(o=>{
    if(o.k!='lamp'||o.x<cx-120||o.x>cx+VW+120||o.y<cy-100||o.y>cy+VH+100)return;
    const sd=o.o&&o.o.side?o.o.side:1,bx=o.x+sd*9,by=o.y-49,gx=o.x+sd*17,gy=o.y+2;
    if(lite){LIGHTING.glow(ctx,gx,gy-16,38,.45*k,1);return}
    // 1. Chùm tia sáng hình nón rọi từ bóng đèn xuống mặt đất
    const gr=ctx.createLinearGradient(bx,by,gx,gy+10);
    gr.addColorStop(0,'rgba(255,244,185,'+(.58*k).toFixed(2)+')');
    gr.addColorStop(.55,'rgba(255,214,125,'+(.26*k).toFixed(2)+')');
    gr.addColorStop(1,'rgba(255,195,95,0)');
    ctx.fillStyle=gr;
    ctx.beginPath();ctx.moveTo(bx-3,by);ctx.lineTo(bx+3,by);ctx.lineTo(gx+34,gy+10);ctx.lineTo(gx-34,gy+10);ctx.closePath();ctx.fill();
    // 2. Vầng sáng bầu dục hắt rọi trên mặt đất ngay dưới chân đèn
    const pg=ctx.createRadialGradient(gx,gy,3,gx,gy,36);
    pg.addColorStop(0,'rgba(255,232,155,'+(.42*k).toFixed(2)+')');
    pg.addColorStop(.55,'rgba(255,200,105,'+(.16*k).toFixed(2)+')');
    pg.addColorStop(1,'rgba(255,180,80,0)');
    ctx.fillStyle=pg;ctx.beginPath();ctx.ellipse(gx,gy,36,16,0,0,6.28);ctx.fill();
    // 3. Điểm sáng lõi bóng đèn
    LIGHTING.glow(ctx,bx,by,14,.75*k,0);
   });
   m.lights.forEach(l=>{if(l.x>cx-80&&l.x<cx+VW+80&&l.y>cy-80&&l.y<cy+VH+80)LIGHTING.glow(ctx,l.x,l.y,l.r,l.a*k,lite)});
   m.st.forEach(([x1,y1,x2,y2])=>{for(let x=x1;x<=x2;x+=24)LIGHTING.glow(ctx,x,y1+Math.sin((x-x1)/(x2-x1)*Math.PI)*8+2,22,.8*k,lite)});
   if(mode=='night'&&!lite&&(m.id=='park'||m.d.out)){this.ff.forEach(f=>{f.a+=.012;f.x+=Math.cos(f.a)*.25;f.y+=Math.sin(f.a*1.3)*.2;if(f.x>cx&&f.x<cx+VW&&f.y>cy&&f.y<cy+VH)LIGHTING.glow(ctx,f.x,f.y,9,.6+.4*Math.sin(t*3+f.s))})} // đom đóm
   ctx.globalCompositeOperation='source-over'}
  ITM.drawFx(ctx);ctx.font="8px  'Segoe UI',Roboto,Arial,sans-serif";ctx.textAlign='center';const nm=(x,y,s,c)=>{ctx.fillStyle=OUT;ctx.fillText(s,x+1,y+1);ctx.fillStyle=c;ctx.fillText(s,x,y)}; // chữ có bóng
  nm(p.x,inGarageCar?p.y-52:p.y-38+(p.sit?5:0),'Bạn · '+(m.d.rk?m.d.rk[p.rk]:'VIP'),'#f5d86a');m.ns.forEach(n=>{if(n.x>cx-64&&n.x<cx+VW+64&&n.y>cy&&n.y<cy+VH+96)nm(n.x,n.y-36,n.n,'#fff4de')});
  if(this.bub){const b=this.bub,w=Math.min(150,b.s.length*4.6+10);ctx.fillStyle='#fff4de';ctx.fillRect(b.x-w/2,b.y-62,w,14);R(ctx,b.x-2,b.y-48,4,3,'#fff4de');ctx.strokeStyle=OUT;ctx.strokeRect(b.x-w/2+.5,b.y-61.5,w,14);ctx.fillStyle=OUT;ctx.fillText(b.s.slice(0,32),b.x,b.y-52)} // bong bóng NPC
  ctx.setTransform(scX,0,0,scY,0,0);
  if(!lite){
   const vg=ctx.createRadialGradient(VW/2,VH/2,Math.min(VW,VH)*.38,VW/2,VH/2,Math.max(VW,VH)*.72);
   vg.addColorStop(0,'rgba(0,0,0,0)');vg.addColorStop(1,'rgba(14,10,24,.24)');
   ctx.fillStyle=vg;ctx.fillRect(0,0,VW,VH);
  }
  // MƯA NGOÀI TRỜI: hạt mưa chuyển động theo thời gian, không xuất hiện trong nhà.
  if(WX.k=='rain'&&m.d.out){
   ctx.save();ctx.globalAlpha=lite?.42:.58;ctx.strokeStyle='#c9e8f7';ctx.lineWidth=lite?1:1.2;
   const rainN=lite?42:86;
   for(let ri=0;ri<rainN;ri++){
    const rx=((ri*97.3+t*190)%(VW+24))-12,ry=((ri*53.7+t*330)%(VH+30))-15;
    ctx.beginPath();ctx.moveTo(rx,ry);ctx.lineTo(rx-4,ry+11);ctx.stroke();
   }
   ctx.fillStyle='rgba(80,130,170,.055)';ctx.fillRect(0,0,VW,VH);ctx.restore();
  }
  if(this.fade.a>0){ctx.fillStyle='rgba(20,15,35,'+this.fade.a+')';ctx.fillRect(0,0,VW,VH)}ITM.flash(ctx)}, // lớp fade + flash máy ảnh
 loop(now){requestAnimationFrame(n=>ENGINE.loop(n));const lim=ENGINE.lite()?1000/30:0;if(now-ENGINE.last<lim)return;const dt=Math.min(.05,(now-ENGINE.last)/1000||.016);ENGINE.last=now;ENGINE.update(dt);ENGINE.draw()}}; // vòng lặp (máy yếu khóa 30 FPS)
function chibi(g,X,Y,c,t){const u=2,sit=c.sit,dy=sit?3:0,f=c.mv?(t*8|0)%2:0,P=[],a=(x,y,w,h,k)=>P.push([x,y,w,h,k]); // vẽ chibi 8x14 đơn vị
 if(c.sleep){
  const br=Math.sin(t*2.4)>.3?1:0; // nhịp thở nhẹ khi đang ngủ
  if(c.bedH){ // Nằm ngang trên võng / sofa giường
   a(-8,-4,5,5,c.hair);a(-7,-3,4,4,'#f5d3b3');a(-5,-2,1,1,OUT);a(-5,0,1,1,OUT); // đầu tựa gối bên trái + mắt nhắm
   a(-3,-3,6,5,c.shirt);a(3,-3,4,5,c.pants);a(7,-3,1,5,'#5b4a52'); // thân duỗi ngang
   a(-2,-3-br,7,5,'#e9dcc3'); // đắp chăn mỏng
  }else{ // Nằm ngửa dọc trên nệm giường, đầu kê gối, đắp chăn ấm
   a(-4,-13,8,3,c.hair);a(-4,-10,1,3,c.hair);a(3,-10,1,3,c.hair);a(-3,-10,6,4,'#f5d3b3'); // đầu nằm trên gối
   a(-2,-8,2,1,OUT);a(1,-8,2,1,OUT); // hai mắt nhắm tít (- -)
   a(-4,-6,8,3,c.shirt);a(-5,-6,1,2,'#f5d3b3');a(4,-6,1,2,'#f5d3b3'); // vai + tay đặt lên chăn
   a(-5,-3-br,10,6,'#f4efe6');a(-5,-2-br,10,5,c.shirt);a(-4,3,3,2,'#f5d3b3');a(1,3,3,2,'#f5d3b3'); // chăn đắp + bàn chân
  }
  P.forEach(([x,y,w,h])=>R(g,X+x*u-1,Y+y*u-1,w*u+2,h*u+2,OUT));
  P.forEach(([x,y,w,h,k])=>R(g,X+x*u,Y+y*u,w*u,h*u,k));
  return;
 }
 if(sit){a(-3,-2,6,2,c.pants);a(-3,0,6,1,'#5b4a52')}else{a(-3,-3-(f?1:0),2,3,c.pants);a(1,-3-(f?0:1),2,3,c.pants);a(-3,-1-(f?1:0),2,1,'#5b4a52');a(1,-1-(f?0:1),2,1,'#5b4a52')} // chân / ngồi
 a(-3,-7+dy,6,4,c.shirt);a(-4,-7+dy,1,3,c.shirt);a(3,-7+dy,1,3,c.shirt);a(-4,-4+dy,1,1,'#f5d3b3');a(3,-4+dy,1,1,'#f5d3b3'); // thân + tay
 a(-3,-11+dy,6,4,'#f5d3b3');a(-4,-14+dy,8,3,c.hair);a(-4,-11+dy,1,3,c.hair);a(3,-11+dy,1,3,c.hair); // đầu + tóc
 if(c.dir==1)a(-3,-11+dy,6,4,c.hair);else if(c.dir==2)a(-2,-10+dy,1,1,OUT);else if(c.dir==3)a(1,-10+dy,1,1,OUT);else{a(-2,-10+dy,1,1,OUT);a(1,-10+dy,1,1,OUT)} // mắt theo hướng
 if(c.cup){a(3,-6+dy,2,2,'#f4efe6');a(3,-6+dy,2,1,'#8c5a3c')}
 const by=c.mv?-(t*8%2|0):0;P.forEach(([x,y,w,h])=>R(g,X+x*u-1,Y+y*u-1+by,w*u+2,h*u+2,OUT));P.forEach(([x,y,w,h,k])=>R(g,X+x*u,Y+y*u+by,w*u,h*u,k));
 // Điểm sáng tóc & má hồng tinh tế (chất pixel HD)
 R(g,X-3*u+1,Y+(-13+dy)*u+by,4,2,'rgba(255,255,255,.28)');
 if(c.dir==0){R(g,X-3*u,Y+(-9+dy)*u+by,2,1,'rgba(255,130,145,.55)');R(g,X+2*u,Y+(-9+dy)*u+by,2,1,'rgba(255,130,145,.55)')}
 R(g,X-2*u,Y+(-7+dy)*u+by,8,1,'rgba(255,255,255,.2)');
}
/* ===== UI ===== */
const UI={tm:0,
 hud(d){$('#an').textContent=d.n;$('#rk').innerHTML=d.rk?'Cấp bậc: '+d.rk.map((r,i)=>'<i class="'+(i==ENGINE.p.rk?'on':'')+'">'+r+'</i>').join(' → '):'<i class="on">Khu thư giãn · chỉ hiện tên & danh hiệu VIP</i>'}, // tên khu + cấp bậc
 prompt(s){const e=$('#pr');e.style.display=s?'block':'none';e.textContent=s}, // gợi ý [E]
 toast(s){const e=$('#tt');e.textContent=s;e.style.display='block';clearTimeout(this.tm);this.tm=setTimeout(()=>e.style.display='none',2200)}, // thông báo ngắn
 act(type,pl){
  const WEB_ONLY=new Set(['open_han_psych','open_psych','teach_han','open_leaderboard','open_leaderboard_fountain','open_skin_studio']);
  if(typeof window.onHanMapAction=='function'){window.onHanMapAction(type,pl);return true;}
  if(WEB_ONLY.has(type)){this.toast('Sắp có');}
  return false;
 }, // hook cho app thật
 init(){const TM=[['auto','🌗 Auto'],['day','☀ Sáng'],['sunset','🌇 Chiều'],['night','🌙 Tối']];let ti=0;$('#tCyc').onclick=()=>{ti=(ti+1)%4;LIGHTING.mode=TM[ti][0];$('#tCyc').textContent=TM[ti][1]};
  $('#mb').onclick=()=>WMAP.toggle(); // mở/tắt Bản đồ Thế giới
  addEventListener('keydown',e=>{const k=e.key.length==1?e.key.toLowerCase():e.key;if(WMAP.on()){if((k=='m'||k=='Escape')&&!e.repeat)WMAP.close();return} // đang mở bản đồ: chặn phím điều khiển nhân vật
  ENGINE.keys[k]=1;if(k=='e'&&!e.repeat)ENGINE.use();if(k=='f'&&!e.repeat)ITM.use();if(k=='q'&&!e.repeat)ITM.drop();if(k=='Escape')UI.menuClose();if(k=='m'&&!e.repeat)WMAP.open();if(k.startsWith('Arrow'))e.preventDefault()});addEventListener('keyup',e=>{ENGINE.keys[e.key.length==1?e.key.toLowerCase():e.key]=0});addEventListener('blur',()=>ENGINE.keys={});
  const j=$('#joy'),kn=j.firstElementChild,mv=e=>{const r=j.getBoundingClientRect(),x=(e.clientX-r.left-52)/40,y=(e.clientY-r.top-52)/40,l=Math.max(1,Math.hypot(x,y));ENGINE.joy={x:x/l,y:y/l};kn.style.transform='translate('+x/l*30+'px,'+y/l*30+'px)'}; // joystick ảo
  j.onpointerdown=e=>{j.setPointerCapture(e.pointerId);mv(e)};j.onpointermove=e=>{if(e.buttons||e.pointerType=='touch')mv(e)};j.onpointerup=j.onpointercancel=()=>{ENGINE.joy={x:0,y:0};kn.style.transform=''};$('#eb').onpointerdown=()=>ENGINE.use();$('#fb').onpointerdown=()=>ITM.use();$('#qb').onpointerdown=()=>ITM.drop()}}; // nút [E] cảm ứng

/* ===== ITEMS: kho 37 vật dụng (pixel 14x14) + ô đặt đồ + công dụng ===== */
const SH={ // khuôn vẽ pixel 14x14 dùng chung
 glass:(g,c)=>{OL(g,4,3,6,10,'#e8f4f8');R(g,5,5,4,7,c[0]);R(g,5,10,4,2,c[1]);R(g,8,0,1,6,c[2])}, // ly cao + ống hút
 mug:(g,c)=>{OL(g,3,5,7,7,'#f4efe6');R(g,4,6,5,2,c[0]);R(g,10,7,2,3,'#f4efe6');R(g,5,1,1,3,'#cfd6dc');R(g,7,2,1,3,'#cfd6dc')}, // cốc có khói
 plate:(g,c)=>{OL(g,1,10,12,2,'#f4efe6');c.forEach((k,i)=>{disc(g,4+i*3,8-i%2,2,OUT);disc(g,4+i*3,8-i%2,1,k)})}, // đĩa trái cây
 bowl:(g,c)=>{OL(g,3,6,8,7,c[0]);R(g,3,6,8,1,'#f4efe6');R(g,5,1,1,4,'#cfd6dc');R(g,8,2,1,3,'#cfd6dc')}, // mì ly
 pot:(g,c)=>{OL(g,3,5,8,7,c[0]);R(g,1,6,2,2,c[0]);R(g,11,6,2,4,c[0]);OL(g,5,3,4,2,c[1])}, // ấm trà
 croi:g=>{OL(g,2,5,10,6,'#d9a070');R(g,5,5,1,6,'#b58059');R(g,8,5,1,6,'#b58059');R(g,3,6,8,1,'#f0c590')}, // croissant
 donut:(g,c)=>{disc(g,7,7,6,OUT);disc(g,7,7,5,'#d9a070');disc(g,7,7,4,c[0]);disc(g,7,7,1,OUT);R(g,4,5,1,1,'#fff');R(g,9,4,1,1,'#f5d86a')}, // donut
 tira:g=>{OL(g,2,5,10,7,'#f4efe6');R(g,3,6,8,2,'#6b4028');R(g,3,9,8,2,'#e0c39a')}, // tiramisu
 sand:g=>{OL(g,2,3,10,3,'#d9a070');R(g,3,6,8,1,'#78ad65');R(g,3,7,8,1,'#a84a3e');OL(g,2,9,10,3,'#d9a070')}, // bánh mì kẹp
 book:(g,c)=>{OL(g,2,1,10,12,c[0]);R(g,2,1,2,12,c[1]);R(g,6,4,4,1,'#f4efe6');R(g,6,7,4,1,'#f4efe6')}, // sách
 note:g=>{OL(g,3,3,8,8,'#f5d86a');R(g,5,5,5,1,'#8c5a3c');R(g,5,7,4,1,'#8c5a3c');R(g,10,9,3,1,'#3d526b')}, // giấy note + bút
 lamp:(g,c)=>{OL(g,3,1,8,4,c[0]);R(g,6,5,2,6,'#5b4a52');OL(g,4,11,6,2,'#5b4a52')}, // đèn bàn
 hg:g=>{OL(g,3,0,8,2,'#8c5a3c');OL(g,3,12,8,2,'#8c5a3c');R(g,4,2,6,3,'#bcd7e6');R(g,6,5,2,3,'#bcd7e6');R(g,4,8,6,4,'#bcd7e6');R(g,5,9,4,3,'#f5d86a')}, // đồng hồ cát
 lens:g=>{disc(g,5,5,4,OUT);disc(g,5,5,3,'#bcd7e6');R(g,8,8,2,5,'#6b4028')}, // kính lúp
 fan:(g,c)=>{for(let i=0;i<5;i++)R(g,2+i*2,3+Math.abs(i-2),2,8-Math.abs(i-2)*2,i%2?c[0]:c[1]);R(g,6,11,2,3,'#6b4028')}, // quạt xếp
 rose:(g,c)=>{R(g,6,6,2,8,'#467349');R(g,8,9,3,2,'#78ad65');disc(g,7,4,3,OUT);disc(g,7,4,2,c[0])}, // hoa hồng
 scep:(g,c)=>{R(g,6,5,2,9,'#d9a93a');disc(g,7,3,3,OUT);disc(g,7,3,2,c[0]);R(g,5,0,4,1,'#d9a93a')}, // quyền trượng
 perf:(g,c)=>{OL(g,4,5,6,8,c[0]);R(g,6,2,2,3,'#d9a93a');R(g,5,1,4,2,'#d9a93a')}, // nước hoa
 cam:g=>{OL(g,1,4,12,8,'#5b4a52');R(g,2,5,10,2,'#8f877a');disc(g,7,8,3,OUT);disc(g,7,8,2,'#7aa6c2');R(g,9,2,3,2,'#f4efe6')}, // máy ảnh
 lant:(g,c)=>{OL(g,4,2,6,9,c[0]);R(g,5,4,4,5,'#ffe6a0');R(g,6,0,2,2,OUT);R(g,6,11,2,3,c[1])}, // đèn lồng giấy
 jar:g=>{OL(g,3,3,8,10,'#bcd7e6');R(g,4,1,6,2,'#8c5a3c');R(g,5,6,1,1,'#f5ee70');R(g,8,8,1,1,'#f5ee70');R(g,6,10,1,1,'#f5ee70')}, // hũ đom đóm
 cndl:g=>{OL(g,5,6,4,7,'#f4efe6');R(g,6,2,2,3,'#f5a83a');R(g,6,3,2,1,'#fff3a0')}, // nến
 guit:g=>{disc(g,5,9,4,OUT);disc(g,5,9,3,'#b58059');R(g,5,8,2,2,OUT);R(g,8,1,2,7,'#6b4028')}, // guitar mini
 flow:g=>{R(g,4,6,1,7,'#467349');R(g,9,5,1,8,'#467349');R(g,7,8,1,5,'#467349');disc(g,4,4,2,'#f2b6c8');disc(g,9,3,2,'#f5d86a');disc(g,7,6,2,'#fff3f0')}, // bó hoa dại
 cone:(g,c)=>{R(g,4,7,6,6,'#d9a070');R(g,5,10,4,1,'#b58059');disc(g,7,5,4,OUT);disc(g,7,5,3,c[0])}, // kem ốc quế
 tray:g=>{OL(g,1,7,12,4,'#8f877a');R(g,2,8,10,1,'#bdb4a4');R(g,0,8,1,2,OUT);R(g,13,8,1,2,OUT)},popc:g=>{OL(g,3,5,8,8,'#e63946');R(g,5,5,2,8,'#fff4de');R(g,9,5,1,8,'#fff4de');disc(g,5,4,2,'#ffe680');disc(g,8,3,2,'#fff4b8');disc(g,10,4,2,'#ffe680')},medk:g=>{OL(g,2,4,10,8,'#f8fafc');R(g,5,2,4,2,'#94a3b8');R(g,6,5,2,6,'#ef4444');R(g,4,7,6,2,'#ef4444')},fishi:g=>{OL(g,3,5,7,5,'#38bdf8');R(g,10,6,3,3,'#0284c7');R(g,4,6,2,2,'#e0f2fe');R(g,5,7,1,1,OUT)},meati:g=>{OL(g,2,4,10,7,'#dc2626');R(g,4,6,6,3,'#fca5a5');R(g,5,7,2,1,'#fff')},vegi:g=>{disc(g,7,8,4,OUT);disc(g,7,8,3,'#22c55e');disc(g,5,6,2,'#86efac');disc(g,9,6,2,'#4ade80')},rodi:g=>{R(g,2,11,2,2,'#78350f');for(let i=0;i<9;i++)R(g,3+i,10-i,1,1,'#b45309');R(g,11,2,1,8,'#e2e8f0');R(g,10,10,2,2,'#ef4444')},umbr:g=>{R(g,6,6,2,7,'#78350f');OL(g,2,3,10,4,'#3b82f6');R(g,5,3,4,4,'#93c5fd')}}; // khay phục vụ
const I=(n,g,s,c,q)=>({n,g,s,c,q}); // 1 dòng catalog: tên, nhóm, khuôn, màu, câu thoại
const ITEMS_CATALOG={
 boba:I('Trà sữa trân châu','drink','glass',['#c9a27a','#3b2a24','#d9a93a'],'Trà sữa 50% đường, đỉnh!'),matcha:I('Matcha đá xay','drink','glass',['#78ad65','#f4efe6','#f4efe6'],'Matcha đậm vị, mát rượi!'),
 iced_coffee:I('Cà phê sữa đá','drink','glass',['#8c5a3c','#f4efe6','#bdb4a4'],'Cà phê sữa đá tỉnh cả người!'),hot_coffee:I('Cappuccino nóng','drink','mug',['#6b4028'],'Thơm quá, nóng hổi!'),
 peach_tea:I('Trà đào cam sả','drink','glass',['#f2a56a','#f2b6c8','#78ad65'],'Đào giòn, sả thơm!'),strawberry:I('Sinh tố dâu','drink','glass',['#f2829a','#fff3f0','#a84a3e'],'Dâu ngọt lịm tim!'),
 soda:I('Soda chanh bạc hà','drink','glass',['#b8e6a0','#f4efe6','#78ad65'],'Sảng khoái bạc hà!'),teapot:I('Ấm trà gốm','drink','pot',['#6b8fb0','#3d526b'],'Trà ấm, lòng cũng ấm.'),
 croissant:I('Bánh Croissant','food','croi',[],'Croissant giòn rụm!'),donut:I('Bánh Donut dâu','food','donut',['#f2b6c8'],'Donut dâu ngọt thật!'),tiramisu:I('Bánh Tiramisu','food','tira',[],'Tiramisu mềm như mây!'),
 sandwich:I('Bánh mì kẹp','food','sand',[],'Bánh mì kẹp no nê!'),cup_noodle:I('Mì ly nóng','food','bowl',['#a84a3e'],'Mì nóng hổi cứu đói!'),fruit_plate:I('Đĩa trái cây','food','plate',['#a84a3e','#f2a56a','#78ad65'],'Trái cây tươi mát!'),
 tray:I('Khay phục vụ','misc','tray',[],'Mời quý khách dùng món ạ!'),
 book_math:I('Sách Toán','book','book',['#3d526b','#2f4157']),book_physics:I('Sách Vật Lý','book','book',['#7a5aa0','#54407a']),book_chem:I('Sách Hóa Học','book','book',['#5a8f58','#467349']),
 book_lit:I('Sách Văn Học','book','book',['#87372e','#5e2620']),book_eng:I('Từ điển Tiếng Anh','book','book',['#d9a93a','#a98028']),book_manga:I('Truyện tranh Manga','book','book',['#f2b6c8','#d98aa4']),book_secret:I('Sổ tay Bí kíp','book','book',['#8c5a3c','#6b4028']),
 sticky_note:I('Giấy Note & Bút','note','note',[]),desk_lamp:I('Đèn bàn mini','light','lamp',['#f2c76a']),hourglass:I('Đồng hồ cát','hg','hg',[]),magnifier:I('Kính lúp','misc','lens',[],'Soi kỹ từng chi tiết nhỏ...'),
 fan:I('Quạt xếp Hoàng gia','spray','fan',['#a84a3e','#d9a93a']),rose:I('Hoa hồng vàng','misc','rose',['#d9a93a'],'Hoa hồng vàng thơm quá!'),scepter:I('Quyền trượng mini','misc','scep',['#a84a3e'],'Ta là Hoàng gia!'),
 perfume:I('Chai nước hoa Luxury','spray','perf',['#f2b6c8']),camera:I('Máy ảnh cổ điển','camera','cam',[]),
 lantern:I('Đèn lồng giấy','light','lant',['#a84a3e','#d9a93a']),firefly_jar:I('Hũ đom đóm','light','jar',[]),candle:I('Nến thơm','light','cndl',[]),guitar:I('Đàn Guitar mini','guitar','guit',[]),
 flower:I('Bó hoa dại','misc','flow',[],'Hoa dại thơm dịu!'),icecream:I('Que kem ốc quế','food','cone',['#f2b6c8'],'Kem mát lạnh, đã quá!'),
 popcorn:I('Bắp rang bơ','food','popc',[],'Bắp rang bơ giòn rụm, thơm lừng! 🍿'),first_aid:I('Bộ sơ cứu Y tế','misc','medk',[],'Đã dùng Bộ sơ cứu — khỏe khoắn trở lại! 🩹'),med_kit:I('Thuốc bổ Năng lượng','food','medk',[],'Uống vitamin tăng lực cực đã! 💊'),fresh_fish:I('Cá tươi sống','food','fishi',[],'Cá tươi rói mới mua ngoài chợ! 🐟'),fresh_meat:I('Thịt tươi sạch','food','meati',[],'Thịt ngon đem về nấu nướng! 🥩'),veggies:I('Rau củ tươi','food','vegi',[],'Rau xanh giòn ngọt! 🥬'),fishing_rod:I('Cần câu cá','misc','rodi',[],'Sẵn sàng ra bờ sông câu cá lớn! 🎣'),umbrella_hand:I('Ô che mưa','misc','umbr',[],'Che nắng che mưa cực tiện! ☂️'),empty:I('Ly/đĩa rỗng','junk','glass',['#e8f4f8','#e8f4f8','#e8f4f8'])}; // 37 món + 1 món rỗng
const BOOKS={book_math:['Δ = b² − 4ac: Δ > 0 thì có 2 nghiệm phân biệt.','sin²x + cos²x = 1 — nhớ mãi không quên.','(a+b)² = a² + 2ab + b²'],book_physics:['v = s / t · F = m · a','Định luật bảo toàn năng lượng: năng lượng không tự mất đi.','P = U · I (công suất = hiệu điện thế × dòng điện)'],
 book_chem:['H₂O: 2 hiđro + 1 oxi = nước.','pH < 7 là axit, pH > 7 là bazơ.','Na, K, Li là kim loại kiềm — phản ứng mạnh với nước.'],book_lit:['“Có công mài sắt, có ngày nên kim.”','“Ăn quả nhớ kẻ trồng cây.”','“Học, học nữa, học mãi.”'],
 book_eng:['serendipity (n) — sự tình cờ may mắn','resilient (adj) — kiên cường, mau hồi phục','procrastinate (v) — trì hoãn'],book_manga:['Nhân vật chính: “Hôm nay mình sẽ dậy sớm!” (rồi ngủ tiếp)','Chap 1: Bạn học bỗng thành siêu anh hùng… vì quên mang bài tập.'],
 book_secret:['Bí kíp: học 25 phút, nghỉ 5 phút (Pomodoro).','Ôn bài trước khi ngủ giúp nhớ lâu hơn.','Tự giảng lại bài cho người khác = hiểu sâu gấp đôi.']}; // nội dung thẻ đọc
const SL={table:[[-12,-20],[12,-20]],desk:[[-12,-21],[12,-21]],desk_long:[[-26,-22],[0,-22],[26,-22]],desk_round:[[-10,-22],[10,-22]],desk_carrel:[[0,-22]],desk_school:[[-15,-20],[15,-20]],desk_lab:[[-14,-22],[14,-22]],counter:[[-14,-36],[0,-36],[8,-44],[22,-44],[36,-44]],display:[[-14,-17],[0,-17],[14,-17]],crate:[[0,-22]]}; // ô đặt đồ (dx,dy so với chân vật thể)
const SEED={cafe:{counter:[['boba','matcha','iced_coffee','croissant','donut']],table:[['hot_coffee','tiramisu'],['teapot','croissant'],['soda','sandwich'],['strawberry'],['cup_noodle','peach_tea'],['fruit_plate','tray'],['iced_coffee']]},
 lib:{desk:[['book_math','desk_lamp'],['book_eng','hourglass']],desk_long:[['book_physics','desk_lamp','book_chem'],['book_lit','candle','book_secret']],desk_round:[['book_manga','sticky_note'],['book_eng','magnifier']],desk_carrel:[['book_math'],['hourglass'],['sticky_note']]},school:{desk_school:[['book_math','sticky_note'],['book_physics'],['book_chem'],['book_eng']],desk_long:[['book_lit','desk_lamp','book_secret']],desk_round:[['book_manga','boba']]},lux:{display:[['fan'],['rose'],['scepter'],['perfume'],['camera','rose'],['perfume','fan']]},
 plaza:{table:[['icecream','flower'],['guitar','candle']],crate:[['lantern']]},park:{table:[['lantern','firefly_jar','candle']]}}; // đồ bày sẵn từng khu
const LT={desk_lamp:[85,.6],candle:[75,.55],lantern:[80,.6],firefly_jar:[55,.5]},HG=60; // quầng sáng & thời gian đồng hồ cát (60s demo)
const tableItems=[]; // {mapId,tableId,slotIdx,itemId,state,noteText,on,t0} — sẵn sàng đồng bộ Supabase
const IC={},ic=id=>IC[id]||(()=>{const[c,g]=mk(14,14),it=ITEMS_CATALOG[id];SH[it.s](g,it.c);return IC[id]=c})(); // cache icon
const tid=o=>Math.round(o.x)+'_'+Math.round(o.y),CI=id=>ITEMS_CATALOG[id]; // id bàn, tra catalog
const ITM={held:null,fx:[],fl:0,rd:null,ac:null,
 slots(o){return (SL[o.k]||[]).map((d,i)=>({i,x:o.x+d[0],y:o.y+d[1]}))}, // tọa độ ô đặt đồ
 at(m,o,i){return tableItems.find(t=>t.mapId==m.id&&t.tableId==tid(o)&&t.slotIdx==i)}, // món đang nằm ở ô
 seed(m){if(this.sd=this.sd||{},this.sd[m.id])return;this.sd[m.id]=1;const S=SEED[m.id]||{};Object.keys(S).forEach(k=>{let n=0;m.objs.forEach(o=>{if(o.k!=k)return;(S[k][n++]||[]).forEach((id,i)=>tableItems.push({mapId:m.id,tableId:tid(o),slotIdx:i,itemId:id,state:0,on:/candle|lantern|firefly/.test(id)?1:0,noteText:id=='sticky_note'?'Nhớ ôn bài nhé!':'',t0:0}))})})}, // gieo đồ bày sẵn
 cands(L,E){const p=E.p,m=E.m,h=this.held;m.objs.forEach(o=>{if(!SL[o.k])return;this.slots(o).forEach(q=>{const t=this.at(m,o,q.i),d=Math.hypot(p.x-q.x,p.y-q.y);
  if(t&&!h&&d<=52)L.push({d:d-16,t:'item',o:t,l:t.noteText?'Đọc ghi chú':'Cầm '+CI(t.itemId).n});if(!t&&h&&d<=58)L.push({d:d-20,t:'put',o:{o,q},l:'Đặt lên bàn'})})})}, // gợi ý [E]
 take(t){if(t.noteText&&t.itemId=='sticky_note'){UI.toast('📝 '+t.noteText);return}this.held={...t};tableItems.splice(tableItems.indexOf(t),1);UI.toast('Đã cầm '+CI(t.itemId).n)}, // nhặt từ bàn
 put({o,q}){const h=this.held;tableItems.push({...h,mapId:ENGINE.m.id,tableId:tid(o),slotIdx:q.i});this.held=null;UI.toast('Đã đặt lên bàn')}, // đặt lên bàn
 give(id){if(this.held){UI.toast('Tay đang cầm đồ — bấm Q để bỏ trước');return}this.held={itemId:id,state:0,on:0,noteText:'',t0:0};UI.toast('Đã cầm '+CI(id).n)}, // lấy từ menu
 drop(){const E=ENGINE,p=E.p;if(this.held){this.held=null;this.closeRead();UI.toast('Đã dọn đồ');return}const t=this.nearItem(E);if(t){tableItems.splice(tableItems.indexOf(t),1);UI.toast('Đã dọn khỏi bàn')}}, // [Q] dọn
 nearItem(E){const p=E.p,r=p.sit?90:52;let b=null,bd=r;E.m.objs.forEach(o=>{if(!SL[o.k])return;this.slots(o).forEach(q=>{const t=this.at(E.m,o,q.i),d=Math.hypot(p.x-q.x,p.y-q.y);if(t&&d<bd){bd=d;b=t}})});return b}, // món gần nhất (ngồi thì xa hơn)
 hint(){const t=this.held||this.nearItem(ENGINE);return t?'  ·  [F] Dùng '+CI(t.itemId).n+(this.held?' · [Q] Bỏ':''):''}, // gợi ý [F]
 burst(n,ch,c){const p=ENGINE.p;for(let i=0;i<n;i++)this.fx.push({x:p.x+(Math.random()-.5)*14,y:p.y-30,vx:(Math.random()-.5)*30,vy:-14-Math.random()*16,t:1,ch,c})}, // hạt hiệu ứng
 say(s){const p=ENGINE.p;ENGINE.bub={s,x:p.x,y:p.y,t:2.6,n:'Bạn'}}, // bong bóng thoại
 snd(f,d,ty,v){try{const a=this.ac||(this.ac=new(window.AudioContext||window.webkitAudioContext)()),o=a.createOscillator(),g=a.createGain();o.type=ty||'triangle';o.frequency.value=f;g.gain.setValueAtTime(v||.12,a.currentTime);g.gain.exponentialRampToValueAtTime(.001,a.currentTime+d);o.connect(g);g.connect(a.destination);o.start();o.stop(a.currentTime+d)}catch(e){}}, // âm thanh Web Audio
 use(){const E=ENGINE,p=E.p,it=this.held||this.nearItem(E);if(!it){UI.toast('Chưa có đồ để dùng — lại gần món trên bàn hoặc lấy ở Menu/kệ');return}
  const id=it.itemId,c=CI(id),g=c.g;if(this.rd&&g=='book'){this.closeRead();return}
  if(g=='drink'||g=='food'){if(it.state>=3){UI.toast('Đã hết sạch — bấm [Q] để dọn');return}it.state++;this.burst(5,it.state==3?'★':'♥',it.state==3?'#f5d86a':'#f2829a');this.say(it.state==1?c.q:it.state==2?'Còn nửa, vẫn ngon lắm!':'Hết sạch rồi! (bấm Q để dọn)')} // 3 nấc ăn/uống
  else if(g=='book'){const a=BOOKS[id];this.rd=id;const e=$('#rd');e.innerHTML='<b>'+c.n+'</b><br>'+a[Math.random()*a.length|0];e.style.display='block';if(E.m.id=='lib'&&window.HAN_DAILY)window.HAN_DAILY.complete('book')} // thẻ đọc sách
  else if(g=='note'){if(this.held){const f=this.freeSlot(E);if(!f){UI.toast('Lại gần bàn còn chỗ trống để dán note');return}const tx=(prompt('Ghi chú (tối đa 40 ký tự):')||'').slice(0,40);if(!tx)return;tableItems.push({...it,mapId:E.m.id,tableId:tid(f.o),slotIdx:f.q.i,noteText:tx});this.held=null;UI.toast('📝 Đã dán note lên bàn')}else UI.toast('📝 '+it.noteText)} // dán note
  else if(g=='light'){it.on=it.on?0:1;UI.toast(it.on?'💡 Đã bật':'Đã tắt')} // bật/tắt sáng
  else if(g=='hg'){it.t0=E.t;it.done=0;UI.toast('⏳ Bắt đầu tập trung '+HG+' giây')} // lật đồng hồ cát
  else if(g=='guitar'){[220,277.2,329.6].forEach((f,i)=>setTimeout(()=>this.snd(f,1.3),i*70));this.burst(4,'♪','#f5d86a')} // hợp âm
  else if(g=='camera'){this.fl=.9;this.snd(1800,.04,'square',.08);setTimeout(()=>this.snd(900,.05,'square',.06),60)} // flash + tách
  else if(g=='spray'){const w=id=='fan';for(let i=0;i<10;i++)this.fx.push({x:p.x+(Math.random()-.5)*10,y:p.y-18,vx:(w?(Math.random()<.5?-1:1)*(25+Math.random()*20):(Math.random()-.5)*30),vy:w?(Math.random()-.5)*8:-12-Math.random()*14,t:1,ch:w?'~':'✦',c:w?'#e8f4f8':'#f5d86a'})}
  else{if(c.q)this.say(c.q);this.burst(4,'✦','#f5d86a')}}, // món còn lại
 freeSlot(E){const p=E.p;let b=null,bd=58;E.m.objs.forEach(o=>{this.slots(o).forEach(q=>{const d=Math.hypot(p.x-q.x,p.y-q.y);if(!this.at(E.m,o,q.i)&&d<bd){bd=d;b={o,q}}})});return b}, // ô trống gần nhất
 closeRead(){if(this.rd){this.rd=null;$('#rd').style.display='none'}},
 tick(dt){this.fx.forEach(f=>{f.x+=f.vx*dt;f.y+=f.vy*dt;f.t-=dt*1.1});this.fx=this.fx.filter(f=>f.t>0);if(this.fl>0)this.fl=Math.max(0,this.fl-dt*3);
  const hs=tableItems.filter(t=>t.mapId==ENGINE.m.id).concat(this.held?[this.held]:[]);hs.forEach(t=>{if(t.t0&&!t.done&&ENGINE.t-t.t0>=HG){t.done=1;UI.toast('⏳ Hết giờ tập trung! Nghỉ chút nhé');this.snd(880,.5,'sine')}})}, // hạt + đếm giờ
 px(g,it,x,y){const st=it.state||0,c=CI(it.itemId),ex=st>=3&&(c.g=='drink'||c.g=='food'),im=ic(ex?'empty':it.itemId),cut=(c.g=='drink'||c.g=='food')&&!ex?st*3:0;
  g.fillStyle='rgba(20,15,35,0.28)';g.fillRect(x+2,y+13,10,2);g.drawImage(im,0,cut,14,14-cut,x,y+cut,14,14-cut);
  if(it.t0&&!it.done){const f=Math.min(1,(ENGINE.t-it.t0)/HG);R(g,x-3,y-5,20,3,OUT);R(g,x-2,y-4,(18*(1-f))|0,1,'#f5d86a');R(g,x+7,y-3+(ENGINE.t*9%4|0),1,1,'#f5d86a')}}, // vẽ 1 món (vơi dần, đếm cát)
 drawOn(g,o,m){if(!SL[o.k])return;const S=this.slots(o);tableItems.forEach(it=>{if(it.mapId==m.id&&it.tableId==tid(o)){const q=S[it.slotIdx];if(q)this.px(g,it,q.x-7,q.y-13)}})}, // đồ nằm trên bàn
 drawHeld(g,p){const h=this.held;if(this.rd){R(g,p.x-9,p.y-19,18,11,OUT);R(g,p.x-8,p.y-18,8,9,'#f4efe6');R(g,p.x,p.y-18,8,9,'#e8e0d4');R(g,p.x,p.y-19,1,11,OUT)}
  if(h)this.px(g,h,p.x+5,p.y-24+(p.sit?5:0))}, // đồ đang cầm / sách đang mở
 lights(g,m,k,lite){const L=(x,y,id)=>{const l=LT[id];if(l)LIGHTING.glow(g,x,y,l[0],l[1]*k,lite)};tableItems.forEach(t=>{if(t.mapId!=m.id||!t.on||!LT[t.itemId])return;const o=m.objs.find(o=>tid(o)==t.tableId),q=o&&this.slots(o)[t.slotIdx];if(q)L(q.x,q.y-6,t.itemId)});
  if(this.held&&this.held.on)L(ENGINE.p.x+10,ENGINE.p.y-22,this.held.itemId)}, // quầng sáng ấm chiếu cả bàn
 drawFx(g){g.font="8px  'Segoe UI',Roboto,Arial,sans-serif";g.textAlign='center';this.fx.forEach(f=>{g.globalAlpha=Math.min(1,f.t*1.5);g.fillStyle=f.c;g.fillText(f.ch,f.x,f.y)});g.globalAlpha=1},
 flash(g){if(this.fl>0){g.fillStyle='rgba(255,255,255,'+this.fl+')';g.fillRect(0,0,VW,VH)}}};
UI._openCab=null;
UI.menu=(kind,obj)=>{
 const m=$('#mn');
 if(UI._openCab&&UI._openCab!==obj){UI._openCab.o.open=0;UI._openCab=null}
 if(obj&&obj.o)UI._openCab=obj;
 if(kind=='wardrobe'){
  const OUTFITS=[
   ['Đồng phục Đỏ','#3b2a24','#c0504a','#3d526b'],['Vest Đen Chủ tịch','#1f1d24','#2c2f3a','#1e2028'],
   ['Áo Tím Luxury','#d9a93a','#7a5aa0','#2b2030'],['Áo Xanh Học viện','#2b2030','#3d7391','#4a4e5a'],
   ['Hồng Pastel','#6b4028','#f2829a','#f4efe6'],['Cottage Xanh lá','#8c5a3c','#5a8f58','#6b4028'],
   ['Hoàng kim VIP','#2b2030','#d9a93a','#3d526b'],['Áo Trắng Café','#3b2a24','#f4efe6','#8c5a3c']
  ];
  m.innerHTML='<h3>👕 Tủ quần áo (đang mở) — Đổi trang phục <button id="mx">Đóng tủ</button></h3><div class="g"></div>';
  OUTFITS.forEach(([nm,hr,sh,pn])=>{
   const b=document.createElement('button');
   b.innerHTML='<span style="display:inline-block;width:14px;height:14px;border-radius:3px;background:'+sh+';border:2px solid '+pn+';flex:none"></span>'+nm;
   b.onclick=()=>{ENGINE.p.style={hair:hr,shirt:sh,pants:pn};ITM.snd(620,.08,'triangle',.08);UI.toast('👕 Đã thay bộ '+nm+'!');UI.menuClose()};
   m.lastChild.appendChild(b);
  });
  $('#mx').onclick=UI.menuClose;m.style.display='block';return;
 }
 const ids=kind=='cafe'||kind=='fridge'
  ?Object.keys(ITEMS_CATALOG).filter(i=>/drink|food/.test(CI(i).g)||i=='tray')
  :kind=='display'
   ?['fan','rose','scepter','perfume','camera']
   :['book_math','book_physics','book_chem','book_lit','book_eng','book_manga','book_secret','sticky_note','desk_lamp','hourglass','magnifier'];
 const title=kind=='fridge'?'🧊 Tủ lạnh (đang mở) — Lấy đồ ăn/uống':kind=='cafe'?'☕ Menu Café — chọn nhanh':kind=='display'?'👑 Tủ trưng bày (đang mở) — Lấy vật phẩm':'📚 Kệ sách — Chọn lấy sách cầm tay';
 m.innerHTML='<h3>'+title+' <button id="mx">Đóng</button></h3><div class="g"></div>';
 ids.forEach(i=>{
  const b=document.createElement('button'),im=new Image();im.src=ic(i).toDataURL();b.append(im,CI(i).n);
  b.onclick=()=>{
   ITM.give(i);
   if(kind=='books'&&obj&&obj.o){obj.o.taken=Math.min(18,(obj.o.taken||0)+1);ITM.snd(520,.06,'triangle',.07);UI.toast('📖 Đã lấy '+CI(i).n+' từ kệ · Bấm [F] để đọc hoặc [E] đặt lên bàn!')}
   UI.menuClose();
  };
  m.lastChild.appendChild(b);
 });
 $('#mx').onclick=UI.menuClose;m.style.display='block';
};
UI.menuClose=()=>{$('#mn').style.display='none';if(UI._openCab&&UI._openCab.o){UI._openCab.o.open=0;UI._openCab=null}};
/* ===== WORLD MAP: Bản đồ Thế giới Thành phố Ven Sông – Ven Biển 120×96 (đồng bộ địa hình & chấm đỏ vị trí thật) ===== */
const WMAP=(()=>{
const MW=380,MH=240,GOLD='#f5d86a',PF="'Segoe UI',Roboto,'Noto Sans','Helvetica Neue',Arial,sans-serif";
const mc=$('#wmv'),gm=mc.getContext('2d'),box=$('#wm');
let Sc=2,cssW=760,K=1,fr=0;
const st={on:0,hov:null,sel:null,shown:null,tmr:0};
const sx=tx=>tx/GEO.W*MW,sy=ty=>ty/GEO.H*MH; // đổi tọa độ tile 120x96 -> pixel 380x240

/* Các điểm dịch chuyển nhanh trên Bờ Tây / Đảo Xanh / Bờ Đông */
const ZN=[
  {id:'lib',   open:1,to:['city',23.0,28.0], l:'Phố Học thuật · Thư viện',s:'Thư viện',gp:'Bờ Tây Bắc',tx:23.0,ty:24,col:'#a84a3e',d:'Khu học thuật yên tĩnh cạnh hồ nước Tây Bắc — nơi đặt Thư viện Hân AI.'},
  {id:'lux',   open:1,to:['city',32.0,28.0], l:'Đại lộ Luxury',           s:'Luxury',  gp:'Bờ Tây',    tx:32.0,ty:24,col:'#7a5aa0',d:'Khu mua sắm thời trang cao cấp — có gương mở Xưởng Skin.'},
  {id:'plaza', open:1,to:['city',40,43],     l:'Quảng trường Trung tâm',  s:'Quảng trường',gp:'Bờ Tây Ven Sông',tx:39,ty:39,col:'#d9a93a',d:'Trái tim ven sông giữa Cầu Đèn LED & Cầu Vòm Vàng — đài phun nước, bảng Top tuần & chốt CSGT.'},
  {id:'cafe',  open:1,to:['city',32.5,62.5], l:'Phố Café & Showroom Xe',  s:'Showroom',gp:'Bờ Tây Nam',tx:32,ty:60,col:'#3d7391',d:'Phố Café & Showroom 18 Siêu xe / PKL mặt tiền đường rộng, sát Đại lộ Ven Sông.'},
  {id:'park',  open:1,to:['city',61,66],     l:'Công viên Đom Đóm',       s:'Đảo Xanh',gp:'Đảo Giữa Sông',tx:61,ty:68,col:'#467349',d:'Bán đảo xanh giữa lòng sông nối cầu gỗ từ Bờ Tây — tràn ngập đom đóm về đêm.'},
  {id:'home',  open:1,to:['city',GEO.PLOTS[0].x+.5,GEO.PLOTS[0].y+1.55], l:'Nhà số 01 · Nhà của bạn',s:'Nhà số 01',gp:'Khu dân cư Ven Biển',tx:GEO.PLOTS[0].x,ty:GEO.PLOTS[0].y,col:'#e06b4f',d:'Nhà số 01 riêng ven biển được cấp cho bạn — bấm [B] xây dựng hoặc [🤝 Ở chung] để chia sẻ mã ở chung với bạn bè.'},
  {id:'beach', open:1,to:['city',103,42],    l:'Bãi Biển Phía Đông',      s:'Bãi Biển',gp:'Ven Biển Đông',tx:105,ty:48,col:'#e6b84c',d:'Dải cát vàng dài với sóng bọt trắng, hàng dừa xanh & Đại lộ Ven Biển cực đẹp cho siêu xe.'}
];
ZN.forEach(z=>{z.x=sx(z.tx);z.y=sy(z.ty);z.hv=0;z.rc=[z.x-22,z.y-18,44,36]});

/* Vẽ địa hình tĩnh 380x240 bám sát 100% đường cong Bezier của bản đồ 120x96 */
const TER=(()=>{
  const[c,g]=mk(MW,MH);
  const bx=MW/GEO.W,by=MH/GEO.H; // tỉ lệ x, y độc lập để phủ trọn khung 380x240
  const mapPath=(fn)=>{g.save();g.scale(bx,by);fn(g,1);g.restore()};
  // 1. Nền xanh đất liền
  g.fillStyle='#5b8f57';g.fillRect(0,0,MW,MH);
  const r=RNG(20261212);
  for(let i=0;i<700;i++)R(g,r()*MW,r()*MH,2,1,r()<.5?'#4d7f4b':'#6fa364');
  // 2. Bãi cát vàng phía Đông
  g.save();g.scale(bx,by);
  g.fillStyle='#e8d59a';GEO.sandPath(g,1);g.fill();
  // 3. Sông lớn + Hồ Tây Bắc + Biển Đông
  g.fillStyle='#2e6d8f';GEO.riverPath(g,1);g.fill();GEO.lakePath(g,1);g.fill();
  g.fillStyle='#347ea3';GEO.seaPath(g,1);g.fill();
  // 4. Đảo nhỏ & Đảo Công viên Đom Đóm giữa sông
  g.fillStyle='#4a854b';GEO.isletPath(g,1);g.fill();GEO.islandPath(g,1);g.fill();
  // 5. Quảng trường trung tâm
  g.fillStyle='#d9d2c5';g.fillRect(33,32.5,12,13.5);
  // 6. Các trục Đại lộ cong (chính + nhánh)
  g.lineCap='round';g.lineJoin='round';
  g.strokeStyle='#cfc8bb';GEO.ROADS.forEach(rd=>{g.lineWidth=rd.w+1.1;GEO.strokeRoad(g,rd,1)});
  g.strokeStyle='#3c4252';GEO.ROADS.forEach(rd=>{g.lineWidth=rd.w*.95;GEO.strokeRoad(g,rd,1)});
  // Điểm nhấn đại lộ xanh lá xuyên Bờ Đông như ảnh mẫu
  g.strokeStyle='#52a878';g.lineWidth=1.1;GEO.strokeRoad(g,GEO.ROADS[2],1);
  // 7. 4 Cây Cầu Lớn + Cầu gỗ sang Đảo
  GEO.BRIDGES.forEach(b=>{
    g.fillStyle=b.st=='arch'?'#f5d86a':(b.st=='led'?'#7dd3fc':'#e8e4da');
    g.fillRect(b.x0,b.y-b.h/2-.3,b.x1-b.x0,b.h+.6);
    g.fillStyle='#3c4252';
    g.fillRect(b.x0,b.y-b.h/2+.3,b.x1-b.x0,b.h-.6);
  });
  const wb=GEO.WOOD_BR;
  g.fillStyle='#b58059';g.fillRect(wb.x0,wb.y-wb.h/2,wb.x1-wb.x0,wb.h);
  g.restore();

  // La bàn nhỏ góc trên trái
  const cx0=22,cy0=22;
  for(let a=0;a<6.28;a+=.12)R(g,cx0+Math.cos(a)*10,cy0+Math.sin(a)*10,1,1,'#e9dcc3');
  for(let i=-8;i<=8;i++){R(g,cx0,cy0+i,1,1,i<0?'#ff5c5c':'#e9dcc3');R(g,cx0+i,cy0,1,1,'#e9dcc3')}
  R(g,cx0-1,cy0-1,3,3,GOLD);
  return c;
})();

const hlz=()=>st.hov||st.sel;
function refresh(){
  const h=hlz(),z=h||ZN[2];if(!z)return;
  const b=$('#wmb'),bt=$('#wmg');
  $('#wmn').textContent=z.l;$('#wmp').textContent=z.gp;
  b.textContent='Đang mở';b.className='open';
  $('#wmd').textContent=z.d;
  $('#wmr').innerHTML='<i class="on">Thành phố Ven Sông – Ven Biển 120×96 · 4 Cây Cầu · 18 Xe Sang & PKL</i>';
  bt.disabled=!h;
  bt.textContent=h?'📍 Dịch chuyển tới '+h.s:'Chọn một khu trên bản đồ để dịch chuyển';
}
function tp(z){
  if(!z)return;close();
  try{ITM.snd(523,.1,'triangle',.08);setTimeout(()=>ITM.snd(784,.16,'triangle',.08),90)}catch(e){}
  const[id,tx,ty]=z.to;
  if(ENGINE.m&&ENGINE.m.id==id){
    if(window.HAN_DRIVE&&window.HAN_DRIVE.inCar)window.HAN_DRIVE.dismount();
    ENGINE.p.x=tx*T;ENGINE.p.y=ty*T;ENGINE.cam.x=ENGINE.p.x-VW/2;ENGINE.cam.y=ENGINE.p.y-VH/2;
    UI.toast('📍 Đã dịch chuyển tới '+z.l);
  }else ENGINE.go(id,tx,ty);
}
function size(){const r=mc.getBoundingClientRect();cssW=r.width||760;const dpr=Math.min(3,window.devicePixelRatio||1);Sc=Math.max(2,Math.round(cssW*dpr/MW));mc.width=MW*Sc;mc.height=MH*Sc;K=MW*Sc/cssW}
const pos=e=>{const r=mc.getBoundingClientRect();return[(e.clientX-r.left)/r.width*MW,(e.clientY-r.top)/r.height*MH]};
const zoneAt=(x,y)=>{for(let i=ZN.length-1;i>=0;i--){const a=ZN[i].rc;if(x>=a[0]&&x<=a[0]+a[2]&&y>=a[1]&&y<=a[1]+a[3])return ZN[i]}return null};
mc.addEventListener('pointermove',e=>{if(e.pointerType!='mouse')return;const z=zoneAt(...pos(e));st.hov=z;if(z)st.sel=z;mc.style.cursor=z?'pointer':'default'});
mc.addEventListener('pointerleave',()=>{st.hov=null});
mc.addEventListener('pointerup',e=>{if(e.button>0)return;const z=zoneAt(...pos(e));if(e.pointerType=='mouse'){if(z)tp(z)}else{st.sel=z||null;st.hov=null}});
$('#wmg').onclick=()=>tp(hlz());$('#wmx').onclick=()=>close();box.addEventListener('pointerdown',e=>{if(e.target===box)close()});
addEventListener('resize',()=>{if(st.on)size()});

let taken=[]; // các vùng đã bị chiếm trong khung hình: [x, y, rộng, cao] theo pixel thật
const clash=(a)=>taken.some(b=>a[0]<b[0]+b[2]&&a[0]+a[2]>b[0]&&a[1]<b[1]+b[3]&&a[1]+a[3]>b[1]); // hai khung có giao nhau không
function pill(g,txt,x,y,hl){
  g.setTransform(1,0,0,1,0,0);
  const fs=Math.round((cssW>=560?10:8.5)*K),pd=Math.round(K*2.8),b=Math.max(1,Math.round(K/2));
  g.textBaseline='middle';g.textAlign='center';g.font='bold '+fs+'px '+PF;
  const tw=g.measureText(txt).width,bw=Math.ceil(tw)+pd*2,bh=Math.round(fs+pd*1.2);
  const px=x*Sc,py=(y-7)*Sc,d=7*Sc,gap=2*b+2; // tâm chấm pin, bán kính né chấm, khe giữa hai nhãn
  const spots=[[px-bw/2,y*Sc],[px-bw/2,py-d-bh],[px+d,py-bh/2],[px-d-bw,py-bh/2], // dưới, trên, phải, trái
    [px-bw/2,y*Sc+bh+gap],[px-bw/2,py-d-2*bh-gap],[px+d,py+bh/2+gap],[px-d-bw,py+bh/2+gap]] // xa hơn: dưới, trên, chéo phải, chéo trái
    .map(([a,c])=>[Math.round(Math.max(b+1,Math.min(MW*Sc-bw-b-1,a))),Math.round(Math.max(b+1,Math.min(MH*Sc-bh-b-1,c)))]); // giữ nhãn trong bản đồ
  let i=spots.findIndex(([a,c])=>!clash([a-b,c-b,bw+2*b,bh+2*b]));if(i<0)i=0; // chỗ trống đầu tiên; hết chỗ thì về vị trí cũ
  const[x0,y0]=spots[i];taken.push([x0-b,y0-b,bw+2*b,bh+2*b]); // chốt vị trí và ghi nhận đã chiếm
  if(i>=4){g.strokeStyle='#d9a93a';g.lineWidth=b;g.beginPath();g.moveTo(px,py);g.lineTo(x0+bw/2,y0+bh/2);g.stroke()} // nhãn bị đẩy xa thì kẻ dây nối về pin
  g.fillStyle=hl?'#f5d86a':'#d9a93a';g.fillRect(x0-b,y0-b,bw+2*b,bh+2*b);
  g.fillStyle=hl?'#5a3240':'rgba(32,24,42,.92)';g.fillRect(x0,y0,bw,bh);
  g.fillStyle='#fff4de';g.fillText(txt,x0+bw/2,y0+bh/2+K*.2);
  g.setTransform(Sc,0,0,Sc,0,0);
}

function draw(now){
  const t=now/1000,g=gm,mode=LIGHTING.eff(),h=hlz();
  g.setTransform(Sc,0,0,Sc,0,0);g.imageSmoothingEnabled=false;g.globalAlpha=1;
  g.drawImage(TER,0,0);
  // Sóng biển động trên bản đồ thu nhỏ
  for(let y=4;y<MH;y+=8){
    const ex=sx(GEO.seaEdgeX(y/MH*GEO.H))+Math.sin(t*2+y*.2)*1.5;
    R(g,ex,y,2,3,'rgba(240,250,255,.75)');
  }
  if(mode=='night'){g.fillStyle='rgba(14,22,58,.36)';g.fillRect(0,0,MW,MH)}
  else if(mode=='sunset'){g.fillStyle='rgba(255,120,50,.14)';g.fillRect(0,0,MW,MH)}

  // Đồng bộ vị trí Lô đất hiện tại của người chơi lên Bản đồ Thế giới
  const hz=ZN.find(z=>z.id=='home');
  if(hz){hz.tx=HX;hz.ty=HY;hz.x=sx(HX);hz.y=sy(HY);hz.to=['city',HX+.5,HY+1.55];hz.rc=[hz.x-22,hz.y-18,44,36]}
  // Vẽ ô nhỏ đánh dấu toàn bộ 16 lô đất phân chia trên bản đồ
  GEO.PLOTS.forEach(pl=>{
    const lx=sx(pl.x),ly=sy(pl.y);
    R(g,lx-3,ly-2,6,4,pl.x==HX&&pl.y==HY?'#ff6b4a':(pl.npc?'#d9a93a':'#b8d8a8'));
  });
  // Điểm đánh dấu các phân khu
  ZN.forEach(z=>{
    const isH=z===h;
    disc(g,z.x,z.y,isH?7:5,OUT);
    disc(g,z.x,z.y,isH?6:4,isH?GOLD:z.col);
    disc(g,z.x,z.y,2,'#fff4de');
  });

  // CHẤM ĐỎ VỊ TRÍ NHÂN VẬT THEO THỜI GIAN THỰC
  let px=sx(40),py=sy(43);
  if(ENGINE.m){
    if(ENGINE.m.id=='city'){px=sx(ENGINE.p.x/T);py=sy(ENGINE.p.y/T)}
    else if(ENGINE.m.id=='lib'){px=sx(23);py=sy(26.5)}
    else if(ENGINE.m.id=='lux'){px=sx(32);py=sy(26.5)}
    else if(ENGINE.m.id=='cafe'){px=sx(26.5);py=sy(61)}
    else if(ENGINE.m.id=='park'){px=sx(61);py=sy(68)}
    else if(window.HAN_CIVIC&&window.HAN_CIVIC.indoorPos(ENGINE.m.id)){const q=window.HAN_CIVIC.indoorPos(ENGINE.m.id);px=sx(q[0]);py=sy(q[1])}else if(ENGINE.m.id.startsWith('home')){px=sx(HX);py=sy(HY)}
  }
  const rp=(t*1.2)%1;
  g.save();g.strokeStyle='rgba(255,75,75,'+(1-rp).toFixed(2)+')';g.lineWidth=1.5;
  g.beginPath();g.arc(px,py,4+rp*12,0,6.28);g.stroke();g.restore();
  disc(g,px,py,5,OUT);disc(g,px,py,4,'#ff3b3b');disc(g,px,py,1.5,'#fff');

  // Nhãn phân khu (trên điện thoại chỉ hiện biểu tượng, chạm mới hiện tên để không chồng nhau)
  taken=ZN.map(z=>[(z.x-5)*Sc,(z.y-5)*Sc,10*Sc,10*Sc]); // làm mới mỗi khung; chấm pin cũng là vật cản
  const isTouchMap=matchMedia('(pointer:coarse)').matches||innerWidth<760;
  const BASE_ICO={lib:'📚',lux:'✨',plaza:'⛲',cafe:'☕',park:'🌳',home:'🏠',beach:'🏖️'};
  const iconOf=z=>{
    if(BASE_ICO[z.id])return BASE_ICO[z.id];
    const m=(z.s||'').match(/^(\p{Extended_Pictographic}\uFE0F?)/u);
    return m?m[1]:'📍';
  };
  if(isTouchMap){
    g.setTransform(1,0,0,1,0,0);
    g.textBaseline='middle';g.textAlign='center';
    g.font=Math.round(12*K)+'px sans-serif';
    ZN.forEach(z=>{if(z!==h)g.fillText(iconOf(z),z.x*Sc,(z.y-9)*Sc)});
    g.setTransform(Sc,0,0,Sc,0,0);
    if(h)pill(g,h.s,h.x,h.y+7,true);
  }else{
    ZN.forEach(z=>{if(z!==h)pill(g,z.s,z.x,z.y+7,false)});
    if(h)pill(g,h.s,h.x,h.y+7,true);
  }
  // Chữ B trên la bàn
  g.setTransform(1,0,0,1,0,0);g.font='bold '+Math.round(8.5*K)+'px '+PF;g.textAlign='center';g.fillStyle='#fff4de';g.fillText('B',22*Sc,9*Sc);g.setTransform(Sc,0,0,Sc,0,0);
  if(h!==st.shown){st.shown=h;refresh()}
}
function frame(now){if(!st.on)return;requestAnimationFrame(frame);if(ENGINE.lite()&&(fr++&1))return;draw(now)}
function open(){if(st.on)return;st.on=1;ENGINE.keys={};ENGINE.joy={x:0,y:0};UI.menuClose();ITM.closeRead();clearTimeout(st.tmr);box.classList.add('show');box.setAttribute('aria-hidden','false');requestAnimationFrame(()=>box.classList.add('vis'));
 size();st.hov=null;st.sel=null;st.shown=undefined;refresh();requestAnimationFrame(frame)}
function close(){if(!st.on)return;st.on=0;box.classList.remove('vis');box.setAttribute('aria-hidden','true');clearTimeout(st.tmr);st.tmr=setTimeout(()=>box.classList.remove('show'),200)}
return{open,close,toggle:()=>st.on?close():open(),on:()=>st.on,_st:st,_z:ZN}})();
let HX=GEO.PLOTS[0].x,HY=GEO.PLOTS[0].y;