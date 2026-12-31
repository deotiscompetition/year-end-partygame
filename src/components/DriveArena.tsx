"use client";

import { Camera, Radio, Zap } from "lucide-react";
import { nearbyRivals, racePlaces } from "@/game/raceBroadcast";
import { useEffect, useRef, useState } from "react";
import { mountDriveWorld, type RaceView, type RivalLabel } from "./DriveWorld";
import {mountFlightWorld} from "./FlightWorld";
import { GAP, flightRow, roadRow, type DriveFrame } from "@/game/drive";
import type { TagLooks } from "@/game/protocol";
import { AvatarArt } from "./AvatarArt";
import { mountSea } from "./DriveSea";
import { FlightStick } from "./FlightStick";
import {precipitation,skyLabel} from "./RaceWeather";
import type {RaceWeather} from "@/game/drive";
import css from "./DriveArena.module.css";

type Car = DriveFrame["players"][number];
const depth = (d: number) => 24 / (24 + d);

// 이미 사용 중인 효과 캔버스에 이름표를 그린다. 가까운 순서로 공간을 배정해 가림을 줄인다.
function rivalLabels(g: CanvasRenderingContext2D) {
  let w=0,h=0;
  const placed: {x:number;y:number;half:number}[]=[];
  const draw:RivalLabel=(name,position,ownPlane)=>{
    if(position.z<0||position.z>1||Math.abs(position.x)>1)return;
    const x=(1+position.x)*w/2,y=(1-position.y)*h/2-16;
    if(y<45||y>h*.74)return;
    g.save();
    g.font="bold 12px Pretendard, system-ui, sans-serif";
    const half=Math.min(50,g.measureText(name).width/2)+8;
    // 저공 비행 중인 상대 이름표가 내 조종석·날개를 가리지 않게 한다.
    const overlapsPlane=ownPlane && Math.abs(x-(ownPlane.x+1)*w/2)<h*.17+half
      && Math.abs(y-(1-ownPlane.y)*h/2)<h*.13;
    if(overlapsPlane||x<half+2||x>w-half-2||
       (y<84&&Math.abs(x-w/2)<half+125)||
       placed.some(b=>Math.abs(b.x-x)<half+b.half+4 && Math.abs(b.y-y)<28)){
      g.restore();
      return;
    }
    placed.push({x,y,half});
    g.translate(x,y);
    g.beginPath();g.roundRect(-half,-10,half*2,20,10);
    g.fillStyle="#061739e8";g.fill();
    g.strokeStyle="#81edff";g.lineWidth=1;g.stroke();
    g.fillStyle="#81edff";g.beginPath();g.moveTo(-4,10);g.lineTo(0,15);g.lineTo(4,10);g.fill();
    g.fillStyle="#fff";g.textAlign="center";g.textBaseline="middle";g.fillText(name,0,0,100);
    g.restore();
  };
  return { draw, reset(width:number,height:number){w=width;h=height;placed.length=0;} };
}

function Kart({ car, looks, main, ahead }: { car: Car; looks: TagLooks; main: boolean; ahead: number }) {
  const z = depth(ahead);
  return <div className={css.kart} data-rival={!main} data-boost={car.speed>25} data-hit={car.speed<16} style={{
    bottom: (76 - 52*z)+"%", left: (50 + car.x*27*z)+"%", width: 27*z+"%",
    zIndex: main ? 120 : Math.round(z*100), opacity: main ? 1 : 0.94,
  }}>
    {!main && <span className={css.name}>{car.name}</span>}
    <AvatarArt motion="play" avatar={looks[car.id]?.avatar ?? null} base={looks[car.id]?.avatarBase} className="absolute top-[11%] left-0 w-full aspect-square" />
    <span className={css.bodywork} />
  </div>;
}

