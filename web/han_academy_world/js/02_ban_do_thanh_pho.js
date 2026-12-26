'use strict';
/* ===== MAPS: dữ liệu JSON gọn (nạp rời khi chuyển khu) ===== */
const RK=['Dân thường','Học viên','Công dân ưu tú','Đại sứ'];
/* ===== ĐỒ PHỐ (Đợt B): đèn giao thông, trụ cứu hỏa, thùng rác, bồn cây, biển tên, máy bán nước, dù che ===== */
Object.assign(KIND,{
 tlight:{w:20,h:56,col:[3,4],sh:6,dyn:1,d(g,o,t){const st=GEO.TL.state(t,o.o.ax).st; // chu kỳ 27s: xanh 14s, vàng 3s, đỏ 10s (xem GEO.TL); hai trục lệch pha nửa chu kỳ
  OL(g,8,18,4,37,'#5b4a52');OL(g,3,2,14,22,'#2b2e36'); // cột + hộp đèn
  [['#e8503a',2],['#f2c76a',1],['#4fbf6a',0]].forEach(([cl,k],i)=>{const on=st==k;disc(g,10,7+i*6,2,on?cl:'#4a4552');if(on&&LIGHTING.eff()!='day'){g.globalAlpha=.22;disc(g,10,7+i*6,8,cl);g.globalAlpha=1}})}}, // hắt sáng nhẹ ban đêm
 hydrant:{w:16,h:22,col:[5,4],sh:7,d(g){OL(g,4,8,8,13,'#c0504a');OL(g,3,5,10,4,'#a84a3e');R(g,1,12,3,3,'#a84a3e');R(g,12,12,3,3,'#a84a3e');R(g,6,10,2,7,'#e07a70');R(g,5,1,6,3,'#a84a3e')}}, // trụ cứu hỏa đỏ
 trash:{w:28,h:26,col:[12,6],sh:12,d(g){OL(g,2,6,11,19,'#3d7391');OL(g,15,6,11,19,'#4f8f54');R(g,1,4,13,3,'#2f5a73');R(g,14,4,13,3,'#2f6a3a');R(g,6,12,3,3,'#e6edf5');R(g,19,12,3,3,'#e6edf5')}}, // thùng rác phân loại xanh dương / xanh lá
 planter:{w:36,h:30,col:[14,8],sh:14,d(g){OL(g,2,14,32,15,'#bdb4a4');R(g,2,14,32,3,'#d9d2c5');R(g,2,26,32,2,'#8f877a');[[10,12,7],[18,9,8],[27,12,7]].forEach(([x,y,r])=>disc(g,x,y,r+1,OUT));[[10,12,7],[18,9,8],[27,12,7]].forEach(([x,y,r])=>disc(g,x,y,r,'#467349'));disc(g,16,6,3,'#78ad65');R(g,8,9,2,2,'#f2b6c8');R(g,25,10,2,2,'#f5d86a')}}, // bồn cây vuông viền đá
 sign:{w:28,h:52,col:[3,4],sh:6,d(g,o){OL(g,13,10,3,41,'#5b4a52');OL(g,1,3,26,9,'#3d7391');R(g,2,4,24,1,'#e6edf5');g.font="bold 6px  'Segoe UI',Roboto,Arial,sans-serif";g.textAlign='center';g.fillStyle='#fff4de';g.fillText(o.o.t||'Phố',14,10)}}, // biển tên đường
 vend:{w:28,h:52,col:[12,6],sh:12,act:'open_menu',lab:'Mua nước lon / trà sữa',lt:[0,-26,42,.45],d(g){OL(g,2,2,24,49,'#3d526b');R(g,2,2,24,3,'#f2c76a');R(g,5,7,18,24,'#1d1a24');for(let r=0;r<3;r++)for(let c=0;c<3;c++)R(g,6+c*6,9+r*7,4,5,['#a84a3e','#d9a93a','#5a8f58','#7a5aa0','#f2b6c8','#4f8fb0'][(r*3+c)%6]);R(g,6,35,16,6,'#2b2030');R(g,21,35,3,6,'#f5d86a');R(g,6,44,16,3,'#5d7a99')}}, // máy bán nước: [E] mở menu
 umb:{w:72,h:84,top:1,d(g){for(let y=0;y<16;y++){const w=24+Math.round(y*2.8),x0=36-(w>>1);for(let x=0;x<w;x+=6)R(g,x0+x,y+2,Math.min(6,w-x),1,(x/6|0)%2?'#f4efe6':'#a84a3e')}R(g,12,18,48,1,OUT);R(g,35,19,2,44,'#8c5a3c')}}, // dù che quán café (vẽ trên cùng)
 bus:{w:80,h:64,col:[34,6],sh:30,d(g){OL(g,4,8,72,8,'#3d7391');R(g,4,8,72,2,'#5d93b0');OL(g,6,16,4,46,'#5b4a52');OL(g,70,16,4,46,'#5b4a52');OL(g,10,18,60,22,'#cfe6ee');R(g,12,20,56,2,'#e6f4f8');OL(g,14,44,52,6,'#8c5a3c');OL(g,14,50,4,10,'#6b4028');OL(g,62,50,4,10,'#6b4028');OL(g,30,0,20,8,'#f4efe6');g.font="bold 6px  'Segoe UI',Roboto,Arial,sans-serif";g.textAlign='center';g.fillStyle=OUT;g.fillText('BUS',40,6)}} // trạm chờ xe buýt có mái che
});
const MAPS={
 plaza:{n:'Quảng trường & Phố Học viện',w:38,h:28,out:1,sp:[19,21],rk:RK,base:'g',
  fill:[['p',2,9,34,2],['p',6,11,26,9],['p',17,20,4,6]],
  obj:[['bld',7,8,{w:9,roof:'#a84a3e',r2:'#87372e',wall:'#e9dcc3',sign:'book',to:['lib',15,19.5],nm:'Thư viện & Nhà sách'}],
   ['bld',18,8,{w:9,roof:'#4a3f6b',r2:'#352c52',wall:'#ddd3e6',sign:'crown',gold:1,to:['lux',12,16.3],nm:'Đại lộ Luxury'}],
   ['bld',29,8,{w:9,roof:'#3d526b',r2:'#2f4157',wall:'#e0c39a',sign:'cup',to:['cafe',13,18],nm:'Quán Café'}],
   ['fountain',18.5,15],['board',26,13],['bench',11,14],['bench',11,17],['bench',26,17],['bench',14,10],
   ['lamp',8,10],['lamp',30,10],['lamp',8,19],['lamp',30,19],['lamp',16,12],['lamp',21,12],['lamp',12,8],['lamp',23,8],
   ['pot',5,9],['pot',10,9],['pot',16,9],['pot',21,9],['pot',27,9],['pot',32,9],['mailbox',13,8],['bush',24,8],['fence',12,5],['fence',13,5],['fence',23,5],['fence',24,5],
   ['table',7,15],['table',30,15],['arch',18.5,25],['frow',0,25,{n:17}],['frow',21,25,{n:17}],['bench',15,20],['bench',22,20],['bush',15,22],['bush',22,22],['lamp',16,23],['lamp',21,23],['bush',1,9],['bush',36,9],['bench',4,12],['bench',33,12],['lamp',4,10],['lamp',34,10],['pot',3,19],['pot',34,19],['bush',6,20],['bush',31,20],['pot',16,16],['pot',21,16],['bush',2,22],['bush',36,24],['barrel',35,10],['crate',2,10],
   ['tree',1,5],['tree',1,12],['tree',1,18],['tree',35,6],['tree',35,13],['tree',35,19],['tree',4,22],['tree',33,22],['tree',12,22],['tree',25,22],['tree',8,3],['tree',29,3],['bush',3,15],['bush',34,16],['bush',14,22],['bush',23,22]],
  door:[[17,25,4,1,'park',15,2.2,'Công viên Đom đóm']],
  npc:[{n:'Lễ tân Mai',x:16,y:15,say:['Chào mừng đến Hân Academy! ✨','Bảng Top tuần ở giữa quảng trường đó nha.'],hair:'#6b4028',shirt:'#a84a3e',pants:'#3d526b'},
   {n:'Minh',x:9,y:13,w:1,say:['Hôm nay ôn thi nè!'],hair:'#2b2030',shirt:'#3d526b',pants:'#5b4a52'},{n:'Lan',x:27,y:15,w:1,say:['Café ở kia thơm lắm~'],hair:'#a84a3e',shirt:'#f2b6c8',pants:'#3d526b'},
   {n:'Khoa',x:20,y:19,w:1,say:['Tan trường rồi, đi dạo thôi.'],hair:'#8c5a3c',shirt:'#5a8f58',pants:'#2f4157'},{n:'Vy',x:14,y:18,w:1,say:['Đom đóm ngoài công viên đẹp lắm!'],hair:'#d9a93a',shirt:'#7a5aa0',pants:'#5b4a52'}]},
 lib:{n:'Thư viện Tri thức & Nhà sách',w:30,h:22,sp:[15,19.5],rk:['Tập sự','Trợ giảng','Gia sư','Giảng sư'],base:'h',
  fill:[['w',1,3,28,18],['c',12,6,6,14],['u',13,20,4,2],['n',2,8,9,11],['n',19,8,9,11]],
  obj:[
   // Dãy kệ sách lớn dọc tường Bắc
   ['shelf',3,3],['shelf',6,3],['shelf',9,3],['shelf',12,3],['shelf',18,3],['shelf',21,3],['shelf',24,3],['shelf',27,3],
   ['clock',15,2],['paint',13,2],['paint',17,2],
   // Bục giảng Hân AI & 2 Bàn trưng bày Nhà sách ngay lối chính
   ['podium',15,7.2],['lantern',11.8,6.6],['lantern',18.2,6.6],
   ['desk_bookshop',9.2,7.2],['desk_bookshop',20.8,7.2],
   // Cánh trái: 3 Bàn tự học vách ngăn (carrel) + 1 Bàn đọc dài + 1 Bàn tròn thảo luận
   ['desk_carrel',3.0,9.5],['chair',3.0,10.7],
   ['desk_carrel',3.0,13.5],['chair',3.0,14.7],
   ['desk_carrel',3.0,17.2],['chair',3.0,18.4],
   ['desk_long',7.8,11.2],['chair',6.6,12.4],['chair',9.0,12.4],['chair',6.6,9.8],['chair',9.0,9.8],
   ['desk_round',7.8,16.5],['chair',6.3,17.0],['chair',9.3,17.0],['chair',7.8,18.0],
   // Cánh phải: 1 Bàn đọc dài + 2 Bàn học gỗ truyền thống + 1 Bàn tròn nhóm + góc sofa đọc sách
   ['desk_long',22.2,11.2],['chair',21.0,12.4],['chair',23.4,12.4],['chair',21.0,9.8],['chair',23.4,9.8],
   ['desk',26.8,10.5],['chair',26.8,11.7],
   ['desk',26.8,14.5],['chair',26.8,15.7],
   ['desk_round',22.2,16.5],['chair',20.7,17.0],['chair',23.7,17.0],['chair',22.2,18.0],
   ['sofa',10.2,19.4],['sofa',19.8,19.4,{c:'#3d526b'}],
   ['globe',11.8,12.0],['globe',18.2,12.0],['cart',2.0,6.2],['cart',28.0,6.2],
   ['plant',1.5,19.5],['plant',28.5,19.5],['vase',1.5,12.5],['vase',28.5,12.5]
  ],
  door:[[13,20.4,4,1.6,'city',23.0,28.0,'Ra phố Học thuật']],
  npc:[
   {n:'Hân AI',x:16.5,y:8.8,say:['Cậu muốn giảng bài gì cho Hân nào? 📚','Hôm nay thư viện có thêm bàn dài, bàn tròn, bàn vách ngăn và bàn trưng bày Nhà sách luôn!'],hair:'#2b2030',shirt:'#7a5aa0',pants:'#f4efe6'},
   {n:'Thủ thư',x:24.0,y:6.2,say:['Xin giữ trật tự nhé.','Sách trên kệ và bàn trưng bày đều bấm [E] lấy xuống đọc được đấy!'],hair:'#bdb4a4',shirt:'#3d526b',pants:'#2f4157'}
  ]},
 lux:{n:'Đại lộ Luxury',w:24,h:18,sp:[12,16.3],rk:['Tân binh','Tín đồ','Nhà thiết kế','Nghệ nhân'],base:'h',
  fill:[['m',1,3,22,14],['y',10,3,4,14],['e',9,3,1,14],['e',14,3,1,14],['u',10,16,4,2],['n',2,7,6,7],['b',16,7,6,7]],
  obj:[
   ['mirror',4.5,3.2],['mirror',18.5,3.2],['paint',11.5,2],['clock',7.5,2],['clock',15.5,2],
   ['lantern',8.2,4.6],['lantern',14.8,4.6],
   ['display',2.5,7.5],['display',2.5,11.5],['display',20.5,7.5],['display',20.5,11.5],
   ['rack',6,5.5],['rack',17,5.5],
   ['sofa',5.5,10,{c:'#7a5aa0'}],['sofa',17.5,10,{c:'#7a5aa0'}],
   ['mann',8,7],['mann',15,7,{c:'#3d526b'}],['mann',8,13,{c:'#a84a3e'}],['mann',15,13,{c:'#d9a93a'}],
   ['plant',1.5,15.5],['plant',21.5,15.5],['vase',6.5,15.5],['vase',16.5,15.5]
  ],
  door:[[11,17,2,1,'city',32.0,28.0,'Ra Đại lộ Ven Sông']],
  npc:[{n:'Chủ tiệm Luxury',x:12,y:5,say:['Mời bước lên Catwalk, tỏa sáng nào! 👑','Bấm [E] mở tủ trưng bày hoặc soi gương Xưởng Skin nhé!'],hair:'#d9a93a',shirt:'#4a3f6b',pants:'#2b2030'}]},
 cafe:{n:'Quán Café',w:26,h:20,sp:[13,18],rk:['Khách quen','Phụ bếp','Pha chế','Chủ tiệm'],base:'h',
  fill:[['w',1,3,15,16],['o',16,3,9,16],['u',11,18,4,2],['n',2,9,12,7]],str:[[2,3.6,15,3.6],[17,3.6,24,3.6]],
  obj:[
   ['counter',5.5,5],['espresso_bar',10.0,5.0],['stool',4,6.4],['stool',5.5,6.4],['stool',7,6.4],['shelf',13.5,3.2],['paint',9.5,2],
   ['table',4.5,10.5],['chair',3.2,11.2],['chair',5.8,11.2],
   ['table',10.5,10.5],['chair',9.2,11.2],['chair',11.8,11.2],
   ['table',4.5,15],['chair',3.2,15.7],['chair',5.8,15.7],
   ['sofa',10.5,15.2,{c:'#8c5a3c'}],
   ['table',19.5,7.5],['chair',18.2,8.2],['chair',20.8,8.2],['para',19.5,6.8],
   ['table',19.5,13],['chair',18.2,13.7],['chair',20.8,13.7],['para',19.5,12.3],
   ['lamp',16.5,4.2],['lamp',23.8,4.2],['lamp',16.5,15.5],['lamp',23.8,15.5],
   ['plant',1.5,5.5],['plant',1.5,17.2],['plant',14.8,17.2],['bush',24,9],['bush',24,17]
  ],
  door:[[11,18.4,4,1.6,'city',26.5,61.8,'Ra Phố Café & Showroom']],
  npc:[{n:'Quản lý quán',x:9,y:5.2,say:['Một ly latte nhé? ☕','Bấm [E] vào quầy để chọn món, hoặc ra sân ngoài trời ngồi chill!'],hair:'#6b4028',shirt:'#f4efe6',pants:'#8c5a3c'}]},
 park:{n:'Công viên Đom đóm',w:30,h:22,sp:[15,2],rk:null,base:'g',vip:1,
  fill:[['p',13,0,4,22],['p',2,18,26,2],['q',17,5,9,8],['w',17,8,9,2],['p',26,8,3,2]],
  obj:[['frow',0,0,{n:0}],['lantern',12,4],['lantern',17,4],['lantern',12,16],['lantern',17,16],['lantern',24,9],['bench',11,9],['bench',11,13],['bench',20,14],['bench',5,19],
   ['tree',1,2],['tree',4,6],['tree',1,11],['tree',6,14],['tree',3,19],['tree',27,2],['tree',28,13],['tree',24,16],['tree',22,3],['tree',9,2],['tree',9,19],['tree',26,19],['bush',7,9],['bush',23,18],['bush',20,2],['pot',14,2],['pot',15,2],['table',9,10],['bush',8,12],['bush',22,15],['bush',19,17],['pot',11,5],['pot',18,3],['bush',3,8],['bush',27,6],['bench',16,18],['lantern',24,13],['bush',9,16],['pot',12,10],['pot',17,10],['bush',5,3],['bush',25,19]],
  door:[[13,0,4,1,'city',61.5,65.5,'Ra Đảo Đom đóm']],
  npc:[{n:'Khách quý',x:8,y:11,w:1,say:['Đêm xuống đom đóm bay đầy trời luôn.'],hair:'#2b2030',shirt:'#5a8f58',pants:'#3d526b'}]}};
