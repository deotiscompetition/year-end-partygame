import {useEffect,useState} from "react";

type OrientationApi=typeof DeviceOrientationEvent & {requestPermission?:()=>Promise<string>};

export function useTrailTilt(active:boolean,move:(direction:"left"|"right")=>void){
  const [state,setState]=useState<"off"|"waiting"|"on"|"failed">("off");
  const enabled=state==="on"||state==="waiting";
  async function toggle(){
    if(enabled){setState("off");return;}
    const api=window.DeviceOrientationEvent as OrientationApi|undefined;
    try{
      if(!api || (api.requestPermission && await api.requestPermission()!=="granted")){
        setState("failed");return;
      }
      setState("waiting");
    }catch{setState("failed");}
  }
  useEffect(()=>{
    if(!active||!enabled)return;
    let baseline:number|undefined,rotation:number|undefined;
    let armed=true,sign=0,since=0;
    const timer=window.setTimeout(()=>setState("failed"),3000);
    function orient(e:DeviceOrientationEvent){
      if(e.gamma==null||e.beta==null||!Number.isFinite(e.gamma)||!Number.isFinite(e.beta))return;
      const angle=window.screen.orientation?.angle??window.orientation??0;
      const rad=Math.PI/180;
      // 화면의 오른쪽 축에 투영한 중력 성분. 가로 화면에서도 같은 방향으로 작동한다.
      const roll=Math.sin(e.gamma*rad)*Math.cos(e.beta*rad)*Math.cos(angle*rad)
        +Math.sin(e.beta*rad)*Math.sin(angle*rad);
      if(baseline===undefined||rotation!==angle){
        clearTimeout(timer);baseline=roll;rotation=angle;armed=true;sign=0;
        setState("on");return;
      }
      const delta=roll-baseline;
      if(Math.abs(delta)<.09)armed=true;
      if(!armed||Math.abs(delta)<.2){sign=0;return;}
      if(Math.sign(delta)!==sign){sign=Math.sign(delta);since=e.timeStamp;return;}
      if(e.timeStamp-since<100)return;
      armed=false;
      move(sign>0?"right":"left");
    }
    window.addEventListener("deviceorientation",orient);
    return ()=>{clearTimeout(timer);window.removeEventListener("deviceorientation",orient);};
  },[enabled,active,move]);
  return {toggle,enabled,label:state==="failed"?"센서 없음 · 재시도":state==="waiting"?"수평으로 잡기":enabled?"기울이기 켜짐":"기울이기 켜기"};
}
