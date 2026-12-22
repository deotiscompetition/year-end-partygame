"use client";

import { useEffect, useRef } from "react";
import { GAP, roadRow, type DriveFrame } from "@/game/drive";
import type { TagLooks } from "@/game/protocol";
import { AvatarArt } from "./AvatarArt";
import css from "./DriveArena.module.css";

type Car = DriveFrame["players"][number];
const depth = (d: number) => 24 / (24 + d);

function Kart({ car, looks, main, ahead }: { car: Car; looks: TagLooks; main: boolean; ahead: number }) {
  const z = depth(ahead);
  return <div className={css.kart} data-boost={car.speed>25} data-hit={car.speed<16} style={{
    bottom: (80 - 56*z)+"%", left: (50 + car.x*27*z)+"%", width: 24*z+"%",
    zIndex: main ? 120 : Math.round(z*100), opacity: main ? 1 : 0.75,
  }}>
    {!main && <span className={css.name}>{car.name}</span>}
    <AvatarArt motion="play" avatar={looks[car.id]?.avatar ?? null} base={looks[car.id]?.avatarBase} className="absolute top-[12%] left-[3%] w-[94%] aspect-square" />
    <svg viewBox="0 0 120 56" className="absolute inset-x-0 bottom-0 w-full">
      <ellipse cx="60" cy="48" rx="57" ry="8" fill="#1c204c80"/>
      {[4,92].map(x => <g key={x}>
        <rect x={x} y="15" width="24" height="36" rx="7" fill="#151732"/>
        <rect x={x+4} y="17" width="16" height="22" rx="5" fill="#373e60"/>
      </g>)}
      <path d="M14 22 Q14 6 42 8 H78 Q106 6 106 22 L101 42 Q60 55 19 42Z" fill={main?"#ff4156":"#148dff"} stroke="#202449" strokeWidth="3"/>
      <path d="M20 20Q60 5 100 20M55 10V40M65 10V40" stroke="#fff4cd" strokeWidth="5" fill="none"/>
      <rect x="25" y="23" width="70" height="17" rx="7" fill="#272247"/>
      {[35,85].map(x=><circle key={x} cx={x} cy="31" r="6" fill="#fff287" stroke="#ff8e00" strokeWidth="2"/>)}
      <path d="M46 33H74" stroke="#697296" strokeWidth="4"/>
    </svg>
  </div>;
}

// 24m 앞에서 도로 폭이 절반이 되는 투영을 차량과 코스에 함께 사용한다.
function Track({ distance, seed }: {distance:number;seed:number}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const goal = useRef(distance);
  useEffect(() => { goal.current = distance; }, [distance]);
  useEffect(() => {
    const el = canvas.current!;
    const g = el.getContext("2d")!;
    let d = goal.current;
    let timer = 0;
    let last = performance.now();
    function draw(now:number) {
      d += (goal.current-d)*(1-Math.exp(-(now-last)/72));
      last = now;
      const w = el.clientWidth, h = el.clientHeight;
      if (el.width !== 2*w || el.height !== 2*h) { el.width = 2*w; el.height = 2*h; }
      g.setTransform(2,0,0,2,0,0);
      g.clearRect(0,0,w,h);
      const point = (x:number, z:number) => [w*(.5+.27*x*z), h*(.2+.56*z)] as const;
      function strip(l:number,r:number,far:number,near:number,color:string) {
        g.beginPath();
        g.moveTo(...point(l,far)); g.lineTo(...point(r,far));
        g.lineTo(...point(r,near)); g.lineTo(...point(l,near));
        g.fillStyle = color; g.fill();
      }
      strip(-1.66,1.66,0,1.5,"#ffedbd");
      strip(-1.5,1.5,0,1.5,"#45446b");
      for (let i=25;i>=-1;i--) {
        const m = i*8-d%8;
        const z = depth(m);
        for (const sign of [-1,1]) {
          strip(sign*1.5,sign*1.6,depth(m+4),z,"#ff595a");
          strip(sign*.48,sign*.52,depth(m+4),z,"#fff8d7");
          if ((Math.floor(d/8)+i)%4 === 0) {
            g.font = Math.max(1,w*z*.29)+"px sans-serif";
            g.textAlign = "center";
            g.fillText("🌴", ...point(sign*2,z));
          }
        }
      }
      for (let i=4;i>=1;i--) {
        const row = Math.floor(d/GAP)+i;
        const { cone,turbo } = roadRow(seed,row);
        const z = depth(row*GAP-d);
        for (const x of [cone,turbo]) {
          g.save();g.translate(...point(x,z));g.scale(z*w/400,z*w/400);
          g.fillStyle="#242141aa";g.beginPath();g.ellipse(0,0,30,7,0,0,Math.PI*2);g.fill();
          if (x===cone) {
            g.fillStyle="#ff641b";g.fillRect(-28,-9,56,10);
            g.fill(new Path2D("M-21 -6L-5 -58H5L21 -6Z"));
            g.fillStyle="#fff8df";g.fill(new Path2D("M-14 -24L-10 -37H10L14 -24Z"));
          } else {
            g.fillStyle="#12d9ee";g.strokeStyle="#fff";g.lineWidth=4;
            g.beginPath();g.arc(0,-36,29,0,Math.PI*2);g.fill();g.stroke();
            g.fillStyle="#ffeb42";g.fill(new Path2D("M3 -60L-16 -31H-3L-8 -12L16 -42H3L10 -60Z"));
          }
          g.restore();
        }
      }
      timer=requestAnimationFrame(draw);
    }
    timer=requestAnimationFrame(draw);
    return ()=>cancelAnimationFrame(timer);
  },[seed]);
  return <canvas ref={canvas} className="absolute inset-0 h-full w-full" />;
}