/* ===== THÀNH PHỐ VEN SÔNG – VEN BIỂN 120×96 (BEZIER + OFFSCREENCANVAS MASK + CHUNK 16×16) ===== */
/* Đồ mới cho thành phố ven biển: Cây dừa biển (palm) & Biệt thự hàng xóm ven biển (nvilla) */
Object.assign(KIND,{
  palm:{w:64,h:88,col:[5,6],sh:20,sway:1,d(g){
    // Thân dừa uốn cong có đốt thân rõ nét & ánh nắng cạnh trái
    OL(g,26,80,11,5,'#6b452c');
    for(let i=0;i<15;i++){
      const x=29+Math.sin(i*.26)*4.5,y=78-i*4;
      OL(g,x,y,6,4,i%2?'#996644':'#7d5034');
      R(g,x+1,y,2,3,'#b8825a');R(g,x+4,y+1,2,3,'#5c3924');
    }
    // 8 tàu lá dừa cong vươn rộng nhiều tầng sáng-tối
    const frond=(ax,ay,dx,dy,col1,col2)=>{
      for(let s=0;s<=10;s++){
        const u=s/10,fx=ax+dx*u,fy=ay+dy*u+u*u*7;
        OL(g,fx-2,fy-1,5,3,col1);R(g,fx-1,fy-1,3,1,col2);
      }
    };
    frond(33,22,-24,-4,'#2d5936','#5a9954');frond(33,22,24,-4,'#2d5936','#5a9954');
    frond(33,20,-20,-13,'#3e7545','#7ec068');frond(33,20,20,-13,'#3e7545','#7ec068');
    frond(33,21,-18,8,'#37693e','#6ab05a');frond(33,21,18,8,'#37693e','#6ab05a');
    frond(33,19,-8,-15,'#4c8c4e','#9cd678');frond(33,19,8,-15,'#4c8c4e','#9cd678');
    // Buồng dừa trĩu quả
    disc(g,31,24,3,OUT);disc(g,31,24,2,'#6b4028');
    disc(g,35,25,3,OUT);disc(g,35,25,2,'#825030');
    disc(g,33,27,2,'#59341e');
  }},
  nvilla:{w:160,h:158,sh:0,act:'knock_nvilla',lab:'Gõ cửa Nhà cư dân (trang trí)',
    cols:o=>[[o.x-72,o.y-52,o.x+72,o.y+2]], // đáy va chạm xuống tới o.y+2 để không lọt ra sau mặt tiền
    d(g,o){
    const r1=o.o.r1||'#3d7391',r2=o.o.r2||'#29526b',w1=o.o.w1||'#f4efe6';
    // Tường tầng 1 + chân đá ốp gạch + trụ góc + bóng đổ mái hiên
    OL(g,10,68,140,84,w1);
    R(g,10,136,140,16,'#cfc4b0');
    for(let x=14;x<146;x+=14){R(g,x,136,1,16,'#b3a792');R(g,x+2,138,10,5,'#ded4c2')}
    R(g,10,68,6,84,'#e4dac8');R(g,144,68,6,84,'#d2c6b2'); // cột trụ góc
    R(g,10,68,140,7,'rgba(24,18,38,.22)'); // bóng đổ mái hiên tầng 1
    // Mái hiện đại tầng 1 có ngói sọc & diềm sáng
    OL(g,4,52,152,17,r1);R(g,4,65,152,4,r2);R(g,5,53,150,2,'rgba(255,255,255,.22)');
    for(let x=12;x<150;x+=12)R(g,x,54,1,11,r2);
    // Tầng 2 + mái tầng 2 + lam gỗ trang trí
    OL(g,22,22,116,32,w1);R(g,22,22,116,5,'rgba(24,18,38,.2)');
    OL(g,16,10,128,14,r1);R(g,16,21,128,3,r2);R(g,17,11,126,2,'rgba(255,255,255,.25)');
    for(let x=22;x<140;x+=12)R(g,x,12,1,9,r2);
    // Cửa kính lớn hướng biển có khung chia ô + rèm cửa + phản quang chéo 3 lớp
    [[24,80,34,26],[102,80,34,26],[34,30,34,18],[92,30,34,18]].forEach(([x,y,w,h])=>{
      OL(g,x,y,w,h,'#425b6e');
      R(g,x+2,y+2,w-4,h-4,'#7cb6cf');
      R(g,x+2,y+2,6,h-4,'rgba(255,244,222,.35)'); // rèm nhẹ bên trái
      R(g,x+8,y+3,5,h-6,'#bfeaf8');R(g,x+15,y+3,2,h-6,'#e8fbff'); // phản quang chéo
      R(g,x+(w>>1),y+2,2,h-4,'#425b6e');R(g,x+2,y+(h>>1),w-4,1,'#425b6e'); // đố kính
      OL(g,x-1,y+h,w+2,3,'#8c5a3c'); // bậu cửa sổ
      // Chậu hoa nhỏ trên bậu cửa
      for(let i=2;i<w-2;i+=6){R(g,x+i,y+h-2,4,2,'#467349');R(g,x+i+1,y+h-3,2,2,i%12?'#ffd0dc':'#ffe26a')}
    });
    // Cửa chính gỗ sang trọng + bậc thềm đá + 2 đèn tường hiên
    OL(g,66,108,28,44,'#5c3520');R(g,69,111,10,18,'#7d4c30');R(g,81,111,10,18,'#7d4c30');
    R(g,69,132,10,17,'#7d4c30');R(g,81,132,10,17,'#7d4c30');R(g,86,129,2,4,'#f5d86a');
    OL(g,61,150,38,5,'#d4cdc0'); // bậc tam cấp
    OL(g,58,116,4,6,'#f2c76a');R(g,59,117,2,4,'#fff8c4'); // đèn hiên trái
    OL(g,98,116,4,6,'#f2c76a');R(g,99,117,2,4,'#fff8c4'); // đèn hiên phải
    // Lan can ban công kính + tay vịn vàng
    R(g,24,46,112,6,'rgba(170,224,242,.38)');
    OL(g,24,46,112,2,'#d9a93a');
    for(let x=26;x<=134;x+=12)R(g,x,48,2,5,'#b88a28');
    if(o.o.num){OL(g,64,93,32,11,'#1d4ed8');R(g,65,94,30,9,'#2563eb');g.font="bold 8px  'Segoe UI',Roboto,Arial,sans-serif";g.textAlign='center';g.fillStyle='#fff';g.fillText('Số '+String(o.o.num).padStart(2,'0'),80,101)}
  }}
});

