"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Camera, Cherry, Crosshair, Flag, Shovel, Wrench } from "lucide-react";
import type { FieldFrame } from "@/game/fieldArena";
import { fieldColor } from "@/game/fieldStyle";
import type { ClientMessage, TagLooks } from "@/game/protocol";
import { fieldWorld } from "./FieldWorld";
import css from "./FieldGame.module.css";

type Props = {
  frame:FieldFrame; looks:TagLooks; playerId?:string; startedAt?:number|null; left?:number;
  teamName?:string;
  send?:(m:ClientMessage)=>boolean;
};
const modes = {
  paint: { title:"페인트 칠하기", action:"분사", Icon:Crosshair, hint:"벽과 바닥을 내 색으로 칠하세요" },
  territory: { title:"땅따먹기", action:"깃발", Icon:Flag, hint:"빈 땅에서 깃발을 꽂아 포위하세요" },
  garden: { title:"잡초 뽑기 & 심기", action:"가꾸기", Icon:Shovel, hint:"잡초를 뽑고 빈 흙에 꽃을 심으세요" },
  fruit: { title:"과일 잇기", action:"수확", Icon:Cherry, hint:"같은 과일을 이어서 수확하세요" },
  pipes: { title:"물길 잇기", action:"회전", Icon:Wrench, hint:"세로 관을 찾아 가로로 돌리세요" },
};
const clamp = (x:number,min:number,max:number) => Math.max(min,Math.min(max,x));

