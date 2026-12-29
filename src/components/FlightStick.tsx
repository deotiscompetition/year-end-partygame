import {useEffect,useRef} from "react";
import css from "./DriveArena.module.css";

const axes:Record<string,[number,number]>={
  ArrowLeft:[-1,0],KeyA:[-1,0],ArrowRight:[1,0],KeyD:[1,0],
  ArrowUp:[0,1],KeyW:[0,1],ArrowDown:[0,-1],KeyS:[0,-1],
};

export function FlightStick({move}:{move:(x:number,y:number)=>void}){
  const base=useRef<HTMLDivElement>(null);
  useEffect(()=>{
    const pad=base.current!;
    const held=new Set<string>();
    let pointer:number|null=null,x=0,y=0,timer=0,last=-Infinity;
    function send(){
      last=performance.now();
      move(x,y);
    }
    function update(a:number,b:number){
      const length=Math.hypot(a,b);
      const scale=length<=.08?0:(Math.min(length,1)-.08)/(.92*length);
      const active=x!==0||y!==0;
      x=a*scale;y=b*scale;
      pad.style.setProperty("--dx",x*78+"%");
      pad.style.setProperty("--dy",-y*78+"%");
      if(!x&&!y){
        window.clearInterval(timer);timer=0;
        if(active)send();
      }else{
        if(!active||performance.now()-last>=40)send();
        if(!timer)timer=window.setInterval(send,100);
      }
    }
    function reset(){
      held.clear();pointer=null;update(0,0);
    }
    function drag(e:PointerEvent){
      if(pointer!==e.pointerId)return;
      const r=pad.getBoundingClientRect(),radius=r.width*.36;
      update((e.clientX-r.left-r.width/2)/radius,(r.top+r.height/2-e.clientY)/radius);
    }
    function start(e:PointerEvent){
      if(pointer!==null||e.button!==0)return;
      held.clear();pointer=e.pointerId;pad.setPointerCapture(pointer);drag(e);
    }
    function release(e:PointerEvent){if(pointer===e.pointerId)reset();}
    function key(e:KeyboardEvent){
      if(!axes[e.code]||pointer!==null)return;
      if(e.type==="keydown"){
        if(e.altKey||e.ctrlKey||e.metaKey||(e.target instanceof HTMLElement&&e.target.matches("input,textarea,[contenteditable]")))return;
        e.preventDefault();
        if(e.repeat)return;
        held.add(e.code);
      }else held.delete(e.code);
      let a=0,b=0;
      for(const k of held){a+=axes[k][0];b+=axes[k][1];}
      update(a,b);
    }
    const controller=new AbortController();
    const options={signal:controller.signal};
    pad.addEventListener("pointerdown",start,options);
    pad.addEventListener("pointermove",drag,options);
    for(const event of ["pointercancel","pointerup","lostpointercapture"] as const)
      pad.addEventListener(event,release,options);
    window.addEventListener("keydown",key,options);
    window.addEventListener("keyup",key,options);
    window.addEventListener("blur",reset,options);
    document.addEventListener("visibilitychange",reset,options);
    return ()=>{controller.abort();reset();};
  },[move]);
  return <div ref={base} role="group" aria-label="비행 조이스틱" className={css.stick}>
    <span aria-hidden>✦</span>
  </div>;
}