/* Hệ thống hình học Sông – Biển – Đảo – 4 Cây Cầu – Đại lộ cong (đơn vị: tile, 1 tile = 32px) */
const GEO={
  W:120,H:96,
  // 4 cây cầu bắc ngang sông từ Bắc xuống Nam: {y, x0, x1, h (chiều rộng cầu theo tile), style, name}
  BRIDGES:[
    {id:1,y:10,x0:50.2,x1:63.8,h:2.4,st:'std', n:'Cầu Bắc'},
    {id:2,y:30,x0:49.5,x1:66.8,h:2.8,st:'led', n:'Cầu Đèn LED'},
    {id:3,y:48,x0:49.2,x1:71.2,h:2.8,st:'arch',n:'Cầu Vòm Vàng'},
    {id:4,y:78,x0:52.5,x1:78.6,h:3.0,st:'hwy', n:'Cầu Đại Lộ Nam'}
  ],
  WOOD_BR:{y:65,x0:48,x1:56.5,h:2.2}, // Cầu gỗ từ Bờ Tây sang Đảo Công viên Đom Đóm
  // Lối đi lát gạch & sân nhựa nối cửa 5 công trình (Khách sạn, Bi-a, Cứu hỏa, Chợ, Chung cư) + Tiệm Đồ Câu ra mặt đường
  ACCESS_WAYS:[
    [7.2, 38.4, 11.4, 2.6, 'walk'],      // Khách sạn (10.0, 38.0) -> Vành đai Tây
    [8.2, 46.8, 12.6, 2.8, 'walk'],      // CLB Bi-a (11.0, 46.5) -> Vành đai Tây
    [9.8, 56.9, 10.9, 3.3, 'asphalt'],   // Trạm Cứu hỏa (13.0, 56.5) -> sân nhựa & lối xe ra Vành đai Tây
    [7.5, 73.8, 11.4, 2.8, 'walk'],      // Chợ Phố (10.5, 73.5) -> Vành đai Tây
    [6.6, 87.8, 10.2, 2.8, 'walk'],      // Chung cư Skyview (9.5, 87.5) -> Vành đai Tây
    [78.2, 68.4, 8.2, 2.8, 'walk'],      // Tiệm Đồ Câu (80.2, 68.0) -> Đại lộ Xuyên Tâm Đông
    [74.4, 68.8, 4.4, 2.0, 'pier'],      // Bến cầu gỗ câu cá nối từ Tiệm Đồ Câu vươn ra mặt sông
    [26.9, 42.0, 2.2, 4.2, 'walk']       // Lối lát gạch từ cửa Trung tâm Hành chính ra vỉa hè Trục Ngang 3
  ],
  // Bãi đậu xe ô tô & xe máy cạnh từng nhà / cơ sở kinh doanh: [x,y,rộng,cao (tile), hướng ra đường (n/s/e/w), x,y,rộng,cao lối xe ra đường]
  PARKING:[
    [14.25,13.25,10,4.2,'s',18.25,17.5,2.25,1.0],
    [38.5,14.25,4.4,3.2,'s',39.5,17.5,2.25,1.0],
    [22.25,50.5,10,4.2,'w',21.25,51.5,1.0,2.25],
    [33.5,50.25,8,4,'n',36.5,49.0,2.25,1.25],
    [19.25,34.75,4.4,3.2,'w',17.25,35.25,2.0,2.25],
    [26.5,32.25,3.4,2.8,'n',27.0,31.0,2.25,1.25],
    [22.75,4.75,4.4,3.2,'s',23.75,8.0,2.25,1.25],
    [18.75,85.5,10,4.2,'w',17.25,86.5,1.5,2.25],
    [37.0,66.0,4.4,3.2,'n',38.0,64.75,2.25,1.25],
    [7.75,61.25,10,4.2,'e',17.75,62.25,1.25,2.25],
    [40.5,85.5,4.4,3.2,'e',45.0,86.0,1.25,2.25],
    [81.0,72.75,3.4,2.8,'s',81.5,75.75,2.25,1.0],
    [22.0,43.0,3.4,2.8,'s',22.5,45.75,2.25,1.0],
    [5.75,77.0,8,4,'e',13.75,78.0,1.5,2.25],
    [3.5,91.0,10,4.2,'e',13.5,92.0,1.25,2.25],
    [80.25,80.25,3.4,2.8,'n',80.75,79.25,2.25,1.0],
    [2.25,3.75,10,4.2,'s',6.25,8.0,2.25,1.25],
    [0.25,26.5,8,4,'e',8.25,27.5,2.5,2.25],
    [79.75,25.25,2.2,2.6,'s',79.75,27.75,1.75,1.0],
    [79.75,21.25,2.2,2.6,'n',80.0,20.0,1.75,1.25],
    [81.0,50.25,2.2,2.6,'n',81.25,49.0,1.75,1.25],
    [78.75,15.25,2.2,2.6,'s',79.0,17.75,1.75,1.0],
    [86.75,15.25,2.2,2.6,'s',87.0,17.75,1.75,1.0],
    [87.5,21.25,2.2,2.6,'n',87.75,20.0,1.75,1.25],
    [88.25,67.75,2.2,2.6,'n',88.5,66.5,1.75,1.25],
    [84.5,80.5,2.2,2.6,'n',84.75,79.25,1.75,1.25],
    [95.0,80.5,4.4,3,'n',96.25,79.5,1.75,1.0],
    [30.0,14.5,2.6,3,'s',30.25,17.5,1.75,1.0],
    [30.75,32.25,2.2,2.6,'n',31.0,31.0,1.75,1.25],
    [17.75,90.5,4.4,3,'w',16.5,91.0,1.25,1.75],
    [40.25,90.0,4.4,3,'e',44.75,90.5,1.25,1.75],
    [49.25,83.75,2.2,2.6,'w',48.25,84.25,1.0,1.75],
    [49.5,86.75,2.2,2.6,'w',48.25,87.25,1.25,1.75],
    [77.25,5.0,4.4,3,'s',78.75,8.0,1.75,1.25],
    [87.75,5.0,2.6,3,'s',88.0,8.0,1.75,1.25],
    [69.75,5.25,2.2,2.6,'s',69.75,7.75,1.75,1.5]
  ],

  // Dòng sông lớn uốn lượn & phình rộng ở nửa phía Nam
  riverPath(g,s){
    g.beginPath();
    g.moveTo(51*s,-2*s);
    g.bezierCurveTo(52*s,24*s, 48.5*s,44*s, 51*s,55*s);
    g.bezierCurveTo(49.5*s,68*s, 57*s,82*s, 55*s,98*s);
    g.lineTo(76*s,98*s);
    g.bezierCurveTo(78*s,82*s, 78.5*s,68*s, 72*s,54*s);
    g.bezierCurveTo(67*s,40*s, 63*s,20*s, 62*s,-2*s);
    g.closePath();
  },
  // Đảo nhỏ phía Bắc bán đảo & Bán đảo xanh Công viên Đom Đóm
  isletPath(g,s){
    g.beginPath();g.ellipse(56.2*s,55.2*s,3.1*s,2.5*s,.2,0,Math.PI*2);g.closePath();
  },
  islandPath(g,s){
    g.beginPath();
    g.moveTo(55.5*s,60*s);
    g.bezierCurveTo(60*s,57.5*s, 67*s,59.5*s, 68.5*s,66*s);
    g.bezierCurveTo(70*s,72.5*s, 66.5*s,78.5*s, 60.5*s,77.5*s);
    g.bezierCurveTo(55.5*s,76.5*s, 53.5*s,71*s, 54.5*s,65*s);
    g.bezierCurveTo(54.8*s,62*s, 54.8*s,61*s, 55.5*s,60*s);
    g.closePath();
  },
  // Hồ nước nhỏ phía Tây Bắc (cạnh Phố Học thuật)
  lakePath(g,s){
    g.beginPath();
    g.moveTo(11.5*s,21*s);
    g.bezierCurveTo(13*s,16.5*s, 19.5*s,17.5*s, 19.5*s,22.5*s);
    g.bezierCurveTo(19.5*s,27.5*s, 14*s,29.5*s, 11.5*s,26.5*s);
    g.bezierCurveTo(9.8*s,24.5*s, 10.5*s,22.5*s, 11.5*s,21*s);
    g.closePath();
  },
  // Bãi cát vàng ven biển phía Đông
  sandPath(g,s){
    g.beginPath();
    g.moveTo(103.5*s,-2*s);
    g.bezierCurveTo(100.5*s,28*s, 101.5*s,62*s, 107.5*s,98*s);
    g.lineTo(122*s,98*s);g.lineTo(122*s,-2*s);g.closePath();
  },
  // Mặt biển xanh phía Đông (mép sóng uốn nhẹ)
  seaPath(g,s){
    g.beginPath();
    g.moveTo(110.5*s,-2*s);
    g.bezierCurveTo(107.2*s,30*s, 108.2*s,62*s, 114.2*s,98*s);
    g.lineTo(122*s,98*s);g.lineTo(122*s,-2*s);g.closePath();
  },
  // Hàm tính mép sóng biển x(y) theo tile để vẽ bọt sóng động chính xác
  seaEdgeX(yt){
    const t=Math.max(0,Math.min(1,(yt+2)/100)),mt=1-t;
    return mt*mt*mt*110.5+3*mt*mt*t*107.2+3*mt*t*t*108.2+t*t*t*114.2;
  },
  // Bộ khung Đại lộ cong lớn (cô đọng từ ảnh thực tế, không chia ô bàn cờ)
  // Mỗi tuyến: [w (độ rộng nhựa theo tile), main (1=tim vàng, 0=tim trắng), ...các đoạn [x0,y0, cx1,cy1, cx2,cy2, x1,y1]]
  ROADS:[
    // 0. Bờ Tây: Đại lộ Ven Sông (Bắc -> Nam)
    {w:2.8,mn:1,seg:[[46.5,-1, 47.2,24, 45.2,44, 46.2,62],[46.2,62, 46.5,76, 48.2,86, 46.5,97]]},
    // 1. Bờ Tây: Vành đai uốn cong phía Tây (ôm quanh hồ nước nhỏ)
    {w:2.2,mn:0,seg:[[3,14, 10,28, 20.5,38, 20.5,50],[20.5,50, 20.5,68, 17,82, 15,97]]},
    // 2. Bờ Đông: Đại lộ Xuyên Tâm chéo
    {w:2.8,mn:1,seg:[[64.5,-1, 68.5,22, 74.5,42, 80,56],[80,56, 85.5,70, 91.5,82, 97,97]]},
    // 3. Bờ Đông: Đại lộ Ven Biển sát bãi cát
    {w:2.6,mn:1,seg:[[100,-1, 97.5,26, 97.5,52, 100.5,72],[100.5,72, 102.5,82, 104.5,90, 105.5,97]]},
    // 4. Trục Ngang 1 (Nối Cầu 1 Bắc — thẳng tắp y=10, đồng bộ vạch tim vàng với mặt cầu)
    {w:2.4,mn:1,seg:[[3,10, 18,10, 34,10, 50.5,10],[63.5,10, 76,10, 88,10, 99.2,10]]},
    // 5. Trục Ngang 2 (Nối Cầu 2 Đèn LED — thẳng tắp y=30)
    {w:2.8,mn:1,seg:[[12,30, 24,30, 36,30, 49.8,30],[66.5,30, 78,30, 88,30, 98.2,30]]},
    // 6. Trục Ngang 3 (Nối Cầu 3 Vòm Vàng — thẳng tắp y=48)
    {w:2.8,mn:1,seg:[[20.5,48, 30,48, 40,48, 49.5,48],[70.9,48, 80,48, 90,48, 98.4,48]]},
    // 7. Trục Ngang 4 (Nối Cầu 4 Đại lộ Nam — thẳng tắp y=78)
    {w:3.0,mn:1,seg:[[16,78, 28,78, 40,78, 52.8,78],[78.3,78, 86,78, 94,78, 101.8,78]]},
    // --- ĐƯỜNG NỘI KHU PHÂN LÔ ĐỀU TĂM TẮP (0% LỆCH ĐƯỜNG, 0% ĐÈ NHÀ) ---
    // 8. Bờ Tây Bắc: Đường ngang y=19.0
    {w:1.8,mn:0,seg:[[19.5,19.0, 28,19.0, 38,19.0, 46.5,19.0]]},
    // 9. Bờ Tây Nam: Phố Café & Showroom (y=64.0)
    {w:2.0,mn:0,seg:[[19.5,64.0, 28,64.0, 37,64.0, 46.2,64.0]]},
    // 10. Bờ Đông Bắc: Đường ngang y=19.5
    {w:1.8,mn:0,seg:[[68.5,19.5, 78,19.5, 88,19.5, 98.6,19.5]]},
    // 11. Bờ Đông Nam: Đường ngang y=66.0
    {w:1.8,mn:0,seg:[[84.0,66.0, 89,66.0, 94,66.0, 99.6,66.0]]},
    // 12. Bờ Đông Trung tâm: Đường nội khu Nhà số 01–03 (y=39.0)
    {w:1.8,mn:0,seg:[[73.8,39.0, 81,39.0, 89,39.0, 97.9,39.0]]},
    // 13. Bờ Đông Trung tâm: Ngõ dọc phụ (x=84.5) tách dãy Nhà số 01–06
    {w:1.6,mn:0,seg:[[84.5,30.0, 84.5,36.0, 84.5,42.0, 84.5,48.0]]},
    // 14. MỚI! Đường ngang cắt qua khu đất rộng Bờ Đông (y=57.0) chia thêm dãy lô mới
    {w:1.8,mn:0,seg:[[80.4,57.0, 86.5,57.0, 92.5,57.0, 98.8,57.0]]}
  ],
  // QUY HOẠCH LÔ ĐẤT CHUẨN MẶT TIỀN ĐƯỜNG (ĐÃ KIỂM TRA 0% LẤN ĐƯỜNG, BÁM ĐÚNG ĐỘ NGHIÊNG ĐẠI LỘ)
  PLOTS:[
    // Bờ Đông Trung tâm — Hàng 1 (mặt tiền Đường 12 y=39.0)
    {id:1,  ri:12, si:0, u:.22, side:-1, w:4.4, h:3.8, name:'Nhà số 01', zone:'Khu dân cư Ven Biển'},
    {id:2,  ri:12, si:0, u:.6205, side:-1, w:4.6, h:3.8, npc:1, r1:'#3d7391',r2:'#284f66',w1:'#f4efe6', name:'Nhà số 02'},
    {id:3,  ri:12, si:0, u:.8382, side:-1, w:4.6, h:3.8, npc:1, r1:'#a84a3e',r2:'#7e332a',w1:'#efe3cd', name:'Nhà số 03'},
    // Bờ Đông Trung tâm — Hàng 2 (mặt tiền Trục Ngang 3 y=48.0 — đã căn sạch 0% lấn đường chéo!)
    {id:4,  ri:6,  si:1, u:.35, side:-1, w:4.6, h:3.8, npc:1, r1:'#5a4b7c',r2:'#3d3257',w1:'#ece6f2', name:'Nhà số 04'},
    {id:5,  ri:6,  si:1, u:.6157, side:-1, w:4.6, h:3.8, npc:1, r1:'#2f7a6d',r2:'#1f544b',w1:'#eef5f2', name:'Nhà số 05'},
    {id:6,  ri:6,  si:1, u:.8173, side:-1, w:4.6, h:3.8, npc:1, r1:'#b88635',r2:'#8a6222',w1:'#f7f0e0', name:'Nhà số 06'},
    // Bờ Đông Bắc — Hàng 1 (mặt tiền Đường 10 y=19.5)
    {id:7,  ri:10, si:0, u:.25, side:-1, w:4.6, h:3.8, npc:1, r1:'#a84a3e',r2:'#7e332a',w1:'#efe3cd', name:'Nhà số 07'},
    {id:8,  ri:10, si:0, u:.52, side:-1, w:4.6, h:3.8, npc:1, r1:'#3d7391',r2:'#284f66',w1:'#f4efe6', name:'Nhà số 08'},
    {id:9,  ri:10, si:0, u:.79, side:-1, w:4.6, h:3.8, npc:1, r1:'#5a4b7c',r2:'#3d3257',w1:'#ece6f2', name:'Nhà số 09'},
    // Bờ Đông Bắc — Hàng 2 (mặt tiền Trục Ngang 2 y=30.0)
    {id:10, ri:5,  si:1, u:.30, side:-1, w:4.6, h:3.8, npc:1, r1:'#2f7a6d',r2:'#1f544b',w1:'#eef5f2', name:'Nhà số 10'},
    {id:11, ri:5,  si:1, u:.56, side:-1, w:4.6, h:3.8, npc:1, r1:'#b88635',r2:'#8a6222',w1:'#f7f0e0', name:'Nhà số 11'},
    {id:12, ri:5,  si:1, u:.81, side:-1, w:4.6, h:3.8, npc:1, r1:'#3d7391',r2:'#284f66',w1:'#f4efe6', name:'Nhà số 12'},
    // Bờ Đông Nam — Hàng mới dọc Đường 14 (y=57.0)
    {id:22, ri:14, si:0, u:.30, side:-1, w:4.6, h:3.8, npc:1, r1:'#2f7a6d',r2:'#1f544b',w1:'#eef5f2', name:'Nhà số 22'},
    {id:23, ri:14, si:0, u:.66, side:-1, w:4.6, h:3.8, npc:1, r1:'#b88635',r2:'#8a6222',w1:'#f7f0e0', name:'Nhà số 23'},
    // Bờ Đông Nam — Mặt tiền Đường 11 (y=66.0) & Trục Ngang 4 (y=78.0)
    {id:13, ri:11, si:0, u:.30, side:-1, w:4.6, h:3.8, npc:1, r1:'#a84a3e',r2:'#7e332a',w1:'#efe3cd', name:'Nhà số 13'},
    {id:14, ri:7,  si:1, u:.68, side:-1, w:4.6, h:3.8, npc:1, r1:'#5a4b7c',r2:'#3d3257',w1:'#ece6f2', name:'Nhà số 14'},
    // Bờ Tây Bắc (mặt tiền Đường 8 y=19.0)
    {id:18, ri:8,  si:0, u:.28, side:-1, w:4.6, h:3.8, npc:1, r1:'#b88635',r2:'#8a6222',w1:'#f7f0e0', name:'Nhà số 18'},
    {id:19, ri:8,  si:0, u:.60, side:-1, w:4.6, h:3.8, npc:1, r1:'#3d7391',r2:'#284f66',w1:'#f4efe6', name:'Nhà số 19'},
    // Bờ Tây Nam (mặt Nam Trục Ngang 4 y=78.0 — thẳng tắp 4 căn, không đè sân bóng rổ hay đường chéo!)
    {id:16, ri:7,  si:0, u:.16, side:1,  w:4.6, h:3.8, npc:1, r1:'#8c5a3c',r2:'#633d27',w1:'#f2e6d4', name:'Nhà số 16'},
    {id:17, ri:7,  si:0, u:.34, side:1,  w:4.6, h:3.8, npc:1, r1:'#467349',r2:'#2f5232',w1:'#eef2e8', name:'Nhà số 17'},
    {id:20, ri:7,  si:0, u:.52, side:1,  w:4.6, h:3.8, npc:1, r1:'#a84a3e',r2:'#7e332a',w1:'#efe3cd', name:'Nhà số 20'},
    {id:21, ri:7,  si:0, u:.70, side:1,  w:4.6, h:3.8, npc:1, r1:'#5a4b7c',r2:'#3d3257',w1:'#ece6f2', name:'Nhà số 21'},
    // Bờ Đông Cực Bắc (phía Bắc Trục Ngang 1 y=10.0)
    {id:24, ri:4,  si:1, u:.30, side:-1, w:4.6, h:3.8, npc:1, r1:'#a84a3e',r2:'#7e332a',w1:'#efe3cd', name:'Nhà số 24'},
    {id:25, ri:4,  si:1, u:.58, side:-1, w:4.6, h:3.8, npc:1, r1:'#3d7391',r2:'#284f66',w1:'#f4efe6', name:'Nhà số 25'},
    {id:26, ri:4,  si:1, u:.83, side:-1, w:4.6, h:3.8, npc:1, r1:'#b88635',r2:'#8a6222',w1:'#f7f0e0', name:'Nhà số 26'}
  ],
  // Danh sách toàn bộ 27 Ngã ba & Ngã tư (luân phiên chốt CSGT). Chỉ 8 ngã tư lớn trên đại lộ chính có cờ tl:1 = CÓ đèn giao thông; còn lại không đèn.
  // Chu kỳ đèn: Xanh 14s -> Vàng 3s -> Đỏ 10s (tổng 27s). Trục dọc ('v') lệch pha nửa chu kỳ so với trục ngang ('h').
  TL:{G:14,Y:3,R:10,T:27,OFF:13.5,
    // trả {st:0 xanh|1 vàng|2 đỏ, left:số giây còn lại của trạng thái, since:số giây đã trôi qua trong trạng thái}
    state(t,ax){const T=this.T,c=((ax=='h'?t:t+this.OFF)%T+T)%T;
      if(c<this.G)return{st:0,left:this.G-c,since:c};
      if(c<this.G+this.Y)return{st:1,left:this.G+this.Y-c,since:c-this.G};
      return{st:2,left:T-c,since:c-this.G-this.Y}}},
  INTERS:[
    // Bờ Tây — Đại lộ Ven Sông
    {x:46.7,y:10.0,t:4,tl:1,n:'Ngã tư Cầu Bắc Tây'},
    {x:46.5,y:19.0,t:3,n:'Ngã ba Hồ Tây Bắc'},
    {x:46.3,y:30.0,t:4,tl:1,n:'Ngã tư Cầu Đèn LED Tây'},
    {x:45.9,y:48.0,t:4,tl:1,n:'Ngã tư Cầu Vòm Vàng Tây'},
    {x:46.2,y:64.0,t:3,n:'Ngã ba Phố Café – Showroom'},
    {x:47.0,y:78.0,t:4,tl:1,n:'Ngã tư Đại Lộ Nam Tây'},
    // Bờ Tây — Vành đai Tây
    {x:13.2,y:30.0,t:3,n:'Ngã ba Vành Đai – Học Thuật'},
    {x:20.5,y:48.0,t:3,n:'Ngã ba Vành Đai Tây'},
    {x:19.9,y:64.0,t:3,n:'Ngã ba Tây Showroom'},
    {x:18.0,y:78.0,t:3,n:'Ngã ba Vành Đai Nam'},
    // Bờ Đông — Đại lộ Xuyên Tâm chéo
    {x:66.6,y:10.0,t:4,tl:1,n:'Ngã tư Cầu Bắc Đông'},
    {x:68.6,y:19.5,t:3,n:'Ngã ba Đông Bắc'},
    {x:71.4,y:30.0,t:4,tl:1,n:'Ngã tư Cầu Đèn LED Đông'},
    {x:74.2,y:39.0,t:3,n:'Ngã ba Nhà số 01'},
    {x:77.0,y:48.0,t:4,tl:1,n:'Ngã tư Cầu Vòm Vàng Đông'},
    {x:80.4,y:57.0,t:3,n:'Ngã ba Khu Nhà Mới'},
    {x:84.0,y:66.0,t:3,n:'Ngã ba Đông Nam'},
    {x:89.3,y:78.0,t:4,tl:1,n:'Ngã tư Đại Lộ Nam Đông'},
    // Bờ Đông — Đại lộ Ven Biển
    {x:99.1,y:10.0,t:3,n:'Ngã ba Ven Biển Bắc'},
    {x:98.6,y:19.5,t:3,n:'Ngã ba Ven Biển 2'},
    {x:98.2,y:30.0,t:3,n:'Ngã ba Ven Biển – Cầu LED'},
    {x:97.9,y:39.0,t:3,n:'Ngã ba Ven Biển Trung Tâm'},
    {x:98.4,y:48.0,t:3,n:'Ngã ba Ven Biển – Cầu Vàng'},
    {x:98.8,y:57.0,t:3,n:'Ngã ba Ven Biển Mới'},
    {x:99.6,y:66.0,t:3,n:'Ngã ba Ven Biển MiniMart'},
    {x:101.7,y:78.0,t:3,n:'Ngã ba Ven Biển Đại Lộ Nam'},
    // Bờ Đông Trung tâm — Ngõ dọc khu dân cư
    {x:84.5,y:30.0,t:3,n:'Ngã ba Khu Dân Cư Bắc'},
    {x:84.5,y:39.0,t:4,n:'Ngã tư Khu Nhà số 01–06'},
    {x:84.5,y:48.0,t:3,n:'Ngã ba Khu Dân Cư Nam'}
  ],
  sampleSeg(seg,u){
    const bz=(a,b,c,d,t)=>{const m=1-t;return m*m*m*a+3*m*m*t*b+3*m*t*t*c+t*t*t*d};
    const [x0,y0,c1,d1,c2,d2,x1,y1]=seg;
    const x=bz(x0,c1,c2,x1,u),y=bz(y0,d1,d2,y1,u),du=.002;
    const x2=bz(x0,c1,c2,x1,Math.min(1,u+du)),y2=bz(y0,d1,d2,y1,Math.min(1,u+du));
    const x1p=bz(x0,c1,c2,x1,Math.max(0,u-du)),y1p=bz(y0,d1,d2,y1,Math.max(0,u-du));
    const dx=x2-x1p,dy=y2-y1p,L=Math.hypot(dx,dy)||1;
    return{x,y,tx:dx/L,ty:dy/L};
  },
  arms(it){ // tìm vị trí + góc vạch qua đường cho từng nhánh của một giao lộ
    if(!this._lines){this._lines=[]; // lấy mẫu dày mọi tuyến đường, chỉ làm một lần
      this.ROADS.forEach(rd=>{let line=null; // mỗi tuyến có thể gồm nhiều khúc rời (đứt ở cầu)
        rd.seg.forEach(seg=>{ // duyệt từng đoạn Bezier
          if(!line||Math.hypot(seg[0]-line.p[line.p.length-1].x,seg[1]-line.p[line.p.length-1].y)>.1){line={w:rd.w,p:[]};this._lines.push(line)} // không nối liền thì mở khúc mới
          for(let i=0;i<=300;i++)line.p.push(this.sampleSeg(seg,i/300)); // 301 điểm mẫu mỗi đoạn
        }); // hết đoạn
      }); // hết tuyến
    } // xong bộ nhớ đệm
    const dist=(l,q)=>l.p.reduce((m,a)=>Math.min(m,Math.hypot(a.x-q.x,a.y-q.y)),99); // khoảng cách từ điểm tới tim đường
    const near=this._lines.filter(l=>dist(l,it)<1),out=[]; // các đường thật sự đi qua giao lộ
    near.forEach(l=>{ // xét từng đường
      let c=0;l.p.forEach((a,i)=>{if(Math.hypot(a.x-it.x,a.y-it.y)<Math.hypot(l.p[c].x-it.x,l.p[c].y-it.y))c=i}); // điểm gần tâm nhất
      [-1,1].forEach(dir=>{ // đi về hai phía
        let len=0; // độ dài đã đi theo đường cong (tile)
        for(let i=c+dir;i>=0&&i<l.p.length&&len<=3.5;i+=dir){ // đi tối đa 3.5 tile
          const q=l.p[i],prev=l.p[i-dir];len+=Math.hypot(q.x-prev.x,q.y-prev.y); // cộng dồn độ dài
          if(len<1.5||near.some(o=>o!==l&&dist(o,q)<o.w/2+.25))continue; // còn nằm trong lòng giao lộ thì đi tiếp
          const ang=Math.atan2(q.ty*dir,q.tx*dir); // tiếp tuyến đúng tại chỗ đặt vạch
          if(!out.some(v=>Math.abs(Math.atan2(Math.sin(ang-v.ang),Math.cos(ang-v.ang)))<.65))out.push({x:q.x,y:q.y,ang}); // bỏ nhánh trùng hướng
          break; // mỗi phía một vạch
        } // hết vòng đi
      }); // hết hai phía
    }); // hết các đường
    return out; // trả danh sách vạch (đơn vị tile)
  },
  sidewalk(ri,si,u0,u1,side,n){
    const rd=this.ROADS[ri],seg=rd.seg[si||0],off=rd.w/2+.38,pts=[],N=n||10;
    for(let i=0;i<=N;i++){
      const u=u0+(u1-u0)*i/N,s=this.sampleSeg(seg,u);
      const nx=-s.ty*(side||1),ny=s.tx*(side||1);
      pts.push([+(s.x+nx*off).toFixed(2),+(s.y+ny*off).toFixed(2)]);
    }
    return pts;
  },
  alignPlots(){
    this.PLOTS.forEach(pl=>{
      const rd=this.ROADS[pl.ri],s=this.sampleSeg(rd.seg[pl.si||0],pl.u);
      // Pháp tuyến hướng từ tim đường ra lề đường (side=-1: phía Bắc/Đông, side=1: phía Nam/Tây)
      const isHoriz=Math.abs(s.tx)>=Math.abs(s.ty);
      let nx,ny,ang;
      if(isHoriz){
        // Đường ngang hoặc ngang nghiêng: mặt tiền nhà quay xuống đường, nghiêng đúng theo góc đường
        nx=s.ty;ny=-s.tx;
        if(pl.side>0){nx=-nx;ny=-ny}
        ang=Math.atan2(s.ty,s.tx);
        // Sát mép ngoài vỉa hè: nửa mặt đường + 0.85 tile vỉa hè + 0.25 tile khe thoáng -> 0% lấn vỉa hè!
        const dist=rd.w/2+1.12+(pl.side>0?pl.h+.6:0);
        const bx=s.x+nx*dist,by=s.y+ny*dist;
        pl.x=+(bx-.5).toFixed(2);
        pl.y=+(by-1.0).toFixed(2);
      }else{
        // Đường dọc nghiêng (Đại lộ Xuyên Tâm chéo / Ven Biển): nhà nghiêng theo đúng độ dốc đường!
        nx=-s.ty;ny=s.tx; // bên trái đường (về phía Tây)
        if(pl.side<0){nx=-nx;ny=-ny}
        const rawAng=Math.atan2(s.ty,s.tx);
        ang=rawAng-Math.PI/2; // độ nghiêng so với trục dọc (~ -18° đến -24° cho đường chéo!)
        const dist=rd.w/2+1.05+pl.w/2;
        const bx=s.x+nx*dist,by=s.y+ny*dist;
        pl.x=+(bx-.5).toFixed(2);
        pl.y=+(by+pl.h/2-1.0).toFixed(2);
      }
      pl.ang=+ang.toFixed(4);
      pl.rx=s.x;pl.ry=s.y;
    });
  },
  strokeRoad(g,rd,s){
    g.beginPath();
    rd.seg.forEach(([x0,y0,c1,d1,c2,d2,x1,y1],i)=>{
      if(!i)g.moveTo(x0*s,y0*s);
      g.bezierCurveTo(c1*s,d1*s,c2*s,d2*s,x1*s,y1*s);
    });
    g.stroke();
  },
  ROUTES:null,
  initRoutes(){
    if(this.ROUTES)return this.ROUTES;
    const bz=(a,b,c,d,t)=>{const m=1-t;return m*m*m*a+3*m*m*t*b+3*m*t*t*c+t*t*t*d};
    const build=segs=>{
      const pts=[];let s=0;
      segs.forEach(([x0,y0,c1,d1,c2,d2,x1,y1],si)=>{
        const N=28;
        for(let i=si?1:0;i<=N;i++){
          const t=i/N,x=bz(x0,c1,c2,x1,t)*T,y=bz(y0,d1,d2,y1,t)*T;
          if(pts.length){const p=pts[pts.length-1];s+=Math.hypot(x-p.x,y-p.y)}
          pts.push({x,y,s,tx:1,ty:0});
        }
      });
      for(let i=0;i<pts.length;i++){
        const a=pts[Math.max(0,i-1)],b=pts[Math.min(pts.length-1,i+1)];
        const d=Math.hypot(b.x-a.x,b.y-a.y)||1;
        pts[i].tx=(b.x-a.x)/d;pts[i].ty=(b.y-a.y)/d;
      }
      return{pts,len:s};
    };
    const B=this.BRIDGES,R0=this.ROADS;
    this.ROUTES=[
      build(R0[0].seg),
      build(R0[2].seg),
      build(R0[3].seg),
      build([R0[4].seg[0],[B[0].x0,B[0].y,B[0].x0+4,B[0].y,B[0].x1-4,B[0].y,B[0].x1,B[0].y],R0[4].seg[1]]),
      build([R0[5].seg[0],[B[1].x0,B[1].y,B[1].x0+5,B[1].y,B[1].x1-5,B[1].y,B[1].x1,B[1].y],R0[5].seg[1]]),
      build([R0[6].seg[0],[B[2].x0,B[2].y,B[2].x0+6,B[2].y,B[2].x1-6,B[2].y,B[2].x1,B[2].y],R0[6].seg[1]]),
      build([R0[7].seg[0],[B[3].x0,B[3].y,B[3].x0+6,B[3].y,B[3].x1-6,B[3].y,B[3].x1,B[3].y],R0[7].seg[1]]),
      build(R0[1].seg),
      build(R0[8].seg),build(R0[9].seg),build(R0[10].seg),build(R0[11].seg),build(R0[12].seg),build(R0[13].seg),build(R0[14].seg)
    ];
    return this.ROUTES;
  },
  sampleRoute(ri,dist,dr,laneOff){
    const rt=this.initRoutes()[ri],pts=rt.pts,s=Math.max(0,Math.min(rt.len,dist));
    let lo=0,hi=pts.length-1;
    while(lo<hi-1){const mid=(lo+hi)>>1;if(pts[mid].s<=s)lo=mid;else hi=mid}
    const a=pts[lo],b=pts[hi],k=(s-a.s)/Math.max(.001,b.s-a.s);
    const cx=a.x+(b.x-a.x)*k,cy=a.y+(b.y-a.y)*k;
    let dx=(a.tx+(b.tx-a.tx)*k)*dr,dy=(a.ty+(b.ty-a.ty)*k)*dr;
    const L=Math.hypot(dx,dy)||1;dx/=L;dy/=L;
    const off=laneOff==null?21:laneOff;
    return{x:cx-dy*off,y:cy+dx*off,dx,dy,cx,cy};
  },
  nearestRoad(wx,wy,ang){
    const rts=this.initRoutes();let best=null,bestScore=88;
    const ca=ang!=null?Math.cos(ang):0,sa=ang!=null?Math.sin(ang):0;
    for(let ri=0;ri<rts.length;ri++){
      const pts=rts[ri].pts;
      for(let i=0;i<pts.length;i++){
        const p=pts[i],d=Math.hypot(wx-p.x,wy-p.y);
        if(d>=72)continue;
        const alignPen=ang!=null?(1-Math.abs(ca*p.tx+sa*p.ty))*28:0;
        const score=d+alignPen;
        if(score<bestScore){bestScore=score;best={ri,p,d}}
      }
    }
    return best;
  }
};
GEO.alignPlots();

