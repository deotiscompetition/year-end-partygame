import assert from "node:assert/strict";
import test from "node:test";
import { newRun } from "../src/game/engine.ts";
import { trailCues } from "../src/components/trailCues.ts";
import {
  TRAIL_GAP, TRAIL_LENGTH, TRAIL_POSE_MS, advanceTrail, newTrail, syncTrail, trailAction,
  trailFrame, trailObstacle, trailRow,
} from "../src/game/trail.ts";

const start = 1_800_001_234_567;
const players = Array.from({length: 30}, (_, i) => ({id: "p" + i, nickname: "선수" + i}));
function race(count = 1, seed = 41, now = start) {
  const state = newTrail(now, seed);
  syncTrail(state, players.slice(0, count));
  return state;
}
const tick = (s, ms, runs = {}) => advanceTrail(s, start + ms, runs);
const act = (s, action, ms, id = "p0") => trailAction(s, id, action, start + ms);
const first = s => trailFrame(s).players[0];

test("효과는 현재 주자의 상태가 바뀔 때 한 번만 재생한다", () => {
  const a=first(race());
  const b={...a,pose:"jump",item:"boost"};
  assert.deepEqual(trailCues(undefined,b),[]);
  assert.deepEqual(trailCues(a,b),["jump","pickup"]);
  assert.deepEqual(trailCues(b,{...b}),[]);
  assert.deepEqual(trailCues(b,{...a,boostMs:1800}),["land","boost"]);
  assert.deepEqual(trailCues(b,{...a,id:"other"}),[]);
  const goal={...a,distance:300,finishMs:31000};
  assert.deepEqual(trailCues(b,goal),["finish"]);
  assert.deepEqual(trailCues(goal,goal),[]);
});

test("방패 만료, 실제 방어, 감속 효과를 구분한다",()=>{
  for(const duration of [250,700]){
    const s=approach(3);
    s.runners.p0.shieldUntil=start+duration;
    const initial=first(s);
    tick(s,500);
    assert.deepEqual(trailCues(initial,first(s)),[duration===250?"hit":"block"]);
    assert.deepEqual(trailCues(initial,{...initial,shieldMs:0,distance:61}),[]);
  }
});
const motion = s => {
  const {pose, poseMs, cooldownMs} = first(s);
  return [pose, poseMs, cooldownMs];
};

// 지정 시각에 해당 행을 통과하도록 초기 거리를 역산한다.
function approach(row, ms = 400, now = start) {
  const s = race(1, 41, now);
  const {block} = trailRow(s.seed, row);
  const t = ms / 1000;
  Object.assign(s.runners.p0, {x:block, lane:block, distance:row * TRAIL_GAP - (8 - 1.25 * t) * t, speed:8});
  return s;
}

test("14행의 점프·슬라이딩·고정 장벽 순환과 동작별 충돌", () => {
  for (let row = 1; row <= 14; row++) {
    const obstacle = ["jump", "slide", "block"][(row - 1) % 3];
    assert.equal(trailObstacle(row), obstacle);
    for (const action of ["jump", "slide", null]) {
      const s = approach(row);
      if (action) act(s, action, 0);
      tick(s, 500);
      assert.equal(first(s).slowMs, action === obstacle ? 0 : 1100);
    }
  }
});

test("동작 850ms와 공용 재사용 1100ms 경계, 연타·역순 입력 금지", () => {
  assert.equal(TRAIL_POSE_MS, 850);
  const s = race();
  assert.deepEqual(motion(s), [null, 0, 0]);
  act(s, "jump", 0);
  assert.deepEqual(motion(s), ["jump", 850, 1100]);
  act(s, "slide", 849);
  assert.deepEqual(motion(s), ["jump", 1, 251]);
  act(s, "jump", 850);
  assert.deepEqual(motion(s), [null, 0, 250]);
  act(s, "slide", 1099);
  assert.deepEqual(motion(s), [null, 0, 1]);
  act(s, "slide", 1100);
  act(s, "jump", 900);
  assert.deepEqual(motion(s), ["slide", 850, 1100]);
});

for (const now of [0, start]) {
  test(`시작 ${now}ms, 849ms 성공·850ms 실패, 긴 틱과 짧은 틱 동일`, () => {
    for (const ms of [849, 850, 851]) {
      for (const interval of [10, 33, 100, 1000]) {
        const s = approach(2, ms, now);
        trailAction(s, "p0", "slide", now);
        for (let t = interval; t < 1000; t += interval) advanceTrail(s, now + t, {});
        advanceTrail(s, now + 1000, {});
        assert.equal(first(s).slowMs, ms < 850 ? 0 : ms + 200);
        assert.deepEqual(motion(s), [null, 0, 100]);
      }
    }
  });
}

