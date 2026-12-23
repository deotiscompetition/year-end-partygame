import type {TrailFrame} from "../game/trail";
import type {TrailCue} from "./trailAudio";

export type Athlete=TrailFrame["players"][number];

// 관전 대상 변경이나 재접속 시 이미 지나간 동작을 재생하지 않는다.
export function trailCues(before:Athlete|undefined, current:Athlete):TrailCue[]{
  if(!before||before.id!==current.id||current.distance<before.distance||before.finishMs!==null)return [];
  if(current.finishMs!==null)return ["finish"];
  const cues:TrailCue[]=[];
  if(current.pose!==before.pose){
    if(current.pose)cues.push(current.pose);
    else if(before.pose==="jump")cues.push("land");
  }
  if(current.item&&current.item!==before.item)cues.push("pickup");
  if(current.boostMs>before.boostMs)cues.push("boost");
  if(current.shieldMs>before.shieldMs)cues.push("shield");
  if(current.slowMs>before.slowMs)cues.push("hit");
  else if(current.blockedRow>before.blockedRow)cues.push("block");
  if(Math.floor(before.distance/100)<Math.floor(current.distance/100))cues.push("zone");
  return cues;
}