/* ===== CITY: SINH SURFACE MASK TỪ OFFSCREENCANVAS + RENDER CHUNK 16×16 TỐI ƯU 60 FPS ===== */
const CITY={
  C:16,MS:8,mask:null,mw:0,mh:0, // MS=8 -> 1 ô mask = 8x8 world px (480x384 px cho map 120x96 tiles)
  buildMask(d){
    const s=T/this.MS,mw=d.w*s,mh=d.h*s; // s = 4px/tile -> 480x384
    this.mw=mw;this.mh=mh;
    const cv=typeof OffscreenCanvas!='undefined'?new OffscreenCanvas(mw,mh):mk(mw,mh)[0];
    cv.width=mw;cv.height=mh;
    const g=cv.getContext('2d');
    // Mã màu riêng biệt để đọc lại thành Uint8Array: 0=cỏ, 1=đường/cầu, 2=vỉa hè/quảng trường, 3=cát biển, 4=nước, 5=cầu gỗ
    g.fillStyle='#00ff00';g.fillRect(0,0,mw,mh); // 0: cỏ
    g.fillStyle='#ffff00';GEO.sandPath(g,s);g.fill(); // 3: cát biển
    // Vỉa hè rộng lớn hai bên bờ sông (2.7 tile mỗi bên bờ Tây & bờ Đông)
    g.lineJoin='round';g.lineCap='round';g.strokeStyle='#cccccc';g.lineWidth=5.4*s;GEO.riverPath(g,s);g.stroke();
    g.fillStyle='#0000ff';GEO.riverPath(g,s);g.fill();GEO.lakePath(g,s);g.fill();GEO.seaPath(g,s);g.fill(); // 4: nước
    g.fillStyle='#00ff00';GEO.isletPath(g,s);g.fill();GEO.islandPath(g,s);g.fill(); // 0: đảo & bán đảo xanh
    // Quảng trường Trung tâm (Bờ Tây, giữa Cầu 2 & Cầu 3)
    g.fillStyle='#cccccc';g.fillRect(33*s,32.5*s,12*s,13.5*s);
    // Vỉa hè bọc quanh các đại lộ cong
    g.lineCap='round';g.lineJoin='round';g.strokeStyle='#cccccc';
    GEO.ROADS.forEach(rd=>{g.lineWidth=(rd.w+1.6)*s;GEO.strokeRoad(g,rd,s)});
    // Đường nhựa cong
    g.strokeStyle='#404040';
    GEO.ROADS.forEach(rd=>{g.lineWidth=rd.w*s;GEO.strokeRoad(g,rd,s)});
    // 4 Cây Cầu Lớn (mặt đường nhựa đè lên mặt nước -> xe & người đi qua bình thường!)
    g.fillStyle='#404040';
    GEO.BRIDGES.forEach(b=>g.fillRect(b.x0*s,(b.y-b.h/2)*s,(b.x1-b.x0)*s,b.h*s));
    // Cầu gỗ sang Công viên Đom Đóm
    const wb=GEO.WOOD_BR;
    g.fillStyle='#aa6622';g.fillRect(wb.x0*s,(wb.y-wb.h/2)*s,(wb.x1-wb.x0)*s,wb.h*s);
    // Lối đi lát gạch, sân nhựa Trạm cứu hỏa & cầu gỗ bến câu cá
    GEO.ACCESS_WAYS.forEach(([ax,ay,aw,ah,ak])=>{
      g.fillStyle=ak=='asphalt'?'#404040':(ak=='pier'?'#aa6622':'#cccccc');
      g.fillRect(ax*s,ay*s,aw*s,ah*s);
    });
    GEO.PARKING.forEach(([lx,ly,lw,lh,rd,dx,dy,dw,dh])=>{g.fillStyle='#404040';g.fillRect(lx*s,ly*s,lw*s,lh*s);g.fillRect(dx*s,dy*s,dw*s,dh*s)}); // bãi đậu xe tính là mặt nhựa

    const img=g.getImageData(0,0,mw,mh).data,arr=new Uint8Array(mw*mh);
    for(let i=0,p=0;i<arr.length;i++,p+=4){
      const r=img[p],gr=img[p+1],b=img[p+2];
      if(b>180&&r<60)arr[i]=4;       // nước
      else if(r>180&&gr>180&&b<60)arr[i]=3; // cát
      else if(r>120&&gr<140&&b<60)arr[i]=5; // cầu gỗ
      else if(r<90&&gr<90&&b<90)arr[i]=1;   // đường nhựa / cầu
      else if(r>160&&gr>160&&b>160)arr[i]=2;// vỉa hè / quảng trường
      else arr[i]=0;                        // cỏ
    }
    this.mask=arr;
  },
  // Tra cứu mặt nền O(1) tại tọa độ world (wx, wy)
  surfAt(wx,wy){
    if(!this.mask)return 0;
    const x=wx/this.MS|0,y=wy/this.MS|0;
    if(x<0||y<0||x>=this.mw||y>=this.mh)return 4;
    return this.mask[y*this.mw+x];
  },
  isWater(wx,wy){return this.surfAt(wx,wy)==4},
  isRoad(wx,wy){return this.surfAt(wx,wy)==1},
  chunk(m,i,j){
    const hd=!ENGINE.lite(),CS=hd?2:1,k=(j*16+i)+(hd?10000:0);
    if(m.ch[k])return m.ch[k];
    const P=this.C*T,ox=i*P,oy=j*P,[c,s]=mk(P*CS,P*CS);
    s.scale(CS,CS);
    // 1. Nền cỏ pixel đa tầng từ Tileset + mảng cỏ sáng/tối tự nhiên
    for(let ty=0;ty<this.C;ty++)for(let tx=0;tx<this.C;tx++){
      const gx=i*this.C+tx,gy=j*this.C+ty;
      if(gx<m.d.w&&gy<m.d.h)s.drawImage(TILESET.tile('g',(gx*7+gy*13+gx*gy)%4),tx*T,ty*T);
    }
    s.save();s.translate(-ox,-oy);
    const rnd=RNG(i*919+j*317+17);
    // Mảng cỏ nắng mềm & thảm hoa dại tự nhiên trên bãi cỏ
    for(let n=0;n<14;n++){
      const px=ox+rnd()*P,py=oy+rnd()*P;
      if(this.surfAt(px,py)==0){
        s.fillStyle=rnd()<.5?'rgba(154,214,110,.16)':'rgba(46,92,50,.14)';
        s.beginPath();s.ellipse(px,py,16+rnd()*26,10+rnd()*16,rnd()*3,0,6.28);s.fill();
      }
    }
    // 2. Bãi cát vàng phía Đông + cát ướt sát mép sóng + vỏ sò, sao biển
    s.fillStyle='#ecd99e';GEO.sandPath(s,T);s.fill();
    s.strokeStyle='#d4be7d';s.lineWidth=7;GEO.sandPath(s,T);s.stroke();
    // Dải cát ướt sẫm màu ngay sát mép nước biển
    s.save();s.strokeStyle='rgba(176,144,86,.55)';s.lineWidth=26;GEO.seaPath(s,T);s.stroke();s.restore();
    // 3. VỈA HÈ VEN SÔNG RỘNG LỚN HAI BÊN BỜ (Bờ Tây & Bờ Đông) + LAN CAN ĐÁ + BỜ KÈ
    s.lineJoin='round';s.lineCap='round';
    // Viền ngoài vỉa hè rộng (2.7 tile mỗi bên sông)
    s.strokeStyle='#6e685f';s.lineWidth=5.65*T;GEO.riverPath(s,T);s.stroke();
    s.strokeStyle='#ddd6c7';s.lineWidth=5.35*T;GEO.riverPath(s,T);s.stroke();
    // Lát gạch khối quảng trường ven sông gọn gàng
    s.save();
    s.strokeStyle='#c9c0b0';s.lineWidth=5.1*T;s.setLineDash([2,14]);GEO.riverPath(s,T);s.stroke();
    s.setLineDash([]);
    // Đường dạo bộ lát đá sáng chạy giữa vỉa hè ven sông
    s.strokeStyle='#ebe5d8';s.lineWidth=2.6*T;GEO.riverPath(s,T);s.stroke();
    s.strokeStyle='#cfc7b8';s.lineWidth=2.4*T;s.setLineDash([12,12]);GEO.riverPath(s,T);s.stroke();
    s.setLineDash([]);
    s.restore();
    // Bờ kè đá & lan can đi bộ sát mép sông (2 lớp nổi 3D + trụ đá đều tăm tắp)
    s.strokeStyle='#524d47';s.lineWidth=18;GEO.riverPath(s,T);s.stroke();
    s.strokeStyle='#e6dfd1';s.lineWidth=13;GEO.riverPath(s,T);s.stroke();
    s.strokeStyle='#9a9284';s.lineWidth=4;s.setLineDash([4,18]);GEO.riverPath(s,T);s.stroke();s.setLineDash([]);
    // Mặt nước cạn xanh ngọc -> nước vừa -> lòng sâu
    s.fillStyle='#3ea0b8';GEO.riverPath(s,T);s.fill();GEO.lakePath(s,T);s.fill();GEO.seaPath(s,T);s.fill();
    s.save();s.beginPath();GEO.riverPath(s,T);s.clip();
    s.strokeStyle='rgba(18,44,64,.42)';s.lineWidth=12;GEO.riverPath(s,T);s.stroke(); // bóng bờ kè đổ xuống mặt sông
    s.fillStyle='#327c9e';s.fillRect(46*T,-2*T,34*T,100*T);
    s.fillStyle='#245f80';s.fillRect(53.5*T,42*T,18*T,56*T);
    s.strokeStyle='rgba(128,224,236,.32)';s.lineWidth=4;GEO.riverPath(s,T);s.stroke(); // viền nước cạn sáng
    s.restore();
    s.save();s.beginPath();GEO.seaPath(s,T);s.clip();
    s.fillStyle='#3d96ba';s.fillRect(105*T,-2*T,18*T,100*T);
    s.fillStyle='#2b759c';s.fillRect(111.5*T,-2*T,11*T,100*T);
    s.fillStyle='#1f5a7d';s.fillRect(116*T,-2*T,6*T,100*T);
    s.restore();
    s.save();s.beginPath();GEO.lakePath(s,T);s.clip();
    s.strokeStyle='rgba(18,44,64,.35)';s.lineWidth=10;GEO.lakePath(s,T);s.stroke();
    s.fillStyle='#3c89ab';s.fillRect(9*T,16*T,12*T,14*T);
    s.fillStyle='#2f7294';s.beginPath();s.ellipse(15.2*T,22.5*T,2.8*T,2.4*T,0,0,6.28);s.fill();
    s.restore();
    // 4. Đảo nhỏ & Bán đảo Xanh giữa sông (có viền đá + bóng nước ôm quanh đảo)
    s.strokeStyle='rgba(16,42,60,.45)';s.lineWidth=10;GEO.islandPath(s,T);s.stroke();GEO.isletPath(s,T);s.stroke();
    s.fillStyle='#4a7846';GEO.isletPath(s,T);s.fill();GEO.islandPath(s,T);s.fill();
    s.save();s.beginPath();GEO.isletPath(s,T);s.clip();s.fillStyle='#629c5c';s.fillRect(52*T,51*T,9*T,9*T);s.restore();
    s.save();s.beginPath();GEO.islandPath(s,T);s.clip();
    for(let ty=Math.max(58,j*16);ty<Math.min(79,(j+1)*16);ty++)
      for(let tx=Math.max(53,i*16);tx<Math.min(71,(i+1)*16);tx++)
        s.drawImage(TILESET.tile('g',(tx*5+ty*11)%4),tx*T,ty*T);
    s.restore();
    // 5. Quảng trường Trung tâm lát đá hoa văn + viền đá nổi
    for(let ty=Math.max(33,j*16);ty<Math.min(46,(j+1)*16);ty++)
      for(let tx=Math.max(33,i*16);tx<Math.min(45,(i+1)*16);tx++)
        s.drawImage(TILESET.tile('p',(tx*3+ty*7)%4),tx*T,ty*T);
    s.strokeStyle='#8f877a';s.lineWidth=3;s.strokeRect(33*T+1.5,33*T+1.5,12*T-3,13*T-3);
    // 5a. Sân lát gạch & lối đi nối 5 tòa nhà (Khách sạn, Bi-a, Cứu hỏa, Chợ, Chung cư) + Tiệm Đồ Câu ra đường
    GEO.ACCESS_WAYS.forEach(([ax,ay,aw,ah,ak])=>{
      const x0=ax*T,y0=ay*T,w0=aw*T,h0=ah*T;
      if(x0+w0<ox-16||x0>ox+P+16||y0+h0<oy-16||y0>oy+P+16)return;
      if(ak=='asphalt'){
        R(s,x0-3,y0-3,w0+6,h0+6,'#635e56');
        R(s,x0,y0,w0,h0,'#393e49');
        R(s,x0+4,y0+4,w0-8,h0-8,'#424856');
        s.strokeStyle='#f5d86a';s.lineWidth=2;s.strokeRect(x0+148,y0+18,108,56);
      }else if(ak=='pier'){
        R(s,x0,y0+h0+1,w0,6,'rgba(12,26,44,.42)');
        R(s,x0-2,y0-2,w0+4,h0+4,OUT);R(s,x0,y0,w0,h0,'#b58059');
        for(let px=x0;px<x0+w0;px+=8){R(s,px,y0,1,h0,'#6b4028');R(s,px+1,y0,1,h0,'#d4a276')}
        R(s,x0,y0,w0,3,'#8c5a3c');R(s,x0,y0+h0-3,w0,3,'#8c5a3c');
      }else{
        R(s,x0-2,y0-2,w0+4,h0+4,'#7a7368');
        R(s,x0,y0,w0,h0,'#dcd5c7');
        for(let py=y0;py<y0+h0;py+=16)R(s,x0,py,w0,1,'#c2b9a8');
        for(let px=x0;px<x0+w0;px+=16)R(s,px,y0,1,h0,'#c2b9a8');
      }
    });
    // 5b. Nền đất từng lô nhà sắc nét
    GEO.PLOTS.forEach(pl=>{
      const cx=(pl.x+.5)*T,cy=(pl.y+1)*T,pw=pl.w*T,ph=pl.h*T;
      if(cx+pw<ox-48||cx-pw>ox+P+48||cy+ph<oy-48||cy-ph>oy+P+48)return;
      s.save();s.translate(cx,cy);if(pl.ang)s.rotate(pl.ang);
      R(s,-pw/2,-ph,pw,ph,pl.id==(window.HAN_MY_PLOT??1)?'rgba(248,234,192,.45)':'rgba(228,216,186,.28)');
      s.strokeStyle=pl.id==(window.HAN_MY_PLOT??1)?'rgba(245,216,106,.95)':'rgba(120,96,68,.5)';s.lineWidth=1.5;s.strokeRect(-pw/2,-ph,pw,ph);
      R(s,-22,-2,44,9,'#dad3c5');R(s,-22,-2,44,1,'#f2ece0');
      // (Đã bỏ biển số lặp dưới vỉa hè — giữ duy nhất biển số gắn trên mặt tiền nhà)
      s.restore();
    });
    // 6. Vỉa hè + Bó vỉa 3D (viền bóng ngoài, gạch sáng, bó vỉa trắng & bóng đổ lên mặt đường nhựa!)
    s.lineCap='round';s.lineJoin='round';
    s.strokeStyle='#635e56';GEO.ROADS.forEach(rd=>{s.lineWidth=(rd.w+1.75)*T;GEO.strokeRoad(s,rd,T)});
    // Vỉa hè lát gạch (paver): nền sáng + khe gạch so le, thay cho dải màu phẳng
    let pvFill='#d9d2c4';
    try{const pv=document.createElement('canvas');pv.width=16;pv.height=16;const pg=pv.getContext('2d');
      pg.fillStyle='#ddd6c8';pg.fillRect(0,0,16,16);
      pg.fillStyle='#e9e3d7';pg.fillRect(1,1,7,1);pg.fillRect(9,9,7,1);
      pg.fillStyle='#bdb4a4';pg.fillRect(0,0,16,1);pg.fillRect(0,8,16,1);pg.fillRect(0,0,1,8);pg.fillRect(8,8,1,8);
      pvFill=s.createPattern(pv,'repeat')||pvFill}catch(e){}
    s.strokeStyle=pvFill;GEO.ROADS.forEach(rd=>{s.lineWidth=(rd.w+1.52)*T;GEO.strokeRoad(s,rd,T)});
    s.strokeStyle='#efeae0';GEO.ROADS.forEach(rd=>{s.lineWidth=(rd.w+.26)*T;GEO.strokeRoad(s,rd,T)}); // mép bó vỉa sáng
    // 7. Đường nhựa siêu nét + bóng bó vỉa (ambient occlusion) + vạch mép trắng + tim đường vàng nét đứt
    s.strokeStyle='#262930';GEO.ROADS.forEach(rd=>{s.lineWidth=(rd.w+.14)*T;GEO.strokeRoad(s,rd,T)});
    s.strokeStyle='#393e49';GEO.ROADS.forEach(rd=>{s.lineWidth=rd.w*T;GEO.strokeRoad(s,rd,T)});
    s.strokeStyle='#404552';GEO.ROADS.forEach(rd=>{s.lineWidth=(rd.w-.36)*T;GEO.strokeRoad(s,rd,T)}); // mặt đường giữa sáng nhẹ tạo độ vồng
    // Vạch kẻ mép đường màu trắng cho các Đại lộ chính
    s.strokeStyle='rgba(240,238,230,.45)';s.lineWidth=1.4;
    GEO.ROADS.forEach(rd=>{
      if(!rd.mn)return;
      const off=(rd.w/2-.22)*T;
      rd.seg.forEach(seg=>{
        for(const side of[-1,1]){
          s.beginPath();
          for(let u=0;u<=20;u++){
            const q=GEO.sampleSeg(seg,u/20),px=q.x*T-q.ty*side*off,py=q.y*T+q.tx*side*off;
            u?s.lineTo(px,py):s.moveTo(px,py);
          }
          s.stroke();
        }
      });
    });
    // Vạch tim đường nét đứt vàng/trắng sắc nét
    s.setLineDash([14,12]);s.lineCap='butt';
    GEO.ROADS.forEach(rd=>{
      s.strokeStyle=rd.mn?'#f0cb48':'#edeae0';
      s.lineWidth=rd.mn?2.8:2;
      GEO.strokeRoad(s,rd,T);
    });
    s.setLineDash([]);
    // 7a. Bãi đậu xe ô tô & xe máy (nền nhựa, vạch kẻ ô, chặn bánh, xe đang đậu) + lối xe hạ vỉa ra đường
    GEO.PARKING.forEach(([lx,ly,lw,lh,rd,dx,dy,dw,dh],pi)=>{
      const X0=lx*T,Y0=ly*T,W0=lw*T,H0=lh*T;
      if(X0+W0<ox-150||X0>ox+P+150||Y0+H0<oy-150||Y0>oy+P+150)return;
      // nền nhựa + viền bó
      R(s,X0-3,Y0-3,W0+6,H0+6,'#635e56');R(s,X0,Y0,W0,H0,'#393e49');R(s,X0+3,Y0+3,W0-6,H0-6,'#424856');
      // lối xe ra đường (hạ vỉa): phủ lên vỉa hè
      R(s,dx*T-2,dy*T,dw*T+4,dh*T,'#635e56');R(s,dx*T,dy*T,dw*T,dh*T,'#393e49');R(s,dx*T+2,dy*T,dw*T-4,dh*T,'#424856');
      // hệ trục cục bộ: đường nằm phía dưới
      const ang={s:0,n:Math.PI,e:-Math.PI/2,w:Math.PI/2}[rd];
      const LW=(rd=='e'||rd=='w')?H0:W0,LH=(rd=='e'||rd=='w')?W0:H0;
      s.save();s.translate(X0+W0/2,Y0+H0/2);s.rotate(ang);
      const mx=.15*T,UW=LW-2*mx,CW=1.55*T,BW=.72*T,SD=Math.min(2.5*T,LH-.7*T);
      const nC=Math.max(1,Math.min(5,Math.floor(UW*.62/CW))),nB=Math.max(0,Math.min(4,Math.floor((UW-nC*CW)/BW)));
      const sx0=-LW/2+mx,top=-LH/2+3;
      const COL=['#a84a3e','#3d7391','#f4efe6','#2b2e38','#d9a93a','#5a8f58','#7a5aa0','#c9ccd4'],BCOL=['#de2626','#262832','#f3e6cf','#42c248','#2262c8'];
      let seed=(pi*7919+13)>>>0;const rnd=()=>{seed=(seed*1103515245+12345)>>>0;return(seed>>>8&0xffff)/65536};
      // ô tô
      for(let i=0;i<nC;i++){
        const x=Math.round(sx0+i*CW);
        R(s,x,top,2,SD,'#e9e5da');if(i==nC-1)R(s,x+CW-2,top,2,SD,'#e9e5da'); // vạch kẻ ô
        R(s,x+CW*.25,top+1,CW*.5,3,'#b9b1a2'); // chặn bánh
        if(rnd()<.68){ // xe đang đậu, đầu hướng ra đường
          const cc=COL[rnd()*COL.length|0],cx=x+CW/2,cw=1.04*T,cl=2.05*T,cy=top+6;
          R(s,cx-cw/2+2,cy+2,cw,cl,'rgba(10,12,20,.30)');
          R(s,cx-cw/2-1,cy-1,cw+2,cl+2,OUT);R(s,cx-cw/2,cy,cw,cl,cc);
          R(s,cx-cw/2+3,cy+cl*.52,cw-6,cl*.26,'rgba(255,255,255,.28)'); // mui
          R(s,cx-cw/2+2,cy+cl*.28,cw-4,cl*.2,'#2b3648'); // kính trước (về phía đường)
          R(s,cx-cw/2+2,cy+cl*.80,cw-4,cl*.1,'#2b3648'); // kính sau
          R(s,cx-cw/2-2,cy+cl*.2,3,cl*.18,OUT);R(s,cx+cw/2-1,cy+cl*.2,3,cl*.18,OUT);R(s,cx-cw/2-2,cy+cl*.68,3,cl*.18,OUT);R(s,cx+cw/2-1,cy+cl*.68,3,cl*.18,OUT); // bánh
          R(s,cx-cw/2+3,cy+cl-4,5,2,'#f5d86a');R(s,cx+cw/2-8,cy+cl-4,5,2,'#f5d86a');
        }
      }
      // xe máy (khu bên phải)
      const bx0=sx0+nC*CW+(UW-nC*CW-nB*BW)/2+ (nB?0:0);
      for(let i=0;i<nB;i++){
        const x=Math.round(bx0+i*BW);
        R(s,x,top,1,SD*.72,'#e9e5da');if(i==nB-1)R(s,x+BW-1,top,1,SD*.72,'#e9e5da');
        if(rnd()<.8){
          const cx=x+BW/2,bc=BCOL[rnd()*BCOL.length|0],cy=top+5;
          R(s,cx-3,cy+3,10,30,'rgba(10,12,20,.28)');
          R(s,cx-4,cy+17,8,12,OUT);R(s,cx-3,cy+18,6,10,'#1c1e26'); // bánh trước
          R(s,cx-4,cy,8,10,OUT);R(s,cx-3,cy+1,6,8,'#1c1e26'); // bánh sau
          R(s,cx-4,cy+8,8,11,OUT);R(s,cx-3,cy+9,6,9,bc); // thân
          R(s,cx-2,cy+4,4,5,'#3b2a24'); // yên
          R(s,cx-7,cy+20,14,2,OUT);R(s,cx-6,cy+20,12,1,'#8f877a'); // tay lái
        }
      }
      // chữ P
      s.fillStyle='rgba(236,232,220,.78)';s.font="bold 15px 'Segoe UI',Arial,sans-serif";s.textAlign='center';s.textBaseline='middle';
      s.fillText('P',0,(SD+3)/2);
      s.restore();
    });
    // 7b. Vạch qua đường ngựa vằn (Zebra Crosswalks) tự động xoay đúng theo góc tiếp tuyến của từng nhánh đường (kể cả đường chéo/cong!)
    GEO.INTERS.forEach(it=>{
      const ix=it.x*T,iy=it.y*T; // tâm giao lộ theo pixel
      if(ix<ox-150||ix>ox+P+150||iy<oy-150||iy>oy+P+150)return; // giao lộ ở xa chunk này thì bỏ qua
      GEO.arms(it).forEach(v=>{ // vạch nằm đúng trên tim từng nhánh đường
        const cx=v.x*T,cy=v.y*T,co=Math.cos(v.ang),si=Math.sin(v.ang); // tâm vạch + hướng đường
        s.save(); // lưu trạng thái vẽ
        s.translate(cx,cy); // dời gốc về tâm vạch
        s.rotate(v.ang); // xoay theo tiếp tuyến
        s.fillStyle='rgba(245,243,236,.82)'; // màu sơn trắng
        for(let k=-24;k<=24;k+=8){ // 7 nét ngựa vằn
          const ok=[[-6,k-2],[6,k-2],[-6,k+2],[6,k+2]].every(([x,y])=>this.isRoad(cx+co*x-si*y,cy+si*x+co*y)); // cả 4 góc phải nằm trên nhựa
          if(ok)s.fillRect(-6,k-2,12,4); // chỉ vẽ nét nằm trọn trên đường
        } // hết các nét
        s.restore(); // khôi phục trạng thái vẽ
      }); // hết các nhánh
    });
    // 8. Cầu gỗ nối Bờ Tây sang Đảo Công viên Đom Đóm (có bóng đổ xuống mặt sông)
    const wb=GEO.WOOD_BR,wx0=wb.x0*T,wy0=(wb.y-wb.h/2)*T,ww=(wb.x1-wb.x0)*T,wh=wb.h*T;
    R(s,wx0,wy0+wh+2,ww,7,'rgba(12,26,44,.42)');
    R(s,wx0,wy0-3,ww,wh+6,OUT);R(s,wx0,wy0,ww,wh,'#b88258');
    for(let x=wx0;x<wx0+ww;x+=7){R(s,x,wy0,1,wh,'#6b4028');R(s,x+1,wy0,1,wh,'#cfa076')}
    R(s,wx0,wy0,ww,4,'#8c5a3c');R(s,wx0,wy0+wh-4,ww,4,'#8c5a3c');
    // 9. 4 Cây Cầu Lớn chi tiết: trụ cầu cắm sông + bọt nước chân trụ + bóng đổ + vòm vàng dây văng
    GEO.BRIDGES.forEach(b=>{
      const bx=b.x0*T,by=(b.y-b.h/2)*T,bw=(b.x1-b.x0)*T,bh=b.h*T;
      // Trụ bê tông dưới mặt cầu cắm xuống nước
      for(let x=bx+bw*.25;x<bx+bw*.85;x+=bw*.25){
        R(s,x-7,by+bh,14,14,'#6d727c');R(s,x-5,by+bh,4,12,'#8f95a0');
        s.fillStyle='rgba(220,248,255,.55)';s.fillRect(x-9,by+bh+12,18,2);
      }
      R(s,bx,by+bh,bw,10,'rgba(10,22,40,.42)'); // bóng cầu đổ xuống nước
      R(s,bx,by-5,bw,bh+10,'#272a33');
      R(s,bx,by,bw,bh,'#3e434f');
      R(s,bx,by+4,bw,bh-8,'#454b58');
      // Vạch mép cầu trắng + tim cầu vàng
      R(s,bx,by+3,bw,1.5,'rgba(245,243,235,.55)');R(s,bx,by+bh-4.5,bw,1.5,'rgba(245,243,235,.55)');
      s.save();s.strokeStyle='#f0cb48';s.lineWidth=2.8;s.setLineDash([14,12]);s.beginPath();s.moveTo(bx,b.y*T);s.lineTo(bx+bw,b.y*T);s.stroke();s.setLineDash([]);s.restore();
      // Lan can 2 bên + trụ đèn cầu
      const railCol=b.st=='arch'?'#e5b842':(b.st=='led'?'#7dd3fc':'#e0d9cc');
      R(s,bx,by-4,bw,4,railCol);R(s,bx,by+bh,bw,4,railCol);
      for(let x=bx+16;x<bx+bw-8;x+=32){
        R(s,x-2,by-7,4,7,'#4a4e5c');R(s,x-2,by+bh,4,7,'#4a4e5c');
        R(s,x-1,by-6,2,2,'#fff0a8');R(s,x-1,by+bh+4,2,2,'#fff0a8');
      }
      // Cầu 3: Vòm Vàng dây văng chi tiết
      if(b.st=='arch'){
        s.strokeStyle='rgba(12,24,42,.24)';s.lineWidth=6;s.beginPath();s.moveTo(bx+20,by+bh+10);s.quadraticCurveTo(bx+bw/2,by+bh+46,bx+bw-20,by+bh+10);s.stroke();
        s.strokeStyle='#2b2030';s.lineWidth=9;s.beginPath();s.moveTo(bx+20,by);s.quadraticCurveTo(bx+bw/2,by-62,bx+bw-20,by);s.stroke();
        s.strokeStyle='#f5d86a';s.lineWidth=4.5;s.beginPath();s.moveTo(bx+20,by);s.quadraticCurveTo(bx+bw/2,by-62,bx+bw-20,by);s.stroke();
        s.strokeStyle='#fff6b8';s.lineWidth=1.5;s.beginPath();s.moveTo(bx+24,by-2);s.quadraticCurveTo(bx+bw/2,by-61,bx+bw-24,by-2);s.stroke();
        s.strokeStyle='#d9a93a';s.lineWidth=1.4;
        for(let x=bx+52;x<bx+bw-44;x+=28){
          const u=(x-(bx+20))/(bw-40),ay=by-4*u*(1-u)*31;
          s.beginPath();s.moveTo(x,by);s.lineTo(x,ay);s.stroke();
        }
      }
    });
    // 10. Hạt nhám đường nhựa, nắp cống, vỏ sò bãi biển & đá cuội
    for(let n=0;n<180;n++){
      const px=ox+(rnd()*P|0),py=oy+(rnd()*P|0),sf=this.surfAt(px,py);
      if(sf==1){
        R(s,px,py,2,1,rnd()<.5?'#4d5361':'#2f333d');
      }else if(sf==3){
        R(s,px,py,2,1,rnd()<.5?'#f7ecc2':'#ccb574');
        if(n%35==0){R(s,px,py,3,2,'#fff5e6');R(s,px+1,py+1,1,1,'#e89098')} // vỏ sò / sao biển nhỏ
      }else if(sf==2&&n%6==0){
        R(s,px,py,3,1,'#c4bcb0'); // vân gạch vỉa hè
      }
    }
    s.restore();
    return m.ch[k]=c;
  },
  // Hiệu ứng nước sông gợn sóng, sóng biển bọt trắng vỗ bờ & phản chiếu ánh đèn cầu ban đêm (Strict Viewport Culling!)
  drawWaterFx(ctx,m,cx,cy,vw,vh,t,mode){
    // 1. Gợn sóng sông & hồ chỉ vẽ trong vùng camera
    const x0=Math.max(0,(cx/24|0)*24),x1=Math.min(m.W,cx+vw+24);
    const y0=Math.max(0,(cy/18|0)*18),y1=Math.min(m.H,cy+vh+18);
    ctx.fillStyle=mode=='night'?'rgba(120,185,220,.26)':(mode=='sunset'?'rgba(255,212,155,.45)':'rgba(205,240,255,.46)');
    for(let y=y0;y<y1;y+=16){
      for(let x=x0;x<x1;x+=26){
        const sx=x+Math.sin(t*1.6+y*.05)*6;
        if(this.isWater(sx,y)&&this.isWater(sx+8,y)){
          ctx.fillRect(sx|0,y|0,8,1.5);
          // Lấp lánh ánh nắng trên mặt sông & mặt biển
          if(mode!='night'&&Math.sin(t*3.8+x*.13+y*.19)>.82){
            ctx.fillStyle='#ffffff';
            ctx.fillRect((sx+2)|0,(y-1)|0,3,1.5);
            ctx.fillRect((sx+3)|0,(y-2)|0,1,3.5);
            ctx.fillStyle=mode=='sunset'?'rgba(255,212,155,.45)':'rgba(205,240,255,.46)';
          }
        }
      }
    }
    // 2. Bọt sóng trắng vỗ bờ biển phía Đông chuyển động liên tục
    if(cx+vw>104*T){
      const ty0=Math.max(0,(cy/T|0)-1),ty1=Math.min(GEO.H,((cy+vh)/T|0)+2);
      for(let w=0;w<2;w++){
        const ph=(t*.55+w*.5)%1,off=(1-ph)*18,al=Math.sin(ph*Math.PI)*.85;
        ctx.fillStyle='rgba(245,252,255,'+al.toFixed(2)+')';
        for(let yt=ty0;yt<=ty1;yt+=.4){
          const ex=GEO.seaEdgeX(yt)*T+off+Math.sin(t*2+yt*1.7)*3;
          ctx.fillRect(ex|0,(yt*T)|0,3,8);
        }
      }
    }
    // 3. Phản chiếu ánh đèn 4 cây cầu lung linh trên mặt nước sông ban đêm/chiều
    if(mode!='day'){
      const k=mode=='night'?1:.45;
      ctx.save();ctx.globalCompositeOperation='lighter';
      GEO.BRIDGES.forEach(b=>{
        const bx=b.x0*T,bw=(b.x1-b.x0)*T,by=b.y*T;
        if(bx+bw<cx-60||bx>cx+vw+60||by+80<cy||by-80>cy+vh)return;
        for(let x=bx+20;x<bx+bw-16;x+=28){
          const cLed=b.st=='led'?'hsl('+((t*45+x*.3)%360|0)+',90%,68%)':(b.st=='arch'?'#ffd86a':'#ffe4a0');
          // Đèn LED / Vòm trên cầu
          ctx.globalAlpha=.7*k;ctx.fillStyle=cLed;
          ctx.fillRect(x-2,(b.y-b.h/2)*T-5,4,3);ctx.fillRect(x-2,(b.y+b.h/2)*T+2,4,3);
          // Vệt sáng phản chiếu lấp lánh dưới nước
          for(let r=1;r<=4;r++){
            const ry=by+b.h*T/2+r*9+Math.sin(t*3+x*.1+r)*2;
            if(this.isWater(x,ry)){
              ctx.globalAlpha=(.34-.06*r)*k;
              ctx.fillRect((x-4+Math.sin(t*2.4+r)*3)|0,ry|0,8,2);
            }
          }
        }
      });
      ctx.restore();ctx.globalAlpha=1;
    }
    // 4. ĐÈN CHẠY NGOÀI ĐƯỜNG (Chasing LED chạy dọc lề Đại lộ & các trục đường nghiêng!)
    {
      const rts=GEO.initRoutes(),k=mode=='night'?1:(mode=='sunset'?.65:.28);
      ctx.save();
      if(mode!='day')ctx.globalCompositeOperation='lighter';
      for(let ri=0;ri<=7;ri++){
        const pts=rts[ri].pts,edgeOff=(ri==7?48:44);
        for(let i=0;i<pts.length;i++){
          const p=pts[i];
          if(p.x<cx-64||p.x>cx+vw+64||p.y<cy-64||p.y>cy+vh+64)continue;
          const wave=Math.sin(p.s*.045-t*5.2); // sóng ánh sáng chạy đuổi theo chiều đường!
          const bright=Math.max(0,wave);
          const col=ri==2?(bright>.5?'#66ffcc':'#28c79a'):(ri==3?(bright>.5?'#7dd3fc':'#38bdf8'):(bright>.5?'#ffe680':'#f5b041'));
          const al=(.22+bright*.78)*k;
          const nx=-p.ty,ny=p.tx;
          // Dải đèn LED 2 bên mép vỉa hè bám sát đường nghiêng/cong
          ctx.globalAlpha=al;ctx.fillStyle=col;
          const x1=p.x+nx*edgeOff,y1=p.y+ny*edgeOff,x2=p.x-nx*edgeOff,y2=p.y-ny*edgeOff;
          const sz=bright>.65?4:2;
          ctx.fillRect((x1-sz/2)|0,(y1-sz/2)|0,sz,sz);
          ctx.fillRect((x2-sz/2)|0,(y2-sz/2)|0,sz,sz);
          if(mode!='day'&&bright>.75){
            ctx.globalAlpha=.22*k;
            ctx.beginPath();ctx.arc(x1,y1,9,0,6.28);ctx.arc(x2,y2,9,0,6.28);ctx.fill();
          }
        }
      }
      ctx.restore();ctx.globalAlpha=1;
    }
  },
  draw(ctx,m,cx,cy,vw,vh){
    const P=this.C*T,mx=(m.d.w/this.C|0),my=(m.d.h/this.C|0);
    const i0=Math.max(0,(cx-64)/P|0),i1=Math.min(mx,(cx+vw+64)/P|0);
    const j0=Math.max(0,(cy-64)/P|0),j1=Math.min(my,(cy+vh+64)/P|0);
    for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++)ctx.drawImage(this.chunk(m,i,j),i*P,j*P,P,P);
    this.drawWaterFx(ctx,m,cx,cy,vw,vh,ENGINE.t,LIGHTING.eff());
  },
  dirty(m,tx,ty){const k=(ty>>4)*16+(tx>>4);delete m.ch[k];delete m.ch[k+10000]}
};

