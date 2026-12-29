import type { Run } from "./engine";

type Point={x:number;y:number};
type Wall=Point & {w:number;h:number};
type Pilot=Point & {
  id:string;name:string;angle:number;hp:number;kills:number;deaths:number;
  shot:number;hit:number;respawnMs:number;shieldMs:number;
};
type Actor=Omit<Pilot,"respawnMs"|"shieldMs"> & {
  online:boolean;dx:number;dy:number;moveUntil:number;fireUntil:number;
  nextShot:number;spawnAt:number;safeUntil:number;lastSpawn?:Point;previousDeath?:Point;
};
type Beam=Point & {tx:number;ty:number};
export type BlasterFrame={
  blaster:true;size:number;walls:Wall[];players:Pilot[];beams:Beam[];
  scanMs:number;nextScanMs:number;
};
export type BlasterState={
  time:number;startedAt:number;size:number;walls:Wall[];actors:Record<string,Actor>;beams:(Beam & {until:number})[];
};
const radius=.55, bot="pulse-bot";
const scanPeriod=10000,scanDuration=2000;
const clamp=(n:number,min:number,max:number)=>Math.max(min,Math.min(max,n));

// 소규모 경기장은 유지하고 기존 경계 밖에만 새 행과 열을 붙인다.
const layouts=[
  {max:8,size:32},{max:12,size:42},{max:16,size:52},{max:20,size:62},
  {max:24,size:72},{max:32,size:84},{max:40,size:96},{max:Infinity,size:108},
];
const centers=[6,16,26,36,46,56,66,76,88,100];
function expand(s:BlasterState,count:number){
  const size=layouts.find(layout=>count<=layout.max)?.size??32;
  if(size<=s.size)return;
  const walls=s.walls.slice();
  function addWall(i:number,j:number){
    const wide=(i+j)%2===0;
    const w=wide?5:2,h=wide?2:5;
    walls.push({x:centers[i]-w/2,y:centers[j]-h/2,w,h});
  }
  for(let k=0;k<centers.length&&centers[k]<size-4;k++){
    if(centers[k]<s.size-4)continue;
    for(let i=0;i<k;i++)addWall(i,k);
    for(let j=0;j<=k;j++)addWall(k,j);
  }
  s.walls=walls;s.size=size;
}
export function newBlaster(time:number,count:number):BlasterState{
  const s:BlasterState={time,startedAt:time,size:0,walls:[],actors:{},beams:[]};
  expand(s,count);
  return s;
}
function free(s:BlasterState,x:number,y:number){
  for(const w of s.walls){
    if(x<w.x-radius||x>w.x+w.w+radius||y<w.y-radius||y>w.y+w.h+radius)continue;
    if((x-clamp(x,w.x,w.x+w.w))**2+(y-clamp(y,w.y,w.y+w.h))**2<radius**2)return false;
  }
  return true;
}
type Slot=Point & {cover:boolean};
const slotsByWalls=new WeakMap<Wall[],Slot[]>();
function spawnSlots(s:BlasterState){
  const cached=slotsByWalls.get(s.walls);
  if(cached)return cached;
  const slots:Slot[]=[];
  for(let x=2;x<s.size-1;x+=3)for(let y=2;y<s.size-1;y+=3){
    let nearest=Infinity;
    for(const w of s.walls){
      const dx=x-clamp(x,w.x,w.x+w.w),dy=y-clamp(y,w.y,w.y+w.h);
      nearest=Math.min(nearest,dx*dx+dy*dy);
      if(nearest<radius*radius)break;
    }
    if(nearest>=radius*radius)slots.push({x,y,cover:nearest<=4});
  }
  slotsByWalls.set(s.walls,slots);
  return slots;
}
const distance2=(a:Point,b:Point)=>(a.x-b.x)**2+(a.y-b.y)**2;

