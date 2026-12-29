"use client";

import { memo, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { ChevronUp, Crosshair, Shield, Skull, Trophy } from "lucide-react";
import type { BlasterFrame } from "@/game/blaster";
import type { TagLooks } from "@/game/protocol";
import { AvatarArt } from "./AvatarArt";
import { bindBlaster } from "./BlasterControls";
import { mountBlaster } from "./BlasterWorld";
import css from "./BlasterArena.module.css";

type Props = {
  frame: BlasterFrame;
  looks: TagLooks;
  playerId?: string;
  onMove?: (x:number,y:number) => void;
  onAim?: (angle:number,fire:boolean) => void;
};
type Pilot = BlasterFrame["players"][number];

// Wall positions are fixed for each arena size, even when a frame is decoded anew.
const MapWalls=memo(function MapWalls({walls,mini}:{walls:BlasterFrame["walls"];mini:boolean}){
  return <>{walls.map((wall,i)=><rect key={i} x={wall.x} y={wall.y} width={wall.w} height={wall.h}
    rx=".18" fill="#414d7e" stroke={i%2?"#ff86ac":"#66eaff"} strokeWidth={mini?.4:.13}/>)}</>;
},(a,b)=>a.mini===b.mini&&a.walls.length===b.walls.length&&a.walls.every((w,i)=>{
  const other=b.walls[i];
  return w.x===other.x&&w.y===other.y&&w.w===other.w&&w.h===other.h;
}));

function TacticalMap({frame,looks,me,mini=false}: Pick<Props,"frame"|"looks"> & {me?:Pilot;mini?:boolean}) {
  const {size,players,walls,beams} = frame;
  const tile = 100/size;
  const reveal = frame.scanMs>0;
  // The non-WebGL view is the playing field itself. Keep nearby targets playable.
  const local=(x:number,y:number)=>!me||reveal||(!mini&&Math.hypot(me.x-x,me.y-y)<=14);
  const scanRadius=size*(1-frame.scanMs/2000);
  return (
    <div className={css.map} data-mini={mini} style={{"--unit":tile+"%"} as CSSProperties}>
      <svg viewBox={`0 0 ${size} ${size}`} aria-hidden>
        <MapWalls walls={walls} mini={mini}/>
        {reveal&&me&&<circle cx={me.x} cy={me.y} r={scanRadius} fill="#53fff611" stroke="#5bfff5" strokeWidth={size*.008}/>}

        {me && <g transform={`translate(${me.x} ${me.y})`}>
          <path className={css.cone} d="M0 0L10 -5A11 11 0 0 1 10 5Z" fill="#59ffeb40" />
          <path className={css.cone} d="M0 0H12" stroke="#64fff2" strokeWidth=".13" strokeDasharray=".4 .22" />
        </g>}
        {!mini&&beams.map((b,i) => local(b.x,b.y)&&<line key={i} x1={b.x} y1={b.y} x2={b.tx} y2={b.ty} stroke="#ffea67" strokeWidth={mini ? .38 : .14}/>)}
        {mini&&reveal&&players.map(p=>p!==me&&p.hp>0&&<circle key={p.id} data-enemy="true"
          cx={p.x} cy={p.y} fill="#ff4167" stroke="#ffe9cc" strokeWidth={size*.005} r={size*.019}/>)}
        {mini&&me&&me.hp>0&&<circle cx={me.x} cy={me.y} r={size*.032} fill="#50fff7" stroke="white" strokeWidth={size*.009}/>}

      </svg>
      {!mini && players.map(p => p.hp>0 && local(p.x,p.y) && <div key={p.id} data-local={p===me} data-shield={p.shieldMs>0}
        className={css.marker} style={{left:p.x*tile+"%",top:p.y*tile+"%"}}>
        <i style={{transform:p===me ? "rotate(var(--heading))" : `rotate(${p.angle}rad)`}} />
        <AvatarArt avatar={looks[p.id]?.avatar ?? null} base={looks[p.id]?.avatarBase} className={css.avatar}/>
        <span data-top={p.y<2.5}>{p===me ? "나" : p.name}</span>
      </div>)}
    </div>
  );
}

function Board({frame,looks}: Props) {
  const leaders = [...frame.players].sort((a,b)=>b.kills-a.kills).slice(0,8);
  return (
    <div className={css.board}>
      <div className={css.overview}><TacticalMap frame={frame} looks={looks} /></div>
      <div className={css.ranks}>
        <h3><Trophy/> 실시간 순위 <small>{frame.players.length}명</small></h3>
        {leaders.map(p => (
          <div className={css.rank} key={p.id} data-out={!p.hp}>
            <b>{leaders.findIndex(a=>a.kills===p.kills)+1}</b>
            <AvatarArt avatar={looks[p.id]?.avatar ?? null} base={looks[p.id]?.avatarBase} className={css.portrait}/>
            <span>{p.name}</span><strong>{p.kills} 처치</strong>
          </div>
        ))}
      </div>
    </div>
  );
}

function Combat(props: Props & {me:Pilot}) {
  const {frame,looks,me} = props;
  const current = useRef(props);
  const host = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const stick = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const damage = useRef<HTMLDivElement>(null);
  const hit = useRef<HTMLDivElement>(null);
  const controls = useRef<ReturnType<typeof bindBlaster> | null>(null);
  const [fallback,setFallback] = useState(false);
  const dead = !me.hp;

  useLayoutEffect(() => {
    const last = current.current.me;
    current.current = props;
    if (me.hp < last.hp) damage.current?.animate([{opacity:1},{opacity:0}],340);
    if (me.hit > last.hit) hit.current?.animate([{opacity:1,scale:"1.4"},{opacity:1,scale:"1"},{opacity:0}],250);
  }, [props,me]);

  useEffect(() => {
    if (dead) return;
    const input = bindBlaster({
      host:host.current!,stick:stick.current!,trigger:trigger.current!,angle:current.current.me.angle,
      move:(x,y)=>current.current.onMove?.(x,y),
      aim:(angle,fire)=>current.current.onAim?.(angle,fire),
    });
    controls.current = input;
    return () => { controls.current = null; input.dispose(); };
  },[dead]);

  useEffect(() => {
    const layer = canvas.current!, root = host.current!;
    let world: ReturnType<typeof mountBlaster>;
    function lost() {
      world?.dispose();
      world = undefined;
      setFallback(true);
    }
    layer.addEventListener("webglcontextlost",lost);
    try { world = mountBlaster(layer,current.current.frame); } catch { world = undefined; }
    if (!world) lost();
    let animation = 0, heading = NaN;
    function draw(now: number) {
      const {me,frame,looks} = current.current;
      const angle = controls.current?.angle ?? me.angle;
      if (heading !== angle) {
        root.style.setProperty("--heading",angle+"rad");
        heading = angle;
      }
      if (world) {
        try { world.draw(now,frame,looks,me,angle,!!controls.current?.moving); }
        catch { lost(); }
      }
      animation = requestAnimationFrame(draw);
    }
    animation = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(animation);
      layer.removeEventListener("webglcontextlost",lost);
      world?.dispose();
    };
  },[frame.size]);

  const rank = 1+frame.players.filter(p=>p.kills>me.kills).length;
  return (
    <div className={css.combat} ref={host} data-flat={fallback} role="group"
      aria-label="펄스 아레나. WASD 이동, 마우스 드래그 조준, 스페이스 발사">
      <canvas ref={canvas} hidden={fallback} className={css.world} aria-hidden />
      {fallback ? <div className={css.overview}><TacticalMap frame={frame} me={me} looks={looks}/></div>
        : <div className={css.radar} data-scan={frame.scanMs>0}><TacticalMap frame={frame} me={me} looks={looks} mini/></div>}
      <div className={css.scan} data-scan={frame.scanMs>0}>
        <Crosshair size={13}/>{frame.scanMs>0?"적 위치 감지":"탐지 "+Math.ceil(frame.nextScanMs/1000)+"초"}
      </div>
      <div className={css.damage} ref={damage} />
      <div className={css.health} data-low={me.hp<=25}>
        <div><strong>HP {me.hp}</strong>{me.shieldMs>0 && <span><Shield/>보호</span>}</div>
        <div className={css.gauge}><i style={{width:me.hp+"%"}}/></div>
      </div>
      <div className={css.stats}>
        <b>{rank}위</b><span><Crosshair/>{me.kills} 처치</span><span><Skull/>{me.deaths}</span>
      </div>
      {!fallback && !dead && <div className={css.reticle}>
        <i key={me.shot} className={me.shot ? css.recoil : undefined}/>
      </div>}
      <div ref={hit} className={css.hit}>×<span>명중</span></div>
      <div className={css.stick} ref={stick} aria-label="이동 조이스틱">
        {[0,90,180,270].map(deg=><ChevronUp key={deg} style={{transform:`rotate(${deg}deg)`}} />)}
        <span/>
      </div>
      <button className={css.fire} ref={trigger} type="button" aria-label="연속 발사" aria-keyshortcuts="Space">
        <Crosshair/><span>발사</span>
      </button>
      <span className={css.guide}><span>WASD 이동 · Space 발사 · </span>드래그 조준</span>
      {dead && <div className={css.dead} role="status"><Skull/>재출격까지 {Math.ceil(me.respawnMs/1000)}초</div>}
    </div>
  );
}

export function BlasterArena(props: Props) {
  const me = props.frame.players.find(p=>p.id===props.playerId);
  return <div className={css.host}>
    {!props.playerId ? <Board {...props}/> : me
      ? <Combat {...props} me={me} key={me.id}/>
      : <p role="status">출격 준비 중…</p>}
  </div>;
}