const okTlight=(tx,ty)=>{
  const wx=tx+.5,wy=ty+1;
  if(GEO.BRIDGES.some(b=>wx>b.x0-1.2&&wx<b.x1+1.2&&Math.abs(wy-b.y)<b.h/2+1.6))return 0;
  if(GEO.PLOTS.some(pl=>Math.abs(wx-(pl.x+.5))<pl.w/2+.55&&wy>pl.y+1-pl.h-.3&&wy<pl.y+1.6))return 0;
  return 1;
};
function clearPosts(obj){ // dọn cột đèn / đèn giao thông đứng trên lòng đường (chạy sau khi có mask)
  const onRoad=(x,y)=>[-6,0,6].some(dx=>CITY.isRoad(x+dx,y)); // kiểm tra cả hai bên chân cột
  for(let i=obj.length-1;i>=0;i--){ // duyệt ngược để xóa an toàn
    const [k,tx,ty,o]=obj[i]; // loại, tọa độ tile, tùy chọn
    if(k!=='lamp'&&k!=='tlight')continue; // chỉ xử lý hai loại cột
    let wx=tx+.5,wy=ty+1; // chân cột (tile)
    if(!onRoad(wx*T,wy*T))continue; // không đè đường thì giữ nguyên
    let found=false; // đã tìm được chỗ mới chưa
    if(k==='tlight'){ // đèn giao thông: thử lùi ra xa tâm giao lộ
      const it=GEO.INTERS[o.ii],sx=Math.sign(wx-it.x),sy=Math.sign(wy-it.y); // hướng lùi
      for(let n=1;n<=8&&!found;n++){ // mỗi bước 0.25 tile, tối đa 2 tile
        wx+=sx*.25;wy+=sy*.25; // lùi thêm một bước
        found=!onRoad(wx*T,wy*T)&&!!okTlight(wx-.5,wy-1); // ra khỏi nhựa và không chắn cầu / nhà
      } // hết các bước
    } // cột đèn thường thì không dời
    if(found)obj[i]=[k,+(wx-.5).toFixed(2),+(wy-1).toFixed(2),o]; // ghi vị trí mới
    else obj.splice(i,1); // không có chỗ hợp lệ thì bỏ cột
  } // hết danh sách
}