test("이미 통과한 장애물에는 동작을 소급 적용하지 않음", () => {
  const late = approach(1);
  act(late, "jump", 401);
  assert.ok(first(late).slowMs > 0);
});

test("회피 성공 시 방패 유지, 실패·고정 장벽은 방패 소진, 다른 차선은 정상 통과", () => {
  for (const row of [1, 2, 3]) {
    const s = approach(row);
    s.runners.p0.item = "shield";
    act(s, "use", 0);
    act(s, "jump", 0);
    tick(s, 500);
    assert.equal(first(s).slowMs, 0);
    assert.equal(first(s).shieldMs, row === 1 ? 3500 : 0);
  }
  const s = approach(3);
  act(s, s.runners.p0.x === 1 ? "left" : "right", 0);
  tick(s, 500);
  assert.equal(first(s).slowMs, 0);
  const pickup = approach(1);
  const row = trailRow(pickup.seed, 1);
  Object.assign(pickup.runners.p0, {lane:row.pickup, x:row.pickup});
  act(pickup, "slide", 0);
  tick(pickup, 500);
  assert.equal(first(pickup).item, row.item);
  assert.equal(first(pickup).slowMs, 0);
});

test("저장·재접속 후 남은 동작과 재사용 시간 유지, 오프라인 중 입력 무시", () => {
  let s = race();
  act(s, "slide", 100);
  tick(s, 200);
  syncTrail(s, []);
  tick(s, 600);
  s = JSON.parse(JSON.stringify(s));
  syncTrail(s, players.slice(0, 1));
  assert.deepEqual(motion(s), ["slide", 350, 600]);
  syncTrail(s, []);
  tick(s, 1000);
  syncTrail(s, players.slice(0, 1));
  act(s, "jump", 1000);
  assert.deepEqual(motion(s), [null, 0, 200]);
  syncTrail(s, []);
  act(s, "jump", 1200);
  tick(s, 1300);
  syncTrail(s, players.slice(0, 1));
  assert.deepEqual(motion(s), [null, 0, 0]);
});

test("300m 코스 14행의 장애물·아이템·빈 차선과 시드 재현", () => {
  assert.equal(TRAIL_GAP, 20);
  assert.equal(TRAIL_LENGTH, 300);
  const kinds = new Set();
  for (const seed of [0, 41, 0xffffffff]) {
    for (let i = 1; i <= 14; i++) {
      const row = trailRow(seed, i);
      assert.deepEqual(row, trailRow(seed, i));
      assert.ok([-1,0,1].includes(row.block) && [-1,0,1].includes(row.pickup));
      assert.notEqual(row.block, row.pickup);
      kinds.add(row.item);
    }
  }
  assert.deepEqual(kinds, new Set(["boost","shield"]));
});

test("흔들기 중복·연타·역순 제한, 9m/s 상한과 자연 정지", () => {
  const s = race();
  act(s, "shake", 0);
  act(s, "shake", 0);
  act(s, "shake", 60);
  act(s, "shake", 30);
  act(s, "shake", NaN);
  act(s, "shake", 80, "missing");
  assert.ok(first(s).speed < 1.8);
  for (let t = 140; t <= 1400; t += 140) act(s, "shake", t);
  assert.equal(first(s).speed, 9);
  tick(s, 8000);
  assert.equal(first(s).speed, 0);
  const before = first(s);
  tick(s, 9000);
  assert.deepEqual(first(s), before);
});

test("방향 입력당 한 차선, 행을 통과하는 순간의 경계 충돌과 둔화 만료", () => {
  const s = race();
  const {block} = trailRow(s.seed, 1);
  const r = s.runners.p0;
  const direction = block === 1 ? -1 : 1;
  // 110ms 뒤 정확히 20m와 차선 경계에 도달한다.
  Object.assign(r, {lane:block, x:block, speed:8, distance:20 - (8 - 2.5 * 0.11 / 2) * 0.11});
  const action = direction === 1 ? "right" : "left";
  act(s, action, 0);
  act(s, action, 0);
  tick(s, 220);
  assert.equal(first(s).x, block + direction);
  assert.equal(first(s).slowMs, 1090);
  assert.ok(first(s).speed < 4);
  tick(s, 1310);
  assert.equal(first(s).slowMs, 0);
  assert.ok(first(s).speed > 4);
  act(s, action, 1310);
  tick(s, 1600);
  assert.equal(first(s).x, direction);
});