// 24m 앞에서 도로 폭이 절반이 되는 투영을 차량과 코스에 함께 사용한다.
function Track({ view, seed,flight,weather }: {view:RaceView & {deadline:number|null};seed:number;flight:boolean;weather:RaceWeather}) {
  const {car,looks,rivals}=view;
  const [fallback,setFallback]=useState(false);
  const model=useRef<HTMLCanvasElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const seaCanvas=useRef<HTMLCanvasElement>(null);
  const goal = useRef(view);
  useEffect(() => { goal.current = view; }, [view]);
  useEffect(() => {
    const el = canvas.current!;
    const g = el.getContext("2d")!;
    const labels=rivalLabels(g);
    const coneBody=new Path2D("M-22 -9L-5 -59Q0 -62 5 -59L22 -9Q0 -3 -22 -9");
    const stripes=new Path2D("M-18 -20L-14 -31Q0 -27 14 -31L18 -20Q0 -16 -18 -20M-11 -40L-8 -49H8L11 -40Q0 -37 -11 -40");
    const bolt=new Path2D("M3 -59L-16 -31H-3L-8 -13L16 -42H3L10 -59Z");
    const reduced=matchMedia("(prefers-reduced-motion: reduce)");
    const background=seaCanvas.current!;
    const drops=precipitation(weather);
    const sea=flight?undefined:mountSea(background,weather);
    const layer=model.current!;
    let world:ReturnType<typeof mountDriveWorld>;
    try{world=flight?mountFlightWorld(layer,seed,weather):mountDriveWorld(layer,seed,weather);}catch{world=undefined;}
    function lost(){
      world?.dispose();world=undefined;layer.hidden=true;setFallback(true);
    }
    if(!world)lost();
    layer.addEventListener("webglcontextlost",lost);
    let d = goal.current.car.distance;
    let lane=goal.current.car.x, hitAt=-Infinity, slowed=false;
    let timer = 0;
    let last = performance.now();
    function draw(now:number) {
      const state=goal.current.car,blend=1-Math.exp(-(now-last)/72);
      d += (state.distance-d)*blend;
      lane+=(state.x-lane)*blend;
      if(state.speed<16&&!slowed)hitAt=now;
      slowed=state.speed<16;
      last = now;
      const w = el.clientWidth, h = el.clientHeight;
      if(!w||!h){timer=requestAnimationFrame(draw);return;}
      if(background.hidden!==reduced.matches)background.hidden=reduced.matches;
      if(!reduced.matches)sea?.draw(now,d,w,h);
      // 고밀도 폰의 원본 픽셀을 사용하되 전광판에서는 버퍼 크기를 제한한다.
      const ratio=world
        ?Math.min(1.5,window.devicePixelRatio,Math.sqrt(1600000/(w*h)))
        :Math.min(3,Math.max(2,window.devicePixelRatio),Math.sqrt(3600000/(w*h)));
      const pw=Math.round(w*ratio),ph=Math.round(h*ratio);
      if(el.width!==pw||el.height!==ph){el.width=pw;el.height=ph;}
      g.setTransform(pw/w,0,0,ph/h,0,0);
      g.clearRect(0,0,w,h);
      const point = (x:number, z:number) => [w*(.5+.27*x*z), h*(.24+.52*z)] as const;
      function strip(l:number,r:number,far:number,near:number,color:string|CanvasGradient) {
        g.beginPath();
        g.moveTo(...point(l,far)); g.lineTo(...point(r,far));
        g.lineTo(...point(r,near)); g.lineTo(...point(l,near));
        g.fillStyle = color; g.fill();
      }
      const {deadline}=goal.current;
      const remaining=deadline===null?Infinity:Math.max(0,deadline-Date.now());
      const finishGap=remaining*.024;
      labels.reset(w,h);
      const anchor=world?.draw(goal.current,now,w,h,reduced.matches,finishGap,labels.draw);
      if(!world&&flight){
        for(let i=4;i>=1;i--){
          const row=Math.floor(d/GAP)+i,z=depth(row*GAP-d);
          const {ring,altitude,hazard,hazardAltitude,wall,wallAltitude}=flightRow(seed,row);
          g.save();g.translate(w*(.5+wall*z*.28),h*(.32+z*(.23-wallAltitude*.155)));
          g.scale(w*z*.23,h*z*.127);
          g.fillStyle="#d02a1d";g.fillRect(-.5,-.5,1,1);
          g.fillStyle="#fff5da";g.rotate(.25);
          for(let j=-2;j<=2;j++)g.fillRect(j*.17-.03,-.29,.06,.58);
          g.restore();
          for(const [x,y,bad] of [[ring,altitude,0],[hazard,hazardAltitude,1]]){
            g.beginPath();g.arc(w*(.5+x*z*.28),h*(.32+z*(.23-y*.155)),w*z*.105,0,2*Math.PI);
            g.strokeStyle=bad?"#e52648":"#ffbd22";g.lineWidth=8*z;g.stroke();
            if(bad){g.fillStyle="#932138";g.fill();}
          }
        }
      }else if(!world){
      const asphalt=g.createLinearGradient(0,h*.24,0,h);
      asphalt.addColorStop(0,"#9cb4c7");
      asphalt.addColorStop(.17,"#657896");
      asphalt.addColorStop(.63,"#394765");
      asphalt.addColorStop(1,"#253350");
      strip(-1.7,1.7,0,1.5,"#243e62");
      strip(-1.64,1.64,0,1.5,"#fff7dc");
      strip(-1.51,1.51,0,1.5,asphalt);
      for(const side of [-1,1]){
        strip(side*1.46,side*1.49,0,1.5,"#ffc75c");
        for(const lane of [.23,.77,1.23])
          strip(side*(lane-.065),side*(lane+.065),0,1.5,"#0d183117");
      }
      for(let i=34;i>=-1;i--){
        const m=i*8-d%8;
        const z=depth(m),far=depth(m+4);
        for(const side of [-1,1]){
          strip(side*1.51,side*1.64,far,z,"#fe4941");
          strip(side*.48,side*.52,far,z,"#fffff5");
          if((Math.floor(d/8)+i)%2===0){
            const [x,y]=point(side*1.69,z);
            const size=w*z;
            g.fillStyle="#194577";g.fillRect(x-size*.02,y-size*.11,size*.04,size*.115);
            g.fillStyle="#fafbff";g.fillRect(x-size*.02,y-size*.11,size*.028,size*.1);
            g.fillStyle="#ff842b";g.fillRect(x-size*.02,y-size*.075,size*.028,size*.032);
          }
        }
      }
      // 지평선에서 가드레일까지 끊김 없이 이어지는 교량 난간
      for(const side of [-1,1]){
        for(const [e,color] of [[.088,"#244567"],[.101,"#90bfdb"],[.11,"#f8ffff"]] as const){
          const [x,y]=point(side*1.69,1.5);
          g.fillStyle=color;g.beginPath();g.moveTo(w/2,h*.24);
          g.lineTo(x,y-w*1.5*e);g.lineTo(x,y-w*1.5*(e-.016));g.fill();
        }
      }
      for (let i=4;i>=1;i--) {
        const row = Math.floor(d/GAP)+i;
        const { cone,turbo } = roadRow(seed,row);
        const z = depth(row*GAP-d);
        if(row%2===0){
          g.save();g.translate(...point(-cone-turbo,z));g.scale(z*w/400,z*w/400);
          g.fillStyle="#6934ce";g.fillRect(-26,-52,52,52);g.fillStyle="#fff";
          g.font="bold 42px Arial";g.textAlign="center";g.fillText("?",0,-10);g.restore();
        }
        for (const x of [cone,turbo]) {
          g.save();g.translate(...point(x,z));g.scale(z*w/400,z*w/400);
          g.fillStyle="#242141aa";g.beginPath();g.ellipse(0,0,30,7,0,0,Math.PI*2);g.fill();
          if (x===cone) {
            const conePaint=g.createLinearGradient(-21,0,21,0);
            conePaint.addColorStop(0,"#df3316");conePaint.addColorStop(.37,"#ffa525");
            conePaint.addColorStop(.65,"#ff6112");conePaint.addColorStop(1,"#ac1a15");
            g.fillStyle="#a32723";g.beginPath();g.roundRect(-29,-11,58,13,4);g.fill();
            g.fillStyle="#ff8522";g.beginPath();g.roundRect(-29,-14,58,11,4);g.fill();
            g.fillStyle=conePaint;g.fill(coneBody);
            g.fillStyle="#fff9e7";g.fill(stripes);
          }else{
            g.fillStyle="#006bfd";g.fillRect(-41,-5,82,20);
            g.fillStyle="#fff";g.fillText("▲▲", -16,10);
            const glow=g.createRadialGradient(-8,-49,2,0,-36,32);
            glow.addColorStop(0,"#7ffffa");glow.addColorStop(.55,"#009eea");glow.addColorStop(1,"#4032ba");
            g.fillStyle=glow;g.strokeStyle="#aaffff";g.lineWidth=3;
            g.beginPath();g.arc(0,-36,29,0,Math.PI*2);g.fill();g.stroke();
            g.fillStyle="#ffdb27";g.strokeStyle="#fff9b1";g.lineWidth=2;
            g.fill(bolt);g.stroke(bolt);
          }
          g.restore();
        }
      }
      }
      if(!world&&remaining<=5000){
        const z=depth(finishGap),size=w*z/24;
        g.save();
        g.translate(w*.5,flight?h*(.29-.16*z):h*(.24+.52*z));
        for(let i=-12;i<12;i++)for(let j=0;j<2;j++){
          g.fillStyle=(i+j)%2?"#fff":"#0a1335";
          g.fillRect(i*size,j*size,size+.5,size+.5);
        }
        g.restore();
      }
      if(!reduced.matches){
        g.save();
        drops?.(g,w,h,now,state.speed);
        const turbo=state.speed>25;
        const [cx,cy]=anchor??point(lane,1);
        if(turbo){
          // 바깥쪽에만 속도 잔상을 남겨 중앙의 장애물은 또렷하게 유지한다.
          for(let i=0;i<38;i++){
            const f=(now/470+i*.618)%1;
            const dx=(i%2?1:-1)*w*(.32+.26*f);
            const dy=h*(.18+.54*(.5+.5*Math.sin(i*37)))*(.52+f);
            g.globalAlpha=Math.sin(f*Math.PI)*.72;
            g.strokeStyle=i%3?"#ffffff":"#79faff";g.lineWidth=1+f*2;
            g.beginPath();g.moveTo(w*.5+dx,h*.24+dy);
            g.lineTo(w*.5+dx*1.23,h*.24+dy*1.23);g.stroke();
          }
        }
        const age=state.drift?(now%320)/460:(now-hitAt)/530;
        if((flight||state.edgeHit)&&age<1){
          g.globalAlpha=.58*(1-age);
          const edge=g.createLinearGradient(0,0,w,0);
          edge.addColorStop(0,"#ff4614");edge.addColorStop(.23,"transparent");
          edge.addColorStop(.77,"transparent");edge.addColorStop(1,"#ff4614");
          g.fillStyle=edge;g.fillRect(0,0,w,h);
        }
        if((flight||!world||(!state.drift&&age<1))&&(turbo||age<1)){
          const span=anchor?h:w;
          for(let i=0;i<28;i++){
            const side=i%2?1:-1;
            const t=turbo?(now/340+i*.618)%1:age;
            const x=cx+side*span*((anchor?(flight?.064:turbo?.04:.092):.084)+t*(turbo?.022:.13)*Math.abs(Math.cos(i)));
            const y=cy+span*(turbo?t*.14:t*(t*.36-.24-.21*Math.sin(i)));
            g.globalAlpha=1-t;
            g.fillStyle=i%3===0?"white":turbo?"#50f6ff":"#ffb12b";
            g.beginPath();g.arc(x,y,Math.max(1,span*.006*(1-t)),0,Math.PI*2);g.fill();
          }
        }
        g.restore();
      }
      if(remaining<=5000){
        g.save();
        const size=Math.max(13,Math.min(h*.042,w*.04,29));
        g.translate(w*.97-size*4,Math.max(63,h*(w>h?.16:.24)));
        g.fillStyle="#091833e8";g.beginPath();g.roundRect(-size*4,-size,size*8,size*2,size);g.fill();
        g.font="900 "+size+"px sans-serif";g.textAlign="center";g.textBaseline="middle";
        g.fillStyle="#ffdc52";g.fillText(remaining<=150?"FINISH!":"결승까지 "+Math.ceil(remaining/1000)+"초",0,0);
        g.restore();
      }
      timer=requestAnimationFrame(draw);
    }
    timer=requestAnimationFrame(draw);
    return ()=>{cancelAnimationFrame(timer);layer.removeEventListener("webglcontextlost",lost);world?.dispose();sea?.dispose();};
  },[seed,flight,weather]);
  return <>
    <canvas ref={seaCanvas} aria-hidden className="absolute inset-0 h-full w-full" />
    <canvas ref={model} aria-hidden className="absolute inset-0 h-full w-full" />
    <canvas ref={canvas} className="absolute inset-0 h-full w-full" />
    {fallback&&!flight&&rivals.filter(p=>p.distance>=car.distance).map(p=><Kart key={p.id} car={p} looks={looks} ahead={p.distance-car.distance} main={false}/>)}
    {fallback&&flight&&<span className={css.plane} style={{left:(50+car.x*28)+"%",top:(55-car.altitude*15.5)+"%"}}>✈</span>}
    {fallback&&!flight&&<Kart car={car} looks={looks} ahead={0} main />}
  </>;
}

