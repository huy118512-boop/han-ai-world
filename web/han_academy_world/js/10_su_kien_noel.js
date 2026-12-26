'use strict';
/* ===== 10. MÙA NOEL V2: TUYẾT WORLD-SPACE · ĐƯỜNG & ĐẤT PHỦ TUYẾT · SÔNG ĐÓNG BĂNG TRƯỢT BĂNG · ĐỒI TRƯỢT TUYẾT · XE ỦI TUYẾT · CÂY NOEL BỰ KHẮP KHU VỰC + TREO GHI CHÚ & TRANG TRÍ NHÀ SỐ 01 · BÃO TUYẾT 10 NGÀY/LẦN ===== */
(()=>{
  const XKEY='han_xmas_on';
  const DKEY='han_xmas_day_total';
  const TKEY='han_xmas_tree_cfg_v1';
  let xmasOn=true;
  const SL={x0:102.6,x1:107.6,y0:18.2,y1:26.5}; // khung dốc Slalom (ô), kết thúc ở 26.5 để tránh Trạm Bảo vệ Biển (106,30)
  const XMAS_LIGHTS_ONLY=true; // true: khi file 23 ở chế độ xmas_ny thì file này chỉ vẽ dây đèn
  const PLOW_CURFEW=true; // true: ẩn xe ủi tuyết khi có bão tuyết
  try{if(localStorage.getItem(XKEY)==='0')xmasOn=false}catch(e){}

  /* --- 0. CẤU HÌNH TRANG TRÍ CÂY NOEL NHÀ SỐ 01 & GHI CHÚ ĐIỀU ƯỚC --- */
  const TREE_THEMES=[
    {id:0,n:'Cổ điển Đỏ – Vàng',cols:['#ef4444','#f5d86a','#22c55e','#ffffff'],gar:'#f5d86a'},
    {id:1,n:'Băng giá Xanh – Trắng',cols:['#38bdf8','#e0f2fe','#93c5fd','#ffffff'],gar:'#bae6fd'},
    {id:2,n:'Pastel Cầu vồng',cols:['#f472b6','#fde047','#67e8f9','#c084fc'],gar:'#fbcfe8'},
    {id:3,n:'Hoàng gia Tím – Vàng',cols:['#a855f7','#f5d86a','#f43f5e','#fef08a'],gar:'#fde047'}
  ];
  const TOPPERS=['⭐ Ngôi sao vàng','❄️ Bông tuyết băng','🎀 Nơ đỏ khổng lồ'];
  let treeCfg={theme:0,topper:0,lights:1,snow:1,notes:['Chúc cả thành phố Giáng Sinh vui vẻ! 🎄','Mong năm mới học giỏi & thật nhiều Xu! ✨']};
  try{
    const s=JSON.parse(localStorage.getItem(TKEY)||'null');
    if(s&&typeof s==='object'){
      treeCfg.theme=Math.max(0,Math.min(3,s.theme|0));
      treeCfg.topper=Math.max(0,Math.min(2,s.topper|0));
      treeCfg.lights=s.lights===0?0:1;
      treeCfg.snow=s.snow===0?0:1;
      if(Array.isArray(s.notes))treeCfg.notes=s.notes.slice(0,12).map(x=>String(x).slice(0,80));
    }
  }catch(e){}
  const saveTreeCfg=()=>{try{localStorage.setItem(TKEY,JSON.stringify(treeCfg))}catch(e){}};

  /* --- 1. CHU KỲ 10 NGÀY CÓ 1 NGÀY BÃO TUYẾT & LỆNH CẤM DÂN RA ĐƯỜNG --- */
  let dayTotal=1;
  try{const d=parseInt(localStorage.getItem(DKEY)||'1',10);if(d>=1&&isFinite(d))dayTotal=d}catch(e){}
  let forceBlizz=false;
  let wasBlizz=false;
  let blizzBannerDismissed=false;
  let coldToastCd=0;

  const isBlizzard=()=>xmasOn&&(forceBlizz||(dayTotal%10===0));
  const saveDay=()=>{try{localStorage.setItem(DKEY,String(dayTotal))}catch(e){}};

  const bCss=document.createElement('style');
  bCss.textContent=
    '#blizzBar{position:fixed;top:52px;left:50%;transform:translateX(-50%);z-index:16;display:none;align-items:center;gap:8px;'+
    'max-width:min(620px,calc(100vw - 20px));padding:6px 11px;background:rgba(127,29,29,.94);color:#fff4de;'+
    'border:2px solid #fde047;box-shadow:0 0 0 2px #1e293b,0 10px 28px rgba(0,0,0,.65);border-radius:6px;font-size:12px;line-height:1.35}'+
    '#blizzBar b{color:#fde047}#blizzBar button{padding:2px 7px;font-size:11px;background:#7f1d1d;border-color:#fde047;flex:none}'+
    '#xmasTreeModal{position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);z-index:32;display:none;width:min(480px,94vw);'+
    'max-height:84vh;overflow:auto;background:rgba(28,22,40,.98);border:2px solid #d9a93a;box-shadow:0 0 0 2px #2b2030,0 18px 46px rgba(0,0,0,.8);'+
    'border-radius:8px;padding:12px 14px;color:#fff4de;font-size:12px}'+
    '#xmasTreeModal h3{margin:0 0 8px;color:#f5d86a;font-size:14px;display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid rgba(217,169,58,.35);padding-bottom:6px}'+
    '#xmasTreeModal .xrow{display:flex;gap:6px;flex-wrap:wrap;margin:6px 0}'+
    '#xmasTreeModal .xnote{display:flex;justify-content:space-between;align-items:center;gap:8px;background:rgba(56,44,72,.75);border:1px solid rgba(245,216,106,.35);border-radius:4px;padding:5px 8px;margin:4px 0}'+
    '#xmasTreeModal input{flex:1;min-width:0;font:inherit;background:#1c1624;color:#fff4de;border:2px solid #d9a93a;border-radius:4px;padding:5px 8px}'+
    'body.modal-open #blizzBar,body.photo-mode #blizzBar{display:none!important}'+
    '@media (pointer:coarse),(max-width:840px){#blizzBar{top:calc(56px + var(--sat,0px));font-size:11.5px;padding:5px 8px}}';
  document.head.append(bCss);

  const blizzBar=document.createElement('div');
  blizzBar.id='blizzBar';
  blizzBar.innerHTML='<span id="blizzTxt"></span><button id="blizzHide" title="Ẩn thông báo">✕</button>';
  document.body.append(blizzBar);
  $('#blizzHide').onclick=()=>{blizzBannerDismissed=true;blizzBar.style.display='none'};

  const treeModal=document.createElement('div');
  treeModal.id='xmasTreeModal';
  treeModal.className='bx';
  treeModal.setAttribute('role','dialog');
  document.body.append(treeModal);

  function closeTreeModal(){
    treeModal.style.display='none';
    document.body.classList.remove('modal-open');
  }

  function openTreeModal(isHomeTree,zoneLabel){
    ENGINE.keys={};
    treeModal.style.display='block';
    document.body.classList.add('modal-open');
    const title=isHomeTree?'🎄 TRANG TRÍ & TREO GHI CHÚ · CÂY NOEL NHÀ SỐ 01':('🎄 CÂY THÔNG NOEL · '+(zoneLabel||'QUẢNG TRƯỜNG'));
    let html='<h3><span>'+title+'</span><button id="xtClose">✕ Đóng</button></h3>';
    html+='<div class="xrow"><button id="xtPlay" class="on">🎵 Phát nhạc Jingle Bells</button></div>';
    if(isHomeTree){
      html+='<div style="margin-top:8px;color:#f5d86a;font-weight:bold">🎨 Chủ đề màu châu & dây đèn:</div><div class="xrow">';
      TREE_THEMES.forEach(th=>{
        html+='<button class="xtTheme '+(treeCfg.theme===th.id?'on':'')+'" data-id="'+th.id+'">'+th.n+'</button>';
      });
      html+='</div><div style="margin-top:8px;color:#f5d86a;font-weight:bold">✨ Đỉnh cây & Hiệu ứng:</div><div class="xrow">';
      TOPPERS.forEach((tp,i)=>{
        html+='<button class="xtTop '+(treeCfg.topper===i?'on':'')+'" data-id="'+i+'">'+tp+'</button>';
      });
      html+='<button id="xtLt" class="'+(treeCfg.lights?'on':'')+'">💡 Đèn nháy: '+(treeCfg.lights?'Bật':'Tắt')+'</button>';
      html+='<button id="xtSn" class="'+(treeCfg.snow?'on':'')+'">❄️ Tuyết phủ: '+(treeCfg.snow?'Bật':'Tắt')+'</button></div>';
    }
    html+='<div style="margin-top:10px;color:#f5d86a;font-weight:bold">📝 Treo ghi chú / Điều ước lên cây Noel ('+treeCfg.notes.length+'/12):</div>';
    html+='<div class="xrow"><input id="xtIn" maxlength="80" placeholder="Viết lời chúc hoặc điều ước Giáng Sinh..."><button id="xtAdd" class="on">📌 Treo lên cây</button></div>';
    if(!treeCfg.notes.length){
      html+='<div style="opacity:.75;padding:4px 0">Chưa có ghi chú nào. Hãy viết điều ước đầu tiên treo lên cây nhé!</div>';
    }else{
      treeCfg.notes.forEach((nt,i)=>{
        const safe=nt.replace(/[<>&"]/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;'}[c]));
        html+='<div class="xnote"><span>🏷️ '+safe+'</span><button class="xtDel" data-i="'+i+'" title="Gỡ ghi chú">✕</button></div>';
      });
    }
    treeModal.innerHTML=html;
    $('#xtClose').onclick=closeTreeModal;
    $('#xtPlay').onclick=()=>playJingleBells();
    treeModal.querySelectorAll('.xtTheme').forEach(b=>b.onclick=()=>{treeCfg.theme=+b.dataset.id;saveTreeCfg();openTreeModal(isHomeTree,zoneLabel)});
    treeModal.querySelectorAll('.xtTop').forEach(b=>b.onclick=()=>{treeCfg.topper=+b.dataset.id;saveTreeCfg();openTreeModal(isHomeTree,zoneLabel)});
    if($('#xtLt'))$('#xtLt').onclick=()=>{treeCfg.lights^=1;saveTreeCfg();openTreeModal(isHomeTree,zoneLabel)};
    if($('#xtSn'))$('#xtSn').onclick=()=>{treeCfg.snow^=1;saveTreeCfg();openTreeModal(isHomeTree,zoneLabel)};
    const inp=$('#xtIn');
    inp.onkeydown=inp.onkeyup=e=>{e.stopPropagation();if(e.key==='Enter')$('#xtAdd').click()};
    $('#xtAdd').onclick=()=>{
      const val=(inp.value||'').trim().slice(0,80);
      if(!val)return UI.toast('Hãy viết nội dung ghi chú trước khi treo nhé!');
      if(treeCfg.notes.length>=12)return UI.toast('Cây đã treo đủ 12 ghi chú, hãy gỡ bớt 1 cái nhé!');
      treeCfg.notes.unshift(val);
      saveTreeCfg();
      ITM.snd(740,.08,'triangle',.08);
      ITM.burst(8,'✦','#f5d86a');
      UI.toast('🏷️ Đã treo điều ước lên Cây Thông Noel!');
      openTreeModal(isHomeTree,zoneLabel);
    };
    treeModal.querySelectorAll('.xtDel').forEach(b=>b.onclick=()=>{
      treeCfg.notes.splice(+b.dataset.i,1);
      saveTreeCfg();
      openTreeModal(isHomeTree,zoneLabel);
    });
  }
  addEventListener('keydown',e=>{if(e.key==='Escape'&&treeModal.style.display==='block')closeTreeModal()});

  function playAlertSiren(){
    try{
      ITM.snd(420,.28,'triangle',.08);
      setTimeout(()=>ITM.snd(310,.36,'triangle',.08),320);
      setTimeout(()=>ITM.snd(420,.28,'triangle',.07),740);
    }catch(e){}
  }

  function syncBlizzUI(){
    const on=isBlizzard();
    if(on&&!wasBlizz){
      blizzBannerDismissed=false;
      playAlertSiren();
      UI.toast('🚨 THÔNG BÁO KHẨN: Ngày '+dayTotal+' có Bão Tuyết Cấp 12! Nhà nước cấm cư dân ra đường.');
    }else if(!on&&wasBlizz){
      blizzBar.style.display='none';
      UI.toast('☀️ Bão tuyết đã tan! Cư dân và xe cộ hoạt động trở lại bình thường.');
    }
    wasBlizz=on;

    if(on&&!blizzBannerDismissed){
      $('#blizzTxt').innerHTML='🚨 <b>THÔNG BÁO KHẨN (NGÀY '+dayTotal+'): BÃO TUYẾT CẤP 12</b> — Nhà nước <b>cấm toàn bộ cư dân & xe cộ ra đường</b>. Bạn vẫn có thể tự do ra ngoài thám hiểm!';
      blizzBar.style.display='flex';
    }else{
      blizzBar.style.display='none';
    }

    const bBtn=$('#setBlizz'),bInfo=$('#setBlizzInfo');
    if(bBtn){
      bBtn.textContent=on?'☀️ Tắt Bão tuyết':'🌪️ Thử Bão ngay';
      bBtn.classList.toggle('on',on);
    }
    if(bInfo){
      const rem=(10-(dayTotal%10))%10;
      bInfo.textContent=on
        ?('Đang Bão Tuyết (Ngày '+dayTotal+') — Cấm cư dân ra đường')
        :('Ngày '+dayTotal+' · Còn '+(rem||10)+' ngày nữa tới ngày Bão tuyết');
    }
  }

  if(window.HAN_CLOCK){
    const clk=window.HAN_CLOCK;
    const _adv=clk.advance.bind(clk);
    clk.advance=function(mins){
      const roll=Math.floor((this.min+mins)/1440);
      _adv(mins);
      if(roll>0){dayTotal+=roll;saveDay();syncBlizzUI()}
    };
    const _next=clk.nextDay.bind(clk);
    clk.nextDay=function(){dayTotal++;saveDay();_next();syncBlizzUI()};
    const _syncClk=clk.syncUI.bind(clk);
    clk.syncUI=function(){
      _syncClk();
      const p=$('#clkPill');
      if(p){
        const raw=p.textContent.replace(/^(\S+\s+)/,'');
        p.textContent=(isBlizzard()?'🌪️ ':'📅 ')+'N'+dayTotal+' · '+raw;
      }
    };
    clk.syncUI();
  }

  /* --- 2. MÓN ĂN/UỐNG NOEL + NHẠC CHUÔNG JINGLE BELLS --- */
  if(typeof SH!=='undefined'&&typeof ITEMS_CATALOG!=='undefined'){
    SH.cocoa=g=>{OL(g,3,5,7,7,'#c0392b');R(g,4,6,5,2,'#5c3317');R(g,5,5,2,2,'#fff');R(g,7,6,2,1,'#fff');R(g,10,7,2,3,'#c0392b');R(g,5,1,1,3,'#e2e8f0');R(g,7,2,1,3,'#e2e8f0')};
    SH.ccane=g=>{OL(g,6,2,3,10,'#ffffff');R(g,6,2,3,2,'#ef4444');R(g,6,6,3,2,'#ef4444');R(g,6,10,3,2,'#ef4444');OL(g,4,2,3,3,'#ef4444');R(g,4,3,2,2,'#fff')};
    SH.ylog=g=>{OL(g,2,5,10,7,'#5c3317');R(g,3,5,8,2,'#f8fafc');R(g,5,7,1,4,'#3e200d');R(g,8,7,1,4,'#3e200d');R(g,6,4,2,2,'#ef4444');R(g,8,4,2,1,'#22c55e')};
    ITEMS_CATALOG.hot_cocoa=I('Ca cao nóng Noel','drink','cocoa',[],'Ca cao nóng kẹo dẻo, ấm sực mùa đông! ☕❄️');
    ITEMS_CATALOG.candy_cane=I('Kẹo gậy Giáng Sinh','food','ccane',[],'Kẹo bạc hà ngọt mát, đúng vị Noel! 🍬');
    ITEMS_CATALOG.yule_log=I('Bánh khúc cây Noel','food','ylog',[],'Bánh khúc cây sô-cô-la thơm lừng! 🍰🎄');
  }

  let jingleCd=0;
  function playJingleBells(){
    if(ENGINE.t<jingleCd)return;
    jingleCd=ENGINE.t+3.2;
    const notes=[[659,.16],[659,.16],[659,.34],[659,.16],[659,.16],[659,.34],[659,.16],[784,.16],[523,.22],[587,.12],[659,.45]];
    let delay=0;
    notes.forEach(([f,d])=>{setTimeout(()=>ITM.snd(f,d,'triangle',.09),delay*1000);delay+=d+.04});
    ITM.burst(12,'✦','#f5d86a');
    UI.toast('🎄 Jingle Bells! Chúc bạn một mùa Giáng Sinh an lành! ✨');
  }

  /* --- 3. BỀ MẶT TUYẾT TRẮNG TOÀN THÀNH PHỐ, ĐƯỜNG CÓ TUYẾT & SÔNG ĐÓNG BĂNG (BAKE TRÊN CHUNK -> 60 FPS) --- */
  function isFrozenRiver(wx,wy){
    return xmasOn&&CITY.surfAt(wx,wy)===4&&wx>12&&wx<104.5*T&&wy>12&&wy<94.5*T;
  }

  const _origChunk=CITY.chunk;
  CITY.chunk=function(m,i,j){
    const c=_origChunk.call(this,m,i,j);
    if(!xmasOn||c._xmasBaked)return c;
    c._xmasBaked=true;
    const hd=!ENGINE.lite(),CS=hd?2:1,P=this.C*T,ox=i*P,oy=j*P;
    const s=c.getContext('2d');
    const rnd=RNG(i*733+j*911+2026);
    s.save();
    s.setTransform(CS,0,0,CS,0,0);
    // Phủ tuyết & đóng băng theo lưới 8px (đúng độ phân giải surface mask!)
    for(let ly=0;ly<P;ly+=8){
      for(let lx=0;lx<P;lx+=8){
        const wx=ox+lx+4,wy=oy+ly+4,sf=this.surfAt(wx,wy);
        if(sf===0){
          // Cỏ -> Phủ tuyết trắng muốt có độ nổi sáng tối nhẹ
          const n=(wx*7+wy*13)%11;
          s.fillStyle=n<2?'#d6e8f7':(n<6?'#e8f3fc':'#f2f8fd');
          s.fillRect(lx,ly,8,8);
          if(n===0){s.fillStyle='#ffffff';s.fillRect(lx+2,ly+2,3,2)}
        }else if(sf===2){
          // Vỉa hè / Quảng trường -> phủ lớp sương tuyết mịn (giữ thấy mạch đá)
          s.fillStyle='rgba(236,246,255,0.62)';
          s.fillRect(lx,ly,8,8);
        }else if(sf===3){
          // Bãi cát phía Đông -> Đồi tuyết trắng mịn cho khu trượt tuyết
          s.fillStyle='rgba(240,248,255,0.82)';
          s.fillRect(lx,ly,8,8);
        }else if(sf===1){
          // Mặt đường nhựa -> phủ tuyết mỏng + vệt tuyết trắng bám lề đường
          s.fillStyle='rgba(228,242,255,0.28)';
          s.fillRect(lx,ly,8,8);
          if(((wx*5+wy*3)&7)===0){
            s.fillStyle='rgba(255,255,255,0.52)';
            s.fillRect(lx+1,ly+2,5,2);
          }
        }else if(sf===4&&wx<105*T){
          // Sông & Hồ Tây Bắc -> ĐÓNG BĂNG XANH NGỌC SÁNG BÓNG
          const v=(wx+wy)%24;
          s.fillStyle=v<8?'#b6e3f5':(v<16?'#c8eefc':'#9fd6ee');
          s.fillRect(lx,ly,8,8);
        }
      }
    }
    // Vẽ thêm vệt ánh sáng phản chiếu & vết nứt băng nhỏ trên sông đóng băng
    for(let k=0;k<22;k++){
      const lx=(rnd()*P)|0,ly=(rnd()*P)|0,wx=ox+lx,wy=oy+ly;
      if(this.surfAt(wx,wy)===4&&wx<105*T){
        s.fillStyle='rgba(255,255,255,0.55)';
        s.fillRect(lx,ly,14,1.5);
        s.fillRect(lx+3,ly+3,8,1);
      }
    }
    // Đường trượt tuyết Slalom trên Đồi Tuyết phía Đông (x=103..108, y=18..33)
    s.translate(-ox,-oy);
    if(ox+P>101*T&&ox<110*T&&oy+P>17*T&&oy<35*T){
      const sx0=SL.x0*T,sy0=SL.y0*T,sw=(SL.x1-SL.x0)*T,sh=(SL.y1-SL.y0)*T; // toạ độ và kích thước dốc (px) lấy từ SL
      s.fillStyle='#f8fcff';s.fillRect(sx0,sy0,sw,sh);
      s.strokeStyle='#38bdf8';s.lineWidth=3;s.strokeRect(sx0,sy0,sw,sh);
      // 2 đường ray tuyết song song & vạch đích
      s.strokeStyle='rgba(148,197,235,0.65)';s.lineWidth=2;s.setLineDash([10,8]);
      s.beginPath();s.moveTo(sx0+sw*.35,sy0+16);s.lineTo(sx0+sw*.35,sy0+sh-16);
      s.moveTo(sx0+sw*.65,sy0+16);s.lineTo(sx0+sw*.65,sy0+sh-16);s.stroke();s.setLineDash([]);
      // Vạch xuất phát & vạch đích caro
      for(let x=0;x<sw;x+=12){
        s.fillStyle=(x/12|0)%2?'#dc2626':'#ffffff';
        s.fillRect(sx0+x,sy0+4,12,6);
        s.fillRect(sx0+x,sy0+sh-10,12,6);
      }
      // Cờ slalom đỏ - xanh 2 bên dốc
      for(let fy=20;fy<=SL.y1-1.5;fy+=2.4){ // cắm cờ tới gần vạch đích mới
        const fx=((fy|0)%2)?103.4*T:106.8*T;
        s.fillStyle='#334155';s.fillRect(fx,fy*T-14,2,16);
        s.fillStyle=((fy|0)%2)?'#ef4444':'#2563eb';s.fillRect(fx+2,fy*T-14,10,6);
      }
    }
    s.restore();
    return c;
  };

  function rebakeCityChunks(){
    if(ENGINE.m&&ENGINE.m.ch)ENGINE.m.ch={};
  }

  /* --- 4. CÂY THÔNG NOEL BỰ SIÊU NÉT + CÂY RIÊNG NHÀ SỐ 01 + TRẠM TRƯỢT TUYẾT + BẾN TRƯỢT BĂNG --- */
  function drawRichPine(g,W,H,t,scale,cfg){
    const cx=W>>1;
    const th=TREE_THEMES[(cfg&&cfg.theme)||0]||TREE_THEMES[0];
    const showSnow=!cfg||cfg.snow!==0;
    const showLt=!cfg||cfg.lights!==0;
    const topType=(cfg&&cfg.topper)||0;
    const S=scale||1;

    // Chân gỗ & thân cây to chắc
    const tw=Math.round(18*S),thk=Math.round(22*S);
    OL(g,cx-tw/2,H-thk-4,tw,thk,'#5c351e');
    R(g,cx-tw/2+3,H-thk-2,Math.max(2,tw/4),thk-4,'#8c5a3c');

    // 5 tầng tán thông xòe rộng sắc nét (viền tối + 3 sắc xanh thông + mép tuyết trắng)
    const tiers=S>=1?5:3;
    const yStart=Math.round(22*S),stepY=Math.round(22*S);
    for(let i=0;i<tiers;i++){
      const yTop=yStart+i*stepY;
      const hT=Math.round((28+i*3)*S);
      const halfBot=Math.round((16+i*10)*S);
      for(let row=0;row<hT;row++){
        const frac=(row+2)/hT;
        const hw=Math.max(3,Math.round(frac*halfBot));
        // Tạo răng cưa tự nhiên ở mép cành thông
        const jag=(row%5===4)?2:0;
        R(g,cx-hw-1-jag,yTop+row,hw*2+2+jag*2,1,OUT);
        let col=(row%4===0)?'#2a7a46':((row%2===0)?'#1e5f36':'#164a2a');
        if(showSnow&&row<Math.max(3,Math.round(5*S)))col='#eef7ff';
        R(g,cx-hw-jag,yTop+row,hw*2+jag*2,1,col);
        // Ánh sáng xanh sáng cạnh trái
        if(!showSnow||row>=Math.round(5*S))R(g,cx-hw+2,yTop+row,Math.max(2,hw/2),1,'#2f8b4e');
      }
      // Dây kim tuyến vàng/bạc vắt cong qua từng tầng tán
      if(i>0){
        const gy=yTop+Math.round(hT*.62),gw=Math.round(halfBot*.76);
        for(let gx=-gw;gx<=gw;gx+=3){
          const sag=Math.round(Math.sin(((gx+gw)/(gw*2))*Math.PI)*5*S);
          R(g,cx+gx,gy+sag,2,2,th.gar);
        }
      }
    }

    // Đỉnh cây (Ngôi sao vàng / Bông tuyết băng / Nơ đỏ lớn)
    const sy=Math.round(15*S),pulse=((t*4|0)%2);
    if(topType===1){
      disc(g,cx,sy,Math.round(7*S),pulse?'#e0f2fe':'#38bdf8');
      R(g,cx-1,sy-Math.round(9*S),2,Math.round(18*S),'#ffffff');
      R(g,cx-Math.round(9*S),sy-1,Math.round(18*S),2,'#ffffff');
    }else if(topType===2){
      OL(g,cx-10,sy-5,8,8,'#dc2626');OL(g,cx+2,sy-5,8,8,'#dc2626');
      OL(g,cx-3,sy-4,6,6,'#f5d86a');
    }else{
      disc(g,cx,sy,Math.round(7*S),pulse?'#fff8b8':'#f5d86a');
      R(g,cx-1,sy-Math.round(9*S),2,Math.round(18*S),'#fef08a');
      R(g,cx-Math.round(9*S),sy-1,Math.round(18*S),2,'#fef08a');
    }

    // Châu tròn & Đèn nháy rực rỡ
    const ornPts=[];
    for(let i=0;i<tiers;i++){
      const oy=yStart+i*stepY+Math.round(16*S),span=Math.round((10+i*9)*S),cnt=2+i;
      for(let k=0;k<cnt;k++){
        const ox=cnt===1?cx:Math.round(cx-span+(2*span*k/(cnt-1)));
        ornPts.push([ox,oy+((k&1)?3:-2)]);
      }
    }
    ornPts.forEach(([ox,oy],idx)=>{
      const c=th.cols[(idx+(showLt?(t*2.5|0):0))%th.cols.length];
      disc(g,ox,oy,Math.max(2,Math.round(2.8*S)),OUT);
      disc(g,ox,oy,Math.max(1.5,Math.round(2.2*S)),c);
      R(g,ox-1,oy-1,1,1,'#fff');
    });

    // Thẻ ghi chú điều ước treo lơ lửng trên tán cây!
    const nCount=cfg&&cfg.notes?Math.min(6,cfg.notes.length):0;
    for(let i=0;i<nCount;i++){
      const p=ornPts[(i*3+2)%ornPts.length];
      if(!p)continue;
      OL(g,p[0]-4,p[1]+3,8,6,'#fef3c7');
      R(g,p[0]-2,p[1]+5,4,1,'#b45309');
    }

    // Đống hộp quà to dưới gốc cây
    if(S>=.85){
      OL(g,cx-38,H-18,18,15,'#dc2626');R(g,cx-30,H-18,2,15,'#f5d86a');R(g,cx-38,H-11,18,2,'#f5d86a');
      OL(g,cx+18,H-19,20,16,'#2563eb');R(g,cx+27,H-19,2,16,'#fff');R(g,cx+18,H-12,20,2,'#fff');
      OL(g,cx-14,H-15,16,13,'#16a34a');R(g,cx-7,H-15,2,13,'#ef4444');R(g,cx-14,H-9,16,2,'#ef4444');
      OL(g,cx+4,H-13,13,11,'#a855f7');R(g,cx+10,H-13,2,11,'#fde047');
    }
  }

  KIND.xmas_tree_big={
    w:128,h:172,col:[26,12],sh:46,dyn:1,lt:[0,-78,150,.8],
    act:'xmas_tree_pub',lab:'Ngắm & Treo điều ước lên Cây Thông Noel 🎄',
    d(g,o,t){drawRichPine(g,128,172,t,1.02,{theme:o.o.th||0,topper:o.o.tp||0,lights:1,snow:1,notes:treeCfg.notes})}
  };
  KIND.my_xmas_tree={
    w:112,h:148,col:[22,10],sh:38,dyn:1,lt:[0,-66,130,.75],
    act:'xmas_tree_home',lab:'Trang trí & Treo ghi chú Cây Noel Nhà số 01 🎄',
    d(g,o,t){drawRichPine(g,112,148,t,.86,treeCfg)}
  };
  KIND.xmas_tree_mini={
    w:52,h:76,col:[12,6],sh:18,dyn:1,lt:[0,-36,75,.55],
    act:'xmas_jingle',lab:'Cây Thông Noel mini 🎄',
    d(g,o,t){drawRichPine(g,52,76,t,.48,{theme:0,topper:0,lights:1,snow:1})}
  };
  KIND.snowman={
    w:36,h:48,col:[10,6],sh:12,
    act:'xmas_snowman',lab:'Chạm Người Tuyết ⛄',
    d(g){
      disc(g,18,34,11,OUT);disc(g,18,34,10,'#f1f5f9');disc(g,16,32,6,'#ffffff');
      disc(g,18,19,8,OUT);disc(g,18,19,7,'#f1f5f9');disc(g,16,17,4,'#ffffff');
      R(g,4,26,5,2,'#6b4028');R(g,2,24,3,2,'#6b4028');
      R(g,27,26,5,2,'#6b4028');R(g,31,24,3,2,'#6b4028');
      OL(g,11,24,14,3,'#dc2626');R(g,20,27,3,7,'#dc2626');R(g,20,32,3,1,'#f5d86a');
      R(g,15,17,2,2,OUT);R(g,20,17,2,2,OUT);
      R(g,18,19,6,2,'#f97316');
      R(g,17,32,2,2,OUT);R(g,17,37,2,2,OUT);
      OL(g,10,10,16,2,'#1e293b');OL(g,13,3,10,7,'#1e293b');R(g,13,8,10,2,'#dc2626');
    }
  };
  KIND.xmas_gifts={
    w:44,h:26,col:[16,6],sh:14,
    d(g){
      OL(g,2,11,15,13,'#dc2626');R(g,9,11,2,13,'#f5d86a');R(g,2,16,15,2,'#f5d86a');
      OL(g,16,7,14,17,'#16a34a');R(g,22,7,2,17,'#fff');R(g,16,14,14,2,'#fff');R(g,20,5,6,2,'#ef4444');
      OL(g,29,12,13,12,'#2563eb');R(g,34,12,2,12,'#f5d86a');R(g,29,17,13,2,'#f5d86a');
    }
  };
  KIND.santa_npc={
    w:34,h:48,col:[8,6],sh:10,dyn:1,
    act:'xmas_santa',lab:'Nhận Quà Giáng Sinh từ Ông Già Noel 🎅',
    d(g,o,t){
      const wave=((t*3|0)%2);
      OL(g,12,38,4,8,'#1e2028');OL(g,18,38,4,8,'#1e2028');
      OL(g,9,21,16,18,'#dc2626');R(g,9,36,16,3,'#ffffff');R(g,16,23,2,13,'#ffffff');
      R(g,9,30,16,3,'#1e2028');R(g,15,30,4,3,'#f5d86a');
      OL(g,3,23,6,12,'#92400e');R(g,4,24,4,3,'#f5d86a');
      OL(g,25,21-(wave?4:0),4,8,'#dc2626');R(g,25,20-(wave?4:0),4,2,'#fff');
      OL(g,12,11,10,9,'#f5d3b3');R(g,14,14,1,1,OUT);R(g,19,14,1,1,OUT);
      R(g,11,17,12,6,'#ffffff');R(g,13,22,8,3,'#f1f5f9');
      OL(g,11,7,12,4,'#ffffff');OL(g,12,3,10,5,'#dc2626');disc(g,23,6,2,'#ffffff');
    }
  };
  KIND.ski_booth={
    w:88,h:76,col:[38,14],sh:30,lt:[0,-36,75,.55],
    act:'toggle_ski',lab:'Mang / Tháo Ván Trượt Tuyết ⛷️ (Miễn phí)',
    d(g){
      // Chòi gỗ trượt tuyết mái phủ tuyết dày + giá ván trượt
      OL(g,8,28,72,44,'#8c5a3c');R(g,10,30,68,4,'#6b4028');
      OL(g,18,38,34,20,'#1e293b');R(g,20,40,30,16,'#bae6fd');R(g,22,42,8,12,'#e0f2fe');
      OL(g,16,58,38,5,'#d9a93a'); // quầy nhận ván
      // 3 đôi ván trượt dựng bên phải chòi
      [['#ef4444',58],['#38bdf8',64],['#f5d86a',70]].forEach(([c,x])=>{OL(g,x,34,4,36,c);R(g,x+1,48,2,4,'#1e293b')});
      // Mái chòi phủ tuyết + biển SKI
      OL(g,2,14,84,16,'#b91c1c');R(g,4,14,80,6,'#f8fcff');
      OL(g,22,2,44,13,'#1e3a8a');g.font="bold 8px 'Segoe UI',Arial,sans-serif";g.textAlign='center';g.fillStyle='#fef08a';g.fillText('⛷️ SKI ZONE',44,11);
    }
  };
  KIND.ice_sign={
    w:46,h:46,col:[8,6],sh:10,
    act:'jump_ice',lab:'Nhảy xuống Sông Đóng Băng trượt băng ⛸️',
    d(g){
      OL(g,21,18,4,26,'#6b4028');
      OL(g,3,4,40,18,'#0284c7');R(g,5,6,36,14,'#0369a1');
      g.font="bold 7px 'Segoe UI',Arial,sans-serif";g.textAlign='center';g.fillStyle='#e0f2fe';
      g.fillText('⛸️ BĂNG',23,13);g.fillText('NHẢY [E]',23,19);
    }
  };

  /* --- 5. XE ĐẨY TUYẾT (SNOWPLOW) CHẠY TRÊN 3 TUYẾN ĐƯỜNG CHÍNH --- */
  const PLOWS=[
    {rt:0,dist:300,dr:1,lane:22,sp:44,x:0,y:0,dx:0,dy:1,dir:'down'},
    {rt:4,dist:600,dr:1,lane:22,sp:46,x:0,y:0,dx:1,dy:0,dir:'right'},
    {rt:2,dist:850,dr:-1,lane:22,sp:44,x:0,y:0,dx:0,dy:-1,dir:'up'}
  ];
  const snowSpray=[];

  KIND.snowplow={
    w:82,h:46,col:null,sh:26,dyn:1,
    d(g,o,t){
      const pl=o.o.pl;if(!pl)return;
      const blink=((t*8|0)%2),h=(pl.dir==='right'||pl.dir==='left');
      if(h){
        g.save();
        if(pl.dir==='left'){g.translate(82,0);g.scale(-1,1)}
        // Thùng chứa muối/cát phía sau + cabin cam vàng + đèn xoay nhấp nháy + lưỡi ủi tuyết phía trước
        OL(g,6,14,34,18,'#d97706');R(g,8,16,30,4,'#f59e0b');R(g,10,12,26,3,'#e2e8f0'); // thùng muối tuyết
        OL(g,40,10,24,22,'#ea580c');R(g,48,13,13,9,'#bae6fd');R(g,50,14,5,6,'#e0f2fe'); // cabin
        OL(g,46,5,8,5,'#1e293b');R(g,47,6,6,3,blink?'#fde047':'#f97316'); // đèn quay cảnh báo
        // Bánh xe lớn
        disc(g,18,34,6,OUT);disc(g,18,34,3,'#94a3b8');disc(g,52,34,6,OUT);disc(g,52,34,3,'#94a3b8');
        // Lưỡi ủi tuyết thép cong phía trước + đống tuyết bị đẩy
        OL(g,65,18,12,18,'#f59e0b');R(g,68,20,7,14,'#fbbf24');R(g,65,33,12,3,'#475569');
        disc(g,76,33,4,'#f8fcff');disc(g,74,26,3,'#e0f2fe');
        g.restore();
      }else{
        const S=pl.dir==='down';
        OL(g,22,6,38,32,'#ea580c');R(g,25,10,32,12,S?'#bae6fd':'#d97706');
        OL(g,35,2,12,5,'#1e293b');R(g,36,3,10,3,blink?'#fde047':'#f97316');
        // Lưỡi ủi rộng phía đầu xe
        OL(g,16,S?34:4,50,7,'#f59e0b');R(g,18,S?35:5,46,3,'#fde047');
        if(S){disc(g,22,42,3,'#f8fcff');disc(g,41,42,4,'#ffffff');disc(g,60,42,3,'#f8fcff')}
      }
    }
  };

  // Có người chơi hoặc xe ở ngay phía trước xe ủi không?
  function plowBlocked(pl,m){
    const list=(m.cars||[]).concat(ENGINE.p?[ENGINE.p]:[]); // gộp xe NPC và người chơi (kể cả khi đang lái)
    return list.some(v=>{ // chỉ cần một đối tượng chắn là dừng
      const rx=v.x-pl.x,ry=v.y-pl.y; // vị trí tương đối
      const ahead=rx*pl.dx+ry*pl.dy,side=Math.abs(rx*pl.dy-ry*pl.dx); // khoảng cách phía trước và lệch ngang
      return ahead>0&&ahead<70&&side<22; // nằm trong làn, cách dưới 70px
    });
  }

  function stepSnowplows(dt,m){
    if(!xmasOn||!m||m.id!=='city')return;
    const rts=GEO.initRoutes();
    PLOWS.forEach((pl,idx)=>{
      const rt=rts[pl.rt];if(!rt)return;
      if(PLOW_CURFEW&&isBlizzard()){if(pl._obj){pl._obj.x=-9999;pl._obj.y=-9999}return} // bão tuyết: đưa xe ra ngoài màn hình
      const wait=plowBlocked(pl,m); // kiểm tra có phải nhường đường không
      if(!wait)pl.dist+=pl.dr*pl.sp*dt; // không vướng thì chạy tiếp
      if(pl.dist>rt.len-24){pl.dist=rt.len-24;pl.dr=-1}
      else if(pl.dist<24){pl.dist=24;pl.dr=1}
      const q=GEO.sampleRoute(pl.rt,pl.dist,pl.dr,pl.lane);
      pl.x=q.x;pl.y=q.y;pl.dx=q.dx;pl.dy=q.dy;
      pl.dir=Math.abs(pl.dx)>=Math.abs(pl.dy)?(pl.dx>=0?'right':'left'):(pl.dy>=0?'down':'up');
      if(pl._obj){pl._obj.x=pl.x;pl._obj.y=pl.y+12}
      // Phun bột tuyết trắng văng sang 2 bên lưỡi ủi!
      if(!wait&&Math.random()<dt*16){ // đang dừng thì không phun tuyết
        const fx=pl.x+pl.dx*32,fy=pl.y+pl.dy*20;
        const side=(Math.random()<.5?1:-1);
        snowSpray.push({x:fx,y:fy,vx:(-pl.dy*side)*(18+Math.random()*22),vy:(pl.dx*side)*(18+Math.random()*22)-10,t:.55,max:.55,sz:3});
      }
    });
  }

  /* --- 6. TRƯỢT BĂNG TRÊN SÔNG ĐÓNG BĂNG + TRƯỢT TUYẾT (SKI MODE) --- */
  let skiOn=false;
  let onIce=false;
  let skateVx=0,skateVy=0;
  let hopT=0;
  let skiAwardCd=0;
  const tracks=[]; // vết lưỡi trượt băng & vết 2 ván trượt tuyết

  function toggleSki(forceState){
    if(!xmasOn){UI.toast('Hãy bật 🎄 Không khí Noel trong Cài đặt để trượt tuyết nhé!');return}
    skiOn=forceState===undefined?!skiOn:!!forceState;
    ITM.snd(skiOn?720:420,.1,'triangle',.08);
    UI.toast(skiOn?'⛷️ Đã mang Ván Trượt Tuyết! Chạy trên tuyết hoặc Đồi Trượt Tuyết để lướt siêu mượt!':'👢 Đã tháo Ván Trượt Tuyết.');
    syncSkiBtn();
  }
  function syncSkiBtn(){
    const b=$('#skiQuickBtn');
    if(!b)return;
    b.style.display=(xmasOn&&ENGINE.m&&ENGINE.m.id==='city')?'inline-block':'none';
    b.classList.toggle('on',skiOn);
    b.textContent=skiOn?'⛷️ Đang trượt':'⛷️ Trượt tuyết';
  }
  const skiBtn=document.createElement('button');
  skiBtn.id='skiQuickBtn';
  skiBtn.title='Bật / Tắt Ván Trượt Tuyết';
  skiBtn.onclick=()=>toggleSki();
  if($('#ctl'))$('#ctl').appendChild(skiBtn);

  /* --- 7. ĐỘI MŨ NOEL + VẼ VÁN TRƯỢT TUYẾT / GIÀY TRƯỢT BĂNG + ĐỘNG TÁC NHẢY XUỐNG SÔNG --- */
  const _origChibi=chibi;
  chibi=function(g,X,Y,c,t){
    const isPl=!!(c&&c.isPl);
    const hopDy=(isPl&&hopT>0)?-Math.round(Math.sin((hopT/.36)*Math.PI)*18):0;
    const drawY=Y+hopDy;
    // Vẽ ván trượt tuyết dưới chân người chơi khi mang Ski
    if(isPl&&xmasOn&&skiOn&&!c.sit&&!c.sleep&&!(window.HAN_DRIVE&&window.HAN_DRIVE.inCar)){
      if(c.dir===2||c.dir===3){
        OL(g,X-14,drawY-1,28,3,'#ef4444');R(g,X-12,drawY,24,1,'#fde047');
      }else{
        OL(g,X-7,drawY-6,3,14,'#ef4444');OL(g,X+4,drawY-6,3,14,'#ef4444');
        R(g,X-6,drawY-4,1,10,'#fde047');R(g,X+5,drawY-4,1,10,'#fde047');
      }
    }
    _origChibi(g,X,drawY,c,t);
    // Vẽ ánh xanh lưỡi giày trượt băng dưới chân khi ở trên sông băng
    if(isPl&&onIce&&!c.sit&&!c.sleep){
      R(g,X-7,drawY,5,2,'#bae6fd');R(g,X+2,drawY,5,2,'#bae6fd');
    }
    if(!xmasOn||!c||c.sleep)return;
    const dy=c.sit?3:0,by=c.mv?-(t*8%2|0):0;
    const hy=drawY+(-14+dy)*2+by;
    const bob=Math.round(Math.sin(t*4+X*.05));
    OL(g,X-8,hy-2,16,4,'#ffffff');
    OL(g,X-6,hy-6,12,4,'#dc2626');
    OL(g,X-3,hy-9,7,3,'#dc2626');
    R(g,X+3,hy-8+bob,4,3,'#dc2626');
    disc(g,X+7,hy-6+bob,2.2,'#ffffff');
  };

  /* Thêm 2 bộ đồ Noel vào Tủ quần áo */
  const _origMenu=UI.menu;
  UI.menu=function(kind,obj){
    _origMenu.call(this,kind,obj);
    if(xmasOn&&kind==='wardrobe'){
      const grid=$('#mn .g');
      if(grid){
        [['🎅 Đồ Ông Già Noel','#f8fafc','#dc2626','#991b1b'],['🎄 Áo len Cây Thông','#3b2a24','#15803d','#b91c1c']].forEach(([nm,hr,sh,pn])=>{
          const b=document.createElement('button');
          b.innerHTML='<span style="display:inline-block;width:14px;height:14px;border-radius:3px;background:'+sh+';border:2px solid '+pn+';flex:none"></span>'+nm;
          b.onclick=()=>{ENGINE.p.style={hair:hr,shirt:sh,pants:pn};ITM.snd(680,.09,'triangle',.08);UI.toast('🎄 Đã mặc bộ '+nm+'!');UI.menuClose()};
          grid.appendChild(b);
        });
      }
    }
  };

  /* --- 8. ĐẶT CÂY THÔNG KHỔNG LỒ KHẮP 6 KHU VỰC + CÂY NHÀ SỐ 01 + ĐỒI TRƯỢT TUYẾT + BẾN TRƯỢT BĂNG + XE ỦI TUYẾT --- */
  const INDOOR_XMAS={
    home0:      [['xmas_tree_mini',12.2,13.5],['xmas_gifts',11.0,14.2]],
    cafe:       [['xmas_tree_mini',14.5,6.5],['xmas_gifts',13.4,7.0]],
    lib:        [['xmas_tree_mini',15.0,10.2],['xmas_gifts',13.6,10.8]],
    school:     [['xmas_tree_mini',18.2,17.2],['xmas_gifts',19.5,17.8]],
    minimart:   [['xmas_tree_mini',2.4,5.5],['xmas_gifts',3.6,6.0]],
    hotel_lobby:[['xmas_tree_mini',7.2,6.2],['xmas_tree_mini',18.8,6.2],['xmas_gifts',13.0,8.2]],
    apartment:  [['xmas_tree_mini',8.5,5.5],['xmas_tree_mini',17.5,5.5]],
    bank:       [['xmas_tree_mini',17.8,10.5],['xmas_gifts',16.5,11.0]],
    market:     [['xmas_tree_mini',13.0,16.2]],
    billiards:  [['xmas_tree_mini',19.2,4.8]],
    hospital:   [['xmas_tree_mini',15.2,6.0]],
    admin:      [['xmas_tree_mini',10.2,8.5],['xmas_tree_mini',15.8,8.5]],
    hr_office:  [['xmas_tree_mini',15.5,6.0]]
  };

  // Đăng ký Đồi Trượt Tuyết lên Bản đồ Thế giới [M]
  if(typeof WMAP!=='undefined'&&WMAP._z&&!WMAP._z.some(z=>z.id==='ski_zone')){
    const MW=380,MH=240,tx=104.5,ty=22.0,x=tx/GEO.W*MW,y=ty/GEO.H*MH;
    WMAP._z.push({id:'ski_zone',open:1,to:['city',104.5,20.5],l:'Đồi Trượt Tuyết & Sông Đóng Băng',s:'⛷️ Trượt Tuyết',gp:'Ven Biển Đông Bắc',tx,ty,col:'#38bdf8',d:'Chòi thuê ván trượt tuyết miễn phí, đường trượt Slalom cờ đỏ-xanh và sông đóng băng để trượt băng!',x,y,hv:0,rc:[x-20,y-16,40,32]});
  }

  /* Kiểm tra chỗ đặt trang trí ngoài trời: không đường, không nước, không chắn cửa / công trình */
  const isRoadPx=(x,y)=>(typeof CITY.isRoad==='function'&&CITY.isRoad(x,y))||CITY.surfAt(x,y)===1;
  const isWetPx=(x,y)=>CITY.surfAt(x,y)===4||(typeof CITY.isWater==='function'&&CITY.isWater(x,y));
  const overlap=(a,b)=>a[0]<b[2]&&a[2]>b[0]&&a[1]<b[3]&&a[3]>b[1];

  // Đổi GEO.ACCESS_WAYS thành các hộp px [x1,y1,x2,y2]
  function accessRects(){
    const out=[]; // danh sách hộp kết quả
    const list=(typeof GEO!=='undefined'&&GEO.ACCESS_WAYS)||[]; // không có dữ liệu thì để rỗng
    Object.values(list).forEach(a=>{ // duyệt từng lối đi (mảng hay object đều được)
      if(!a)return; // bỏ phần tử rỗng
      const pts=Array.isArray(a)?(Array.isArray(a[0])?a:null):(a.pts||a.points); // dạng đường gấp khúc nếu có danh sách điểm
      const raw=[]; // hộp chưa đổi đơn vị
      if(pts){ // đường gấp khúc
        const h=(a.w||a.width||2)/2; // nửa bề rộng, mặc định 1 ô
        for(let i=1;i<pts.length;i++){ // từng đoạn nối 2 điểm
          const p=pts[i-1],q=pts[i],px=p.x??p[0],py=p.y??p[1],qx=q.x??q[0],qy=q.y??q[1]; // đọc toạ độ 2 đầu
          raw.push([Math.min(px,qx)-h,Math.min(py,qy)-h,Math.max(px,qx)+h,Math.max(py,qy)+h]); // hộp bao đoạn
        }
      }else if(Array.isArray(a))raw.push([a[0],a[1],a[0]+a[2],a[1]+a[3]]); // dạng [x,y,w,h]
      else if(a.x1!==undefined)raw.push([a.x1,a.y1,a.x2,a.y2]); // dạng {x1,y1,x2,y2}
      else raw.push([a.x,a.y,a.x+a.w,a.y+a.h]); // dạng {x,y,w,h}
      raw.forEach(r=>{const k=Math.max(...r)>400?1:T;out.push(r.map(v=>v*k))}); // số > 400 coi là px, còn lại là ô
    });
    return out; // trả về các hộp px
  }

  function isFreeSpot(m,x,y,hw,clear){ // clear: bán kính thoáng yêu cầu (ô), bỏ trống nếu không cần
    const R0=(clear||0)*T; // đổi bán kính sang px
    const xr=Math.max(hw,R0),up=Math.max(40,R0),down=Math.max(16,R0); // phạm vi kiểm tra đường và nước
    for(let dx=-xr;dx<=xr;dx+=8){ // quét ngang
      for(let dy=-up;dy<=down;dy+=8){ // quét dọc
        if(isRoadPx(x+dx,y+dy)||isWetPx(x+dx,y+dy))return false; // dính đường hoặc nước thì loại
      }
    }
    const body=[x-xr,y-Math.max(64,R0),x+xr,y+Math.max(8,R0)]; // hộp chiếm chỗ của đồ trang trí
    if(m.id==='city'&&overlap(body,[SL.x0*T,SL.y0*T,SL.x1*T,SL.y1*T]))return false; // không đặt giữa dốc trượt
    if(m.id==='city'&&accessRects().some(r=>overlap(body,r)))return false; // không chắn lối ra vào
    const doors=(m.doors||[]).map(d=>[d.x,d.y,d.x+d.w,d.y+d.h]) // cửa của bản đồ hiện tại
      .concat(((MAPS.city&&MAPS.city.door)||[]).map(d=>[d[0]*T,d[1]*T,(d[0]+d[2])*T,(d[1]+d[3])*T])); // cửa thành phố (đổi ô sang px)
    if(doors.some(r=>overlap(body,[r[0]-16,r[1]-16,r[2]+16,r[3]+48])))return false; // chừa khoảng trước cửa
    if(m.sol.some(c=>!c._xmas&&overlap([x-xr,y-Math.max(20,R0),x+xr,y+Math.max(8,R0)],c)))return false; // né vật cản cứng
    return !m.objs.some(o=>{ // né công trình
      const K=KIND[o.k]||{},w=o.w||K.w||0,h=o.h||K.h||0; // lấy kích thước, thiếu thì lấy từ KIND
      if((o.o&&o.o._xmas)||!(w>=64&&h>=64))return false; // bỏ đồ Noel và vật nhỏ
      return overlap(body,[o.x-w/2,o.y-h,o.x+w/2,o.y+32]); // chồng lên công trình thì loại
    });
  }

  // Trả về [tx,ty] trống gần vị trí mong muốn nhất (tìm trong bán kính 8 ô), không có thì null
  const SPOT_OFFSETS=[];
  for(let dy=-8;dy<=8;dy+=.5)for(let dx=-8;dx<=8;dx+=.5)SPOT_OFFSETS.push([dx,dy]);
  SPOT_OFFSETS.sort((a,b)=>Math.hypot(a[0],a[1])-Math.hypot(b[0],b[1]));
  function findSpot(m,tx,ty,hw,clear){ // thêm tham số bán kính thoáng
    const hit=SPOT_OFFSETS.find(([dx,dy])=>isFreeSpot(m,(tx+dx+.5)*T,(ty+dy+1)*T,hw,clear)); // ô hợp lệ gần gợi ý nhất
    return hit?[tx+hit[0],ty+hit[1]]:null;
  }

  function injectXmasProps(m){
    if(!m)return;
    m.objs=m.objs.filter(o=>!(o.o&&o.o._xmas));
    m.lights=m.lights.filter(l=>!l._xmas);
    m.sol=m.sol.filter(c=>!c._xmas);
    if(!xmasOn){syncSkiBtn();return}

    const place=(k,tx,ty,extra)=>{
      const K=KIND[k];if(!K)return null;
      const ob={k,x:(tx+.5)*T,y:(ty+1)*T,o:Object.assign({_xmas:1},extra||{}),w:K.w,h:K.h};
      m.objs.push(ob);
      if(K.col){const c=[ob.x-K.col[0],ob.y-K.col[1],ob.x+K.col[0],ob.y];c._xmas=1;m.sol.push(c)}
      if(K.lt)m.lights.push({x:ob.x+K.lt[0],y:ob.y+K.lt[1],r:K.lt[2],a:K.lt[3],_xmas:1});
      return ob;
    };

    injectLightDecor(m);

    // Cây: không còn chỗ trống thì không đặt. Đồ trang trí nhỏ: giữ vị trí cũ.
    const placeFree=(k,tx,ty,extra)=>{
      const tree=k==='xmas_tree_big'||k==='my_xmas_tree';
      const wide=k==='xmas_tree_big'&&((tx===88.5&&ty===25)||(tx===104.5&&ty===42)); // 2 cây cần khoảng đất rộng
      const p=(wide&&findSpot(m,tx,ty,48,2.5))||findSpot(m,tx,ty,tree?48:20)||(tree?null:[tx,ty]); // ưu tiên chỗ thoáng 2.5 ô
      return p?place(k,p[0],p[1],extra):null;
    };

    if(m.id==='city'){
      // 6 CÂY THÔNG NOEL KHỔNG LỒ Ở 6 KHU VỰC CHÍNH
      placeFree('xmas_tree_big',36.0,39.2,{th:0,tp:0,zone:'Quảng trường Trung tâm'});
      placeFree('xmas_tree_big',23.5,13.5,{th:1,tp:1,zone:'Khu Trường Học & Bệnh viện'});
      placeFree('xmas_tree_big',32.2,60.6,{th:2,tp:0,zone:'Phố Café & Showroom'});
      placeFree('xmas_tree_big',61.0,65.5,{th:3,tp:1,zone:'Đảo Công viên Đom Đóm'});
      placeFree('xmas_tree_big',88.5,25.0,{th:0,tp:2,zone:'Khu Dân cư Bờ Đông'});
      placeFree('xmas_tree_big',104.5,42.0,{th:1,tp:0,zone:'Bãi Biển Phía Đông'});
      // CÂY THÔNG NOEL RIÊNG TRƯỚC CỬA NHÀ SỐ 01 (tùy chỉnh màu + treo ghi chú)
      placeFree('my_xmas_tree',HX-2.4,HY+0.8);
      // ÔNG GIÀ NOEL + QUÀ + NGƯỜI TUYẾT
      placeFree('santa_npc',38.2,41.4);
      placeFree('xmas_gifts',34.6,40.4);
      placeFree('snowman',41.4,41.2);
      placeFree('snowman',HX+2.6,HY+1.0);
      placeFree('snowman',24.2,61.6);
      placeFree('snowman',19.5,8.2);
      placeFree('snowman',59.0,66.2);
      // TRẠM TRƯỢT TUYẾT (Đồi tuyết phía Đông) & BẾN NHẢY XUỐNG SÔNG TRƯỢT BĂNG (Bờ Tây cạnh Quảng trường)
      place('ski_booth',105.0,17.0);
      place('ice_sign',48.8,39.5);
      // 3 XE ĐẨY TUYẾT (SNOWPLOW) CHẠY TRÊN ĐƯỜNG
      PLOWS.forEach(pl=>{
        pl._obj=place('snowplow',46,35,{pl});
      });
    }else if(INDOOR_XMAS[m.id]){
      INDOOR_XMAS[m.id].forEach(([k,tx,ty])=>place(k,tx,ty));
    }
    syncSkiBtn();
  }

  const _ldXmas=ENGINE.load;
  ENGINE.load=function(id,...a){
    _ldXmas.call(this,id,...a);
    onIce=false;skateVx=0;skateVy=0;
    injectXmasProps(this.m);
    refreshPropsLater(this.m);
  };
  // Module nạp sau (19, 31...) thêm công trình sau lượt đặt đầu tiên -> đặt lại một lần nữa
  function refreshPropsLater(m){
    setTimeout(()=>{if(m&&ENGINE.m===m)injectXmasProps(m)},0);
  }

  /* --- 9. CHO PHÉP ĐI BỘ / NHẢY XUỐNG SÔNG ĐÓNG BĂNG + VẬT LÝ TRƯỢT BĂNG & TRƯỢT TUYẾT + LỆNH CẤM RA ĐƯỜNG --- */
  function withCurfewMasked(m,fn){
    if(!isBlizzard()||!m||!m.d||!m.d.out)return fn();
    const origNs=m.ns,origCars=m.cars;
    if(origNs)m.ns=origNs.filter(n=>n._multiMember);
    if(origCars)m.cars=[];
    try{return fn()}finally{
      if(origNs)m.ns=origNs;
      if(origCars)m.cars=origCars;
    }
  }

  const _hitXmas=ENGINE.hit;
  ENGINE.hit=function(x,y){
    const m=this.m;
    const inCar=!!(window.HAN_DRIVE&&window.HAN_DRIVE.inCar);
    // Khi đi bộ (không lái xe) & Noel đang bật: cho phép đi & trượt băng trên mặt sông/hồ đóng băng!
    if(xmasOn&&!inCar&&m&&m.ch){
      const origIsW=CITY.isWater;
      CITY.isWater=function(wx,wy){
        if(wx>12&&wx<104.5*T&&wy>12&&wy<94.5*T&&this.surfAt(wx,wy)===4)return false;
        return origIsW.call(this,wx,wy);
      };
      try{return withCurfewMasked(m,()=>_hitXmas.call(this,x,y))}finally{CITY.isWater=origIsW}
    }
    return withCurfewMasked(m,()=>_hitXmas.call(this,x,y));
  };

  // Đang bật Noel thì ngoài trời chỉ có tuyết: tạm coi mưa là trời quang trong lúc chạy fn
  function withRainMasked(m,fn){
    if(!xmasOn||!m||!m.d||!m.d.out||typeof WX==='undefined'||WX.k!=='rain')return fn();
    WX.k='clear';
    try{return fn()}finally{if(WX.k==='clear')WX.k='rain'}
  }

  const _updXmas=ENGINE.update;
  ENGINE.update=function(dt){
    const m=this.m,p=this.p;
    const res=withRainMasked(m,()=>withCurfewMasked(m,()=>_updXmas.call(this,dt)));
    if(hopT>0)hopT=Math.max(0,hopT-dt);
    if(skiAwardCd>0)skiAwardCd-=dt;

    // Cập nhật hạt tuyết phun từ xe ủi & vết trượt
    snowSpray.forEach(f=>{f.x+=f.vx*dt;f.y+=f.vy*dt;f.t-=dt});
    for(let i=snowSpray.length-1;i>=0;i--)if(snowSpray[i].t<=0)snowSpray.splice(i,1);
    tracks.forEach(tr=>tr.t-=dt);
    for(let i=tracks.length-1;i>=0;i--)if(tracks[i].t<=0)tracks.splice(i,1);

    if(!xmasOn||!m||m.id!=='city')return res;
    stepSnowplows(dt,m);

    const inCar=!!(window.HAN_DRIVE&&window.HAN_DRIVE.inCar);
    if(!inCar&&!p.sit&&!this.fade.ph){
      // 1. Trượt băng trên sông đóng băng
      const nowIce=isFrozenRiver(p.x,p.y);
      if(nowIce&&!onIce){
        hopT=.36;
        ITM.snd(680,.12,'sine',.08);
        ITM.burst(10,'❄','#bae6fd');
        UI.toast('⛸️ Đã nhảy xuống sông đóng băng! Lướt cực mượt luôn!');
      }
      onIce=nowIce;

      const kx=(this.keys.d||this.keys.ArrowRight?1:0)-(this.keys.a||this.keys.ArrowLeft?1:0)+this.joy.x;
      const ky=(this.keys.s||this.keys.ArrowDown?1:0)-(this.keys.w||this.keys.ArrowUp?1:0)+this.joy.y;
      const kl=Math.hypot(kx,ky);

      if(onIce){
        // Quán tính trượt băng mượt mà + tăng tốc nhẹ
        const tx=kl>.15?(kx/kl)*65:0,ty=kl>.15?(ky/kl)*65:0;
        skateVx+=(tx-skateVx)*Math.min(1,dt*(kl>.15?4.5:1.6));
        skateVy+=(ty-skateVy)*Math.min(1,dt*(kl>.15?4.5:1.6));
        if(Math.hypot(skateVx,skateVy)>4){
          const [nx,ny]=this.step(p.x,p.y,skateVx*dt,skateVy*dt);
          p.x=nx;p.y=ny;
          if(Math.random()<dt*18)tracks.push({x:p.x,y:p.y-1,t:2.6,c:'rgba(255,255,255,0.75)',w:2});
        }
      }else if(skiOn){
        // Trượt tuyết (nhanh hơn trên nền tuyết & đặc biệt cực nhanh khi đổ Đồi Trượt Tuyết!)
        const sf=CITY.surfAt(p.x,p.y);
        const onSlope=(p.x>=(SL.x0-.1)*T&&p.x<=(SL.x1+.2)*T&&p.y>=(SL.y0-.2)*T&&p.y<=(SL.y1+.2)*T); // đang đứng trên dốc
        const boost=(sf===0||sf===3||onSlope)?(onSlope?95:62):24;
        const tx=kl>.15?(kx/kl)*boost:0,ty=kl>.15?(ky/kl)*boost:(onSlope?38:0);
        skateVx+=(tx-skateVx)*Math.min(1,dt*3.8);
        skateVy+=(ty-skateVy)*Math.min(1,dt*3.8);
        if(Math.hypot(skateVx,skateVy)>6){
          const [nx,ny]=this.step(p.x,p.y,skateVx*dt,skateVy*dt);
          p.x=nx;p.y=ny;
          if(Math.random()<dt*20){
            tracks.push({x:p.x-4,y:p.y-1,t:3.2,c:'rgba(148,197,235,0.65)',w:2});
            tracks.push({x:p.x+4,y:p.y-1,t:3.2,c:'rgba(148,197,235,0.65)',w:2});
            snowSpray.push({x:p.x,y:p.y,vx:(Math.random()-.5)*22,vy:-12-Math.random()*12,t:.35,max:.35,sz:2});
          }
        }
        // Chạm vạch đích Đồi Trượt Tuyết -> thưởng Xu vui vẻ
        if(onSlope&&p.y>(SL.y1-1.2)*T&&skiAwardCd<=0){ // chạm vùng đích mới thì thưởng Xu
          skiAwardCd=18;
          ITM.snd(880,.15,'triangle',.09);
          ITM.burst(12,'★','#f5d86a');
          if(window.HAN_WALLET)window.HAN_WALLET.add(30,'Hoàn thành đường trượt tuyết Slalom ⛷️');
          UI.toast('⛷️ Về đích Đồi Trượt Tuyết cực đỉnh! +30 Xu Học Viện!');
        }
      }else{
        skateVx*=.7;skateVy*=.7;
      }

      // Gió bão tuyết đẩy nhẹ khi đi bộ ngoài trời
      if(isBlizzard()){
        const gust=(-18-Math.sin(this.t*1.9)*9)*dt;
        const [nx,ny]=this.step(p.x,p.y,gust,Math.abs(gust)*.25);
        p.x=nx;p.y=ny;
        if((coldToastCd-=dt)<=0){
          coldToastCd=26;
          UI.toast('🥶 Bão tuyết cấp 12 đang rít mạnh! Cư dân đã trú trong nhà — bạn ghé Quán Café uống Ca cao nóng nhé!');
        }
      }
    }
    return res;
  };

  /* --- 10. VẼ TRANG TRÍ NHÀ PHỐ + VẾT TRƯỢT + TUYẾT RƠI WORLD-SPACE (KHÔNG ĐI THEO NGƯỜI DÙNG!) --- */
  const BLD_DECO={
    nvilla:      {w:144,eaveY:-92,doorY:-48,wx:-40,snow:1},
    myhouse:     {w:124,eaveY:-96,doorY:-46,wx:-34,snow:1},
    bld:         {w:0,  eaveY:-120,doorY:-54,snow:1},
    showroom:    {w:236,eaveY:-124,doorY:-78,snow:1},
    admin_hq:    {w:224,eaveY:-142,doorY:-76,snow:1},
    police_hq:   {w:184,eaveY:-136,doorY:-60,snow:1},
    hospital_hq: {w:204,eaveY:-148,doorY:-68,snow:1},
    bank_hq:     {w:196,eaveY:-136,doorY:-64,snow:1},
    garage_hq:   {w:216,eaveY:-136,doorY:-66,snow:1},
    fire_hq:     {w:176,eaveY:-120,doorY:-86,snow:1},
    cinema_hq:   {w:168,eaveY:-122,doorY:-64,snow:1},
    minimart_hq: {w:156,eaveY:-108,doorY:-62,snow:1},
    billiards_hq:{w:188,eaveY:-126,doorY:-68,snow:1},
    market_hq:   {w:208,eaveY:-126,doorY:-82,snow:1},
    hr_hq:       {w:184,eaveY:-130,doorY:-64,snow:1},
    apt_hq:      {w:190,eaveY:-198,doorY:-64,snow:1},
    fishing_hq:  {w:156,eaveY:-104,doorY:-66,snow:1},
    school_hq:   {w:264,eaveY:-144,doorY:-64,snow:1},
    hotel_hq:    {w:204,eaveY:-168,doorY:-64,snow:1},
    pet_shop:    {w:148,eaveY:-96,doorY:-44,snow:1}
  };
  const LIGHT_COLS=['#ef4444','#f5d86a','#22c55e','#38bdf8'];

  function drawWreath(g,wx,wy){
    disc(g,wx,wy,6,OUT);disc(g,wx,wy,5,'#15803d');disc(g,wx,wy,2,'#2b2030');
    R(g,wx-2,wy-5,4,2,'#ef4444');R(g,wx-4,wy,1,1,'#f5d86a');R(g,wx+3,wy+1,1,1,'#ef4444');
  }

  /* Dây đèn được vẽ như một vật thể trong thế giới (không vẽ đè sau cùng),
     để lớp phủ tối và bảng tên nhân vật nằm phía trên. */
  function drawBuildingDeco(g,cf,span,t){
    const lite=ENGINE.lite(),mode=LIGHTING.eff(),blizz=isBlizzard(),ph=(t*3|0);
    const lightsOnly=XMAS_LIGHTS_ONLY&&!!window.HAN_GFX&&window.HAN_GFX.getMode()==='xmas_ny'&&!!ENGINE.m&&ENGINE.m.id==='city'; // file 23 đang tự vẽ mái Noel
    if(cf.snow&&!lightsOnly){ // chỉ vẽ tuyết mái khi file 23 không vẽ
      g.fillStyle=blizz?'rgba(248,252,255,0.96)':'rgba(241,248,255,0.9)';
      for(let lx=-span/2+4;lx<span/2-8;lx+=14){
        g.fillRect(lx|0,cf.eaveY-(blizz?5:3),13,blizz?5:3);
        g.fillRect((lx+3)|0,cf.eaveY,7,blizz?3:2);
      }
    }
    g.fillStyle='#1f2937';
    g.fillRect((-span/2+6)|0,cf.eaveY+2,(span-12)|0,1);
    for(let lx=-span/2+10,idx=0;lx<=span/2-10;lx+=12,idx++){
      const sag=Math.round(Math.sin((idx%4)/3*Math.PI)*3);
      const col=LIGHT_COLS[(idx+ph)%4];
      g.fillStyle=col;
      g.fillRect((lx-1)|0,cf.eaveY+3+sag,3,3);
      if(mode!=='day'&&!lite&&((idx+ph)%2===0)){
        g.save();g.globalCompositeOperation='lighter';g.globalAlpha=.35;
        g.fillStyle=col;g.beginPath();g.arc(lx,cf.eaveY+4+sag,7,0,6.28);g.fill();
        g.restore();
      }
    }
    if(!lightsOnly)drawWreath(g,cf.wx||0,cf.doorY); // tránh hai vòng nguyệt quế đè nhau
  }

  function drawIndoorLights(g,wPx,t){
    const lite=ENGINE.lite(),ph=(t*3|0),y=8;
    g.fillStyle='#334155';g.fillRect(T,y,wPx-2*T,1);
    for(let x=T+14,idx=0;x<wPx-T-10;x+=18,idx++){
      const sag=Math.round(Math.sin((idx%5)/4*Math.PI)*5);
      const col=LIGHT_COLS[(idx+ph)%4];
      g.fillStyle=col;g.fillRect(x-1,y+1+sag,3,3);
      if(!lite&&((idx+ph)%2===0)){
        g.save();g.globalCompositeOperation='lighter';g.globalAlpha=.26;
        g.fillStyle=col;g.beginPath();g.arc(x,y+2+sag,7,0,6.28);g.fill();
        g.restore();
      }
    }
  }

  function injectLightDecor(m){
    if(m.id==='city'||m.id==='plaza'){
      m.objs.slice().forEach(b=>{
        const cf=BLD_DECO[b.k];if(!cf)return;
        const span=cf.w||(b.w-16);
        const ang=(b.o&&b.o.ang)||0,pad=ang?Math.ceil(span/2):0;
        const w=span+20+pad,h=-cf.eaveY+14+pad,k='xdeco_'+b.k+'_'+span+'_'+pad;
        if(!KIND[k])KIND[k]={
          w,h,col:null,sh:0,dyn:1,
          d(g,o,t){
            g.save();g.translate(w/2,h);
            if(o.o.ang)g.rotate(o.o.ang);
            drawBuildingDeco(g,cf,span,t);
            g.restore();
          }
        };
        // y lớn hơn tòa nhà một chút -> vẽ ngay sau tòa nhà, trước nhân vật đứng phía trước
        m.objs.push({k,x:b.x,y:b.y+.5,o:{_xmas:1,_skip25d:1,ang},w,h}); // trang trí ngoài trời: file 23 bỏ qua 2.5D
      });
    }else{
      const wPx=m.d.w*T,w=wPx,h=24,k='xdeco_in_'+m.d.w;
      if(!KIND[k])KIND[k]={w,h,col:null,sh:0,dyn:1,d(g,o,t){drawIndoorLights(g,wPx,t)}};
      m.objs.push({k,x:wPx/2,y:2.6*T-8+h,o:{_xmas:1,_skip25d:1},w,h}); // dây đèn trong nhà: file 23 bỏ qua 2.5D
    }
  }

  function drawXmasOverlay(g,m){
    if(!xmasOn||!m)return;
    const lite=ENGINE.lite(),mode=LIGHTING.eff(),cx=ENGINE.cam.x,cy=ENGINE.cam.y,t=ENGINE.t;
    const scX=cv.width/VW,scY=cv.height/VH;
    const blizz=isBlizzard();
    g.save();
    g.setTransform(scX,0,0,scY,0,0);
    g.translate(-(cx|0),-(cy|0));

    // 1. Vết trượt băng / trượt tuyết & bột tuyết xe ủi
    tracks.forEach(tr=>{
      g.fillStyle=tr.c;g.globalAlpha=Math.min(1,tr.t*.5);
      g.fillRect(tr.x-1,tr.y-1,tr.w,tr.w);
    });
    snowSpray.forEach(f=>{
      g.fillStyle='#ffffff';g.globalAlpha=Math.max(0,f.t/f.max);
      g.fillRect(f.x-1,f.y-1,f.sz,f.sz);
    });
    g.globalAlpha=1;

    // 3. TUYẾT RƠI THEO TỌA ĐỘ THẾ GIỚI (WORLD-SPACE PARALLAX — ĐỨNG YÊN TRONG THẾ GIỚI, KHÔNG ĐI THEO NGƯỜI CHƠI!)
    g.setTransform(scX,0,0,scY,0,0);
    if(m.d&&m.d.out){
      const wrap=(v,lim)=>((v%lim)+lim)%lim;
      const W2=VW+40,H2=VH+40;
      if(blizz){
        g.fillStyle=mode==='night'?'rgba(148,197,235,0.18)':'rgba(224,242,254,0.26)';
        g.fillRect(0,0,VW,VH);
        const streakN=lite?24:52;
        g.strokeStyle='rgba(248,252,255,0.52)';g.lineWidth=1.4;
        for(let i=0;i<streakN;i++){
          const par=.9+(i%3)*.12;
          const rx=wrap(i*97.1-t*(310+(i%4)*60)-cx*par,W2)-20;
          const ry=wrap(i*53.3+t*(130+(i%3)*35)-cy*par,H2)-20;
          g.beginPath();g.moveTo(rx,ry);g.lineTo(rx-24,ry+10);g.stroke();
        }
        const flakeN=lite?75:160;
        g.fillStyle='rgba(255,255,255,0.92)';
        for(let i=0;i<flakeN;i++){
          const par=.85+(i%3)*.15,vx=165+(i%5)*40,vy=80+(i%4)*25;
          const sx=wrap(i*61.7-t*vx-cx*par,W2)-20;
          const sy=wrap(i*43.1+t*vy+Math.sin(t*3+i)*6-cy*par,H2)-20;
          const sz=(i%5===0)?4:((i%2===0)?3:2);
          g.fillRect(sx|0,sy|0,sz,sz);
        }
        if(!lite){
          const fr=g.createRadialGradient(VW/2,VH/2,Math.min(VW,VH)*.30,VW/2,VH/2,Math.max(VW,VH)*.72);
          fr.addColorStop(0,'rgba(255,255,255,0)');fr.addColorStop(1,'rgba(186,230,253,0.42)');
          g.fillStyle=fr;g.fillRect(0,0,VW,VH);
        }
      }else{
        const count=lite?30:74;
        g.fillStyle='rgba(248,252,255,0.85)';
        for(let i=0;i<count;i++){
          const par=.85+(i%3)*.15,sp=18+(i%5)*7;
          const sx=wrap(i*83.7+Math.sin(t*.9+i*1.3)*22+t*8-cx*par,W2)-20;
          const sy=wrap(i*47.3+t*sp-cy*par,H2)-20;
          const sz=(i%4===0)?3:2;
          g.fillRect(sx|0,sy|0,sz,sz);
        }
        if(mode!=='night'){
          g.fillStyle='rgba(195,228,255,0.04)';g.fillRect(0,0,VW,VH);
        }
      }
    }
    g.restore();
  }

  const _drawXmas=ENGINE.draw;
  ENGINE.draw=function(){
    const m=this.m;
    withRainMasked(m,()=>withCurfewMasked(m,()=>_drawXmas.call(this)));
    drawXmasOverlay(ctx,m);
  };

  /* --- 11. TƯƠNG TÁC [E] VỚI CÂY THÔNG, NGƯỜI TUYẾT, ÔNG GIÀ NOEL, CHÒI SKI & BẾN TRƯỢT BĂNG --- */
  const _useXmas=ENGINE.use;
  ENGINE.use=function(){
    const t=this.tg();
    if(xmasOn&&t&&t.t==='act'&&KIND[t.o.k]){
      const ac=KIND[t.o.k].act;
      if(ac==='xmas_jingle'){playJingleBells();return}
      if(ac==='xmas_tree_home'){openTreeModal(true,'Nhà số 01');return}
      if(ac==='xmas_tree_pub'){openTreeModal(false,t.o.o&&t.o.o.zone);return}
      if(ac==='toggle_ski'){toggleSki();return}
      if(ac==='jump_ice'){
        // Nhảy vọt thẳng từ bờ ra mặt sông đóng băng!
        if(window.HAN_DRIVE&&window.HAN_DRIVE.inCar)window.HAN_DRIVE.dismount();
        hopT=.36;
        this.p.x=52.5*T;this.p.y=40.0*T;
        skateVx=50;skateVy=0;onIce=true;
        ITM.snd(680,.12,'sine',.09);ITM.burst(12,'❄','#bae6fd');
        UI.toast('⛸️ Nhảy xuống Sông Đóng Băng thành công! Dùng WASD để lướt băng!');
        return;
      }
      if(ac==='xmas_snowman'){
        ITM.snd(640,.09,'sine',.07);ITM.burst(10,'❄','#e0f2fe');
        UI.toast(isBlizzard()?'⛄ Người tuyết rung bần bật: "Bão to quá, cẩn thận cảm lạnh nha bạn!"':'⛄ Người tuyết mỉm cười: "Giáng Sinh vui vẻ nhé bạn ơi!"');
        return;
      }
      if(ac==='xmas_santa'){
        if(window.HAN_WALLET&&!window.HAN_WALLET.useQuota('xmas_daily_gift',0,1,'Quà Giáng Sinh từ Ông Già Noel')){
          UI.toast(isBlizzard()?'🎅 Ho Ho Ho! Bão tuyết dân vào nhà hết rồi mà con vẫn ra thăm ông à! Mai ghé nhận quà tiếp nhé!':'🎅 Ho Ho Ho! Hôm nay con đã nhận quà rồi, mai ghé lại nhận tiếp nhé!');
          return;
        }
        if(window.HAN_WALLET)window.HAN_WALLET.add(150,'Quà Giáng Sinh từ Ông Già Noel 🎅');
        const treats=['hot_cocoa','candy_cane','yule_log'];
        const pick=treats[Math.random()*treats.length|0];
        if(!ITM.held)ITM.give(pick);
        playJingleBells();
        UI.toast('🎅 Ho Ho Ho! Ông Già Noel tặng con +150 Xu & '+CI(pick).n+'! 🎁');
        return;
      }
    }
    return _useXmas.call(this);
  };

  /* --- 12. CÔNG TẮC NOEL & BÃO TUYẾT TRONG BẢNG ⚙ CÀI ĐẶT --- */
  const setModal=$('#settingsModal');
  if(setModal){
    const row=document.createElement('div');
    row.className='srow';
    row.innerHTML=
      '<div class="sdesc"><b>🎄 Không khí Noel & Tuyết phủ</b>Tuyết phủ đường, sông đóng băng, cây thông, xe ủi tuyết</div>'+
      '<button id="setXmas" class="'+(xmasOn?'on':'')+'">'+(xmasOn?'🎄 Đang bật':'Đang tắt')+'</button>';
    setModal.appendChild(row);

    const rowB=document.createElement('div');
    rowB.className='srow';
    rowB.innerHTML=
      '<div class="sdesc"><b>🌪️ Bão tuyết (10 ngày/lần)</b><span id="setBlizzInfo"></span></div>'+
      '<button id="setBlizz">🌪️ Thử Bão ngay</button>';
    setModal.appendChild(rowB);

    $('#setXmas').onclick=()=>{
      xmasOn=!xmasOn;
      if(!xmasOn){forceBlizz=false;skiOn=false;onIce=false}
      try{localStorage.setItem(XKEY,xmasOn?'1':'0')}catch(e){}
      const b=$('#setXmas');
      b.textContent=xmasOn?'🎄 Đang bật':'Đang tắt';
      b.classList.toggle('on',xmasOn);
      rebakeCityChunks();
      injectXmasProps(ENGINE.m);
      syncBlizzUI();
      if(window.HAN_CLOCK)window.HAN_CLOCK.syncUI();
      UI.toast(xmasOn?'🎄 Đã bật mùa đông Noel & tuyết phủ toàn thành phố!':'✨ Đã tắt mùa đông Noel.');
    };

    $('#setBlizz').onclick=()=>{
      if(!xmasOn){xmasOn=true;try{localStorage.setItem(XKEY,'1')}catch(e){};$('#setXmas').textContent='🎄 Đang bật';$('#setXmas').classList.add('on');rebakeCityChunks();injectXmasProps(ENGINE.m)}
      if(isBlizzard()){
        forceBlizz=false;
        if(dayTotal%10===0){dayTotal++;saveDay()}
      }else{
        forceBlizz=true;
      }
      syncBlizzUI();
      if(window.HAN_CLOCK)window.HAN_CLOCK.syncUI();
    };
  }

  // Làm mới chunk ngay lúc nạp để tuyết phủ đường & sông băng hiện lập tức
  rebakeCityChunks();
  if(ENGINE.m){injectXmasProps(ENGINE.m);refreshPropsLater(ENGINE.m)}
  syncBlizzUI();
  window.HAN_XMAS={
    isOn:()=>xmasOn,
    isBlizzard,
    day:()=>dayTotal,
    toggleSki,
    setBlizzard(v){forceBlizz=!!v;syncBlizzUI();if(window.HAN_CLOCK)window.HAN_CLOCK.syncUI()},
    set(v){xmasOn=!!v;if(!xmasOn){forceBlizz=false;skiOn=false;onIce=false}try{localStorage.setItem(XKEY,xmasOn?'1':'0')}catch(e){}rebakeCityChunks();injectXmasProps(ENGINE.m);syncBlizzUI()}
  };
})();