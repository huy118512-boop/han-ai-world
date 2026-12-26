'use strict';
/* ===== CÂY BÚA: NHÀ THAM SỐ + VẼ ĐƯỜNG ===== */
(()=>{
const S=a=>a.split('|');
const FR=S('Nhà gỗ ấm cúng|Nhà 2 tầng|Nhà chữ L|Biệt thự tháp tròn|Vườn mái rộng|Nhà kiểu Nhật|Nhà sàn gỗ|Nhà kính thực vật|Phố ban công|Lâu đài mini'),
AC=S('Ống khói|Ban công hoa|Hiên cột gỗ|Gác mái cửa tròn|Cầu thang ngoài|Giàn dây leo|Mái hiên sọc|Đèn treo tường|Hàng rào hiên|Chòi ngắm cảnh'),
RS=S('Ngói vảy cá|Ngói ống cổ|Mái bằng lan can|Chóp nhọn|Vòm cong|Mái rơm|Mái kính|Mái 2 tầng|Viền vàng Luxury|Phủ rêu hoa'),
WS=S('Gỗ ngang|Gỗ dọc|Gạch đỏ|Đá tảng|Thạch cao|Gạch trắng|Cẩm thạch|Tre Nhật|Kính khung sắt|Phủ dây leo'),
DS=S('Gỗ vòm|Đôi hoàng gia|Trượt Shoji|Kính hiện đại|Ô kính tròn|Viền hoa|Cổng sắt|Mái che|Tay nắm đồng|Vòm Luxury'),
CN=S('đỏ gạch|xanh biển|xanh lá|vàng mật|nâu gỗ|tím khói|kem|hồng đào|than|ngọc'),
C=S('#a84a3e|#3d6b8b|#4f7f50|#d9a93a|#8c5a3c|#7a5aa0|#e3d3b0|#d98a86|#514a5c|#4a9088');
const shade=(c,k)=>'#'+[1,3,5].map(i=>Math.max(0,Math.min(255,parseInt(c.substr(i,2),16)+k)).toString(16).padStart(2,'0')).join('');
const two=id=>[(id-1)/10|0,(id-1)%10];
/* khung: [rộng tường, cao tường, cao mái] */
const F=[[50,28,22],[48,42,20],[40,30,20],[40,32,20],[62,24,18],[58,26,16],[48,26,20],[52,30,20],[38,44,16],[56,36,14]];
let data={house:{shapeId:1,roofId:1,wallId:1,doorId:1},paths:[],furnitures:[],bowls:{},petsMeta:[],plotId:1,coHost:''};
let firstGrant=0;
function clean(d){const h={};for(const k in data.house)h[k]=Math.max(1,Math.min(100,d.house[k]|0));
 const bw={};if(d.bowls&&typeof d.bowls=='object'&&!Array.isArray(d.bowls))for(const k in d.bowls){const v=+d.bowls[k];if(isFinite(v))bw[String(k).slice(0,32)]=Math.max(0,Math.min(100,Math.round(v)))}
 const fn=(Array.isArray(d.furnitures)?d.furnitures:[]).filter(f=>Array.isArray(f)&&typeof f[0]=='string'&&isFinite(f[1])&&isFinite(f[2])).slice(0,80).map(f=>[f[0],+f[1],+f[2],f[3]?1:0]);
 const pm=(Array.isArray(d.petsMeta)?d.petsMeta:[]).slice(0,16);
 return{home:d.home,house:h,paths:(d.paths||[]).filter(p=>Array.isArray(p)&&['city','plaza','park'].includes(p[0])&&p[3]>=1&&p[3]<=20).slice(0,3000),furnitures:fn,bowls:bw,petsMeta:pm,preset:d.preset==null?null:(d.preset|0),plotId:d.plotId===0?0:(d.plotId|0)||1,coHost:typeof d.coHost=='string'?d.coHost.slice(0,24):''}}
try{const s=localStorage.getItem('han_build');if(s){const parsed=JSON.parse(s);if(!parsed.plotId)firstGrant=1;data=clean(parsed)}else firstGrant=1}catch(e){firstGrant=1}
/* ===== LÔ ĐẤT RIÊNG + HÀNG XÓM ===== (số nhà = plot.id, KHÔNG phải vị trí trong mảng) */
const plotById=id=>GEO.PLOTS.find(p=>p.id===id);
const SKY={id:0,x:9,y:86.5,ang:0,name:'Căn hộ Skyview'};   // hết lô -> ở chung cư
let myId=data.plotId;
const myPlot=()=>myId===0?SKY:plotById(myId)||plotById(1);
window.HAN_MY_PLOT=myId;
const nb=new Map();          // số lô -> nhà hàng xóm {uid,name,pub,house,home,items,sig,cv}
let guest=null,pending=null; // nhà đang tham quan
HX=myPlot().x;HY=myPlot().y;

/* ===== HỆ THỐNG CHỈ DẪN ĐẾN LÔ ĐẤT (GPS) + MÃ CHIA SẺ Ở CHUNG ===== */
const encodeShare=obj=>'HAN-CO-'+btoa(unescape(encodeURIComponent(JSON.stringify(obj))));
const decodeShare=str=>{const raw=str.trim().replace(/^HAN-CO-/,'');return JSON.parse(decodeURIComponent(escape(atob(raw))))};
const COLIV={
  guideOn:1,open:0,
  startGuide(msg){
    this.guideOn=1;
    if(msg)UI.toast(msg);
  },
  stopGuide(){this.guideOn=0;const g=$('#gps');if(g)g.classList.remove('on')},
  makeCode(owner){
    return encodeShare({v:1,owner:(owner||'Bạn').slice(0,20),plotId:myId,house:data.house,preset:data.preset,home:data.home});
  },
  joinCode(codeStr){
    try{
      const o=decodeShare(codeStr);
      if(!o||!o.house)throw 0;
      data.house=clean({house:o.house}).house;
      if(o.home)data.home=o.home;
      data.preset=o.preset==null?null:o.preset;
      data.coHost=o.owner||'Bạn bè';
      draft={...data.house};
      build();save();this.close();
      this.startGuide('🤝 Đã dọn vào ở chung nhà của '+data.coHost+'! Đi theo mũi tên chỉ dẫn nhé.');
      if(ENGINE.m&&ENGINE.m.id=='city'){const p=ENGINE.p;ENGINE.load('city',p.x/T,p.y/T)}
    }catch(e){UI.toast('❌ Mã chia sẻ ở chung không hợp lệ!')}
  },
  leaveCo(){
    data.coHost='';save();this.close();
    this.startGuide('🏠 Đã quay lại '+myPlot().name+' của bạn!');
  },
  toggle(){this.open?this.close():this.show()},
  close(){this.open=0;$('#coliv').style.display='none'},
  show(){
    this.open=1;ENGINE.keys={};
    const box=$('#coliv'),myCode=this.makeCode(window.HAN_GET_PLAYER_NAME?window.HAN_GET_PLAYER_NAME():'Công dân');
    box.innerHTML=
      '<h3><span>🤝 Ở CHUNG & MÃ CHIA SẺ: '+myPlot().name+'</span><button id="clX">✕</button></h3>'+
      '<p>Mỗi công dân mới vào đều được cấp cố định <b>'+myPlot().name+'</b>'+(data.coHost?' (đang ở chung cùng <b>'+data.coHost+'</b>)':'')+'. Bạn có thể đi theo <b>chỉ dẫn GPS</b> tới '+myPlot().name+' hoặc gửi/nhập <b>Mã chia sẻ ở chung</b> với bạn bè:</p>'+
      '<div class="crow"><button id="clNav" class="on" style="flex:1">📍 Bật chỉ dẫn GPS tới nhà</button>'+(data.coHost?'<button id="clLv">🏠 Về nhà riêng</button>':'')+'</div>'+
      '<div class="csec"><b>1. Mã chia sẻ ở chung của bạn (gửi cho bạn bè):</b>'+
      '<div class="crow" style="margin-top:4px"><input id="clMy" readonly value="'+myCode+'"><button id="clCp">📋 Sao chép</button></div></div>'+
      '<div class="csec"><b>2. Nhập Mã ở chung của bạn bè để dọn vào ở cùng:</b>'+
      '<div class="crow" style="margin-top:4px"><input id="clIn" placeholder="Dán mã HAN-CO-... vào đây"><button id="clGo" class="on">🤝 Ở chung</button></div></div>';
    box.style.display='block';
    $('#clX').onclick=()=>this.close();
    $('#clNav').onclick=()=>{this.close();this.startGuide('📍 Đã bật mũi tên chỉ dẫn tới '+myPlot().name)};
    if($('#clLv'))$('#clLv').onclick=()=>this.leaveCo();
    $('#clIn').onkeydown=$('#clIn').onkeyup=e=>e.stopPropagation();
    $('#clCp').onclick=()=>{
      const inp=$('#clMy');inp.select();
      (navigator.clipboard?navigator.clipboard.writeText(inp.value):Promise.reject()).then(()=>UI.toast('📋 Đã sao chép Mã chia sẻ ở chung!'),()=>UI.toast('Hãy sao chép mã trong ô!'));
    };
    $('#clGo').onclick=()=>this.joinCode($('#clIn').value);
  },
  drawGuide(g){
    const m=ENGINE.m,bar=$('#gps');
    if(!this.guideOn||!m||m.id!='city'){if(bar)bar.classList.remove('on');return}
    const tx=(HX+.5)*T,ty=(HY+1.6)*T,px=ENGINE.p.x,py=ENGINE.p.y;
    const dx=tx-px,dy=ty-py,dist=Math.hypot(dx,dy);
    if(dist<4.5*T){
      this.stopGuide();
      UI.toast('🎉 Đã tới '+(data.coHost?'nhà ở chung cùng '+data.coHost:myPlot().name)+'! Bước vào cửa hoặc bấm [B] để xây dựng.');
      return;
    }
    if(bar){
      bar.classList.add('on');
      $('#gpst').innerHTML='📍 Chỉ dẫn tới <b>'+(data.coHost?'Nhà ở chung ('+data.coHost+')':myPlot().name)+'</b> · còn <b>'+Math.round(dist/8)+'m</b>';
    }
    // 1. Mũi tên vàng xoay quanh nhân vật/xe chỉ thẳng hướng về Nhà số 01
    const ang=Math.atan2(dy,dx),r=38,ax=px+Math.cos(ang)*r,ay=py-12+Math.sin(ang)*r;
    g.save();g.translate(ax,ay);g.rotate(ang);
    g.fillStyle=OUT;g.beginPath();g.moveTo(10,0);g.lineTo(-6,-7);g.lineTo(-3,0);g.lineTo(-6,7);g.closePath();g.fill();
    g.fillStyle='#f5d86a';g.beginPath();g.moveTo(8,0);g.lineTo(-4,-5);g.lineTo(-2,0);g.lineTo(-4,5);g.closePath();g.fill();
    g.restore();
    // 2. Vòng sáng nhấp nháy đánh dấu trước cổng Lô đất đích
    const p=(ENGINE.t*1.1)%1;
    g.save();g.strokeStyle='rgba(245,216,106,'+(1-p).toFixed(2)+')';g.lineWidth=2;
    g.beginPath();g.ellipse(tx,ty,14+p*26,7+p*13,0,0,6.28);g.stroke();
    g.font="bold 9px  'Segoe UI',Roboto,Arial,sans-serif";g.textAlign='center';
    g.fillStyle=OUT;g.fillText('🏠 '+myPlot().name.toUpperCase(),tx+1,ty-17);
    g.fillStyle='#f5d86a';g.fillText('🏠 '+myPlot().name.toUpperCase(),tx,ty-18);
    g.restore();
  }
};
window.HAN_COLIV=COLIV;
$('#gpsCo').onclick=()=>COLIV.show();
$('#gpsX').onclick=()=>COLIV.stopGuide();
if(firstGrant)setTimeout(()=>save(),1000);
const save=()=>{try{localStorage.setItem('han_build',JSON.stringify(data))}catch(e){UI.toast('Không lưu được trên trình duyệt này')}};

const canvas=window.OffscreenCanvas?new OffscreenCanvas(192,192):mk(192,192)[0];
function paintWall(g,x,y,w,h,id){const[s,p]=two(id),c=C[p],d=shade(c,-38),l=shade(c,30);OL(g,x,y,w,h,c);
 for(let j=0;j<h;j++)for(let i=0;i<w;i++){const br=j%6==0||(i+(j/6&1)*5)%10==0;let k=0;
  if(s==0)k=j%5==0?d:0;else if(s==1)k=i%5==0?d:0;else if(s==2)k=br?l:0;else if(s==3)k=(j%9==0||(i+(j/9&1)*7)%13==0)?d:(i*7+j*3)%23==0?l:0;
  else if(s==4)k=(i*13+j*7)%41==0?d:0;else if(s==5)k=br?d:(j%6==1?l:0);else if(s==6)k=(i+j*2+((i*j)%5))%29==0?l:(i-j+96)%31==0?d:0;
  else if(s==7)k=i%7==0?d:j%12==3?l:0;else if(s==8)k=(i%10==0||j%12==0)?'#2b2030':(i-j+96)%10<2?'#e8f4f8':'#8fbfd6';
  else k=(i*5+Math.sin(j/3)*7+96|0)%17<3?'#467349':(i*11+j*5)%37==0?'#78ad65':0;
  if(k)R(g,x+i,y+j,1,1,k)}
 R(g,x,y+h-3,w,3,d)}
function paintRoof(g,cx,by,w,h,id){const[s,p]=two(id),c=C[p],d=shade(c,-38),l=shade(c,35);
 if(s==7){paintRoof(g,cx,by,w,h*.55|0,p+1);paintRoof(g,cx,by-(h*.55|0),w*.65|0,h*.55|0,p+1);return}
 if(s==2){OL(g,cx-w/2,by-6,w,6,c);for(let x=cx-w/2+1;x<cx+w/2;x+=5)R(g,x,by-13,2,7,d);R(g,cx-w/2,by-14,w,2,l);return}
 for(let j=0;j<h;j++){const t=(j+1)/h,half=(s==3?t:s==4?Math.sqrt(1-(1-t)**2):.55+.45*t)*w/2|0,y=by-h+j,x0=cx-half;
  R(g,x0-1,y,half*2+2,1,OUT);R(g,x0,y,half*2,1,s==6?'#9fd0e0':c);
  for(let i=0;i<half*2;i++){let k=0;
   if(s==0)k=(j%5==4&&(i+(j/5&1)*3)%6)||(j%5==3&&(i+(j/5&1)*3)%6==0)?d:0;else if(s==1)k=i%6==0?d:i%6==2?l:0;
   else if(s==5)k=(i*7+(j/3|0)*5)%5==0?d:(i*3+j)%11==0?l:0;else if(s==6)k=i%9==0||j%8==0?c:(i-j+96)%13==0?'#fff':0;
   else if(s==9)k=(i*13+j*29)%47==0?'#f2b6c8':(i*5+j*11)%7<2?'#5a8f58':j%5==4?d:0;else k=j%5==4?d:0;
   if(k)R(g,x0+i,y,1,1,k)}}
 R(g,cx-w/2,by-2,w,2,s==8?'#f5d86a':d);if(s==8)R(g,cx-1,by-h-4,3,4,'#f5d86a')}
function paintDoor(g,x,by,id){const[s,p]=two(id),c=C[p],d=shade(c,-40),w=s==1?18:14,y=by-20;x-=w/2;
 OL(g,x,y,w,20,c);if(s==0||s==9){R(g,x,y,3,2,OUT);R(g,x+w-3,y,3,2,OUT);R(g,x+3,y-2,w-6,2,c)}
 if(s==1){R(g,x+8,y,2,20,d);R(g,x+2,y+3,4,6,d);R(g,x+12,y+3,4,6,d);R(g,x,y-2,w,2,'#f5d86a')}
 if(s==2){R(g,x+1,y+1,w-2,18,'#f4efe6');for(let i=1;i<20;i+=5)R(g,x,y+i,w,1,c);R(g,x+6,y,2,20,c)}
 if(s==3){R(g,x+2,y+2,w-4,16,'#9fd0e0');R(g,x+4,y+3,2,8,'#fff')}
 if(s==4){disc(g,x+7,y+6,4,OUT);disc(g,x+7,y+6,3,'#9fd0e0')}
 if(s==5)for(let i=0;i<8;i++){R(g,x-3,y+i*3-2,3,3,i%2?'#f2b6c8':'#467349');R(g,x+w,y+i*3-2,3,3,i%2?'#467349':'#f5d86a')}
 if(s==6)for(let i=2;i<w;i+=3)R(g,x+i,y+1,1,19,OUT);
 if(s==7){OL(g,x-4,y-6,w+8,4,d)}
 if(s==8)for(let i=3;i<w;i+=4)R(g,x+i,y,1,20,d);
 if(s==9){R(g,x,y,1,20,'#f5d86a');R(g,x+w-1,y,1,20,'#f5d86a');R(g,x+3,y-2,w-6,1,'#f5d86a')}
 R(g,x+w-4,y+11,2,2,'#f5d86a')}
const win=(g,x,y,r)=>{if(r){disc(g,x+4,y+4,5,OUT);disc(g,x+4,y+4,4,'#9fd0e0')}else OL(g,x,y,9,9,'#9fd0e0');R(g,x+4,y,1,9,'#6b4028');R(g,x,y+4,9,1,'#6b4028')};
let smoke=null;
function build(h=data.house,cvs=canvas){const [f,a]=two(h.shapeId),[w,wh,rh]=F[f],g=cvs.getContext('2d');
 g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,192,192);g.setTransform(2,0,0,2,0,0);g.imageSmoothingEnabled=false;
 const base=f==6?84:92,x=48-w/2,top=base-wh;if(cvs===canvas)smoke=null;
 if(f==6){for(let i=x+2;i<x+w;i+=11)OL(g,i,base,3,9,'#6b4028')}
 if(a==9){OL(g,x+w-14,top-rh-2,2,rh+2,'#6b4028');paintRoof(g,x+w-9,top-rh,18,9,h.roofId)}
 if(a==0){OL(g,x+w-13,top-rh+2,7,rh,'#a84a3e');if(cvs===canvas)smoke=[(x+w-10)*2,(top-rh)*2]}
 if(f==2){paintWall(g,x+w-2,base-20,18,20,h.wallId);paintRoof(g,x+w+7,base-20,22,12,h.roofId)}
 paintWall(g,x,top,w,wh,h.wallId);
 if(f==3){paintWall(g,x-10,top-12,18,wh+12,h.wallId);paintRoof(g,x-1,top-12,24,18,h.roofId)}
 if(f==9)for(const tx of[x-7,x+w-7]){paintWall(g,tx,top-10,14,wh+10,h.wallId);paintRoof(g,tx+7,top-10,18,16,h.roofId)}
 paintRoof(g,48,top+1,w+(f==4||f==5?18:8),rh,h.roofId);
 if(f==5){OL(g,x-7,top+1,w+14,3,'#514a5c')}
 if(f==7)for(let i=x+4;i<x+w;i+=12){disc(g,i,base-5,4,'#467349');R(g,i,base-8,2,2,'#f2b6c8')}
 const two2=wh>=36;win(g,x+4,base-19);win(g,x+w-13,base-19);if(two2){win(g,x+4,top+5);win(g,x+w-13,top+5)}
 paintDoor(g,48,base,h.doorId);
 if(f==8){OL(g,x-2,base-24,w+4,2,'#514a5c');for(let i=x;i<x+w;i+=5)R(g,i,base-30,1,6,'#514a5c')}
 if(a==1){const y=two2?top+16:top+8;OL(g,32,y,32,4,'#8c5a3c');for(let i=33;i<63;i+=5)disc(g,i,y-1,2,i%2?'#f2b6c8':'#f5d86a')}
 if(a==2){OL(g,x-3,base-25,w+6,4,'#8c5a3c');for(const i of[x-2,33,60,x+w-1])OL(g,i,base-21,3,21,'#b58059')}
 if(a==3)win(g,44,top-rh/2-3|0,1);
 if(a==4)for(let i=0;i<7;i++)OL(g,x+w-4+i*2,base-18+i*3,7,2,'#b58059');
 if(a==5)for(let j=0;j<wh;j+=3){disc(g,x+1+(j%2)*3,top+j,3,'#467349');disc(g,x+2,top+j,1,'#78ad65')}
 if(a==6){const y=base-27;for(let i=0;i<28;i+=4){R(g,34+i,y,4,5,i%8?'#fff4de':'#a84a3e')}R(g,34,y-1,28,1,OUT)}
 if(a==7)for(const i of[35,57]){OL(g,i,base-18,4,6,'#f2c76a');R(g,i+1,base-17,2,4,'#fff3a0')}
 if(a==8){for(let i=x-4;i<x+w+4;i+=6)if(i<38||i>56)R(g,i,base-7,2,9,'#e9dcc3');R(g,x-4,base-5,42-x,2,'#e9dcc3');R(g,58,base-5,x+w-54,2,'#e9dcc3')}
 if(f==6)for(let i=0;i<3;i++)OL(g,40-i,base+i*3,16+i*2,2,'#b58059')}

/* --- vật thể nhà, biển chỉ đường, đường mới trên Quảng trường --- */
KIND.myhouse={w:192,h:192,dyn:1,lt:[0,-40,80,.5],cols:o=>[[o.x-56,o.y-84,o.x-14,o.y-4],[o.x+14,o.y-84,o.x+56,o.y-4]]/* phủ ~85% tường nhà (sâu 84px), khe cửa 28px */,d(g,o,t){g.drawImage(canvas,0,0);OL(g,78,136,36,12,'#a84a3e');g.font="bold 8px  'Segoe UI',Roboto,Arial,sans-serif";g.textAlign='center';g.fillStyle='#fff4de';g.fillText('Số '+String(myId).padStart(2,'0'),96,145);if(smoke)for(let i=0;i<3;i++){const p=(t*.4+i/3)%1;g.globalAlpha=(1-p)*.7;R(g,smoke[0]+Math.sin(p*5+i)*5,smoke[1]-p*30,5,5,'#e8e0d4')}g.globalAlpha=1}};
MAPS.city.obj=MAPS.city.obj.filter(o=>!(o[0]=='tree'&&Math.abs(o[1]-HX)<5&&o[2]>HY-7&&o[2]<HY+4));
if(myId)MAPS.city.obj.push(['myhouse',HX,HY,{ang:myPlot().ang||0}]);

/* --- 20 loại đường: [tên, nền, chi tiết, kiểu hoa văn] --- */
const PT=S('Đá lát cổ điển,#d9d2c5,#8f877a,0|Đá cuội tròn,#8f877a,#d9d2c5,1|Gạch đỏ vỉa hè,#b55c48,#e3c4a8,0|Đá bước dạo,#5a8f58,#d9d2c5,2|Sàn gỗ ngoài trời,#b58059,#6b4028,3|Đất nện,#a57c52,#8c6440,4|Sỏi trắng,#e8e4da,#b8b0a4,4|Caro trắng đen,#ece6da,#3a3442,5|Gạch hoa vintage,#e3d3b0,#3d6b8b,6|Đá phủ rêu,#8f877a,#5a8f58,1|Thảm đỏ,#a84a3e,#f5d86a,7|Cát bờ biển,#e8d59a,#cdb877,4|Gạch vàng Luxury,#d9a93a,#fff0a8,0|Đá xanh Nhật,#6d8792,#3f5661,1|Cầu ván gỗ,#9a6a45,#4a2f20,8|Lá khô mùa thu,#9b7a4a,#d9742f,9|Gạch hồng pastel,#f0c3cc,#fff0f2,0|Đá núi tối,#55505c,#35303c,1|Viền cỏ hoa dại,#78ad65,#f2b6c8,9|Đường nhựa,#45434c,#f5d86a,10').map(s=>s.split(','));
function tex(g,id,ox,oy){const[,b,c,s]=PT[id-1];R(g,ox,oy,T,T,b);const r=RNG(id*99);
 for(let y=0;y<T;y++)for(let x=0;x<T;x++){let k=0;
  if(s==0)k=y%8==0||(x+(y/8&1)*8)%16==0;else if(s==1)k=(((x+(y/8&1)*4)%8-4)**2+(y%8-4)**2)<9;
  else if(s==2)k=(x-16)**2+((y-16)*1.3)**2<150;else if(s==3)k=y%8==0||(x+y/8*11|0)%32==0;else if(s==5)k=((x/8|0)+(y/8|0))&1;
  else if(s==6)k=Math.abs(x%16-8)+Math.abs(y%16-8)<5;else if(s==7)k=x==3||x==28;else if(s==8)k=y%6==0||x==2||x==29;else if(s==10)k=x>14&&x<18&&y>6&&y<24;
  if(k)R(g,ox+x,oy+y,1,1,c)}
 if(s==4||s==9||id==10)for(let i=0;i<22;i++)R(g,ox+(r()*29|0),oy+(r()*30|0),3,2,c)}
const TC={},pmap=new Map(data.paths.map(p=>[p.slice(0,3).join(),p[3]]));
const tile=id=>TC[id]||(TC[id]=(()=>{const[c,g]=mk(T,T);tex(g,id,0,0);return c})());
const ground=(m,x,y)=>TILESET.tile(m.g[y][x],(x*7+y*13+x*y)%4);
function pave(g,m,x,y){const id=pmap.get([m.id,x,y].join());if(!id)return;const X=x*T,Y=y*T,at=(a,b)=>pmap.has([m.id,x+a,y+b].join()),under=ground(m,x,y);
 g.drawImage(tile(id),X,Y);const e=shade(PT[id-1][1],-55),U=at(0,-1),D=at(0,1),L=at(-1,0),Rt=at(1,0);
 if(!U)R(g,X,Y,T,2,e);if(!D)R(g,X,Y+30,T,2,e);if(!L)R(g,X,Y,2,T,e);if(!Rt)R(g,X+30,Y,2,T,e);
 [[!U&&!L,0,0],[!U&&!Rt,1,0],[!D&&!L,0,1],[!D&&!Rt,1,1]].forEach(([on,a,b])=>{if(on)[8,6,4,3,2,1,1,1].forEach((n,j)=>{const sx=a?32-n:0,sy=b?31-j:j;g.drawImage(under,sx,sy,n,1,X+sx,Y+sy,n,1);R(g,a?X+sx:X+n,Y+sy,2,1,e)})})}
function cell(x,y){const m=ENGINE.m;if(x<0||y<0||x>=m.d.w||y>=m.d.h)return;if(m.ch){CITY.dirty(m,x,y);return}const g=m.sc.getContext('2d');g.drawImage(ground(m,x,y),x*T,y*T);pave(g,m,x,y)}
const chunk=CITY.chunk;CITY.chunk=function(m,i,j){const key=(j*16+i)+(ENGINE.lite()?0:10000),had=m.ch[key],c=chunk.call(this,m,i,j);if(!had){const g=c.getContext('2d'),P=16*T;g.save();g.translate(-i*P,-j*P);
 for(let y=j*16;y<Math.min(m.d.h,j*16+16);y++)for(let x=i*16;x<Math.min(m.d.w,i*16+16);x++)pave(g,m,x,y);g.restore()}return c};
const load=ENGINE.load;ENGINE.load=function(...a){load.apply(this,a);const m=this.m;if(!m.ch&&(m.d.out||m.id=='park'))pmap.forEach((v,k)=>{const[id,x,y]=k.split(',');if(id==m.id)cell(+x,+y)})};
function sync(){data.paths=[...pmap].map(([k,v])=>{const[m,x,y]=k.split(',');return[m,+x,+y,v]});save()}

/* --- giao diện --- */
const css=document.createElement('style');css.textContent='#hm{display:none;left:50%;bottom:8px;transform:translateX(-50%);width:min(440px,calc(100vw - 30px));max-height:44vh;overflow:auto;z-index:9;touch-action:pan-y}#hm .r{display:flex;gap:4px;align-items:center;margin-top:4px}#hm .r span{flex:1;min-width:0}#hm input{min-width:0;flex:1;accent-color:#d9a93a}#hm .g{display:grid;grid-template-columns:repeat(auto-fill,minmax(92px,1fr));gap:4px;margin-top:5px}#hm .g button{display:flex;gap:4px;align-items:center;font-size:10px;text-align:left}#cv{touch-action:none}';document.head.append(css);
const box=document.createElement('div');box.id='hm';box.className='bx';document.body.append(box);
let open=0,tab=0,brush=1;
const KEYS=[['shapeId','Dáng nhà',FR,AC],['roofId','Mái',RS,CN],['wallId','Tường',WS,CN],['doorId','Cửa',DS,CN]];
const btn=(txt,fn,on)=>{const b=document.createElement('button');b.textContent=txt;b.onclick=()=>{b.blur();fn()};if(on)b.className='on';return b};
const row=(...n)=>{const d=document.createElement('div');d.className='r';d.append(...n);box.append(d);return d};
let draft={...data.house};const view=document.createElement('canvas');view.width=view.height=192;view.style.cssText='display:block;margin:4px auto 0;width:112px;height:112px;image-rendering:pixelated';
function create(){data.house={...draft};build();save();toggle();ENGINE.go('city',HX+.5,HY+1.6);UI.toast('🏠 Đã tạo nhà!')}
function render(){box.innerHTML='';box.style.display=open?'block':'none';if(!open)return;
 row(btn('🏠 Kiểu nhà',()=>{tab=0;render()},!tab),btn('🛤 Đường đi',()=>{tab=1;render()},tab==1),btn('🛋 Phòng',()=>{tab=2;render()},tab==2),btn('🐾 Đồ Pet',()=>{tab=4;render()},tab==4),btn('✕',toggle));
 row(btn('🧱 Nhà trống tự xây',()=>{tab=0;render()},tab!=3),btn('🏡 Chọn 30 Mẫu Nhà Có Sẵn',()=>{tab=3;render()},tab==3));
 if(tab==4)petFurnUI();else if(tab==3)presetUI();else if(tab==2)roomsUI();else if(!tab){setupRow();row(btn('✅ TẠO NHÀ',create,1));box.lastChild.firstChild.style.flex=1;box.append(view);build(draft,view);KEYS.forEach(([k,label,A,B])=>{const name=document.createElement('span'),range=document.createElement('input');Object.assign(range,{type:'range',min:1,max:100});range.setAttribute('aria-label',label);
   const show=()=>{const v=draft[k],[a,b]=two(v);range.value=v;name.textContent=label+' #'+String(v).padStart(2,'0')+'/100 · '+A[a]+' + '+B[b]},set=v=>{draft[k]=(v+99)%100+1;build(draft,view);show()};
   range.oninput=()=>set(+range.value);row(name);row(btn('<',()=>set(draft[k]-1)),range,btn('>',()=>set(draft[k]+1)));show()});
  row(btn('🎲 Ngẫu nhiên tất cả',()=>{for(const k in draft)draft[k]=1+(Math.random()*100|0);render()}))}
 else{const t=document.createElement('div');t.textContent='Giữ và kéo trên bản đồ để vẽ (Thành phố, Công viên).';box.append(t);
  const g=document.createElement('div');g.className='g';PT.forEach((p,i)=>{const b=btn('',()=>{brush=i+1;render()},brush==i+1),im=new Image(18,18);im.src=tile(i+1).toDataURL();b.append(im,(i+1)+'. '+p[0]);g.append(b)});
  g.append(btn('🧽 Tẩy',()=>{brush=0;render()},!brush));box.append(g)}
 const inp=document.createElement('input');inp.placeholder='Mã nhà';inp.onkeydown=inp.onkeyup=e=>e.stopPropagation();
 row(btn('Sao chép mã',()=>{const s=JSON.stringify(data);inp.value=s;inp.select();(navigator.clipboard?navigator.clipboard.writeText(s):Promise.reject()).then(()=>UI.toast('Đã chép mã nhà'),()=>UI.toast('Hãy chép mã trong ô bên cạnh'))}),inp,
  btn('Nhập',()=>{try{data=clean(JSON.parse(inp.value));data.plotId=myId;draft={...data.house};pmap.clear();data.paths.forEach(p=>pmap.set(p.slice(0,3).join(),p[3]));build();save();const p=ENGINE.p;ENGINE.load(ENGINE.m.id,p.x/T,p.y/T);UI.toast('Đã nhập nhà')}catch(e){UI.toast('Mã nhà không hợp lệ')}}))}
function toggle(){if(guest){UI.toast('👀 Bạn đang tham quan nhà '+guest.name+' — chỉ chủ nhà được sửa.');return}open=!open;ENGINE.keys={};render()}
$('#ctl').append(btn('🔨 Xây',toggle));
addEventListener('keydown',e=>{if(e.key.toLowerCase()=='b'&&!e.repeat&&e.target.tagName!='INPUT'&&!WMAP.on())toggle()});
let last=null;
const at=e=>[((ENGINE.cam.x|0)+e.clientX*VW/innerWidth)/T,((ENGINE.cam.y|0)+e.clientY*VH/innerHeight)/T];
function stroke(e){const q=at(e),a=last||q,n=Math.ceil(Math.hypot(q[0]-a[0],q[1]-a[1])*4)||1;
 for(let i=0;i<=n;i++){const x=Math.floor(a[0]+(q[0]-a[0])*i/n),y=Math.floor(a[1]+(q[1]-a[1])*i/n),m=ENGINE.m,k=[m.id,x,y].join(),ch=(m.g[y]||[])[x];
  if(!(m.d.out||m.id=='park')||ch==null||ch=='q'||(pmap.get(k)||0)==brush)continue;brush?pmap.set(k,brush):pmap.delete(k);[[0,0],[0,1],[0,-1],[1,0],[-1,0]].forEach(([dx,dy])=>cell(x+dx,y+dy))}
 last=q}
cv.addEventListener('pointerdown',e=>{if(!open||tab!=1||e.button>0)return;cv.setPointerCapture(e.pointerId);last=null;stroke(e)});
cv.addEventListener('pointermove',e=>{if(last)stroke(e)});
const end=()=>{if(last){last=null;sync()}};cv.addEventListener('pointerup',end);cv.addEventListener('pointercancel',end);
/* ===== NHÀ TRONG: 18 chức năng × 10 phong cách ===== */
const FN=S('Phòng ngủ|Góc học tập|Phòng khách|Phòng bếp|Thay đồ Luxury|Chill & Âm nhạc|Tech & Sáng tạo|Vườn kính|Phòng sách|Xưởng vẽ|Phòng trà|Tiệc & Mini-game|Phòng tắm & WC|Phòng ăn gia đình|Phòng giặt & Kho|Hồ bơi trong nhà|Gara ô tô & xe máy|Phòng Thú Cưng (Phòng Pet)');
/* phong cách: tên,sàn,vân sàn,tường,phủ đồ (r g b),ánh đèn (r g b) */
const TH=S('Gỗ ấm,#b58059,#8c5a3c,#d9b98c,150 80 30,255 190 110|Hoàng gia,#5b4278,#d9a93a,#8a6aa8,170 120 40,255 215 120|Tatami,#c9c27e,#8f8a52,#efe6cc,200 180 110,255 235 180|Lo-fi,#3b3552,#524a70,#2f2a48,60 50 130,150 120 255|Pastel,#f4d3dc,#fff0f4,#cfe3f4,255 150 190,255 180 210|Dark Academia,#5a3d2b,#3b2719,#4a3a2c,60 35 15,230 160 80|Trắng đen,#e8e8e8,#2b2b30,#bfc0c6,90 90 100,220 230 255|Cottage,#9bb37c,#6f8a58,#dfe8cf,70 140 60,210 255 180|Café Vintage,#a9734d,#e3c9a0,#8f5f45,130 80 40,255 200 140|Bờ biển,#e8d59a,#7fb6cf,#bfe3f2,60 150 200,170 230 255').map(s=>s.split(','));
const rgba=(s,a)=>'rgba('+s.split(' ').join()+','+a+')';
TH.forEach((t,i)=>{for(let v=0;v<4;v++){const[c,g]=mk(T,T);R(g,0,0,T,T,t[1]);if(i==2){R(g,0,0,T,2,t[2]);R(g,v&1?0:16,0,2,T,t[2])}else if(i==6||i==4){R(g,0,0,16,16,t[2]);R(g,16,16,16,16,t[2]);if(i==4){R(g,0,0,16,16,t[1]);R(g,14,14,4,4,t[2])}}else for(let y=0;y<T;y+=8){R(g,0,y,T,1,t[2]);R(g,(y*3+v*9)%30,y,1,8,t[2])}TILESET.c['T'+i+v]=c}});
/* đồ mới: tên,rộng,cao,[x,y,w,h,màu] */
const NEW=(k,name,w,h,rc,extra)=>{KIND[k]={name,w,h,col:[w/2-2,8],d(g){rc.split(';').forEach(s=>{const[x,y,a,b,c]=s.split(' ');OL(g,+x,+y,+a,+b,c)})},...extra}};
const act=(lab,fx)=>({act:'home',lab,fx}),say=s=>ITM.say(s),flip=(o,msg)=>{o.o.on=o.o.on?0:1;UI.toast(msg+(o.o.on?': bật':': tắt'))};
const screen=(k,name,w,h,lab,cols,fx)=>NEW(k,name,w,h,'1 1 2 2 #333',{dyn:1,...act(lab,fx||(o=>flip(o,name))),d(g,o,t){OL(g,3,2,w-6,h-14,'#2b2e36');if(o.o.on)R(g,5,4,w-10,h-18,cols[((o.o.ch|0)+(t|0)*(k=='tv'?0:1))%cols.length]);OL(g,w/2-3,h-11,6,7,'#555');OL(g,4,h-5,w-8,4,'#8c5a3c')}});
const lieOnBed=o=>{const p=ENGINE.p,K=KIND[o.k];p.sit=1;p.sleep=1;p.bedH=!!K.bedH;p.x=o.x;p.y=o.y-(K.sy||20);p.dir=0;p.so=o;ITM.say('Zzz… nằm ngủ ngon quá 💤');[0,500,1000].forEach(d=>setTimeout(()=>ITM.burst(1,'Z','#bfe3f2'),d))};
const drawDetailedBed=(g,W,H,frame,fHi,fSh,blanket,bHi,bSh,pilCount,headStyle)=>{
  // Đầu giường chạm gỗ + bóng đổ lên nệm
  OL(g,2,2,W-4,13,frame);R(g,3,3,W-6,2,fHi);R(g,3,13,W-6,2,fSh);
  for(let x=6;x<W-6;x+=7)R(g,x,5,2,7,fSh);
  if(headStyle=='post'){OL(g,1,0,5,15,frame);OL(g,W-6,0,5,15,frame);R(g,2,0,3,2,'#f5d86a');R(g,W-5,0,3,2,'#f5d86a')}
  // Nệm trắng phồng + ga giường
  OL(g,3,13,W-6,H-17,'#f2ede2');R(g,4,14,W-8,3,'#dcd5c5');
  // Gối nằm mềm có viền bóng & nếp lõm giữa gối
  if(pilCount==2){
    const pw=(W-18)>>1;
    [6,W-6-pw].forEach(px=>{OL(g,px,16,pw,9,'#ffffff');R(g,px+1,22,pw-2,2,'#d4dee8');R(g,px+(pw>>1)-1,19,2,2,'#e2eaf2')});
  }else{
    OL(g,8,16,W-16,9,'#ffffff');R(g,9,22,W-18,2,'#d4dee8');R(g,W/2-2,19,4,2,'#e2eaf2');
  }
  // Chăn bông dày có nếp gấp cổ chăn sáng + họa tiết chần bông
  const by=27,bh=H-32;
  OL(g,3,by,W-6,bh,blanket);
  R(g,4,by,W-8,4,'#faf6ee');R(g,4,by+4,W-8,2,bSh); // mép chăn gấp trắng
  R(g,4,by+6,W-8,2,bHi);R(g,4,by+bh-4,W-8,4,bSh); // nếp phồng + bóng chân giường
  for(let y=by+10;y<by+bh-4;y+=6){R(g,6,y,W-12,1,bHi);R(g,6,y+1,W-12,1,bSh)}
  // Thành gỗ chân giường & 2 chân đế
  OL(g,2,H-7,W-4,5,frame);R(g,3,H-6,W-6,1,fHi);
  R(g,4,H-2,4,2,fSh);R(g,W-8,H-2,4,2,fSh);
};
NEW('bed','Giường',48,56,'0 0 0 0 #000',{bed:1,sy:18,...act('Nằm ngủ [E]',lieOnBed),d(g){drawDetailedBed(g,48,56,'#8c5a3c','#b87d56','#5e3822','#6b84ba','#8da5db','#4a6091',1,'post')}});
NEW('night','Tủ đèn ngủ',24,36,'0 0 0 0 #000',{dyn:1,lt:[0,-28,60,.6],...act('Mở ngăn kéo tủ',o=>{o.o.open=o.o.open?0:1;ITM.snd(o.o.open?460:340,.06,'triangle',.06);UI.toast(o.o.open?'🗄️ Đã mở ngăn kéo tủ đèn ngủ!':'🗄️ Đã đóng ngăn kéo')}),d(g,o){
  // Đèn ngủ chao xếp ly + chân đồng
  OL(g,6,2,12,9,o.o.open?'#ffe680':'#f0c05a');R(g,8,3,2,7,'#fff6c4');R(g,14,3,2,7,'#d99c38');
  R(g,11,11,2,5,'#d9a93a');OL(g,9,15,6,2,'#8c5a3c');
  // Thân tủ gỗ 2 ngăn kéo sắc nét
  OL(g,2,17,20,17,'#7d4c2f');R(g,3,18,18,2,'#b57b52');
  if(o.o.open){
   OL(g,4,21,16,10,'#5c351e');R(g,6,23,12,6,'#3d2214');R(g,7,24,5,4,'#f5d86a');R(g,13,25,4,3,'#9fd0e0');
   R(g,10,30,4,1,'#f5d86a');
  }else{
   OL(g,4,21,16,5,'#965f3d');R(g,10,23,4,1,'#f5d86a');
   OL(g,4,27,16,5,'#965f3d');R(g,10,29,4,1,'#f5d86a');
  }
}});
screen('laptop','Laptop',30,28,'Bật/tắt laptop',['#9fd0e0','#b8e6a0']);
screen('tv','TV',56,44,'Chuyển kênh TV',['#d97a6a','#6fae8a','#7a8fd0','#e8c35a'],o=>{o.o.on=1;o.o.ch=(o.o.ch|0)+1;say('Kênh '+(o.o.ch%4+1))});
screen('monitor','2 màn hình',58,36,'Bật/tắt màn hình',['#59d0ff','#b080ff']);
NEW('speaker','Loa Lo-fi',20,40,'2 2 16 36 #3a3442;6 7 8 8 #999;5 21 10 10 #999',act('Phát nhạc Lo-fi',()=>{[262,330,392,494,392,330].forEach((f,i)=>setTimeout(()=>ITM.snd(f,.6,'sine',.08),i*320));ITM.burst(5,'♪','#f5d86a')}));
NEW('fridge','Tủ lạnh',34,62,'0 0 0 0 #000',{dyn:1,...act('Mở tủ lạnh',o=>{o.o.open=1;ITM.snd(380,.07,'sine',.07);UI.menu('fridge',o)}),d(g,o){
  OL(g,3,2,28,57,'#dce6ee');R(g,4,3,26,3,'#f4f9fc');R(g,4,3,3,55,'#eef5fa');R(g,27,3,3,55,'#bccad6');
  if(o.o.open){
   R(g,5,6,24,50,'#bfeaf8');R(g,5,6,24,4,'#e4f8ff');
   R(g,5,19,24,2,'#ffffff');R(g,5,34,24,2,'#ffffff');R(g,5,46,24,9,'#9bd2e6'); // ngăn rau củ dưới
   R(g,8,10,5,9,'#e05850');R(g,9,11,2,4,'#ff9a92'); // bình dâu
   R(g,15,12,5,7,'#f5d86a');R(g,22,11,4,8,'#ffffff'); // hộp sữa + nước cam
   R(g,8,24,7,9,'#6ab864');R(g,17,26,8,7,'#f2829a'); // rau xanh + bánh kem
   R(g,9,38,6,7,'#f0a04a');R(g,18,39,7,6,'#5aa0d6'); // trái cây + nước
   OL(g,29,3,5,55,'#c8d8e4');R(g,30,10,3,6,'#f5d86a');R(g,30,24,3,8,'#78ad65');
  }else{
   R(g,3,25,28,2,'#8d9aa6');R(g,4,27,26,1,'#ffffff');
   OL(g,8,9,8,10,'#323946');R(g,9,10,6,3,'#59d0ff'); // bảng điện tử lấy nước mát
   R(g,25,9,2,12,'#6e7b88');R(g,26,9,1,12,'#ffffff');
   R(g,25,31,2,16,'#6e7b88');R(g,26,31,1,16,'#ffffff');
  }
}});
NEW('stove','Bếp nấu',44,44,'0 0 0 0 #000',{...act('Nấu ăn',()=>{ITM.burst(8,'○','#fff');say('Thơm quá!')}),d(g){
  OL(g,2,10,40,32,'#cfd6de');R(g,3,11,38,2,'#eef4fa');
  OL(g,5,11,15,6,'#2a2e38');disc(g,12,14,3,'#4a5264');disc(g,12,14,1,'#ff7b3b');
  OL(g,24,11,15,6,'#2a2e38');disc(g,31,14,3,'#4a5264');disc(g,31,14,1,'#ff7b3b');
  [7,13,31,37].forEach(x=>disc(g,x,21,1,'#4a5264'));
  OL(g,8,25,28,13,'#2a2e38');R(g,10,27,24,9,'#4b586e');R(g,12,28,6,7,'rgba(255,255,255,.22)');R(g,13,24,18,2,'#f2f6fa');
}});
NEW('wardrobe','Tủ quần áo',50,66,'0 0 0 0 #000',{dyn:1,...act('Mở tủ quần áo',o=>{o.o.open=1;ITM.snd(320,.08,'triangle',.07);UI.menu('wardrobe',o)}),d(g,o){
  // Tủ gỗ sồi sang trọng: phào nóc + khung cánh nổi + chân đế
  OL(g,2,4,46,60,'#8c5738');OL(g,0,2,50,4,'#a86d46');R(g,1,3,48,1,'#cc9366');
  R(g,3,61,44,3,'#5c3520');
  if(o.o.open){
   R(g,5,7,40,53,'#3e2415');R(g,5,7,40,4,'#2b170d');
   R(g,6,14,38,2,'#f5d86a'); // thanh treo đồng
   ['#c0504a','#3d7391','#7a5aa0','#5a8f58','#f2829a','#e0a83a'].forEach((c,i)=>{
    const cx=8+i*6;R(g,cx+1,13,2,2,'#d9d2c5'); // móc treo
    OL(g,cx,16,4,21,c);R(g,cx,16,1,21,'rgba(255,255,255,.22)');
   });
   R(g,6,42,38,3,'#8c5738');R(g,6,42,38,1,'#b87c52');
   // Quần áo gấp gọn & hộp giày ở ngăn dưới
   OL(g,9,47,12,5,'#e9dcc3');OL(g,9,53,12,5,'#7aa6c2');
   OL(g,25,47,14,5,'#3d526b');OL(g,25,53,14,5,'#a84a3e');
   OL(g,0,5,5,58,'#7d4c2f');OL(g,45,5,5,58,'#7d4c2f');
  }else{
   // Hai cánh tủ chạm khung pano 3D + tay nắm đồng
   [5,26].forEach(cx=>{
    OL(g,cx,7,19,52,'#a06844');R(g,cx+1,8,17,1,'#cc9366');
    OL(g,cx+3,11,13,20,'#8c5738');R(g,cx+4,12,11,18,'#9e6542');
    OL(g,cx+3,35,13,20,'#8c5738');R(g,cx+4,36,11,18,'#9e6542');
   });
   R(g,24,6,2,54,'#4d2b18');
   OL(g,20,30,2,6,'#f5d86a');OL(g,28,30,2,6,'#f5d86a');
  }
}});
NEW('vanity','Bàn trang điểm',40,48,'11 2 18 20 #bcd7e6;2 24 36 7 #d9a93a;4 31 5 15 #8c5a3c;31 31 5 15 #8c5a3c');
NEW('guitar','Guitar',22,48,'9 2 4 24 #6b4028;5 22 12 9 #b58059;3 30 16 15 #b58059;8 32 6 6 #2b2030',act('Gảy đàn',()=>{[220,277,330,440].forEach((f,i)=>setTimeout(()=>ITM.snd(f,1),i*90));ITM.burst(6,'♫','#f5d86a')}));
NEW('record','Máy đĩa than',36,30,'2 12 32 16 #8c5a3c;8 6 18 10 #222;15 9 4 3 #d9534f',act('Quay đĩa',()=>KIND.speaker.fx()));
NEW('cushion','Đệm ngồi',28,18,'3 6 22 10 #c0584b;8 4 12 4 #e0897c',{col:null,seat:1});
NEW('easel','Giá vẽ',36,52,'5 30 3 20 #6b4028;28 30 3 20 #6b4028;3 4 30 30 #fff4de;8 20 20 10 #78ad65;20 9 7 7 #f5d86a',act('Vẽ tranh',()=>say('Một kiệt tác! 🎨')));
NEW('bonsai','Bonsai',30,36,'13 16 4 14 #6b4028;3 6 16 10 #467349;14 2 14 10 #5a8f58;6 28 18 7 #3d6b8b');
NEW('board2','Bàn cờ caro',44,36,'4 4 36 22 #e3c9a0;12 4 1 22 #6b4028;22 4 1 22 #6b4028;31 4 1 22 #6b4028;8 9 3 3 #222;25 17 3 3 #fff;8 27 4 8 #8c5a3c;32 27 4 8 #8c5a3c',act('Chơi cờ',()=>say(Math.random()<.5?'Năm quân liền, thắng!':'Thua rồi, ván nữa!')));
NEW('led','Đèn dây',96,12,'2 3 92 1 #555;8 5 4 4 #f2c76a;30 5 4 4 #f2b6c8;52 5 4 4 #9fd0e0;74 5 4 4 #b8e6a0',{col:null,lt:[0,-6,60,.45]});
const floorUp=d=>ENGINE.go('home'+(+ENGINE.m.id.slice(4)+d),25,15.2);
NEW('up','Cầu thang lên',44,48,'2 34 40 12 #b58059;8 23 34 11 #a06a48;16 12 26 11 #8c5a3c;24 2 18 10 #6b4028',act('Lên tầng',()=>floorUp(1)));
NEW('down','Cầu thang xuống',44,36,'2 2 40 10 #6b4028;10 12 32 10 #8c5a3c;20 22 22 10 #b58059',act('Xuống tầng',()=>floorUp(-1)));
/* --- NỘI THẤT GIA ĐÌNH ĐẦY ĐỦ: WC, BỒN TẮM, LAVABO, MÁY GIẶT, TỦ BẾP, BÀN TRÀ, HIÊN ĐỂ XE --- */
const waterSnd=()=>{ITM.snd(340,.14,'sine',.07);setTimeout(()=>ITM.snd(260,.22,'triangle',.06),90)};
NEW('toilet','Bồn cầu WC',24,36,'0 0 0 0 #000',{dyn:1,col:[9,6],sh:8,...act('Đi vệ sinh / Xả nước [E]',o=>{
  const p=ENGINE.p;p.sit=1;p.sleep=0;p.x=o.x;p.y=o.y-6;p.dir=0;p.so=o;
  o.o.fl=1;waterSnd();ITM.burst(5,'~','#bfe3f2');ITM.say('Thoải mái quá! 🚽 (đã xả nước)');
  setTimeout(()=>{if(o.o)o.o.fl=0},900);
}),d(g,o){
  OL(g,4,2,16,12,'#f2f6fa');R(g,6,4,12,2,'#d5e0ea');R(g,15,5,3,2,'#9aa8b8'); // két nước + nút xả
  OL(g,5,14,14,16,'#f2f6fa');disc(g,12,21,5,OUT);disc(g,12,21,4,o.o.fl?'#7cd0e8':'#cfe8f2'); // bệ ngồi + lòng nước
  R(g,8,29,8,5,'#dce4ec');
}});
NEW('bathtub','Bồn tắm & Vòi sen',64,38,'0 0 0 0 #000',{dyn:1,col:[28,10],sh:24,...act('Tắm nước ấm [E]',o=>{
  const p=ENGINE.p;p.sit=1;p.sleep=1;p.bedH=1;p.x=o.x;p.y=o.y-14;p.dir=0;p.so=o;
  o.o.bub=1;waterSnd();ITM.burst(8,'○','#e8fbff');ITM.say('Ngâm bồn nước ấm thích quá! 🛁');
}),d(g,o,t){
  OL(g,2,8,60,26,'#f4f8fc');R(g,4,10,56,22,'#d8e6f0'); // thành bồn sứ trắng
  R(g,6,12,52,18,'#6ec6dc'); // mặt nước xanh ấm
  for(let i=0;i<6;i++){const bx=10+i*9+Math.sin(t*2+i)*2,by=16+(i%2)*6;disc(g,bx,by,o.o.bub?3:2,'#eefaff')} // bọt xà phòng
  OL(g,52,2,4,10,'#b8c4d0');R(g,48,2,8,3,'#dce6f0'); // vòi sen inox
}});
NEW('sink','Bồn rửa mặt + Gương',34,48,'0 0 0 0 #000',{dyn:1,col:[14,6],sh:10,...act('Rửa tay / Bật vòi nước [E]',o=>{
  o.o.on=o.o.on?0:1;waterSnd();ITM.burst(5,'○','#bfe3f2');UI.toast(o.o.on?'🚰 Đang rửa tay sạch sẽ!':'🚰 Đã khóa vòi nước');
}),d(g,o,t){
  OL(g,6,2,22,18,'#9aa8b8');R(g,8,4,18,14,'#bce3f2');R(g,10,6,4,10,'#e8f8ff'); // gương soi trên tường
  OL(g,4,22,26,12,'#f2f6fa');R(g,7,25,20,6,o.o.on?'#72cce0':'#cfdbe6'); // chậu rửa lavabo
  R(g,16,20,2,5,'#8f9aa8');if(o.o.on)R(g,16,25,2,5+(t*12%2|0),'#a8ecff'); // vòi nước chảy
  OL(g,8,34,18,12,'#d4dce4');R(g,16,35,1,10,'#9aa8b8');
}});
NEW('washer','Máy giặt',32,42,'0 0 0 0 #000',{dyn:1,col:[13,7],sh:12,...act('Bật/tắt máy giặt [E]',o=>{
  o.o.on=o.o.on?0:1;ITM.snd(o.o.on?240:160,.12,'triangle',.06);UI.toast(o.o.on?'🧺 Máy giặt đang chạy vù vù...':'🧺 Đã tắt máy giặt');
}),d(g,o,t){
  const sh=o.o.on?((t*24|0)%2?1:0):0;
  OL(g,2+sh,4,28,36,'#e8eef4');R(g,2+sh,4,28,7,'#cfd8e2');
  R(g,5+sh,6,6,3,'#4a5568');R(g,23+sh,6,3,3,o.o.on?'#52c468':'#e8503a');
  disc(g,16+sh,24,9,OUT);disc(g,16+sh,24,7,'#5b6878');disc(g,16+sh,24,5,o.o.on?'#7cd0e8':'#323946');
  if(o.o.on){const a=t*8;R(g,16+sh+Math.cos(a)*3,24+Math.sin(a)*3,2,2,'#fff');R(g,16+sh-Math.cos(a)*3,24-Math.sin(a)*3,2,2,'#f2b6c8')}
}});
NEW('kcabinet','Tủ bếp & Bồn rửa chén',58,46,'0 0 0 0 #000',{dyn:1,col:[26,8],sh:20,...act('Mở tủ bếp / Rửa chén [E]',o=>{
  o.o.open=o.o.open?0:1;waterSnd();UI.toast(o.o.open?'🍽️ Đã mở tủ bếp & rửa chén bát!':'🍽️ Đã đóng tủ bếp gọn gàng');
}),d(g,o){
  OL(g,2,14,54,30,'#c9a67e');R(g,2,14,54,5,'#ece6dc'); // mặt đá bếp
  OL(g,6,16,18,8,'#9aa6b2');R(g,8,17,14,6,o.o.open?'#7cd0e8':'#6b7785');R(g,14,10,2,7,'#b8c4d0'); // bồn rửa chén + vòi
  if(o.o.open){R(g,30,24,22,16,'#5c3d28');R(g,32,27,7,5,'#f4efe6');R(g,41,27,8,5,'#f5d86a');R(g,32,34,16,3,'#8c5a3c')}
  else{R(g,28,22,12,18,'#b58c62');R(g,42,22,12,18,'#b58c62');R(g,37,29,2,4,'#f5d86a');R(g,44,29,2,4,'#f5d86a')}
  OL(g,32,2,20,10,'#b58c62');R(g,41,2,2,10,'#8c5a3c'); // tủ treo trên
}});
NEW('teaset','Bàn trà đạo & Ấm chén',56,38,'0 0 0 0 #000',{dyn:1,col:[24,9],sh:20,...act('Thưởng trà nóng [E]',o=>{
  ITM.snd(420,.14,'sine',.07);ITM.burst(6,'~','#f4efe6');ITM.say('Trà nóng thơm dịu, cả nhà quây quần thật ấm cúng! 🍵');
}),d(g,o,t){
  OL(g,4,10,48,20,'#7a4b2e');R(g,6,12,44,2,'#a66d46');OL(g,8,30,5,6,'#59341e');OL(g,43,30,5,6,'#59341e');
  OL(g,22,13,12,9,'#3d6b8b');R(g,25,11,6,2,'#2a4d66'); // ấm trà gốm
  [12,16,38,42].forEach(x=>OL(g,x,18,4,4,'#f4efe6')); // 4 chén trà
  const dy=(t*6|0)%3;R(g,27,6-dy,2,3,'rgba(245,245,240,.75)'); // làn khói trà nóng
}});
/* --- HIÊN NHÀ ĐỂ XE MÁI CHE NGOÀI TRỜI (CHẠY XE THẲNG TỪ ĐƯỜNG VÀO HIÊN ĐẬU DƯỚI MÁI!) --- */
KIND.drive_pad={name:'Sân & Lối xe vào Hiên',w:T,h:T,dyn:1,d(){},gd(g,o){
  const x=o.x-T/2,y=o.y-T,W=5.2*T,H=9.8*T;
  // Nền bê tông lát gạch xám nối liền từ trong hiên ra thẳng mép đường Trục Ngang 3
  R(g,x-2,y-2,W+4,H+4,'#5e5a54');R(g,x,y,W,H,'#9c9892');
  for(let j=0;j<H;j+=16)R(g,x,y+j,W,1,'#8c8882');
  for(let i=0;i<W;i+=24)R(g,x+i,y,1,H,'#928e88');
  // Khung vạch vàng khu vực đậu xe trong hiên
  R(g,x+8,y+12,W-16,3,'#f5d86a');R(g,x+8,y+12,3,5.2*T,'#f5d86a');R(g,x+W-11,y+12,3,5.2*T,'#f5d86a');
  // Gờ chặn bánh xe + chữ P + mũi tên dẫn vào hiên
  R(g,x+28,y+24,W-56,5,'#3c404a');R(g,x+34,y+25,W-68,3,'#f5d86a');
  g.font="bold 14px  'Segoe UI',Roboto,Arial,sans-serif";g.textAlign='center';g.fillStyle='rgba(255,244,222,.55)';
  g.fillText('HIÊN ĐỂ XE',x+W/2,y+3.2*T);
  g.fillText('▲',x+W/2,y+7.6*T);
}};
KIND.drive_porch={name:'Mái hiên nhà để xe',w:176,h:176,top:1,lt:[0,-140,85,.55],
  cols:o=>[[o.x-84,o.y-156,o.x-76,o.y-146],[o.x+76,o.y-156,o.x+84,o.y-146],[o.x-84,o.y-14,o.x-76,o.y-4],[o.x+76,o.y-14,o.x+84,o.y-4]],
  d(g){
    // 4 cột gỗ-thép chắc chắn ở 4 góc (ở giữa rỗng hoàn toàn để chạy xe thẳng vào!)
    [[4,16],[164,16],[4,154],[164,154]].forEach(([cx,cy])=>OL(g,cx,cy,8,14,'#6b4028'));
    // Mái hiên che nắng mưa bán trong suốt + xà gỗ ấm áp (vẽ ở top:1 đè lên trên nóc xe!)
    g.globalAlpha=.72;
    OL(g,2,4,172,158,'#4a5a6e');
    for(let y=10;y<156;y+=14)R(g,4,y,168,2,'#8fb8cc');
    g.globalAlpha=.92;
    for(let y=4;y<=160;y+=38)R(g,2,y,172,5,'#6b4028'); // thanh xà ngang gỗ
    R(g,2,4,5,158,'#6b4028');R(g,169,4,5,158,'#6b4028'); // viền mái gỗ
    R(g,2,160,172,3,'#d9a93a'); // viền vàng mặt trước hiên
    g.globalAlpha=1;
    // 2 đèn hiên ấm áp
    R(g,36,158,10,4,'#ffe6a0');R(g,130,158,10,4,'#ffe6a0');
  }
};
/* ===== ĐỒ DÙNG TƯƠNG TÁC CHO THÚ CƯNG (CHÓ · MÈO · CHIM) ===== */
const bowlKeyOf=(o,mid)=>(mid||(ENGINE.m&&ENGINE.m.id)||'home0')+':'+Math.round(o.x)+'_'+Math.round(o.y);
const getBowlFood=(o,mid)=>{
  if(!o)return 0;
  if(guest)return o.o&&o.o._food!=null?o.o._food:100;
  const k=bowlKeyOf(o,mid);
  if(data.bowls[k]==null)data.bowls[k]=100;
  return data.bowls[k];
};
const setBowlFood=(o,val,mid)=>{
  if(!o)return 0;
  const v=Math.max(0,Math.min(100,Math.round(val)));
  if(o.o)o.o._food=v;
  if(!guest){data.bowls[bowlKeyOf(o,mid)]=v;save()}
  return v;
};
const eatBowlFood=(o,amt,mid)=>setBowlFood(o,getBowlFood(o,mid)-(amt||25),mid);
const withRot=(g,o,w,fn)=>{const rt=o&&o.o&&o.o.rot;if(rt){g.save();g.translate(w,0);g.scale(-1,1)}fn();if(rt)g.restore()};

NEW('pet_doghouse','Nhà gỗ cho Chó',46,46,'0 0 0 0 #000',{dyn:1,col:[17,9],sh:18,petItem:'pet_doghouse',petType:'dog',petBed:1,outdoorOk:1,
  ...act('Nhà gỗ cho Chó · Gọi Chó lại nghỉ [E]',o=>{
    ITM.snd(340,.08,'triangle',.07);ITM.burst(5,'🐾','#f5d86a');
    if(window.HAN_PETS&&window.HAN_PETS.callToFurniture&&window.HAN_PETS.callToFurniture(o,'dog'))return;
    UI.toast('🏠🐶 Nhà gỗ ấm áp cho Chó cưng (đặt được ngoài sân hoặc trong nhà)!');
  }),
  d(g,o){withRot(g,o,46,()=>{
    // Sàn bệ gỗ chống ẩm
    OL(g,3,36,40,8,'#6b3e20');R(g,5,37,36,2,'#9c6239');
    // Vách gỗ ghép ấm áp
    OL(g,6,16,34,22,'#c68b59');
    for(let y=20;y<36;y+=4)R(g,7,y,32,1,'#966138');
    // Cửa vòm tối ấm + đệm rơm vàng bên trong
    OL(g,15,23,16,15,'#2b1910');R(g,17,21,12,3,'#2b1910');
    R(g,17,34,12,3,'#f5d86a');R(g,18,33,10,2,'#fde68a');
    // Mái ngói đỏ dốc 2 bên
    for(let j=0;j<13;j++){
      const hw=8+Math.round(j*1.25),y=4+j;
      R(g,23-hw-1,y,(hw+1)*2,1,OUT);
      R(g,23-hw,y,hw*2,1,j%3===0?'#d66250':'#b04334');
    }
    R(g,2,16,42,3,'#7d2e22');R(g,19,3,8,2,'#f5d86a');
    // Biển hình khúc xương xinh xắn trước hiên
    R(g,19,18,8,2,'#fff4de');disc(g,19,19,2,'#fff4de');disc(g,27,19,2,'#fff4de');
  })}
});

NEW('pet_catbed','Ổ nệm & Cây cào Mèo',44,48,'0 0 0 0 #000',{dyn:1,col:[16,8],sh:16,petItem:'pet_catbed',petType:'cat',petBed:1,
  ...act('Ổ nệm & Cây cào Mèo · Rung đồ chơi gọi Mèo [E]',o=>{
    o.o.jig=ENGINE.t||1;ITM.snd(760,.09,'sine',.07);ITM.burst(6,'🧶','#f472b6');
    if(window.HAN_PETS&&window.HAN_PETS.callToFurniture&&window.HAN_PETS.callToFurniture(o,'cat'))return;
    UI.toast('🧶🐱 Ổ nệm nhung êm & trụ thừng cào móng cho Mèo cưng!');
  }),
  d(g,o,t){
    const tm=t||0,sw=Math.round(Math.sin(tm*3.4)*2+(o.o&&o.o.jig&&tm-o.o.jig<1.5?Math.sin(tm*22)*2.5:0));
    // Đế gỗ bọc nỉ kem
    OL(g,2,37,40,9,'#caa07a');R(g,4,38,36,2,'#eed2b5');
    // Ổ nệm tròn hồng pastel bên trái
    OL(g,4,27,24,12,'#db2777');R(g,6,28,20,3,'#f472b6');
    OL(g,7,30,18,7,'#fce7f3');R(g,9,32,14,3,'#fbcfe8');
    R(g,15,32,2,2,'#f472b6'); // họa tiết đệm êm
    // Cột dây thừng cào móng bên phải
    OL(g,30,9,7,29,'#c8a16e');
    for(let y=11;y<36;y+=3)R(g,31,y,5,1,'#967144');
    // Bệ ngồi ngắm cảnh trên đỉnh cột
    OL(g,24,4,18,6,'#db2777');R(g,26,5,14,2,'#fbcfe8');
    // Dây treo quả bông vàng đung đưa
    R(g,27+Math.round(sw*.4),10,1,6,'#e2e8f0');
    disc(g,27+sw,17,3,OUT);disc(g,27+sw,17,2,'#fde047');
  }
});

NEW('pet_perch','Giá đậu / Lồng mở Chim',36,56,'0 0 0 0 #000',{dyn:1,col:[11,7],sh:12,petItem:'pet_perch',petType:'bird',petBed:1,balconyOk:1,
  ...act('Giá đậu Chim · Huýt sáo gọi Chim [E]',o=>{
    ITM.snd(1240,.08,'sine',.07);setTimeout(()=>ITM.snd(1560,.09,'sine',.06),90);ITM.burst(6,'🎵','#38bdf8');
    if(window.HAN_PETS&&window.HAN_PETS.callToFurniture&&window.HAN_PETS.callToFurniture(o,'bird'))return;
    UI.toast('🐦🌿 Giá đậu & vòm lồng mở thoáng mát cho Chim cưng (đặt trong nhà hoặc ban công)!');
  }),
  d(g,o,t){
    const sw=Math.round(Math.sin((t||0)*2.8)*1.6);
    // Chân đế gỗ tròn & trụ đứng cao
    OL(g,8,49,20,5,'#6b3e20');R(g,10,50,16,2,'#a4683e');
    OL(g,16,26,4,24,'#8c5430');R(g,17,27,1,22,'#b87950');
    // Khay hứng hạt & cành gỗ ngang tự nhiên + chồi lá xanh
    OL(g,5,25,26,4,'#7c4726');R(g,4,21,28,3,'#9c6239');
    disc(g,6,19,2,'#4ade80');disc(g,30,19,2,'#38bdf8'); // chồi lá + cóng nước nhỏ
    // Khung vòm vàng đồng CỬA MỞ RỘNG (chim tự do đậu/bay ra vào)
    R(g,7,10,1,15,'#d9a93a');R(g,28,10,1,15,'#d9a93a');
    R(g,9,6,18,2,'#f5d86a');R(g,7,8,3,2,'#d9a93a');R(g,26,8,3,2,'#d9a93a');
    OL(g,16,2,4,4,'#f5d86a');
    // Vòng xích đu nhỏ đung đưa giữa vòm
    R(g,18,8,1,4,'#fef08a');
    OL(g,14+sw,12,8,6,'#f5d86a');R(g,16+sw,13,4,4,'rgba(0,0,0,0)');
  }
});

NEW('pet_bowl','Bát ăn & Khay nước Pet',38,22,'0 0 0 0 #000',{dyn:1,col:null,sh:10,petItem:'pet_bowl',petBowl:1,outdoorOk:1,
  ...act('Đổ thêm thức ăn vào Bát thú cưng [E]',o=>{
    setBowlFood(o,100);
    ITM.snd(520,.07,'triangle',.07);setTimeout(()=>ITM.snd(680,.09,'sine',.07),80);
    ITM.burst(8,'🍖','#f59e0b');
    if(window.HAN_PETS&&window.HAN_PETS.onBowlFilled)window.HAN_PETS.onBowlFilled(o);
    UI.toast('🍖 Đã đổ đầy hạt thức ăn & thay nước mát cho thú cưng (100%)!');
  }),
  d(g,o,t){withRot(g,o,38,()=>{
    const fd=getBowlFood(o),tm=t||0;
    // Thảm lót khay gỗ-silicon sạch sẽ
    OL(g,2,7,34,13,'#8c5a3c');R(g,4,9,30,9,'#dfc29d');
    // 1. Bát thức ăn bên trái (gốm cam đỏ): phân biệt rõ ĐẦY / VƠI / HẾT
    OL(g,5,9,13,8,'#dc2626');R(g,7,10,9,4,'#fee2e2');
    if(fd>=60){
      // Đầy ắp: núi hạt thức ăn vàng nâu nhô cao
      OL(g,6,6,11,5,'#92400e');R(g,7,7,9,3,'#d97706');
      R(g,8,6,2,2,'#fbbf24');R(g,12,7,2,2,'#fbbf24');R(g,10,8,2,1,'#fde68a');
    }else if(fd>0){
      // Vơi một nửa: còn ít hạt dưới đáy bát
      R(g,7,11,9,3,'#b45309');R(g,8,11,2,1,'#f59e0b');R(g,12,12,2,1,'#fbbf24');
    }else{
      // Trống rỗng: đáy bát trắng hồng + chấm than nhắc đổ thức ăn
      R(g,8,11,7,2,'#fecaca');
      if(((tm*3)|0)%2===0){R(g,11,1,2,4,'#fbbf24');R(g,11,6,2,1,'#fbbf24')}
    }
    // 2. Khay nước sạch bên phải (gốm xanh dương + ánh nước lấp lánh)
    OL(g,20,9,13,8,'#2563eb');R(g,22,10,9,4,'#38bdf8');
    R(g,23+((tm*4|0)%5),11,3,1,'#e0f2fe');
  })}
});

NEW('pet_pen','Chuồng / Hàng rào quây Pet',68,48,'0 0 0 0 #000',{dyn:1,col:null,sh:20,petItem:'pet_pen',petPen:1,
  ...act('Chuồng quây thú cưng · Gọi Pet ở nhà vào chuồng [E]',o=>{
    o.o.closed=(o.o.closed===0)?1:0;
    ITM.snd(o.o.closed?360:480,.08,'triangle',.07);
    if(window.HAN_PETS&&window.HAN_PETS.gatherToPen)window.HAN_PETS.gatherToPen(o);
    UI.toast(o.o.closed?'🚧 Đã khép cửa rào quây — giữ thú cưng ở yên ngoan trong nhà!':'🔓 Đã mở hé cửa chuồng quây thú cưng!');
  }),
  d(g,o){
    const cl=!o.o||o.o.closed!==0;
    // Thảm bông chần ấm áp bên trong chuồng quây
    OL(g,4,10,60,34,'#d97706');R(g,6,12,56,30,'#fef3c7');
    for(let x=14;x<58;x+=10)R(g,x,12,1,30,'#fde68a');
    for(let y=18;y<40;y+=8)R(g,6,y,56,1,'#fde68a');
    // Bóng đồ chơi & đệm nhỏ trong chuồng
    disc(g,18,26,4,OUT);disc(g,18,26,3,'#ef4444');R(g,17,25,2,1,'#fca5a5');
    OL(g,44,22,12,8,'#f472b6');R(g,46,24,8,4,'#fbcfe8');
    // Hàng rào gỗ trắng kem bao quanh (cạnh sau + 2 bên hông + mặt trước có cổng)
    R(g,4,6,60,3,'#b58059');
    for(let x=5;x<=59;x+=6)OL(g,x,4,4,10,'#f5efe6');
    for(let y=12;y<=36;y+=7){OL(g,3,y,4,9,'#e9dcc3');OL(g,61,y,4,9,'#e9dcc3')}
    // Hàng rào mặt trước + cổng nhỏ ở giữa (x=26..42)
    for(let x=5;x<=20;x+=6)OL(g,x,36,4,10,'#f5efe6');
    for(let x=45;x<=59;x+=6)OL(g,x,36,4,10,'#f5efe6');
    R(g,4,39,21,2,'#b58059');R(g,43,39,21,2,'#b58059');
    if(cl){
      R(g,25,39,18,2,'#d9a93a');
      for(let x=27;x<=39;x+=6)OL(g,x,37,4,9,'#fde68a');
      R(g,33,39,2,3,'#dc2626'); // chốt khóa cổng
    }else{
      OL(g,24,41,12,4,'#fde68a'); // cánh cổng mở ra ngoài
    }
  }
});

KIND.pet_rug={name:'Thảm ấm & Đồ chơi Pet',w:T,h:T,dyn:1,col:null,petItem:'pet_rug',d(){},gd(g,o,t){
  const x=o.x-T/2,y=o.y-T,W=Math.round(3.2*T),H=Math.round(2.2*T);
  // Thảm lông cừu ấm áp viền cam gỗ có in dấu chân thú cưng & đồ chơi
  OL(g,x,y,W,H,'#c27849');R(g,x+3,y+3,W-6,H-6,'#faecd8');
  R(g,x+6,y+6,W-12,H-12,'#fdf6ec');
  // Họa tiết 3 dấu chân dễ thương trên thảm
  [[x+24,y+22,'#eab308'],[x+52,y+36,'#f472b6'],[x+78,y+22,'#38bdf8']].forEach(([px,py,c])=>{
    disc(g,px,py+2,4,c);disc(g,px-4,py-3,2,c);disc(g,px,py-4,2,c);disc(g,px+4,py-3,2,c);
  });
  // Đồ chơi bóng tennis, cuộn len & xương gặm trên sàn ấm
  const b=Math.sin((t||0)*2.5)*1.2;
  disc(g,x+18,y+H-14,4,OUT);disc(g,x+18,y+H-14,3,'#a3e635');
  disc(g,x+W-20+b,y+H-16,5,OUT);disc(g,x+W-20+b,y+H-16,4,'#ec4899');R(g,x+W-16+b,y+H-13,6,1,'#f472b6');
  R(g,x+44,y+14,8,3,'#fff');disc(g,x+43,y+15,2,'#fff');disc(g,x+53,y+15,2,'#fff');
}};

const PET_FURNS=['pet_doghouse','pet_catbed','pet_perch','pet_bowl','pet_pen'];
/* ===== XÂY PHÒNG TỰ DO ===== */
const POOL=['bed night wardrobe plant night','desk laptop shelf chair table shelf','sofa tv table speaker plant','fridge stove kcabinet table chair','mirror wardrobe vanity rack stool','guitar record led cushion cushion','desk monitor board chair desk plant','plant plant table lantern planter pot','shelf shelf desk sofa night shelf','easel paint table easel display paint','teaset cushion bonsai wardrobe plant','table board2 led table stool stool','bathtub toilet sink washer plant','table chair chair kcabinet vase','washer washer wardrobe shelf crate','pet_doghouse pet_catbed pet_perch pet_bowl pet_pen pet_rug'];
const SEEDS=['','book_math,desk_lamp','hot_coffee','croissant,fruit_plate','','','matcha','teapot','book_lit,candle','','teapot,tiramisu','tiramisu,boba','','cup_noodle,fruit_plate','','','',''];
const HW=28,HH=18,STAIR=[23,10,4,7],EXIT=[8,10,5,7];
const home=()=>guest?guest.home:data.home&&data.home.v==4?data.home:(data.home={v:4,floors:2,balcony:1,rooms:[],edit:{},items:[],nid:1});
const doorOpenMap={},doorTouched={}; // Trạng thái đóng/mở từng cửa phòng trên các tầng: 0=đóng (kín), 1=mở
const doorKey=(f,k)=>f+':'+k;
const isDoorOpen=(f,k)=>!!doorOpenMap[doorKey(f,k)];
KIND.rdoor={
  w:32,h:32,col:null,dyn:1,act:'toggle_door',lab:'Mở / Đóng cửa phòng',
  d(g,o){
    const open=isDoorOpen(o.o.f,o.o.k),vert=o.o.d=='v';
    if(vert){
      if(!open){
        // Cửa dọc đang ĐÓNG kín
        OL(g,12,0,8,32,'#8c5a3c');R(g,14,2,4,28,'#b58059');R(g,15,15,2,3,'#f5d86a');
      }else{
        // Cửa dọc đã MỞ xoay 90 độ sang bên
        OL(g,12,-3,20,4,'#8c5a3c');R(g,14,-2,16,2,'#b58059');R(g,27,-2,2,2,'#f5d86a'); // cánh mở ép vào tường, không che lỗ cửa
      }
    }else{
      if(!open){
        // Cửa ngang đang ĐÓNG kín
        OL(g,0,12,32,8,'#8c5a3c');R(g,2,14,28,4,'#b58059');R(g,24,15,3,2,'#f5d86a');
      }else{
        // Cửa ngang đã MỞ xoay 90 độ vào trong
        OL(g,-3,12,4,20,'#8c5a3c');R(g,-2,14,2,16,'#b58059');R(g,-2,27,2,2,'#f5d86a'); // cánh mở ép vào tường, không che lỗ cửa
      }
    }
  }
};
const curF=()=>ENGINE.m.id.startsWith('home')?+ENGINE.m.id.slice(4):0,inHome=()=>ENGINE.m.id.startsWith('home');
const vary=(k,t,r)=>{const K=KIND[k],n=k+'~'+t+r;if(!KIND[n]){KIND[n]={...K,cc:null,d(g,o,tm){g.save();if(r){g.translate(K.w,0);g.scale(-1,1)}K.d(g,o,tm);if(!K.dyn){g.globalCompositeOperation='source-atop';g.fillStyle=rgba(TH[t][4],.28);g.fillRect(0,0,K.w,K.h)}g.restore()}};SL[n]=SL[k]}return n};
const onF=f=>home().rooms.filter(r=>r.floor==f),has=(r,x,y)=>x>=r.x&&x<r.x+r.w&&y>=r.y&&y<r.y+r.h,hitR=(a,b)=>a.x<b[0]+b[2]&&a.x+a.w>b[0]&&a.y<b[1]+b[3]&&a.y+a.h>b[1];
function valid(a,f,skip){return a.w>=4&&a.h>=4&&a.x>=1&&a.y>=2&&a.x+a.w<=HW-1&&a.y+a.h<=HH-1&&!(home().floors>1&&hitR(a,STAIR))&&!(f==0&&hitR(a,EXIT))&&!onF(f).some(r=>r!==skip&&hitR(a,[r.x,r.y,r.w,r.h]))}
/* cạnh tường: "x,y,h" = cạnh trên của ô, "x,y,v" = cạnh trái của ô */
const edges=r=>{const E=[];for(let x=r.x;x<r.x+r.w;x++)E.push([x+','+r.y+',h',x,r.y-1],[x+','+(r.y+r.h)+',h',x,r.y+r.h]);for(let y=r.y;y<r.y+r.h;y++)E.push([r.x+','+y+',v',r.x-1,y],[(r.x+r.w)+','+y+',v',r.x+r.w,y]);return E}; // [khóa, ô bên ngoài]
const outer=k=>{const[x,y,d]=k.split(',');return d=='h'?y==2||y==HH-1:x==1||x==HW-1};
function autoDoor(r){const E=edges(r).filter(e=>!outer(e[0])),free=E.filter(e=>!onF(r.floor).some(o=>has(o,e[1],e[2])));
 const L=free.length?free:E;
 // Ưu tiên đặt cửa quay ra Hành lang trung tâm (y=8..11) hoặc Sảnh nhà
 const hall=L.filter(e=>e[2]>=8&&e[2]<=9);
 const b=hall.length?hall:L.filter(e=>e[2]==r.y+r.h);
 const c=b.length?b:L;r.doors=c.length?[c[c.length>>1][0]]:[]}
function mapFor(f){const h=home(),fill=[['T0',1,2,HW-2,HH-3]],bal=h.balcony&&f>0;
 // Chỉ có Hành lang trung tâm 2 ô (y=8..10) + Sảnh cửa chính gọn gàng, không còn khoảng trống thừa!
 fill.push(['n',1,8,HW-2,2]);
 if(f==0)fill.push(['n',9,10,3,7],['u',10,17,2,1],['a',3,17,3,1]);
 onF(f).forEach(r=>fill.push(['T'+r.themeId,r.x,r.y,r.w,r.h]));
 // Ban công tầng 2 rộng rãi nối liền qua lối cửa x=24..26
 if(bal)fill.push(['w',1,HH,HW-2,3],['w',24,HH-1,2,1]);
 const obj=(h.edit[f]||(h.edit[f]=[])).map(([k,x,y,r,t])=>[vary(k,t,r),x,y,{on:1}]);
 if(f==0)obj.push(['plant',8.5,16.1],['plant',12.2,16.1]);
 // Gắn Cửa tương tác thật cho MỌI phòng trên tầng (đóng/mở được bằng [E]!)
 const seenD=new Set();
 onF(f).forEach(r=>(r.doors||[]).forEach(k=>{
  if(seenD.has(k))return;seenD.add(k);
  const[dx,dy,d]=k.split(',').map((v,i)=>i<2?+v:v);
  const tx=d=='h'?dx:dx-.5,ty=d=='h'?dy-.5:dy;
  obj.push(['rdoor',tx,ty,{f,k,d,rn:r.pano?'Phòng kính':(FN[r.funcId-1]||'Phòng')}]);
 }));
 // Ban công có 2 bộ bàn ghế trà/café, dù che nắng, ghế tắm nắng & chậu cây!
 if(bal){
  for(let x=1;x<HW-1;x++)obj.push(['fence',x,HH+2]);
  obj.push(['bal_view',0,HH+3]);
  obj.push(['table',6,HH+1],['chair',4.7,HH+1.2],['chair',7.3,HH+1.2],['para',6,HH+.5]);
  obj.push(['table',14,HH+1],['chair',12.7,HH+1.2],['chair',15.3,HH+1.2]);
  obj.push(['lounger',20,HH+1.1],['plant',2,HH+1],['plant',26,HH+1]);
 }
 if(f<h.floors-1)obj.push(['up',25,13.5]);
 if(f>0)obj.push(['down',25,12.5]);
 const pl=guest?plotById(guest.plot):myPlot(),hn=guest?'Nhà số '+String(guest.plot).padStart(2,'0')+' · '+guest.name:pl.name;
 const doors=f?[]:[[10,17,2,1,'city',pl.x+.5,pl.y+1.6,'Ra phố ('+hn+')'],[3,17,3,1,'city',pl.x+.5,pl.y+2.6,'Ra phố từ Gara']];
 return MAPS['home'+f]={n:hn+' · Tầng '+(f+1),w:HW,h:HH+(bal?5:0),out:0,rk:null,base:'h',sp:[10.5,15.5],fill,obj,npc:[],door:doors}}
const keep=()=>{if(guest)return;home().items=tableItems.filter(t=>String(t.mapId).startsWith('home'));save()};
tableItems.push(...(home().items||[]));addEventListener('pagehide',keep);setInterval(keep,4000);
const reload=()=>{const p=ENGINE.p;if(!inHome())return;const f=Math.min(curF(),home().floors-1);ENGINE.load('home'+f,p.x/T,p.y/T);keep()};
const tidOf=e=>Math.round((e[1]+.5)*T)+'_'+(e[2]+1)*T;
function drop(f,test){const E=home().edit[f]||[],gone=E.filter(test),ids=gone.map(tidOf);for(let j=tableItems.length;j--;)if(tableItems[j].mapId=='home'+f&&ids.includes(tableItems[j].tableId))tableItems.splice(j,1);home().edit[f]=E.filter(e=>!gone.includes(e))}
const inRoom=(r,e)=>has(r,Math.floor(e[1]+.5),e[2]);
/* BỐ TRÍ NỘI THẤT GỌN GÀNG THEO TỪNG CHỨC NĂNG PHÒNG (0% CHỒNG CHÉO, CHỪA LỐI CỬA RỘNG) */
function furnish(r){
 const f=r.floor,t=r.themeId;drop(f,e=>inRoom(r,e));
 const E=home().edit[f],cx=r.x+r.w/2-.5,top=r.y+.6,bot=r.y+r.h-1.1,mid=r.y+r.h/2-.2,lx=r.x+.7,rx=r.x+r.w-1.7;
 const nearDoor=(x,y)=>onF(f).some(o=>o.doors.some(k=>{const[a,b]=k.split(',').map(Number);return Math.abs(a-x)<1.35&&Math.abs(b-y)<1.35}));
 let tb=null;
 const put=(k,x,y)=>{
  const px=Math.max(r.x+.5,Math.min(r.x+r.w-1.4,x)),py=Math.max(r.y+.3,Math.min(r.y+r.h-.7,y));
  if(nearDoor(px,py))return;
  const e=[k,px,py,0,t];E.push(e);if(!tb&&(k=='table'||k=='desk'))tb=e;
 };
 const fn=r.funcId,wide=r.w>=7,med=r.w>=6,tall=r.h>=6;
 if(fn==1){ // 1. Phòng ngủ (gọn gàng cho cả phòng nhỏ 5x5 lẫn phòng lớn!)
  put('bed',cx,top+.6);
  if(med){put('night',lx+.2,top+.3);put('wardrobe',rx,top+.5)}
  else{put('night',lx,top+.3);put('wardrobe',rx,bot-.1)}
  if(wide&&tall)put('plant',lx,bot-.1);
 }else if(fn==2){ // 2. Góc học tập
  put('shelf',cx,top+.2);
  put('desk',cx,mid+.1);put('chair',cx,mid+1.2);
  if(med)put('plant',lx,top+.4);
 }else if(fn==3){ // 3. Phòng khách
  put('tv',cx,top+.2);if(wide){put('speaker',lx+.2,top+.3);put('speaker',rx-.1,top+.3)}
  put('table',cx,mid-.1);put('sofa',cx,Math.min(bot-.1,mid+1.5));
 }else if(fn==4){ // 4. Phòng bếp
  put('fridge',lx+.2,top+.5);put('stove',cx,top+.4);
  if(med)put('kcabinet',rx-.5,top+.4);
  put('table',cx,bot-.5);put('chair',cx-1.1,bot-.2);put('chair',cx+1.1,bot-.2);
 }else if(fn==5){ // 5. Thay đồ Luxury
  put('mirror',cx,top+.4);put('wardrobe',lx+.3,top+.5);
  if(med)put('rack',rx-.1,top+.5);
  put('vanity',cx,bot-.4);
 }else if(fn==6){ // 6. Chill & Âm nhạc
  put('led',cx,top-.2);put('record',cx,top+.6);
  if(med){put('speaker',lx+.2,top+.5);put('guitar',rx-.2,top+.6)}
  put('cushion',cx-1.1,mid+1);put('cushion',cx+1.1,mid+1);
 }else if(fn==7){ // 7. Tech & Sáng tạo
  put('monitor',cx,top+.4);put('chair',cx,top+1.6);
  if(med){put('shelf',lx+.4,top+.3);put('plant',rx,top+.5)}
 }else if(fn==8){ // 8. Vườn kính
  put('plant',lx,top+.4);put('plant',rx,top+.4);put('table',cx,mid);
  if(med){put('lantern',lx+.2,mid);put('lantern',rx-.1,mid)}
 }else if(fn==9){ // 9. Phòng sách
  put('shelf',lx+.7,top+.2);put('shelf',rx-.7,top+.2);
  put('desk',cx,mid+.4);put('chair',cx,mid+1.4);
 }else if(fn==10){ // 10. Xưởng vẽ
  put('paint',cx,top-.2);put('easel',cx,top+.9);
  put('table',cx,bot-.4);if(med)put('display',rx-.2,top+.5);
 }else if(fn==11){ // 11. Phòng trà
  put('bonsai',lx+.2,top+.4);put('bonsai',rx-.1,top+.4);
  put('teaset',cx,mid+.2);put('cushion',cx-1.5,mid+.4);put('cushion',cx+1.5,mid+.4);
 }else if(fn==12){ // 12. Tiệc & Mini-game
  put('led',cx,top-.2);put('board2',cx,mid);put('stool',cx-1.5,mid+.3);put('stool',cx+1.5,mid+.3);
 }else if(fn==13){ // 13. Phòng tắm & WC (nhỏ gọn 5x5 vẫn đủ bồn tắm, bồn rửa mặt, bồn cầu!)
  put('bathtub',lx+.9,top+.5);
  put('toilet',rx-.1,top+.5);
  put('sink',cx,bot-.3);
 }else if(fn==14){ // 14. Phòng ăn gia đình
  put('kcabinet',cx,top+.3);
  put('table',cx,mid+.4);put('chair',cx-1.3,mid+.6);put('chair',cx+1.3,mid+.6);
 }else if(fn==15){ // 15. Phòng giặt & Kho
  put('washer',lx+.4,top+.5);put('wardrobe',rx-.3,top+.5);
  put('crate',cx,bot-.3);
 }else if(fn==16){ // 16. Hồ bơi trong nhà (5x4 nước xanh + ghế thư giãn!)
  E.push(['pool_in',r.x+1,r.y+1.2,0,t]);
  put('plant',r.x+.4,r.y+.6);
  put('plant',r.x+r.w-1.2,r.y+.6);
 }else if(fn==17){ // 17. Gara ô tô & xe máy trong nhà (chạy xe thẳng từ ngoài phố vào!)
  E.push(['gar_in',r.x,r.y,0,t]);
  put('crate',r.x+.6,r.y+.6);
  put('plant',r.x+r.w-1.3,r.y+.6);
 }else{ // 18. Phòng Thú Cưng (Phòng Pet): sàn thảm ấm + đủ ổ chó, ổ mèo, giá chim, bát ăn & đồ chơi!
  E.push(['pet_rug',Math.max(r.x+.5,Math.min(r.x+r.w-3.5,cx-1)),Math.max(r.y+.8,Math.min(r.y+r.h-2.4,mid-.3)),0,t]);
  put('pet_doghouse',lx+.1,top+.4);
  put('pet_catbed',rx-.1,top+.4);
  put('pet_perch',med?cx:rx-.1,med?top+.3:mid+.2);
  const bwBefore=E.length;
  put('pet_bowl',lx+.2,bot-.2);
  if(E.length===bwBefore)put('pet_bowl',rx-.2,bot-.2);
  if(E.length===bwBefore)E.push(['pet_bowl',cx,mid+.3,0,t]);
  if(wide)put('pet_pen',rx-.6,bot-.3);else put('cushion',rx-.1,bot-.2);
  (r.doors||[]).forEach(dk=>{doorOpenMap[doorKey(f,dk)]=1});
 }
 if(tb)(SEEDS[r.funcId-1]||'').split(',').filter(Boolean).forEach((id,s)=>tableItems.push({mapId:'home'+f,tableId:tidOf(tb),slotIdx:s,itemId:id,state:0,on:/candle|lamp/.test(id)?1:0,noteText:'',t0:0}));
}
let mode='furn',size=0,ghost=null,anchor=null,pickR=null,doorMode=0,sel=null,outSel=null,fresh=0,nextFunc=0;
const SIZES=[null,[5,5,'Phòng Nhỏ'],[6,6,'Phòng Vừa'],[8,6,'Phòng Lớn']];
const big=btn('➕ Đặt phòng mới',()=>{if(!open)toggle();tab=2;setMode('place')},1);big.style.cssText='position:fixed;left:50%;bottom:52px;transform:translateX(-50%);display:none;z-index:7;font-size:15px;padding:9px 16px';document.body.append(big);
function setMode(m){mode=m;ghost=anchor=null;doorMode=0;fresh=0;if(m!='place')nextFunc=0;if(m!='manage')pickR=null;render()}
function commit(){const f=curF();if(!ghost||!valid(ghost,f))return UI.toast('Vị trí chưa hợp lệ (tối thiểu 4×4, không đè)');
 const fn0=nextFunc||1;nextFunc=0;
 const r={id:home().nid++,floor:f,...ghost,doors:[],funcId:fn0,themeId:0};home().rooms.push(r);autoDoor(r);drop(f,e=>inRoom(r,e));
 if(fn0===18){furnish(r);setMode('manage');pickR=r;fresh=0;UI.toast('🐾 Đã xây Phòng Thú Cưng (Phòng Pet) với sàn ấm, ổ nệm & bát ăn!')}
 else{setMode('manage');pickR=r;fresh=1}
 reload();render()}
function resize(r,a){if(!valid(a,r.floor,r))return UI.toast('Không đủ chỗ để đổi cỡ');const old={...r};Object.assign(r,a);
 drop(r.floor,e=>inRoom(old,e)&&!inRoom(r,e));const ok=new Set(edges(r).map(e=>e[0]));r.doors=r.doors.filter(k=>ok.has(k));if(!r.doors.length)autoDoor(r);reload()}
function smash(r){drop(r.floor,e=>inRoom(r,e));const h=home();h.rooms.splice(h.rooms.indexOf(r),1);for(let i=0;i<50;i++)ITM.fx.push({x:(r.x+Math.random()*r.w)*T,y:(r.y+Math.random()*r.h)*T,vx:(Math.random()-.5)*50,vy:-10-Math.random()*30,t:1,ch:'▪',c:'#d9d2c5'});pickR=null;reload();render()}
const pick=(label,list,val,fn)=>{const s=document.createElement('select');s.setAttribute('aria-label',label);list.forEach((n,i)=>s.add(new Option(n,i)));s.value=val;s.onchange=()=>fn(+s.value);return s};
const note=s=>{const d=document.createElement('div');d.textContent=s;box.append(d)};
function setFloors(n){const h=home();h.floors=n;for(let k=n;k<3;k++){drop(k,()=>1);h.rooms=h.rooms.filter(r=>r.floor!=k)}
 if(n>1)h.rooms.filter(r=>hitR(r,STAIR)).forEach(r=>{drop(r.floor,e=>inRoom(r,e));h.rooms.splice(h.rooms.indexOf(r),1)});pickR=null;save();reload();render()}
function setupRow(){const h=home();row(pick('Số tầng',S('1 tầng|2 tầng|3 tầng'),h.floors-1,v=>setFloors(v+1)),btn('Ban công: '+(h.balcony?'Bật':'Tắt'),()=>{h.balcony^=1;save();reload();render()},h.balcony))}

/* kiểm tra ô đặt đồ hợp lệ trong nhà (hỗ trợ đặt Giá đậu chim pet_perch ra Ban công!) */
const okInTile=(k,tx,ty,f)=>{
 if(tx<1||tx>=HW-1)return 0;
 if(ty>=2&&ty<HH-1)return 1;
 const bal=home().balcony&&f>0;
 if(bal&&KIND[k]&&KIND[k].balconyOk&&((ty>=HH&&ty<=HH+1)||(ty===HH-1&&tx>=24&&tx<=25)))return 1;
 return 0;
};
const clampInTile=(k,tx,ty,f)=>{
 const cx=Math.max(1,Math.min(HW-2,tx));
 if(okInTile(k,cx,ty,f))return[cx,ty];
 return[cx,Math.max(2,Math.min(HH-2,ty))];
};
/* cập nhật trực tiếp đồ thú cưng ngoài sân trên map city ở 60 FPS không cần reload cả thành phố */
function syncCityFurnLive(){
 yardSync();
 const m=ENGINE.m;if(!m||m.id!=='city')return;
 m.objs=m.objs.filter(ob=>!(ob.o&&ob.o.uf));
 m.sol=m.sol.filter(s=>!s._uf);
 (data.furnitures||[]).forEach(f=>{
  const K=KIND[f[0]];if(!K)return;
  const ob={k:f[0],x:(+f[1]+.5)*T,y:(+f[2]+1)*T,o:{yd:1,uf:1,rot:f[3]?1:0},w:K.w,h:K.h};
  m.objs.push(ob);
  if(K.col){const box=[ob.x-K.col[0],ob.y-K.col[1],ob.x+K.col[0],ob.y];box._uf=1;m.sol.push(box)}
 });
 save();
}
function spawnPetFurn(k){
 const K=KIND[k];if(!K)return;
 if(inHome()){
  const h=home(),f=curF(),p=ENGINE.p,[tx,ty]=clampInTile(k,Math.floor(p.x/T),Math.floor(p.y/T),f);
  sel=[k,tx,ty,0,0];(h.edit[f]||(h.edit[f]=[])).push(sel);
  if(k==='pet_bowl'){data.bowls['home'+f+':'+Math.round((tx+.5)*T)+'_'+Math.round((ty+1)*T)]=100;save()}
  reload();render();
  UI.toast('🐾 Đã đặt '+K.name+'! Chạm sàn'+(K.balconyOk?' (hoặc ban công)':'')+' để dời vị trí.');
  return;
 }
 if(!K.outdoorOk){
  UI.toast('🏠 '+K.name+' dùng để đặt trong nhà'+(K.balconyOk?' hoặc ban công':'')+' — hãy vào nhà để đặt nhé!');
  return;
 }
 const m=ENGINE.m,p=ENGINE.p;
 if(!m||m.id!=='city'){UI.toast('🌿 Hãy ra sân nhà hoặc vào trong nhà để đặt '+K.name+'!');return}
 let tx=Math.floor(p.x/T),ty=Math.floor(p.y/T);
 if(Math.hypot(tx-HX,ty-HY)>22||CITY.isWater(tx*T+16,ty*T+16)){tx=Math.round(HX-2.5);ty=Math.round(HY+1.6)}
 const entry=[k,tx,ty,0];
 data.furnitures.push(entry);outSel=entry;
 if(k==='pet_bowl')data.bowls['city:'+Math.round((tx+.5)*T)+'_'+Math.round((ty+1)*T)]=100;
 syncCityFurnLive();render();
 UI.toast('🏡🐾 Đã đặt '+K.name+' ngoài sân! Chạm mặt sân để chuyển chỗ.');
}
function petFurnUI(){
 const PET_LIST=[
  ['pet_doghouse','🏠🐶 Nhà gỗ cho Chó · Ngoài sân / Trong nhà'],
  ['pet_catbed','🧶🐱 Ổ nệm & Cây cào Mèo · Trong nhà'],
  ['pet_perch','🐦🌿 Giá đậu / Lồng mở Chim · Nhà / Ban công'],
  ['pet_bowl','🍖💧 Bát ăn & Khay nước · [E] đổ thức ăn'],
  ['pet_pen','🚧🐾 Chuồng / Hàng rào quây · Giữ Pet ở nhà'],
  ['pet_rug','🧸🐾 Thảm ấm & Đồ chơi · Sàn Phòng Pet']
 ];
 if(!inHome()){
  row(btn('🚪 Vào nhà đặt đồ / xây Phòng Pet',()=>{toggle();ENGINE.go('home0',10.5,15.5)},1));
  note('Đang ở ngoài trời: bạn có thể đặt Nhà gỗ cho Chó hoặc Bát ăn ngay ngoài sân nhà!');
 }else{
  row(btn('🏡 Xây Phòng Thú Cưng (Phòng Pet)',()=>{nextFunc=18;size=size||1;tab=2;setMode('place');UI.toast('🐾 Chạm/kéo trên sàn để đặt Phòng Thú Cưng (Phòng Pet)!')},1));
 }
 const g=document.createElement('div');g.className='g pg';
 PET_LIST.forEach(([k,lb])=>{
  const okHere=inHome()||!!(KIND[k]&&KIND[k].outdoorOk);
  const b=btn(lb,()=>spawnPetFurn(k),okHere&&(inHome()?sel&&sel[0]===k:outSel&&outSel[0]===k));
  if(!okHere)b.style.opacity='.68';
  g.append(b);
 });
 box.append(g);
 if(inHome()){
  row(btn('↻ Xoay [R]',rot),btn('🗑 Đập bỏ đồ',()=>{if(!sel)return;drop(curF(),e=>e===sel);sel=null;reload();render()}));
  note(sel?'Đang chọn: '+(KIND[sel[0]]?KIND[sel[0]].name:sel[0])+' — chạm sàn'+(KIND[sel[0]]&&KIND[sel[0]].balconyOk?' / ban công':'')+' để dời chỗ.':'Chọn món đồ ở trên để đặt, hoặc chạm vào đồ đã đặt để dời.');
 }else{
  row(btn('↻ Xoay đồ sân [R]',rot),btn('🗑 Thu dọn đồ sân',()=>{if(!outSel)return;const i=data.furnitures.indexOf(outSel);if(i>=0)data.furnitures.splice(i,1);outSel=null;syncCityFurnLive();render()}));
  note(outSel?'Đang chọn ngoài sân: '+(KIND[outSel[0]]?KIND[outSel[0]].name:outSel[0])+' — chạm sân để dời chỗ.':'Chạm vào đồ thú cưng ngoài sân để chọn hoặc bấm nút trên để đặt thêm.');
 }
}

function roomsUI(){const h=home(),f=curF();
 setupRow();
 if(!inHome()){row(btn('🚪 Vào nhà',()=>{toggle();ENGINE.go('home0',10.5,15.5)},1),btn('🐾 Đặt đồ Pet ngoài sân',()=>{tab=4;render()}));return}
 row(btn('➕ Đặt phòng mới',()=>setMode('place'),mode=='place'),btn('📐 Quản lý phòng',()=>setMode('manage'),mode=='manage'),btn('🪑 Đồ',()=>setMode('furn'),mode=='furn'));
 if(mode=='place'){
  row(...['Tự kéo','Nhỏ 5×5','Vừa 8×6','Bự 12×8'].map((n,i)=>btn(n,()=>{size=i;ghost=null;render()},size==i)));
  row(btn('🐾 Mẫu nhanh: Phòng Pet',()=>{nextFunc=nextFunc===18?0:18;render()},nextFunc===18));
  note((nextFunc===18?'🐾 Đang chọn xây Phòng Thú Cưng (Phòng Pet) · ':'')+(size?'Chạm / rê trên sàn, thả ra để đặt.':'Giữ và kéo để vẽ phòng (tối thiểu 4×4).'));
 }
 else if(mode=='manage'){const r=pickR;if(!r)return note('Chạm vào một phòng để chỉnh.');
  if(fresh)row(btn('Để trống (Tự kê đồ)',()=>setMode('furn'),1));
  row(pick('Chức năng',FN,r.funcId-1,v=>{r.funcId=v+1;render()}),pick('Phong cách',TH.map(t=>t[0]),r.themeId,v=>{r.themeId=v;reload();render()}));note('Mẫu #'+String((r.funcId-1)*10+r.themeId+1).padStart(2,'0')+' / '+(FN.length*10)+' · đổi phong cách = đổi sàn, tường');
  row(btn('✅ Áp mẫu',()=>{furnish(r);fresh=0;reload();render()},1),btn('🎲 Ngẫu nhiên',()=>{const pool=[1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,18];r.funcId=pool[Math.random()*pool.length|0];r.themeId=Math.random()*10|0;furnish(r);reload();render()}));
  const sz=(t,dw,dh)=>btn(t,()=>{resize(r,{x:r.x,y:r.y,w:r.w+dw,h:r.h+dh});render()});row(sz('Ngang −',-1,0),sz('Ngang +',1,0),sz('Dọc −',0,-1),sz('Dọc +',0,1));
  row(btn('🚪 Thêm/bỏ cửa',()=>{doorMode^=1;render()},doorMode),btn('💥 Đập phòng',()=>smash(r)));if(doorMode)note('Chạm vào vách của phòng: thêm cửa, chạm lại để bỏ.')}
 else{
  const names=[...new Set(POOL.join(' ').split(' '))];
  const petKeys=[...PET_FURNS,'pet_rug'];
  row(
   pick('Thêm đồ',['➕ Thêm đồ…'].concat(names.map(k=>KIND[k].name||k)),0,v=>{if(!v)return;spawnPetFurn(names[v-1])}),
   pick('Đồ Thú Cưng',['🐾 Đồ Pet…'].concat(petKeys.map(k=>KIND[k].name||k)),0,v=>{if(!v)return;spawnPetFurn(petKeys[v-1])})
  );
  row(btn('↻ Xoay [R]',rot),btn('🗑 Đập bỏ đồ',()=>{if(!sel)return;drop(f,e=>e===sel);sel=null;reload();render()}));note(sel?'Chạm chỗ khác để chuyển món đang chọn.':'Chạm vào món đồ để chọn.')}}
function rot(){if(inHome()&&sel){sel[3]^=1;reload()}else if(!inHome()&&outSel){outSel[3]^=1;syncCityFurnLive()}}
addEventListener('keydown',e=>{if(e.key.toLowerCase()=='r'&&open&&(tab==2||tab==4))rot()});
/* thao tác trên bản đồ */
const rectOf=(x,y)=>size&&mode=='place'?{x:Math.floor(x-SIZES[size][0]/2+.5),y:Math.floor(y-SIZES[size][1]/2+.5),w:SIZES[size][0],h:SIZES[size][1]}:anchor&&{x:Math.min(anchor[0],Math.floor(x)),y:Math.min(anchor[1],Math.floor(y)),w:Math.abs(Math.floor(x)-anchor[0])+1,h:Math.abs(Math.floor(y)-anchor[1])+1};
let down=0;
cv.addEventListener('pointerdown',e=>{
 if(!open||e.button>0)return;
 if(tab==4&&!inHome()&&ENGINE.m&&ENGINE.m.id=='city'){
  const[x,y]=at(e),tx=Math.floor(x),ty=Math.floor(y);
  const hit=(data.furnitures||[]).find(o=>Math.abs(o[1]+.5-x)<.9&&y<o[2]+1.1&&y>o[2]-.5);
  if(hit&&hit!==outSel){outSel=hit;render();return}
  if(outSel&&!CITY.isWater(tx*T+16,ty*T+16)&&Math.hypot(tx-HX,ty-HY)<=24){
   if(outSel[0]==='pet_bowl'){
    const ok='city:'+Math.round((outSel[1]+.5)*T)+'_'+Math.round((outSel[2]+1)*T);
    const nk='city:'+Math.round((tx+.5)*T)+'_'+Math.round((ty+1)*T);
    if(data.bowls[ok]!=null)data.bowls[nk]=data.bowls[ok];
   }
   outSel[1]=tx;outSel[2]=ty;syncCityFurnLive();render();
  }
  return;
 }
 if((tab!=2&&tab!=4)||!inHome())return;
 const[x,y]=at(e),f=curF(),tx=Math.floor(x),ty=Math.floor(y);cv.setPointerCapture(e.pointerId);down=1;
 if(tab==2&&mode=='place'){anchor=[tx,ty];ghost=rectOf(x,y);return}
 if(tab==2&&mode=='manage'){const r=pickR;
  if(r&&doorMode){let best=null,bd=.6;edges(r).forEach(([k])=>{const[a,b,d]=k.split(','),q=Math.hypot(x-+a-(d=='h'?.5:0),y-+b-(d=='v'?.5:0));if(q<bd&&!outer(k)){bd=q;best=k}});if(best){onF(f).forEach(o=>{if(o!==r)o.doors=o.doors.filter(k=>k!=best)});const i=r.doors.indexOf(best);i<0?r.doors.push(best):r.doors.splice(i,1);reload()}return}
  if(r)for(const[cx,cy,ox,oy]of[[r.x,r.y,r.x+r.w-1,r.y+r.h-1],[r.x+r.w,r.y,r.x,r.y+r.h-1],[r.x,r.y+r.h,r.x+r.w-1,r.y],[r.x+r.w,r.y+r.h,r.x,r.y]])if(Math.hypot(x-cx,y-cy)<.8){anchor=[ox,oy];ghost={x:r.x,y:r.y,w:r.w,h:r.h};return}
  pickR=onF(f).find(o=>has(o,tx,ty))||null;fresh=0;render();return}
 const E=home().edit[f],hit=E.find(o=>Math.abs(o[1]+.5-x)<.8&&y<o[2]+1&&y>o[2]-.4);
 if(hit&&hit!==sel)sel=hit;else if(sel&&okInTile(sel[0],tx,ty,f)){
  const its=tableItems.filter(t=>t.mapId=='home'+f&&t.tableId==tidOf(sel));
  if(sel[0]==='pet_bowl'){
   const ok='home'+f+':'+Math.round((sel[1]+.5)*T)+'_'+Math.round((sel[2]+1)*T);
   const nk='home'+f+':'+Math.round((tx+.5)*T)+'_'+Math.round((ty+1)*T);
   if(data.bowls[ok]!=null)data.bowls[nk]=data.bowls[ok];
  }
  sel[1]=tx;sel[2]=ty;its.forEach(t=>t.tableId=tidOf(sel));reload();
 }render()});
cv.addEventListener('pointermove',e=>{if(!open||tab!=2||!inHome())return;const[x,y]=at(e);if(mode=='place'&&(size||down))ghost=rectOf(x,y);else if(mode=='manage'&&down&&anchor)ghost=rectOf(x,y)});
const up=()=>{if(!down)return;down=0;if(tab==2&&mode=='place')commit();else if(tab==2&&mode=='manage'&&anchor&&ghost&&pickR){resize(pickR,ghost);ghost=null;render()}anchor=null};
cv.addEventListener('pointerup',up);cv.addEventListener('pointercancel',()=>{down=0;anchor=ghost=null});
// Cho phép bấm trực tiếp vào phòng tối 🔒 trong Nhà số 01 để mở/đóng cửa phòng
cv.addEventListener('pointerdown',e=>{
 if(open||!inHome()||e.button>0)return;
 if(document.body.classList.contains('modal-open'))return;
 const[x,y]=at(e),f=curF(),tx=Math.floor(x),ty=Math.floor(y);
 const r=onF(f).find(o=>has(o,tx,ty));
 if(r&&r.doors&&r.doors.length){
  const k=doorKey(f,r.doors[0]),nw=doorOpenMap[k]?0:1;
  r.doors.forEach(dk=>{const dkk=doorKey(f,dk);doorOpenMap[dkk]=nw;doorTouched[dkk]=1});
  ITM.snd(nw?420:260,.08,'triangle',.08);
  UI.toast((nw?'🚪 Đã mở cửa ':'🔒 Đã đóng cửa ')+(r.pano?'Phòng kính':(FN[r.funcId-1]||'phòng')));
  const tip=$('#homeRoomTip');if(tip&&nw)tip.style.display='none';
 }
});
const use=ENGINE.use;ENGINE.use=function(){
 const t=this.tg(),K=t&&t.t=='act'&&KIND[t.o.k];
 if(t&&t.t=='act'&&K&&K.act=='toggle_door'){
  const k=doorKey(t.o.o.f,t.o.o.k),nw=doorOpenMap[k]?0:1;
  doorOpenMap[k]=nw;doorTouched[k]=1;
  ITM.snd(nw?420:260,.08,'triangle',.08);
  UI.toast((nw?'🚪 Đã mở cửa ':'🔒 Đã đóng cửa ')+(t.o.o.rn||'phòng'));
  return;
 }
 if(K&&K.fx&&!this.p.sit)return K.fx(t.o);
 return use.call(this);
};
// Chặn đi xuyên qua cửa phòng đang ĐÓNG (khi mở cửa thì đi qua tự do!)
const _hitDoor=ENGINE.hit;
ENGINE.hit=function(x,y){
 if(_hitDoor.call(this,x,y))return 1;
 const m=this.m;if(!m||!inHome())return 0;
 const f=curF(),hw=6,hh=5;
 for(const o of m.objs){
  if(o.k!='rdoor'||isDoorOpen(f,o.o.k))continue;
  const[dx,dy,d]=o.o.k.split(',').map((v,i)=>i<2?+v:v);
  const b=d=='h'?[dx*T,dy*T-4,(dx+1)*T,dy*T+4]:[dx*T-4,dy*T,dx*T+4,(dy+1)*T];
  if(x+hw>b[0]&&x-hw<b[2]&&y>b[1]&&y-hh<b[3])return 1;
 }
 return 0;
};
// Hiện gợi ý chính xác Mở cửa / Đóng cửa [Tên phòng] & trạng thái đầy/vơi của Bát ăn thú cưng
const _tgDoor=ENGINE.tg;
ENGINE.tg=function(){
 const t=_tgDoor.call(this);
 if(t&&t.t=='act'&&t.o.k=='rdoor'){
  const op=isDoorOpen(t.o.o.f,t.o.o.k);
  t.l=(op?'Đóng cửa ':'Mở cửa ')+(t.o.o.rn||'phòng');
 }else if(t&&t.t=='act'&&KIND[t.o.k]&&KIND[t.o.k].petBowl){
  const fd=getBowlFood(t.o);
  t.l=fd<=0?'🍖 Bát đã hết thức ăn! Bấm [E] đổ thêm thức ăn':(fd<80?'🍖 Đổ thêm thức ăn vào Bát ('+fd+'%) [E]':'🍖 Bát ăn đầy ('+fd+'%) · Đổ thêm / Gọi Pet [E]');
 }
 return t;
};
const load2=ENGINE.load;ENGINE.load=function(id,...a){
 if(id.startsWith('home')){
  if(pending){enterGuest(pending);pending=null}
  else if(this.m&&this.m.id=='city'){const n=doorNear(this.p);n?enterGuest(n):leaveGuest()}
  mapFor(+id.slice(4))}else leaveGuest();
 load2.call(this,id,...a);const m=this.m;
 if(id=='city'){const door=(pl,l)=>m.doors.push({x:(pl.x+.5)*T-14,y:(pl.y+1)*T-8,w:28,h:18,to:'home0',sx:10.5,sy:15.5,l});
  door(myPlot(),myPlot().name);nb.forEach((n,p)=>{if(n.pub)door(plotById(p),'Nhà số '+String(p).padStart(2,'0')+' · '+n.name)});return}
 if(!inHome())return;const f=curF(),g=m.sc.getContext('2d'),done={};if(!(home().edit[f]||[]).includes(sel))sel=null;
 onF(f).forEach(r=>{if(r.funcId===18)(r.doors||[]).forEach(dk=>{const dkk=doorKey(f,dk);if(!doorTouched[dkk])doorOpenMap[dkk]=1})});
 for(let y=0;y<m.d.h;y++)for(let x=0;x<m.d.w;x++)if(m.g[y][x]=='h'){R(g,x*T,y*T,T,T,TH[0][3]);R(g,x*T,y*T+27,T,5,TH[0][2])}
 onF(f).forEach(r=>{const doors=new Set([].concat(...onF(f).map(o=>o.doors)));edges(r).forEach(([k])=>{if(done[k]||doors.has(k)||outer(k))return;done[k]=1;const[x,y,d]=k.split(',').map((v,i)=>i<2?+v:v);
    const a=doors.has((d=='h'?[x-1,y,d]:[x,y-1,d]).join())?0:3; // đầu trước: giáp ô cửa thì không nới 3px
    const z=doors.has((d=='h'?[x+1,y,d]:[x,y+1,d]).join())?0:3; // đầu sau: giáp ô cửa thì không nới 3px
    const b=d=='h'?[x*T-a,y*T-3,T+a+z,6]:[x*T-3,y*T-a,6,T+a+z]; // khung tường [x, y, rộng, cao]
    OL(g,...b,TH[r.themeId][3]); // vẽ đúng khung đó để hình khớp va chạm
    const w=[b[0],b[1],b[0]+b[2],b[1]+b[3]];w._wall=1; // đánh dấu là tường để xét tầm nhìn
    m.sol.push(w)})}); // thêm vào va chạm
 g.font="bold 9px  'Segoe UI',Roboto,Arial,sans-serif";g.textAlign='center';
 if(f==0){g.fillStyle='rgba(30,22,38,.45)';g.fillRect(10.5*T-24,15*T-9,48,12);g.fillStyle='#f5d86a';g.fillText('SẢNH',10.5*T,15*T)}
 else{g.fillStyle='rgba(30,22,38,.45)';g.fillRect(14*T-42,9.5*T-9,84,12);g.fillStyle='#f5d86a';g.fillText('HÀNH LANG T'+(f+1),14*T,9.2*T)}
 onF(f).forEach(r=>{
  const lb=r.pano?'Phòng kính Panorama':(r.funcId===18?'🐾 Phòng Pet':(FN[r.funcId-1]||'Phòng'));
  const lx=(r.x+r.w/2)*T,ly=(r.y+r.h-.35)*T;
  g.fillStyle='rgba(30,22,38,.45)';g.fillRect(lx-lb.length*3-5,ly-9,lb.length*6+10,12);
  g.fillStyle='#fff4de';g.fillText(lb,lx,ly);
 });if(this.hit(this.p.x,this.p.y)){this.p.x=10.5*T;this.p.y=15.5*T}};
/* chế độ xây: thu nhỏ cho thấy cả sàn, vẽ lưới + khung */
/* ===== TẦM NHÌN PHÒNG: ĐÓNG CỬA KÍN KHÔNG NHÌN VÀO ĐƯỢC · MỞ CỬA CHỈ NHÌN THEO GÓC ĐỘ QUA KHE CỬA ===== */
function sightClear(f,x0,y0,x1,y1){ // đường nhìn từ (x0,y0) tới (x1,y1) có bị chắn không
  const m=ENGINE.m,boxes=m.sol.filter(s=>s._wall); // các đoạn tường của tầng
  m.objs.forEach(o=>{if(o.k!='rdoor'||isDoorOpen(f,o.o.k))return; // chỉ lấy cửa đang đóng
    const[dx,dy,d]=o.o.k.split(',').map((v,i)=>i<2?+v:v); // vị trí + hướng cửa
    boxes.push(d=='h'?[dx*T,dy*T-3,(dx+1)*T,dy*T+3]:[dx*T-3,dy*T,dx*T+3,(dy+1)*T])}); // cửa đóng chắn như tường
  const len=Math.hypot(x1-x0,y1-y0); // độ dài đường nhìn
  for(let s=0;s<len-8;s+=3){ // dò từng 3px, dừng trước ô cửa đích 8px
    const x=x0+(x1-x0)*s/len,y=y0+(y1-y0)*s/len; // điểm đang dò
    if(boxes.some(b=>x>b[0]&&x<b[2]&&y>b[1]&&y<b[3]))return false; // trúng tường / cửa đóng
  } // hết đường dò
  return true; // nhìn thông
}
function redrawSelf(g,rects){ // vẽ lại nhân vật + tên SAU lớp phủ tối
  const E=ENGINE,p=E.p,cx=E.cam.x|0,cy=E.cam.y|0; // người chơi và camera
  if(E.fade.a>0)return; // đang chuyển cảnh thì không vẽ đè
  const car=window.HAN_GARAGE&&window.HAN_GARAGE.isDriving&&window.HAN_GARAGE.isDriving(); // đang ngồi trong xe
  g.save();g.translate(-cx,-cy); // về tọa độ bản đồ
  if(!car&&rects.length){ // chỉ cần vẽ lại phần thân bị phòng bên phủ
    g.save();g.beginPath();rects.forEach(r=>g.rect(...r));g.clip(); // giới hạn trong các phòng bị phủ
    const st=p.style||{hair:'#3b2a24',shirt:'#c0504a',pants:'#3d526b'}; // trang phục hiện tại
    chibi(g,p.x,p.y,{hair:st.hair,shirt:st.shirt,pants:st.pants,dir:p.dir,mv:p.mv,sit:p.sit,sleep:p.sleep,bedH:p.bedH,cup:p.cup,isPl:1},E.t); // thân nhân vật
    ITM.drawHeld(g,p);g.restore(); // đồ đang cầm rồi bỏ vùng cắt
  } // xong phần thân
  const s='Bạn · '+(E.m.d.rk?E.m.d.rk[p.rk]:'VIP'),y=car?p.y-52:p.y-38+(p.sit?5:0); // nội dung và độ cao tên
  g.font="8px  'Segoe UI',Roboto,Arial,sans-serif";g.textAlign='center'; // kiểu chữ giống engine
  g.fillStyle=OUT;g.fillText(s,p.x+1,y+1); // bóng chữ
  g.fillStyle='#f5d86a';g.fillText(s,p.x,y); // tên luôn nằm trên cùng
  g.restore(); // trả lại trạng thái vẽ
}
function drawRoomFog(g){
 if(!inHome())return;
 const f=curF(),px=ENGINE.p.x,py=ENGINE.p.y-10,cx=ENGINE.cam.x|0,cy=ENGINE.cam.y|0;
 const rooms=onF(f);
 const curR=rooms.find(r=>has(r,px/T,py/T));
  const fogged=[]; // các phòng bị phủ tối trong khung hình này
 g.save();
 g.translate(-cx,-cy);
 rooms.forEach(r=>{
  if(r===curR)return; // Đang ở trong phòng này -> thấy 100%
  const rx=r.x*T,ry=r.y*T,rw=r.w*T,rh=r.h*T;
  const openDs=(r.doors||[]).filter(k=>isDoorOpen(f,k));
  const cones=[];
  openDs.forEach(k=>{
   const[dx,dy,d]=k.split(',').map((v,i)=>i<2?+v:v);
   // Điểm đầu-cuối khe cửa (rộng 32px)
   let ax,ay,bx,by,validSide=0,dist=0;
   if(d=='h'){
    ax=dx*T;ay=dy*T;bx=(dx+1)*T;by=dy*T;
    const midX=(ax+bx)/2,midY=ay;
    dist=Math.hypot(px-midX,py-midY);
    // Chỉ nhìn vào được nếu đứng ở phía ngoài cửa & góc nhìn đủ để lọt qua khe cửa
    if(dy==r.y+r.h&&py>ay+4)validSide=1;
    else if(dy==r.y&&py<ay-4)validSide=1;
   }else{
    ax=dx*T;ay=dy*T;bx=dx*T;by=(dy+1)*T;
    const midX=ax,midY=(ay+by)/2;
    dist=Math.hypot(px-midX,py-midY);
    if(dx==r.x+r.w&&px>ax+4)validSide=1;
    else if(dx==r.x&&px<ax-4)validSide=1;
   }
   const see=[6,16,26].some(t=>d=='h'?sightClear(f,px,ENGINE.p.y-3,ax+t,ay):sightClear(f,px,ENGINE.p.y-3,ax,ay+t)); // thấy được ít nhất 1 trong 3 điểm của khe cửa
    if(validSide&&see&&dist<260){ // đúng phía, không bị tường chắn, đủ gần
    // Chiếu 2 tia từ mắt nhân vật (px, py) qua 2 mép khe cửa A và B tạo hình nón góc nhìn thật!
    const lA=Math.hypot(ax-px,ay-py)||1,lB=Math.hypot(bx-px,by-py)||1;
    const ext=520;
    const a2x=ax+(ax-px)/lA*ext,a2y=ay+(ay-py)/lA*ext;
    const b2x=bx+(bx-px)/lB*ext,b2y=by+(by-py)/lB*ext;
    cones.push([[ax,ay],[bx,by],[b2x,b2y],[a2x,a2y]]);
   }
  });
  g.save();
  g.beginPath();g.rect(rx,ry,rw,rh);g.clip();
   fogged.push([rx,ry,rw,rh]); // nhớ phòng này để vẽ lại nhân vật đè lên
  g.beginPath();
  g.rect(rx-2,ry-2,rw+4,rh+4);
  cones.forEach(q=>{
   g.moveTo(q[0][0],q[0][1]);g.lineTo(q[1][0],q[1][1]);g.lineTo(q[2][0],q[2][1]);g.lineTo(q[3][0],q[3][1]);g.closePath();
  });
  // Lớp che kín phòng (đóng cửa = tối kín 100%, mở cửa = chỉ đục lỗ theo đúng góc nhìn!)
  g.fillStyle=cones.length?'rgba(18,14,28,0.94)':'rgba(18,14,28,0.99)';
  g.fill('evenodd');
  // Khi cửa đóng kín hoàn toàn: hiện nhãn tên phòng + hướng dẫn bấm vào phòng để mở
  if(!cones.length){
   const lb=(openDs.length?'🚪 ':'🔒 ')+(r.pano?'Phòng kính':(FN[r.funcId-1]||'Phòng'));
   g.font="bold 9px 'Segoe UI',Roboto,Arial,sans-serif";g.textAlign='center';
   g.fillStyle='rgba(245,216,106,0.92)';
   g.fillText(lb,rx+rw/2,ry+rh/2-2);
   g.font="8px 'Segoe UI',Roboto,Arial,sans-serif";
   g.fillStyle='rgba(255,244,222,0.75)';
   g.fillText('Bấm vào phòng để mở',rx+rw/2,ry+rh/2+10);
  }
  g.restore();
 });
 g.restore();
 redrawSelf(g,fogged); // lớp phủ xong mới tới nhân vật và nameplate
}
let zoomed=0;const draw=ENGINE.draw;ENGINE.draw=function(){const b=open&&tab==2&&inHome()&&mode!='furn';
 if(b){const z=Math.min(innerWidth/(HW*T),innerHeight*.52/(HH*T));if(VW!=Math.ceil(innerWidth/z)){VW=cv.width=Math.ceil(innerWidth/z);VH=cv.height=Math.ceil(innerHeight/z)}this.cam.x=(HW*T-VW)/2;this.cam.y=0;zoomed=1}else if(zoomed){zoomed=0;fit()}
 draw.call(this);
 if(!b&&inHome())drawRoomFog(ctx);
 big.style.display=!open&&inHome()?'block':'none';if(!b)return;const cx=this.cam.x|0,cy=this.cam.y|0;ctx.save();ctx.translate(-cx,-cy);
 for(let x=1;x<HW;x++)R(ctx,x*T,2*T,1,(HH-3)*T,'rgba(255,255,255,.25)');for(let y=2;y<HH;y++)R(ctx,T,y*T,(HW-2)*T,1,'rgba(255,255,255,.25)');
 const r=ghost||pickR;if(r&&(ghost||r.floor==curF())){const ok=!ghost||valid(r,curF(),mode=='manage'?pickR:null);ctx.fillStyle=ok?'rgba(90,220,110,.3)':'rgba(230,70,60,.4)';ctx.fillRect(r.x*T,r.y*T,r.w*T,r.h*T);
  if(mode=='manage')[[0,0],[1,0],[0,1],[1,1]].forEach(([a,c])=>OL(ctx,(r.x+a*r.w)*T-9,(r.y+c*r.h)*T-9,18,18,'#f5d86a'));
  ctx.font="bold 26px  'Segoe UI',Roboto,Arial,sans-serif";ctx.textAlign='center';ctx.fillStyle='#fff';ctx.strokeStyle=OUT;ctx.lineWidth=5;const s=r.w+' × '+r.h+' ô'+(mode=='place'&&size?' · '+SIZES[size][2]:'');ctx.strokeText(s,(r.x+r.w/2)*T,(r.y+r.h/2)*T);ctx.fillText(s,(r.x+r.w/2)*T,(r.y+r.h/2)*T)}ctx.restore()};
/* ===== 30 MẪU NHÀ DỰNG SẴN · 10 ĐỒ NGỦ · GARA · HỒ BƠI · PHÒNG PANORAMA ===== */
// WX đã đưa ra phạm vi toàn cục ở đầu script
const HOUR=()=>{const m=LIGHTING.mode;if(m!='auto')return{day:12,sunset:17.8,night:23}[m];if(window.HAN_CLOCK)return window.HAN_CLOCK.hour();const d=new Date();return d.getHours()+d.getMinutes()/60+d.getSeconds()/3600};
const hx=c=>[1,3,5].map(i=>parseInt(c.substr(i,2),16)),mix=(a,b,k)=>{const A=hx(a),B=hx(b);return'#'+A.map((v,i)=>Math.round(v+(B[i]-v)*k).toString(16).padStart(2,'0')).join('')};
const KF=[[0,'#0a0e2a','#1b2350'],[5,'#1b2350','#5a4a7a'],[6.3,'#e98a6a','#ffd29a'],[8,'#6fb3e8','#cfe9f7'],[16,'#6fb3e8','#cfe9f7'],[17.5,'#e56f4a','#ffb067'],[19,'#4a3470','#c0587a'],[20.5,'#0a0e2a','#1b2350'],[24,'#0a0e2a','#1b2350']];
const skyAt=h=>{for(let i=0;i<KF.length-1;i++)if(h<=KF[i+1][0]){const k=(h-KF[i][0])/(KF[i+1][0]-KF[i][0]);return[mix(KF[i][1],KF[i+1][1],k),mix(KF[i][2],KF[i+1][2],k)]}return[KF[8][1],KF[8][2]]};
const STARS=(()=>{const r=RNG(77);return[...Array(32)].map(()=>[r(),r()*.7,r()])})();
const POOLTEX=(()=>{const[c,g]=mk(128,128),gr=g.createRadialGradient(64,64,0,64,64,64);gr.addColorStop(0,'rgba(130,255,240,.95)');gr.addColorStop(.55,'rgba(60,220,225,.55)');gr.addColorStop(1,'rgba(40,200,220,0)');g.fillStyle=gr;g.fillRect(0,0,128,128);return c})();
/* --- vẽ nền phẳng (hồ bơi, sân gara, tường kính) NGAY SAU lớp nền để nhân vật luôn đứng trên --- */
const gHook=(g,m)=>{const t=ENGINE.t;m.objs.forEach(o=>{const K=KIND[o.k];if(K&&K.gd)K.gd(g,o,t)})};
{const cd=CITY.draw;CITY.draw=function(c,m,...r){cd.call(this,c,m,...r);gHook(c,m)}}
{const d2=ENGINE.draw;ENGINE.draw=function(){const m=this.m,di=ctx.drawImage;if(m&&!m.ch)ctx.drawImage=function(im){di.apply(this,arguments);if(im===m.sc)gHook(this,m)};try{d2.call(this)}finally{delete ctx.drawImage}}}
/* --- HỒ BƠI --- */
const poolGd=(g,o,t,pw,ph)=>{const x0=o.x-T/2,y0=o.y-T,W=pw*T,H=ph*T,nt=LIGHTING.eff()=='night';
 R(g,x0-T,y0-T,W+2*T,H+2*T,'#d9d2c5');for(let i=-1;i<=pw+1;i++)R(g,x0+i*T,y0-T,1,H+2*T,'#c3bba9');for(let j=-1;j<=ph+1;j++)R(g,x0-T,y0+j*T,W+2*T,1,'#c3bba9');R(g,x0-T,y0+H+T-2,W+2*T,2,'#8f877a');
 R(g,x0-6,y0-6,W+12,H+12,OUT);R(g,x0-5,y0-5,W+10,H+10,'#f2efe6');for(let i=0;i<W+10;i+=8){R(g,x0-5+i,y0-5,1,5,'#d3cbbb');R(g,x0-5+i,y0+H,1,5,'#d3cbbb')}for(let j=0;j<H+10;j+=8){R(g,x0-5,y0-5+j,5,1,'#d3cbbb');R(g,x0+W,y0-5+j,5,1,'#d3cbbb')}
 R(g,x0-5,y0-5,W+10,1,'#fff');R(g,x0-5,y0+H+4,W+10,1,'#b9b1a1');R(g,x0-5,y0-5,1,H+10,'#fff');R(g,x0+W+4,y0-5,1,H+10,'#b9b1a1'); // viền gạch nổi
 R(g,x0,y0,W,H,nt?'#2f9fb4':'#4fb8c9');R(g,x0,y0,W,4,nt?'#14566a':'#1d6a80');R(g,x0,y0+4,W,3,nt?'#1b6c82':'#2a85a0');R(g,x0,y0+7,W,3,nt?'#237f93':'#3a9db3');R(g,x0,y0,3,H,nt?'#1b6c82':'#2a85a0');R(g,x0+W-2,y0,2,H,nt?'#237f93':'#3a9db3'); // thành bể chìm tối ở mép trên
 for(let y=6;y<H-2;y+=5)for(let x=((y/5|0)%2)*9;x<W-6;x+=18){const s=Math.sin(t*2+x*.15+y*.3);if(s>-.2)R(g,x0+x,y0+y+(s>.6?1:0),7,1,s>.5?'#d5f4f7':'#8fdfe8')}
 for(let i=0;i<3;i++){R(g,x0+i*6,y0+H/2-14,6,28,['#e8f4f6','#cfeaef','#a9dde5'][i]);R(g,x0+i*6+5,y0+H/2-14,1,28,'#7fb6c0')}R(g,x0+2,y0+H/2-17,10,3,'#c9d3d8');R(g,x0+2,y0+H/2+14,10,3,'#c9d3d8'); // bậc thang xuống hồ
 const b=Math.sin(t*1.6)*1.5,fx=x0+W*.62+Math.sin(t*.5)*8,fy=y0+H*.5+Math.cos(t*.4)*6+b; // phao tròn
 disc(g,fx,fy,9,OUT);disc(g,fx,fy,8,'#f2f0e8');for(let a=0;a<6.28;a+=1.05)disc(g,fx+Math.cos(a)*6,fy+Math.sin(a)*6,2,'#e8503a');disc(g,fx,fy,3,nt?'#2f9fb4':'#4fb8c9');
 const dx=x0+W*.28+Math.cos(t*.45)*7,dy=y0+H*.32+Math.sin(t*.6)*4+b;OL(g,dx-5,dy-2,11,6,'#f5d86a');OL(g,dx+2,dy-6,6,6,'#f5d86a');R(g,dx+8,dy-3,3,2,'#e8803a');R(g,dx+5,dy-5,1,1,OUT)}; // vịt cao su
const pk=(k,name,pw,ph)=>{KIND[k]={name,w:T,h:T,dyn:1,d(){},pool:[pw,ph],gd:(g,o,t)=>poolGd(g,o,t,pw,ph)}};
pk('pool_y','Hồ bơi sân vườn',7,5);pk('pool_roof','Hồ bơi sân thượng',8,4);pk('pool_in','Hồ bơi trong nhà',5,4);
KIND.gar_in={name:'Sàn Gara trong nhà',w:T,h:T,dyn:1,d(){},gd(g,o){
  const x=o.x-T/2,y=o.y-T,W=7*T,H=7*T;
  // Sàn bê tông Epoxy bóng sạch + gạch chia ô kỹ thuật
  R(g,x,y,W,H,'#565b66');
  for(let j=0;j<H;j+=16)R(g,x,y+j,W,1,'#494e59');
  for(let i=0;i<W;i+=16)R(g,x+i,y,1,H,'#494e59');
  // Phản chiếu ánh đèn trần trên sàn Epoxy
  R(g,x+34,y+44,W-68,8,'rgba(220,242,255,.1)');R(g,x+34,y+112,W-68,8,'rgba(220,242,255,.08)');
  // Tủ đồ nghề cơ khí màu đỏ + bàn kỹ thuật + giá treo lốp xe sát tường trên
  OL(g,x+12,y+4,44,18,'#c03830');R(g,x+14,y+6,40,2,'#e8645c');[9,14,18].forEach(dy=>R(g,x+15,y+dy,38,1,'#7a1f1a'));R(g,x+30,y+11,8,2,'#f2f6fa');
  OL(g,x+64,y+4,96,16,'#3d424e');R(g,x+66,y+6,92,4,'#7a8496'); // bàn kỹ thuật + bảng dụng cụ
  [74,84,96,110,126,142].forEach(dx=>R(g,x+dx,y+12,3,6,'#d4dce6')); // cờ-lê, tua-vít
  // Giá để 2 bánh xe dự phòng góc phải
  [174,196].forEach(dx=>{disc(g,x+dx,y+13,8,OUT);disc(g,x+dx,y+13,6,'#323640');disc(g,x+dx,y+13,3,'#b8c2d0')});
  // Khung vạch đỗ xe + gờ chặn lốp cao su vàng-đen + rãnh thoát nước giữa sàn
  R(g,x+22,y+30,W-44,3,'#f5d86a');R(g,x+22,y+30,3,H-54,'#f5d86a');R(g,x+W-25,y+30,3,H-54,'#f5d86a');
  OL(g,x+44,y+40,W-88,6,'#252830');for(let i=48;i<W-52;i+=16)R(g,x+i,y+41,8,4,'#f5d86a');
  OL(g,x+W/2-18,y+104,36,12,'#363a44');for(let i=-14;i<=14;i+=4)R(g,x+W/2+i,y+106,2,8,'#1d2026'); // rãnh thoát nước
  // Vạch cảnh báo cửa cuốn vàng-đen ở mép dưới
  for(let i=48;i<W-48;i+=12){R(g,x+i,y+H-8,6,6,'#f5d86a');R(g,x+i+6,y+H-8,6,6,'#252830')}
  g.font="bold 11px  'Segoe UI',Roboto,Arial,sans-serif";g.textAlign='center';g.fillStyle='rgba(255,244,222,.58)';
  g.fillText('GARA SIÊU XE & PKL',x+W/2,y+H-30);
  g.fillText('▼ RA PHỐ ▼',x+W/2,y+H-14);
}};
/* nhân vật xuống hồ: nổi nửa người + vòng sóng + bọt nước */
{const _ch=chibi;chibi=function(g,X,Y,c,t){if(!(c&&c.isPl&&ENGINE.p.swim))return _ch(g,X,Y,c,t);
 g.save();g.beginPath();g.rect(X-26,Y-80,52,78);g.clip();_ch(g,X,Y+8,c,t);g.restore();R(g,X-9,Y-3,18,4,'rgba(79,184,201,.6)');
 g.save();g.lineWidth=1;for(let k=0;k<2;k++){const p=(t*.9+k*.5)%1;g.strokeStyle='rgba(235,250,255,'+(1-p).toFixed(2)+')';g.beginPath();g.ellipse(X,Y-1,11+p*11,4+p*4,0,0,6.28);g.stroke()}g.restore();
 for(let i=0;i<4;i++)R(g,X+Math.cos(t*3+i*1.6)*14,Y-2+Math.sin(t*3+i*1.6)*4,2,2,'#fff')}}
/* --- GARA + XE --- */
KIND.slab_car={name:'Sân đỗ xe',w:T,h:T,dyn:1,d(){},gd(g,o){const x=o.x-T/2,y=o.y-T,W=5*T,H=7*T;R(g,x-2,y-2,W+4,H+4,OUT);R(g,x,y,W,H,'#8d8996');for(let i=0;i<W;i+=16)R(g,x+i,y,1,H,'#85818e');
 R(g,x,y,W,3,'#bfb9c4');R(g,x+4,y+6,2,H-8,'#e8e4da');R(g,x+W-6,y+6,2,H-8,'#e8e4da');R(g,x+4,y+3*T,W-8,2,'#e8e4da');R(g,x+4,y+H-6,W-8,2,'#e8e4da');R(g,x+30,y+10,W-60,4,'#5b4a52');R(g,x+30,y+3*T+10,W-60,4,'#5b4a52');R(g,x,y+H-3,W,3,'#c9c2b4')}};
KIND.carport={name:'Cổng vòm kính mờ',w:160,h:92,top:1,cols:o=>[[o.x-80,o.y-8,o.x-72,o.y],[o.x+72,o.y-8,o.x+80,o.y]],d(g){for(let x=6;x<154;x++){const y=14-Math.round(Math.sin((x-6)/148*Math.PI)*12);g.globalAlpha=.42;R(g,x,y+2,1,15-y,'#cfe6ee');g.globalAlpha=1;R(g,x,y,1,2,'#e8e0d4');if((x-6)%25==0)R(g,x,y,1,17-y,'rgba(232,224,212,.85)')}R(g,4,17,152,3,'#e8e0d4');R(g,4,20,152,1,OUT);OL(g,4,21,5,69,'#e8e0d4');OL(g,151,21,5,69,'#e8e0d4')}};
const HORN={bike:[1700,.1],scooter:[780,.12],ev:[520,.16],sport:[300,.26]},SAYV={bike:'Kính coong! 🚲',scooter:'Pip pip! 🛵',ev:'Bíp bíp! ⚡',sport:'Beep beeeep! 🏎️'};
const veh=(k,name,w,h,d)=>{KIND['veh_'+k]={name,w,h,dyn:1,veh:1,col:[w/2-4,5],sh:w/3.6,d,...act('Bật/tắt đèn pha + bấm còi',o=>{o.o.on=o.o.on?0:1;const[f,l]=HORN[k];ITM.snd(f,l,'square',.07);setTimeout(()=>ITM.snd(f*1.2,l,'square',.07),l*1000+60);ITM.say(SAYV[k]);UI.toast('💡 '+name+' · đèn pha: '+(o.o.on?'bật':'tắt'))})}};
const L_=(o)=>o.o.on?'#fff6a0':'#e8e4da';
veh('bike','Xe đạp cổ điển',46,28,(g,o)=>{[9,37].forEach(x=>{disc(g,x,20,7,OUT);disc(g,x,20,5,'#cfe6ee');disc(g,x,20,2,'#5b4a52')});R(g,9,19,14,2,'#d9534f');R(g,22,10,2,10,'#d9534f');R(g,22,9,14,2,'#d9534f');R(g,36,10,2,10,'#d9534f');R(g,23,19,14,2,'#d9534f');OL(g,16,5,9,3,'#2b2030');R(g,34,4,8,2,'#2b2030');OL(g,39,8,6,6,'#b58059');R(g,42,5,3,3,L_(o))});
veh('scooter','Xe tay ga',52,34,(g,o)=>{[11,41].forEach(x=>{disc(g,x,28,6,OUT);disc(g,x,28,4,'#9fb0b8')});OL(g,6,16,36,11,'#f2829a');OL(g,38,6,6,21,'#f2829a');R(g,33,3,11,3,OUT);OL(g,10,10,19,6,'#3b2a24');R(g,43,9,5,4,L_(o));R(g,5,19,3,3,'#e8503a')});
veh('ev','Xe điện mini',72,40,(g,o)=>{OL(g,2,18,68,14,'#4f8fb0');OL(g,14,6,42,14,'#4f8fb0');R(g,17,9,16,8,'#cfe6ee');R(g,36,9,16,8,'#cfe6ee');R(g,30,22,10,3,'#f5d86a');R(g,33,20,4,7,'#f5d86a');[17,55].forEach(x=>{disc(g,x,33,6,OUT);disc(g,x,33,4,'#d9d2c5')});R(g,66,22,5,4,L_(o));R(g,2,22,3,4,'#e8503a')});
veh('sport','Ô tô thể thao Luxury',96,36,(g,o)=>{OL(g,2,16,92,12,'#b8322a');OL(g,24,6,46,12,'#b8322a');R(g,28,8,17,8,'#9fd0e0');R(g,48,8,17,8,'#9fd0e0');R(g,4,22,88,2,'#f5d86a');OL(g,2,10,10,3,'#2b2030');R(g,5,13,2,4,OUT);[22,74].forEach(x=>{disc(g,x,30,7,OUT);disc(g,x,30,5,'#d9d2c5');disc(g,x,30,2,'#f5d86a')});R(g,88,18,6,4,L_(o));R(g,2,19,4,4,'#ff3b3b')});
const ITM_lights=ITM.lights;ITM.lights=function(g,m,k,lite){ITM_lights.call(this,g,m,k,lite);m.objs.forEach(o=>{const K=KIND[o.k];if(!K)return;
 if(K.pool){const x=o.x-T/2,y=o.y-T,W=K.pool[0]*T,H=K.pool[1]*T;g.globalAlpha=.8*k;if(lite)R(g,x+4,y+4,W-8,H-8,'rgba(60,200,210,.35)');else g.drawImage(POOLTEX,x-16,y-16,W+32,H+32);g.globalAlpha=1} // đèn âm đáy hồ
 else if(K.veh&&o.o.on){const fx=o.x+K.w/2-6,fy=o.y-K.h*.38;g.globalAlpha=.75*k;if(lite)R(g,fx,fy-3,18,6,'#ffe6a0');else g.drawImage(LIGHTING.tex,fx-8,fy-20,92,40);g.globalAlpha=1}})}; // chùm đèn pha
/* --- ĐỒ NGOÀI SÂN / PHÒNG KÍNH --- */
KIND.lounger={name:'Ghế tắm nắng',w:30,h:48,col:[10,6],sh:11,seat:1,d(g){OL(g,4,2,22,14,'#e8e0d4');OL(g,4,16,22,30,'#fff4de');for(let i=0;i<3;i++)R(g,6,20+i*8,18,3,'#4f8fb0');OL(g,5,44,3,3,'#8f877a');OL(g,22,44,3,3,'#8f877a')}};
KIND.parasol={name:'Dù che nắng',w:60,h:84,col:[3,3],sh:24,d(g){OL(g,28,28,4,54,'#e8e0d4');for(let r=0;r<13;r++){const w=12+r*4,x=30-w/2;for(let i=0;i<w;i+=4)R(g,x+i,8+r,Math.min(4,w-i),1,(i/4|0)%2?'#d9534f':'#fff4de');R(g,x-1,8+r,1,1,OUT);R(g,x+w,8+r,1,1,OUT)}R(g,28,5,4,4,'#d9a93a')}};
const NEW2=(k,name,w,h,rc,x)=>NEW(k,name,w,h,rc,x);
NEW('armchair','Ghế bành thư giãn',40,44,'4 6 32 14 #5d7a99;2 18 36 20 #7a98b6;0 14 6 24 #3d526b;34 14 6 24 #3d526b;6 38 6 4 #3d2f2f;28 38 6 4 #3d2f2f',{seat:1,col:[14,4],sh:15});
const skyCard=()=>{const h=HOUR(),n=h>=19.5||h<5.2,e=$('#rd'),M=n?(WX.k=='clear'?['Chòm Orion đang lên cao — ba ngôi sao thẳng hàng chính là "Cây Cung".','Sao Bắc Đẩu nằm cuối "cán gáo" của Đại Hùng tinh: nhìn về phía đó là biết hướng Bắc.','Dải Ngân Hà vắt ngang trời đêm — mỗi đốm sáng là một mặt trời xa xôi.','Một vệt sao băng vừa lướt qua! Nhớ ước một điều nhé ✨']:WX.k=='rain'?['Mưa che hết sao rồi. Nhưng tiếng mưa trên kính cũng là một bản nhạc.']:['Mây dày che mất sao. Đợi gió thổi mây đi nhé, vài phút nữa sẽ quang.']):(h<8?['Bình minh: sao Mai là ngôi sáng nhất còn sót lại ở phía Đông.']:h>=17.5?['Hoàng hôn: sao Hôm hiện ra ngay khi mặt trời khuất núi.']:['Ban ngày vẫn có sao, chỉ là nắng quá chói thôi. Hẹn bạn lúc trời tối!','Mây trôi chậm trên cao — hôm nay trời '+(WX.k=='clear'?'trong lắm.':'nhiều mây.')]);
 e.innerHTML='<b>🔭 Thông điệp bầu trời</b><br>'+M[Math.random()*M.length|0];e.style.display='block';ITM.rd='sky';ITM.snd(660,.25,'sine',.06)};
NEW('telescope','Kính thiên văn',36,64,'0 0 0 0 #000',{tele:1,col:[10,5],sh:12,...act('Ngắm sao 🔭 (hoặc [F])',skyCard),d(g){for(let i=0;i<24;i++)OL(g,6+i,32-(i*1.1|0),5,4,'#3b4a63');OL(g,28,6,6,10,'#d9a93a');OL(g,3,32,6,5,'#d9a93a');OL(g,16,38,3,24,'#5b4a52');OL(g,8,50,3,12,'#5b4a52');OL(g,25,50,3,12,'#5b4a52')}});
{const iu=ITM.use,ih=ITM.hint,near=()=>{const E=ENGINE,p=E.p;return E.m&&!ITM.held&&!ITM.nearItem(E)&&E.m.objs.some(o=>KIND[o.k]&&KIND[o.k].tele&&Math.hypot(p.x-o.x,p.y-o.y+6)<64)};
 ITM.use=function(){if(near())return skyCard();return iu.call(this)};ITM.hint=function(){return ih.call(this)+(near()?'  ·  [F] Ngắm sao':'')}}
KIND.bal_view={name:'Cảnh ngoài ban công',w:T,h:T,dyn:1,d(){},gd(g,o,t){const y0=o.y-T,W=HW*T,H=2*T,h=HOUR(),[ta,bo]=skyAt(h),ov=WX.k=='rain'?.7:WX.k=='cloud'?.45:0,night=h>=19.5||h<5.2,gy=mix('#8d99a6','#5a6472',night?.8:0);
 for(let i=0;i<4;i++)R(g,0,y0+i*16,W,16,mix(mix(ta,bo,i/3),gy,ov));
 const sk=mix(bo,'#3b4663',.5);for(let x=0;x<W;x+=9){const bh=6+((x/9|0)*2654435761>>>0)%20;R(g,x,y0+H-bh-12,9,bh,sk);if(night&&(x/9|0)%3==0)R(g,x+3,y0+H-bh-9,2,2,Math.sin(t+x)>-.8?'#ffd98a':sk)}
 for(let x=0;x<W;x+=14)disc(g,x+6,y0+H-10,6+(x%5),mix('#3f6f46',bo,night?.7:.3));R(g,0,y0+H-8,W,8,mix('#4b4f5c',bo,.25));
 R(g,0,y0,W,H,'rgba(235,240,250,.2)');for(let i=0;i<5;i++)R(g,0,y0+H-26+i*5,W,5,'rgba(240,245,255,'+(.05+i*.05).toFixed(2)+')'); // sương mờ tạo độ cao
 R(g,0,y0,W,5,'rgba(20,15,35,.4)');R(g,0,y0+5,W,3,'rgba(20,15,35,.18)')}};
/* --- TƯỜNG KÍNH PANORAMA: trời động đồng bộ giờ + thời tiết --- */
const panoDraw=(g,o,t,W)=>{const x0=Math.round(o.x-T/2),w=W*T-2,wx=x0+1,wy=3,wh=54,h=HOUR(),[ta,bo]=skyAt(h),ov=WX.k=='rain'?.7:WX.k=='cloud'?.45:0,night=h>=19.5||h<5.2,dusk=h>=17.5&&h<19.5,gy=mix('#8d99a6','#5a6472',night?.8:0);
 g.save();g.beginPath();g.rect(wx,wy,w,wh);g.clip();
 for(let i=0;i<6;i++)R(g,wx,wy+i*9,w,10,mix(mix(ta,bo,i/5),gy,ov));
 if(night&&ov<.6)STARS.forEach(([a,b,c],i)=>{if(Math.sin(t*2+i*3)>-.6)R(g,wx+a*w,wy+b*30,c>.8?2:1,c>.8?2:1,'#fff8e0')});
 if(ov<.5){const up=h>=6&&h<=18.7,p=up?(h-6)/12.7:h>=18.7?(h-18.7)/11.3:(h+5.3)/11.3,cx=wx+p*w,cy=wy+40-Math.sin(p*Math.PI)*34;if(up){disc(g,cx,cy,9,'rgba(255,233,160,.25)');disc(g,cx,cy,5,'#ffe9a0')}else{disc(g,cx,cy,5,'#f4f0e0');disc(g,cx+2,cy-1,4,mix(ta,bo,.4))}}
 const nc=ov>.6?7:ov>.3?5:3,cc=mix('#ffffff',bo,night?.75:dusk?.35:0);
 for(let i=0;i<nc;i++){const cx=wx+((t*(3+i%3*2)+i*97)%(w+80))-40,cy=wy+6+(i*13%20);R(g,cx,cy+4,24,5,cc);R(g,cx+4,cy,10,6,cc);R(g,cx+12,cy+2,10,5,cc);R(g,cx,cy+8,24,1,mix(cc,'#6b7a8a',.3))}
 const sk=mix(bo,'#3b4663',.55);for(let x=0;x<w;x+=7){const bh=8+(((x+o.x|0)/7|0)*2654435761>>>0)%16;R(g,wx+x,wy+wh-bh-8,7,bh,sk);if(night&&(x*5+bh)%3==0)R(g,wx+x+2,wy+wh-bh-5,2,2,Math.sin(t+x)>-.8?'#ffd98a':sk)}
 for(let x=0;x<w;x+=9)disc(g,wx+x+4,wy+wh-8,6+(x*3)%4,mix('#3f6f46',bo,night?.7:.25));R(g,wx,wy+wh-6,w,6,mix('#2f5a3a',bo,night?.6:.2));
 if(night&&ov<.6)for(let i=0;i<9;i++){const x=wx+((i*53+Math.sin(t*.7+i)*14)%w+w)%w,y=wy+wh-16-(Math.sin(t*.5+i*2)+1)*7;R(g,x,y,2,2,'rgba(220,255,140,'+(.5+.5*Math.sin(t*3+i)).toFixed(2)+')')}
 if(ov>.6){for(let i=0;i<36;i++){R(g,wx+(i*41%w)+((t*40+i*7)%10),wy+(t*90+i*29)%wh,1,5,'rgba(210,230,255,.7)')}for(let i=0;i<9;i++)R(g,wx+(i*67+11)%w,wy+(t*8+i*17)%wh,2,3,'rgba(235,247,255,.85)')}
 for(let x=wx+14;x<wx+w+20;x+=44){g.fillStyle='rgba(255,255,255,.13)';g.beginPath();g.moveTo(x,wy);g.lineTo(x+11,wy);g.lineTo(x-9,wy+wh);g.lineTo(x-20,wy+wh);g.fill();g.fillStyle='rgba(255,255,255,.07)';g.beginPath();g.moveTo(x+16,wy);g.lineTo(x+20,wy);g.lineTo(x,wy+wh);g.lineTo(x-4,wy+wh);g.fill()}
 g.restore();
 {const lit=night?(ov<.6?.08:0):(dusk?.22:.18)*Math.max(0,1-ov*1.3);if(lit>0){const p=h>=6&&h<=18.7?(h-6)/12.7:.5,sh=(p-.5)*80,col=night?'160,190,255':dusk?'255,150,85':'255,238,180';
  for(let k=0;k<2;k++){g.fillStyle='rgba('+col+','+(lit*(k?.6:1)).toFixed(3)+')';const L=k?64:120;for(let x=wx+4;x<wx+w-30;x+=44){g.beginPath();g.moveTo(x,64);g.lineTo(x+30,64);g.lineTo(x+30+sh*L/120+L*.3,64+L);g.lineTo(x+sh*L/120+L*.3,64+L);g.closePath();g.fill()}}}}
 R(g,wx-1,wy-1,w+2,1,OUT);R(g,wx-1,wy+wh,w+2,1,OUT);R(g,wx-1,wy-1,1,wh+2,OUT);R(g,wx+w,wy-1,1,wh+2,OUT);R(g,wx,wy,w,2,'#dfe8ee');R(g,wx,wy+wh-2,w,2,'#dfe8ee');for(let x=wx;x<=wx+w;x+=44)R(g,x,wy,2,wh,'#dfe8ee')};
[6,7,11,12].forEach(W=>{KIND['pano'+W]={name:'Tường kính Panorama '+W+' ô',w:T,h:T,dyn:1,d(){},gd:(g,o,t)=>panoDraw(g,o,t,W)}});
/* --- 10 ĐỒ NGỦ --- */
const sleep=lieOnBed;
const BED=(k,name,w,h,rc,x)=>NEW(k,name,w,h,rc,{bed:1,...act('Ngủ [E]',sleep),...x});
BED('bed_single','Giường đơn gỗ học sinh',38,54,'0 0 0 0 #000',{sy:16,d(g){drawDetailedBed(g,38,54,'#8c5a3c','#b87d56','#5e3822','#5fa378','#82c99b','#407855',1,'post')}});
BED('bed_double','Giường đôi hiện đại',64,58,'0 0 0 0 #000',{sy:18,d(g){drawDetailedBed(g,64,58,'#3a3846','#5c596e','#25232e','#5c7bb8','#80a0db','#3e588c',2,'')}});
BED('bed_canopy','Giường Luxury màn rủ',68,80,'0 0 0 0 #000',{sy:18,d(g){
  g.save();g.translate(2,24);drawDetailedBed(g,64,56,'#5b4278','#8a6aa8','#3b2752','#c99a32','#f5d86a','#966e1a',2,'');g.restore();
  OL(g,2,2,4,76,'#d9a93a');OL(g,62,2,4,76,'#d9a93a');R(g,3,3,1,74,'#fff4b8');R(g,63,3,1,74,'#fff4b8');
  OL(g,2,2,64,8,'#6a4a8f');R(g,3,3,62,2,'#9c78c4');R(g,3,8,62,2,'#f5d86a');
  // Màn voan rủ mềm 2 bên
  OL(g,6,10,9,46,'#d8bff0');R(g,8,11,2,44,'#f0e2ff');R(g,12,11,2,44,'#b08ed0');
  OL(g,53,10,9,46,'#d8bff0');R(g,55,11,2,44,'#f0e2ff');R(g,59,11,2,44,'#b08ed0');
}});
BED('bed_bunk','Giường tầng ký túc xá',46,76,'0 0 0 0 #000',{sy:30,d(g){
  OL(g,2,2,4,72,'#8c5a3c');OL(g,40,2,4,72,'#8c5a3c');R(g,3,3,1,70,'#b87d56');R(g,41,3,1,70,'#b87d56');
  // Tầng trên
  OL(g,6,6,34,11,'#f4efe6');OL(g,8,7,11,6,'#fff');R(g,18,8,20,8,'#6fae8a');R(g,18,8,20,2,'#8fd4ab');
  OL(g,4,16,38,5,'#6b4028');R(g,5,17,36,1,'#a86d46');
  // Tầng dưới
  OL(g,6,38,34,12,'#f4efe6');OL(g,8,39,11,6,'#fff');R(g,18,40,20,9,'#6b84ba');R(g,18,40,20,2,'#8da5db');
  OL(g,4,49,38,5,'#6b4028');R(g,5,50,36,1,'#a86d46');
  // Thang leo gỗ nổi
  OL(g,39,10,3,62,'#b87d56');[20,30,40,50,60].forEach(y=>OL(g,35,y,8,2,'#6b4028'));
}});
BED('bed_futon','Nệm Futon chiếu cói',52,46,'0 0 0 0 #000',{col:[22,5],sy:14,d(g){
  OL(g,2,4,48,38,'#c9c27e');for(let y=8;y<40;y+=4)R(g,3,y,46,1,'#b5ae6b');
  R(g,2,4,48,3,'#787340');R(g,2,39,48,3,'#787340');
  OL(g,6,9,40,28,'#faf6ee');OL(g,9,11,15,8,'#ffffff');R(g,10,16,13,2,'#d4dee8');
  OL(g,6,21,40,16,'#d97a78');R(g,7,21,38,3,'#faf6ee');R(g,7,25,38,2,'#f09c9a');R(g,7,34,38,3,'#ad5250');
}});
BED('bed_round','Giường tròn VIP',64,64,'0 0 0 0 #000',{sy:22,d(g){
  disc(g,32,32,30,OUT);disc(g,32,32,29,'#d9a93a');disc(g,32,32,27,'#7a5aa0');disc(g,32,32,24,'#f7f2e8');
  disc(g,23,21,6,'#d4dee8');disc(g,23,20,5,'#fff');disc(g,41,21,6,'#d4dee8');disc(g,41,20,5,'#fff');
  R(g,11,31,42,16,'#b58ad4');R(g,11,31,42,3,'#faf6ee');R(g,13,35,38,2,'#d6b4f0');R(g,15,44,34,3,'#885ea8');
  R(g,12,33,40,1,'#f5d86a');
}});
BED('bed_loft','Giường gác xép + bàn học',60,88,'4 16 4 70 #6b4028;52 16 4 70 #6b4028;1 16 3 68 #b58059;0 28 5 2 #6b4028;0 44 5 2 #6b4028;0 60 5 2 #6b4028;4 6 52 10 #8c5a3c;6 2 48 8 #f4efe6;8 2 14 6 #fff;10 54 40 4 #b58059;12 58 4 26 #8c5a3c;44 58 4 26 #8c5a3c;22 44 16 10 #2b2e36;24 46 12 6 #9fd0e0',{sy:56});
BED('bed_sofa','Sofa giường gấp',64,44,'2 14 60 28 #5d7a99;2 4 60 14 #4a627c;6 18 24 12 #7a98b6;34 18 24 12 #7a98b6;0 14 6 28 #3d526b;58 14 6 28 #3d526b;6 40 4 4 #3d2f2f;54 40 4 4 #3d2f2f',{sy:14,bedH:1});
BED('hammock','Võng vải thư giãn',64,48,'0 0 0 0 #000',{sy:20,bedH:1,col:[3,4],d(g){OL(g,2,6,4,40,'#6b4028');OL(g,58,6,4,40,'#6b4028');for(let x=6;x<58;x++){const y=16+Math.round(Math.sin((x-6)/52*Math.PI)*14);R(g,x,y,1,6,(x>>2)%2?'#e8a86a':'#f2c76a');R(g,x,y+6,1,1,OUT)}R(g,5,8,2,9,'#e8e0d4');R(g,57,8,2,9,'#e8e0d4')}});
BED('bed_tent','Lều cắm trại mini + đèn dây',60,56,'0 0 0 0 #000',{sy:10,lt:[0,-24,64,.55],d(g){for(let i=0;i<14;i++){const w=4+i*4;R(g,30-w/2-1,4+i*3,w+2,3,OUT)}for(let i=0;i<14;i++){const w=4+i*4;R(g,30-w/2,4+i*3,w,3,i%4<2?'#d9803a':'#e8a15a')}R(g,24,34,12,16,'#6b4028');R(g,29,34,2,16,OUT);for(let i=0;i<7;i++)R(g,8+i*7,31+(i%2)*2,3,3,['#f2c76a','#f2b6c8','#bfe3f2'][i%3])}});
POOL.push('bed_single bed_double bed_canopy bed_bunk bed_futon','bed_round bed_loft bed_sofa hammock bed_tent','armchair telescope lounger parasol pool_roof pano11 pano12');
/* --- cập nhật mỗi khung: thời tiết, bơi, ngủ --- */
{const upd=ENGINE.update;ENGINE.update=function(dt){const p=this.p,m=this.m,was=m&&p.sit&&p.so&&KIND[p.so.k]&&KIND[p.so.k].bed?p.so:null;upd.call(this,dt);if(!m)return;
 if((WX.n-=dt)<=0){WX.n=50+Math.random()*70;WX.k=['clear','clear','cloud','rain'][Math.random()*4|0]}
 if(was&&!p.sit&&this.m===m){p.x=was.x;p.y=was.y+12}
 const sw=!!m.objs.find(o=>{const K=KIND[o.k];return K&&K.pool&&p.x>o.x-T/2+4&&p.x<o.x-T/2+K.pool[0]*T-4&&p.y>o.y-T+8&&p.y<o.y-T+K.pool[1]*T-2});
 if(sw!=!!p.swim){p.swim=sw;if(sw){UI.toast('🏊 Đang bơi!');ITM.snd(260,.18,'sine',.06)}else ITM.snd(380,.12,'sine',.05)}
 if(sw&&Math.random()<dt*2)ITM.fx.push({x:p.x+(Math.random()-.5)*16,y:p.y-8,vx:0,vy:-10,t:.7,ch:'○',c:'#d5f4f7'});
 if(p.sit&&p.so&&KIND[p.so.k]&&KIND[p.so.k].bed&&Math.random()<dt*.9)ITM.burst(1,'Z','#bfe3f2')}}
/* ===== 30 MẪU NHÀ: [tên, tầng, ban công, khung nhà 0-9, đồ ngủ, sân, bố cục từng tầng ngăn bằng ";"] ===== */
/* bố cục: ô/chức năng/phong cách — ô A,B (hàng trên) C,D (hàng dưới); chức năng 1-12 theo FN, P = Phòng kính Panorama */
const SLOT={T1:[1,2,7,6],T2:[8,2,6,6],T3:[14,2,6,6],T4:[20,2,7,6],B1:[1,10,7,7],B2:[8,10,5,7],B3:[13,10,5,7],B4:[18,10,5,7],A:[1,2,7,6],B:[8,2,6,6],C:[13,10,5,7],D:[18,10,5,7]};
const PRE=[
['Nhà Gia Đình Full (Gara trong nhà · Hồ bơi · Ban công bàn)',2,1,1,'bed_single,bed_double,bed_single,bed_futon','car:sport','T1/3/0 T2/4/0 T3/14/0 T4/16/9 B1/17/6 B3/13/6 B4/1/0;T1/1/0 T2/1/4 T3/1/7 T4/2/5 B1/11/2 B2/5/1 B3/13/6 B4/15/6'],['Nhà 2 tầng giường tầng + WC',2,0,1,'bed_bunk','car:bike','A/3/0 B/4/0 C/11/0 D/13/6;A/1/0 B/2/0 C/9/5 D/13/6'],['Nhà gác xép Gia đình đủ phòng',2,0,8,'bed_loft','car:scooter car2:bike','A/3/8 B/4/8 C/11/2 D/13/6;A/1/8 B/9/5 C/2/8 D/13/6'],
['Nhà góc học tập lớn',1,0,2,'bed_single','car:bike','A/1/1 B/4/0 C/9/5 D/13/6'],['Ký túc mini 3 tầng',3,0,8,'bed_bunk,bed_single','car2:bike car:scooter','A/3/6 B/4/6 C/11/2 D/13/6;A/1/6 B/2/6 C/13/6;A/1/6 B/9/5'],['Nhà sách ấm cúng',1,0,2,'bed_single,bed_futon','car:bike','A/1/2 B/4/0 C/9/5 D/13/6'],
['Vườn hồ bơi sân trước + võng',1,0,4,'bed_double','pool hammock','A/1/7 B/3/7 C/4/7 D/13/6'],['2 tầng hồ bơi + quầy café sân vườn',2,0,1,'bed_double','pool cafe','A/3/8 B/4/8 C/11/2 D/13/6;A/1/8 B/9/5 C/6/8 D/13/6'],['Nhà kính hồ bơi chill',1,0,7,'bed_double,hammock','pool hammock','A/1/7 B/4/7 C/11/7 D/13/6'],
['Nhà sàn lều ngủ mini',1,0,6,'bed_tent,hammock','pool hammock','A/1/7 B/4/7 C/6/7 D/13/6'],['Vườn Nhật & võng',1,0,5,'bed_futon','pool hammock','A/1/2 B/11/2 C/4/2 D/13/6'],['Resort mini ven hồ',2,1,4,'bed_round,bed_double','pool cafe hammock','A/3/9 B/4/9 C/11/2 D/13/6;A/1/9 B/9/5 C/6/9 D/13/6'],
['Nhà phố gara xe tay ga',2,0,8,'bed_double','car:scooter','C/3/6 D/4/6;A/1/6 B/7/6'],['Nhà phố gara xe điện',2,0,8,'bed_single,bed_double','car:ev','C/3/0 D/4/0;A/1/0 B/2/0'],['2 tầng gara ô tô + ban công rộng',2,1,1,'bed_double','car:sport','C/3/6 D/4/6;A/1/6 B/6/6'],
['Nhà chữ L gara ô tô',2,0,2,'bed_double','car:ev car2:scooter','C/3/3 D/4/3;A/1/3 B/7/3'],['3 tầng gara 2 xe',3,1,1,'bed_double,bed_sofa','car:sport car2:scooter','C/3/6 D/4/6;A/1/6 B/2/6;A/7/6 B/6/6'],['Trệt hiện đại gara ô tô',1,0,0,'bed_double','car:ev','A/1/6 B/3/6 C/4/6 D/7/6'],
['2 tầng phòng kính + Futon Nhật',2,0,5,'bed_futon','','C/3/2 D/4/2;A/1/2 B/P/2'],['Sofa bed ngắm sao',2,0,1,'bed_sofa','','C/3/6 D/4/6;A/P/6 B/1/6'],['Giường tròn ngắm sao',2,0,3,'bed_round','','C/3/1 D/4/1;A/1/1 B/P/1'],
['3 tầng phòng kính tầng thượng',3,1,9,'bed_futon,bed_double','','C/3/9 D/4/9;A/1/9 B/2/9;A/P/9'],['Phòng kính đôi + võng',3,1,7,'bed_sofa,hammock','','C/3/7 D/4/7;A/1/7 B/6/7;A/P/7 B/P/7'],['Ngắm sao lều & võng',2,1,3,'bed_tent,hammock','','C/3/3 D/4/3;A/1/3 B/P/3'],
['Biệt thự Hoàng gia',3,1,3,'bed_canopy','pool car:sport hammock','A/3/1 B/4/1 C/11/2 D/13/6;A/1/1 B/5/1 C/9/5 D/13/6;A/P/1 B/11/1'],['Biệt thự Lâu đài',3,1,9,'bed_canopy,bed_round','pool car:sport car2:ev','A/3/1 B/4/1 C/11/2 D/13/6;A/1/1 B/5/1 C/9/5 D/13/6;A/P/1 B/11/1'],['Resort thượng đỉnh',3,1,4,'bed_canopy,bed_double','pool car:sport roofpool','C/3/9 D/4/9;A/1/9 B/5/9;A/P/9'],
['Biệt thự tháp tròn',3,1,3,'bed_round,bed_canopy','pool car:ev car2:scooter','C/3/6 D/4/6;A/1/6 B/5/6;A/P/6'],['Biệt thự Dark Academia',3,1,1,'bed_canopy','pool car:sport cafe','C/3/5 D/4/5;A/1/5 B/9/5;A/P/5'],['Villa Resort Sky',3,1,7,'bed_canopy,hammock','pool car:sport roofpool hammock','C/3/7 D/4/7;A/1/7 B/5/7;A/P/7']];
const BN={bed_single:'Giường đơn',bed_double:'Giường đôi',bed_canopy:'Giường màn rủ',bed_bunk:'Giường tầng',bed_futon:'Futon',bed_round:'Giường tròn',bed_loft:'Gác xép',bed_sofa:'Sofa giường',hammock:'Võng',bed_tent:'Lều'};
const flags=P=>({pool:/pool/.test(P[5]),car:/car/.test(P[5]),pano:/\/P\//.test(P[6])});
const exOf=(i,P)=>({shapeId:P[3]*10+(i*3%10)+1,roofId:(i*7%10)*10+((i*3+1)%10)+1,wallId:((i*3+2)%10)*10+((i*7+2)%10)+1,doorId:(i*9%10)*10+((i+4)%10)+1});
/* sân ngoài Lô #1: các thành phần dựng từ token của mẫu */
const YD={
  pool:()=>[['pool_y',79.5,35.5],['lounger',80.5,34.2],['lounger',82.5,34.2],['parasol',84.5,34.2]],
  cafe:()=>[['counter',80.5,41.2],['table',82.5,42.5],['chair',81.5,42.5],['chair',83.5,42.5],['umb',82.5,42.5]],
  hammock:()=>[['hammock',80.0,41.8]]
};
const yardOf=P=>{const L=[],tk=P[5].split(' ').filter(Boolean);tk.forEach(k=>{if(YD[k])L.push(...YD[k]())});
 const c1=tk.find(k=>k.startsWith('car:')),c2=tk.find(k=>k.startsWith('car2:'));if(c1||c2)L.push(['slab_car',91.0,35.5]);if(c1)L.push(['veh_'+c1.slice(4),93.0,41.0],['carport',93.0,41.0]);if(c2)L.push(['veh_'+c2.slice(5),93.0,37.2]);return L.map(([k,x,y])=>[k,x,y,{yd:1,on:0}])};
const yardSync=()=>{
  const pl=myPlot();HX=pl.x;HY=pl.y;
  const owned=GEO.PLOTS.filter(p=>p.id===myId||nb.has(p.id));
  const o=MAPS.city.obj.filter(o=>!['myhouse','nvilla','nbhouse','vacant'].includes(o[0])&&!(o[3]&&o[3].yd)&&
    !(o[0]=='tree'&&owned.some(p=>Math.abs(o[1]-p.x)<5&&o[2]>p.y-7&&o[2]<p.y+4)));
  GEO.PLOTS.forEach(p=>{const ang=p.ang||0;
    if(p.id===myId)o.push(['myhouse',p.x,p.y,{ang}]);
    else if(nb.has(p.id))o.push(['nbhouse',p.x,p.y,{ang,cv:nb.get(p.id).cv,pub:!!nb.get(p.id).pub}]);
    else o.push(['vacant',p.x,p.y,{ang,num:p.id,r1:p.r1,r2:p.r2,w1:p.w1}])});
  (data.furnitures||[]).forEach(f=>{
    if(Array.isArray(f)&&KIND[f[0]])o.push([f[0],+f[1],+f[2],{yd:1,uf:1,rot:f[3]?1:0}]);
  });
  MAPS.city.obj=o;
};
{const ld=ENGINE.load;ENGINE.load=function(id,...a){if(id=='city')yardSync();return ld.call(this,id,...a)}}
/* bố trí nội thất */
function bedize(r,key){const f=r.floor,E=home().edit[f],K=KIND[key],wt=K.w/T,ht=K.h/T,b=E.find(e=>e[0]=='bed'&&inRoom(r,e));if(!b)return;
 b[0]=key;b[1]=r.x+r.w/2-.5;b[2]=r.y+Math.max(.8,Math.min(2.2,ht*.6));
 home().edit[f]=E.filter(e=>e===b||!inRoom(r,e)||Math.abs(e[1]-b[1])>=wt/2+.9||Math.abs(e[2]-b[2])>=ht/2+.8);}
function panoRoom(r){const f=r.floor,t=r.themeId,X=r.x,W=r.w,y=r.y;drop(f,e=>inRoom(r,e));const E=home().edit[f],tb=['table',X+3.2,y+4.2,0,t];
 E.push(['pano'+W,X,y,0,t],['telescope',X+W-3.0,y+1.6,0,t],['armchair',X+1.4,y+3.8,0,t],['armchair',X+5.0,y+3.8,0,t],tb,['hammock',X+W-3.6,y+5.4,0,t],['plant',X+W-1.2,y+6.8,0,t],['plant',X+.8,y+6.8,0,t]);
 ['teapot','tiramisu'].forEach((id,s)=>tableItems.push({mapId:'home'+f,tableId:tidOf(tb),slotIdx:s,itemId:id,state:0,on:0,noteText:'',t0:0}))}
function clearHome(){const h=home();for(let f=0;f<3;f++)drop(f,()=>1);h.rooms=[];h.nid=1}
function applyPreset(i){const P=PRE[i],h=home();clearHome();h.floors=P[1];h.balcony=P[2];const bd=P[4].split(','),rf=P[6].split(';');let bi=0;
 rf.forEach((spec,f)=>{const rs=spec.split(' ').map(s=>{const[a,fn,th]=s.split('/'),S=SLOT[a],r={id:h.nid++,floor:f,x:S[0],y:S[1],w:S[2],h:S[3],doors:[],funcId:fn=='P'?6:+fn,themeId:+th,pano:fn=='P'?1:0};h.rooms.push(r);return r});
  rs.forEach(autoDoor);rs.forEach(r=>{if(r.pano)panoRoom(r);else{furnish(r);if(r.funcId==1)bedize(r,bd[bi++%bd.length])}})});
 if(/roofpool/.test(P[5])){const f=P[1]-1;(h.edit[f]||(h.edit[f]=[])).push(['pool_roof',14,5,0,0],['lounger',15,4,0,0],['lounger',17,4,0,0],['parasol',20,4,0,0])}
 data.preset=i;data.house=exOf(i,P);draft={...data.house};build();keep();save();if(open)toggle();UI.toast('🏡 Đã áp dụng #'+String(i+1).padStart(2,'0')+' · '+P[0]);ENGINE.go('city',HX+.5,HY+1.6)}
function clearPreset(){clearHome();data.preset=null;save();keep();if(open)toggle();UI.toast('🧱 Đã về Nhà trống — tự xây theo ý bạn');ENGINE.go('city',HX+.5,HY+1.6)}
/* giao diện: lọc nhanh + thẻ mẫu */
let pf=0;
const st2=document.createElement('style');st2.textContent='#hm .pg{grid-template-columns:repeat(auto-fill,minmax(150px,1fr))}#hm .pg button{align-items:flex-start;line-height:1.25}#hm .pg i{opacity:.75;font-style:normal;font-size:9px}';document.head.append(st2);
function presetUI(){row(...[['Tất cả (30)',0],['🏊 Có Hồ bơi',1],['🚗 Có Gara xe',2],['🔭 Phòng ngắm cảnh',3]].map(([n,k])=>btn(n,()=>{pf=k;render()},pf==k)));
 row(btn('🧱 Về Nhà trống (xóa mẫu)',clearPreset));note('Bấm một mẫu để áp dụng ngay: sân ngoài + mọi tầng bên trong. Sau đó vẫn dùng Búa 🔨 chỉnh sửa và tự lưu.');
 const g=document.createElement('div');g.className='g pg';
 PRE.forEach((P,i)=>{const F=flags(P);if(pf==1&&!F.pool||pf==2&&!F.car||pf==3&&!F.pano)return;
  const cv=document.createElement('canvas');cv.width=cv.height=192;cv.style.cssText='width:44px;height:44px;image-rendering:pixelated;flex:none';build(exOf(i,P),cv);
  const b=btn('',()=>applyPreset(i),data.preset===i),s=document.createElement('span');
  s.innerHTML='<b>#'+String(i+1).padStart(2,'0')+'</b> '+P[0]+'<br><i>'+P[1]+' tầng · '+P[4].split(',').map(k=>BN[k]).join(', ')+'</i><br>'+(F.pool?'🏊 ':'')+(F.car?'🚗 ':'')+(F.pano?'🔭 ':'')+'<i>'+['Nhà Phố & Học Sinh','Vườn & Hồ Bơi','Gara & Hiện Đại','Phòng Ngắm Cảnh','Biệt Thự Full'][i/6|0]+'</i>';
  b.append(cv,s);g.append(b)});box.append(g);build()}
$('#ctl').append(btn('🤝 Nhà',()=>COLIV.toggle()));
// Tự khởi tạo sẵn Ngôi nhà Gia đình đầy đủ (Phòng khách, Bếp, Trà, Sách, Ngủ, Phòng tắm & WC) cho người chơi mới!
if(!home().rooms.length){
  const P=PRE[0],h=home();h.floors=P[1];h.balcony=P[2];const bd=P[4].split(','),rf=P[6].split(';');let bi=0;
  rf.forEach((spec,f)=>{const rs=spec.split(' ').map(s=>{const[a,fn,th]=s.split('/'),S=SLOT[a],r={id:h.nid++,floor:f,x:S[0],y:S[1],w:S[2],h:S[3],doors:[],funcId:fn=='P'?6:+fn,themeId:+th,pano:fn=='P'?1:0};h.rooms.push(r);return r});
    rs.forEach(autoDoor);rs.forEach(r=>{if(r.pano)panoRoom(r);else{furnish(r);if(r.funcId==1)bedize(r,bd[bi++%bd.length])}})});
  data.preset=0;data.house=exOf(0,P);draft={...data.house};save();
}
/* ===== HÀNG XÓM: vẽ 1 lần vào canvas riêng, mỗi khung hình chỉ drawImage ===== */
const FONT="bold 8px 'Segoe UI',Roboto,Arial,sans-serif";
const safe=v=>String(v==null?'':v).replace(/[<>&"'`]/g,'').slice(0,24);
function plate(g,text,y,color){g.setTransform(1,0,0,1,0,0);g.font=FONT;g.textAlign='center';const w=Math.min(g.canvas.width-4,g.measureText(text).width+12),x=g.canvas.width/2;
  OL(g,x-w/2,y,w,12,color);g.fillStyle='#fff4de';g.fillText(text,x,y+9,w-6)}
KIND.nbhouse={w:192,h:192,dyn:1,lt:[0,-40,80,.5],cols:o=>o.o.pub?KIND.myhouse.cols(o):[[o.x-56,o.y-84,o.x+56,o.y-4]]/* nhà mở cửa: có khe 28px; nhà đóng cửa: 1 khối đặc liền */,d(g,o){g.drawImage(o.o.cv,0,0)}};
const vac={};                                   // canvas lô trống, mỗi lô vẽ đúng 1 lần
KIND.vacant={...KIND.nvilla,dyn:1,cc:null,cols:o=>{const c=KIND.nvilla.cols?KIND.nvilla.cols(o):[];return c.length?[[Math.min(...c.map(b=>b[0])),Math.min(...c.map(b=>b[1])),Math.max(...c.map(b=>b[2])),Math.max(...c.map(b=>b[3]))]]:c},d(g,o){let c=vac[o.o.num];if(!c){c=vac[o.o.num]=document.createElement('canvas');c.width=160;c.height=158;const x=c.getContext('2d');
  KIND.nvilla.d(x,{o:{...o.o,num:0}});plate(x,'Số '+String(o.o.num).padStart(2,'0')+' · Lô trống',93,'#2563eb')}g.drawImage(c,0,0)}};
/* dữ liệu người khác là dữ liệu lạ -> lọc trước khi đưa vào game */
function cleanNb(build){
  let b=build;try{if(typeof b=='string')b=JSON.parse(b)}catch(e){b=null}b=b||{};
  const house={};for(const k in data.house)house[k]=Math.max(1,Math.min(100,(b.house&&b.house[k])|0||1));
  const h=b.home&&b.home.v==4?b.home:{},int=(v,lo,hi)=>Math.max(lo,Math.min(hi,v|0));
  const rooms=(Array.isArray(h.rooms)?h.rooms:[]).slice(0,60).filter(Boolean).map((r,i)=>({id:i+1,floor:int(r.floor,0,2),x:int(r.x,1,HW-5),y:int(r.y,2,HH-5),w:int(r.w,4,HW-2),h:int(r.h,4,HH-3),
    doors:(Array.isArray(r.doors)?r.doors:[]).filter(k=>/^\d{1,2},\d{1,2},[hv]$/.test(k)).slice(0,8),funcId:int(r.funcId,1,FN.length),themeId:int(r.themeId,0,TH.length-1),pano:r.pano?1:0}));
  const edit={};for(let f=0;f<3;f++)edit[f]=((h.edit&&Array.isArray(h.edit[f]))?h.edit[f]:[]).slice(0,300)
    .filter(e=>Array.isArray(e)&&Object.prototype.hasOwnProperty.call(KIND,e[0])&&isFinite(e[1])&&isFinite(e[2])).map(e=>[e[0],+e[1],+e[2],e[3]?1:0,int(e[4],0,TH.length-1)]);
  const items=(Array.isArray(h.items)?h.items:[]).slice(0,200).filter(t=>t&&/^home[0-2]$/.test(t.mapId))
    .map(t=>{const o={};for(const k in t)o[k]=typeof t[k]=='string'?t[k].replace(/[<>&"'`]/g,''):typeof t[k]=='object'?null:t[k];return o});
  return{house,items,home:{v:4,floors:int(h.floors||1,1,3),balcony:h.balcony?1:0,rooms,edit,items:[],nid:rooms.length+1}};
}
const clearHomeItems=()=>{for(let i=tableItems.length;i--;)if(String(tableItems[i].mapId).startsWith('home'))tableItems.splice(i,1)};
const resetDoors=()=>{for(const k in doorOpenMap)delete doorOpenMap[k]};
function enterGuest(n){
  leaveGuest();if(open)toggle();keep();clearHomeItems();resetDoors();sel=pickR=null;
  guest={...n,home:JSON.parse(JSON.stringify(n.home))};tableItems.push(...n.items.map(t=>({...t})));
}
function leaveGuest(){
  if(!guest)return;clearHomeItems();guest=null;resetDoors();sel=pickR=null;tableItems.push(...(home().items||[]));
}
const doorNear=p=>{if(!p)return null;for(const[id,n]of nb){const pl=plotById(id);if(n.pub&&Math.hypot(p.x-(pl.x+.5)*T,p.y-(pl.y+1)*T)<1.2*T)return n}return null};
function redraw(){                               // chỉ tải lại phố khi đang đi bộ ngoài phố; nơi khác sẽ tự cập nhật khi ra phố
  const m=ENGINE.m,p=ENGINE.p;if(!m||m.id!='city'||(window.HAN_DRIVE&&window.HAN_DRIVE.inCar))return;
  if(m.ch)for(const k in m.ch)delete m.ch[k];ENGINE.load('city',p.x/T,p.y/T);
}
window.HAN_HOUSE={
  ids:GEO.PLOTS.map(p=>p.id).sort((a,b)=>a-b),
  guestOwner:()=>guest?guest.uid:null,
  isMyHome:()=>inHome()&&!guest,
  myPlotPos:()=>{const pl=myPlot();return{x:pl.x,y:pl.y,gx:(pl.x+.5)*T,gy:(pl.y+1.6)*T,name:pl.name}},
  hour:HOUR,
  getBowlFood:(o,mid)=>getBowlFood(o,mid),
  eatBowl:(o,amt,mid)=>eatBowlFood(o,amt,mid),
  fillBowl:(o,mid)=>setBowlFood(o,100,mid),
  petRooms:(f)=>onF(f==null?curF():f).filter(r=>r.funcId===18),
  syncPetsMeta(list){
    if(!Array.isArray(list))return;
    data.petsMeta=list.slice(0,16).map(p=>({uid:String(p.uid||''),cid:String(p.cid||''),name:String(p.name||'').slice(0,16),hunger:Math.max(0,Math.min(100,Math.round(+p.hunger||0))),mood:Math.max(0,Math.min(100,Math.round(+p.mood||0))),mode:['free','home','leash'].includes(p.mode)?p.mode:'free'}));
    save();
  },
  getPetsMeta:()=>Array.isArray(data.petsMeta)?data.petsMeta:[],
  setMyPlot(id){
    if(id===myId&&!firstGrant)return;const moved=id!==myId;firstGrant=0;myId=data.plotId=id;window.HAN_MY_PLOT=id;HX=myPlot().x;HY=myPlot().y;save();
    COLIV.guideOn=1;UI.toast('🎉 Bạn được cấp '+myPlot().name+'! Đi theo mũi tên chỉ dẫn để về nhà.');if(moved)redraw();
  },
  setNeighbors(list){
    let changed=false;const seen=new Set();
    list.forEach(u=>{const id=u.plotId;if(!plotById(id)||id===myId)return;seen.add(id);
      const d=cleanNb(u.build),name=safe(u.name)||'Cư dân',sig=JSON.stringify([u.userId,name,u.isPublic,d]),old=nb.get(id);if(old&&old.sig===sig)return;
      let cv=old&&old.cv;const look=JSON.stringify([name,d.house]);
      if(!old||old.look!==look){cv=document.createElement('canvas');cv.width=cv.height=192;build(d.house,cv);plate(cv.getContext('2d'),'Số '+String(id).padStart(2,'0')+' · '+name,176,'#a84a3e');changed=true}
      if(old&&old.pub!==u.isPublic)changed=true;
      nb.set(id,{...d,uid:u.userId,name,pub:u.isPublic,plot:id,sig,look,cv});});
    for(const id of[...nb.keys()])if(!seen.has(id)){nb.delete(id);changed=true}
    if(changed)redraw();
  },
  visit(uid){
    for(const n of nb.values())if(n.uid===uid){
      if(!n.pub){UI.toast('🔒 '+n.name+' đang khóa cửa.');return true}
      pending=n;ENGINE.go('home0',10.5,15.5);return true}
    return false;
  }
};
yardSync();
build();
})();