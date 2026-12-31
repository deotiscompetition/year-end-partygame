import assert from "node:assert/strict";
import test from "node:test";
import {newBlaster,advanceBlaster,syncBlaster,blasterFrame,aimBlaster,steerBlaster} from "../src/game/blaster.ts";
import {encodeArena,decodeArena} from "../src/game/arenaWire.ts";
import {newRun} from "../src/game/engine.ts";
const roster=Array.from({length:50},(_,i)=>({id:"p"+i,nickname:"선수"+i}));
function match(n=2){
  const s=newBlaster(0,n);
  syncBlaster(s,roster.slice(0,n));
  advanceBlaster(s,1500,{});
  Object.assign(s.actors.p0,{x:2,y:2});
  if(n>1)Object.assign(s.actors.p1,{x:10,y:2});
  return s;
}
test("엄폐물은 이동과 발사를 모두 차단하고 입력 단절 시 멈춘다",()=>{
  const s=match();
  s.actors.p0.y=s.actors.p1.y=6;
  steerBlaster(s,"p0",1,0);
  aimBlaster(s,"p0",0,true);
  advanceBlaster(s,2500,{});
  assert.ok(s.actors.p0.x<3.5);
  assert.equal(s.actors.p1.hp,100);
  assert.equal(s.actors.p0.shot,2);
  const saved=blasterFrame(s);
  advanceBlaster(s,3000,{});
  assert.deepEqual(blasterFrame(s),{...saved,nextScanMs:7000});
});
test("연사 제한, 가장 가까운 상대만 적중, 처치점수와 재등장 보호",()=>{
  const s=match(3),runs={p0:newRun()};
  Object.assign(s.actors.p2,{x:14,y:2});
  for(let i=0;i<10;i++)aimBlaster(s,"p0",0,true);
  assert.equal(s.actors.p1.hp,75);
  for(const t of [1700,1900,2100]){
    advanceBlaster(s,t,runs);aimBlaster(s,"p0",0,true);
  }
  advanceBlaster(s,2100,runs);
  assert.equal(runs.p0.value,1);assert.equal(s.actors.p1.hp,0);assert.equal(s.actors.p2.hp,100);
  aimBlaster(s,"p1",Math.PI,true);assert.equal(s.actors.p1.shot,0);
  advanceBlaster(s,4100,runs);assert.equal(s.actors.p1.hp,100);
  assert.equal(blasterFrame(s).players.find(p=>p.id==="p1").shieldMs,1500);
  aimBlaster(s,"p1",0,true);assert.equal(s.actors.p1.safeUntil,0);
});
test("혼자 이동·사격 연습 후 50인 압축 프레임과 재접속 상태 복원",()=>{
  const s=match(1);
  assert.deepEqual(blasterFrame(s).players.map(p=>p.id),["p0"]);
  steerBlaster(s,"p0",1,0);
  aimBlaster(s,"p0",0,true);
  advanceBlaster(s,6500,{});
  assert.ok(s.actors.p0.x>2 && s.actors.p0.shot>0);
  assert.equal(s.actors.p0.hp,100);
  assert.equal(s.actors.p0.kills,0);
  syncBlaster(s,roster);
  const frame=blasterFrame(s);
  assert.equal(frame.players.length,50);
  const packet=JSON.parse(encodeArena(frame,0));
  assert.equal(packet.frame.players.rows.length,50);
  assert.deepEqual(decodeArena(packet).frame,frame);
  assert.deepEqual(blasterFrame(JSON.parse(JSON.stringify(s))),frame);
  steerBlaster(s,"p0",1,0);
  syncBlaster(s,roster.slice(1));syncBlaster(s,roster);
  assert.equal(s.actors.p0.moveUntil,0);
});

const distance=(p,q)=>Math.hypot(p.x-q.x,p.y-q.y);
const coverDistance=(s,p)=>Math.min(...s.walls.map(w=>Math.hypot(
  Math.max(0,w.x-p.x,p.x-w.x-w.w),Math.max(0,w.y-p.y,p.y-w.y-w.h)
)));

test("중도 입장으로 32에서 84까지 확장해도 기존 벽·좌표 유지, 이탈 시 축소 없음",()=>{
  const s=newBlaster(123,1);
  assert.equal(s.size,32);
  syncBlaster(s,roster.slice(0,1));
  for(const n of [4,9,15,20,21,30]){
    const before=structuredClone(blasterFrame(s));
    syncBlaster(s,roster.slice(0,n));
    assert.ok(s.size>=before.size);
    assert.deepEqual(s.walls.slice(0,before.walls.length),before.walls);
    assert.deepEqual(s.walls,newBlaster(123,n).walls);
    for(const w of s.walls.slice(before.walls.length))assert.ok(w.x>=before.size||w.y>=before.size);
    for(const p of before.players){
      assert.deepEqual(blasterFrame(s).players.find(q=>q.id===p.id),p);
    }
  }
  assert.equal(s.size,84);
  assert.equal(s.walls.length,64);
  assert.equal(blasterFrame(s).players.length,30);
  syncBlaster(s,roster.slice(0,2));
  assert.equal(s.size,84);
  assert.deepEqual(s.walls,newBlaster(0,30).walls);
  const largest=newBlaster(0,50);
  assert.equal(newBlaster(0,40).size,96);
  assert.equal(largest.size,108);
  assert.equal(largest.walls.length,100);
  syncBlaster(s,roster);
  assert.deepEqual(s.walls,largest.walls);
  for(const axis of ["x","y"]){
    const lines=[...new Set(largest.walls.map(w=>w[axis]+(axis==="x"?w.w:w.h)/2))].sort((a,b)=>a-b);
    for(let i=1;i<lines.length;i++){
      const gap=lines[i]-lines[i-1];
      assert.ok(gap>=10&&gap<=12);
    }
  }
});

