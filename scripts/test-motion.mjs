import assert from "node:assert/strict";
import test from "node:test";
import { newRun } from "../src/game/engine.ts";
import { advanceDrive, driveFrame, syncDrive, turn, roadRow } from "../src/game/drive.ts";
import { advanceTag, dashTag, newTag, steerTag, syncTagPlayers, TAG_EDGE, tagFrame, useTagItem as activateItem } from "../src/game/tag.ts";

const players = Array.from({length: 40}, (_,i)=>({id:"p"+i, nickname:"선수"+i}));
const runs = () => Object.fromEntries(players.map(p=>[p.id,newRun()]));

test("동시 출발과 가속·충돌, 이탈·재접속 시 거리 보존", () => {
  const state = {time:0, road:18, drivers:{}};
  const scores = runs();
  syncDrive(state,players);
  const {cone,turbo} = roadRow(state.road,1);
  turn(state,"p0",cone);
  turn(state,"p1",turbo);
  advanceDrive(state,2500,scores);
  assert.equal(driveFrame(state).players.length,40);
  assert.ok(Object.values(scores).every(r=>r.played));
  assert.ok(scores.p1.value>scores.p0.value);
  const old = scores.p0.value;
  syncDrive(state,players.slice(1));
  advanceDrive(state,3500,scores);
  assert.equal(scores.p0.value,old);
  syncDrive(state,players);
  advanceDrive(state,4500,scores);
  assert.ok(scores.p0.value>old);
  assert.deepEqual(driveFrame(state),driveFrame(JSON.parse(JSON.stringify(state))));
});