type Action="boost"|"drift"|"up"|"down"|"use";
const keys:Record<string,Action>={ArrowUp:"up",ArrowDown:"down",KeyD:"drift",Space:"boost",KeyE:"use"};
const heights=["저공","중간","고공"];
export function DriveArena({frame,looks,playerId,onMove,onAction,end=null,offset=0}:{
  end?:number|null;offset?:number;
  onAction?:(action:Action)=>void;
  frame:DriveFrame; looks:TagLooks; playerId?:string; onMove?:(x:number,y:number)=>void;
}) {
  const {players,flight=false,weather="sun"}=frame;
  const [pinned, setPinned] = useState<string>();
  const callout = useRef<HTMLDivElement>(null);
  const former = useRef<string>(undefined);
  const selected = !playerId && pinned ? players.find(p=>p.id===pinned) : undefined;
  if (pinned && !selected) setPinned(undefined);
  const car = playerId ? players.find(p=>p.id===playerId) : selected ?? players[0];
  useEffect(()=>{
    if (!onMove) return;
    function key(e:KeyboardEvent) {
      if(flight&&e.code!=="Space"&&e.code!=="KeyE")return;
      if(e.repeat||e.metaKey||e.ctrlKey||e.altKey)return;
      if(keys[e.code]){
        e.preventDefault();onAction?.(keys[e.code]);return;
      }
      if(!["ArrowLeft","ArrowRight"].includes(e.key))return;
      e.preventDefault();
      onMove?.(e.key==="ArrowLeft"?-1:1,0);
    }
    window.addEventListener("keydown",key);
    return ()=>window.removeEventListener("keydown",key);
  },[onMove,onAction,flight]);
  useEffect(()=>{
    const leader = players[0], formerId=former.current;
    former.current=leader?.id;
    if (!leader || !formerId || formerId===leader.id || !callout.current) return;
    // 카메라 고정 해제나 이탈은 추월로 표시하지 않는다.
    if (!players.some(p=>p.id===formerId)) return;
    const card=callout.current;
    card.textContent="선두 교체  ·  "+leader.name;
    const still=matchMedia("(prefers-reduced-motion: reduce)").matches;
    card.getAnimations().forEach(a=>a.cancel());
    card.animate([{opacity:0,transform:still?"none":"translateY(8px)"},{opacity:1,transform:"none",offset:.13},
      {opacity:1,offset:.78},{opacity:0}],{duration:1550});
  },[players]);
  if(!car) return <p>{flight?"비행기":"차량"} 준비 중…</p>;
  const row=Math.floor(car.distance/GAP)+1;
  const target=flightRow(frame.road,row);
  const impact=car.edgeHit?(car.edgeHit==="rail"?"가드레일":"절벽"):car.impact?({wall:"벽",rim:"링 테두리",mine:"기뢰"})[car.impact]:null;
  const hint=flight?"링 "+car.rings+"개 · 다음 "+["왼쪽","중앙","오른쪽"][target.ring+1]+" "+heights[target.altitude+1]+" "+Math.ceil(row*GAP-car.distance)+"m":
    car.drift?"드리프트!":car.driftReady?"지금 좌우로 이동!":car.charge===100?"부스터 준비 완료":"드리프트 후 좌우 이동";
  const distance=Math.floor(car.distance);
  const rank=players.findIndex(p=>Math.floor(p.distance)===distance)+1;
  const places = !playerId ? racePlaces(players) : [];
  const rivals=nearbyRivals(players,car,!playerId&&!flight);
  const gap = players[0].distance - car.distance;
  const chase = players[1] && players[0].distance - players[1].distance;
  const difference = rank>1 ? "선두까지 "+gap.toFixed(1)+" m" : chase===undefined ? (flight?"단독 비행":"단독 주행") :
    places[1]===1 ? "공동 선두" : "2위와 "+chase.toFixed(1)+" m 차이";
  const event = impact ? impact+" 충돌 · 감속 중" : car.speed<16 ? "충돌 · 감속 중" :
    car.boostMs>0 ? "터보 가속" : !playerId && car.drift ? "드리프트" : car.shieldMs>0 ? "방패 "+(car.shieldMs/1000).toFixed(1)+"초" : "";
  return <div className={css.layout} data-broadcast={!playerId}>
    <div className={css.track} data-flight={flight} data-weather={weather} aria-label={flight?"스카이 윙스 경기장":"해안도로 경기장"}>
      <Track weather={weather} key={frame.road} flight={flight} view={{car,looks,rivals,broadcast:!playerId,deadline:end===null?null:end-offset}} seed={frame.road}/>
      {car.edgeHit&&<div className={css.edgeFlash} data-left={car.x<0} aria-hidden/>}
      {playerId ? <>
        <div className={css.hud}>
          <span className={css.driver}>
            <AvatarArt avatar={looks[car.id]?.avatar??null} base={looks[car.id]?.avatarBase} className={css.portrait}/>
            {rank}위 / {players.length}명
          </span>
          <span>{distance} m</span><span>{skyLabel[weather]} · {Math.round(car.speed*3.6)} km/h</span>
        </div>
        <div className={css.hint}>{flight?"현재 "+heights[Math.round(car.altitude)+1]+" · ":""}{hint}</div>
        <div className={css.status} data-impact={!!impact}>{event}</div>
        {!flight && <div className={css.nitro} data-ready={car.charge===100}>
          <Zap size={15} fill="currentColor"/><i><b style={{width:car.charge+"%"}}/></i>{car.charge}%
        </div>}
      </> : <>
        <div className={css.onAir}>
          <strong><Radio size={18}/> {selected?"선수 고정":"선두 추적"}</strong>
          <b>{rank}위</b><span>{car.name}</span>
        </div>
        {!selected && <div className={css.callout} ref={callout}/>}
        <div className={css.telemetry}>
          <strong>{Math.round(car.speed*3.6)} <small>km/h</small></strong>
          <span>{skyLabel[weather]} · {distance} m</span>
          <i aria-label={"부스터 "+car.charge+"%"}><b style={{width:car.charge+"%"}}/></i>
          <span>{event || difference}</span>
        </div>
      </>}
      {onMove&&<div className={css.controls}>
        {flight?<FlightStick move={onMove}/>:<>
          <button aria-label="왼쪽 차선" onClick={()=>onMove(-1,0)}>◀</button>
          <button aria-pressed={car.driftReady} onClick={()=>onAction?.("drift")}>드리프트<small>{car.driftReady?"방향 선택":"D"}</small></button></>}
        <button className={css.boost} disabled={car.charge!==100||car.boostMs>0} onClick={()=>onAction?.("boost")}>부스터<small>{car.charge}%</small></button>
        <button disabled={!car.item||(car.item==="shield"?car.shieldMs>0:car.boostMs>0)} onClick={()=>onAction?.("use")}>
          {car.item==="boost"?"터보":car.item==="shield"?"방패":"아이템"}<small>{car.item?"사용":"비어 있음"}</small>
        </button>
        {!flight&&<button aria-label="오른쪽 차선" onClick={()=>onMove(1,0)}>▶</button>}
      </div>}
    </div>
    {!playerId && <aside className={css.ranks} aria-label="레이스 카메라">
      <header>
        <h2>실시간 순위 <small>{players.length}명</small></h2>
        <button type="button" onClick={()=>setPinned(undefined)} aria-pressed={!selected}><Camera size={17}/>선두 자동 추적</button>
      </header>
      {players.map((p,i)=><button key={p.id} type="button" aria-pressed={selected?.id===p.id}
        aria-label={p.name+" 시점 고정"} data-watching={p.id===car.id}
        onClick={()=>setPinned(selected?.id===p.id ? undefined : p.id)}>
        <b>{places[i]}</b>
        <AvatarArt avatar={looks[p.id]?.avatar ?? null} base={looks[p.id]?.avatarBase} className={css.racer}/>
        <span>{p.name}</span>
        <small>{places[i]===1?Math.floor(p.distance)+" m":"−"+(players[0].distance-p.distance).toFixed(1)+" m"}</small>
      </button>)}
    </aside>}
  </div>;
}
