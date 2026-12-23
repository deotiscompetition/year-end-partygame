"use client";

import {useCallback,useEffect,useLayoutEffect,useRef} from "react";
import {TRAIL_LENGTH,TRAIL_GAP,trailRow,trailObstacle,type TrailFrame} from "@/game/trail";
import {secondsLeft,useNow,type useRoom} from "@/room/useRoom";
import {useTrailTilt} from "./useTrailTilt";
import {useTrailSound} from "./useTrailSound";
import {useShake} from "./useShake";
import {mountTrail,region} from "./TrailTrack";
import type {Look} from "./TagScene";
import css from "./TrailArena.module.css";

type Props={frame:TrailFrame;looks:Record<string,Look>;playerId?:string;offset:number;end?:number|null;send?:ReturnType<typeof useRoom>["send"]};
type Action="left"|"right"|"shake"|"use"|"jump"|"slide";
const keys:Record<string,Action>={ArrowUp:"jump",ArrowDown:"slide",ArrowLeft:"left",ArrowRight:"right",Space:"shake",KeyE:"use"};
const zones=["솔바람 숲","산호 해안","네온 시티"];

export function TrailArena(props:Props){
  const road=useRef<HTMLCanvasElement>(null);
  const layer=useRef<HTMLCanvasElement>(null);
  const latest=useRef(props);
  useLayoutEffect(()=>{latest.current=props;});
  const {frame:{players,seed},playerId,end,offset}=props;
  const now=useNow(200);
  const me=players.find(p=>p.id===playerId);
  const focus=me??players.find(p=>p.finishMs==null)??players[0];
  const rank=(runner:TrailFrame["players"][number])=>players.findIndex(p=>
    p.distance===runner.distance && p.finishMs===runner.finishMs)+1;
  const distance=focus?.distance??0;
  const active=!!me&&me.finishMs==null;
  const last=useRef(-Infinity);
  const act=useCallback((action:Action)=>{
    if(action==="shake"){
      const time=performance.now();
      if(time-last.current<190)return;
      last.current=time;
    }
    latest.current.send?.({t:"trail",action});
  },[]);
  const shake=useCallback(()=>act("shake"),[act]);
  useShake(active,shake);
  const tilt=useTrailTilt(active,act);
  const audio=useTrailSound(playerId?props.frame:undefined,playerId);
  const swipe=useRef<{id:number;y:number;x:number}|null>(null);
  const row=Math.floor(distance/TRAIL_GAP)+1;
  const gap=row*TRAIL_GAP-distance;
  const obstacle=trailObstacle(row);
  const warning=focus && row*TRAIL_GAP<TRAIL_LENGTH && gap<Math.max(8,focus.speed*1.35)
    && Math.abs(focus.x-trailRow(seed,row).block)<=.5
    ? (obstacle==="jump"?"↑ 점프":obstacle==="slide"?"↓ 슬라이딩":"↔ 피하기")+" · "+Math.ceil(gap)+"m":null;
  useEffect(()=>mountTrail(road.current!,layer.current!,()=>latest.current),[seed,playerId]);
  useEffect(()=>{
    if(!active)return;
    function press(e:KeyboardEvent){
      const action=keys[e.code];
      if(!action||e.altKey||e.metaKey||e.ctrlKey)return;
      e.preventDefault();
      if(!e.repeat)act(action);
    }
    window.addEventListener("keydown",press);
    return ()=>window.removeEventListener("keydown",press);
  },[act,active]);
  function control(action:Action,label:string,hint:string){
    const cooling=(action==="jump"||action==="slide")&&!!me?.cooldownMs;
    return <button type="button" disabled={!active||cooling||(action==="use"&&!me?.item)}
      onPointerDown={e=>{if(e.button===0)act(action);}} onClick={e=>{if(!e.detail)act(action);}}>
      {label}<small>{cooling?((me?.cooldownMs??0)/1000).toFixed(1)+"초":hint}</small>
    </button>;
  }
  const status=focus?.finishMs!=null?"골인! "+(focus.finishMs/1000).toFixed(2)+"초":
    focus?.pose==="jump"?"점프!":focus?.pose==="slide"?"슬라이딩!":warning??(
    focus?.slowMs?"충돌! 감속 중":focus?.boostMs?"부스터 발동!":focus?.shieldMs?"방패 사용 중":null);
  return <div className={css.arena}>
    <header><b>{me?rank(me)+"위 / "+players.length+"명":focus?.name}</b>
      <span>{zones[region(distance)]} · {Math.ceil(TRAIL_LENGTH-distance)}m 남음</span>
      <strong>{secondsLeft(end??null,now,offset)}초</strong>
    </header>
    <div className={css.progress}><i style={{width:distance/TRAIL_LENGTH*100+"%"}}/></div>
    <div className={css.main}>
      <div className={css.field} role="img" aria-label="트레일 러시 경기장"
        onPointerDown={e=>{
          if(!active||e.button!==0)return;
          e.currentTarget.setPointerCapture(e.pointerId);
          swipe.current={id:e.pointerId,x:e.clientX,y:e.clientY};
        }}
        onPointerUp={e=>{
          const start=swipe.current;
          if(!active||start?.id!==e.pointerId)return;
          swipe.current=null;
          const dy=e.clientY-start.y,dx=e.clientX-start.x;
          if(Math.max(Math.abs(dx),Math.abs(dy))>=32)
            act(Math.abs(dy)>Math.abs(dx)?dy<0?"jump":"slide":dx<0?"left":"right");
        }}>
        <canvas ref={road}/><canvas ref={layer}/>
        {status&&<strong>{status}</strong>}
        <span>{Math.round((focus?.speed??0)*3.6)} km/h</span>
      </div>
      {playerId&&<button type="button" className={css.sound} aria-pressed={audio.state==="on"}
        onClick={()=>void audio.setEnabled(audio.state!=="on")}>
        {audio.state==="failed"?"소리 재시도":audio.state==="on"?"♫ 효과음 켜짐":"♫ 효과음 켜기"}
      </button>}
      {active&&<button type="button" className={css.tilt} aria-pressed={tilt.enabled} onClick={tilt.toggle}>{tilt.label}</button>}
      {!playerId&&<ol className={css.board} style={{gridTemplateRows:"repeat("+Math.max(1,Math.ceil(players.length/2))+",1fr)"}}>
        {players.map(p=><li key={p.id}>
          <i style={{width:p.distance/TRAIL_LENGTH*100+"%"}}/>
          <b>{rank(p)}</b><span>{p.name}</span><strong>{p.finishMs==null?Math.floor(p.distance)+"m":(p.finishMs/1000).toFixed(2)+"초"}</strong>
        </li>)}
      </ol>}
    </div>
    {playerId&&<div className={css.pad}>
      {control("left","◀","왼쪽")}
      {control("shake","흔들기","또는 연타")}
      {control("right","▶","오른쪽")}
      {control("jump","↑ 점프","넘기")}
      {control("slide","↓ 슬라이딩","숙이기")}
      {control("use",me?.item==="shield"?"방패":me?.item==="boost"?"부스터":"아이템",me?.item?"사용하기":"비어 있음")}
    </div>}
  </div>;
}