export function FieldGame(props:Props) {
  const {frame, playerId, left, startedAt, send} = props;
  const current=useRef(props);
  useEffect(()=>{ current.current=props; },[props]);
  const root=useRef<HTMLDivElement>(null);
  const view=useRef<HTMLCanvasElement>(null);
  const radar=useRef<HTMLCanvasElement>(null);
  const [chase,setChase]=useState(false);
  // 관전 지점은 이 전광판에만 적용한다. 선수에게 조작이나 추가 카메라 데이터를 요청하지 않는다.
  const [director,setDirector]=useState<"auto"|"overview"|"leader">("auto");
  const [pinned,setPinned]=useState<string>();
  const [closeup,setCloseup]=useState(false);
  const selected=pinned && frame.players.find(p=>p.id===pinned);
  if(pinned && !selected)setPinned(undefined);
  const follow=!playerId && (selected || (director==="leader" || (director==="auto" && closeup) ? frame.players[0] : undefined));
  useEffect(()=>{
    if(playerId || director!=="auto" || pinned || matchMedia("(prefers-reduced-motion: reduce)").matches)return;
    const timer=setTimeout(()=>setCloseup(!closeup),closeup?8000:5000);
    return ()=>clearTimeout(timer);
  },[playerId,director,pinned,closeup]);
  const [broken,setBroken]=useState(false);
  const [attempt,retry]=useState(0);
  const kind=frame.field, size=frame.size;
  const mode=modes[kind];
  const me=frame.players.find(p=>p.id===playerId);
  const rank=me && 1+frame.players.filter(p=>p.score>me.score).length;
  const side=me?.side ?? 0;
  const ready=!!me || !playerId;

  useEffect(()=>{
    const host=root.current, canvas=view.current;
    if(!host || !canvas || !ready)return;
    const initial=current.current.frame;
    const self=initial.players.find(p=>p.id===playerId);
    const input={angle:self?.angle??0,pitch:self?.pitch??-.37,active:false,moving:false,chase:false};
    const stick=host.querySelector<HTMLDivElement>("[data-stick]");
    const knob=stick?.firstElementChild as HTMLElement|null;
    const trigger=host.querySelector<HTMLButtonElement>("[data-tool]");
    const label=host.querySelector<HTMLElement>("[data-label]");
    const hint=host.querySelector<HTMLElement>("[data-hint]");
    const abort=new AbortController();
    const options={signal:abort.signal};
    const keys=new Set<string>();
    const pointers=new Map<number,{x:number;y:number}>();
    let pan=-1,fire=-1,move=-1,u=0,v=0,stamp=0,changed=false;
    let world:ReturnType<typeof fieldWorld>|undefined;
    let raf=0;
    const wrap=(a:number)=>Math.atan2(Math.sin(a),Math.cos(a));
    function transmit(force=false) {
      if(!send || !startedAt || !playerId)return;
      let dx=u+Number(keys.has("KeyD"))-Number(keys.has("KeyA"));
      let dy=v+Number(keys.has("KeyS"))-Number(keys.has("KeyW"));
      const n=Math.max(1,Math.hypot(dx,dy));
      dx/=n; dy/=n;
      const c=Math.cos(input.angle),s=Math.sin(input.angle);
      const held=fire!==-1||keys.has("Space");
      const moving=!!(dx||dy);
      const edge=held!==input.active || moving!==input.moving;
      input.active=held;input.moving=moving;
      if(trigger)trigger.dataset.held=String(held);
      if(!edge && !force && !moving && !held && !changed)return;
      if(!force && !edge && performance.now()-stamp<56)return;
      stamp=performance.now();changed=false;
      send({t:"fieldMove",startedAt,angle:input.angle,pitch:input.pitch,active:held,
        x:clamp(dx*c-dy*s,-1,1),y:clamp(dx*s+dy*c,-1,1)});
    }
    function reset(){
      pan=fire=move=-1;u=v=0;keys.clear();pointers.clear();
      if(knob)knob.style.transform="";
      transmit(true);
    }
    function drag(e:PointerEvent) {
      if(e.pointerId===move && stick && knob){
        const r=stick.getBoundingClientRect();
        const x=e.clientX-r.left-r.width/2,y=e.clientY-r.top-r.height/2;
        const distance=Math.hypot(x,y);
        const radius=r.width*.34;
        const n=Math.max(radius,distance);
        u=distance>4?x/n:0; v=distance>4?y/n:0;
        knob.style.transform="translate("+u*radius+"px,"+v*radius+"px)";
        changed=true;transmit();
      }
      if(e.pointerId===pan || e.pointerId===fire){
        const last=pointers.get(e.pointerId);
        if(!last)return;
        const factor=Math.min(.009,3.6/Math.min(820,Math.max(355,canvas!.clientWidth)));
        input.angle=wrap(input.angle+(e.clientX-last.x)*factor);
        input.pitch=clamp(input.pitch-(e.clientY-last.y)*factor*.77,-1.48,1.04);
        last.x=e.clientX;last.y=e.clientY;changed=true;transmit();
      }
    }
    function down(e:PointerEvent) {
      if(e.button!==0)return;
      const node=e.currentTarget as HTMLElement;
      if(node===stick){
        if(move!==-1)return;
        move=e.pointerId;
      }else{
        if(node===trigger){ if(fire!==-1)return;fire=e.pointerId; }
        else {if(pan!==-1)return;pan=e.pointerId;}
        pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
      }
      e.preventDefault(); node.setPointerCapture(e.pointerId);drag(e);transmit();
    }
    function release(e:PointerEvent) {
      pointers.delete(e.pointerId);
      if(e.pointerId===move){
        move=-1;u=v=0;if(knob)knob.style.transform="";
      }else if(e.pointerId===fire)fire=-1;
      else if(e.pointerId===pan)pan=-1;
      else return;
      transmit(true);
    }
    function keyboard(e:KeyboardEvent) {
      if(e.ctrlKey||e.altKey||e.metaKey)return;
      if(e.code==="KeyV" && e.type==="keydown" && !e.repeat) setChase(old=>!old);
      if(!["KeyW","KeyA","KeyS","KeyD","ArrowLeft","ArrowRight","ArrowUp","ArrowDown","Space"].includes(e.code))return;
      e.preventDefault();
      if(e.repeat)return;
      if(e.type==="keydown")keys.add(e.code);else keys.delete(e.code);
      changed=true;transmit();
    }
    if(playerId){
      for(const node of [canvas as HTMLElement,stick,trigger]){
        if(!node)continue;
        node.addEventListener("pointerdown",down,options);
        node.addEventListener("pointermove",drag,options);
        for(const name of ["pointerup","pointercancel","lostpointercapture"] as const)node.addEventListener(name,release,options);
      }
      window.addEventListener("keydown",keyboard,options);window.addEventListener("keyup",keyboard,options);
      window.addEventListener("blur",reset,options);
      document.addEventListener("visibilitychange",reset,options);
      trigger?.addEventListener("click",e=>{if(e.detail===0){keys.add("Space");transmit();keys.delete("Space");transmit();}},options);
    }
    const beat=playerId?window.setInterval(()=>transmit(),72):undefined;
    let last=0, priorAction=self?.actionAt??0, priorScore=self?.score??0, feedbackUntil=0;
    let feedback="";
    function fail(){cancelAnimationFrame(raf);reset();setBroken(true);}
    function draw(time:number) {
      if(!world || !host)return;
      const dt=Math.min(.07,(time-last)*.001);last=time;
      const panX=Number(keys.has("ArrowRight"))-Number(keys.has("ArrowLeft"));
      const panY=Number(keys.has("ArrowUp"))-Number(keys.has("ArrowDown"));
      if(panX||panY){
        input.angle=wrap(input.angle+dt*panX*2.65);
        input.pitch=clamp(input.pitch+dt*panY*1.8,-1.48,1.04);changed=true;transmit();
      }
      const {frame:f,looks}=current.current;
      input.chase=host.dataset.camera==="chase";
      const target=world.draw(f,looks,input,time,host.dataset.follow)??-1;
      if(label && hint){
        const valid=target>=0;
        host.dataset.target=String(valid);
        const action=kind==="garden" && valid ? f.cells[target]===1?"뽑기":"심기" : mode.action;
        if(label.textContent!==action)label.textContent=action;
        const actor=f.players.find(p=>p.id===playerId);
        if(actor && (actor.score!==priorScore || actor.actionAt!==priorAction)) {
          const diff=actor.score-priorScore;
          if(diff || kind==="pipes") {
            feedback=diff ? (diff>0?"+":"")+diff+"점" : "회전 완료 · 샘 쪽을 연결하면 득점해요";
            feedbackUntil=time+(diff?580:1350);
          }
          priorScore=actor.score;priorAction=actor.actionAt;
        }
        const text=time<feedbackUntil ? feedback : valid ? mode.hint : ({paint:"벽이나 바닥을 조준하세요",territory:"빈 땅으로 이동하세요",
          garden:"새 밭으로 이동하세요",fruit:"과일 가까이 이동하세요",pipes:"세로 관 가까이 이동하세요"})[kind];
        if(hint.textContent!==text)hint.textContent=text;
      }
      raf=requestAnimationFrame(draw);
    }
    canvas.addEventListener("webglcontextlost",e=>{e.preventDefault();fail();},options);
    try {
      world=fieldWorld(canvas,radar.current,initial,playerId);
      raf=requestAnimationFrame(draw);
    } catch(error) { console.error("3D 경기장 초기화 실패",error);queueMicrotask(fail); }
    return ()=>{
      abort.abort();clearInterval(beat);cancelAnimationFrame(raf);reset();world?.dispose();
    };
  },[kind,size,playerId,send,startedAt,attempt,ready,mode]);

  return <div className={css.host} ref={root} data-field={kind} data-camera={playerId?chase?"chase":"fps":follow?"follow":"overview"} data-follow={follow?follow.id:undefined}
      style={{"--team":fieldColor(side)} as CSSProperties}>
    <canvas className={css.world} ref={view} aria-label={mode.title+" 3D 경기장"} />
    {!ready && <p className={css.wait}>경기장에 들어가고 있어요…</p>}
    {playerId ? <>
      <div className={css.stats}>
        <b>{rank??"–"}위 <small>/ {frame.players.length}</small></b>
        <strong key={me?.score}>{me?.score??0}점</strong>
        {!!me && kind==="fruit" && me.combo>1 && <span>×{Math.min(5,me.combo)}</span>}
      </div>
      <b className={css.clock} data-urgent={(left??0)<=5}>{left}초</b>
      {props.teamName && <span className={css.team}>{props.teamName} · 같은 색이 우리 편</span>}
      <canvas ref={radar} className={css.radar} aria-label="내 위치와 경기장 상황" />
      <button type="button" className={css.camera} aria-label="시점 변경" aria-pressed={chase}
        onClick={()=>setChase(v=>!v)}><Camera size={17}/>{chase?"1인칭":"내 캐릭터"}</button>
      {kind==="paint" && <div className={css.sight} data-sight aria-hidden><i/></div>}
      <div className={css.stick} data-stick role="group" aria-label="이동 조이스틱"><div/></div>
      <button type="button" className={css.use} data-tool><mode.Icon strokeWidth={2.6}/><b data-label>{mode.action}</b></button>
      <div className={css.help}><span data-hint>{mode.hint}</span><small>WASD 이동 · 드래그 조준 · Space 사용 · V 시점</small></div>
    </> : <>
      <aside className={css.ranks}>
        <header>실시간 순위 <small>{frame.players.length}명</small></header>
        {frame.players.slice(0,6).map(p=><button type="button" key={p.id} aria-label={p.name+" 시점 고정"}
          aria-pressed={p.id===pinned} data-watching={follow && follow.id===p.id} onClick={()=>setPinned(pinned===p.id?undefined:p.id)}>
          <i style={{background:fieldColor(p.side)}}/>{frame.players.findIndex(a=>a.score===p.score)+1}<span>{p.name}</span><b>{p.score}점</b>
        </button>)}
      </aside>
      <div className={css.director} role="group" aria-label="중계 카메라">
        <Camera size={18}/>
        {(["auto","overview","leader"] as const).map((m,i)=>
          <button type="button" key={m} aria-pressed={!selected&&director===m} onClick={()=>{
            setDirector(m);setPinned(undefined);setCloseup(false);
          }}>{["자동 중계","전체 지도","선두 추적"][i]}</button>)}
      </div>
      {follow && <div className={css.focus}><i style={{background:fieldColor(follow.side)}}/>
        {selected?"선수 고정":"선두 추적"} · {follow.name} · {follow.score}점</div>}
    </>}
    {broken && <div role="alert" className={css.wait}>3D 화면을 열 수 없습니다. WebGL을 지원하는 브라우저를 이용해 주세요.
      <button onClick={()=>{setBroken(false);retry(a=>a+1);}}>다시 연결</button></div>}
  </div>;
}