function genCity(g,d){
  CITY.buildMask(d);
  clearPosts(d.obj); // phải gọi sau buildMask thì CITY.isRoad mới đúng
  // Ghi đè nhãn tile cơ bản 'a'/'q'/'p'/'s' để tương thích hoàn toàn với các hệ thống cũ
  for(let y=0;y<d.h;y++)for(let x=0;x<d.w;x++){
    const sf=CITY.surfAt((x+.5)*T,(y+.5)*T);
    g[y][x]=sf==1?'a':sf==4?'q':sf==2?'s':sf==3?'o':'g';
  }
  if(isDevEnv())window.GEO_AUDIT(d); // chỉ chạy khi phát triển, sau khi đã có mask và dọn cột
}

/* ===== GEO_AUDIT: tự kiểm tra quy hoạch (chỉ đọc dữ liệu, không chạy trong vòng lặp vẽ) =====
   Gõ GEO_AUDIT() trong Console để kiểm tra bất cứ lúc nào. Ép bật/tắt tự chạy: window.HAN_DEV=true/false */
function isDevEnv(){
  if(window.HAN_DEV!==undefined)return !!window.HAN_DEV;
  return typeof location!='undefined'&&(location.protocol=='file:'||/^(localhost|127\.0\.0\.1)$/.test(location.hostname));
}
window.GEO_AUDIT=function(d){
  d=d||MAPS.city;
  if(!CITY.mask)CITY.buildMask(d);
  const issues=[];
  // 1. Lô nhà quá sát nhau: sprite nvilla 160x158px (5.0 tile), cần tâm cách nhau >= 5.5 tile trên cùng hàng
  GEO.PLOTS.forEach((a,i)=>GEO.PLOTS.slice(i+1).forEach(b=>{
    const dx=Math.abs(a.x-b.x),dy=Math.abs(a.y-b.y);
    if(dx<5.5-.01&&dy<4.9)issues.push('Lô '+a.id+' và lô '+b.id+' quá sát: cách ngang '+dx.toFixed(2)+' tile');
  }));
  // 2. Cây / công trình có chân đè lên đường nhựa (tính cả bãi đỗ xe) hoặc mặt nước
  d.obj.forEach(([k,tx,ty,o])=>{
    const K=KIND[k]||{},x=(tx+.5)*T,y=(ty+1)*T;
    let boxes;
    if(K.cols)boxes=K.cols({x,y,o:o||{}});
    else{
      const half=k=='bld'&&o&&o.w?o.w*T/2:(K.col?K.col[0]:6),high=K.col?K.col[1]:6;
      boxes=[[x-half,y-high,x+half,y]];
    }
    let road=false,water=false;
    boxes.forEach(([x0,y0,x1,y1])=>{ // quét lưới điểm cách nhau tối đa 8px (= 1 ô mask)
      const nx=Math.max(1,Math.ceil((x1-x0)/8)),ny=Math.max(1,Math.ceil((y1-y0)/8));
      for(let i=0;i<=nx;i++)for(let j=0;j<=ny;j++){
        const px=x0+(x1-x0)*i/nx,py=y0+(y1-y0)*j/ny;
        if(CITY.isRoad(px,py))road=true;
        if(CITY.isWater(px,py))water=true;
      }
    });
    if(road||water)issues.push(k+' tại ('+tx+', '+ty+') đè lên '+(road?'đường':'')+(road&&water?' và ':'')+(water?'nước':''));
  });
  if(issues.length)console.warn('[GEO_AUDIT] '+issues.length+' vấn đề:\n- '+issues.join('\n- '));
  else console.log('[GEO_AUDIT] Không phát hiện lỗi.');
  return issues;
};

