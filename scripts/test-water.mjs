// node scripts/test-water.mjs
import assert from "node:assert/strict";
import test from "node:test";
import { newRun } from "../src/game/engine.ts";
import {
  newWater, syncWaterPlayers, steerWater, dropWater, blockWater, advanceWater, waterFrame,
} from "../src/game/water.ts";

const start = 1700000000000;
const players = Array.from({ length: 64 }, (_, i) => ({ id: "p" + i, nickname: "참가자" + i }));
const roster = n => players.slice(0, n);
const runsFor = n => Object.fromEntries(roster(n).map(p => [p.id, newRun()]));
const copy = value => JSON.parse(JSON.stringify(value));

function arena(n = 2, seed = 42) {
  const state = newWater(start, seed, n);
  const runs = runsFor(n);
  syncWaterPlayers(state, roster(n));
  return { state, runs, tick: ms => advanceWater(state, state.time + ms, runs) };
}

// 두 참가자의 사격 범위와 시간 경계를 분리해서 검증하는 직선 수로입니다.
function lane() {
  const game = arena();
  const { state } = game;
  state.walls = [];
  state.crates = [];
  const { p0: a, p1: b } = state.actors;
  Object.assign(a, { x: 1, y: 3, dx: 1, dy: 0 });
  Object.assign(b, { x: 4, y: 3, dx: -1, dy: 0 });
  return { ...game, a, b, cell: x => 3 * state.size + x };
}

test("정지 후 마지막 방향으로 직선 투척하고 전방만 자동 조준", () => {
  const { state, a, b, tick } = lane();
  b.y = 4;
  steerWater(state, a.id, -1, 0);
  steerWater(state, a.id, 0, 0);
  dropWater(state, a.id);
  tick(100);
  assert(waterFrame(state).bombs[0].x < 1);
  tick(200);
  assert.equal(b.hp, 3);
  assert.equal(a.hp, 3);
  steerWater(state, a.id, 1, 0);
  steerWater(state, a.id, 0, 0);
  dropWater(state, a.id);
  dropWater(state, a.id);
  tick(100);
  const [shot] = waterFrame(state).bombs;
  assert.equal(state.bombs.length, 1);
  assert(shot.x > 1 && shot.y > 3 && shot.ms > 0);
  assert.equal(shot.cell, Math.round(shot.y) * state.size + Math.round(shot.x));
  b.y = 2;
  tick(100);
  assert(waterFrame(state).bombs[0].y > shot.y);
  tick(500);
  assert.equal(b.hp, 3);
  assert.equal(state.bombs.length, 0);
  assert.equal(a.score, 0);
});

test("적중 1점, 감옥 추가 3점, 4초간 행동 차단, 부활 후 무적", () => {
  const { state, a, b, tick, runs } = lane();
  for (let i = 1; i <= 3; i++) {
    dropWater(state, a.id);
    tick(350);
    assert.equal(b.hp, 3 - i);
    assert.equal(runs.p0.value, i === 3 ? 6 : i);
  }
  const remaining = b.trappedUntil - state.time;
  assert(remaining > 3900 && remaining <= 4000);
  const before = [b.x, b.y];
  steerWater(state, b.id, 1, 0);
  blockWater(state, b.id, true);
  dropWater(state, b.id);
  tick(remaining - 1);
  assert.deepEqual([b.x, b.y], before);
  assert.equal(waterFrame(state).players[1].trappedMs, 1);
  assert.equal(b.hp, 0);
  assert.equal(state.bombs.length, 0);
  tick(1);
  assert.equal(b.hp, 3);
  assert(waterFrame(state).players[1].shield);
  Object.assign(b, { x: 4, y: 3 });
  dropWater(state, a.id);
  tick(350);
  assert.equal(b.hp, 3);
  assert.equal(a.score, 6);
  tick(1650);
  assert.equal(waterFrame(state).players[1].shield, false);
  assert.equal(runs.p1.value, 0);
  assert(runs.p0.played && runs.p1.played);
});

