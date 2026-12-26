'use strict';
/* ===== TILESET: vẽ sẵn 1 lần lên canvas phụ ===== */
const T=32,OUT='#2b2030'; // cỡ ô và màu viền tối (không dùng đen tuyền)
const $=s=>document.querySelector(s); // chọn phần tử DOM
const RNG=s=>()=>(s=(Math.imul(s,1664525)+1013904223)>>>0)/4294967296; // random theo seed để họa tiết ổn định
const mk=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;const g=c.getContext('2d');g.imageSmoothingEnabled=false;return[c,g]}; // tạo canvas phụ
const R=(g,x,y,w,h,c)=>{g.fillStyle=c;g.fillRect(x|0,y|0,w|0,h|0)}; // vẽ chữ nhật nguyên pixel
const OL=(g,x,y,w,h,c)=>{R(g,x-1,y-1,w+2,h+2,OUT);R(g,x,y,w,h,c)}; // chữ nhật có viền tối mảnh
const disc=(g,cx,cy,r,c)=>{for(let y=-r;y<=r;y++){const w=Math.sqrt(r*r-y*y)|0;R(g,cx-w,cy+y,w*2+1,1,c)}}; // hình tròn kiểu pixel
const TILESET={c:{},tile(k,v){const id=k+v;if(this.c[id])return this.c[id];const[c,g]=mk(T,T),r=RNG(v*977+k.charCodeAt(0)*31),pk=a=>a[r()*a.length|0]; // lấy/tạo ô gạch
 if(k=='g'){R(g,0,0,T,T,'#5c9456');
  for(let i=0;i<28;i++)R(g,r()*30,r()*30,2+(r()*2|0),1,pk(['#4a7d4a','#6ea860','#7ab868','#4f854d']));
  for(let i=0;i<8;i++){const bx=r()*28|0,by=r()*28|0;R(g,bx,by,1,3,'#3e6e42');R(g,bx+1,by-1,1,3,'#88c470')}
  if(v==3){const f=pk(['#fff8f0','#ffd0dc','#ffe26a','#c8e8ff']);R(g,9,13,3,1,'#3e6e42');R(g,10,11,2,2,f);R(g,11,11,1,1,'#f2a830');R(g,22,22,2,2,f);R(g,21,24,3,1,'#3e6e42')}
  if(v==2){R(g,13,18,1,4,'#3c6b40');R(g,14,16,1,5,'#78b864');R(g,15,17,1,4,'#98d47c');R(g,16,19,1,3,'#4a7d4a')}}
 else if(k=='p'){R(g,0,0,T,T,'#d9d2c5');for(let j=0;j<4;j++){const o=j%2*8;R(g,0,j*8,T,1,'#bdb4a4');for(let i=0;i<3;i++)R(g,i*16+o+(v*3%5),j*8,1,8,'#bdb4a4')} // đá lát có mạch vữa
  for(let i=0;i<8;i++)R(g,r()*30,r()*30,2,1,'#8f877a')} // sỏi nhỏ
 else if(k=='w'){R(g,0,0,T,T,'#b58059');for(let j=0;j<4;j++){R(g,0,j*8,T,1,'#8c5a3c');R(g,(r()*28)|0,j*8+1,1,7,'#8c5a3c');R(g,r()*20,j*8+3+(r()*3|0),8,1,'#6b4028')}} // sàn gỗ có vân thớ
 else if(k=='o'){R(g,0,0,T,T,'#c9a97a');for(let j=0;j<2;j++){R(g,0,j*16,T,1,'#a98a5e');R(g,(j*16+v*5)%32,j*16,1,16,'#a98a5e')}for(let i=0;i<6;i++)R(g,r()*30,r()*30,2,1,'#e0c9a0')} // đá lát sân ấm
 else if(k=='n'||k=='b'){R(g,0,0,T,T,k=='n'?'#e9dcc3':'#3d526b');for(let y=0;y<T;y+=8)for(let x=0;x<T;x+=8)R(g,x+3,y+3,2,2,k=='n'?'#c9b48a':'#5d7a99')} // thảm trải sàn kem / xanh
 else if(k=='u'){R(g,0,0,T,T,'#6b4028');R(g,2,2,28,28,'#8c5a3c');for(let i=4;i<28;i+=4)R(g,4,i,24,1,'#b58059')} // thảm chùi chân ở cửa
 else if(k=='c'||k=='y'||k=='e'){R(g,0,0,T,T,'#a84a3e');for(let y=0;y<T;y+=2)for(let x=(y/2)%2*2;x<T;x+=4)R(g,x,y,1,1,'#87372e'); // thảm đỏ dệt chấm
  if(k=='e'){R(g,0,0,3,T,'#d9a93a');R(g,T-3,0,3,T,'#d9a93a');R(g,3,0,1,T,'#87372e');R(g,T-4,0,1,T,'#87372e')}} // viền vàng gold của Catwalk
 else if(k=='m'){R(g,0,0,T,T,'#e8e0d4');R(g,16,0,16,16,'#ddd3c5');R(g,0,16,16,16,'#ddd3c5');for(let i=0;i<4;i++)R(g,r()*26,r()*30,5,1,'#cfc4b6')} // đá cẩm thạch
 else if(k=='h'){R(g,0,0,T,T,'#8c5a3c');for(let i=0;i<T;i+=8)R(g,i,0,1,T,'#6b4028');R(g,0,T-6,T,6,'#6b4028');R(g,0,T-7,T,1,'#b58059')} // tường ván gỗ
 else if(k=='q'){R(g,0,0,T,T,'#4f8fb0');for(let i=0;i<5;i++)R(g,r()*24,r()*30,6,1,'#7fb6cf');for(let i=0;i<3;i++)R(g,r()*24,r()*30,5,1,'#3d7391')} // nước hồ

 else if(k=='a'){R(g,0,0,T,T,'#3c404a');for(let i=0;i<46;i++)R(g,r()*32,r()*32,1,1,pk(['#454a56','#454a56','#34373f','#4d5260'])); // nền nhựa đường + hạt sỏi nhám
  for(let i=0;i<5;i++)R(g,r()*30,r()*30,2,1,'#454a56'); // vài vệt sỏi to
  if(v==5){let x=(4+r()*8)|0,y=6;for(let i=0;i<20;i++){R(g,x,y,1,1,'#2b2e36');if(r()<.5)x++;y++}} // vết nứt nhựa nhỏ
  if(v==6){disc(g,16,16,9,'#2b2e36');disc(g,16,16,8,'#5b606c');disc(g,16,16,7,'#3a3e48');for(let i=-5;i<=5;i+=3)R(g,16+i,10,1,12,'#2b2e36');R(g,10,16,13,1,'#2b2e36')}} // nắp cống tròn có song
 else if(k=='s'||k=='k'){const b=k=='s'?v:v*5%4;R(g,0,0,T,T,'#cfc8bb'); // nền vỉa hè sáng
  for(let j=0;j<2;j++){R(g,0,j*16,T,1,'#b3ab9d');for(let i=0;i<2;i++)R(g,(i*16+j*8+b*2)%32,j*16,1,16,'#b3ab9d')} // gạch khối 16x16 lệch hàng
  for(let i=0;i<6;i++)R(g,r()*30,r()*30,2,1,pk(['#e2dcd0','#bdb5a7'])); // hạt nhám trên gạch
  if(k=='k'){const E=(x,y,w,h,n)=>{R(g,x,y,w,h,'#6e695f');R(g,n?x:x+(w>h?0:2),n?y:y+(w>h?2:0),n?w:(w>h?w:2),n?h:(w>h?2:h),'#ece7dc')}; // gờ bó vỉa: mép bóng + mặt sáng
   if(v&1){R(g,0,0,T,2,'#6e695f');R(g,0,2,T,2,'#ece7dc');R(g,0,4,T,1,'#a8a091')} // gờ phía Bắc
   if(v&2){R(g,0,T-2,T,2,'#6e695f');R(g,0,T-4,T,2,'#ece7dc');R(g,0,T-5,T,1,'#a8a091')} // gờ phía Nam
   if(v&4){R(g,0,0,2,T,'#6e695f');R(g,2,0,2,T,'#ece7dc');R(g,4,0,1,T,'#a8a091')} // gờ phía Tây
   if(v&8){R(g,T-2,0,2,T,'#6e695f');R(g,T-4,0,2,T,'#ece7dc');R(g,T-5,0,1,T,'#a8a091')} // gờ phía Đông
   if(v>=16){const d=v-16;[[1,0,0],[2,T-5,0],[4,0,T-5],[8,T-5,T-5]].forEach(([m,x,y])=>{if(d&m){R(g,x,y,5,5,'#6e695f');R(g,x+(x?0:2),y+(y?0:2),3,3,'#ece7dc')}})}}} // góc bo vỉa ở ngã rẽ

 else if(k=='wh'){R(g,0,0,T,T,'#edf5f9');R(g,0,T-8,T,8,'#bae6fd');R(g,0,T-9,T,2,'#0284c7');for(let i=0;i<T;i+=8)R(g,i,0,1,T-8,'#d8e8f0')} // tường bệnh viện gạch men trắng-xanh
 else if(k=='wb'){R(g,0,0,T,T,'#2c3547');for(let i=0;i<T;i+=16){R(g,i,0,1,T,'#1e2533');R(g,i+2,4,12,18,'#374258')}R(g,0,T-6,T,6,'#1e2533');R(g,0,T-7,T,2,'#d9a93a')} // tường ngân hàng/khách sạn sang trọng viền vàng
 else if(k=='wm'){R(g,0,0,T,T,'#f4f7f5');R(g,0,T-10,T,4,'#22c55e');R(g,0,T-6,T,6,'#dcfce7');R(g,0,4,T,2,'#ef4444')} // tường siêu thị mini 24/7
 else if(k=='wf'){R(g,0,0,T,T,'#64748b');for(let j=0;j<T;j+=8){R(g,0,j,T,1,'#475569');R(g,(j/8&1)*16,j,1,8,'#475569')}R(g,0,T-7,T,4,'#dc2626');R(g,0,T-3,T,3,'#fde047')} // tường bê tông trạm cứu hỏa
 else if(k=='wp'){R(g,0,0,T,T,'#dbe4ef');R(g,0,T-9,T,9,'#1e3a8a');R(g,0,T-10,T,2,'#f5d86a')} // tường đồn CSGT & văn phòng
 else if(k=='wa'){R(g,0,0,T,T,'#efe7d6');for(let i=0;i<T;i+=16){R(g,i,0,2,T,'#dfd5c0')}R(g,0,T-7,T,7,'#a82c2c');R(g,0,T-8,T,2,'#d9a93a')} // tường Trung tâm Hành chính cổ điển
 else if(k=='wk'){R(g,0,0,T,T,'#b8674c');for(let j=0;j<T;j+=8){R(g,0,j,T,1,'#8f4a34');R(g,((j/8&1)*8)+4,j,1,8,'#8f4a34')}R(g,0,T-5,T,5,'#7c3f2c')} // tường gạch đỏ chợ truyền thống
 else if(k=='wc'){R(g,0,0,T,T,'#1e1b4b');for(let i=0;i<T;i+=8)R(g,i,0,1,T,'#312e81');R(g,0,T-5,T,2,'#a855f7');R(g,0,T-3,T,3,'#0f172a')} // tường CLB Bi-a / Rạp phim tối neon
 else if(k=='fh'){R(g,0,0,T,T,'#f2f8fc');R(g,0,0,T,1,'#d5e6f0');R(g,0,0,1,T,'#d5e6f0');R(g,16,0,1,T,'#e1eef5');R(g,0,16,T,1,'#e1eef5')} // sàn gạch trắng bệnh viện
 else if(k=='fm'){R(g,0,0,T,T,'#f4f6f8');R(g,0,0,16,16,'#dce3ec');R(g,16,16,16,16,'#dce3ec');R(g,0,0,T,1,'#cbd5e1');R(g,0,0,1,T,'#cbd5e1')} // sàn gạch caro siêu thị
 else if(k=='fc'){R(g,0,0,T,T,'#7d8590');for(let i=0;i<16;i++)R(g,r()*30,r()*30,2,1,pk(['#6c7480','#8f97a3']));R(g,0,0,T,1,'#646c78');R(g,0,0,1,T,'#646c78')} // sàn bê tông trạm cứu hỏa
 else if(k=='fw'){R(g,0,0,T,T,'#b7afa1');for(let j=0;j<4;j++){R(g,0,j*8,T,1,'#968e80');R(g,(j%2*8)+6,j*8,1,8,'#968e80')}for(let i=0;i<6;i++)R(g,r()*28,r()*28,3,2,'#9ea8b0')} // sàn đá chợ truyền thống
 else if(k=='fd'){R(g,0,0,T,T,'#362825');for(let j=0;j<4;j++){R(g,0,j*8,T,1,'#241917');R(g,(r()*28)|0,j*8+1,1,7,'#241917')}} // sàn gỗ tối CLB Bi-a
 else if(k=='fp'){R(g,0,0,T,T,'#9e7b56');for(let j=0;j<4;j++){R(g,0,j*8,T,1,'#6e5034');R(g,(j*11+v*5)%28,j*8,1,8,'#6e5034')}} // sàn ván gỗ bến câu cá
 return this.c[id]=c}}; // lưu cache
