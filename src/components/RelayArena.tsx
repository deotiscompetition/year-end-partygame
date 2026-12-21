"use client";

import { useCallback, useEffect, useLayoutEffect, useRef } from "react";
import { RELAY_BEATS, RELAY_PERIOD, RELAY_WINDOW, type RelayFrame } from "@/game/relay";
import { secondsLeft, useNow, type useRoom } from "@/room/useRoom";
import { mountTrack } from "./RelayTrack";
import type { Look } from "./TagScene";
import css from "./RelayArena.module.css";

type Props = {
  frame: RelayFrame;
  looks: Record<string,Look>;
  playerId?: string;
  offset: number;
  end?: number|null;
  send?: ReturnType<typeof useRoom>["send"];
};

export function RelayArena(props: Props) {
  const track=useRef<HTMLCanvasElement>(null);
  const layer=useRef<HTMLCanvasElement>(null);
  const button=useRef<HTMLButtonElement>(null);
  const latest=useRef(props);
  useLayoutEffect(()=>{latest.current=props;});
  const {playerId,frame,offset,end}=props;
  const {startedAt,players}=frame;
  const now=useNow(32);
  const elapsed=Math.max(0,now+offset-startedAt);
  const phase=elapsed%RELAY_PERIOD;
  const sprint=end!=null && end-startedAt-(elapsed-phase)<=RELAY_BEATS[2]+RELAY_WINDOW;
  const me=players.find(p=>p.id===playerId);
  const next=sprint?undefined:RELAY_BEATS.find(t=>t+RELAY_WINDOW>=phase);
  const cue=next!==undefined && Math.abs(next-phase)<=RELAY_WINDOW;
  const ready=phase>=1900 && next!==undefined;
  const successful=me && me.boostMs>0;
  const last=useRef(-Infinity);
  const shake=useCallback(()=>{
    const t=performance.now();
    if(t-last.current<215)return;
    last.current=t;
    latest.current.send?.({t:"relayShake",at:Math.round(Date.now()+latest.current.offset)});
    button.current?.animate?.([{transform:"scale(.95)",filter:"brightness(1.4)"},{transform:"scale(1)",filter:"brightness(1)"}],160);
  },[]);
  useEffect(()=>mountTrack(track.current!,layer.current!,()=>latest.current),[startedAt,playerId]);
  useEffect(()=>{
    if(!playerId)return;
    let armed=true;
    function sense(event:DeviceMotionEvent){
      const a=event.acceleration?.x!=null?event.acceleration:event.accelerationIncludingGravity;
      if(!a)return;
      const gravity=a===event.accelerationIncludingGravity;
      const strength=Math.hypot(a.x??0,a.y??0,a.z??0);
      if(strength<(gravity?14:7))armed=true;
      if(armed && strength>(gravity?24:14)){
        armed=false;
        shake();
      }
    }
    window.addEventListener("devicemotion",sense);
    return ()=>window.removeEventListener("devicemotion",sense);
  },[shake,playerId]);
  const leader=players[0];
  const rank=me?players.findIndex(p=>p.distance===me.distance)+1:0;
  const message=successful?"부스터! "+(me.boostMs/1000).toFixed(1)+"초":sprint?"마지막 질주!":me?.failed?"다시 달려요!":cue?"짝!":ready?"박자 준비":playerId?"흔들어 달려요":"리듬 계주";
  return <div className={css.arena}>
    <div className={css.stats}>
      <strong>{playerId ? rank+"위 / "+players.length+"명" : "선두  "+(leader?.name??"출발 대기")}</strong>
      <b>{(me??leader)?.distance.toFixed(1)??0} m</b>
      <span>{playerId? secondsLeft(end??null,now,offset)+"초":players.length+"명 출전"}</span>
    </div>
    <div className={css.field} role="img" aria-label={"리듬 계주 트랙 "+players.length+"명"}>
      <canvas ref={track}/><canvas ref={layer}/>
    </div>
    <div className={css.panel} data-boost={!!successful}>
      <div className={css.status}>
        <strong>{message}</strong>
        <span>{sprint?"끝까지 흔들어요":me?.failed?"다음 박자에 도전!":ready?"한 번 · 쉬고 · 두 번":successful?"속도 증가":"짝 · 짝짝  →  2초 가속"}</span>
      </div>
      {sprint ? <strong className={css.sprint}>GO　›　›　›</strong> : <div className={css.beats} aria-label="짝, 한 박자 쉬고, 짝짝">
        {RELAY_BEATS.map((time,i)=>{
          const hit=me && me.hits>i && !me.failed;
          const active=Math.abs(time-phase)<=RELAY_WINDOW;
          const passed=phase>time+RELAY_WINDOW;
          return <span key={time} data-state={hit?"hit":active?"now":passed?"past":"wait"}>
            <i style={{transform:"scaleX("+Math.max(0,Math.min(1,1+(phase-time)/650))+")"}}/>
            <b>{hit?"✓":"짝"}</b>
          </span>;
        })}
      </div>}
      {playerId&&<button ref={button} className={css.run} type="button" onPointerDown={e=>{if(e.button===0)shake();}} onClick={e=>{if(!e.detail)shake();}}>
        {cue?"지금 흔들기!":"달리기"} <small>흔들기 또는 터치</small>
      </button>}
    </div>
  </div>;
}