test("막기 연타로 1초 제한과 해제 후 2초 대기시간을 우회할 수 없음", () => {
  const { state, a, b, tick } = lane();
  const guard = () => waterFrame(state).players[1];
  blockWater(state, b.id, true);
  dropWater(state, a.id);
  tick(900);
  assert.equal(b.hp, 3);
  assert.equal(a.score, 0);
  blockWater(state, b.id, true);
  tick(100);
  assert(!guard().blocking);
  assert.equal(guard().blockCooldownMs, 2000);
  blockWater(state, b.id, true);
  dropWater(state, a.id);
  tick(1999);
  assert.equal(b.hp, 2);
  blockWater(state, b.id, true);
  assert(!guard().blocking);
  tick(1);
  blockWater(state, b.id, true);
  assert(guard().blocking);
  tick(150);
  blockWater(state, b.id, false);
  assert(!guard().blocking);
  assert.equal(guard().blockCooldownMs, 2000);
});

test("벽은 이동과 투척을 차단하고 상자는 한 번만 깨져 아이템을 남김", () => {
  const { state, a, b, tick, cell } = lane();
  state.walls = [cell(2)];
  state.crates = [cell(3)];
  dropWater(state, a.id);
  steerWater(state, a.id, 1, 0);
  tick(1000);
  assert(a.x < 1.5);
  assert.equal(a.score, 0);
  assert.equal(b.hp, 3);
  state.walls = [];
  a.x = 2;
  steerWater(state, a.id, 0, 0);
  dropWater(state, a.id);
  dropWater(state, b.id);
  tick(300);
  assert.equal(a.score + b.score, 1);
  assert.equal(state.crates.length, 0);
  assert.equal(state.items.length, 1);
  assert.equal(state.items[0].cell, cell(3));
  assert(waterFrame(state).splashes.includes(cell(3)));
  tick(500);
  assert.deepEqual(waterFrame(state).splashes, []);
});

test("강화 3종과 탈것 획득, 이동 속도·동시 투척·사거리 및 1회 방어", () => {
  const { state, a, b, tick, cell } = lane();
  b.x = 7;
  dropWater(state, a.id);
  tick(800);
  assert.equal(b.hp, 3);
  state.items = ["speed", "capacity", "power", "ride"].map((kind, i) => ({ cell: cell(i + 2), kind }));
  steerWater(state, a.id, 1, 0);
  tick(1050);
  assert(a.x > 4.5 && a.ride);
  assert.deepEqual([a.speed, a.capacity, a.power], [2, 2, 2]);
  const x = a.x;
  tick(100);
  assert(a.x - x > 0.5);
  assert(waterFrame(state).players[0].ride);
  steerWater(state, a.id, 0, 0);
  dropWater(state, b.id);
  tick(300);
  assert(!a.ride);
  assert.equal(a.hp, 3);
  assert.equal(b.score, 0);
  dropWater(state, b.id);
  tick(300);
  assert.equal(a.hp, 2);
  a.x = 1;
  for (let i = 0; i < 3; i++) dropWater(state, a.id);
  assert.equal(state.bombs.length, 2);
  tick(800);
  assert.equal(b.hp, 1);
  assert.equal(a.score, 2);
});