// 같은 시각에 부활하는 인원은 후보별 최단 거리를 공유하고 배정 즉시 그 자리를 예약한다.
function spawnDue(s:BlasterState,actors:Actor[]){
  const pending=actors.filter(a=>!a.hp&&a.spawnAt<=s.time);
  if(!pending.length)return;
  const slots=spawnSlots(s);
  const nearest=new Float64Array(slots.length).fill(2*s.size*s.size);
  function reserve(p:Point){
    for(let i=0;i<slots.length;i++)nearest[i]=Math.min(nearest[i],distance2(p,slots[i]));
  }
  for(const a of actors)if(a.hp)reserve(a);
  for(const a of pending){
    let best=-1,chosen=slots[0];
    for(let i=0;i<slots.length;i++){
      const p=slots[i];
      let score=nearest[i];
      if(a.deaths||a.lastSpawn)score=Math.min(score,distance2(a,p));
      if(a.lastSpawn)score=Math.min(score,distance2(a.lastSpawn,p));
      if(a.previousDeath)score=Math.min(score,distance2(a.previousDeath,p));
      if(p.cover)score*=1.35;
      if(score>best){best=score;chosen=p;}
    }
    reserve(chosen);
    if(a.deaths||a.lastSpawn)a.previousDeath={x:a.x,y:a.y};
    a.x=chosen.x;a.y=chosen.y;
    a.lastSpawn={x:a.x,y:a.y};
    spawn(s,a);
  }
}
function spawn(s:BlasterState,a:Actor){
  // Face an open corridor on spawn rather than the nearest wall.
  const center=Math.atan2(s.size/2-a.y,s.size/2-a.x);
  let score=-Infinity;
  for(const delta of [0,.42,-.42,.78,-.78,1.35,-1.35]){
    const angle=center+delta;
    const clear=trace(s,a,Math.cos(angle)||1e-10,Math.sin(angle)||1e-10);
    const value=Math.min(clear,18)-Math.abs(delta)*5;
    if(value>score){score=value;a.angle=angle;}
  }
  a.hp=100;a.spawnAt=0;a.safeUntil=s.time+1500;a.fireUntil=a.moveUntil=0;
}
export function syncBlaster(s:BlasterState,online:{id:string;nickname:string}[]){
  s.startedAt??=s.time;
  expand(s,online.length);
  const roster=online.length===1?[...online,{id:bot,nickname:"훈련 봇"}]:online;
  const ids=new Set(roster.map(p=>p.id));
  for(const a of Object.values(s.actors)){
    if(!ids.has(a.id)){a.online=false;a.fireUntil=a.moveUntil=0;}
  }
  for(const {id,nickname} of roster){
    let a=s.actors[id];
    if(!a){
      a=s.actors[id]={id,name:nickname,online:true,x:0,y:0,hp:0,angle:0,kills:0,deaths:0,
        shot:0,hit:0,dx:0,dy:0,moveUntil:0,fireUntil:0,nextShot:0,spawnAt:0,safeUntil:0};
    }
    a.online=true;a.name=nickname;
  }
  spawnDue(s,Object.values(s.actors).filter(a=>a.online));
}
export function steerBlaster(s:BlasterState,id:string,x:number,y:number){
  const a=s.actors[id];
  if(!a?.online||!a.hp||!Number.isFinite(x+y))return;
  const n=Math.max(1,Math.hypot(x,y));
  a.dx=x/n;a.dy=y/n;a.moveUntil=s.time+350;
}
export function aimBlaster(s:BlasterState,id:string,angle:number,fire:boolean){
  const a=s.actors[id];
  if(!a?.online||!a.hp||!Number.isFinite(angle))return;
  a.angle=Math.atan2(Math.sin(angle),Math.cos(angle));
  a.fireUntil=fire?s.time+330:0;
  if(fire&&s.time>=a.nextShot)shoot(s,a,Object.values(s.actors));
}
// Slab intersection in world units. A shot stops at the first solid face.
function trace(s:BlasterState,a:Actor,u:number,v:number){
  let end=Math.min(((u>0?s.size:0)-a.x)/u,((v>0?s.size:0)-a.y)/v);
  for(const wall of s.walls){
    const x0=(wall.x-a.x)/u,x1=(wall.x+wall.w-a.x)/u;
    const y0=(wall.y-a.y)/v,y1=(wall.y+wall.h-a.y)/v;
    const entry=Math.max(Math.min(x0,x1),Math.min(y0,y1));
    if(entry>0&&entry<=Math.min(Math.max(x0,x1),Math.max(y0,y1)))end=Math.min(end,entry);
  }
  return end;
}
function shoot(s:BlasterState,a:Actor,actors:Actor[]){
  if(s.time<a.nextShot||!a.hp)return;
  a.safeUntil=0;a.nextShot=s.time+(a.id===bot?650:200);a.shot++;
  const u=Math.cos(a.angle)||1e-10,v=Math.sin(a.angle)||1e-10;
  let end=trace(s,a,u,v),target:Actor|undefined;
  for(const b of actors){
    if(b===a||!b.online||!b.hp)continue;
    const x=b.x-a.x,y=b.y-a.y,along=x*u+y*v,side=x*v-y*u;
    if(along<=0||Math.abs(side)>radius)continue;
    const t=Math.max(0,along-Math.sqrt(radius**2-side**2));
    if(t<end){end=t;target=b;}
  }
  s.beams.push({x:a.x,y:a.y,tx:a.x+end*u,ty:a.y+end*v,until:s.time+140});
  if(!target||target.safeUntil>s.time)return;
  a.hit++;target.hp=Math.max(0,target.hp-25);
  if(!target.hp){
    a.kills++;target.deaths++;target.spawnAt=s.time+2000;
    target.moveUntil=target.fireUntil=0;
  }
}
export function advanceBlaster(s:BlasterState,until:number,runs:Record<string,Run>){
  if(!Number.isFinite(until)||until<s.time)return;
  s.startedAt??=s.time;
  const actors=Object.values(s.actors).filter(a=>a.online);
  if(actors.some(a=>!a.hp&&a.spawnAt<=s.time))spawnDue(s,actors);
  while(s.time<until){
    // 긴 틱에서도 사망자별 정확한 2초 시점에 부활시키고 그때부터 보호한다.
    let end=Math.min(s.time+40,until);
    for(const a of actors)if(!a.hp)end=Math.min(end,a.spawnAt);
    const dt=end-s.time;
    for(const a of actors){
      if(!a.hp)continue;
      if(a.id===bot){
        const p=actors.find(b=>b!==a&&b.hp);
        if(p){
          a.angle=Math.atan2(p.y-a.y,p.x-a.x);
          const blocked=trace(s,a,Math.cos(a.angle)||1e-10,Math.sin(a.angle)||1e-10)<Math.hypot(p.x-a.x,p.y-a.y);
          const heading=a.angle+(blocked?1.24:Math.sin(s.time*.001)*.9);
          steerBlaster(s,a.id,Math.cos(heading)*.55,Math.sin(heading)*.55);
          if(!blocked)a.fireUntil=s.time+dt;
        }
      }
      const step=6.8*Math.max(0,Math.min(dt,a.moveUntil-s.time))*.001;
      if(step){
        const x=clamp(a.x+a.dx*step,radius,s.size-radius),y=clamp(a.y+a.dy*step,radius,s.size-radius);
        if(free(s,x,a.y))a.x=x;
        if(free(s,a.x,y))a.y=y;
      }
      if(a.fireUntil>s.time)shoot(s,a,actors);
    }
    s.time=end;
    if(actors.some(a=>!a.hp&&a.spawnAt<=s.time))spawnDue(s,actors);
  }
  s.beams=s.beams.filter(b=>b.until>s.time);
  for(const a of actors){
    const r=runs[a.id];
    if(r){r.played=true;r.value=a.kills;}
  }
}
// 맵 가장자리의 -0도 JSON 전송 결과와 같은 0으로 정규화한다.
const round=(x:number)=>{
  const n=Math.round(x*1000);
  return n===0?0:n/1000;
};
export function blasterFrame(s:BlasterState):BlasterFrame{
  const players=Object.values(s.actors).filter(a=>a.online).map(a=>({
    id:a.id,name:a.name,x:round(a.x),y:round(a.y),angle:round(a.angle),hp:a.hp,kills:a.kills,deaths:a.deaths,shot:a.shot,hit:a.hit,
    respawnMs:Math.max(0,a.spawnAt-s.time),shieldMs:Math.max(0,a.safeUntil-s.time)
  })).sort((a,b)=>b.kills-a.kills);
  const elapsed=Math.max(0,s.time-(s.startedAt??s.time));
  const phase=elapsed%scanPeriod;
  const scanMs=elapsed<scanPeriod?0:Math.max(0,scanDuration-phase);
  return {blaster:true,size:s.size,walls:s.walls,players,scanMs,nextScanMs:scanPeriod-phase,
    beams:s.beams.map(({x,y,tx,ty})=>({x:round(x),y:round(y),tx:round(tx),ty:round(ty)}))};
}