export function DriveArena({frame,looks,playerId,onMove}:{
  frame:DriveFrame; looks:TagLooks; playerId?:string; onMove?:(x:number,y:number)=>void;
}) {
  const {players} = frame;
  const car = playerId ? players.find(p=>p.id===playerId) : players[0];
  useEffect(()=>{
    if (!onMove) return;
    function key(e:KeyboardEvent) {
      if (e.repeat || !["ArrowLeft","ArrowRight"].includes(e.key)) return;
      e.preventDefault();
      onMove?.(e.key==="ArrowLeft"?-1:1,0);
    }
    window.addEventListener("keydown",key);
    return ()=>window.removeEventListener("keydown",key);
  },[onMove]);
  if(!car) return <p>차량 준비 중…</p>;
  const rank = 1+players.filter(p=>Math.floor(p.distance)>Math.floor(car.distance)).length;
  const places: number[] = [];
  players.forEach((p,i) => places.push(i && Math.floor(p.distance) === Math.floor(players[i-1].distance) ? places[i-1] : i+1));
  const occupied = new Set<string>();
  const rivals = players.filter(p=>{
    const gap=p.distance-car.distance;
    const tile=Math.round(p.x)+":"+Math.floor(gap/10);
    if (p===car || gap<0 || gap>110 || (gap<8 && Math.abs(car.x-p.x)<.6) || occupied.has(tile)) return false;
    occupied.add(tile);
    return true;
  });
  return <div className={css.layout}>
    <div className={css.track} aria-label="해안도로 경기장">
      <div className={css.sun}/>
      <Track distance={car.distance} seed={frame.road}/>
      {rivals.map(p=><Kart key={p.id} car={p} looks={looks} ahead={p.distance-car.distance} main={false}/>)}
      <Kart car={car} looks={looks} ahead={0} main />
      <div className={css.hud}><span>{rank}위 / {players.length}명</span><span>{Math.floor(car.distance)} m</span><span>{Math.round(car.speed*3.6)} km/h</span></div>
      <div className={css.status}>{car.speed>25 ? "⚡ 터보!" : car.speed<16 ? "충돌! 감속 중" : playerId ? "⚡ 가속  ·  콘 피하기" : car.name+" 선두"}</div>
      {onMove && <div className={css.controls}>{[-1,1].map(x=><button key={x} aria-label={x<0?"왼쪽 차선":"오른쪽 차선"}
        onPointerDown={e=>{if(e.button===0) onMove(x,0);}} onClick={e=>{if(e.detail===0)onMove(x,0);}}>{x<0?"◀":"▶"}</button>)}</div>}
    </div>
    {!playerId && <aside className={css.ranks}><h2>실시간 순위 · {players.length}명</h2>
      {players.map((p,i)=><div key={p.id}><b>{places[i]}</b><AvatarArt avatar={looks[p.id]?.avatar ?? null} base={looks[p.id]?.avatarBase} className="size-10"/><span className="flex-1 truncate">{p.name}</span>{Math.floor(p.distance)} m</div>)}
    </aside>}
  </div>;
}