test("시드 재현, 중도 입장 시 확장, 투척 중 상태 복원과 재접속", () => {
  const sizes = [1, 4, 9, 16, 40, 64].map(n => newWater(start, 17, n).size);
  assert(sizes.every((size, i) => !i || size > sizes[i - 1]));
  const { state, runs, tick } = arena();
  assert.deepEqual(state, arena().state);
  assert.notDeepEqual(state.walls, arena(2, 539).state.walls);
  const { p0: a, p1: b } = state.actors;
  const old = state.size;
  const relocate = cell => Math.floor(cell / old) * state.size + cell % old;
  const oldCrates = [...state.crates];
  const oldWalls = [...state.walls];
  const item = state.crates.pop();
  state.items.push({ cell: item, kind: "ride" });
  state.splashes.push({ cell: item, until: start + 350 });
  dropWater(state, a.id);
  blockWater(state, b.id, true);
  const shot = copy(state.bombs);
  const pos = [a.x, a.y];
  syncWaterPlayers(state, roster(40));
  assert(state.size > old);
  assert.deepEqual([a.x, a.y], pos);
  assert.deepEqual(state.bombs, shot);
  assert(oldWalls.every(c => state.walls.includes(relocate(c))));
  assert(oldCrates.every(c => state.crates.includes(relocate(c)) === (c !== item)));
  assert.equal(state.items[0].cell, relocate(item));
  assert.equal(state.splashes[0].cell, relocate(item));
  const restored = copy(state);
  const restoredRuns = copy(runs);
  tick(1250);
  advanceWater(restored, start + 1250, restoredRuns);
  assert.deepEqual(state, restored);
  assert.deepEqual(runs, restoredRuns);
  const snapshot = waterFrame(state);
  syncWaterPlayers(state, roster(40).slice(1));
  dropWater(state, a.id);
  assert.equal(state.bombs.length, 0);
  syncWaterPlayers(state, roster(40));
  assert.deepEqual(waterFrame(state), snapshot);
});

test("1인 연습에서는 본인의 투척물만 생성하고 중도 입장자를 추가", () => {
  for (const seed of [0, 25, 280]) {
    const { state, runs, tick } = arena(1, seed);
    assert.deepEqual(waterFrame(state).players.map(p=>p.id), ["p0"]);
    tick(10000);
    assert.equal(state.bombs.length, 0);
    dropWater(state, "p0");
    assert.deepEqual(state.bombs.map(b=>b.owner), ["p0"]);
    assert.deepEqual(Object.keys(runs), ["p0"]);
    syncWaterPlayers(state, roster(2));
    assert.deepEqual(waterFrame(state).players.map(p=>p.id), ["p0","p1"]);
    assert.deepEqual(state.bombs.map(b=>b.owner), ["p0"]);
    syncWaterPlayers(state, []);
    assert.equal(waterFrame(state).players.length, 0);
  }
});

test("40명 동시 60초간 이동·투척·방어와 점수 반영", () => {
  const { state, runs, tick } = arena(40);
  const initial = waterFrame(state).players;
  assert.equal(new Set(initial.map(p => p.y * state.size + p.x)).size, 40);
  const drops = new Set();
  for (let frame = 0; frame < 600; frame++) {
    for (const [i, { id }] of initial.entries()) {
      const angle = (i * 7 + Math.floor(frame / 9)) * Math.PI / 4;
      steerWater(state, id, Math.cos(angle), Math.sin(angle));
      if (frame % 5 === 0) dropWater(state, id);
      if (frame % 47 === i) blockWater(state, id, true);
    }
    tick(100);
    const view = waterFrame(state);
    const obstacles = new Set([...view.walls, ...view.crates]);
    for (const item of view.items) drops.add(item.kind);
    assert.equal(view.players.length, 40);
    for (const p of view.players) {
      assert(p.x >= 0 && p.x <= state.size - 1 && p.y >= 0 && p.y <= state.size - 1);
      assert(!obstacles.has(Math.round(p.y) * state.size + Math.round(p.x)));
      assert(p.hp >= 0 && p.hp <= 3 && p.score >= 0 && runs[p.id].played);
      assert.equal(p.score, runs[p.id].value);
      assert(Math.abs(Math.hypot(p.dx, p.dy) - 1) < 1e-8);
    }
    assert(view.bombs.every(b => b.ms > 0 && b.cell >= 0 && b.cell < state.size ** 2
      && b.x >= 0 && b.y >= 0 && b.x <= state.size - 1 && b.y <= state.size - 1));
  }
  assert.deepEqual(drops, new Set(["speed", "capacity", "power", "ride"]));
  assert(Object.values(runs).some(run => run.value > 0));
});