const zone = p => Math.floor((p.y + 80) / 40) * 4 + Math.floor((p.x + 80) / 40);
const framePlayer = (state, id) => tagFrame(state).players.find(p => p.id === id);
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} != ${b}`);
const saved = state => JSON.parse(JSON.stringify(state));

function match(count = 2) {
  const state = newTag(0);
  syncTagPlayers(state, players.slice(0, count), 1);
  return state;
}

test("160m 맵의 중앙 소수 출발과 30명·500명 구역 분산", () => {
  assert.equal(TAG_EDGE, 80);
  assert.ok(tagFrame(match(8)).players.every(p => Math.hypot(p.x, p.y) < 22));
  for (const n of [30, 500]) {
    const state = newTag(0);
    const online = Array.from({length:n}, (_, i) => ({id:"p"+i, nickname:"참가자"+i}));
    syncTagPlayers(state, online, n - 1);
    const list = tagFrame(state).players;
    assert.equal(list.length, n);
    assert.equal(list.filter(p => p.it).length, 1);
    const zones = Array(16).fill(0);
    for (const p of list) {
      assert.ok(Math.abs(p.x) < 80 && Math.abs(p.y) < 80);
      zones[zone(p)]++;
      const closest = Math.min(...list.filter(q => q !== p).map(q => Math.hypot(q.x - p.x, q.y - p.y)));
      assert.ok(closest >= (n === 30 ? 12 : 5) && closest <= 14);
    }
    assert.ok(zones.every(c => c === Math.floor(n / 16) || c === Math.ceil(n / 16)));
    const scores = Object.fromEntries(online.map(p => [p.id, newRun()]));
    advanceTag(state, 2100, scores);
    assert.ok(Object.values(scores).every(run => run.played));
    assert.equal(scores.p0.value, 2.1);
  }
});

test("술래잡기 대시 거리·재사용 제한, 대각선 정규화와 네 방향 경계", () => {
  const state = match();
  const p = state.actors.p0;
  const start = p.x;
  steerTag(state, "p0", 1, 0);
  dashTag(state, "p0");
  advanceTag(state, 600, {});
  near(p.x - start, 7.2 * 1.9 * 0.6);
  dashTag(state, "p0");
  assert.equal(framePlayer(state, "p0").dashMs, 3900);
  advanceTag(state, 4500, {});
  near(p.x - start, 7.2 * (4.5 + 0.65 * 0.9));
  dashTag(state, "p0");
  assert.equal(p.dashReady, 9000);
  steerTag(state, "p0", 1, -1);
  const {x,y} = p;
  advanceTag(state, 4700, {});
  near(Math.hypot(p.x - x, p.y - y), 7.2 * 1.9 * 0.2);
  for (const sign of [1, -1]) {
    p.x = p.y = 79.9 * sign;
    steerTag(state, "p0", sign, sign);
    advanceTag(state, state.time + 100, {});
    assert.equal(p.x, TAG_EDGE * sign);
    assert.equal(p.y, TAG_EDGE * sign);
  }
});

test("최초 지정과 접촉 교체 때마다 술래의 이동·잡기·대시·사용을 2초 제한", () => {
  const state = match();
  const {p0, p1} = state.actors;
  p0.x = p1.x;
  for (const actor of [p1, p0]) {
    const x = actor.x;
    assert.equal(framePlayer(state, actor.id).freezeMs, 2000);
    actor.item = "speed";
    steerTag(state, actor.id, 1, 0);
    dashTag(state, actor.id);
    activateItem(state, actor.id);
    advanceTag(state, state.time + 1999, {});
    assert.equal(actor.x, x);
    assert.equal(state.it, actor.id);
    assert.equal(actor.item, "speed");
    assert.equal(framePlayer(state, actor.id).dashMs, 0);
    steerTag(state, actor.id, 0, 0);
    advanceTag(state, state.time + 1, {});
    assert.notEqual(state.it, actor.id);
  }
});

test("중도 입장 및 술래 재접속 후 위치·점수·보관·대시·남은 정지 시간 유지", () => {
  let state = match();
  steerTag(state, "p0", 0, 1);
  dashTag(state, "p0");
  state.actors.p1.item = "wall";
  advanceTag(state, 500, {});
  const before = framePlayer(state, "p0");
  syncTagPlayers(state, players.slice(0, 30), 1);
  assert.deepEqual(framePlayer(state, "p0"), before);
  syncTagPlayers(state, players.slice(2, 30), 1);
  advanceTag(state, 1200, {});
  state = saved(state);
  syncTagPlayers(state, players.slice(0, 30), 2);
  assert.deepEqual(framePlayer(state, "p0"), {...before, dashMs:3300});
  assert.equal(state.it, "p1");
  assert.equal(framePlayer(state, "p1").freezeMs, 800);
  activateItem(state, "p1");
  assert.equal(state.actors.p1.item, "wall");
  advanceTag(state, 2000, {});
  activateItem(state, "p1");
  assert.equal(state.walls.length, 1);
  dashTag(state, "p1");
  steerTag(state, "p1", 1, 0);
  const x = state.actors.p1.x;
  advanceTag(state, 2100, {});
  near(state.actors.p1.x - x, 10.5 * 1.9 * 0.1);
});

test("혼자 이동·아이템 연습 후 실제 참가자 입장 시 술래 배정 및 구형 저장 상태 복원", () => {
  const state = match(1);
  assert.equal(state.it, null);
  assert.deepEqual(tagFrame(state).players.map(p=>p.id), ["p0"]);
  const scores = runs();
  steerTag(state, "p0", 1, 1);
  advanceTag(state, 800, scores);
  assert.equal(framePlayer(state, "p0").item, "shield");
  dashTag(state, "p0");
  advanceTag(state, 3500, scores);
  assert.equal(state.it, null);
  assert.equal(scores.p0.value, 3.5);
  const before = framePlayer(state, "p0");
  assert.ok(before.x > 20 && before.dashMs > 0);
  delete state.items;
  delete state.traps;
  delete state.walls;
  const restored = saved(state);
  syncTagPlayers(restored, players.slice(0, 2), 1);
  assert.equal(restored.it, "p1");
  assert.equal(framePlayer(restored, "p1").freezeMs, 2000);
  assert.deepEqual(framePlayer(restored, "p0"), before);
  assert.equal(tagFrame(restored).items.length, 64);
  advanceTag(restored, 3600, {});
  syncTagPlayers(restored, players.slice(0, 1), 1);
  assert.equal(restored.it, null);
  advanceTag(restored, 3800, scores);
  syncTagPlayers(restored, players.slice(0, 2), 0);
  assert.equal(framePlayer(restored, "p1").freezeMs, 1700);
});

test("16구역마다 네 종류 배치, 자동 획득·한 개 보관·사용·재생성", () => {
  const state = match(30);
  const {items} = tagFrame(state);
  for (let i = 0; i < 16; i++) {
    assert.deepEqual(items.filter(p => zone(p) === i).map(p => p.kind).sort(), ["shield","speed","trap","wall"]);
  }
  for (const kind of ["shield", "speed", "trap", "wall"]) {
    const game = match();
    const p = game.actors.p0;
    const first = items.find(i => i.kind === kind);
    const other = items.find(i => i.kind !== kind);
    Object.assign(p, {x:first.x, y:first.y});
    advanceTag(game, 10, {});
    assert.equal(framePlayer(game, p.id).item, kind);
    Object.assign(p, {x:other.x, y:other.y});
    advanceTag(game, 20, {});
    assert.equal(p.item, kind);
    assert.equal(tagFrame(game).items.length, 63);
    activateItem(game, p.id);
    assert.equal(p.item, null);
    const used = tagFrame(game);
    activateItem(game, p.id);
    assert.deepEqual(tagFrame(game), used);
    Object.assign(p, {x:0, y:0});
    advanceTag(game, 8009, {});
    assert.equal(tagFrame(game).items.length, 63);
    advanceTag(game, 8010, {});
    assert.deepEqual(tagFrame(game).items, items);
  }
});

test("50명 아이템 격자 판정은 순서가 다른 저장 상태의 순차 탐색과 일치", () => {
  const state = newTag(0);
  const roster = Array.from({length:50}, (_,i)=>({id:"p"+i,nickname:"선수"+i}));
  syncTagPlayers(state, roster, 17);
  for (const [i, {id}] of roster.entries()) {
    const p = state.items[i];
    Object.assign(state.actors[id], {x:p.x + (i % 2 ? 1.19 : 1.21), y:p.y});
  }
  Object.assign(state.actors.p0, {x:TAG_EDGE, y:TAG_EDGE});
  const legacy = saved(state);
  legacy.items.reverse();
  for (const s of [state, legacy]) advanceTag(s, 80, {});
  legacy.items.reverse();
  assert.deepEqual(tagFrame(state), tagFrame(legacy));
  assert.equal(tagFrame(state).items.length, 39);
});

test("스피드 4초 후 일반 이동 속도로 복귀, 방패 4초 동안 접촉 방지", () => {
  const state = match();
  const {p0, p1} = state.actors;
  p0.item = "speed";
  activateItem(state, "p0");
  assert.equal(framePlayer(state, "p0").speedMs, 4000);
  const start = p0.x;
  steerTag(state, "p0", 1, 0);
  advanceTag(state, 5000, {});
  near(p0.x - start, 7.2 * (4 * 1.5 + 1));
  assert.equal(framePlayer(state, "p0").speedMs, 0);
  steerTag(state, "p0", 0, 0);
  p0.x = p1.x;
  p0.item = "shield";
  activateItem(state, "p0");
  advanceTag(state, 8999, {});
  assert.equal(framePlayer(state, "p0").shieldMs, 1);
  assert.equal(state.it, "p1");
  advanceTag(state, 9000, {});
  assert.equal(state.it, "p0");
});

test("덫은 설치자를 제외하고 한 번만 발동, 3초 둔화 및 술래 방패 면역", () => {
  const state = match(3);
  const {p0, p1, p2} = state.actors;
  p0.item = "trap";
  activateItem(state, p0.id);
  advanceTag(state, 100, {});
  assert.deepEqual(tagFrame(state).traps, [{x:p0.x, y:p0.y, owner:p0.id, ms:9900}]);
  Object.assign(p2, {x:p0.x, y:p0.y});
  advanceTag(state, 110, {});
  assert.equal(framePlayer(state, "p2").slowMs, 3000);
  assert.equal(state.traps.length, 0);
  steerTag(state, p2.id, 1, 0);
  advanceTag(state, 4110, {});
  near(p2.x - p0.x, 7.2 * (3 * 0.5 + 1));
  assert.equal(framePlayer(state, "p2").slowMs, 0);
  p1.item = "shield";
  activateItem(state, p1.id);
  p0.item = "trap";
  activateItem(state, p0.id);
  p1.x = p0.x;
  p0.x += 5;
  advanceTag(state, 4210, {});
  assert.equal(state.traps.length, 0);
  assert.equal(framePlayer(state, "p1").slowMs, 0);
});

test("이동 뒤쪽 5m 벽은 대시와 벽 너머 잡기를 막고, 끝을 돌거나 5초 뒤 통과", () => {
  for (const vertical of [true, false]) {
    const state = match();
    const {p0, p1} = state.actors;
    const axis = vertical ? "x" : "y", along = vertical ? "y" : "x";
    const dx = vertical ? 1 : 0, dy = 1 - dx;
    advanceTag(state, 2000, {});
    steerTag(state, p0.id, dx, dy);
    steerTag(state, p0.id, 0, 0);
    p0.item = "wall";
    activateItem(state, p0.id);
    const [wall] = tagFrame(state).walls;
    assert.equal(wall.vertical, vertical);
    assert.equal(wall[axis], p0[axis] - 1.5);
    assert.equal(wall.ms, 5000);
    p0[axis] = wall[axis] + 0.2;
    p1[axis] = wall[axis] - 0.2;
    p1[along] = p0[along];
    steerTag(state, p1.id, dx, dy);
    dashTag(state, p1.id);
    advanceTag(state, 2300, {});
    assert.equal(state.it, "p1");
    assert.ok(p1[axis] < wall[axis]);
    const restored = saved(state);
    assert.deepEqual(tagFrame(restored), tagFrame(state));
    advanceTag(restored, 7000, {});
    assert.equal(restored.walls.length, 0);
    assert.equal(restored.it, "p0");
    steerTag(state, p1.id, 1, 1);
    advanceTag(state, 2450, {});
    assert.ok(p1[axis] < wall[axis] && p1[along] - wall[along] < 2.5);
    advanceTag(state, 2700, {});
    assert.ok(p1[axis] > wall[axis] && p1[along] - wall[along] > 2.5);
  }
});