test("라운드 시작 10초 후부터 2초 스캔, 저장 복원·재접속·맵 확장에도 주기 유지",()=>{
  const start=1800000000789;
  let s=newBlaster(start,2);
  syncBlaster(s,roster.slice(0,2));
  for(const [ms,active,next] of [
    [0,0,10000],[1999,0,8001],[9999,0,1],[10000,2000,10000],[10001,1999,9999],
    [11999,1,8001],[12000,0,8000],[19999,0,1],[20000,2000,10000],[22000,0,8000],[51100,900,8900],
  ]){
    advanceBlaster(s,start+ms,{});
    if(ms===10001){
      syncBlaster(s,[]);
      s=JSON.parse(JSON.stringify(s));
      syncBlaster(s,roster);
    }
    const frame=blasterFrame(s);
    assert.deepEqual([frame.scanMs,frame.nextScanMs],[active,next],String(ms));
    assert.deepEqual(decodeArena(JSON.parse(encodeArena(frame,start))).frame,frame);
  }
});

test("개인별 사망 후 정확히 2초에 복귀하고 틱 사이에서 시작한 보호 시간도 보존",()=>{
  const s=match(3);
  Object.assign(s.actors.p1,{hp:25});
  Object.assign(s.actors.p2,{x:14,y:2,hp:25});
  aimBlaster(s,"p0",0,true);
  aimBlaster(s,"p0",0,false);
  advanceBlaster(s,1737,{});
  aimBlaster(s,"p0",0,true);
  aimBlaster(s,"p0",0,false);
  assert.equal(s.actors.p1.spawnAt,3500);
  assert.equal(s.actors.p2.spawnAt,3737);
  syncBlaster(s,[roster[0],roster[2]]);
  advanceBlaster(s,3499,{});
  syncBlaster(s,roster.slice(0,3));
  assert.equal(blasterFrame(s).players.find(p=>p.id==="p1").respawnMs,1);
  advanceBlaster(s,3500,{});
  assert.equal(s.actors.p1.hp,100);
  assert.equal(s.actors.p2.hp,0);
  advanceBlaster(s,4000,{});
  assert.equal(s.actors.p2.hp,100);
  assert.equal(s.actors.p1.safeUntil,5000);
  assert.equal(s.actors.p2.safeUntil,5237);
  assert.ok(distance(s.actors.p1,s.actors.p2)>8);
});

test("50명 동시 부활 시 자리 예약, 생존자·최근 사망지와 이격 및 엄폐 우선",()=>{
  const s=newBlaster(0,50);
  syncBlaster(s,roster);
  const actors=Object.values(s.actors);
  let previous;
  for(const count of [50,50,30]){
    const before=structuredClone(actors);
    for(const a of actors.slice(0,count)){
      a.hp=0;a.deaths++;a.spawnAt=s.time+2000;
    }
    advanceBlaster(s,s.time+1999,{});
    assert.equal(actors.filter(a=>!a.hp).length,count);
    advanceBlaster(s,s.time+1,{});
    let covered=0;
    for(const [i,a] of actors.entries()){
      assert.ok(coverDistance(s,a)>=.55);
      for(const b of actors)if(a!==b)assert.ok(distance(a,b)>=8);
      if(i>=count){assert.deepEqual(a,before[i]);continue;}
      assert.equal(a.hp,100);
      assert.equal(a.safeUntil,s.time+1500);
      assert.ok(distance(a,before[i])>=8);
      if(previous)assert.ok(distance(a,previous[i])>=8);
      if(coverDistance(s,a)<=2)covered++;
    }
    assert.ok(covered>=count*.6);
    previous=before;
  }
});

test("50명 60초 이동·연사와 프레임 압축 부하",t=>{
  const s=newBlaster(0,50);
  syncBlaster(s,roster);
  const runs=Object.fromEntries(roster.map(p=>[p.id,newRun()]));
  const start=performance.now();
  for(let ms=0;ms<60000;ms+=100){
    for(const [i,p] of roster.entries()){
      const angle=ms*.001+i;
      steerBlaster(s,p.id,Math.cos(angle),Math.sin(angle));
      aimBlaster(s,p.id,angle+.5,true);
    }
    advanceBlaster(s,ms+100,runs);
    const frame=blasterFrame(s);
    const wire=encodeArena(frame,0);
    if(ms%1000===0)assert.deepEqual(decodeArena(JSON.parse(wire)).frame,frame);
  }
  t.diagnostic(`600틱 입력·진행·프레임 생성 및 압축 ${(performance.now()-start).toFixed(1)}ms`);
  for(const a of Object.values(s.actors)){
    assert.ok(a.shot>0&&runs[a.id].played);
    assert.equal(runs[a.id].value,a.kills);
    assert.ok(a.x>=.55&&a.y>=.55&&a.x<=s.size-.55&&a.y<=s.size-.55);
    assert.ok(coverDistance(s,a)>=.55);
  }
});