const PB=MAPS.plaza.obj.filter(o=>o[0]=='bld');
MAPS.city={
  n:'Thành phố Ven Sông – Ven Biển Hân Academy',w:120,h:96,out:1,sp:[40,43],rk:RK,base:'g',gen:genCity,fill:[],
  obj:[
    // 1. PHỐ HỌC THUẬT (Mặt tiền Trục Ngang 2, cạnh hồ Tây Bắc — 0% lấn đường)
    ['bld',23.0,26.5,PB[0][3]],
    // 2. PHỐ THƯƠNG MẠI (Mặt tiền Trục Ngang 2 & Phố Café–Showroom y=64 — 0% lấn đường)
    ['bld',32.0,26.5,PB[1][3]],
    ['bld',26.5,61.0,PB[2][3]],
    // 3. QUẢNG TRƯỜNG TRUNG TÂM (Bờ Tây, ngã tư Cầu 2 & Cầu 3)
    ['fountain',39,39],['board',35,36],
    ['bench',35,41],['bench',42,36],['bench',42,42],['bench',37,43],
    ['pot',34,34],['pot',43,34],['pot',34,44],['pot',43,44],
    // 4. CÔNG VIÊN ĐOM ĐÓM (trên Đảo Xanh giữa lòng sông)
    ['arch',61,63],
    ['lantern',58,64],['lantern',64,64],['lantern',58,72],['lantern',64,72],['lantern',61,68],
    ['bench',57,67],['bench',65,67],['bench',61,73],['table',61,69],
    ['tree',56,61],['tree',65,61],['tree',56,74],['tree',66,74],['tree',62,60],['bush',59,66],['bush',63,71],['bush',56,55],
    // 5. KHU DÂN CƯ PHÂN LÔ (Biệt thự hàng xóm mặt tiền đường trên các lô đã có chủ)
    ...GEO.PLOTS.filter(p=>p.npc).map(p=>['nvilla',p.x,p.y,{r1:p.r1,r2:p.r2,w1:p.w1,num:p.id,ang:p.ang||0}]),
    // 6. BÃI BIỂN PHÍA ĐÔNG (Hàng dừa xanh, dù & ghế tắm nắng)
    ...[[105,6],[104,15],[106,41],[103,34],[104,44],[104,54],[106,64],[108,74],[110,84]].map(([x,y])=>['palm',x,y]),
    ['parasol',105,36],['lounger',104,38],['lounger',106,38],
    ['parasol',105,48],['lounger',104,50],['lounger',106,50],
    ['parasol',107,68],['lounger',106,70],['lounger',108,70],
    // 7. Cây xanh công viên & ven hồ Tây Bắc
    ...[[4.5,22],[6.5,33],[21,21],[22,27],[14,56],[26,58],[12,72],[28,72],[38,88],[72,14.5]].map(([x,y])=>['tree',x,y])
  ],
  door:[[60,62,2,1,'park',15,2.2,'Vườn sâu Công viên Đom đóm']],
  npc:[]
};

{const P=[],A=(k,l,o)=>l.forEach(([x,y])=>P.push([k,x,y,o]));
  // Tự động đặt cột đèn đường bám sát mép vỉa hè dọc toàn bộ Đại lộ & Đường nghiêng (không lấn lòng đường, hướng đúng chiều đường!)
  [0,1,2,3,5,6,7,12].forEach(ri=>{
    const rd=GEO.ROADS[ri],off=rd.w/2+.62;
    rd.seg.forEach(seg=>{
      const steps=ri>=5&&ri<=7?4:5;
      for(let i=1;i<steps;i++){
        const u=i/steps,s=GEO.sampleSeg(seg,u);
        const nx=-s.ty,ny=s.tx; // mép vỉa hè bên trái trục đường
        const lx=s.x+nx*off,ly=s.y+ny*off;
        // Tránh đặt đèn ngay giữa ngã tư hoặc trên mặt sông
        const nearPlot=GEO.PLOTS.some(pl=>Math.hypot(lx-(pl.x+.5),ly-(pl.y+1))<2.0);
        if(!nearPlot&&lx>4&&lx<114&&ly>4&&ly<92){
          const side=nx<0?1:-1;
          P.push(['lamp',+(lx-.5).toFixed(2),+(ly-1).toFixed(2),{side}]);
        }
      }
    });
  });
  // Đèn giao thông tự động tại 8 ngã tư lớn (tl:1) — tự lọc sạch để KHÔNG đè cầu, KHÔNG chắn cửa nhà!
  GEO.INTERS.forEach((it,idx)=>{
    if(!it.tl)return; // chỉ 8 ngã tư lớn mới có cột đèn
    const d=it.t==4?2.6:2.35; // lùi cột đèn giao thông xa lòng đường hơn 0.4 tile
    const pts=[[it.x-d-.5,it.y-d-1,'v'],[it.x+d-.5,it.y+d-1,'h']];
    if(it.t==4)pts.push([it.x+d-.5,it.y-d-1,'h'],[it.x-d-.5,it.y+d-1,'v']);
    pts.forEach(([tx,ty,ax])=>{ // từng góc giao lộ
      if(!okTlight(tx,ty)){tx-=Math.sign(tx+.5-it.x)*.4;ty-=Math.sign(ty+1-it.y)*.4} // vướng cầu / nhà thì thử lại độ lùi cũ
      if(okTlight(tx,ty))P.push(['tlight',+tx.toFixed(2),+ty.toFixed(2),{ax,ii:idx}]); // hợp lệ mới thêm; lòng đường được lọc ở clearPosts
    });
  });
  // Bàn café ngoài trời trước Quán Café Bờ Tây
  A('table',[[23,61.6],[30,61.6]]);A('chair',[[22,61.6],[24,61.6],[29,61.6],[31,61.6]]);A('umb',[[23,61.6],[30,61.6]]);
  // Máy bán nước, trạm buýt, biển tên phố, trụ cứu hỏa, thùng rác
  A('vend',[[42.8,38],[95.8,34],[33,58.5]]);
  A('bus',[[42.2,52],[95.5,43.5]]);
  P.push(['sign',44,33,{t:'Ven Sông'}],['sign',96,32,{t:'Ven Biển'}],['sign',30,27.2,{t:'Học Thuật'}],['sign',60,66,{t:'Đảo Xanh'}]);
  A('hydrant',[[43.2,26],[95.8,49.5],[32,58.5]]);A('trash',[[42.8,40.5],[95.8,54.5],[60,67]]);
  // Trang trí Vỉa hè Ven Sông rộng lớn hai bên bờ (ghế đá ngắm sông, bồn hoa, đèn đường chiếu rọi dọc bờ kè)
  const rLeft=[[51,-2, 52,24, 48.5,44, 51,55],[51,55, 49.5,68, 57,82, 55,98]];
  const rRight=[[62,-2, 63,20, 67,40, 72,54],[72,54, 78.5,68, 78,82, 76,98]];
  const nearBridge=y=>GEO.BRIDGES.some(b=>Math.abs(y-b.y)<4.2)||Math.abs(y-GEO.WOOD_BR.y)<3.0;
  [rLeft,rRight].forEach((segs,bank)=>{
    const dir=bank==0?-1:1; // -1: lùi sang Tây (Bờ Tây), +1: lùi sang Đông (Bờ Đông)
    segs.forEach(seg=>{
      for(let i=1;i<=7;i++){
        const u=i/8,q=GEO.sampleSeg(seg,u);
        if(q.y<4||q.y>91||nearBridge(q.y))continue;
        const px=q.x+dir*1.15,py=q.y;
        if(i%2==1)P.push(['lamp',+(px-.5).toFixed(2),+(py-1).toFixed(2),{side:-dir}]);
        else{
          P.push(['bench',+(px+dir*.35-.5).toFixed(2),+(py-1).toFixed(2)]);
          P.push(['planter',+(px-.5).toFixed(2),+(py+1.3-1).toFixed(2)]);
        }
      }
    });
  });
  MAPS.city.obj.push(...P);

  // 12 Cư dân đi bộ ĐÚNG LÀN VỈA HÈ (bám đúng đường cong & đường nghiêng từng đoạn phố, không tràn xuống lòng đường!)
  const W=(n,rt,sp,say,h,sh,pn)=>({n,x:rt[0][0],y:rt[0][1],rt,pp:1,rd:1,sp,say,hair:h,shirt:sh,pants:pn});
  MAPS.city.npc=[
    // Bờ Tây — Vỉa hè Đại lộ Ven Sông (đoạn Quảng trường giữa Cầu 2 & Cầu 3, đi uốn đúng theo mép vỉa hè!)
    W('Bảo',GEO.sidewalk(0,0,.54,.74,1,10),23,['Đi bộ đúng làn vỉa hè ven sông vừa mát vừa an toàn!'],'#6b4028','#5a8f58','#2f4157'),
    // Bờ Tây — Vỉa hè Đại lộ Ven Sông (đoạn phía Bắc, giữa Cầu 1 & Cầu 2)
    W('Đạt',GEO.sidewalk(0,0,.22,.44,1,10),22,['Đèn giao thông có đủ ở mọi ngã ba, ngã tư rồi nè!'],'#2b2030','#4f8fb0','#3d526b'),
    // Bờ Tây — Vỉa hè Quảng trường Trung tâm
    W('Nam',[[34.2,33.4],[43.0,33.4]],22,['Quảng trường ven sông gió mát quá!'],'#2b2030','#3d526b','#5b4a52'),
    W('Thảo',[[34.2,44.4],[43.0,44.4]],20,['Tối lên Cầu Vòm Vàng với Cầu LED đẹp lắm!'],'#8c5a3c','#f2b6c8','#3d526b'),
    // Bờ Tây — Vỉa hè Phố Học thuật (Trục Ngang 2 nghiêng nhẹ -> bot đi nghiêng đúng theo vỉa hè!)
    W('Mai Anh',GEO.sidewalk(5,0,.32,.84,-1,10),21,['Thư viện cạnh hồ nước yên tĩnh ghê.'],'#d9a93a','#7a5aa0','#5b4a52'),
    // Bờ Tây — Vỉa hè Phố Café & Showroom (y=64, lề Bắc trước cửa Showroom & Café)
    W('Quân',GEO.sidewalk(9,0,.16,.84,-1,10),20,['Showroom siêu xe ngay mặt tiền vỉa hè này nè!'],'#2b2030','#a84a3e','#3d526b'),
    // Bờ Tây — Vỉa hè Trục Ngang 3 (lề Nam đoạn Bờ Tây)
    W('Nhi',GEO.sidewalk(6,0,.20,.84,1,10),21,['Chốt CSGT giờ luân phiên đổi chỗ liên tục nha~'],'#6b4028','#f5d86a','#3d526b'),
    // Đảo Công viên Đom đóm (lối đi bộ trong đảo)
    W('Linh',[[56.5,65.2],[65.2,65.2]],19,['Công viên Đom đóm trên đảo đẹp nhất lúc tối~'],'#a84a3e','#f4efe6','#3d526b'),
    // Bờ Đông — Vỉa hè Đại lộ Xuyên Tâm CHÉO (đi nghiêng đúng theo làn vỉa hè đường chéo!)
    W('Huy',GEO.sidewalk(2,0,.58,.82,-1,10),22,['Vỉa hè Đại lộ Xuyên Tâm rộng rãi, đi đúng làn thích thật!'],'#3b2a24','#5a8f58','#2f4157'),
    // Bờ Đông — Vỉa hè Khu dân cư Nhà số 01–03 (lề Bắc sát cửa nhà)
    W('Phúc',GEO.sidewalk(12,0,.10,.38,-1,8),21,['Khu Nhà số 01–06 chia lô sát vỉa hè gọn gàng quá!'],'#3b2a24','#d9803a','#2f4157'),
    W('Minh Thư',GEO.sidewalk(12,0,.52,.88,-1,8),21,['Nhà nào cũng xoay đúng chiều đường, nhìn đã ghê!'],'#6b4028','#f2b6c8','#3d526b'),
    // Bờ Đông — Vỉa hè Đại lộ Ven Biển (đi uốn lượn đúng theo làn vỉa hè sát bãi cát!)
    W('Ngọc',GEO.sidewalk(3,0,.44,.68,-1,10),20,['Đi dạo trên vỉa hè Đại lộ Ven Biển nghe tiếng sóng thích quá!'],'#6b4028','#4f8fb0','#8c5a3c')
  ];
}

