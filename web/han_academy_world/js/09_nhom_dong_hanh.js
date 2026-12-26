'use strict';
/* ===== NHÓM ĐỒNG HÀNH & SỨC CHỨA NHIỀU NGƯỜI ===== */
(()=>{
  'use strict';
  const DRV=window.HAN_DRIVE;
  const isBike=v=>!!(v&&(v.k==='scooter'||v.k==='pkl'));
  const vehDims=(v,dir)=>{const bike=isBike(v),horiz=(dir==='right'||dir==='left');if(bike)return horiz?[42,30]:[20,38];if(horiz)return[v.len?64:(v.k==='mini'?48:56),34];return[v.len?36:(v.k==='mini'?32:34),v.len?50:(v.k==='mini'?44:48)]};
  const STORE='han_multi_party_v1';
  const PARTY_MAX=8;
  const BED_CAP={
    bed:2,bed_single:1,bed_double:2,bed_canopy:2,bed_bunk:2,
    bed_futon:2,bed_round:2,bed_loft:1,bed_sofa:2,hammock:1,
    bed_tent:2,hosp_bed:1
  };
  const DEFAULT_STYLE={hair:'#3b2a24',shirt:'#c0504a',pants:'#3d526b'};
  const readParty=()=>{
    try{
      const a=JSON.parse(localStorage.getItem(STORE)||'[]');
      return Array.isArray(a)?a.filter(x=>x&&x.id).slice(0,PARTY_MAX):[];
    }catch(e){return[]}
  };
  const saveParty=()=>{try{localStorage.setItem(STORE,JSON.stringify(MULTI.party))}catch(e){}};
  const MULTI={party:readParty(),furniture:null,vehicleIds:[],_lastSync:0};

  // Tự gán sức chứa cho toàn bộ ghế/sofa/giường, không phải sửa từng món lẻ.
  Object.keys(KIND).forEach(k=>{
    const K=KIND[k];
    if(!K)return;
    if(K.bed){
      K.multiCap=BED_CAP[k]??((K.w||0)>=56?2:1);
    }else if(K.seat){
      K.multiCap=Math.max(1,Math.min(3,Math.floor(((K.w||24)+6)/24)));
    }
  });
  if(KIND.hosp_bed)KIND.hosp_bed.multiCap=1;
  // Giường đôi thường có hai gối để khớp với hai vị trí ngủ.
  if(KIND.bed&&KIND.bed.d){
    const oldBedDraw=KIND.bed.d;
    KIND.bed.d=function(g,o,t){
      oldBedDraw.call(this,g,o,t);
      OL(g,28,16,12,9,'#ffffff');R(g,29,22,10,2,'#d4dee8');
    };
  }

  function memberId(n){
    if(n._partyId)return n._partyId;
    if(n.cid!==undefined&&n.cid!==null)return 'life:'+String(n.cid);
    const x=Math.round((n.hx!==undefined?n.hx:n.x||0)/T);
    const y=Math.round((n.hy!==undefined?n.hy:n.y||0)/T);
    return 'npc:'+String(n.n||'Cư dân')+':'+x+':'+y;
  }
  function snapshot(n){
    return{
      id:memberId(n),cid:n.cid??null,name:String(n.n||'Bạn đồng hành'),
      hair:n.hair||DEFAULT_STYLE.hair,shirt:n.shirt||DEFAULT_STYLE.shirt,
      pants:n.pants||DEFAULT_STYLE.pants,say:Array.isArray(n.say)?n.say.slice(0,4):['Mình đi cùng bạn nhé!']
    };
  }
  function findMember(id){
    const m=ENGINE.m;if(!m||!m.ns)return null;
    return m.ns.find(n=>n._partyId===id||(n.cid!==undefined&&n.cid!==null&&id==='life:'+String(n.cid)))||null;
  }
  function ensureMapMembers(){
    const m=ENGINE.m;if(!m||!m.ns)return;
    MULTI.party.forEach((data,i)=>{
      let n=findMember(data.id);
      if(!n){
        n=m.ns.find(q=>!q._partyId&&q.n===data.name&&
          (data.cid===null||data.cid===undefined||String(q.cid)===String(data.cid)))||null;
      }
      if(!n){
        n={n:data.name,cid:data.cid,x:ENGINE.p.x+(i+1)*12,y:ENGINE.p.y+18,
          dir:0,mv:0,sit:0,sleep:0,hair:data.hair,shirt:data.shirt,pants:data.pants,
          say:data.say||['Mình đi cùng bạn nhé!'],ln:0,w:0,rt:null};
        m.ns.push(n);
      }
      n._partyId=data.id;n._multiParty=1;
      n.hair=data.hair;n.shirt=data.shirt;n.pants=data.pants;
      // Tạm dừng lịch đi bộ riêng; nhân vật sẽ được đồng bộ theo người chơi.
      n.w=0;n.rt=null;n.mv=0;
    });
  }
  function findNearestNpc(maxDist,onlyParty){
    const m=ENGINE.m,p=ENGINE.p;if(!m||!m.ns)return null;
    return m.ns.filter(n=>{
      const isParty=!!MULTI.party.find(x=>x.id===n._partyId);
      return onlyParty===null||isParty===onlyParty;
    }).map(n=>({n,d:Math.hypot(p.x-n.x,p.y-n.y)}))
      .filter(x=>x.d<=maxDist).sort((a,b)=>a.d-b.d)[0]?.n||null;
  }
  MULTI.inviteNearest=function(){
    const m=ENGINE.m;if(!m||!m.ns)return;
    // Ưu tiên mời cư dân chưa tham gia; khi không còn ai gần mới cho phép mời về.
    const candidate=findNearestNpc(62,false);
    if(candidate){
      if(MULTI.party.length>=PARTY_MAX){UI.toast('👥 Nhóm đã đủ '+PARTY_MAX+' người.');return}
      const data=snapshot(candidate);
      if(MULTI.party.some(x=>x.id===data.id)){UI.toast('Người này đã ở trong nhóm rồi.');return}
      MULTI.party.push(data);candidate._partyId=data.id;candidate._multiParty=1;
      candidate.w=0;candidate.rt=null;candidate.mv=0;saveParty();
      if(ENGINE.p.sit&&ENGINE.p.so)MULTI.occupyFurniture(ENGINE.p.so,!!ENGINE.p.sleep);
      UI.toast('🤝 Đã mời '+data.name+' đi cùng! Đến gần xe/ghế/giường để dùng chỗ ngồi.');
      return;
    }
    const invited=findNearestNpc(62,true);
    if(invited){
      const id=invited._partyId;
      MULTI.releaseMember(id);
      MULTI.party=MULTI.party.filter(x=>x.id!==id);saveParty();
      invited._partyId=null;invited._multiParty=0;invited._multiHidden=0;
      invited._multiSortY=0;invited.sit=0;invited.sleep=0;invited.so=null;
      invited.w=1;invited.rt=null;invited.hx=invited.x;invited.hy=invited.y;
      invited.tx=invited.x;invited.ty=invited.y;invited.tt=0;
      UI.toast('👋 '+invited.n+' đã tạm rời nhóm.');
      return;
    }
    UI.toast('Hãy đứng gần một cư dân rồi nhấn [K] để mời đi cùng.');
  };
  MULTI.releaseMember=function(id){
    if(MULTI.furniture)MULTI.furniture.ids=MULTI.furniture.ids.filter(x=>x!==id);
    MULTI.vehicleIds=MULTI.vehicleIds.filter(x=>x!==id);
    const n=findMember(id);if(n){n._multiHidden=0;n._multiSortY=0;n.sit=0;n.sleep=0;n.so=null;n.bedH=0}
  };
  MULTI.dismissNearest=function(){
    const invited=findNearestNpc(62,true);
    if(!invited){UI.toast('Không có người đồng hành nào ở gần để cho rời nhóm.');return}
    const id=invited._partyId;MULTI.releaseMember(id);
    MULTI.party=MULTI.party.filter(x=>x.id!==id);saveParty();
    invited._partyId=null;invited._multiParty=0;invited._multiHidden=0;invited._multiSortY=0;
    invited.sit=0;invited.sleep=0;invited.so=null;invited.w=1;invited.rt=null;
    invited.hx=invited.x;invited.hy=invited.y;invited.tx=invited.x;invited.ty=invited.y;invited.tt=0;
    UI.toast('👋 '+invited.n+' đã tạm rời nhóm.');
  };
  MULTI.releaseFurniture=function(){
    if(!MULTI.furniture)return;
    MULTI.furniture.ids.forEach(id=>{
      const n=findMember(id);if(n){n._multiSortY=0;n.sit=0;n.sleep=0;n.so=null;n.bedH=0}
    });
    MULTI.furniture=null;
  };
  MULTI.capacityOf=function(o){
    if(!o||!KIND[o.k])return 1;
    const K=KIND[o.k];
    return Math.max(1,K.multiCap||((K.bed)?1:((K.seat)?1:1)));
  };
  MULTI.occupyFurniture=function(o,sleeping){
    if(!o||!KIND[o.k])return;
    const K=KIND[o.k],cap=MULTI.capacityOf(o);
    MULTI.releaseFurniture();
    const ids=MULTI.party.slice(0,Math.max(0,cap-1)).map(x=>x.id);
    MULTI.furniture={o,ids,sleeping:!!sleeping};
    if(ids.length){
      UI.toast((sleeping?'💤 ':'🪑 ')+('Bạn và '+ids.length+' người đồng hành đã dùng chỗ.'));
    }else if(cap>1){
      UI.toast('🪑 Chỗ này có '+cap+' vị trí. Nhấn [K] gần cư dân để mời người ngồi/ngủ cùng.');
    }
  };
  MULTI.vehicleCapacity=function(){
    const sp=DRV&&DRV.spec?DRV.spec():null;
    return !sp?1:(isBike(sp)?2:4);
  };
  MULTI.boardVehicle=function(){
    const cap=MULTI.vehicleCapacity();
    MULTI.releaseFurniture();
    MULTI.vehicleIds=MULTI.party.slice(0,Math.max(0,cap-1)).map(x=>x.id);
    return{cap,count:MULTI.vehicleIds.length};
  };
  MULTI.leaveVehicle=function(){
    MULTI.vehicleIds=[];
    MULTI.party.forEach(x=>{const n=findMember(x.id);if(n)n._multiHidden=0});
  };
  function followerTarget(i){
    const p=ENGINE.p,side=(i%2===0?-1:1)*13,row=Math.floor(i/2);
    if(p.dir===0)return[p.x+side,p.y-20-row*12];
    if(p.dir===1)return[p.x+side,p.y+20+row*12];
    if(p.dir===2)return[p.x+20+row*12,p.y+side];
    return[p.x-20-row*12,p.y+side];
  }
  MULTI.sync=function(dt){
    const m=ENGINE.m,p=ENGINE.p;if(!m||!p)return;
    ensureMapMembers();
    if(MULTI.furniture&&(!p.sit||p.so!==MULTI.furniture.o))MULTI.releaseFurniture();
    if(DRV&&DRV.inCar&&DRV.v){
      const max=Math.max(0,MULTI.vehicleCapacity()-1);
      if(MULTI.vehicleIds.length>max)MULTI.vehicleIds=MULTI.vehicleIds.slice(0,max);
    }else if(MULTI.vehicleIds.length){MULTI.leaveVehicle()}
    let followIndex=0;
    MULTI.party.forEach(data=>{
      const n=findMember(data.id);if(!n)return;
      n._multiParty=1;n.w=0;n.rt=null;
      if(DRV&&DRV.inCar&&DRV.v&&MULTI.vehicleIds.includes(data.id)){
        n._multiHidden=1;n._multiSortY=0;n.sit=0;n.sleep=0;n.so=null;
        n.x=DRV.v.x;n.y=DRV.v.y;n.mv=0;return;
      }
      n._multiHidden=0;
      if(MULTI.furniture&&MULTI.furniture.ids.includes(data.id)){
        const K=KIND[MULTI.furniture.o.k],ids=MULTI.furniture.ids,index=ids.indexOf(data.id);
        const cap=MULTI.capacityOf(MULTI.furniture.o),o=MULTI.furniture.o;
        let ox=0,oy=K.sy||((K.bed)?20:4);
        if(o.k==='bed_bunk'){ox=0;oy=60;n.bedH=1;}
        else if(K.bed){ox=(index===0?1:-1)*Math.min(13,Math.max(9,(K.w||48)*.19))}
        else if(cap===2)ox=14;
        else ox=(index===0?-1:1)*16;
        n.x=o.x+ox;n.y=o.y-oy;
        n.dir=0;n.mv=0;n.sit=1;n.sleep=!!MULTI.furniture.sleeping;
        if(o.k!=='bed_bunk')n.bedH=!!K.bedH;
        n.so=o;n._multiSortY=o.y+(K.bed?5:2);
        return;
      }
      n.sit=0;n.sleep=0;n.bedH=0;n.so=null;n._multiSortY=0;
      const [tx,ty]=followerTarget(followIndex++),dx=tx-n.x,dy=ty-n.y,d=Math.hypot(dx,dy);
      const f=Math.min(1,Math.max(.06,(dt||.016)*5));
      n.x+=dx*f;n.y+=dy*f;n.mv=d>7?1:0;
      if(d>2)n.dir=Math.abs(dx)>Math.abs(dy)?(dx<0?2:3):(dy<0?1:0);
    });
  };

  // Vẽ các khuôn mặt nhỏ trong khoang xe để nhìn thấy người ngồi cùng.
  function carPerson(g,x,y,c){
    const hair=c.hair||DEFAULT_STYLE.hair,shirt=c.shirt||DEFAULT_STYLE.shirt;
    OL(g,x-3,y-4,6,5,hair);R(g,x-2,y-1,4,4,'#f5d3b3');
    R(g,x-4,y+3,8,5,shirt);R(g,x-3,y+7,6,2,c.pants||DEFAULT_STYLE.pants);
  }
  function bikePassenger(g,x,y,c,sp){
    const helmet=sp.hl||'#2b2e38';
    OL(g,x-4,y-12,8,8,helmet);R(g,x-3,y-9,6,3,'#1a2230');
    R(g,x-4,y-4,8,7,c.shirt||'#c0504a');
    R(g,x-4,y+2,3,5,c.pants||'#3d526b');R(g,x+1,y+2,3,5,c.pants||'#3d526b');
  }
  const oldDrawVeh=DRV.drawVeh;
  DRV.drawVeh=function(g,o,t){
    oldDrawVeh.call(this,g,o,t);
    if(!this.inCar||!this.v||this.v.map!==ENGINE.m.id)return;
    const sp=this.spec(),data=MULTI.vehicleIds.map(id=>findMember(id)).filter(Boolean);
    if(!data.length)return;
    const [W,H]=vehDims(sp,this.v.dir),sx=42-W/2,sy=60-H;
    if(isBike(sp)){
      // Xe máy: tài xế sẵn có trong sprite, thêm một người ngồi sau.
      const n=data[0];
      if(this.v.dir==='right')bikePassenger(g,sx+9,sy+14,n,sp);
      else if(this.v.dir==='left')bikePassenger(g,sx+W-9,sy+14,n,sp);
      else bikePassenger(g,sx+W/2,sy+26,n,sp);
      return;
    }
    // Ô tô: một tài xế + tối đa ba hành khách; xe mui trần đã có tài xế vẽ sẵn.
    const occupants=(sp.k==='conv'?data:[ENGINE.p.style||DEFAULT_STYLE,...data]).slice(0,4);
    if(this.v.dir==='right'||this.v.dir==='left'){
      const xs=occupants.length===1?[W*.5]:occupants.map((_,i)=>W*(.26+i*(.48/Math.max(1,occupants.length-1))));
      occupants.forEach((n,i)=>carPerson(g,sx+xs[i],sy+9,n));
    }else{
      const ys=this.v.dir==='down'?[H*.48,H*.62,H*.30,H*.74]:[H*.30,H*.42,H*.58,H*.70];
      occupants.forEach((n,i)=>carPerson(g,sx+W*(i%2?.68:.32),sy+ys[i],n));
    }
  };

  // Nếu đổi từ ô tô sang xe máy khi đang lái, tự đưa người vượt sức chứa về đi bộ theo sau.
  const oldSelect=DRV.select.bind(DRV);
  DRV.select=function(id){
    oldSelect(id);
    if(this.inCar&&this.v){
      const max=Math.max(0,MULTI.vehicleCapacity()-1);
      if(MULTI.vehicleIds.length>max)MULTI.vehicleIds=MULTI.vehicleIds.slice(0,max);
    }
  };
  const oldMount=DRV.mount.bind(DRV);
  DRV.mount=function(){
    const before=this.inCar;oldMount();
    if(!before&&this.inCar){
      const info=MULTI.boardVehicle();
      UI.toast((isBike(this.spec())?'🏍️':'🚘')+' Đã lên xe · '+(info.count+1)+'/'+info.cap+' người.');
    }
  };
  const oldDismount=DRV.dismount.bind(DRV);
  DRV.dismount=function(){
    const was=this.inCar;oldDismount();
    if(was)MULTI.leaveVehicle();
  };

  // Sau mỗi lần chuyển bản đồ, gắn lại nhóm đồng hành vào bản đồ mới.
  const oldLoad=ENGINE.load.bind(ENGINE);
  ENGINE.load=function(...args){
    const oldMap=this.m&&this.m.id;
    const result=oldLoad(...args);
    if(oldMap&&this.m&&oldMap!==this.m.id)MULTI.releaseFurniture();
    ensureMapMembers();
    MULTI.sync(.016);
    return result;
  };

  // Cho NPC ngồi/ngủ sau khi thao tác [E]; khi đứng dậy hoặc đi khỏi thì họ theo lại.
  const oldUse=ENGINE.use.bind(ENGINE);
  ENGINE.use=function(...args){
    const wasSitting=!!this.p.sit;
    const result=oldUse(...args);
    if(wasSitting&&!this.p.sit)MULTI.releaseFurniture();
    else if(this.p.sit&&this.p.so&&KIND[this.p.so.k])
      MULTI.occupyFurniture(this.p.so,!!this.p.sleep);
    return result;
  };
  const oldUpdate=ENGINE.update.bind(ENGINE);
  ENGINE.update=function(dt){
    const result=oldUpdate(dt);
    if(!this.p.sit&&MULTI.furniture)MULTI.releaseFurniture();
    MULTI.sync(dt);
    const target=this.tg();
    if(!this.p.sit&&target){
      if(target.t==='npc')UI.prompt('[E] Nói chuyện · [K] Mời đi cùng');
      else if(target.t==='seat')UI.prompt('[E] Ngồi xuống · '+MULTI.capacityOf(target.o)+' chỗ');
      else if(target.t==='act'&&KIND[target.o.k]&&KIND[target.o.k].bed)
        UI.prompt('[E] Ngủ · '+MULTI.capacityOf(target.o)+' người');
    }
    return result;
  };

  // NPC đang ở trên xe được ẩn khỏi lớp đi bộ; vị trí thật vẫn gắn với xe.
  const oldDraw=ENGINE.draw.bind(ENGINE);
  ENGINE.draw=function(...args){
    const m=this.m;if(!m||!m.ns)return oldDraw(...args);
    const original=m.ns;m.ns=original.filter(n=>!n._multiHidden);
    try{return oldDraw(...args)}finally{m.ns=original}
  };

  // Phím K mời cư dân gần nhất vào nhóm; nhấn lại khi không còn người lạ gần đó để cho về.
  addEventListener('keydown',e=>{
    const k=e.key.length===1?e.key.toLowerCase():e.key;
    if(k!=='k'||e.repeat||e.target.tagName==='INPUT'||e.target.tagName==='TEXTAREA'||
       WMAP.on()||DRV.inCar||document.body.classList.contains('modal-open'))return;
    if(e.shiftKey)MULTI.dismissNearest();
    else MULTI.inviteNearest();
  });
  if($('#hint')&&!$('#hint').textContent.includes('[K]'))
    $('#hint').textContent+=' · [K] Mời cư dân · [Shift+K] Cho rời nhóm';
  window.HAN_MULTI=MULTI;
  ensureMapMembers();MULTI.sync(.016);
})();