/* ===== LIGHTING: chu kỳ Sáng/Chiều/Tối ===== */
const LIGHTING={mode:'auto',
 eff(){if(this.mode!='auto')return this.mode;const h=window.HAN_CLOCK?window.HAN_CLOCK.hour():(new Date().getHours()+new Date().getMinutes()/60);return h<5.5||h>=19?'night':h<16.5?'day':'sunset'}, // đồng bộ đồng hồ trong game
 tint:{day:null,sunset:'rgba(255,130,55,0.22)',night:'rgba(16,20,52,0.56)'}, // màu phủ từng khung giờ
 sh:{day:[2,1],sunset:[10,1.5],night:[0,.8]}, // [lệch bóng, độ dài bóng]
 tex:(()=>{const[c,g]=mk(128,128),gr=g.createRadialGradient(64,64,0,64,64,64);gr.addColorStop(0,'rgba(255,215,130,.95)');gr.addColorStop(.4,'rgba(255,190,90,.35)');gr.addColorStop(1,'rgba(255,170,70,0)');g.fillStyle=gr;g.fillRect(0,0,128,128);return c})(), // quầng sáng vẽ sẵn
 glow(g,x,y,r,a,lite){g.globalAlpha=a;if(lite){R(g,x-3,y-3,6,6,'#ffe6a0')}else g.drawImage(this.tex,x-r,y-r,r*2,r*2);g.globalAlpha=1}}; // vẽ 1 nguồn sáng
