'use strict';
/* ===== 12. ĐÊM KHUYA YÊN TĨNH (21H) · CÔNG TẮC ĐIỆN TỪNG PHÒNG · LÒ SƯỞI ĐỐT CỦI PHÒNG KHÁCH · CỐP XE & CÂN TRỌNG LƯỢNG ===== */
(()=>{
  const LKEY='han_room_lights_v1';
  const FKEY='han_fireplace_v1';
  const TRKEY='han_trunk_v1';
  // Quầy củi: bãi phía nam lối gạch của market_hq (vị trí ưu tiên, được kiểm tra lại khi nạp map)
  const WOOD_SHOP_TX=15.0, WOOD_SHOP_TY=79.0;
  const WOOD_PILES=[[57.5,69.5],[14.5,52.0],[21.2,21.5],[82.8,34.8]];
  const MARKET_ACCESS=[7.5,73.8,11.4,2.8]; // [x,y,w,h], khớp ACCESS_WAYS trước cửa market_hq
  const FP_LOW=15; // % củi bắt đầu cảnh báo

  /* --- 0. TRẠNG THÁI LƯU TRỮ: CÔNG TẮC ĐIỆN, LÒ SƯỞI & CỦI, CỐP XE --- */
  let roomLights={}; // {'0:1': 1, '0:hall': 1, ...}
  try{const s=JSON.parse(localStorage.getItem(LKEY)||'{}');if(s&&typeof s==='object')roomLights=s}catch(e){}
  const saveLights=()=>{try{localStorage.setItem(LKEY,JSON.stringify(roomLights))}catch(e){}};
  const isRoomLit=(f,rid)=>{const k=f+':'+rid;return roomLights[k]===undefined?1:!!roomLights[k]};
  const setRoomLit=(f,rid,v)=>{roomLights[f+':'+rid]=v?1:0;saveLights()};

  let fpState={fuel:55,lit:1,woodBag:2}; // fuel 0..100, lit 0/1, woodBag = số bó củi mang theo người
  try{
    const s=JSON.parse(localStorage.getItem(FKEY)||'null');
    if(s&&typeof s==='object'){
      fpState.fuel=Math.max(0,Math.min(100,+s.fuel||0));
      fpState.lit=s.lit?1:0;
      fpState.woodBag=Math.max(0,Math.min(20,s.woodBag|0));
      fpState.warned=s.warned?1:0;
    }
  }catch(e){}
  const saveFp=()=>{try{localStorage.setItem(FKEY,JSON.stringify(fpState))}catch(e){}};

  let trunks={}; // {vehId: [{id, itemId, kg, n}]}
  try{const s=JSON.parse(localStorage.getItem(TRKEY)||'{}');if(s&&typeof s==='object')trunks=s}catch(e){}
  const saveTrunks=()=>{try{localStorage.setItem(TRKEY,JSON.stringify(trunks))}catch(e){}};

  /* --- 1. THÊM VẬT PHẨM BÓ CỦI KHÔ VÀO KHO ĐỒ --- */
  if(typeof SH!=='undefined'&&typeof ITEMS_CATALOG!=='undefined'){
    SH.wood=g=>{
      OL(g,2,7,10,5,'#7c4a26');OL(g,3,4,8,4,'#9a5f32');
      R(g,3,8,8,1,'#b57948');R(g,4,5,6,1,'#c98c58');
      R(g,6,4,2,8,'#d9a93a'); // dây buộc bó củi
    };
    ITEMS_CATALOG.firewood=I('Bó củi khô (12kg)','misc','wood',[],'Bó củi khô thơm mùi gỗ thông — đem về bỏ vào Lò sưởi nhé! 🪵');
  }

  /* --- 2. ĐÊM KHUYA TỪ 21:00 – 05:30: ÍT XE CỘ, ĐƯỜNG IM RU, NHÀ KINH DOANH TẮT ĐIỆN (CÂY THÔNG & ĐÈN ĐƯỜNG VẪN SÁNG) --- */
  function isLateNight(){
    if(LIGHTING.mode==='day'||LIGHTING.mode==='sunset')return false;
    if(LIGHTING.mode==='night')return true;
    const h=window.HAN_CLOCK?window.HAN_CLOCK.hour():(new Date().getHours()+new Date().getMinutes()/60);
    return h>=21||h<5.5;
  }

  // Các công trình kinh doanh đóng cửa & tắt điện sau 21:00 (Bệnh viện, CSGT, Cứu hỏa, Mini 24/7, Khách sạn, Chung cư, Nhà dân, Cây thông, Đèn đường vẫn sáng!)
  const CLOSED_NIGHT=new Set([
    'bld','showroom','admin_hq','bank_hq','cinema_hq','billiards_hq',
    'market_hq','hr_hq','fishing_hq','school_hq','pet_shop','ski_booth','wood_shop',
    'han_cinema_bld','supply_depot_bld','vet_clinic_wing','gs_front','culture_center_bld','realestate_court_bld'
  ]);

  function withQuietNight(m,fn){
    if(!isLateNight()||!m||m.id!=='city')return fn();
    const origCars=m.cars,origNs=m.ns;
    // Giữ lại chỉ ~15% xe cộ (1/6 số xe) chạy lác đác và không bấm còi ồn ào
    if(origCars&&origCars.length){
      m.cars=origCars.filter((c,idx)=>{
        if(idx%6===0){c.hk=99;c.hn=0;return true}
        return false;
      });
    }
    // Ẩn bớt người đi dạo vỉa hè (n.rt) sau 21h để đường phố vắng vẻ yên tĩnh, vẫn giữ bạn đồng hành [K]
    if(origNs&&origNs.length){
      m.ns=origNs.filter(n=>n._multiMember||!n.rt);
    }
    try{return fn()}finally{
      if(origCars)m.cars=origCars;
      if(origNs)m.ns=origNs;
    }
  }

  /* --- 3. VẬT THỂ MỚI: CÔNG TẮC ĐIỆN, LÒ SƯỞI, ĐỐNG CỦI RỪNG & QUẦY BÁN CỦI --- */
  KIND.light_switch={
    w:16,h:24,col:null,dyn:1,
    act:'toggle_room_light',lab:'Bật / Tắt công tắc điện phòng 💡',
    d(g,o){
      const on=isRoomLit(o.o.f,o.o.rid);
      OL(g,3,4,10,16,'#e2e8f0');R(g,4,5,8,14,'#f8fafc');
      // Nút gạt công tắc (lên = bật, xuống = tắt) + đèn LED báo trạng thái
      OL(g,6,on?7:11,4,5,on?'#fde047':'#94a3b8');
      R(g,7,on?14:7,2,2,on?'#22c55e':'#ef4444');
    }
  };

  KIND.fireplace={
    w:66,h:64,col:[30,12],sh:22,dyn:1,
    act:'open_fireplace',lab:'Lò sưởi phòng khách 🔥 (Bỏ củi / Châm lửa)',
    d(g,o,t){
      const burning=fpState.lit&&fpState.fuel>0;
      // Ống khói & thân lò sưởi gạch đỏ ấm áp + bệ lò gỗ sồi
      OL(g,12,2,42,18,'#9a4a3a');R(g,14,4,38,14,'#b45b47');
      OL(g,4,18,58,44,'#8c4234');
      for(let y=22;y<60;y+=7){
        R(g,6,y,54,1,'#632c22');
        for(let x=10+((y/7|0)%2)*8;x<56;x+=16)R(g,x,y,1,7,'#632c22');
      }
      // Thanh gỗ ngang trên mặt lò + tất Noel treo trang trí!
      OL(g,2,16,62,6,'#6b4028');R(g,3,17,60,2,'#a66d46');
      // 3 chiếc tất Giáng Sinh đỏ-trắng treo trên bệ lò
      [12,29,46].forEach((sx,i)=>{
        OL(g,sx,21,7,9,i===1?'#16a34a':'#dc2626');R(g,sx,21,7,2,'#ffffff');R(g,sx+2,27,7,3,i===1?'#16a34a':'#dc2626');
      });
      // Hốc lò sưởi
      OL(g,14,32,38,28,'#1c1917');R(g,16,34,34,24,'#292524');
      // Đống củi bên trong lò
      if(fpState.fuel>0){
        OL(g,20,50,26,6,'#78350f');OL(g,24,47,18,5,'#92400e');
      }
      // Ngọn lửa bập bùng khi đang đốt
      if(burning){
        const f=(t*12|0)%3;
        for(let i=0;i<5;i++){
          const fx=21+i*5,fh=9+((i*5+f*4)%10);
          R(g,fx,52-fh,5,fh,'#ef4444');
          R(g,fx+1,52-fh+3,3,Math.max(2,fh-4),'#f97316');
          R(g,fx+2,52-fh+6,2,Math.max(2,fh-7),'#fef08a');
        }
      }
      // Thanh báo lượng củi mini ngay chân lò
      R(g,14,61,38,3,'#1e293b');
      R(g,14,61,Math.round(38*(fpState.fuel/100)),3,fpState.fuel>25?'#f97316':'#ef4444');
    }
  };

  KIND.wood_pile={
    w:46,h:34,col:[18,8],sh:14,
    act:'gather_wood',lab:'Chặt / Nhặt 1 bó củi khô 🪵 (Miễn phí · 12kg)',
    d(g){
      // Đống gỗ tròn xếp chồng phủ chút tuyết trắng + chiếc rìu cắm bên cạnh
      OL(g,4,18,32,12,'#6b4028');OL(g,8,11,24,9,'#8c5a3c');OL(g,13,6,14,7,'#a66d46');
      [9,17,25,31].forEach(x=>{disc(g,x,24,3,'#d9a070');disc(g,x,24,1,'#6b4028')});
      [13,21,27].forEach(x=>{disc(g,x,15,3,'#e3b488');disc(g,x,15,1,'#6b4028')});
      R(g,13,5,14,2,'#eef7ff'); // tuyết phủ nhẹ
      // Rìu bổ củi
      R(g,36,12,2,18,'#b58059');OL(g,33,10,8,5,'#94a3b8');R(g,39,10,2,5,'#e2e8f0');
    }
  };

  KIND.wood_shop={
    w:96,h:78,col:[42,14],sh:30,lt:[0,-36,75,.5],
    act:'open_wood_shop',lab:'Quầy Bán Củi Sưởi 🪵 (25 Xu/bó)',
    d(g){
      OL(g,8,28,80,46,'#78350f');R(g,10,30,76,4,'#92400e');
      OL(g,14,42,68,28,'#451a03');
      // 3 kệ xếp củi khô
      for(let y=46;y<=62;y+=8)for(let x=18;x<=72;x+=10){disc(g,x,y,3,'#d9a070');disc(g,x,y,1,'#78350f')}
      OL(g,2,14,92,16,'#9a3412');R(g,4,14,88,5,'#f8fcff');
      OL(g,18,2,60,13,'#1e293b');g.font="bold 8px 'Segoe UI',Arial,sans-serif";g.textAlign='center';g.fillStyle='#fde047';
      g.fillText('🪵 CỦI SƯỞI · 25XU',48,11);
    }
  };

  /* --- 4. TỰ ĐỘNG GẮN CÔNG TẮC ĐIỆN CHO TỪNG PHÒNG + LÒ SƯỞI & CÂY THÔNG PHÒNG KHÁCH + ĐỐNG CỦI NGOÀI PHỐ --- */
  function readHomeRooms(f){
    try{
      const d=JSON.parse(localStorage.getItem('han_build')||'null');
      const rs=(d&&d.home&&Array.isArray(d.home.rooms))?d.home.rooms:[];
      return rs.filter(r=>r.floor===f);
    }catch(e){return[]}
  }

  /* Tìm chỗ đặt không đè đường/nước/va chạm/công trình/bãi đỗ. Tọa độ theo Ô, m.sol theo PIXEL.
     Giả định CITY.isRoad/isWater nhận Ô; bãi đỗ và lô đất dạng {x,y,w,h} hoặc [x,y,w,h]. */
  const hitR=(a,b)=>a[0]<b[2]&&a[2]>b[0]&&a[1]<b[3]&&a[3]>b[1];
  const xywh=e=>{
    if(!e)return null;
    const a=Array.isArray(e)?e:(e.rc||[e.tx??e.x,e.ty??e.y,e.w,e.h]);
    return a.slice(0,4).every(Number.isFinite)?[a[0],a[1],a[0]+a[2],a[1]+a[3]]:null;
  };
  function freeSpot(m,k,px,py){
    const K=KIND[k];if(!K)return[px,py];
    const geo=typeof GEO!=='undefined'?GEO:{};
    const C=typeof CITY!=='undefined'?CITY:{};
    const blocked=[MARKET_ACCESS,...Object.values(window.ACCESS_WAYS||{}),
      ...Object.values(geo.PARKING||{}),...Object.values(geo.PLOTS||{})].map(xywh).filter(Boolean);
    m.sol.forEach(c=>blocked.push([c[0]/T,c[1]/T,c[2]/T,c[3]/T]));
    m.objs.forEach(o=>{ // cả phần hình của công trình lớn, không chỉ vùng va chạm
      const w=o.w||(KIND[o.k]&&KIND[o.k].w),h=o.h||(KIND[o.k]&&KIND[o.k].h);
      if(w>=96&&h)blocked.push([(o.x-w/2)/T,(o.y-h)/T,(o.x+w/2)/T,o.y/T]);
    });
    const free=(tx,ty)=>{
      const f=[tx+.5-K.w/2/T,ty+1-K.h/T,tx+.5+K.w/2/T,ty+1];
      if(blocked.some(r=>hitR(f,r)))return false;
      for(let i=0;i<=8;i++)for(let j=0;j<=8;j++){
        const x=f[0]+(f[2]-f[0])*i/8,y=f[1]+(f[3]-f[1])*j/8;
        if((C.isRoad&&C.isRoad(x,y))||(C.isWater&&C.isWater(x,y)))return false;
      }
      return true;
    };
    const offs=[];
    for(let i=-16;i<=16;i++)for(let j=-16;j<=16;j++)offs.push([i/2,j/2]);
    offs.sort((a,b)=>Math.hypot(...a)-Math.hypot(...b));
    const o=offs.find(([dx,dy])=>free(px+dx,py+dy));
    if(!o){console.warn('[M12] Không tìm được chỗ trống cho '+k+' quanh',px,py);return[px,py]}
    if(o[0]||o[1])console.info('[M12] '+k+' dời ('+px+', '+py+') → ('+(px+o[0])+', '+(py+o[1])+')');
    return[px+o[0],py+o[1]];
  }

  function injectHomeAndWood(m){
    if(!m)return;
    m.objs=m.objs.filter(o=>!(o.o&&o.o._m12));
    m.lights=m.lights.filter(l=>!l._m12);
    m.sol=m.sol.filter(c=>!c._m12);

    const place=(k,tx,ty,extra)=>{
      const K=KIND[k];if(!K)return null;
      const ob={k,x:(tx+.5)*T,y:(ty+1)*T,o:Object.assign({_m12:1},extra||{}),w:K.w,h:K.h};
      m.objs.push(ob);
      if(K.col){const c=[ob.x-K.col[0],ob.y-K.col[1],ob.x+K.col[0],ob.y];c._m12=1;m.sol.push(c)}
      if(K.lt)m.lights.push({x:ob.x+K.lt[0],y:ob.y+K.lt[1],r:K.lt[2],a:K.lt[3],_m12:1});
      return ob;
    };

    if(m.id==='city'){
      // 4 điểm lấy củi miễn phí (Công viên, gần Cứu hỏa, ven hồ, gần Nhà số 01) + Quầy bán củi
      WOOD_PILES.forEach(([x,y])=>place('wood_pile',...freeSpot(m,'wood_pile',x,y)));
      place('wood_shop',...freeSpot(m,'wood_shop',WOOD_SHOP_TX,WOOD_SHOP_TY));
      return;
    }

    if(m.id.startsWith('home')){
      const f=+m.id.slice(4)||0;
      const rooms=readHomeRooms(f);
      // 1. Gắn công tắc điện cho hành lang / sảnh chính
      place('light_switch',f===0?11.6:13.5,f===0?15.6:8.2,{f,rid:'hall',rn:f===0?'Sảnh & Hành lang':'Hành lang T'+(f+1)});
      // 2. Gắn công tắc điện riêng cho TỪNG PHÒNG (ngay bên trong sát tường cửa phòng)
      rooms.forEach(r=>{
        const swX=Math.min(r.x+r.w-1.0,r.x+.75);
        const swY=r.y+1.15;
        place('light_switch',swX,swY,{f,rid:String(r.id),rn:'Phòng #'+(r.id)});
      });
      // 3. Tầng 1 (home0): Đặt Lò sưởi đốt củi + Cây thông Noel & Quà trong Phòng khách!
      if(f===0){
        const liv=rooms.find(r=>r.funcId===3)||rooms[0];
        if(liv){
          const fx=liv.x+liv.w/2-.5,fy=liv.y+.85;
          place('fireplace',fx,fy,{rid:String(liv.id)});
          place('xmas_tree_mini',liv.x+liv.w-1.35,liv.y+1.25);
          place('xmas_gifts',liv.x+liv.w-2.4,liv.y+2.0);
        }else{
          place('fireplace',10.5,11.2,{rid:'hall'});
        }
      }
    }
  }

  const _ld12=ENGINE.load;
  ENGINE.load=function(id,...a){
    _ld12.call(this,id,...a);
    injectHomeAndWood(this.m);
  };

  /* --- 5. CỐP XE & CÂN TRỌNG LƯỢNG CHO 18 XE --- */
  const CAP_BY_KIND={
    pkl:    {maxKg:15,  maxSlots:2,  label:'Cốp nhỏ (PKL)'},
    scooter:{maxKg:22,  maxSlots:3,  label:'Cốp yên tay ga'},
    super:  {maxKg:70,  maxSlots:5,  label:'Cốp trước siêu xe'},
    mini:   {maxKg:85,  maxSlots:6,  label:'Cốp xe điện mini'},
    conv:   {maxKg:95,  maxSlots:6,  label:'Cốp xe mui trần'},
    sport:  {maxKg:115, maxSlots:7,  label:'Cốp xe thể thao'},
    sedan:  {maxKg:165, maxSlots:9,  label:'Cốp Sedan rộng'},
    lux:    {maxKg:220, maxSlots:12, label:'Cốp Xe Chủ tịch'},
    rolls:  {maxKg:260, maxSlots:14, label:'Cốp Rolls-Royce'},
    suv:    {maxKg:320, maxSlots:16, label:'Cốp SUV Siêu rộng'}
  };
  const ITEM_KG={
    firewood:12, guitar:5, desk_lamp:3.5, camera:2.5, teapot:2.5,
    first_aid:4, med_kit:2, fishing_rod:3, umbrella_hand:1.5,
    fresh_fish:4, fresh_meat:4.5, veggies:3, tray:2,
    book_math:1.5, book_physics:1.5, book_chem:1.5, book_lit:1.5, book_eng:2, book_manga:1, book_secret:1
  };
  const weightOf=id=>{
    if(ITEM_KG[id]!=null)return ITEM_KG[id];
    const c=typeof CI==='function'?CI(id):null;
    if(!c)return 1;
    if(c.g==='drink')return 0.8;
    if(c.g==='food')return 1.0;
    if(c.g==='light')return 2.0;
    return 1.5;
  };
  function curVeh(){
    const drv=window.HAN_DRIVE;
    if(!drv||!drv.v||!drv.spec)return null;
    const sp=drv.spec();if(!sp)return null;
    const cap=CAP_BY_KIND[sp.k]||{maxKg:120,maxSlots:8,label:'Cốp xe'};
    const list=trunks[sp.id]||(trunks[sp.id]=[]);
    const usedKg=list.reduce((s,x)=>s+(+x.kg||1),0);
    return{sp,cap,list,usedKg:+usedKg.toFixed(1),usedSlots:list.length};
  }
  function nearCarOrInCar(){
    const drv=window.HAN_DRIVE;
    if(!drv||!drv.v)return false;
    if(drv.inCar)return true;
    return ENGINE.m&&drv.v.map===ENGINE.m.id&&Math.hypot(ENGINE.p.x-drv.v.x,ENGINE.p.y-drv.v.y)<=92;
  }
  function addToTrunk(itemId,silent){
    const info=curVeh();
    if(!info){UI.toast('Bạn chưa gọi xe nào! Mở 🔑 Xe để chọn xe trước.');return false}
    const kg=weightOf(itemId);
    const n=(typeof CI==='function'&&CI(itemId))?CI(itemId).n:itemId;
    if(info.usedSlots>=info.cap.maxSlots){
      ITM.snd(190,.16,'sawtooth',.08);
      UI.toast('⚠️ Xe '+info.sp.n+' đã HẾT CHỖ rồi! ('+info.usedSlots+'/'+info.cap.maxSlots+' ô — hãy lấy bớt đồ hoặc đổi xe cốp lớn hơn)');
      return false;
    }
    if(info.usedKg+kg>info.cap.maxKg+0.001){
      ITM.snd(190,.16,'sawtooth',.08);
      UI.toast('⚠️ Xe '+info.sp.n+' QUÁ TẢI trọng lượng rồi! ('+info.usedKg+' + '+kg+' > '+info.cap.maxKg+' kg)');
      return false;
    }
    info.list.push({uid:'t'+Date.now()+'_'+(Math.random()*999|0),itemId,kg,n});
    saveTrunks();
    ITM.snd(540,.08,'triangle',.07);
    if(!silent)UI.toast('📦 Đã bỏ '+n+' ('+kg+' kg) lên '+info.sp.n+'!');
    syncTrunkBadge();
    return true;
  }

  /* --- 6. GIAO DIỆN MODAL: CỐP XE & CÂN TRỌNG LƯỢNG + LÒ SƯỞI ĐỐT CỦI --- */
  const mCss=document.createElement('style');
  mCss.textContent=
    '#m12Modal{position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);z-index:33;display:none;width:min(500px,94vw);'+
    'max-height:84vh;overflow:auto;background:rgba(28,22,40,.98);border:2px solid #d9a93a;box-shadow:0 0 0 2px #2b2030,0 18px 46px rgba(0,0,0,.82);'+
    'border-radius:8px;padding:12px 14px;color:#fff4de;font-size:12px}'+
    '#m12Modal h3{margin:0 0 8px;color:#f5d86a;font-size:14px;display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid rgba(217,169,58,.35);padding-bottom:6px}'+
    '#m12Modal .mbar{height:12px;background:#1a1524;border:1.5px solid #524866;border-radius:6px;overflow:hidden;margin:6px 0}'+
    '#m12Modal .mbar i{display:block;height:100%;transition:width .2s}'+
    '#m12Modal .mrow{display:flex;gap:6px;flex-wrap:wrap;margin:7px 0;align-items:center}'+
    '#m12Modal .mitem{display:flex;justify-content:space-between;align-items:center;gap:8px;background:rgba(54,42,68,.78);border:1px solid rgba(217,169,58,.35);border-radius:5px;padding:6px 8px;margin:4px 0}'+
    '#m12Modal .warn{background:rgba(153,27,27,.45);border:1.5px solid #ef4444;border-radius:5px;padding:7px 9px;color:#fecaca;margin:6px 0;font-weight:bold}';
  document.head.append(mCss);

  const mModal=document.createElement('div');
  mModal.id='m12Modal';mModal.className='bx';mModal.setAttribute('role','dialog');
  document.body.append(mModal);
  const closeM12=()=>{mModal.style.display='none';document.body.classList.remove('modal-open')};
  addEventListener('keydown',e=>{if(e.key==='Escape'&&mModal.style.display==='block')closeM12()});

  function openTrunkModal(){
    const info=curVeh();
    if(!info){UI.toast('Chưa có xe! Bấm 🔑 Xe để gọi xe trước.');return}
    if(!nearCarOrInCar()){
      UI.toast('Hãy lại gần xe '+info.sp.n+' (hoặc lên xe) rồi mở Cốp xe nhé!');
      return;
    }
    ENGINE.keys={};
    mModal.style.display='block';
    document.body.classList.add('modal-open');
    const pct=Math.min(100,Math.round((info.usedKg/info.cap.maxKg)*100));
    const barCol=pct>=90?'#ef4444':(pct>=65?'#f59e0b':'#22c55e');
    const full=(info.usedSlots>=info.cap.maxSlots)||(info.usedKg>=info.cap.maxKg);

    let html='<h3><span>📦 CỐP XE & CÂN TRỌNG LƯỢNG · '+info.sp.n+'</span><button id="m12X">✕ Đóng</button></h3>';
    html+='<div style="opacity:.85">'+info.cap.label+' · Chỗ chứa: <b>'+info.usedSlots+' / '+info.cap.maxSlots+' ô</b> · Trọng lượng: <b>'+info.usedKg+' / '+info.cap.maxKg+' kg</b> ('+pct+'%)</div>';
    html+='<div class="mbar"><i style="width:'+pct+'%;background:'+barCol+'"></i></div>';
    if(full){
      html+='<div class="warn">⚠️ XE ĐÃ HẾT CHỖ RỒI! Cốp đã đầy ô hoặc chạm ngưỡng tải trọng tối đa ('+info.cap.maxKg+' kg). Hãy lấy bớt đồ xuống hoặc đổi xe cốp rộng hơn (như Volvo XC90: 320 kg).</div>';
    }
    html+='<div style="margin-top:8px;color:#f5d86a;font-weight:bold">📥 Bỏ đồ lên xe:</div><div class="mrow">';
    if(ITM.held){
      const hn=CI(ITM.held.itemId)?CI(ITM.held.itemId).n:ITM.held.itemId;
      const hkg=weightOf(ITM.held.itemId);
      html+='<button id="tkPutHeld" class="on">📥 Bỏ món đang cầm: '+hn+' ('+hkg+' kg)</button>';
    }else{
      html+='<span style="opacity:.75">Tay đang trống (cầm đồ hoặc nhặt củi để bỏ lên xe)</span>';
    }
    if(fpState.woodBag>0){
      html+='<button id="tkPutWood" class="on">🪵 Bỏ 1 bó củi (12 kg) · Túi có '+fpState.woodBag+'</button>';
      if(fpState.woodBag>1)html+='<button id="tkPutAllWood">🪵 Bỏ hết củi lên xe</button>';
    }
    html+='</div>';

    html+='<div style="margin-top:10px;color:#f5d86a;font-weight:bold">📋 Đồ đang chở trên xe ('+info.list.length+'):</div>';
    if(!info.list.length){
      html+='<div style="opacity:.75;padding:6px 0">Cốp xe đang trống. Bạn có thể đi chặt củi hoặc mua đồ rồi chất lên xe chở về Nhà số 01!</div>';
    }else{
      info.list.forEach((it,idx)=>{
        html+='<div class="mitem"><span>📦 <b>'+it.n+'</b> <small style="opacity:.8">('+it.kg+' kg)</small></span>'+
          '<button class="tkTake" data-i="'+idx+'">📤 Lấy xuống</button></div>';
      });
    }
    mModal.innerHTML=html;
    $('#m12X').onclick=closeM12;
    if($('#tkPutHeld'))$('#tkPutHeld').onclick=()=>{
      if(!ITM.held)return;
      if(addToTrunk(ITM.held.itemId,false)){ITM.held=null;openTrunkModal()}
    };
    if($('#tkPutWood'))$('#tkPutWood').onclick=()=>{
      if(fpState.woodBag<=0)return;
      if(addToTrunk('firewood',false)){fpState.woodBag--;saveFp();openTrunkModal()}
    };
    if($('#tkPutAllWood'))$('#tkPutAllWood').onclick=()=>{
      let moved=0;
      while(fpState.woodBag>0){
        if(!addToTrunk('firewood',true))break;
        fpState.woodBag--;moved++;
      }
      saveFp();
      if(moved)UI.toast('🪵 Đã chất '+moved+' bó củi lên xe!');
      openTrunkModal();
    };
    mModal.querySelectorAll('.tkTake').forEach(b=>b.onclick=()=>{
      const idx=+b.dataset.i,it=info.list[idx];if(!it)return;
      if(it.itemId==='firewood'){
        info.list.splice(idx,1);saveTrunks();
        fpState.woodBag=Math.min(20,fpState.woodBag+1);saveFp();
        ITM.snd(620,.08,'triangle',.07);
        UI.toast('🪵 Đã lấy 1 bó củi vào túi (hiện có '+fpState.woodBag+' bó)!');
      }else{
        if(ITM.held){UI.toast('Tay đang cầm đồ — bấm [Q] cất/bỏ bớt trước khi lấy món này!');return}
        info.list.splice(idx,1);saveTrunks();
        ITM.give(it.itemId);
      }
      syncTrunkBadge();openTrunkModal();
    });
  }

  function openFireplaceModal(){
    ENGINE.keys={};
    mModal.style.display='block';
    document.body.classList.add('modal-open');
    const pct=Math.round(fpState.fuel);
    const burning=fpState.lit&&fpState.fuel>0;
    const heldWood=!!(ITM.held&&ITM.held.itemId==='firewood');
    const vehInfo=curVeh();
    const trunkWood=vehInfo?vehInfo.list.filter(x=>x.itemId==='firewood').length:0;
    const xu=window.HAN_WALLET?window.HAN_WALLET.get():0;

    let html='<h3><span>🔥 LÒ SƯỞI PHÒNG KHÁCH · NHÀ SỐ 01</span><button id="m12X">✕ Đóng</button></h3>';
    html+='<div>Trạng thái: <b style="color:'+(burning?'#fb923c':'#94a3b8')+'">'+(burning?'🔥 Đang cháy ấm áp (hồi năng lượng)':'🌑 Đang tắt')+'</b> · Lượng củi: <b>'+pct+'%</b></div>';
    html+='<div class="mbar"><i style="width:'+pct+'%;background:'+(pct>25?'linear-gradient(90deg,#ea580c,#facc15)':'#ef4444')+'"></i></div>';
    if(fpState.fuel<=0){
      html+='<div class="warn">🪵 Lò sưởi đã HẾT CỦI! Hãy tự đi chặt củi miễn phí ngoài phố (Công viên Đom Đóm, Ven hồ, gần Nhà số 01) hoặc mua củi ở Quầy Củi / mua nhanh bên dưới.</div>';
    }
    html+='<div style="opacity:.88;margin:4px 0">🪵 Củi bạn đang có: <b>'+fpState.woodBag+' bó</b> trong túi'+(heldWood?' + <b>1 bó</b> trên tay':'')+(trunkWood?' + <b>'+trunkWood+' bó</b> trong cốp xe':'')+' · Ví: <b>'+xu+' Xu</b></div>';
    html+='<div class="mrow">'+
      '<button id="fpAddBag" class="on">🪵 Bỏ 1 bó củi vào lò (+35%)</button>'+
      '<button id="fpToggle">'+(burning?'💧 Dập lửa':'🔥 Châm lửa')+'</button>'+
      '<button id="fpBuy">🛒 Mua 1 bó củi (25 Xu)</button></div>';
    html+='<div style="opacity:.75;font-size:11px;margin-top:4px">💡 Mẹo: Khi đi lấy nhiều củi ngoài Công viên, hãy bỏ củi vào <b>📦 Cốp xe [T]</b> để chở một chuyến về Nhà số 01!</div>';
    mModal.innerHTML=html;

    $('#m12X').onclick=closeM12;
    $('#fpAddBag').onclick=()=>{
      if(fpState.fuel>=99){UI.toast('🔥 Lò sưởi đã đầy củi rồi!');return}
      if(heldWood){ITM.held=null}
      else if(fpState.woodBag>0){fpState.woodBag--}
      else if(trunkWood>0&&vehInfo){
        const idx=vehInfo.list.findIndex(x=>x.itemId==='firewood');
        if(idx>=0){vehInfo.list.splice(idx,1);saveTrunks();syncTrunkBadge()}
      }else{
        UI.toast('🪵 Bạn đã hết củi! Ra đống củi gần Nhà số 01 để nhặt miễn phí hoặc bấm Mua củi (25 Xu).');
        return;
      }
      fpState.fuel=Math.min(100,fpState.fuel+35);
      fpState.lit=1;saveFp();
      ITM.snd(420,.14,'triangle',.09);ITM.burst(10,'✦','#fb923c');
      UI.toast('🔥 Đã thêm củi vào Lò sưởi! Ngọn lửa bùng ấm áp khắp phòng khách.');
      openFireplaceModal();
    };
    $('#fpToggle').onclick=()=>{
      if(!fpState.lit&&fpState.fuel<=0){UI.toast('🪵 Cần bỏ củi vào lò trước khi châm lửa!');return}
      fpState.lit=fpState.lit?0:1;saveFp();
      ITM.snd(fpState.lit?580:240,.1,'sine',.07);
      openFireplaceModal();
    };
    $('#fpBuy').onclick=()=>{
      if(window.HAN_WALLET&&!window.HAN_WALLET.spend(25,'Mua 1 bó củi sưởi 🪵'))return;
      fpState.woodBag=Math.min(20,fpState.woodBag+1);saveFp();
      ITM.snd(680,.09,'triangle',.08);
      UI.toast('🪵 Đã mua +1 bó củi khô (25 Xu)!');
      openFireplaceModal();
    };
  }

  /* --- 7. GẮN NÚT BỎ ĐỒ LÊN XE (📦 CỐP) TRÊN THANH LÁI XE #spd & PHÍM TẮT [T] --- */
  const bTrunk=document.createElement('button');
  bTrunk.id='bTrunk';bTrunk.title='Mở Cốp xe & Cân trọng lượng [T]';bTrunk.textContent='📦 Cốp';
  bTrunk.onclick=openTrunkModal;
  if($('#spd .sb'))$('#spd .sb').insertBefore(bTrunk,$('#bE'));

  const topTrunkBtn=document.createElement('button');
  topTrunkBtn.id='topTrunkBtn';topTrunkBtn.title='Mở Cốp xe & Cân trọng lượng [T]';topTrunkBtn.textContent='📦 Cốp';
  topTrunkBtn.onclick=openTrunkModal;
  if($('#ctl'))$('#ctl').appendChild(topTrunkBtn);

  function syncTrunkBadge(){
    const info=curVeh();
    if(!info)return;
    const lbl='📦 '+Math.round(info.usedKg)+'/'+info.cap.maxKg+'kg';
    bTrunk.textContent=lbl;
    topTrunkBtn.textContent=lbl;
    bTrunk.classList.toggle('on',info.usedSlots>=info.cap.maxSlots||info.usedKg>=info.cap.maxKg);
  }
  syncTrunkBadge();

  addEventListener('keydown',e=>{
    if(e.ctrlKey||e.metaKey||e.altKey)return;
    if(e.repeat||e.target.tagName==='INPUT'||e.target.tagName==='TEXTAREA'||e.target.tagName==='SELECT'||e.target.isContentEditable||WMAP.on())return;
    const k=e.key.length===1?e.key.toLowerCase():e.key;
    if(k==='t'){if(nearCarOrInCar())openTrunkModal();return}
    if(k==='o'&&ENGINE.m&&ENGINE.m.id.startsWith('home')){
      // Phím nhanh [O]: bật/tắt công tắc điện của phòng đang đứng
      const f=+ENGINE.m.id.slice(4)||0,px=ENGINE.p.x/T,py=ENGINE.p.y/T;
      const rooms=readHomeRooms(f);
      const r=rooms.find(rm=>px>=rm.x&&px<rm.x+rm.w&&py>=rm.y&&py<rm.y+rm.h);
      const rid=r?String(r.id):'hall';
      const nw=!isRoomLit(f,rid);
      setRoomLit(f,rid,nw);
      ITM.snd(nw?760:380,.06,'square',.06);
      UI.toast((nw?'💡 Đã bật điện ':'🌑 Đã tắt điện ')+(r?'Phòng #'+r.id:'Sảnh & Hành lang'));
    }
  });

  /* --- 8. HOOK ENGINE.update, ENGINE.hit, ENGINE.draw, ENGINE.use --- */
  const _hit12=ENGINE.hit;
  ENGINE.hit=function(x,y){
    return withQuietNight(this.m,()=>_hit12.call(this,x,y));
  };

  /* Cảnh báo lò sưởi sắp cạn: nhãn nhỏ trên thanh #ctl + toast một lần mỗi đợt */
  const fpBadge=document.createElement('button');
  fpBadge.id='fpLowBadge';fpBadge.style.display='none';
  fpBadge.onclick=()=>UI.toast('🪵 Thêm củi tại lò sưởi ở Nhà số 01. Lấy củi ở đống củi hoặc Quầy Củi.');
  if($('#ctl'))$('#ctl').appendChild(fpBadge);
  function syncFpWarn(){
    const low=fpState.fuel<FP_LOW;
    fpBadge.style.display=low?'':'none';
    if(low){
      const lbl=fpState.fuel>0?'🔥 Củi '+Math.ceil(fpState.fuel)+'%':'🪵 Hết củi';
      if(fpBadge.textContent!==lbl)fpBadge.textContent=lbl;
    }
    if(low&&fpState.lit&&fpState.fuel>0&&!fpState.warned){
      fpState.warned=1;saveFp();
      UI.toast('⚠️ Lò sưởi sắp cạn củi (dưới '+FP_LOW+'%). Hãy thêm củi!');
    }else if(!low&&fpState.warned){fpState.warned=0;saveFp()}
  }

  let fpSaveT=0,weightSpdTick=0;
  const _upd12=ENGINE.update;
  ENGINE.update=function(dt){
    const m=this.m;
    const res=withQuietNight(m,()=>_upd12.call(this,dt));
    // Đốt củi lò sưởi theo thời gian & hồi năng lượng khi đứng sưởi ấm
    if(fpState.lit&&fpState.fuel>0){
      const blizz=!!(window.HAN_XMAS&&window.HAN_XMAS.isBlizzard&&window.HAN_XMAS.isBlizzard());
      fpState.fuel=Math.max(0,fpState.fuel-dt*(blizz?.65:.40));
      if(fpState.fuel<=0){
        fpState.lit=0;saveFp();
        if(m&&m.id==='home0')UI.toast('🪵 Lò sưởi đã hết củi và tắt! Hãy thêm củi hoặc đi chặt/mua thêm củi.');
      }else if((fpSaveT+=dt)>=6){fpSaveT=0;saveFp()}
    }
    // Xe chở nặng (>70% tải trọng) chạy hơi đầm hơn một chút & cập nhật nhãn cân nặng
    if((weightSpdTick+=dt)>=0.6){
      weightSpdTick=0;syncTrunkBadge();syncFpWarn();
    }
    const drv=window.HAN_DRIVE;
    if(drv&&drv.inCar&&drv.v){
      const info=curVeh();
      if(info&&info.usedKg>info.cap.maxKg*.7){
        const drag=1-Math.min(.14,(info.usedKg/info.cap.maxKg-.7)*.45)*dt*2;
        drv.v.spd*=drag;
      }
    }
    return res;
  };

  const _draw12=ENGINE.draw;
  ENGINE.draw=function(){
    const m=this.m;
    const late=isLateNight()&&m&&m.id==='city';
    // Tắt đèn cửa sổ & ánh sáng biển hiệu các nhà kinh doanh sau 21:00 (giữ nguyên đèn đường, cây thông, bệnh viện, CSGT, Mini 24/7, nhà dân)
    let savedWins=null,savedLights=null;
    if(late){
      savedWins=[];
      m.objs.forEach(o=>{
        if(o.k==='bld'&&o.wins&&o.wins.length){savedWins.push([o,o.wins]);o.wins=[]}
      });
      savedLights=m.lights;
      const closedObjs=m.objs.filter(o=>CLOSED_NIGHT.has(o.k));
      m.lights=savedLights.filter(l=>{
        if(l._xmas)return true; // Cây thông Noel luôn sáng!
        return !closedObjs.some(o=>Math.abs(l.x-o.x)<75&&Math.abs(l.y-(o.y-60))<95);
      });
    }
    try{
      withQuietNight(m,()=>_draw12.call(this));
    }finally{
      if(savedWins)savedWins.forEach(([o,w])=>{o.wins=w});
      if(savedLights)m.lights=savedLights;
    }

    if(!m)return;
    const scX=cv.width/VW,scY=cv.height/VH,cx=this.cam.x|0,cy=this.cam.y|0;
    ctx.save();
    ctx.setTransform(scX,0,0,scY,0,0);
    ctx.translate(-cx,-cy);

    // 1. Phủ màn tối nhẹ + chữ "Đóng cửa (21h)" cho các nhà kinh doanh đã tắt điện sau 21:00
    if(late){
      m.objs.forEach(o=>{
        if(!CLOSED_NIGHT.has(o.k))return;
        const w=o.w||160,h=o.h||160;
        if(o.x+w/2<cx||o.x-w/2>cx+VW||o.y<cy||o.y-h>cy+VH)return;
        ctx.fillStyle='rgba(10,14,32,0.42)';
        ctx.fillRect(o.x-w/2+6,o.y-h+36,w-12,h-40);
      });
    }

    // 2. Trong Nhà số 01: Vẽ hiệu ứng TẮT ĐÈN TỪNG PHÒNG + Ánh sáng ấm Lò sưởi + LED trạng thái đồ điện
    if(m.id.startsWith('home')){
      const f=+m.id.slice(4)||0;
      const rooms=readHomeRooms(f);
      // Nếu công tắc hành lang/sảnh đang tắt -> phủ mờ hành lang (trừ các phòng đang bật)
      if(!isRoomLit(f,'hall')){
        ctx.save();
        ctx.beginPath();
        ctx.rect(T,2*T,(m.d.w-2)*T,(m.d.h-3)*T);
        rooms.forEach(r=>{ctx.rect(r.x*T,r.y*T,r.w*T,r.h*T)});
        ctx.fillStyle='rgba(10,14,32,0.58)';
        ctx.fill('evenodd');
        ctx.restore();
      }
      // Phủ tối từng phòng có công tắc đang TẮT
      rooms.forEach(r=>{
        if(isRoomLit(f,String(r.id)))return;
        ctx.fillStyle='rgba(10,14,34,0.64)';
        ctx.fillRect(r.x*T,r.y*T,r.w*T,r.h*T);
      });
      // Ánh lửa cam ấm áp tỏa từ Lò sưởi phòng khách khi đang cháy
      if(f===0&&fpState.lit&&fpState.fuel>0){
        const fp=m.objs.find(o=>o.k==='fireplace');
        if(fp){
          ctx.save();
          ctx.globalCompositeOperation='lighter';
          const rGlow=82+Math.sin(this.t*9)*6;
          const gr=ctx.createRadialGradient(fp.x,fp.y-14,4,fp.x,fp.y-14,rGlow);
          gr.addColorStop(0,'rgba(255,160,60,0.52)');
          gr.addColorStop(.55,'rgba(255,110,35,0.22)');
          gr.addColorStop(1,'rgba(255,90,20,0)');
          ctx.fillStyle=gr;ctx.fillRect(fp.x-rGlow,fp.y-14-rGlow,rGlow*2,rGlow*2);
          ctx.restore();
        }
      }
    }
    ctx.restore();
  };

  const _tg12=ENGINE.tg;
  ENGINE.tg=function(){
    const base=_tg12.call(this);
    if(base&&base.t==='veh'){
      const info=curVeh();
      if(info)base.l='Lái '+info.sp.n+' · [T] Cốp ('+info.usedKg+'/'+info.cap.maxKg+'kg)';
    }
    return base;
  };

  const _use12=ENGINE.use;
  ENGINE.use=function(){
    const t=this.tg();
    if(t&&t.t==='act'&&KIND[t.o.k]){
      const ac=KIND[t.o.k].act;
      if(ac==='toggle_room_light'){
        const {f,rid,rn}=t.o.o;
        const nw=!isRoomLit(f,rid);
        setRoomLit(f,rid,nw);
        ITM.snd(nw?760:380,.06,'square',.06);
        UI.toast((nw?'💡 Đã bật công tắc điện ':'🌑 Đã tắt công tắc điện ')+rn+'!');
        return;
      }
      if(ac==='open_fireplace'){openFireplaceModal();return}
      if(ac==='gather_wood'){
        if(fpState.woodBag>=20){UI.toast('🪵 Túi đã đầy 20 bó củi! Hãy bỏ bớt vào 📦 Cốp xe [T] hoặc mang về Lò sưởi.');return}
        fpState.woodBag++;saveFp();
        ITM.snd(260,.08,'triangle',.09);setTimeout(()=>ITM.snd(340,.08,'triangle',.08),90);
        ITM.burst(8,'🪵','#d9a070');
        UI.toast('🪵 Đã chặt & nhặt +1 bó củi khô (Túi: '+fpState.woodBag+' bó · Bấm [T] để chất lên xe!)');
        return;
      }
      if(ac==='open_wood_shop'){
        if(fpState.woodBag>=20){UI.toast('🪵 Túi đã đầy 20 bó củi rồi! Bỏ bớt lên 📦 Cốp xe [T] nhé.');return}
        if(window.HAN_WALLET&&!window.HAN_WALLET.spend(25,'Mua 1 bó củi khô tại Quầy Củi 🪵'))return;
        fpState.woodBag++;saveFp();
        ITM.snd(680,.09,'triangle',.08);
        UI.toast('🪵 Đã mua +1 bó củi khô (25 Xu · Túi: '+fpState.woodBag+' bó)!');
        return;
      }
    }
    return _use12.call(this);
  };

  if(ENGINE.m)injectHomeAndWood(ENGINE.m);
  window.HAN_HOME_LIFE={
    isLateNight,
    openTrunk:openTrunkModal,
    openFireplace:openFireplaceModal,
    trunkInfo:curVeh,
    woodBag:()=>fpState.woodBag
  };
})();