test("개인별 아이템 획득, 기존 보관 유지, 방패 1회와 부스터 2초", () => {
  const s = race(3);
  const row = trailRow(s.seed, 1);
  const {p0, p1, p2} = s.runners;
  p2.item = row.item === "shield" ? "boost" : "shield";
  for (const r of [p0,p1,p2]) Object.assign(r, {x:row.pickup, lane:row.pickup, distance:19.9, speed:6});
  tick(s, 50);
  assert.equal(p0.item, row.item);
  assert.equal(p1.item, row.item);
  assert.notEqual(p2.item, row.item);
  const {block} = trailRow(s.seed, 2);
  Object.assign(p0, {x:block, lane:block, distance:39.9, item:"shield"});
  act(s, "use", 50);
  assert.equal(first(s).shieldMs, 4000);
  tick(s, 100);
  assert.equal(first(s).shieldMs, 0);
  assert.equal(first(s).slowMs, 0);
  assert.equal(first(s).item, null);
  p0.item = "boost";
  act(s, "use", 100);
  assert.ok(first(s).speed > 9);
  act(s, "use", 500);
  assert.equal(first(s).boostMs, 1600);
  tick(s, 2100);
  assert.equal(first(s).boostMs, 0);
});

test("저장 복원과 재접속, 오프라인 중 입력·거리 증가 금지", () => {
  let s = race();
  const runs = {p0:newRun()};
  act(s, "shake", 0);
  s.runners.p0.item = "shield";
  tick(s, 200, runs);
  const distance = runs.p0.value;
  syncTrail(s, []);
  act(s, "use", 500);
  tick(s, 2500, runs);
  assert.equal(trailFrame(s).players.length, 0);
  s = JSON.parse(JSON.stringify(s));
  syncTrail(s, players.slice(0, 2));
  assert.equal(first(s).distance, distance);
  assert.equal(first(s).item, "shield");
  assert.equal(trailFrame(s).players[1].distance, 0);
  act(s, "shake", 2500);
  tick(s, 2800, runs);
  assert.ok(runs.p0.value > distance);
});

test("한 틱 내 결승 통과 시각으로 순위 결정, 미완주 거리와 완주 기록 고정", () => {
  const s = race(3);
  const runs = {p0:newRun(),p1:newRun(),p2:newRun()};
  Object.assign(s.runners.p0, {speed:8, distance:299.4});
  Object.assign(s.runners.p1, {speed:8, distance:299.8});
  act(s, "jump", 0, "p1");
  s.runners.p2.distance = 278.75;
  tick(s, 100, runs);
  assert.deepEqual(trailFrame(s).players.map(p=>p.id), ["p1","p0","p2"]);
  assert.equal(runs.p1.finishedAt, 25);
  assert.equal(runs.p0.finishedAt, 76);
  assert.equal(runs.p1.value, 300);
  assert.deepEqual(motion(s), [null, 0, 0]);
  assert.equal(runs.p2.finishedAt, null);
  assert.equal(runs.p2.value, 278.75);
  const before = first(s);
  act(s, "shake", 500, "p1");
  act(s, "slide", 1200, "p1");
  tick(s, 1000, runs);
  assert.deepEqual(first(s), before);
});

test("30명 전원 완주, 20ms·200ms 틱 및 점수 대조", () => {
  function run(interval) {
    const s = race(30);
    const runs = Object.fromEntries(players.map(p=>[p.id,newRun()]));
    for (let ms = 0; ms <= 60000; ms += interval) {
      tick(s, ms, runs);
      if (ms % 200 === 0) {
        for (const [i,p] of players.entries()) {
          if (ms >= i * 200) act(s, "shake", ms, p.id);
        }
      }
    }
    const list = trailFrame(s).players;
    assert.equal(list.length, 30);
    list.forEach((p,i)=>{
      assert.equal(p.id, players[i].id);
      assert.equal(p.distance, 300);
      assert.equal(p.speed, 0);
      assert.ok(runs[p.id].played && p.finishMs > 33000);
      assert.equal(runs[p.id].finishedAt, p.finishMs);
      assert.equal(runs[p.id].value, p.distance);
    });
    return list;
  }
  assert.deepEqual(run(20), run(200));
});