const WX={k:'clear',n:60}; // thời tiết: clear | cloud | rain (tự đổi 50–120s)
/* ===== KIND: các vật thể pixel (w,h, vẽ, va chạm, bóng) ===== */
const BK=['#a84a3e','#3d526b','#5a8f58','#d9a93a','#8c5a3c','#7a5aa0','#e8e0d4','#467349']; // màu gáy sách
const KIND={
 tree:{w:68,h:88,col:[6,8],sh:24,sway:1,d(g){
  // Rễ & thân cây có vân vỏ gỗ + bóng tán đổ lên thân
  OL(g,24,78,20,5,'#573320');OL(g,28,54,12,28,'#6e4128');
  R(g,30,56,2,24,'#8c5738');R(g,36,58,2,22,'#4d2c1b');R(g,28,54,12,5,'#3d2215');
  // 4 tầng tán lá sâu -> vừa -> sáng -> nắng chiếu đỉnh tán
  const C=[[34,42,24],[18,44,15],[50,44,15],[24,28,16],[44,28,16],[34,20,17]];
  C.forEach(([x,y,r])=>disc(g,x,y,r+1,OUT));
  C.forEach(([x,y,r])=>disc(g,x,y,r,'#2c5234'));
  C.forEach(([x,y,r])=>disc(g,x-1,y-2,r-2,'#3f7344'));
  [[34,34,18],[19,39,11],[48,40,10],[25,25,13],[43,26,12],[34,17,13]].forEach(([x,y,r])=>disc(g,x,y,r,'#5a9954'));
  [[32,14,9],[23,21,8],[41,22,7],[17,35,6],[34,28,8]].forEach(([x,y,r])=>disc(g,x,y,r,'#80be64'));
  [[30,11,4],[22,18,3],[38,18,3],[15,33,2],[28,24,3]].forEach(([x,y,r])=>disc(g,x,y,r,'#addb7a'));
  // Chấm lá lấp lánh ánh nắng
  [[29,9],[34,11],[20,17],[40,16],[26,23],[16,32]].forEach(([x,y])=>R(g,x,y,2,1,'#d4f09a'));
 }},
 bush:{w:40,h:28,col:[12,8],sh:15,d(g){
  const C=[[11,17,9],[29,17,9],[20,12,10]];
  C.forEach(([x,y,r])=>disc(g,x,y,r+1,OUT));
  C.forEach(([x,y,r])=>disc(g,x,y,r,'#2e5436'));
  C.forEach(([x,y,r])=>disc(g,x-1,y-2,r-2,'#49804b'));
  [[10,13,5],[27,14,5],[19,9,6]].forEach(([x,y,r])=>disc(g,x,y,r,'#74b35d'));
  [[18,7,2],[9,11,2]].forEach(([x,y,r])=>disc(g,x,y,r,'#a8d878'));
  [[13,15,'#ffd0dc'],[25,11,'#ffe46b'],[21,16,'#fff4ee'],[30,17,'#ffd0dc']].forEach(([x,y,c])=>{R(g,x,y,2,2,c);R(g,x+1,y,1,1,'#fff')});
 }},
 lamp:{w:32,h:66,col:[3,4],sh:6,cone:1,d(g,o){
  const sd=o&&o.o&&o.o.side?o.o.side:1;
  // Đế gang cổ điển có gờ nổi + thân trụ kim loại ánh sáng cạnh
  OL(g,11,59,10,5,'#353a46');R(g,12,60,8,1,'#5e677a');
  OL(g,13,52,6,8,'#424857');R(g,14,53,2,6,'#6e788c');
  OL(g,14,14,4,40,'#464c5c');R(g,15,15,1,38,'#7c879c');
  // Tay vươn cong + chóa đèn + bóng LED ấm
  if(sd>=0){
    OL(g,15,9,11,3,'#464c5c');R(g,16,10,9,1,'#7c879c');
    OL(g,21,11,9,3,'#353a46');OL(g,22,14,7,4,'#ffd875');R(g,23,15,5,2,'#fff9d6');
  }else{
    OL(g,6,9,11,3,'#464c5c');R(g,7,10,9,1,'#7c879c');
    OL(g,2,11,9,3,'#353a46');OL(g,3,14,7,4,'#ffd875');R(g,4,15,5,2,'#fff9d6');
  }
}}, // cột đèn đường chiếu rọi hình nón xuống đất
 bench:{w:44,h:26,col:[20,8],sh:18,seat:1,d(g){OL(g,3,2,38,8,'#8c5a3c');OL(g,3,11,38,7,'#b58059');R(g,5,13,34,1,'#d9a070');OL(g,5,19,4,6,'#6b4028');OL(g,35,19,4,6,'#6b4028')}}, // ghế đá/gỗ để ngồi
 pot:{w:20,h:26,col:[8,6],sh:8,d(g){OL(g,4,15,12,10,'#a84a3e');R(g,4,15,12,2,'#87372e');disc(g,7,11,4,'#467349');disc(g,13,10,4,'#467349');disc(g,6,7,2,'#f2b6c8');disc(g,12,6,2,'#f5d86a');disc(g,10,10,2,'#fff3f0')}}, // chậu hoa
 fence:{w:32,h:24,col:[16,5],sh:0,d(g){OL(g,2,6,28,3,'#b58059');OL(g,2,14,28,3,'#b58059');OL(g,1,2,5,21,'#8c5a3c');OL(g,26,2,5,21,'#8c5a3c')}}, // hàng rào gỗ thấp
 mailbox:{w:20,h:36,col:[6,5],sh:8,d(g){OL(g,8,16,4,19,'#6b4028');OL(g,2,6,16,12,'#3d526b');R(g,4,8,12,2,'#5d7a99');OL(g,15,1,3,7,'#a84a3e')}}, // thùng thư
 fountain:{w:112,h:92,col:[44,34],sh:46,act:'open_leaderboard_fountain',lab:'Ngắm đài phun nước',dyn:1,d(g,o,t){disc(g,56,66,50,OUT);disc(g,56,66,48,'#d9d2c5');disc(g,56,66,40,'#8f877a');disc(g,56,66,38,'#4f8fb0'); // bể đá + nước
  for(let i=0;i<6;i++){const a=t*1.5+i*1.05;R(g,56+Math.cos(a)*26-1,66+Math.sin(a)*12,3,1,'#bfe3f2')}OL(g,50,40,12,26,'#d9d2c5');OL(g,44,36,24,6,'#bdb4a4'); // gợn nước + trụ
  for(let i=0;i<5;i++){const h=10+((t*30+i*9)%16);R(g,56+(i-2)*4,36-h,2,h,'#bfe3f2')}R(g,53,22,6,2,'#fff')}}, // tia nước động
 board:{w:60,h:72,col:[26,6],sh:22,act:'open_leaderboard',lab:'Xem Top tuần',d(g){OL(g,6,60,6,11,'#6b4028');OL(g,48,60,6,11,'#6b4028');OL(g,2,4,56,58,'#8c5a3c');R(g,5,7,50,52,'#e9dcc3');R(g,5,7,50,10,'#a84a3e');g.font="bold 8px  'Segoe UI',Roboto,Arial,sans-serif";g.fillStyle='#fff4de';g.fillText('TOP TUẦN',9,15);
  ['#d9a93a','#bdb4a4','#b58059'].forEach((c,i)=>{R(g,9,22+i*12,6,6,c);R(g,19,24+i*12,30-i*5,3,'#8f877a')})}}, // bảng xếp hạng
 arch:{w:140,h:84,cols:o=>[[o.x-68,o.y-22,o.x-50,o.y],[o.x+50,o.y-22,o.x+68,o.y]],sh:0,d(g){OL(g,4,26,16,56,'#8c5a3c');OL(g,120,26,16,56,'#8c5a3c');for(let x=6;x<134;x+=8){const y=22-Math.sin((x-6)/128*Math.PI)*14|0;disc(g,x,y+8,7,'#467349');}
  for(let x=10;x<132;x+=14){const y=18-Math.sin((x-6)/128*Math.PI)*14|0;disc(g,x,y+8,2,['#f2b6c8','#fff3f0','#f5d86a'][x/14%3|0])}}}, // cổng vòm hoa
 shelf:{w:64,h:74,col:[30,12],sh:0,dyn:1,act:'open_books',lab:'Lấy sách trên kệ',d(g,o){
  const r=RNG((o.x|0)*7+(o.y|0)),tk=o.o.taken||0;
  // Nóc kệ chạm phào gỗ nổi + thân tủ gỗ sồi vân sáng/tối + chân đế
  OL(g,1,4,62,68,'#6e4128');OL(g,0,2,64,4,'#8f5938');R(g,1,3,62,1,'#b87c52');
  R(g,2,6,3,64,'#824e30');R(g,59,6,3,64,'#57321d');R(g,2,68,60,3,'#4d2b18');
  let bi=0;
  for(let j=0;j<3;j++){
   const sy=9+j*20;
   // Hộc kệ sâu có bóng đổ trần hộc
   R(g,5,sy,54,16,'#3b2114');R(g,5,sy,54,3,'#2a160c');
   let x=6;
   while(x<55){
    const w=3+(r()*3|0),h=10+(r()*6|0),cl=BK[r()*8|0];
    if(bi++>=tk){
     const by=sy+16-h;
     R(g,x,by,w,h,cl);
     R(g,x,by,1,h,'rgba(255,255,255,.22)'); // sáng cạnh trái gáy sách
     R(g,x+w-1,by,1,h,'rgba(0,0,0,.28)');   // bóng cạnh phải gáy sách
     if(h>=12){R(g,x+1,by+2,Math.max(1,w-2),1,'#f5d86a');R(g,x+1,by+h-3,Math.max(1,w-2),1,'#f5d86a')} // chữ/viền vàng gáy sách
    }
    x+=w+1;
   }
   // Thanh kệ gỗ dày có cạnh sáng
   R(g,4,sy+16,56,3,'#a66d46');R(g,4,sy+16,56,1,'#cc9366');R(g,4,sy+18,56,1,'#5c351f');
  }
  // Chậu cây mini & chồng sách nhỏ trang trí trên nóc kệ
  OL(g,6,0,6,3,'#a84a3e');disc(g,9,0,2,'#5a9954');
 }},

 /* 6 kiểu bàn mới cho Thư viện, Nhà sách & Trường học */
 desk_long:{w:92,h:44,col:[44,12],sh:36,lt:[0,-28,76,.55],d(g){
  // Mặt bàn đọc dài gỗ sồi có viền đồng + chân trụ 2 đầu
  OL(g,2,12,88,16,'#b88055');R(g,3,13,86,2,'#dba576');R(g,3,26,86,2,'#855233');
  OL(g,6,28,8,13,'#6b4028');OL(g,78,28,8,13,'#6b4028');R(g,14,29,64,4,'#7d4c2f');
  // 2 đèn bàn thư viện chụp xanh lá cổ điển + 2 quyển sách mở
  [22,68].forEach(lx=>{OL(g,lx-2,9,4,5,'#d9a93a');OL(g,lx-5,14,10,2,'#8c5a3c');OL(g,lx-6,4,12,6,'#2f8f5b');R(g,lx-4,5,8,2,'#6ee7b7')});
  OL(g,39,15,14,9,'#3d526b');R(g,40,16,5,7,'#f7f2e8');R(g,47,16,5,7,'#ebe3d3');R(g,46,16,1,7,'#8c5a3c');
 }},
 desk_round:{w:58,h:46,col:[22,12],sh:24,d(g){
  // Bàn tròn thảo luận nhóm mặt gỗ sáng + chân trụ trung tâm
  OL(g,24,28,10,13,'#6b4028');OL(g,18,39,22,4,'#5c3520');
  disc(g,29,21,25,OUT);disc(g,29,20,24,'#c99366');disc(g,29,19,21,'#deb083');
  R(g,12,26,34,2,'#8c5a3c');
  // Lọ bút & sách nhỏ ở tâm bàn
  OL(g,26,12,6,7,'#3d7391');R(g,27,9,1,4,'#f5d86a');R(g,30,10,1,3,'#e05850');
  OL(g,16,17,9,6,'#a84a3e');R(g,17,18,7,4,'#f4efe6');
 }},
 desk_carrel:{w:46,h:46,col:[20,12],sh:18,lt:[0,-28,56,.5],d(g){
  // Bàn tự học có vách ngăn 3 phía + dải đèn LED ấm + vở ghi
  OL(g,2,4,42,24,'#8c5a3c');R(g,4,6,38,20,'#a66d46');
  R(g,6,7,34,2,'#fff3b0'); // dải đèn LED ấm dưới kệ trên
  OL(g,4,18,38,12,'#cfa076');R(g,5,19,36,2,'#e8c298');
  OL(g,2,10,4,33,'#6b4028');OL(g,40,10,4,33,'#6b4028');R(g,6,30,34,4,'#7d4c2f');
  OL(g,15,20,14,8,'#f4efe6');R(g,17,22,9,1,'#7d756b');R(g,17,25,7,1,'#7d756b');R(g,31,21,2,6,'#2563eb');
 }},
 desk_school:{w:66,h:38,col:[30,10],sh:24,d(g){
  // Bàn đôi học sinh gỗ vàng nhạt + khung chân sắt xanh xám + 2 bộ vở
  OL(g,2,8,62,14,'#d9ad73');R(g,3,9,60,2,'#f0cb96');R(g,3,20,60,2,'#a67c46');
  OL(g,4,22,58,6,'#8c6239'); // hộc ngăn bàn
  OL(g,4,24,4,12,'#475569');OL(g,58,24,4,12,'#475569');R(g,8,31,50,2,'#64748b');
  // 2 bộ sách vở & hộp bút cho 2 học sinh ngồi cạnh nhau
  OL(g,9,10,12,8,'#2563eb');R(g,10,11,10,6,'#f8fafc');R(g,23,12,6,3,'#ef4444');
  OL(g,38,10,12,8,'#16a34a');R(g,39,11,10,6,'#f8fafc');R(g,52,12,6,3,'#f59e0b');
 }},
 desk_lab:{w:76,h:44,col:[34,12],sh:28,d(g){
  // Bàn thí nghiệm Lý-Hóa mặt đá đen + giá ống nghiệm + kính hiển vi
  OL(g,2,12,72,16,'#334155');R(g,3,13,70,2,'#64748b');R(g,3,26,70,2,'#1e293b');
  OL(g,4,28,6,14,'#94a3b8');OL(g,66,28,6,14,'#94a3b8');R(g,10,30,56,6,'#475569');
  // Giá ống nghiệm nhiều màu (xanh, hồng, vàng, xanh lá)
  OL(g,10,14,22,6,'#8c5a3c');
  [['#38bdf8',12],['#f472b6',17],['#fde047',22],['#4ade80',27]].forEach(([cl,x])=>{OL(g,x,5,3,12,'#e2e8f0');R(g,x,10,3,6,cl)});
  // Kính hiển vi mini bên phải
  OL(g,52,18,12,4,'#1e293b');OL(g,57,8,4,11,'#cbd5e1');OL(g,53,6,5,5,'#38bdf8');
 }},
 desk_bookshop:{w:70,h:44,col:[32,12],sh:26,act:'open_books',lab:'Chọn sách trên bàn trưng bày',d(g){
  // Bàn trưng bày sách nhiều tầng kiểu Nhà sách (có biển NEW/HOT & chồng sách màu)
  OL(g,2,14,66,24,'#8c5a3c');OL(g,0,10,70,16,'#c48e62');R(g,1,11,68,2,'#e3b488');
  R(g,6,28,58,8,'#6b4028');
  // 4 chồng sách trưng bày rực rỡ
  [[6,5,'#a84a3e','#f4efe6'],[20,6,'#3d7391','#f5d86a'],[35,5,'#5a8f58','#fff'],[50,6,'#7a5aa0','#f2b6c8']].forEach(([x,y,c1,c2])=>{
   OL(g,x,y+4,12,8,c1);OL(g,x+1,y,10,6,c2);R(g,x+2,y+2,8,1,c1);
  });
  // Biển nhỏ "HOT" màu đỏ vàng dựng trên bàn
  OL(g,28,1,14,7,'#dc2626');R(g,30,3,10,3,'#fef08a');
 }},
 desk:{w:54,h:42,col:[24,14],sh:22,lt:[-16,-26,64,.52],d(g){
  // Mặt bàn gỗ đánh bóng có cạnh vát + ngăn kéo 2 bên có tay nắm đồng
  OL(g,2,12,50,15,'#b88055');R(g,3,13,48,2,'#dba576');R(g,3,25,48,2,'#855233');
  OL(g,2,27,50,12,'#7d4c2f');
  OL(g,5,29,14,8,'#965f3d');R(g,10,32,4,2,'#f5d86a');
  OL(g,35,29,14,8,'#965f3d');R(g,40,32,4,2,'#f5d86a');
  R(g,21,28,12,11,'#4a2c1a'); // hộc để chân giữa bàn
  // Quyển sách mở + đèn học cổ điển sắc nét
  OL(g,34,4,13,9,'#a84a3e');R(g,35,5,5,7,'#f7f2e8');R(g,41,5,5,7,'#ebe3d3');R(g,40,5,1,7,'#8c5a3c');
  OL(g,9,8,3,6,'#4a4e5c');OL(g,6,14,9,2,'#3a3e4a');OL(g,5,3,11,6,'#f5c85c');R(g,7,4,7,2,'#fff3b0');
 }},
 chair:{w:24,h:32,col:[8,6],sh:10,seat:1,d(g){
  OL(g,5,2,14,12,'#8c5a3c');R(g,7,4,10,8,'#a86e48');R(g,9,4,2,8,'#6b4028');R(g,13,4,2,8,'#6b4028');
  OL(g,4,14,16,8,'#b84a40');R(g,5,15,14,2,'#df7568');R(g,5,20,14,2,'#873128');
  OL(g,5,22,3,8,'#6b4028');OL(g,16,22,3,8,'#6b4028');
 }},
 podium:{w:48,h:52,col:[20,10],sh:18,act:'teach_han',lab:'Giảng bài cho Hân',d(g){
  OL(g,6,18,36,32,'#7d4c2f');R(g,9,21,30,26,'#965f3d');OL(g,2,11,44,8,'#b88055');R(g,3,12,42,2,'#dba576');
  R(g,12,26,24,2,'#f5d86a');R(g,15,31,18,2,'#d9a93a');R(g,21,35,6,6,'#f5d86a');
  OL(g,10,3,28,9,'#f7f2e8');R(g,23,3,2,9,'#b8a894');R(g,13,5,8,1,'#7d756b');R(g,27,5,8,1,'#7d756b');R(g,13,8,7,1,'#7d756b');
 }},
 mirror:{w:44,h:76,col:[18,8],sh:16,act:'open_skin_studio',lab:'Soi gương (Xưởng Skin)',d(g){
  OL(g,2,2,40,70,'#c99628');R(g,3,3,38,68,'#f0c44d');R(g,5,5,34,64,'#a87a1e');
  R(g,6,6,32,62,'#a4d0e3');R(g,8,8,28,58,'#bce2f2');
  R(g,9,10,7,42,'#e8f8ff');R(g,18,10,2,28,'#ffffff');R(g,10,56,24,6,'rgba(255,255,255,.22)');
  OL(g,10,70,24,5,'#7d4c2f');R(g,18,0,8,3,'#ffe680');
 }},
 display:{w:54,h:54,col:[24,12],sh:20,dyn:1,act:'open_display',lab:'Mở tủ trưng bày',d(g,o){
  OL(g,2,5,50,47,'#5c3520');R(g,3,6,48,2,'#8c5738');
  R(g,5,9,44,36,o.o.open?'#261e36':'#a4d2e4');
  // Kệ nhung đỏ & viền vàng trong tủ
  R(g,6,26,42,3,'#a84a3e');R(g,6,28,42,1,'#f5d86a');
  R(g,6,41,42,4,'#7a312c');R(g,6,41,42,1,'#f5d86a');
  // Vật phẩm trưng bày sắc nét (vương miện, nước hoa, quạt, đá quý)
  OL(g,10,16,8,10,'#f5d86a');R(g,12,18,4,2,'#a84a3e');
  OL(g,24,15,6,11,'#f2829a');R(g,26,13,2,2,'#f5d86a');
  OL(g,37,16,8,10,'#7a5aa0');R(g,39,18,4,4,'#c8a8f0');
  OL(g,12,31,10,10,'#3d7391');R(g,14,33,6,2,'#bfe8ff');
  OL(g,30,30,12,11,'#d9a93a');R(g,33,33,6,4,'#fff4b8');
  if(o.o.open){
   OL(g,0,8,5,38,'#8fd0e8');R(g,1,10,2,34,'#dff8ff');
   OL(g,49,8,5,38,'#8fd0e8');R(g,51,10,2,34,'#dff8ff');
  }else{
   R(g,8,11,4,28,'rgba(255,255,255,.32)');R(g,14,11,2,20,'rgba(255,255,255,.22)');
   R(g,26,9,2,36,'#5c3520');R(g,23,26,2,4,'#f5d86a');R(g,29,26,2,4,'#f5d86a');
  }
 }},
 chand:{w:44,h:40,col:null,top:1,lt:[0,-8,100,.7],d(g){R(g,21,0,2,10,OUT);OL(g,6,10,32,6,'#d9a93a');for(let i=0;i<5;i++){OL(g,8+i*6,16,4,9,'#e9f4fa')}R(g,10,26,24,2,'#d9a93a')}},
 counter:{w:100,h:60,col:[48,22],sh:44,act:'open_menu',lab:'Xem Menu Café',d(g){
  OL(g,2,22,96,36,'#7d4c2f');OL(g,0,17,100,8,'#c48e62');R(g,1,18,98,2,'#e3b488');
  for(let i=6;i<94;i+=12){OL(g,i,29,9,23,'#633a22');R(g,i+1,30,7,2,'#8c5738')}
  // Máy pha espresso inox sáng bóng + tủ kính bánh ngọt nhiều tầng
  OL(g,8,2,24,16,'#8d96a6');R(g,9,3,22,3,'#c4cddb');R(g,12,7,7,6,'#a84a3e');R(g,23,11,5,7,'#f7f2e8');
  OL(g,48,3,46,15,'#8cc4dc');R(g,50,5,42,11,'#c4eaf7');R(g,50,10,42,1,'#7d4c2f');
  R(g,54,11,8,5,'#f2a2b8');R(g,66,11,8,5,'#f7f2e8');R(g,78,11,8,5,'#dfa268');
  R(g,56,6,6,4,'#ffe26a');R(g,72,6,8,4,'#c97a4a');
 }},
 table:{w:52,h:38,col:[22,10],sh:22,d(g){
  OL(g,4,8,44,20,'#b88055');R(g,5,9,42,2,'#dba576');R(g,5,26,42,2,'#855233');
  OL(g,21,28,10,8,'#6b4028');R(g,23,28,3,7,'#8c5738');
  OL(g,22,2,8,7,'#f7f2e8');R(g,25,0,2,3,'#f5d86a');
 }},
 lantern:{w:20,h:44,col:[6,6],sh:8,lt:[0,-30,64,.6],d(g){OL(g,4,36,12,7,'#8f877a');OL(g,7,22,6,14,'#8f877a');OL(g,3,8,14,14,'#bdb4a4');R(g,6,11,8,8,'#ffe6a0');OL(g,2,3,16,5,'#8f877a')}}, // đèn lồng đá
 plant:{w:28,h:46,col:[8,6],sh:11,d(g){OL(g,8,32,12,13,'#a84a3e');R(g,8,32,12,2,'#87372e');const C=[[14,24,8],[7,18,6],[21,18,6],[14,10,7]];C.forEach(([x,y,r])=>disc(g,x,y,r+1,OUT));C.forEach(([x,y,r])=>disc(g,x,y,r,'#467349'));disc(g,12,8,3,'#78ad65');disc(g,6,16,2,'#78ad65');disc(g,20,16,2,'#78ad65')}}, // cây cảnh trong nhà
 paint:{w:38,h:34,col:null,d(g){OL(g,2,2,34,28,'#d9a93a');R(g,5,5,28,22,'#7aa6c2');R(g,5,17,28,10,'#5a8f58');R(g,5,21,28,6,'#467349');disc(g,26,11,3,'#f5d86a');R(g,9,13,8,4,'#e9f4fa')}}, // tranh phong cảnh treo tường
 clock:{w:28,h:66,col:null,d(g){OL(g,3,2,22,62,'#6b4028');disc(g,14,16,8,OUT);disc(g,14,16,7,'#f4efe6');R(g,14,10,1,7,OUT);R(g,14,16,5,1,OUT);R(g,8,30,12,26,'#4a2c1c');R(g,13,34,2,14,'#d9a93a');disc(g,14,50,3,'#d9a93a')}}, // đồng hồ quả lắc
 sofa:{w:68,h:38,col:[30,10],sh:28,seat:1,d(g,o){
  const c=o.o.c||'#a84a3e';
  OL(g,4,2,60,16,c);R(g,6,4,56,2,'rgba(255,255,255,.24)');
  R(g,24,4,1,12,'rgba(0,0,0,.22)');R(g,43,4,1,12,'rgba(0,0,0,.22)'); // chia 3 múi tựa lưng
  [14,34,53].forEach(x=>R(g,x,9,2,2,'rgba(0,0,0,.25)')); // nút đệm sofa
  OL(g,2,15,64,15,c);R(g,6,16,56,2,'rgba(255,255,255,.2)');R(g,24,16,1,13,'rgba(0,0,0,.22)');R(g,43,16,1,13,'rgba(0,0,0,.22)');
  OL(g,0,8,9,23,c);R(g,1,9,7,2,'rgba(255,255,255,.25)');R(g,0,26,9,5,'rgba(0,0,0,.2)');
  OL(g,59,8,9,23,c);R(g,60,9,7,2,'rgba(255,255,255,.25)');R(g,59,26,9,5,'rgba(0,0,0,.2)');
  OL(g,4,30,5,6,'#5c3520');OL(g,59,30,5,6,'#5c3520');
 }},
 stool:{w:20,h:26,col:[7,5],sh:9,seat:1,d(g){OL(g,3,6,14,7,'#b58059');OL(g,5,13,3,11,'#6b4028');OL(g,12,13,3,11,'#6b4028')}}, // ghế đẩu
 rack:{w:44,h:60,col:[18,8],sh:16,d(g){OL(g,3,6,38,3,'#d9a93a');OL(g,4,8,3,50,'#6b4028');OL(g,37,8,3,50,'#6b4028');['#a84a3e','#7a5aa0','#3d526b','#f2b6c8','#d9a93a','#5a8f58'].forEach((c,i)=>{R(g,8+i*5,10,4,26,c);R(g,8+i*5,10,4,2,OUT)})}}, // giá treo đồ thời trang
 mann:{w:26,h:64,col:[8,6],sh:10,d(g,o){const c=o.o.c||'#7a5aa0';OL(g,6,58,14,5,'#6b4028');R(g,12,40,2,18,'#8f877a');OL(g,5,22,16,22,c);R(g,5,28,16,2,'#d9a93a');OL(g,3,38,20,8,c);OL(g,9,6,8,10,'#e8e0d4');R(g,12,16,2,6,'#e8e0d4')}}, // ma-nơ-canh
 globe:{w:28,h:38,col:[8,6],sh:11,d(g){OL(g,10,30,8,7,'#6b4028');disc(g,14,15,11,OUT);disc(g,14,15,10,'#3d7391');R(g,8,9,7,6,'#5a8f58');R(g,17,15,6,6,'#5a8f58');R(g,3,15,22,1,'#d9a93a')}}, // quả địa cầu
 cart:{w:36,h:34,col:[14,6],sh:14,d(g){OL(g,2,14,32,14,'#8c5a3c');R(g,4,16,28,2,'#b58059');[0,1,2,3,4,5].forEach(i=>R(g,5+i*5,6+(i%2)*2,4,8-(i%2)*2,BK[i]));disc(g,7,31,2,OUT);disc(g,29,31,2,OUT)}}, // xe đẩy sách
 crate:{w:28,h:28,col:[12,7],sh:12,d(g){OL(g,2,6,24,20,'#b58059');R(g,2,14,24,2,'#8c5a3c');R(g,4,8,2,16,'#8c5a3c');R(g,22,8,2,16,'#8c5a3c');R(g,10,3,8,4,'#f4efe6')}}, // thùng gỗ
 stack:{w:26,h:22,col:[10,6],sh:10,d(g){OL(g,3,13,20,7,'#3d526b');OL(g,5,7,17,7,'#a84a3e');OL(g,4,2,15,6,'#d9a93a');R(g,5,15,16,1,'#f4efe6')}}, // chồng sách trên sàn
 vase:{w:20,h:38,col:[6,5],sh:8,d(g){OL(g,4,16,12,18,'#3d526b');R(g,4,22,12,2,'#f4efe6');OL(g,7,10,6,7,'#3d526b');R(g,9,6,2,5,'#467349');disc(g,10,5,3,'#f2b6c8');disc(g,6,8,2,'#f5d86a');disc(g,14,8,2,'#fff3f0')}}, // bình hoa sứ
 barrel:{w:28,h:30,col:[11,7],sh:12,d(g){OL(g,3,4,22,24,'#8c5a3c');R(g,3,9,22,2,'#6b4028');R(g,3,20,22,2,'#6b4028');R(g,5,4,18,3,'#b58059')}}, // thùng gỗ tròn
 para:{w:64,h:44,col:null,top:1,d(g){R(g,31,18,2,26,'#8c5a3c');OL(g,6,10,52,10,'#a84a3e');OL(g,14,4,36,8,'#a84a3e');[14,30,46].forEach(x=>R(g,x,10,8,10,'#f4efe6'));R(g,22,4,8,8,'#f4efe6');R(g,38,4,8,8,'#f4efe6')}}, // ô dù sân café
};
const bld=(g,o)=>{const W=o.o.w*T,c1=o.o.roof,c2=o.o.r2,gd=o.o.gold,wall=o.o.wall;o.wins=[]; // vẽ tòa nhà mặt tiền + mái
 OL(g,6,100,W-12,124,wall);R(g,6,204,W-12,20,'#bdb4a4');for(let x=10;x<W-12;x+=16)R(g,x,204,1,20,'#8f877a');R(g,6,100,5,124,'#8c5a3c');R(g,W-11,100,5,124,'#8c5a3c');R(g,6,196,W-12,3,'#8c5a3c'); // tường + chân đá + cột gỗ
 const cx=W*.7|0;OL(g,cx,2,16,60,'#87372e');R(g,cx-2,0,20,4,'#8f877a'); // ống khói
 const N=9;for(let r=0;r<=N;r++){const ins=Math.max(2,((N-r)*W*.045)|0);OL(g,ins,14+r*9,W-ins*2,9,c1)} // viền bậc thang mái
 for(let r=0;r<=N;r++){const ins=Math.max(2,((N-r)*W*.045)|0),y=14+r*9;R(g,ins,y,W-ins*2,9,c1);R(g,ins,y+7,W-ins*2,2,c2);for(let x=ins+(r%2)*6;x<W-ins;x+=12)R(g,x,y,1,7,c2);if(gd)R(g,ins,y+8,W-ins*2,1,'#d9a93a')} // lớp ngói + diềm vàng
 R(g,4,103,W-8,3,gd?'#d9a93a':c2);R(g,8,107,W-16,5,'rgba(20,15,35,.28)'); // diềm mái + bóng đổ lên tường
 OL(g,W/2-10,48,20,22,c2);R(g,W/2-7,51,14,16,'#7aa6c2');R(g,W/2-1,51,2,16,c2);o.wins.push([W/2-7,51,14,16]); // cửa sổ áp mái
 [16,54,W-44,W-82].forEach(x=>{OL(g,x,130,28,34,'#8c5a3c');R(g,x+3,133,22,28,'#7aa6c2');R(g,x+13,133,2,28,'#8c5a3c');R(g,x+3,146,22,2,'#8c5a3c');R(g,x+5,135,5,9,'#bcd7e6');OL(g,x-2,164,32,7,'#6b4028'); // cửa sổ kính + bậu
  for(let i=0;i<5;i++)disc(g,x+3+i*5,162,2,['#f2b6c8','#f5d86a','#a84a3e','#fff3f0','#f2b6c8'][i]);o.wins.push([x+3,133,22,28])}); // hoa bậu cửa
 OL(g,W/2-16,172,32,52,'#6b4028');R(g,W/2-12,176,10,20,'#8c5a3c');R(g,W/2+2,176,10,20,'#8c5a3c');R(g,W/2-12,200,10,18,'#8c5a3c');R(g,W/2+2,200,10,18,'#8c5a3c');R(g,W/2+9,200,2,3,'#f5d86a');OL(g,W/2-23,217,46,7,'#bdb4a4'); // cửa + bậc thềm đá
 const bx=W/2+22,by=134;R(g,W/2+16,132,8,2,OUT);OL(g,bx,by,28,30,'#f1e3c0'); // bảng hiệu treo
 if(o.o.sign=='book'){OL(g,bx+5,by+8,18,14,'#3d526b');R(g,bx+13,by+8,2,14,'#f1e3c0');R(g,bx+7,by+11,5,2,'#f1e3c0');R(g,bx+16,by+11,5,2,'#f1e3c0')} // quyển sách
 if(o.o.sign=='crown'){R(g,bx+6,by+14,16,8,'#d9a93a');R(g,bx+6,by+9,3,6,'#d9a93a');R(g,bx+12,by+7,4,8,'#d9a93a');R(g,bx+19,by+9,3,6,'#d9a93a');R(g,bx+9,by+17,2,2,'#a84a3e');R(g,bx+17,by+17,2,2,'#a84a3e')} // vương miện vàng
 if(o.o.sign=='cup'){OL(g,bx+6,by+12,13,11,'#f4efe6');R(g,bx+19,by+14,4,5,'#f4efe6');R(g,bx+7,by+13,11,2,'#6b4028');R(g,bx+9,by+5,1,5,'#bdb4a4');R(g,bx+14,by+4,1,6,'#bdb4a4')} // ly cà phê
};
KIND.bld={w:0,h:224,sh:0,d:bld,cols:o=>{const W=o.o.w*T;return[[o.x-W/2+4,o.y-112,o.x-14,o.y-4],[o.x+14,o.y-112,o.x+W/2-4,o.y-4]]}}; // 2 khối va chạm cao ~85% tường (o.y-112 → o.y-4), chừa lối cửa 28px (±14)