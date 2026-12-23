import {useEffect,useRef,useState} from "react";
import type {TrailFrame} from "@/game/trail";
import {trailCues,type Athlete} from "./trailCues";
import {createTrailAudio} from "./trailAudio";

export function useTrailSound(frame?:TrailFrame,playerId?:string){
  const sound=useRef<ReturnType<typeof createTrailAudio>|null>(null);
  const previous=useRef<Athlete|undefined>(undefined);
  const [state,setState]=useState<"off"|"on"|"failed">("off");
  const request=useRef(0);
  useEffect(()=>()=>{request.current++;sound.current?.dispose();sound.current=null;},[]);
  useEffect(()=>{
    const prev=previous.current;
    const runners=frame?.players;
    const focus=playerId?runners?.find(p=>p.id===playerId):runners?.find(p=>p.finishMs===null)??runners?.[0];
    previous.current=focus;
    if(!focus||!prev||state!=="on"||document.hidden)return;
    // 전광판은 골인 직후 다음 주자로 카메라가 넘어간다.
    const current=prev.id===focus.id?focus:runners?.find(p=>p.id===prev.id);
    if(current)for(const cue of trailCues(prev,current)){
      if(cue==="finish"&&!playerId&&current.id!==runners?.[0]?.id)continue;
      sound.current?.play(cue);
    }
  },[frame,playerId,state]);
  async function setEnabled(value:boolean){
    const id=++request.current;
    if(!value){sound.current?.mute();setState("off");return;}
    const audio=sound.current??=createTrailAudio();
    const ok=await audio.enable();
    if(request.current!==id)return;
    setState(ok?"on":"failed");
    if(ok&&playerId)audio.play("ready");
  }
  return {state,setEnabled};
}
