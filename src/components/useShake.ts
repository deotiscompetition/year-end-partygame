import { useEffect } from "react";

// 한 번의 흔들림이 여러 이벤트로 전달돼도 가속도가 다시 낮아진 뒤에만 재입력한다.
export function useShake(enabled:boolean, shake:()=>void) {
  useEffect(()=>{
    if (!enabled) return;
    let armed=true;
    function sense(event:DeviceMotionEvent) {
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
  },[shake,enabled]);
}