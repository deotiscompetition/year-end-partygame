import assert from "node:assert/strict";
import test from "node:test";
import { encodeArena, decodeArena } from "../src/game/arenaWire.ts";
import { newTag, syncTagPlayers, steerTag, advanceTag, tagFrame, dashTag, useTagItem as activateItem } from "../src/game/tag.ts";
import { newWater, syncWaterPlayers, steerWater, advanceWater, waterFrame, dropWater, blockWater } from "../src/game/water.ts";
import { syncDrive, advanceDrive, driveFrame, turn } from "../src/game/drive.ts";
import { newSurvival, syncSurvival, steerSurvival, advanceSurvival, survivalFrame } from "../src/game/survival.ts";
import { newRun } from "../src/game/engine.ts";
import { newTrail, syncTrail, trailAction, advanceTrail, trailFrame } from "../src/game/trail.ts";
import { newRelay, syncRelay, shakeRelay, advanceRelay, relayFrame } from "../src/game/relay.ts";
import { newBlaster, syncBlaster, steerBlaster, advanceBlaster, blasterFrame } from "../src/game/blaster.ts";

const players = Array.from({length:30},(_,i)=>({id:"p"+i,nickname:"참가자"+i}));
const games = [
  ["trail", newTrail(0,42), syncTrail, (s,id)=>trailAction(s,id,"shake",s.time), advanceTrail, trailFrame],
  ["relay", newRelay(0), syncRelay, (s,id)=>{
    const phase = s.time%6000;
    if (phase===2960 || phase===4000 || phase===4480 || (phase<2000 && phase%240===0)) shakeRelay(s,id,s.time,s.time);
  }, advanceRelay, relayFrame],
  ["tag", newTag(0), syncTagPlayers, steerTag, advanceTag, tagFrame],
  ["water", newWater(0,42,30), syncWaterPlayers, steerWater, advanceWater, waterFrame],
  ["flight", { time:0,road:42,drivers:{},flight:true }, syncDrive, turn, advanceDrive, driveFrame],
  ["drive", { time:0,road:42,drivers:{} }, syncDrive, turn, advanceDrive, driveFrame],
  ...["wall","lava","zombie"].map(k=>[k,newSurvival(k,0,42,30),syncSurvival,steerSurvival,advanceSurvival,survivalFrame])
];
for (const [name,initial,sync,move,advance,frame] of [
  ...games, ["blaster",newBlaster(0,1),syncBlaster,steerBlaster,advanceBlaster,blasterFrame],
]) {
  const fresh = structuredClone(initial);
  test(name+" 1인 시작·중도 합류·이탈·복귀 시 실제 접속자만 전송",()=>{
    const state=structuredClone(fresh);
    const runs={p0:newRun(),p1:newRun()};
    const [a,b]=players;
    for(const roster of [[a],[a,b],[b],[],[a]]){
      sync(state,roster,42);
      for(const p of roster) move(state,p.id,1,0);
      advance(state,state.time+150,runs);
      const current=frame(state);
      const decoded=decodeArena(JSON.parse(encodeArena(current,123))).frame;
      assert.deepEqual(decoded.players.map(p=>p.id).sort(),roster.map(p=>p.id));
    }
  });
}
for (const [name,state,sync,move,advance,frame] of games) {
  test(name+" 30명 60초 전체 프레임 복원",()=>{
    const runs = Object.fromEntries(players.map(p=>[p.id,newRun()]));
    sync(state,players,42);
    let before=0,after=0;
    for (let tick=1;tick<=750;tick++) {
      for(const [i,{id}] of players.entries()){
        const angle = (i*7+Math.floor(tick/14))*Math.PI/4;
        move(state,id,Math.cos(angle),Math.sin(angle));
        if(name==="tag" && tick%17===0){dashTag(state,id);activateItem(state,id);}
        if(name==="water"){
          if(tick%10===0) dropWater(state,id);
          blockWater(state,id,(tick+i)%24<5);
        }
      }
      advance(state,tick*80,runs);
      const current=frame(state);
      const legacy=JSON.stringify({t:"tag",startedAt:123,frame:current});
      const wire=encodeArena(current,123);
      assert.deepEqual(decodeArena(JSON.parse(wire)),JSON.parse(legacy));
      before+=Buffer.byteLength(legacy);
      after+=Buffer.byteLength(wire);
    }
    console.log(name,before,after,((1-after/before)*100).toFixed(1)+"% 감소");
    assert.ok(after<before);
  });
}
test("빈 배열, 선택 필드, 서로 다른 키 순서, 이모지와 따옴표",()=>{
  const frame={players:[{name:'"🌟',x:0},{x:2,name:"나"},{name:"다"}],walls:[],items:[1,2,3]};
  assert.deepEqual(decodeArena(JSON.parse(encodeArena(frame,1))).frame,frame);
});

test("50명 중 마지막 행만 키 순서·개수·선택 값이 다르면 원본 배열 유지",()=>{
  for (const last of [{x:1,id:"p49"}, {id:"p49"}, {id:"p49",x:undefined}, null]) {
    const rows=Array.from({length:49},(_,i)=>({id:"p"+i,x:i}));
    rows.push(last);
    const packet=JSON.parse(encodeArena({players:rows},123));
    assert.ok(Array.isArray(packet.frame.players));
    assert.deepEqual(decodeArena(packet).frame.players,JSON.parse(JSON.stringify(rows)));
  }
});