/* ===== PHƯƠNG TIỆN: ô tô, xe máy, xe buýt, xe đầu kéo — làn phải, dừng đèn đỏ, nhường người, còi riêng từng loại ===== */
const VD={car:{h:[60,32],v:[36,42],a:30,b:20,f:420,l:.16,s:62,r:30},moto:{h:[34,26],v:[18,34],a:17,b:14,f:780,l:.1,s:84,r:25},bus:{h:[104,42],v:[40,64],a:52,b:30,f:300,l:.32,s:50,r:7},truck:{h:[148,44],v:[44,84],a:74,b:38,f:210,l:.42,s:44,r:7}}; // kích thước sprite [rộng,cao], nửa dài theo trục ngang a / dọc b, tiếng còi, tốc độ
const DRW={
 car:{h(g,c){OL(g,2,12,56,14,c);OL(g,14,3,30,11,c);R(g,17,5,11,7,'#cfe6ee');R(g,30,5,11,7,'#cfe6ee');R(g,2,22,56,2,'rgba(0,0,0,.18)');disc(g,14,26,4,OUT);disc(g,46,26,4,OUT);disc(g,14,26,2,'#8f877a');disc(g,46,26,2,'#8f877a');R(g,56,16,3,3,'#ffe6a0');R(g,1,16,2,3,'#e8503a')}, // ô tô nhìn ngang
  v(g,c,d){const S=d=='S';OL(g,3,14,30,22,c);OL(g,7,4,22,14,c);R(g,9,6,18,8,S?'#cfe6ee':'#8fb0bf');R(g,2,31,6,8,OUT);R(g,28,31,6,8,OUT);R(g,6,27,6,S?4:3,S?'#ffe6a0':'#e8503a');R(g,24,27,6,S?4:3,S?'#ffe6a0':'#e8503a')}}, // ô tô nhìn trước/sau
 moto:{h(g,c){disc(g,6,20,5,OUT);disc(g,6,20,3,'#8f877a');disc(g,28,20,5,OUT);disc(g,28,20,3,'#8f877a');OL(g,9,12,17,7,c);R(g,9,10,11,3,'#2b2030');R(g,26,8,2,11,'#5b4a52');R(g,24,7,5,2,'#5b4a52');OL(g,12,4,7,9,'#2b3a67');R(g,13,13,6,5,'#3d526b');disc(g,16,3,3,'#f2c76a');R(g,30,12,3,3,'#ffe6a0');R(g,7,13,2,3,'#e8503a')}, // xe máy + người lái đội mũ
  v(g,c,d){const S=d=='S';R(g,7,26,4,8,OUT);R(g,2,17,14,2,'#5b4a52');OL(g,4,8,10,14,'#2b3a67');disc(g,9,6,3,'#f2c76a');R(g,5,22,8,5,c);R(g,6,22,6,3,S?'#ffe6a0':'#e8503a')}},
 bus:{h(g,c){OL(g,2,6,100,28,c);for(let i=0;i<8;i++)R(g,8+i*10,10,8,9,'#cfe6ee');R(g,2,24,100,3,'#f4efe6');R(g,92,10,9,14,'#cfe6ee');R(g,60,10,8,22,'#8fb0bf');disc(g,22,36,5,OUT);disc(g,22,36,2,'#8f877a');disc(g,82,36,5,OUT);disc(g,82,36,2,'#8f877a');R(g,101,26,3,4,'#ffe6a0');R(g,1,26,2,4,'#e8503a')}, // xe buýt dài, hàng cửa sổ
  v(g,c,d){const S=d=='S';OL(g,3,4,34,56,c);R(g,6,6,28,22,'#e6edf5');R(g,6,28,28,1,OUT);R(g,7,31,26,13,S?'#cfe6ee':'#8fb0bf');R(g,4,46,32,5,'#5b4a52');R(g,6,46,5,3,S?'#ffe6a0':'#e8503a');R(g,29,46,5,3,S?'#ffe6a0':'#e8503a');R(g,2,54,7,9,OUT);R(g,31,54,7,9,OUT)}},
 truck:{h(g,c,k){OL(g,2,4,92,32,k);for(let i=0;i<12;i++)R(g,6+i*7,6,1,28,'rgba(0,0,0,.15)');OL(g,98,12,42,24,c);R(g,126,15,11,10,'#cfe6ee');R(g,102,4,3,10,'#8f877a');R(g,2,36,140,3,'#3b3640');[20,34,48,108,130].forEach(x=>{disc(g,x,38,5,OUT);disc(g,x,38,2,'#8f877a')});R(g,141,28,3,4,'#ffe6a0');R(g,1,28,2,4,'#e8503a')}, // xe đầu kéo: cabin + container dài
  v(g,c,d,k){const S=d=='S';if(S){OL(g,4,2,36,52,k);for(let i=0;i<6;i++)R(g,6+i*6,4,1,48,'rgba(0,0,0,.15)');OL(g,5,46,34,32,c);R(g,9,52,26,11,'#cfe6ee');R(g,6,70,32,5,'#5b4a52');R(g,8,70,5,3,'#ffe6a0');R(g,31,70,5,3,'#ffe6a0');R(g,3,74,7,10,OUT);R(g,34,74,7,10,OUT)}else{OL(g,8,2,28,12,c);OL(g,4,12,36,66,k);R(g,21,14,1,62,'rgba(0,0,0,.25)');R(g,6,70,6,4,'#e8503a');R(g,32,70,6,4,'#e8503a');R(g,3,74,7,10,OUT);R(g,34,74,7,10,OUT)}}}}; // nhìn trước thấy cabin, nhìn sau thấy cửa container
const CARS={C:{},
 spr(c,d){const h=d=='E'||d=='W',k=c.ty+c.col+c.c2+d;if(this.C[k])return this.C[k];const D=VD[c.ty],[w,ht]=h?D.h:D.v,[cv,g]=mk(w,ht);
  DRW[c.ty][h?'h':'v'](g,c.col,h?c.c2:d,h?0:c.c2);if(d=='W'){const[c2,g2]=mk(w,ht);g2.translate(w,0);g2.scale(-1,1);g2.drawImage(cv,0,0);return this.C[k]=c2}
  return this.C[k]=cv},
 syncPos(c){
  const q=GEO.sampleRoute(c.rt,c.dist,c.dr,c.lane);
  c.x=q.x;c.y=q.y;c.dx=q.dx;c.dy=q.dy;
  const D=VD[c.ty],h=Math.abs(c.dx)>=Math.abs(c.dy);
  c.ax=h?'h':'v';c.hl=h?D.a:D.b;c.bo=h?14:D.b;
  c.dir=h?(c.dx>=0?'E':'W'):(c.dy>=0?'S':'N');
 },
 step(m,dt,E){
  const p=E.p,rts=GEO.initRoutes();
  const pv=window.HAN_DRIVE&&window.HAN_DRIVE.v&&window.HAN_DRIVE.v.map==m.id?window.HAN_DRIVE.v:null;
  m.cars.forEach(c=>{
   const rt=rts[c.rt],st=GEO.TL.state(E.t,c.ax).st;
   let v=c.mx,blk=0;
   // 1. Dừng đèn vàng/đỏ CHỈ tại các ngã tư trọng điểm có đèn (tl:1); ngã ba / giao lộ nhỏ chạy thoáng
   if(st){
    for(let ii=0;ii<GEO.INTERS.length;ii++){
     const it=GEO.INTERS[ii];if(!it.tl)continue;const ix=it.x*T,iy=it.y*T;
     const rx=ix-c.x,ry=iy-c.y,fwd=rx*c.dx+ry*c.dy,lat=Math.abs(rx*(-c.dy)+ry*c.dx);
     if(lat<42&&fwd>c.hl+22&&fwd<c.hl+96){
      const dStop=fwd-(c.hl+36);
      v=Math.min(v,dStop<4?0:dStop*1.6);
      break;
     }
    }
   }
   // 2. Bám đuôi sát nhau hơn trên cùng làn phải (khoảng cách gọn thực tế!)
   m.cars.forEach(o=>{
    if(o==c||o.rt!=c.rt||o.dr!=c.dr)return;
    const gap=(o.dist-c.dist)*c.dr,minG=c.hl+o.hl+10;
    if(gap>0&&gap<minG+24)v=Math.min(v,gap<minG?0:o.sp);
   });
   // 3. Nhường người chơi, cư dân và xe người chơi (giữ khoảng cách sát gọn)
   const inFront=(x,y,pad)=>{
    const rx=x-c.x,ry=y-c.y,fwd=rx*c.dx+ry*c.dy,lat=Math.abs(rx*(-c.dy)+ry*c.dx);
    return fwd>2&&fwd<c.hl+22+(pad||0)&&lat<22+(pad?5:0);
   };
   if(inFront(p.x,p.y-6)||m.ns.some(n=>n.rt&&inFront(n.x,n.y-6))||(pv&&inFront(pv.x,pv.y-6,12))){v=0;blk=1}
   // 4. Cập nhật tốc độ & chạy bám dọc đường cong Bezier
   c.sp=Math.max(0,c.sp+Math.max(-dt*260,Math.min(dt*80,v-c.sp)));
   c.dist+=c.dr*c.sp*dt;
   // 5. Hết tuyến thì quay vòng lại đầu tuyến (chỉ khi đầu tuyến trống để không đè xe)
   if(c.dr>0&&c.dist>=rt.len-16){
    const free=!m.cars.some(o=>o!=c&&o.rt==c.rt&&o.dr==c.dr&&o.dist<c.hl+o.hl+42);
    if(free)c.dist=16;else{c.dist=rt.len-16;c.sp=0}
   }else if(c.dr<0&&c.dist<=16){
    const free=!m.cars.some(o=>o!=c&&o.rt==c.rt&&o.dr==c.dr&&o.dist>rt.len-c.hl-o.hl-42);
    if(free)c.dist=rt.len-16;else{c.dist=16;c.sp=0}
   }
   this.syncPos(c);
   c.bw=blk?(c.bw||0)+dt:0;c.hk=(c.hk||0)-dt;c.hn=(c.hn||0)-dt;
   if((c.bw>1.1||Math.random()<dt*.012)&&c.hk<=0){
    const D=VD[c.ty];c.hk=3+Math.random()*3;c.hn=1.2;
    const d=Math.hypot(c.x-p.x,c.y-p.y);
    if(d<420){const vl=.07*(1-d/420);ITM.snd(D.f,D.l,'square',vl);setTimeout(()=>ITM.snd(D.f,D.l,'square',vl),D.l*1000+70)}
   }
  });
 },
 draw(ctx,c,t,sh){
  const s=this.spr(c,c.dir||'E');
  const baseA=c.dir=='E'?0:(c.dir=='W'?Math.PI:(c.dir=='S'?Math.PI/2:-Math.PI/2));
  const ang=Math.atan2(c.dy||0,c.dx||1);
  const tilt=Math.max(-.55,Math.min(.55,Math.atan2(Math.sin(ang-baseA),Math.cos(ang-baseA))));
  ctx.save();
  ctx.translate(c.x,c.y+c.bo-s.height/2);
  if(Math.abs(tilt)>.04)ctx.rotate(tilt);
  ctx.fillStyle='rgba(20,15,35,0.28)';ctx.beginPath();ctx.ellipse(sh[0]*.3,s.height/2-1,s.width/2-2,4,0,0,6.3);ctx.fill();
  ctx.drawImage(s,-s.width/2,-s.height/2);
  ctx.restore();
  if(c.hn>0){ctx.font="bold 8px  'Segoe UI',Roboto,Arial,sans-serif";ctx.textAlign='center';const y=c.y+c.bo-s.height-4,w=c.ty=='moto'?'Pi pi!':'Tu tu!';ctx.fillStyle=OUT;ctx.fillText(w,c.x+1,y+1);ctx.fillStyle='#f5d86a';ctx.fillText(w,c.x,y)}
 },
 lights(ctx,a,cx,cy,vw,vh,k,lite){
  a.forEach(c=>{
   if(c.x>cx-170&&c.x<cx+vw+170&&c.y>cy-170&&c.y<cy+vh+170){
    LIGHTING.glow(ctx,c.x+c.dx*(c.hl+8),c.y+c.dy*(c.hl+6)-4,c.ty=='moto'?18:26,.5*k,lite);
   }
  });
 }
};

MAPS.city.cars=()=>{
 const C=['#d9803a','#3d7391','#a84a3e','#f2c76a','#5a8f58','#7a5aa0','#e6edf5','#2f8f83','#c0504a','#4f8fb0'],K=['#e6edf5','#4f8fb0','#d9a93a','#8c5a3c'],a=[];
 const rts=GEO.initRoutes();let i=0;
 // Phân bổ xe đều trên cả 7 tuyến đại lộ cong & 4 cây cầu — 100% đúng làn phải!
 [
  [4, 1, 22, [['car',.14],['moto',.20],['car',.48],['moto',.54],['bus',.78]]],   // Cầu 2 Đèn LED: Tây -> Đông (đi sát theo đoàn)
  [4,-1, 22, [['moto',.22],['car',.28],['moto',.56],['truck',.84]]],             // Cầu 2 Đèn LED: Đông -> Tây
  [5, 1, 22, [['moto',.18],['car',.25],['moto',.62],['car',.69]]],               // Cầu 3 Vòm Vàng: Tây -> Đông
  [5,-1, 22, [['car',.28],['moto',.34],['bus',.74]]],                            // Cầu 3 Vòm Vàng: Đông -> Tây
  [6, 1, 22, [['car',.24],['moto',.30],['truck',.68]]],                          // Cầu 4 Đại lộ Nam: Tây -> Đông
  [6,-1, 22, [['moto',.34],['car',.40],['bus',.78]]],                            // Cầu 4 Đại lộ Nam: Đông -> Tây
  [3, 1, 18, [['car',.28],['moto',.35],['car',.74]]],                            // Cầu 1 Bắc: Tây -> Đông
  [0, 1, 22, [['moto',.16],['car',.22],['moto',.56],['car',.62]]],               // Đại lộ Ven Sông Tây: Bắc -> Nam
  [0,-1, 22, [['car',.34],['moto',.40],['car',.76]]],                            // Đại lộ Ven Sông Tây: Nam -> Bắc
  [1, 1, 22, [['car',.26],['moto',.32],['car',.66]]],                            // Đại lộ Xuyên Tâm Đông: Bắc -> Nam
  [2, 1, 21, [['car',.20],['moto',.26],['car',.60]]],                            // Đại lộ Ven Biển Đông: Bắc -> Nam
  [2,-1, 21, [['moto',.38],['car',.44],['moto',.80]]]                            // Đại lộ Ven Biển Đông: Nam -> Bắc
 ].forEach(([rt,dr,lane,L])=>L.forEach(([ty,frac])=>{
  const D=VD[ty],n=i++;
  const c={ty,rt,dr,lane,dist:rts[rt].len*frac,sp:0,mx:D.s+(n*13%D.r),col:C[n%C.length],c2:K[n%K.length],ax:'h',hl:D.a,bo:14,x:0,y:0,dx:1,dy:0,dir:'E'};
  CARS.syncPos(c);a.push(c);
 }));
 return a;
};