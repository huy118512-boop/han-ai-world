'use strict';
/* ===== 11. ĐỘNG VẬT DẠO PHỐ & TRẠM THÚ CƯNG (ÂM THANH WEB AUDIO · CẢM XÚC · DÂY XÍCH · CHO ĂN · AI SINH HOẠT THEO LOÀI) ===== */
(()=>{
  const PKEY='han_pets_v1';
  const CATALOG=[
    {id:'cat_orange', type:'cat',  n:'Mèo Cam Mướp',     price:120, c1:'#f59e0b', c2:'#fde68a', acc:'#b45309', say:'Meo meo~ 🐱'},
    {id:'cat_white',  type:'cat',  n:'Mèo Trắng Tuyết',  price:150, c1:'#f8fafc', c2:'#e2e8f0', acc:'#f472b6', say:'Meoww~ ❄️🐱'},
    {id:'cat_calico', type:'cat',  n:'Mèo Tam Thể',      price:160, c1:'#fff7ed', c2:'#ea580c', acc:'#1e293b', say:'Méo mèoo~ 🐱'},
    {id:'dog_corgi',  type:'dog',  n:'Chó Corgi mông to',price:220, c1:'#e07a32', c2:'#fff4de', acc:'#7c2d12', say:'Gâu gâu! 🐶'},
    {id:'dog_husky',  type:'dog',  n:'Chó Husky Tuyết',  price:280, c1:'#64748b', c2:'#f8fafc', acc:'#38bdf8', say:'Ẳng ẳng! 🐺'},
    {id:'dog_shiba',  type:'dog',  n:'Chó Shiba Vàng',   price:240, c1:'#d97706', c2:'#fef3c7', acc:'#dc2626', say:'Gâu gâu~ 🐕'},
    {id:'bird_snow',  type:'bird', n:'Chim Sẻ Tuyết',    price:100, c1:'#e0f2fe', c2:'#38bdf8', acc:'#f59e0b', say:'Chíp chíp! 🐦'},
    {id:'bird_parrot',type:'bird', n:'Vẹt Xanh Cầu Vồng',price:180, c1:'#22c55e', c2:'#f5d86a', acc:'#ef4444', say:'Xin chào! 🦜'},
    {id:'bird_owl',   type:'bird', n:'Cú Tuyết Noel',    price:260, c1:'#f8fafc', c2:'#cbd5e1', acc:'#eab308', say:'Hú hú~ 🦉❄️'}
  ];
  const CBY=Object.fromEntries(CATALOG.map(x=>[x.id,x]));

  /* --- 0. BỘ TỔNG HỢP ÂM THANH WEB AUDIO API (0₫ · PHÂN BIỆT RÕ CHÓ / MÈO / CHIM × VUI / BUỒN) --- */
  const PET_AUDIO=(()=>{
    let actx=null,voices=0;
    function ctxOf(){
      if(!actx){
        const AC=window.AudioContext||window.webkitAudioContext;
        if(AC)try{actx=new AC()}catch(e){actx=null}
      }
      if(actx&&actx.state==='suspended')try{actx.resume()}catch(e){}
      return actx;
    }
    // Mở khóa AudioContext ngay ở lần chạm / bấm phím đầu tiên để trình duyệt không chặn tiếng thú cưng
    function unlock(){
      const c=ctxOf();
      if(c&&c.state==='running'){
        removeEventListener('pointerdown',unlock,true);
        removeEventListener('keydown',unlock,true);
      }
    }
    addEventListener('pointerdown',unlock,true);
    addEventListener('keydown',unlock,true);
    let noiseBuf=null;
    function noiseOf(c){
      if(!noiseBuf){
        noiseBuf=c.createBuffer(1,Math.floor(c.sampleRate*.6),c.sampleRate);
        const d=noiseBuf.getChannelData(0);
        for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;
      }
      return noiseBuf;
    }
    // Giọng formant: các dao động -> bandpass quét nguyên âm -> gain. extra: {lp, noiseHz, noiseGain}
    function voice(c,t0,dur,types,fPts,bpPts,Q,peak,extra){
      if(voices>=6)return;
      voices++;
      const gn=c.createGain(),bp=c.createBiquadFilter();
      bp.type='bandpass';bp.Q.setValueAtTime(Q,t0);
      bp.frequency.setValueAtTime(bpPts[0][1],t0+bpPts[0][0]);
      for(let i=1;i<bpPts.length;i++)bp.frequency.exponentialRampToValueAtTime(Math.max(60,bpPts[i][1]),t0+bpPts[i][0]);
      gn.gain.setValueAtTime(.0001,t0);
      gn.gain.linearRampToValueAtTime(peak,t0+Math.min(.025,dur*.2));
      gn.gain.exponentialRampToValueAtTime(.0001,t0+dur);
      let head=bp;
      if(extra&&extra.lp){
        const lp=c.createBiquadFilter();lp.type='lowpass';lp.frequency.setValueAtTime(extra.lp,t0);
        lp.connect(bp);head=lp;
      }
      let first=null;
      types.forEach(tp=>{
        const osc=c.createOscillator();osc.type=tp;
        osc.frequency.setValueAtTime(fPts[0][1],t0+fPts[0][0]);
        for(let i=1;i<fPts.length;i++)osc.frequency.exponentialRampToValueAtTime(Math.max(40,fPts[i][1]),t0+fPts[i][0]);
        osc.connect(head);osc.start(t0);osc.stop(t0+dur+.02);
        if(!first)first=osc;
      });
      bp.connect(gn);gn.connect(c.destination);
      if(extra&&extra.noiseHz){
        const ns=c.createBufferSource();ns.buffer=noiseOf(c);
        const nb=c.createBiquadFilter();nb.type='bandpass';nb.frequency.setValueAtTime(extra.noiseHz,t0);nb.Q.setValueAtTime(1.2,t0);
        const ng=c.createGain();
        ng.gain.setValueAtTime(.0001,t0);
        ng.gain.linearRampToValueAtTime(peak*(extra.noiseGain||.5),t0+.012);
        ng.gain.exponentialRampToValueAtTime(.0001,t0+dur);
        ns.connect(nb);nb.connect(ng);ng.connect(c.destination);
        ns.start(t0);ns.stop(t0+dur+.02);
      }
      first.onended=()=>{voices=Math.max(0,voices-1)};
    }
    function note(c,t0,dur,type,fPts,gainPeak,lpFreq,vibHz,vibDepth){
      if(voices>=6)return;
      voices++;
      const osc=c.createOscillator(),gn=c.createGain();
      osc.type=type;
      osc.frequency.setValueAtTime(fPts[0][1],t0+fPts[0][0]);
      for(let i=1;i<fPts.length;i++){
        const[dt,f,lin]=fPts[i];
        if(lin)osc.frequency.linearRampToValueAtTime(Math.max(40,f),t0+dt);
        else osc.frequency.exponentialRampToValueAtTime(Math.max(40,f),t0+dt);
      }
      let lfo=null,lfoG=null;
      if(vibHz){
        lfo=c.createOscillator();lfoG=c.createGain();
        lfo.frequency.setValueAtTime(vibHz,t0);
        lfoG.gain.setValueAtTime(vibDepth||8,t0);
        lfo.connect(lfoG);lfoG.connect(osc.frequency);
        lfo.start(t0);lfo.stop(t0+dur+.02);
      }
      gn.gain.setValueAtTime(.0001,t0);
      gn.gain.linearRampToValueAtTime(gainPeak,t0+Math.min(.022,dur*.22));
      gn.gain.exponentialRampToValueAtTime(.0001,t0+dur);
      if(lpFreq){
        const flt=c.createBiquadFilter();
        flt.type='lowpass';flt.frequency.setValueAtTime(lpFreq,t0);
        osc.connect(flt);flt.connect(gn);
      }else osc.connect(gn);
      gn.connect(c.destination);
      osc.onended=()=>{voices=Math.max(0,voices-1)};
      osc.start(t0);osc.stop(t0+dur+.02);
    }
    return{
      play(species,mood,vol=1,target){
        if(target&&mood!=='sad'){
          target.bub=species==='cat'?'Meo meo~':(species==='dog'?'Gâu gâu!':(species==='bird'?'Chíp chíp!':''));
          target.bubT=1.8;
        }
        const c=ctxOf();if(!c)return;
        const now=c.currentTime+.01,v=Math.max(.15,Math.min(1.2,vol));
        try{
          if(species==='dog'){
            if(mood==='sad'){
              // Chó buồn: "ư ử..." trầm kéo dài, rung nhẹ hạ tông
              note(c,now,.30,'triangle',[[0,340],[.08,355],[.30,210]],.075*v,760,6.5,9);
              note(c,now+.36,.42,'sine',[[0,295],[.07,310],[.42,172]],.07*v,680,6,8);
            }else{
              // Chó vui: sủa "gâu gâu!" nhịp nhanh cao khỏe khoắn
              // Chó vui: "gâu! gâu!" — sawtooth trầm qua lowpass 900Hz + lớp noise bandpass 650Hz cho tiếng sủa khàn
              [0,.22].forEach((off,i)=>{
                const b=i?1.06:1;
                voice(c,now+off,.17,['sawtooth'],[[0,170*b],[.05,290*b],[.17,115*b]],[[0,1100],[.05,1500],[.17,700]],1.4,.28*v,{lp:900,noiseHz:650,noiseGain:.45});
              });
            }
          }else if(species==='cat'){
            if(mood==='sad'){
              // Mèo buồn: "meooo..." hạ tông chậm kéo dài
              voice(c,now,.85,['sawtooth','triangle'],[[0,480],[.2,600],[.85,250]],[[0,1500],[.3,950],[.85,560]],3.2,.2*v);
            }else{
              // Mèo vui: "meo meo~" trong trẻo cao vút
              // Mèo vui: "meo~ meo~" — formant e -> a -> o, cao độ 520 -> 820 -> 470Hz
              [0,.38].forEach((off,i)=>{
                const b=i?1.07:1;
                voice(c,now+off,.31,['sawtooth','triangle'],[[0,520*b],[.11,820*b],[.31,470*b]],[[0,1600],[.11,950],[.31,620]],3.2,.24*v);
              });
            }
          }else if(species==='bird'){
            if(mood==='sad'){
              // Chim buồn: kêu ríu rít nhỏ, ngắt quãng hạ giọng
              note(c,now,.06,'sine',[[0,1380],[.06,1020]],.042*v);
              note(c,now+.23,.055,'sine',[[0,1250],[.055,910]],.038*v);
              note(c,now+.50,.08,'sine',[[0,1120],[.08,810]],.035*v);
            }else{
              // Chim vui: "chíp chíp!" lảnh lót cao
              note(c,now,.068,'sine',[[0,1720],[.035,2580],[.068,2150]],.18*v);
              note(c,now+.09,.072,'sine',[[0,1920],[.04,2880],[.072,2380]],.18*v);
              note(c,now+.185,.085,'sine',[[0,2080],[.045,3120],[.085,2620]],.18*v);
            }
          }
        }catch(e){}
      }
    };
  })();

  /* --- QUẢN LÝ DỮ LIỆU THÚ CƯNG SỞ HỮU & ĐỒNG BỘ LOCALSTORAGE --- */
  function normPet(x){
    const sp=CBY[x.cid];
    const mode=['free','home','leash'].includes(x.mode)?x.mode:(x.follow?'leash':'free');
    return{
      uid:String(x.uid||('p'+Date.now()+'_'+(Math.random()*999|0))),
      cid:x.cid,
      name:String(x.name||(sp?sp.n:'Thú cưng')).trim().slice(0,16)||(sp?sp.n:'Thú cưng'),
      hunger:isFinite(+x.hunger)?Math.max(0,Math.min(100,+x.hunger)):88,
      mood:isFinite(+x.mood)?Math.max(0,Math.min(100,+x.mood)):90,
      mode,
      follow:mode==='leash'?1:0
    };
  }

  let owned=[];
  let saveDirty=0,saveFlushT=0;
  try{
    let raw=JSON.parse(localStorage.getItem(PKEY)||'null');
    if((!Array.isArray(raw)||!raw.length)&&window.HAN_HOUSE&&window.HAN_HOUSE.getPetsMeta){
      const backup=window.HAN_HOUSE.getPetsMeta();
      if(Array.isArray(backup)&&backup.length)raw=backup;
    }
    if(Array.isArray(raw)){
      const metaMap={};
      if(window.HAN_HOUSE&&window.HAN_HOUSE.getPetsMeta){
        (window.HAN_HOUSE.getPetsMeta()||[]).forEach(m=>{if(m&&m.uid)metaMap[m.uid]=m});
      }
      owned=raw.filter(x=>x&&CBY[x.cid]).slice(0,12).map(x=>{
        const m=metaMap[x.uid];
        return normPet(m?{...m,...x,hunger:x.hunger!=null?x.hunger:m.hunger,mood:x.mood!=null?x.mood:m.mood,mode:x.mode||m.mode}:x);
      });
    }
  }catch(e){}

  function setPetMode(o,mode){
    o.mode=['free','home','leash'].includes(mode)?mode:'free';
    o.follow=o.mode==='leash'?1:0;
    const ps=petPos[o.uid];
    if(ps){ps.sleeping=0;ps.eatBowl=null;ps.aiT=0}
  }
  function savePets(now){
    if(!now){saveDirty=1;return}
    saveDirty=0;saveFlushT=0;
    try{
      const payload=owned.map(o=>({
        uid:o.uid,cid:o.cid,name:o.name,
        hunger:Math.round(o.hunger*10)/10,
        mood:Math.round(o.mood*10)/10,
        mode:o.mode,
        follow:o.mode==='leash'?1:0
      }));
      localStorage.setItem(PKEY,JSON.stringify(payload));
      if(window.HAN_HOUSE&&window.HAN_HOUSE.syncPetsMeta)window.HAN_HOUSE.syncPetsMeta(payload);
    }catch(e){}
  }
  addEventListener('pagehide',()=>savePets(1));
  addEventListener('beforeunload',()=>savePets(1));

  /* --- TIỆN ÍCH LẤY THÔNG TIN NHÀ, GIỜ & ĐỒ DÙNG THÚ CƯNG --- */
  const curHour=()=>{
    if(window.HAN_HOUSE&&window.HAN_HOUSE.hour)return window.HAN_HOUSE.hour();
    if(window.HAN_CLOCK&&window.HAN_CLOCK.hour)return window.HAN_CLOCK.hour();
    const d=new Date();return d.getHours()+d.getMinutes()/60;
  };
  const isMyHomeMap=m=>{
    if(!m||!String(m.id).startsWith('home'))return false;
    return window.HAN_HOUSE&&window.HAN_HOUSE.isMyHome?!!window.HAN_HOUSE.isMyHome():true;
  };
  const plotGate=()=>{
    if(window.HAN_HOUSE&&window.HAN_HOUSE.myPlotPos)return window.HAN_HOUSE.myPlotPos();
    const hx=typeof HX==='number'?HX:86,hy=typeof HY==='number'?HY:38;
    return{x:hx,y:hy,gx:(hx+.5)*T,gy:(hy+1.6)*T,name:'Nhà của bạn'};
  };
  const baseKind=k=>String(k||'').split('~')[0];
  const canWalk=(x,y,isBird,m)=>{
    if(!m)return false;
    if(x<T||y<2*T||x>(m.d.w-1)*T||y>(m.d.h-1)*T)return false;
    if(m.id==='city'&&typeof CITY!=='undefined'&&CITY.isWater&&CITY.isWater(x,y))return false;
    if(!isBird&&ENGINE.hit(x,y))return false;
    if(isBird&&String(m.id).startsWith('home')&&ENGINE.hit(x,y))return false;
    return true;
  };
  function moveSmart(ent,tx,ty,speed,dt,isBird,m){
    const dx=tx-ent.x,dy=ty-ent.y,d=Math.hypot(dx,dy);
    if(d<=4){ent.mv=0;return true}
    const step=Math.min(d,speed*dt);
    const ux=dx/d,uy=dy/d;
    const nx=ent.x+ux*step,ny=ent.y+uy*step;
    if(canWalk(nx,ny,isBird,m)){
      ent.x=nx;ent.y=ny;ent.mv=1;if(Math.abs(dx)>.6)ent.dir=dx<0?2:3;return d<=step+4;
    }
    // Trượt dọc từng trục hoặc lách góc 45 độ để không kẹt tường
    if(Math.abs(dx)>1&&canWalk(ent.x+Math.sign(dx)*step*.85,ent.y,isBird,m)){
      ent.x+=Math.sign(dx)*step*.85;ent.mv=1;ent.dir=dx<0?2:3;return false;
    }
    if(Math.abs(dy)>1&&canWalk(ent.x,ent.y+Math.sign(dy)*step*.85,isBird,m)){
      ent.y+=Math.sign(dy)*step*.85;ent.mv=1;return false;
    }
    for(const ang of[.85,-.85,1.5,-1.5]){
      const ca=Math.cos(ang),sa=Math.sin(ang),rx=(ux*ca-uy*sa)*step*.8,ry=(ux*sa+uy*ca)*step*.8;
      if(canWalk(ent.x+rx,ent.y+ry,isBird,m)){
        ent.x+=rx;ent.y+=ry;ent.mv=1;if(Math.abs(rx)>.5)ent.dir=rx<0?2:3;return false;
      }
    }
    ent.mv=0;return false;
  }

  /* --- 1. VẼ PIXEL ART MÈO · CHÓ · CHIM · TUẦN LỘC (HỖ TRỢ DÁNG BUỒN · CÚI ĐẦU ĂN · CUỘN NGỦ · BONG BÓNG) --- */
  function drawSpeechBubble(g,cx,topY,text,tint){
    if(!text)return;
    g.save();
    g.font="bold 8px 'Segoe UI',Arial,sans-serif";
    g.textAlign='center';
    const tw=Math.ceil(g.measureText(text).width)+10,bh=13;
    const bx=Math.round(cx-tw/2),by=Math.round(topY-bh-4);
    g.fillStyle='rgba(20,15,32,0.88)';
    g.fillRect(bx-1,by-1,tw+2,bh+2);
    g.fillRect(Math.round(cx)-2,by+bh+1,4,2);
    g.fillStyle=tint||'#fff7ed';
    g.fillRect(bx,by,tw,bh);
    g.fillRect(Math.round(cx)-1,by+bh,2,2);
    g.fillStyle='#1e1b2e';
    g.fillText(text,cx,by+9.5);
    g.restore();
  }

  function drawMiniTreatDish(g,cx,cy,flip){
    const bx=Math.round(cx+flip*9),by=Math.round(cy-3);
    OL(g,bx-5,by,10,5,'#dc2626');
    R(g,bx-3,by-1,6,3,'#d97706');
    R(g,bx-2,by-2,2,2,'#fbbf24');
  }

  function drawAnimal(g,cx,cy,spec,dir,mv,t,nameTag,st){
    const S=st||{};
    const sad=!!S.sad,eating=!!S.eating,sleeping=!!S.sleeping,rolling=!!S.rolling;
    const step=mv&&!sleeping&&!eating?((t*(sad?5:10)|0)%2):0;
    const flip=(dir===2)?-1:1;
    const eatDip=eating?Math.round(2+Math.abs(Math.sin(t*15))*2.5):(sad?1:0);

    if(eating&&S.treatDish)drawMiniTreatDish(g,cx,cy,flip);

    g.save();
    g.translate(cx,cy);
    // Bóng dưới chân
    g.fillStyle='rgba(20,15,35,0.26)';
    g.beginPath();g.ellipse(0,-1,spec.type==='bird'?5:(spec.type==='deer'?11:7),3,0,0,6.28);g.fill();

    if(spec.type==='bird'){
      const fly=sleeping?-2:(eating?-1:(sad?(mv?-3-Math.sin(t*7)*1.2:-1):(mv?(-8-Math.sin(t*14)*4):(-2-Math.sin(t*4)*1))));
      g.translate(0,fly);
      g.scale(flip,1);
      if(sleeping){
        // Chim đậu cuộn tròn ngủ êm
        OL(g,-5,-7,10,7,spec.c1);R(g,-3,-5,5,3,spec.c2);
        OL(g,-3,-6,6,3,spec.c2);
        R(g,2,-5,2,1,OUT); // mắt nhắm
        R(g,5,-5,2,2,spec.acc||'#f59e0b');
      }else{
        OL(g,-5,-8+Math.round(eatDip*.4),10,7,spec.c1);
        R(g,-3,-6+Math.round(eatDip*.4),5,3,spec.c2);
        // Cánh: khi buồn xệ cánh thấp (-4), khi vui vỗ cao (-11..-6)
        const wingY=sad?-4:(mv?((t*16|0)%2?-11:-6):-7);
        OL(g,-2,wingY+Math.round(eatDip*.3),6,3,spec.c2);
        R(g,5,-6+eatDip,3,2,spec.acc||'#f59e0b'); // mỏ cúi mổ hạt khi ăn
        R(g,2,-7+Math.round(eatDip*.6),1,1,OUT);
        if(sad)R(g,2,-6,1,1,'#38bdf8'); // giọt lệ buồn
        R(g,-7,sad?-3:-5,3,2,spec.c2);
      }
    }else if(spec.type==='cat'){
      g.scale(flip,1);
      if(sleeping){
        // Mèo nằm cuộn tròn ngủ ấm áp
        const br=Math.sin(t*2.2)*.4;
        OL(g,-7,-6,14,6+br,spec.c1);R(g,-4,-5,8,3,spec.c2);
        OL(g,1,-8,7,6,spec.c1);
        R(g,2,-10,2,2,spec.c1);R(g,6,-10,2,2,spec.c1);
        R(g,3,-6,2,1,OUT);R(g,6,-6,2,1,OUT); // mắt nhắm ngủ
        OL(g,-8,-4,5,3,spec.c1); // đuôi ôm quanh người
      }else{
        if(rolling)g.rotate(Math.sin(t*5)*.18);
        const wag=sad?2:Math.round(Math.sin(t*(eating?9:5))*2);
        OL(g,-9,sad?-6:(-10+wag),3,sad?4:6,spec.c1); // buồn thì cụp đuôi xuống thấp
        OL(g,-6,-8,12,6,spec.c1);R(g,-3,-6,6,3,spec.c2);
        R(g,-5,-2-step,2,3,spec.c1);R(g,3,-2-(1-step),2,3,spec.c1);
        OL(g,2,-13+eatDip,8,7,spec.c1);
        if(sad){
          // Tai mèo cụp ngang xuống hai bên khi buồn/đói
          R(g,0,-12+eatDip,2,2,spec.c1);R(g,10,-12+eatDip,2,2,spec.c1);
        }else{
          R(g,2,-15+eatDip,2,2,spec.c1);R(g,8,-15+eatDip,2,2,spec.c1);
        }
        R(g,4,-11+eatDip,1,1,OUT);R(g,8,-11+eatDip,1,1,OUT);
        if(sad){R(g,4,-10+eatDip,1,1,'#60a5fa');R(g,8,-10+eatDip,1,1,'#60a5fa')}
        R(g,6,-9+eatDip,2,1,'#f472b6');
        R(g,3,-6+Math.min(2,eatDip),6,1,spec.acc||'#ef4444');
      }
    }else if(spec.type==='dog'){
      g.scale(flip,1);
      if(sleeping){
        // Chó nằm cuộn tròn thở đều
        OL(g,-8,-7,16,7,spec.c1);R(g,-5,-5,9,3,spec.c2);
        OL(g,2,-10,8,7,spec.c1);R(g,6,-7,5,3,spec.c2);
        R(g,3,-11,3,3,spec.acc||'#7c2d12');
        R(g,5,-8,2,1,OUT); // mắt nhắm
      }else{
        const wag=sad?3:Math.round(Math.sin(t*(S.fastWag?18:10))*2.2);
        OL(g,-10,sad?-6:(-9+wag),3,4,spec.c2); // buồn cụp đuôi, vui vẫy đuôi tít
        OL(g,-7,-9,14,7,spec.c1);R(g,-4,-6,8,4,spec.c2);
        R(g,-6,-2-step,3,3,spec.c2);R(g,4,-2-(1-step),3,3,spec.c2);
        OL(g,3,-15+eatDip,9,8,spec.c1);R(g,6,-11+eatDip,6,4,spec.c2);
        if(sad){
          // Tai chó cụp rũ xuống hai bên má
          R(g,1,-13+eatDip,3,4,spec.acc||'#7c2d12');R(g,10,-13+eatDip,2,4,spec.acc||'#7c2d12');
        }else{
          R(g,3,-16+eatDip,3,3,spec.acc||'#7c2d12');R(g,9,-16+eatDip,2,3,spec.acc||'#7c2d12');
        }
        R(g,6,-13+eatDip,1,1,OUT);R(g,10,-11+eatDip,2,1,OUT);
        if(sad)R(g,6,-12+eatDip,1,1,'#60a5fa');
        R(g,4,-7+Math.min(2,eatDip),7,2,'#dc2626');
      }
    }else if(spec.type==='deer'){
      g.scale(flip,1);
      OL(g,-9,-14,18,8,'#92400e');R(g,-6,-10,12,3,'#d97706');
      R(g,-8,-6-step,3,6,'#78350f');R(g,5,-6-(1-step),3,6,'#78350f');
      OL(g,5,-21,8,8,'#92400e');R(g,12,-17,2,2,'#ef4444');
      R(g,8,-19,1,1,OUT);
      R(g,6,-26,2,5,'#d9a93a');R(g,4,-25,2,2,'#d9a93a');R(g,9,-26,2,5,'#d9a93a');R(g,11,-25,2,2,'#d9a93a');
      R(g,6,-13,6,2,'#dc2626');
    }
    g.restore();

    const ny=cy-(spec.type==='deer'?30:(spec.type==='bird'?22:20));
    if(nameTag){
      g.font="bold 7.5px 'Segoe UI',Arial,sans-serif";g.textAlign='center';
      g.fillStyle=OUT;g.fillText(nameTag,cx+1,ny+1);
      g.fillStyle=sad?'#93c5fd':'#fef08a';g.fillText(nameTag,cx,ny);
    }
    if(S.bubble){
      drawSpeechBubble(g,cx,nameTag?ny-7:ny,S.bubble,S.bubbleTint);
    }
  }

  /* --- VẼ SỢI DÂY XÍCH MẢNH CONG NHẸ THEO VẬT LÝ (quadraticCurveTo) --- */
  function drawLeashCurve(g,p,ps,spec,hop,t,idx){
    const pMv=!!(ENGINE.keys&&(ENGINE.keys.w||ENGINE.keys.a||ENGINE.keys.s||ENGINE.keys.d||ENGINE.keys.ArrowUp||ENGINE.keys.ArrowDown||ENGINE.keys.ArrowLeft||ENGINE.keys.ArrowRight));
    const handBob=pMv?Math.sin(t*12)*1.5:0;
    const hx=p.x+(p.dir===2?-6:(p.dir===3?6:5));
    const hy=p.y-14+handBob;
    const flip=ps.dir===2?-1:1;
    let cx2,cy2;
    if(spec.type==='bird'){
      const fly=ps.mv?(-8-Math.sin(t*14)*4):(-2-Math.sin(t*4)*1);
      cx2=ps.x+flip*2;cy2=ps.y-hop+fly-4;
    }else if(spec.type==='cat'){
      cx2=ps.x+flip*5;cy2=ps.y-hop-6;
    }else{
      cx2=ps.x+flip*6;cy2=ps.y-hop-7;
    }
    const dist=Math.hypot(cx2-hx,cy2-hy);
    // Dây võng xuống tự nhiên khi đứng gần, căng nhẹ khi đi xa + dao động mềm khi bước
    const sag=Math.max(2.5,Math.min(18,19-dist*.22))+Math.sin(t*5.5+idx)*(ps.mv||pMv?1.7:.5);
    const mx=(hx+cx2)*.5,my=(hy+cy2)*.5+sag;

    g.save();
    g.lineCap='round';
    g.beginPath();g.moveTo(hx,hy);g.quadraticCurveTo(mx,my,cx2,cy2);
    g.strokeStyle='rgba(24,18,32,0.72)';g.lineWidth=2.3;g.stroke();
    g.beginPath();g.moveTo(hx,hy);g.quadraticCurveTo(mx,my,cx2,cy2);
    g.strokeStyle=spec.acc||'#d97706';g.lineWidth=1.15;g.stroke();
    // Khóa móc kim loại nhỏ ở cổ thú cưng
    g.fillStyle='#fde047';g.fillRect(Math.round(cx2)-1,Math.round(cy2)-1,2,2);
    g.restore();
  }

  /* --- 2. TRẠM THÚ CƯNG (PET SHOP) NGOÀI PHỐ --- */
  // Vị trí Trạm Thú Cưng (đơn vị ô): nguồn duy nhất cho công trình, bản đồ và chó quanh trạm
  const PET_TX=38.6,PET_TY=56.8;
  KIND.pet_shop={
    w:160,h:146,col:[72,26],sh:42,lt:[0,-48,88,.6],
    act:'open_pet_shop',lab:'Vào Trạm Thú Cưng 🐾 (Mua Mèo · Chó · Chim)',
    d(g){
      OL(g,8,54,144,88,'#fff4e6');R(g,10,126,140,14,'#e2d4c0');
      OL(g,2,36,156,20,'#0d9488');R(g,4,38,152,3,'#5eead4');R(g,4,52,152,4,'#115e59');
      OL(g,24,18,112,20,'#1e293b');R(g,26,20,108,16,'#0f766e');R(g,26,20,108,2,'#fde047');
      g.font="bold 9px 'Segoe UI',Arial,sans-serif";g.textAlign='center';g.fillStyle='#fef08a';
      g.fillText('🐾 TRẠM THÚ CƯNG',80,32);
      [[16,66,42,38],[102,66,42,38]].forEach(([x,y,w,h],idx)=>{
        OL(g,x,y,w,h,'#0f766e');R(g,x+2,y+2,w-4,h-4,'#bae6fd');R(g,x+4,y+4,6,h-8,'#e0f2fe');
        if(idx===0){OL(g,x+14,y+22,12,10,'#f59e0b');R(g,x+14,y+20,3,3,'#f59e0b');R(g,x+23,y+20,3,3,'#f59e0b')}
        else{OL(g,x+14,y+20,14,12,'#e07a32');R(g,x+18,y+25,6,5,'#fff4de')}
      });
      OL(g,64,86,32,54,'#78350f');R(g,67,89,26,48,'#b45309');R(g,88,112,2,4,'#fde047');
    }
  };

  if(typeof WMAP!=='undefined'&&WMAP._z&&!WMAP._z.some(z=>z.id==='pet_shop')){
    const MW=380,MH=240,tx=PET_TX,ty=PET_TY,x=tx/GEO.W*MW,y=ty/GEO.H*MH;
    WMAP._z.push({id:'pet_shop',open:1,to:['city',PET_TX,PET_TY+1.8],l:'Trạm Thú Cưng Hân Academy',s:'🐾 Thú Cưng',gp:'Đại lộ Ven Sông Tây',tx,ty,col:'#14b8a6',d:'Mua Mèo, Chó, Chim cưng bằng Xu Học Viện, đặt tên và dắt đi khắp thành phố hoặc nuôi ở Nhà số 01!',x,y,hv:0,rc:[x-20,y-16,40,32]});
  }

  /* --- 3. ĐỘNG VẬT HOANG DÃ & THÚ CƯNG HÀNG XÓM DẠO CHƠI TRÊN PHỐ --- */
  const WILD_DEFS=[
    {type:'cat', c1:'#f59e0b',c2:'#fde68a',acc:'#b45309',hx:38,hy:42,say:'Meo meo~ 🐱'},
    {type:'dog', c1:'#e07a32',c2:'#fff4de',acc:'#7c2d12',hx:PET_TX+.2,hy:PET_TY+1.2,say:'Gâu gâu! 🐶'},
    {type:'bird',c1:'#e0f2fe',c2:'#38bdf8',acc:'#f59e0b',hx:35,hy:38,say:'Chíp chíp! 🐦'},
    {type:'bird',c1:'#22c55e',c2:'#f5d86a',acc:'#ef4444',hx:61,hy:67,say:'Chíp chíp~ 🦜'},
    {type:'deer',c1:'#92400e',c2:'#d97706',acc:'#ef4444',hx:62,hy:69,say:'Tuần lộc Rudolph đang dạo chơi! 🦌'},
    {type:'deer',c1:'#92400e',c2:'#d97706',acc:'#ef4444',hx:37,hy:35,say:'Tuần lộc vẫy đuôi chào bạn! 🦌✨'},
    {type:'cat', c1:'#f8fafc',c2:'#e2e8f0',acc:'#f472b6',hx:26,hy:62,say:'Meow~ (Mèo quán Café) 🐱'},
    {type:'dog', c1:'#64748b',c2:'#f8fafc',acc:'#38bdf8',hx:104,hy:40,say:'Gâu! Husky thích tuyết lắm! 🐺'},
    // Thú cưng hàng xóm dạo quanh khu dân cư để thú cưng thả tự do luôn có bạn cùng loài chơi chung
    {type:'dog', nb:1,offX:-4.5,offY:3.2,c1:'#d97706',c2:'#fef3c7',acc:'#dc2626',hx:82,hy:41,say:'Gâu gâu! (Chó Shiba hàng xóm) 🐕'},
    {type:'cat', nb:1,offX:4.5, offY:2.8,c1:'#fff7ed',c2:'#ea580c',acc:'#1e293b',hx:90,hy:41,say:'Meo meo~ (Mèo Tam Thể hàng xóm) 🐱'},
    {type:'bird',nb:1,offX:-2.0,offY:4.2,c1:'#e0f2fe',c2:'#38bdf8',acc:'#f59e0b',hx:84,hy:42,say:'Chíp chíp! (Chim sẻ khu phố) 🐦'}
  ];
  const wildList=WILD_DEFS.map((w,i)=>({...w,id:'w'+i,x:w.hx*T,y:w.hy*T,tx:w.hx*T,ty:w.hy*T,dir:3,mv:0,tt:1+i*.4,grpT:0,grpIcon:''}));

  function syncNeighborAnchors(){
    const pg=plotGate();
    wildList.forEach(a=>{
      if(!a.nb)return;
      const nx=pg.x+a.offX,ny=pg.y+a.offY;
      if(Math.hypot(a.hx-nx,a.hy-ny)>3){
        a.hx=nx;a.hy=ny;a.x=nx*T;a.y=ny*T;a.tx=a.x;a.ty=a.y;
      }
    });
  }

  const petPos={};   // {uid: {x,y,dir,mv,map,hop,eatT,greetT,bub,bubT,sadT,aiState,aiT,tx,ty,sleeping,stamina,grpSndT}}
  const riding={};   // {uid: true}
  const boarding={}; // {uid: giây còn lại}
  const DRVx=()=>window.HAN_DRIVE;
  const carNow=()=>{const D=DRVx();return !!(D&&D.isCar&&D.isCar())};

  let lastMapId=null,awayGateSec=0;
  const lastGreetByMap={};

  function ensurePos(o,m,idx,spawnNearGate){
    let ps=petPos[o.uid];
    const p=ENGINE.p,pg=plotGate();
    if(!ps){
      ps=petPos[o.uid]={
        x:p.x-(idx+1)*18,y:p.y+8,dir:3,mv:0,map:m.id,hop:0,bedLift:0,
        eatT:0,treatDish:0,eatBowl:null,greetT:0,bub:'',bubT:0,
        sadT:5+Math.random()*6,aiState:'roam',aiT:2+idx*1.3,
        tx:p.x,ty:p.y,wpT:0,sleeping:0,stamina:75+Math.random()*25,grpSndT:4+Math.random()*5
      };
    }
    if(ps.map!==m.id){
      ps.map=m.id;ps.mv=0;ps.sleeping=0;ps.bedLift=0;ps.eatBowl=null;
      if(o.mode==='leash'){
        ps.x=p.x-(idx+1)*16;ps.y=p.y+8;
      }else if(isMyHomeMap(m)){
        // Đặt trong nhà (ưu tiên Chuồng quây / Phòng Pet hoặc quanh Sảnh đón chủ)
        const spot=findHomeAnchor(o,m,idx);
        ps.x=spot[0];ps.y=spot[1];
      }else if(m.id==='city'&&spawnNearGate){
        ps.x=pg.gx+((idx%3)-1)*26;ps.y=pg.gy+16+(idx/3|0)*18;
      }else{
        ps.x=p.x-(idx+1)*18;ps.y=p.y+8;
      }
      ps.tx=ps.x;ps.ty=ps.y;ps.wpT=0;
    }
    return ps;
  }

  function findPetObjs(m,pred){
    if(!m||!Array.isArray(m.objs))return[];
    return m.objs.filter(ob=>{const K=KIND[ob.k];return K&&pred(K,ob,baseKind(ob.k))});
  }
  function findHomeAnchor(o,m,idx){
    const sp=CBY[o.cid];
    if(o.mode==='home'){
      const pens=findPetObjs(m,K=>K.petPen);
      if(pens.length){const pn=pens[idx%pens.length];return[pn.x+((idx%3)-1)*12,pn.y-14]}
    }
    if(sp){
      const beds=findPetObjs(m,K=>K.petBed&&K.petType===sp.type);
      if(beds.length){const b=beds[idx%beds.length];return[b.x,b.y+6]}
    }
    const prs=window.HAN_HOUSE&&window.HAN_HOUSE.petRooms?window.HAN_HOUSE.petRooms(0):[];
    if(prs.length){const r=prs[0];return[(r.x+r.w*.5+((idx%3)-1)*.7)*T,(r.y+r.h*.55)*T]}
    return[(10.5+((idx%3)-1)*1.1)*T,(13.2+(idx/3|0)*.8)*T];
  }

  function isPetHere(o,m){
    if(!m)return false;
    if(o.mode==='leash')return true;
    if(o.mode==='home')return isMyHomeMap(m)&&(m.id==='home0'||(petPos[o.uid]&&petPos[o.uid].callMap===m.id));
    // mode === 'free': ở trong nhà khi chủ ở nhà, hoặc dạo sân/khu phố khi chủ ở ngoài city
    if(isMyHomeMap(m))return m.id==='home0'||(petPos[o.uid]&&petPos[o.uid].callMap===m.id);
    return m.id==='city';
  }

  /* --- HIỆU ỨNG ĐÓN CHỦ VỀ NHÀ (CHẠY ÙA RA CỬA + NHẢY NHÓT + BONG BÓNG + TIẾNG VUI CÁCH NHAU 0.25s) --- */
  function greetTextOf(type){
    return type==='dog'?'Gâu gâu! 🐾':(type==='cat'?'Meo meo~ 💕':'Chíp chíp! 🎵');
  }
  function triggerWelcomeHome(m,anchorX,anchorY){
    const now=ENGINE.t||0;
    if(now-(lastGreetByMap[m.id]||-99)<6)return;
    const candidates=owned.filter(o=>o.mode!=='leash'&&isPetHere(o,m));
    if(!candidates.length)return;
    lastGreetByMap[m.id]=now;
    candidates.forEach((o,idx)=>{
      const sp=CBY[o.cid];if(!sp)return;
      const ps=ensurePos(o,m,idx,1);
      ps.sleeping=0;ps.bedLift=0;ps.eatT=0;ps.eatBowl=null;
      ps.greetT=3.8;
      ps.greetAx=anchorX;ps.greetAy=anchorY;
      ps.bub=greetTextOf(sp.type);
      ps.bubT=3.9;
      o.mood=Math.min(100,o.mood+15);
      // Nếu đang đứng quá xa cổng/cửa thì dịch lại vùng sảnh/sân để người chơi thấy ngay đám thú cưng chạy ùa tới
      if(Math.hypot(ps.x-anchorX,ps.y-anchorY)>230){
        const a=-Math.PI*.5+((idx-(candidates.length-1)/2)*.48);
        ps.x=anchorX+Math.cos(a)*125;
        ps.y=anchorY+(m.id==='city'?-55:-85)+Math.sin(a)*25;
      }
      setTimeout(()=>{
        if(ENGINE.m&&ENGINE.m.id===m.id){
          PET_AUDIO.play(sp.type,'happy',.95);
          if(typeof ITM!=='undefined'&&ITM.burst)ITM.burst(4,'♥','#f472b6');
        }
      },idx*250);
    });
    savePets(0);
  }

  /* --- CHO THÚ CƯNG ĂN (TRỰC TIẾP HOẶC TỰ CHẠY LẠI BÁT ĂN pet_bowl) --- */
  function startEating(o,ps,bowlObj){
    const sp=CBY[o.cid];if(!sp)return;
    if(bowlObj&&window.HAN_HOUSE&&window.HAN_HOUSE.eatBowl){
      window.HAN_HOUSE.eatBowl(bowlObj,25);
    }
    ps.sleeping=0;ps.bedLift=0;ps.mv=0;ps.eatBowl=null;
    ps.eatT=2.5;
    ps.treatDish=!bowlObj;
    ps.bub='Măm măm! 🍖';ps.bubT=2.6;
    o.hunger=100;
    o.mood=Math.min(100,Math.max(45,o.mood+26));
    PET_AUDIO.play(sp.type,'happy',.95);
    if(typeof ITM!=='undefined'&&ITM.burst)ITM.burst(7,'🍖','#f59e0b');
    savePets(1);
  }

  function feedPetDirect(o){
    const m=ENGINE.m;if(!m)return;
    const idx=Math.max(0,owned.indexOf(o));
    const ps=ensurePos(o,m,idx,1);
    const bowls=findPetObjs(m,(K,ob)=>K.petBowl&&(!window.HAN_HOUSE||window.HAN_HOUSE.getBowlFood(ob)>0));
    let nearB=null,bestD=72;
    bowls.forEach(b=>{const d=Math.hypot(b.x-ps.x,b.y-ps.y);if(d<bestD){bestD=d;nearB=b}});
    startEating(o,ps,nearB);
    UI.toast('🍖 Đã cho '+o.name+' ăn no nê (Độ no 100%, Tâm trạng +22)!');
  }

  // Thả thú cưng xuống cạnh cửa sau ô tô
  function unloadPet(o){
    delete riding[o.uid];delete boarding[o.uid];
    const D=DRVx(),ps=petPos[o.uid];if(!ps||!D||!D.v)return;
    const[dx,dy]=D.doorPos(1);ps.x=dx;ps.y=dy+6;ps.mv=0;ps.hop=.35;ps.map=D.v.map;
  }

  /* --- 4. BỘ MÁY TRẠNG THÁI AI TỰ NHIÊN & VÒNG LẶP CẬP NHẬT 60 FPS --- */
  function pickFreeState(o,ps,sp,m){
    const hr=curHour(),night=(hr>=21||hr<5.5);
    const samePool=findSameSpeciesPartners(o,ps,sp,m);
    const r=Math.random();
    if(night&&r<.72)return'sleep';
    if(ps.stamina<32&&r<.62)return'sleep';
    if(samePool.length&&r<(night?.22:.52))return'play_group';
    if(!night&&r<.18)return'sleep';
    return'roam';
  }

  function findSameSpeciesPartners(o,ps,sp,m){
    const res=[];
    owned.forEach(o2=>{
      if(o2.uid===o.uid||riding[o2.uid]||o2.mode==='leash')return;
      const sp2=CBY[o2.cid],ps2=petPos[o2.uid];
      if(!sp2||sp2.type!==sp.type||!ps2||ps2.map!==m.id||ps2.sleeping||ps2.eatT>0)return;
      if(Math.hypot(ps2.x-ps.x,ps2.y-ps.y)<18*T)res.push({x:ps2.x,y:ps2.y,isOwned:1,ps:ps2});
    });
    if(m.id==='city'){
      const blizz=!!(window.HAN_XMAS&&window.HAN_XMAS.isBlizzard&&window.HAN_XMAS.isBlizzard());
      if(!blizz){
        wildList.forEach(w=>{
          if(w.type!==sp.type)return;
          if(Math.hypot(w.x-ps.x,w.y-ps.y)<19*T)res.push({x:w.x,y:w.y,wild:w});
        });
      }
    }
    return res;
  }

  function findSleepTarget(o,ps,sp,m,idx){
    const beds=findPetObjs(m,K=>K.petBed&&K.petType===sp.type);
    if(beds.length){
      let best=beds[0],bd=1e9;
      beds.forEach(b=>{const d=Math.hypot(b.x-ps.x,b.y-ps.y);if(d<bd){bd=d;best=b}});
      const ox=sp.type==='cat'?best.x-5:best.x;
      const lift=sp.type==='bird'?36:(sp.type==='cat'?17:14);
      return[ox,best.y+6,lift];
    }
    const prs=isMyHomeMap(m)&&window.HAN_HOUSE&&window.HAN_HOUSE.petRooms?window.HAN_HOUSE.petRooms():[];
    if(prs.length){const r=prs[0];return[(r.x+r.w*.5+((idx%3)-1)*.6)*T,(r.y+r.h*.5)*T,0]}
    if(isMyHomeMap(m)){
      const soft=findPetObjs(m,K=>K.seat||K.bed||K.petItem==='pet_rug');
      if(soft.length){const s=soft[idx%soft.length];return[s.x,s.y+4,6]}
      return[(9.5+(idx%3))*T,12.5*T,0];
    }
    const pg=plotGate();
    return[pg.gx-36+(idx%3)*18,pg.gy+8,0];
  }

  function pickRoamWaypoint(o,ps,sp,m,idx){
    const isBird=sp.type==='bird';
    if(isMyHomeMap(m)){
      const prs=window.HAN_HOUSE&&window.HAN_HOUSE.petRooms?window.HAN_HOUSE.petRooms():[];
      for(let k=0;k<8;k++){
        let wx,wy;
        if(prs.length&&Math.random()<.45){
          const r=prs[0];wx=(r.x+.8+Math.random()*(r.w-1.6))*T;wy=(r.y+.9+Math.random()*(r.h-1.6))*T;
        }else{
          wx=(2+Math.random()*23)*T;wy=(3+Math.random()*12.5)*T;
        }
        if(canWalk(wx,wy,isBird,m))return[wx,wy];
      }
      return[10.5*T,13.5*T];
    }
    const pg=plotGate();
    for(let k=0;k<10;k++){
      const ang=Math.random()*6.28,rad=(1.6+Math.random()*7.5)*T;
      const wx=pg.gx+Math.cos(ang)*rad,wy=pg.gy+18+Math.sin(ang)*rad*.75;
      if(canWalk(wx,wy,isBird,m))return[wx,wy];
    }
    return[pg.gx,pg.gy+20];
  }

  function stepAnimals(dt){
    const m=ENGINE.m;if(!m)return;
    const p=ENGINE.p,t=ENGINE.t||0;
    if(m.id==='city')syncNeighborAnchors();

    // Theo dõi chuyển map & khoảng cách cổng nhà để kích hoạt Hiệu ứng Đón Chủ Về Nhà (> 15 giây đi xa hoặc từ phố bước vào nhà)
    const pg=plotGate();
    if(lastMapId!==m.id){
      const prev=lastMapId;
      lastMapId=m.id;
      if(prev&&!String(prev).startsWith('home')&&m.id==='home0'&&isMyHomeMap(m)){
        awayGateSec=0;
        triggerWelcomeHome(m,10.5*T,15.0*T);
      }
    }
    if(isMyHomeMap(m)){
      awayGateSec=0;
    }else if(m.id==='city'){
      const dg=Math.hypot(p.x-pg.gx,p.y-pg.gy);
      if(dg>7.2*T)awayGateSec+=dt;
      else if(dg<=4.8*T&&awayGateSec>15){
        awayGateSec=0;
        triggerWelcomeHome(m,p.x,p.y+8);
      }
    }else{
      awayGateSec+=dt;
    }

    // Lưu định kỳ nhẹ nhàng (4s/lần) để giữ nguyên 60 FPS
    if(saveDirty){
      saveFlushT+=dt;
      if(saveFlushT>=4)savePets(1);
    }

    Object.values(petPos).forEach(ps=>{
      if(ps.hop>0)ps.hop=Math.max(0,ps.hop-dt);
      if(ps.bubT>0){ps.bubT=Math.max(0,ps.bubT-dt);if(ps.bubT<=0)ps.bub=''}
    });

    // Cập nhật chỉ số hunger & mood tự nhiên cho TOÀN BỘ thú cưng sở hữu
    const pMoving=!!(ENGINE.keys&&(ENGINE.keys.w||ENGINE.keys.a||ENGINE.keys.s||ENGINE.keys.d||ENGINE.keys.ArrowUp||ENGINE.keys.ArrowDown||ENGINE.keys.ArrowLeft||ENGINE.keys.ArrowRight));
    owned.forEach(o=>{
      const ps=petPos[o.uid];
      const slp=!!(ps&&ps.sleeping),eatingNow=!!(ps&&ps.eatT>0);
      if(!eatingNow)o.hunger=Math.max(0,o.hunger-(slp?.015:.035)*dt);
      if(o.mode==='leash'){
        o.mood=Math.min(100,o.mood+(pMoving?2.5:.7)*dt);
      }else if(ps&&ps.aiState==='play_group'&&!slp){
        o.mood=Math.min(100,o.mood+1.4*dt);
      }else{
        const loss=(o.mode==='home'?.06:.025)+(o.hunger<30?.04:0);
        o.mood=Math.max(0,o.mood-loss*dt);
      }
      saveDirty=1;
    });

    const blizz=!!(window.HAN_XMAS&&window.HAN_XMAS.isBlizzard&&window.HAN_XMAS.isBlizzard());

    // 1. Động vật dạo phố & thú cưng hàng xóm trên city
    if(m.id==='city'&&!blizz){
      wildList.forEach((a,wi)=>{
        if(a.grpT>0){
          a.grpT-=dt;
          if(a.type==='dog'){
            const ang=t*2.4+wi*2.1,tx=a.gx+Math.cos(ang)*23,ty=a.gy+Math.sin(ang)*16;
            moveSmart(a,tx,ty,74,dt,false,m);
          }else if(a.type==='cat'){
            const tx=a.gx+Math.cos(wi*2.2)*13,ty=a.gy+Math.sin(wi*2.2)*10;
            moveSmart(a,tx,ty,36,dt,false,m);
          }else if(a.type==='bird'){
            const circling=((t*.25)|0)%2===0;
            const ang=t*2.8+wi*2.1;
            const tx=a.gx+Math.cos(ang)*(circling?24:11),ty=a.gy+Math.sin(ang)*(circling?16:8);
            moveSmart(a,tx,ty,circling?68:42,dt,true,m);
          }
          return;
        }
        a.grpIcon='';
        a.tt-=dt;
        if(a.tt<=0){
          a.tx=(a.hx+(Math.random()-.5)*6)*T;
          a.ty=(a.hy+(Math.random()-.5)*5)*T;
          a.tt=2.5+Math.random()*4;
          a.pause=Math.random()<.42;
        }
        a.mv=0;
        if(!a.pause){
          const dx=a.tx-a.x,dy=a.ty-a.y,d=Math.hypot(dx,dy);
          if(d>4){
            const sp=(a.type==='bird'?46:(a.type==='dog'?34:24))*dt;
            const nx=a.x+dx/d*sp,ny=a.y+dy/d*sp;
            if(!CITY.isWater(nx,ny)&&(a.type==='bird'||!ENGINE.hit(nx,ny))){a.x=nx;a.y=ny;a.mv=1;a.dir=dx<0?2:3}else a.tt=0;
          }
        }
      });
    }

    // 2. Thú cưng người chơi sở hữu
    const inCar=!!(window.HAN_DRIVE&&window.HAN_DRIVE.inCar);
    const active=owned.filter(o=>isPetHere(o,m));

    active.forEach((o,idx)=>{
      const spec=CBY[o.cid];if(!spec)return;
      const isBird=spec.type==='bird';
      const D=DRVx();

      // Đang ngồi trong ô tô
      if(riding[o.uid]){
        if(carNow()&&D.v){const ps0=petPos[o.uid];if(ps0){ps0.x=D.v.x;ps0.y=D.v.y;ps0.mv=0;ps0.map=m.id}return}
        unloadPet(o);
      }

      const ps=ensurePos(o,m,idx,1);
      const isSad=(o.hunger<30||o.mood<30);

      // Chạy tới cửa sau ô tô nhảy lên xe
      if(boarding[o.uid]!=null){
        if(!carNow()||!D.v){delete boarding[o.uid]}
        else{
          boarding[o.uid]-=dt;
          const[bx,by]=D.doorPos(1),bdx=bx-ps.x,bdy=by-ps.y,bd=Math.hypot(bdx,bdy);
          if(bd>8&&boarding[o.uid]>0){const sp2=Math.min(bd,200*dt);ps.x+=bdx/bd*sp2;ps.y+=bdy/bd*sp2;ps.mv=1;ps.dir=bdx<0?2:3;return}
          delete boarding[o.uid];riding[o.uid]=true;ps.mv=0;PET_AUDIO.play(spec.type,'happy',.7,ps);return;
        }
      }

      // A. Đang cúi đầu ăn (2.5 giây)
      if(ps.eatT>0){
        ps.eatT=Math.max(0,ps.eatT-dt);
        ps.mv=0;ps.sleeping=0;
        if(ps.eatT<=0)ps.treatDish=0;
        return;
      }

      // B. Đang chạy ùa đón chủ về nhà
      if(ps.greetT>0){
        ps.greetT=Math.max(0,ps.greetT-dt);
        ps.sleeping=0;
        const arc=-Math.PI*.5+((idx-(active.length-1)/2)*.55);
        const gx=(m.id==='city'?p.x:ps.greetAx)+Math.cos(arc)*26;
        const gy=(m.id==='city'?p.y:ps.greetAy)+Math.sin(arc)*18;
        moveSmart(ps,gx,gy,128,dt,isBird,m);
        ps.dir=(p.x<ps.x)?2:3;
        return;
      }

      // C. Phát tiếng kêu buồn mỗi 12-18 giây khi đói/buồn (hunger < 30 hoặc mood < 30) trong tầm nghe
      if(isSad){
        ps.sleeping=0;
        ps.sadT=(ps.sadT==null?4:ps.sadT)-dt;
        if(ps.sadT<=0){
          ps.sadT=12+Math.random()*6;
          if(Math.hypot(ps.x-p.x,ps.y-p.y)<360){
            PET_AUDIO.play(spec.type,'sad',.95);
          }
        }
      }

      // D. CHẾ ĐỘ 1: ĐANG XÍCH ĐI DẠO (mode === 'leash') -> đi sát cạnh chủ, không chạy lạc
      if(o.mode==='leash'){
        ps.sleeping=0;
        const leashIdx=owned.filter(x=>x.mode==='leash').indexOf(o);
        const side=(leashIdx%2===0?1:-1);
        const distGoal=inCar?36:(22+(leashIdx>>1)*11);
        const tx=p.x+side*distGoal*.82,ty=p.y+8+(leashIdx>>1)*8;
        const d=Math.hypot(tx-ps.x,ty-ps.y);
        if(d>220){ps.x=tx;ps.y=ty;ps.mv=0;return}
        if(d>7){
          const baseSp=(inCar?185:118)+(isBird?22:0);
          moveSmart(ps,tx,ty,isSad?baseSp*.72:baseSp,dt,isBird,m);
        }else{
          ps.mv=0;
          if(pMoving)ps.dir=p.dir===2?2:(p.dir===3?3:ps.dir);
        }
        return;
      }

      // E. Tự động tìm Bát ăn `pet_bowl` có thức ăn trong map khi đói (hunger < 68)
      if(o.hunger<68){
        const bowls=findPetObjs(m,(K,ob)=>K.petBowl&&(!window.HAN_HOUSE||window.HAN_HOUSE.getBowlFood(ob)>0));
        if(bowls.length){
          let bestB=bowls[0],bd=1e9;
          bowls.forEach(b=>{const d=Math.hypot(b.x-ps.x,b.y-ps.y);if(d<bd){bd=d;bestB=b}});
          ps.sleeping=0;
          const arrived=moveSmart(ps,bestB.x-4,bestB.y+3,isSad?52:82,dt,isBird,m);
          if(arrived||Math.hypot(bestB.x-ps.x,bestB.y-ps.y)<20){
            startEating(o,ps,bestB);
          }
          return;
        }
      }

      // F. CHẾ ĐỘ 2: GIỮ Ở NHÀ / NHỐT CHUỒNG (mode === 'home')
      if(o.mode==='home'){
        ps.sleeping=0;
        const pens=findPetObjs(m,K=>K.petPen);
        const prs=window.HAN_HOUSE&&window.HAN_HOUSE.petRooms?window.HAN_HOUSE.petRooms(0):[];
        ps.wpT=(ps.wpT||0)-dt;
        if(ps.wpT<=0){
          ps.wpT=3.5+Math.random()*4.5;
          if(pens.length){
            const pn=pens[idx%pens.length];
            ps.tx=pn.x+(Math.random()-.5)*34;ps.ty=pn.y-24+Math.random()*16;
          }else if(prs.length){
            const r=prs[0];
            ps.tx=(r.x+.8+Math.random()*(r.w-1.6))*T;ps.ty=(r.y+.9+Math.random()*(r.h-1.7))*T;
          }else{
            ps.tx=(8.5+Math.random()*5)*T;ps.ty=(11.5+Math.random()*3.5)*T;
          }
          ps.pause=Math.random()<.48;
        }
        if(!ps.pause)moveSmart(ps,ps.tx,ps.ty,isSad?22:42,dt,isBird,m);
        else ps.mv=0;
        return;
      }

      // G. CHẾ ĐỘ 3: THẢ TỰ DO (mode === 'free') — BỘ MÁY TRẠNG THÁI 15-40 GIÂY (sleep / roam / play_group)
      ps.stamina=Math.max(10,Math.min(100,(ps.stamina||75)+(ps.sleeping?4.5:-1.1)*dt));
      ps.aiT=(ps.aiT||0)-dt;
      if(ps.aiT<=0){
        ps.aiState=pickFreeState(o,ps,spec,m);
        ps.aiT=15+Math.random()*25; // Tự đổi trạng thái mỗi 15-40 giây
        ps.wpT=0;ps.sleeping=0;ps.bedLift=0;
      }

      if(ps.aiState==='sleep'&&!isSad){
        const[sx,sy,lift]=findSleepTarget(o,ps,spec,m,idx);
        const distBed=Math.hypot(sx-ps.x,sy-ps.y);
        if(distBed>13){
          ps.sleeping=0;ps.bedLift=0;
          moveSmart(ps,sx,sy,isBird?64:48,dt,isBird,m);
        }else{
          ps.x=sx;ps.y=sy;
          ps.mv=0;ps.sleeping=1;ps.bedLift=lift||0;
        }
        return;
      }

      if(ps.aiState==='play_group'&&!isSad){
        const mates=findSameSpeciesPartners(o,ps,spec,m);
        if(!mates.length){
          ps.aiState='roam';
        }else{
          ps.sleeping=0;
          let gx=ps.x,gy=ps.y;
          mates.forEach(mt=>{gx+=mt.x;gy+=mt.y});
          gx/=(mates.length+1);gy/=(mates.length+1);
          if(!canWalk(gx,gy,isBird,m)){gx=mates[0].x;gy=mates[0].y}
          // Rủ bạn hàng xóm/hoang dã cùng loài nhập hội chơi chung
          mates.forEach(mt=>{
            if(mt.wild){
              mt.wild.grpT=1.2;mt.wild.gx=gx;mt.wild.gy=gy;
              mt.wild.grpIcon=spec.type==='dog'?'🐾🎾':(spec.type==='cat'?'🧶✨':'🎵🌿');
            }
          });

          const slotIdx=(idx%4);
          if(spec.type==='dog'){
            // Đàn Chó: chạy vòng tròn rượt đuổi nhau, vẫy đuôi tít, thỉnh thoảng sủa vui
            const ang=t*2.5+slotIdx*(Math.PI*2/Math.max(2,mates.length+1));
            const rad=22+Math.min(10,mates.length*3);
            moveSmart(ps,gx+Math.cos(ang)*rad,gy+Math.sin(ang)*rad*.72,84,dt,false,m);
          }else if(spec.type==='cat'){
            // Đàn Mèo: tụ lại ngồi gần nhau, nằm lăn / vờn nhau
            const ang=slotIdx*1.7+Math.sin(t*.8)*.5;
            const dGoal=moveSmart(ps,gx+Math.cos(ang)*14,gy+Math.sin(ang)*10,40,dt,false,m);
            if(dGoal)ps.dir=(gx<ps.x)?2:3;
          }else{
            // Đàn Chim: tụ lại bãi cỏ/gần cây, nhảy lách tách hoặc bay lượn vòng tròn cùng nhau
            const soar=((t*.25)|0)%2===0;
            const ang=t*2.9+slotIdx*1.6;
            const rad=soar?24:11;
            moveSmart(ps,gx+Math.cos(ang)*rad,gy+Math.sin(ang)*rad*.7,soar?74:45,dt,true,m);
            if(!soar&&ps.hop<=0&&Math.random()<dt*2.8)ps.hop=.24;
          }

          ps.grpSndT=(ps.grpSndT||6)-dt;
          if(ps.grpSndT<=0){
            ps.grpSndT=7+Math.random()*7;
            if(Math.hypot(ps.x-p.x,ps.y-p.y)<340){
              PET_AUDIO.play(spec.type,'happy',spec.type==='cat'?.6:.75,ps);
            }
          }
          return;
        }
      }

      // Mặc định: Tự đi dạo (roam) quanh sân / vỉa hè khu nhà hoặc trong phòng
      ps.sleeping=0;
      ps.wpT=(ps.wpT||0)-dt;
      if(ps.wpT<=0){
        const[wx,wy]=pickRoamWaypoint(o,ps,spec,m,idx);
        ps.tx=wx;ps.ty=wy;
        ps.wpT=3+Math.random()*4.5;
        ps.pause=Math.random()<.32;
      }
      if(!ps.pause){
        const baseSp=isBird?58:(spec.type==='dog'?48:36);
        if(moveSmart(ps,ps.tx,ps.ty,isSad?baseSp*.46:baseSp,dt,isBird,m))ps.pause=1;
      }else ps.mv=0;
    });

    // 3. Va chạm mềm: thú cưng không đè lên người chơi hoặc chồng khít lên nhau
    const here=active.filter(o=>!riding[o.uid]&&boarding[o.uid]==null).map(o=>petPos[o.uid]).filter(ps=>ps&&ps.map===m.id&&!ps.sleeping);
    here.forEach(ps=>{
      let ox=ps.x-p.x,oy=ps.y-p.y,od=Math.hypot(ox,oy);
      if(od<15){
        if(od<.01){ox=ps.dir===2?1:-1;oy=0;od=1}
        const nx=p.x+ox/od*15,ny=p.y+oy/od*15;
        if(!ENGINE.hit(nx,ny)){ps.x=nx;ps.y=ny}
      }
    });
    for(let i=0;i<here.length;i++)for(let j=i+1;j<here.length;j++){
      const A=here[i],B=here[j];let ox=B.x-A.x,oy=B.y-A.y,od=Math.hypot(ox,oy);
      if(od<12){
        if(od<.01){ox=1;oy=0;od=1}
        const k=(12-od)/2;
        if(!ENGINE.hit(A.x-ox/od*k,A.y-oy/od*k)){A.x-=ox/od*k;A.y-=oy/od*k}
        if(!ENGINE.hit(B.x+ox/od*k,B.y+oy/od*k)){B.x+=ox/od*k;B.y+=oy/od*k}
      }
    }
  }

  /* --- 5. GIAO DIỆN QUẢN LÝ THÚ CƯNG & MENU THAO TÁC NHANH [E] --- */
  const pCss=document.createElement('style');
  pCss.textContent=
    '#petModal{position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);z-index:32;display:none;width:min(580px,95vw);'+
    'max-height:86vh;overflow:auto;background:rgba(28,22,40,.98);border:2px solid #d9a93a;box-shadow:0 0 0 2px #2b2030,0 18px 46px rgba(0,0,0,.8);'+
    'border-radius:8px;padding:12px 14px;color:#fff4de;font-size:12px}'+
    '#petModal h3,#petQuickAct h4{margin:0 0 8px;color:#f5d86a;font-size:14px;display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid rgba(217,169,58,.35);padding-bottom:6px}'+
    '#petModal .pgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(172px,1fr));gap:7px;margin-top:8px}'+
    '#petModal .pcard{background:rgba(54,42,68,.86);border:1.5px solid rgba(217,169,58,.4);border-radius:6px;padding:8px;display:flex;flex-direction:column;gap:5px}'+
    '#petModal .pcard b{color:#f5d86a}#petModal .ptabs{display:flex;gap:5px;flex-wrap:wrap;margin-bottom:8px}'+
    '.pbar{height:6px;background:rgba(15,12,24,.85);border-radius:4px;overflow:hidden;border:1px solid rgba(255,255,255,.15)}'+
    '.pbar > i{display:block;height:100%;transition:width .2s}'+
    '.pstat{display:flex;flex-direction:column;gap:3px;font-size:10.5px;opacity:.95}'+
    '#petQuickAct{position:fixed;left:50%;bottom:58px;transform:translateX(-50%);z-index:31;display:none;width:min(350px,92vw);'+
    'background:rgba(28,22,40,.97);border:2px solid #f5d86a;box-shadow:0 12px 34px rgba(0,0,0,.78);border-radius:8px;padding:10px 12px;color:#fff4de;font-size:12px}'+
    '#petQuickAct .qbtns{display:flex;gap:5px;flex-wrap:wrap;margin-top:7px}#petQuickAct .qbtns button{flex:1 1 44%;font-size:11px;padding:5px 7px}';
  document.head.append(pCss);

  const petModal=document.createElement('div');
  petModal.id='petModal';petModal.className='bx';petModal.setAttribute('role','dialog');
  document.body.append(petModal);

  const quickBox=document.createElement('div');
  quickBox.id='petQuickAct';quickBox.className='bx';
  document.body.append(quickBox);

  let pTab='shop',quickUid=null;

  function modeBadge(m){
    return m==='leash'?'🦮 Đang xích đi dạo':(m==='home'?'🏠 Giữ ở nhà':'🌿 Thả tự do');
  }
  function statBarsHTML(o){
    const h=Math.round(o.hunger),md=Math.round(o.mood);
    const hc=h<30?'#ef4444':(h<60?'#f59e0b':'#22c55e');
    const mc=md<30?'#60a5fa':(md<60?'#eab308':'#f472b6');
    return '<div class="pstat">'+
      '<div>🍖 Độ no: <b>'+h+'%</b>'+(h<30?' <span style="color:#fca5a5">(Đói 🥺)</span>':'')+'</div>'+
      '<div class="pbar"><i style="width:'+h+'%;background:'+hc+'"></i></div>'+
      '<div>💕 Tâm trạng: <b>'+md+'%</b>'+(md<30?' <span style="color:#93c5fd">(Buồn 💧)</span>':'')+'</div>'+
      '<div class="pbar"><i style="width:'+md+'%;background:'+mc+'"></i></div>'+
      '</div>';
  }

  function closeQuickAct(){quickUid=null;quickBox.style.display='none'}
  function openQuickAct(o){
    if(!o)return;
    quickUid=o.uid;
    const sp=CBY[o.cid];if(!sp)return;
    const ico=sp.type==='cat'?'🐱':(sp.type==='dog'?'🐶':'🐦');
    quickBox.innerHTML=
      '<h4><span>'+ico+' '+o.name+' <small style="opacity:.8;font-weight:normal">· '+modeBadge(o.mode)+'</small></span><button id="pqX">✕</button></h4>'+
      statBarsHTML(o)+
      '<div class="qbtns">'+
        '<button id="pqLeash" class="'+(o.mode==='leash'?'on':'')+'">'+(o.mode==='leash'?'🔓 Tháo xích':'🦮 Xích đi dạo')+'</button>'+
        '<button id="pqFeed" class="on">🍖 Cho ăn</button>'+
        '<button id="pqHome" class="'+(o.mode==='home'?'on':'')+'">'+(o.mode==='home'?'🌿 Thả tự do':'🏠 Giữ ở nhà / Nhốt chuồng')+'</button>'+
        '<button id="pqPet">♥ Vuốt ve</button>'+
      '</div>';
    quickBox.style.display='block';
    $('#pqX').onclick=closeQuickAct;
    $('#pqLeash').onclick=()=>{
      if(o.mode==='leash'){
        setPetMode(o,'free');
        UI.toast('🔓 Đã tháo xích cho '+o.name+' tự do sinh hoạt!');
      }else{
        setPetMode(o,'leash');
        PET_AUDIO.play(sp.type,'happy',.9,petPos[o.uid]);
        UI.toast('🦮 Đã móc dây xích dắt '+o.name+' đi dạo sát bên bạn!');
      }
      savePets(1);openQuickAct(o);
    };
    $('#pqFeed').onclick=()=>{feedPetDirect(o);openQuickAct(o)};
    $('#pqHome').onclick=()=>{
      if(o.mode==='home'){
        setPetMode(o,'free');
        PET_AUDIO.play(sp.type,'happy',.85,petPos[o.uid]);
        UI.toast('🌿 Đã thả tự do cho '+o.name+' đi dạo & chơi cùng bầy!');
      }else{
        setPetMode(o,'home');
        if(riding[o.uid])unloadPet(o);
        UI.toast('🏠 Đã giữ '+o.name+' ở yên trong nhà / chuồng quây!');
      }
      savePets(1);
      if(!isPetHere(o,ENGINE.m))closeQuickAct();else openQuickAct(o);
    };
    $('#pqPet').onclick=()=>{
      petLove(o);openQuickAct(o);
    };
  }

  function petLove(o){
    const sp=CBY[o.cid];if(!sp)return;
    o.mood=Math.min(100,o.mood+18);
    const ps=petPos[o.uid];
    if(ps){ps.bub=greetTextOf(sp.type);ps.bubT=2.5;ps.hop=.28}
    PET_AUDIO.play(sp.type,'happy',.95);
    if(typeof ITM!=='undefined'&&ITM.burst)ITM.burst(8,'♥','#f472b6');
    UI.toast('♥ '+o.name+': "'+sp.say+'" (Tâm trạng +18)');
    savePets(1);
  }

  function closePetModal(){petModal.style.display='none';document.body.classList.remove('modal-open')}
  function openPetModal(tab){
    closeQuickAct();
    if(tab)pTab=tab;
    ENGINE.keys={};
    petModal.style.display='block';
    document.body.classList.add('modal-open');
    const xu=window.HAN_WALLET?window.HAN_WALLET.get():0;
    let html='<h3><span>🐾 TRẠM THÚ CƯNG · Ví: '+xu+' Xu</span><button id="pmX">✕ Đóng</button></h3>';
    html+='<div class="ptabs">'+
      '<button id="ptShop" class="'+(pTab==='shop'?'on':'')+'">🛒 Mua Thú Cưng ('+CATALOG.length+')</button>'+
      '<button id="ptMine" class="'+(pTab==='mine'?'on':'')+'">🏡 Thú Cưng Của Tôi ('+owned.length+')</button></div>';

    if(pTab==='shop'){
      html+='<div style="opacity:.88">Chọn nhận nuôi Mèo, Chó hoặc Chim — có thể xích dắt đi dạo, thả tự do chơi theo đàn hoặc xây Phòng Pet riêng bằng Búa <b>[B]</b>!</div><div class="pgrid">';
      CATALOG.forEach(c=>{
        const ico=c.type==='cat'?'🐱':(c.type==='dog'?'🐶':'🐦');
        html+='<div class="pcard"><b>'+ico+' '+c.n+'</b><small style="opacity:.82">'+c.say+'</small>'+
          '<div style="color:#86efac;font-weight:bold">🪙 '+c.price+' Xu</div>'+
          '<button class="pmBuy on" data-id="'+c.id+'">Nhận nuôi</button></div>';
      });
      html+='</div>';
    }else{
      if(!owned.length){
        html+='<div style="padding:12px 0;opacity:.85">Bạn chưa có thú cưng nào. Chuyển sang tab <b>🛒 Mua Thú Cưng</b> để chọn một bé nhé!</div>';
      }else{
        html+='<div class="pgrid">';
        owned.forEach(o=>{
          const sp=CBY[o.cid];
          const ico=sp.type==='cat'?'🐱':(sp.type==='dog'?'🐶':'🐦');
          html+='<div class="pcard">'+
            '<div style="display:flex;justify-content:space-between;align-items:center"><b>'+ico+' '+o.name+'</b><button class="pmRen" data-u="'+o.uid+'" title="Đổi tên">✏️</button></div>'+
            '<small style="opacity:.8">'+sp.n+' · '+modeBadge(o.mode)+'</small>'+
            statBarsHTML(o)+
            '<div style="display:flex;gap:4px;flex-wrap:wrap;margin-top:3px">'+
              '<button class="pmLeash '+(o.mode==='leash'?'on':'')+'" data-u="'+o.uid+'">'+(o.mode==='leash'?'🔓 Tháo xích':'🦮 Xích đi dạo')+'</button>'+
              '<button class="pmFeed on" data-u="'+o.uid+'">🍖 Cho ăn</button>'+
              '<button class="pmHome '+(o.mode==='home'?'on':'')+'" data-u="'+o.uid+'">'+(o.mode==='home'?'🏠 Đang giữ nhà':'🏠 Giữ ở nhà')+'</button>'+
              '<button class="pmFree '+(o.mode==='free'?'on':'')+'" data-u="'+o.uid+'">🌿 Thả tự do</button>'+
              '<button class="pmPet" data-u="'+o.uid+'">♥ Vuốt ve</button>'+
            '</div></div>';
        });
        html+='</div>';
      }
    }
    petModal.innerHTML=html;
    $('#pmX').onclick=closePetModal;
    $('#ptShop').onclick=()=>openPetModal('shop');
    $('#ptMine').onclick=()=>openPetModal('mine');
    petModal.querySelectorAll('.pmBuy').forEach(b=>b.onclick=()=>{
      const sp=CBY[b.dataset.id];if(!sp)return;
      if(owned.length>=12)return UI.toast('Nhà đã đủ tối đa 12 thú cưng rồi!');
      if(window.HAN_WALLET&&!window.HAN_WALLET.spend(sp.price,'Nhận nuôi '+sp.n))return;
      const uid='p'+Date.now()+'_'+(Math.random()*999|0);
      owned.push(normPet({uid,cid:sp.id,name:sp.n,hunger:95,mood:95,mode:'leash',follow:1}));
      savePets(1);
      PET_AUDIO.play(sp.type,'happy',1);
      if(typeof ITM!=='undefined'&&ITM.burst)ITM.burst(10,'♥','#f472b6');
      UI.toast('🎉 Đã nhận nuôi '+sp.n+'! Bé đang được xích dắt đi cùng bạn 🐾');
      openPetModal('mine');
    });
    petModal.querySelectorAll('.pmLeash').forEach(b=>b.onclick=()=>{
      const o=owned.find(x=>x.uid===b.dataset.u);if(!o)return;
      const sp=CBY[o.cid];
      if(o.mode==='leash'){setPetMode(o,'free');UI.toast('🔓 Đã tháo xích cho '+o.name)}
      else{setPetMode(o,'leash');if(sp)PET_AUDIO.play(sp.type,'happy',.85,petPos[o.uid]);UI.toast('🦮 Đang dắt '+o.name+' đi dạo!')}
      savePets(1);openPetModal('mine');
    });
    petModal.querySelectorAll('.pmFeed').forEach(b=>b.onclick=()=>{
      const o=owned.find(x=>x.uid===b.dataset.u);if(!o)return;
      feedPetDirect(o);openPetModal('mine');
    });
    petModal.querySelectorAll('.pmHome').forEach(b=>b.onclick=()=>{
      const o=owned.find(x=>x.uid===b.dataset.u);if(!o)return;
      setPetMode(o,o.mode==='home'?'free':'home');
      if(o.mode==='home'&&riding[o.uid])unloadPet(o);
      UI.toast(o.mode==='home'?'🏠 Đã giữ '+o.name+' ở yên trong nhà!':'🌿 Đã thả tự do cho '+o.name+'!');
      savePets(1);openPetModal('mine');
    });
    petModal.querySelectorAll('.pmFree').forEach(b=>b.onclick=()=>{
      const o=owned.find(x=>x.uid===b.dataset.u);if(!o)return;
      setPetMode(o,'free');
      const sp=CBY[o.cid];if(sp)PET_AUDIO.play(sp.type,'happy',.8,petPos[o.uid]);
      UI.toast('🌿 '+o.name+' đang tự do sinh hoạt, ngủ nghỉ & đi chơi cùng đàn!');
      savePets(1);openPetModal('mine');
    });
    petModal.querySelectorAll('.pmRen').forEach(b=>b.onclick=()=>{
      const o=owned.find(x=>x.uid===b.dataset.u);if(!o)return;
      const nm=(prompt('Đặt tên cho thú cưng (tối đa 16 ký tự):',o.name)||'').trim().slice(0,16);
      if(nm){o.name=nm;savePets(1);openPetModal('mine')}
    });
    petModal.querySelectorAll('.pmPet').forEach(b=>b.onclick=()=>{
      const o=owned.find(x=>x.uid===b.dataset.u);if(!o)return;
      petLove(o);openPetModal('mine');
    });
  }
  addEventListener('keydown',e=>{
    if(e.key==='Escape'){
      if(petModal.style.display==='block')closePetModal();
      if(quickBox.style.display==='block')closeQuickAct();
    }
  });

  const petBtn=document.createElement('button');
  petBtn.id='petQuickBtn';petBtn.textContent='🐾 Thú cưng';
  petBtn.onclick=()=>openPetModal(owned.length?'mine':'shop');
  if($('#ctl'))$('#ctl').appendChild(petBtn);

  /* --- 6. GẮN TRẠM THÚ CƯNG, VẼ DÂY XÍCH & TƯƠNG TÁC [E] VÀO ENGINE --- */
  function placePetShop(m){
    if(!m||m.id!=='city')return;
    if(m.objs.some(o=>o.k==='pet_shop'))return;
    const K=KIND.pet_shop,ob={k:'pet_shop',x:(PET_TX+.5)*T,y:(PET_TY+1)*T,o:{},w:K.w,h:K.h};
    m.objs.push(ob);
    m.sol.push([ob.x-K.col[0],ob.y-K.col[1],ob.x+K.col[0],ob.y]);
    m.lights.push({x:ob.x+K.lt[0],y:ob.y+K.lt[1],r:K.lt[2],a:K.lt[3]});
  }

  const _ldPet=ENGINE.load;
  ENGINE.load=function(id,...a){
    closeQuickAct();
    _ldPet.call(this,id,...a);
    placePetShop(this.m);
  };

  const _updPet=ENGINE.update;
  ENGINE.update=function(dt){
    const r=_updPet.call(this,dt);
    stepAnimals(dt);
    if(quickUid){
      const qo=owned.find(x=>x.uid===quickUid),qps=qo&&petPos[qo.uid];
      if(!qo||!qps||qps.map!==(this.m&&this.m.id)||Math.hypot(this.p.x-qps.x,this.p.y-qps.y)>96)closeQuickAct();
    }
    return r;
  };

  // Đưa động vật + thú cưng + sợi dây xích cong vật lý vào danh sách Y-sorting của ENGINE.draw()
  (ENGINE.extras=ENGINE.extras||[]).push(function(L,cx,cy,t,m){
    const blizz=!!(window.HAN_XMAS&&window.HAN_XMAS.isBlizzard&&window.HAN_XMAS.isBlizzard());
    const inView=(x,y)=>x>cx-60&&x<cx+VW+60&&y>cy-60&&y<cy+VH+60;
    const p=ENGINE.p;

    if(m.id==='city'&&!blizz){
      wildList.forEach(a=>{
        if(inView(a.x,a.y)){
          const bubble=a.grpT>0?a.grpIcon:'';
          L.push({y:a.y,ex:()=>drawAnimal(ctx,a.x,a.y,a,a.dir,a.mv,t,null,{
            bubble,bubbleTint:'#fef9c3',fastWag:a.grpT>0&&a.type==='dog',rolling:a.grpT>0&&a.type==='cat'&&!a.mv
          })});
        }
      });
    }

    owned.forEach((o,idx)=>{
      if(!isPetHere(o,m))return;
      const ps=petPos[o.uid],sp=CBY[o.cid];
      if(!ps||!sp||ps.map!==m.id||riding[o.uid])return;
      const greetBounce=ps.greetT>0?Math.abs(Math.sin(t*13+idx))*6.5:0;
      const liftY=ps.sleeping?(ps.bedLift||0):0;
      const hop=(ps.hop>0?Math.sin((1-ps.hop/.35)*Math.PI)*9:0)+greetBounce+liftY;
      const isSad=(o.hunger<30||o.mood<30)&&ps.eatT<=0&&ps.greetT<=0;

      // Xác định bong bóng cảm xúc / trạng thái hiển thị
      let bubble='',bubbleTint='#fff7ed';
      if(ps.bub&&ps.bubT>0){
        bubble=ps.bub;bubbleTint='#fef08a';
      }else if(isSad){
        bubble=o.hunger<30?'🥺 Đói...':'💧 Buồn...';
        bubbleTint='#dbeafe';
      }else if(ps.sleeping){
        bubble=((t*1.4|0)%2===0)?'💤':'zZz 💤';
        bubbleTint='#e0e7ff';
      }else if(o.mode==='free'&&ps.aiState==='play_group'){
        bubble=sp.type==='dog'?'🐾🎾':(sp.type==='cat'?'🧶✨':'🎵🌿');
        bubbleTint='#dcfce7';
      }

      if(inView(ps.x,ps.y)||o.mode==='leash'){
        L.push({y:ps.y,ex:()=>drawAnimal(ctx,ps.x,ps.y-hop,sp,ps.dir,ps.mv,t,o.name,{
          sad:isSad,eating:ps.eatT>0,treatDish:ps.treatDish,sleeping:ps.sleeping,
          bubble,bubbleTint,
          fastWag:ps.greetT>0||(o.mode==='free'&&ps.aiState==='play_group'&&sp.type==='dog'),
          rolling:o.mode==='free'&&ps.aiState==='play_group'&&sp.type==='cat'&&!ps.mv
        })});
        if(o.mode==='leash'&&!(window.HAN_DRIVE&&window.HAN_DRIVE.inCar)){
          L.push({y:Math.max(p.y,ps.y)+.15,ex:()=>drawLeashCurve(ctx,p,ps,sp,hop,t,idx)});
        }
      }
    });
  });

  const _tgPet=ENGINE.tg;
  ENGINE.tg=function(){
    const base=_tgPet.call(this);
    const m=this.m,p=this.p;
    if(!m)return base;

    // 1. Ưu tiên nhận diện Thú Cưng Sở Hữu đứng gần để bấm [E] mở thao tác nhanh (không che khuất cửa/bát ăn ngay trước mặt khi đang dắt xích)
    let bestOwned=null,bestD=46;
    owned.forEach(o=>{
      if(!isPetHere(o,m)||riding[o.uid])return;
      const ps=petPos[o.uid];if(!ps||ps.map!==m.id)return;
      const d=Math.hypot(p.x-ps.x,p.y-ps.y);
      if(d<bestD){
        // Nếu đang xích đi cạnh chủ và có đồ vật tương tác (cửa, bát ăn, giường...) rất gần thì nhường đồ vật trước
        if(o.mode==='leash'&&base&&base.d<44)return;
        bestD=d;bestOwned=o;
      }
    });
    if(bestOwned&&(!base||bestD<base.d+4)){
      return{d:bestD,t:'owned_pet',o:bestOwned,l:'🐾 '+bestOwned.name+' (Xích · Cho ăn · Chế độ) [E]'};
    }

    // 2. Động vật dạo phố trên city
    if(m.id==='city'){
      const blizz=!!(window.HAN_XMAS&&window.HAN_XMAS.isBlizzard&&window.HAN_XMAS.isBlizzard());
      if(!blizz){
        for(const a of wildList){
          const d=Math.hypot(p.x-a.x,p.y-a.y);
          if(d<=42&&(!base||d<base.d))return{d,t:'wild_pet',o:a,l:'Vuốt ve '+(a.type==='cat'?'Mèo':(a.type==='dog'?'Chó':(a.type==='deer'?'Tuần lộc':'Chim')))+' ♥'};
        }
      }
    }
    return base;
  };

  const _usePet=ENGINE.use;
  ENGINE.use=function(){
    const t=this.tg();
    if(t&&t.t==='owned_pet'){
      openQuickAct(t.o);
      return;
    }
    if(t&&t.t==='wild_pet'){
      const a=t.o;
      if(a.type==='dog'||a.type==='cat'||a.type==='bird')PET_AUDIO.play(a.type,'happy',.85);
      else ITM.snd(520,.1,'sine',.08);
      ITM.burst(7,'♥','#f472b6');
      UI.toast('♥ '+a.say);
      return;
    }
    if(t&&t.t==='act'&&KIND[t.o.k]&&KIND[t.o.k].act==='open_pet_shop'){
      openPetModal('shop');
      return;
    }
    return _usePet.call(this);
  };

  if(ENGINE.m)placePetShop(ENGINE.m);

  window.HAN_PETS={
    shopPos:{tx:PET_TX,ty:PET_TY,w:KIND.pet_shop.w,h:KIND.pet_shop.h},
    open:openPetModal,
    openQuick:openQuickAct,
    sound:PET_AUDIO.play,
    list:()=>owned,
    posOf:uid=>petPos[uid]||null,
    feed:feedPetDirect,
    setMode:(uid,mode)=>{const o=owned.find(x=>x.uid===uid);if(o){setPetMode(o,mode);savePets(1)}},
    // Tương tác với đồ nội thất thú cưng từ 04_xay_nha.js
    callToFurniture(furnObj,petType){
      const m=ENGINE.m;if(!m)return false;
      const cand=owned.find(o=>CBY[o.cid]&&CBY[o.cid].type===petType&&!riding[o.uid]);
      if(!cand)return false;
      if(cand.mode==='leash')setPetMode(cand,'free');
      const idx=owned.indexOf(cand),ps=ensurePos(cand,m,idx,1);
      ps.callMap=m.id;ps.map=m.id;
      ps.aiState='sleep';ps.aiT=32;ps.sleeping=0;ps.bedLift=0;
      ps.tx=petType==='cat'?furnObj.x-5:furnObj.x;ps.ty=furnObj.y+6;
      if(Math.hypot(ps.x-furnObj.x,ps.y-furnObj.y)>240){ps.x=furnObj.x-36;ps.y=furnObj.y+22}
      PET_AUDIO.play(petType,'happy',.9,ps);
      UI.toast('🐾 '+cand.name+' đang chạy lại '+(KIND[furnObj.k]?KIND[furnObj.k].name:'ổ riêng')+'!');
      savePets(1);
      return true;
    },
    onBowlFilled(bowlObj){
      const m=ENGINE.m;if(!m)return;
      owned.forEach((o,idx)=>{
        if(o.mode==='leash'||!isPetHere(o,m)||o.hunger>=90)return;
        const ps=ensurePos(o,m,idx,1);
        ps.sleeping=0;ps.tx=bowlObj.x-4;ps.ty=bowlObj.y+3;
      });
    },
    gatherToPen(penObj){
      const m=ENGINE.m;if(!m)return;
      owned.forEach((o,idx)=>{
        if(o.mode!=='home'||!isPetHere(o,m))return;
        const ps=ensurePos(o,m,idx,1);
        ps.x=penObj.x+((idx%3)-1)*14;ps.y=penObj.y-16;ps.mv=0;
      });
    },
    // Giữ nguyên 100% API tương thích hệ thống lái xe ô tô (DRV.mount / dismount / drawVeh)
    hasFollowers:()=>owned.some(o=>o.follow||o.mode==='leash'),
    hasRiders:()=>owned.some(o=>riding[o.uid]),
    board(){owned.forEach(o=>{if((o.follow||o.mode==='leash')&&!riding[o.uid]){boarding[o.uid]=.9}})},
    unboard(){owned.forEach(o=>{if(riding[o.uid]||boarding[o.uid]!=null)unloadPet(o)})},
    carPets:()=>owned.filter(o=>riding[o.uid]).map(o=>CBY[o.cid]).filter(Boolean)
  };
})();