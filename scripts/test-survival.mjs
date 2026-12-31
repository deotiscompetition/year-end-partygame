// node scripts/test-survival.mjs
import assert from "node:assert/strict";
import test from "node:test";
import { newRun } from "../src/game/engine.ts";
import {
  newSurvival, syncSurvival, steerSurvival, advanceSurvival, survivalFrame,
} from "../src/game/survival.ts";

const START = 1800000000000;
const GAMES = ["wall", "lava", "zombie"];
const roster = n => Array.from({ length: n }, (_, i) => ({ id: "p" + i, nickname: "선수" + i }));
const clone = value => JSON.parse(JSON.stringify(value));

function game(kind, n = 2, seed = 12) {
  const state = newSurvival(kind, START, seed, n);
  const runs = Object.fromEntries(roster(n).map(p => [p.id, newRun()]));
  syncSurvival(state, roster(n));
  const tick = ms => advanceSurvival(state, state.time + ms, runs);
  return { state, runs, tick, frame: () => survivalFrame(state) };
}

test("벽은 예고된 줄부터 이동하고 빈틈으로 통과한 선수만 계속 득점", () => {
  // 시드 12의 첫 벽은 위에서 아래로 이동합니다.
  const { state, runs, tick, frame } = game("wall");
  const first = frame();
  const width = first.size;
  const row = Array.from({ length: width }, (_, i) => i);
  const solid = row.filter(i => first.warning.includes(i));
  const gaps = row.filter(i => !first.warning.includes(i));
  assert.equal(gaps.length, width * 2 / 5);
  const gap = gaps.find(i => solid.includes(i + 1));
  Object.assign(state.actors.p0, { x: gap + 1, y: 0 });
  Object.assign(state.actors.p1, { x: gap + 1, y: 0 });
  steerSurvival(state, "p0", -1, 0);
  tick(225);
  steerSurvival(state, "p0", 0, 0);
  tick(first.nextMs - 226);
  assert.deepEqual(frame().danger, []);
  tick(1);
  assert.deepEqual(frame().danger, solid);
  assert.equal(frame().players[0].stunMs, 0);
  assert.equal(frame().players[1].stunMs, 1400);
  const before = runs.p1.value;
  steerSurvival(state, "p1", 0, 1);
  tick(frame().nextMs);
  assert.deepEqual(frame().danger, solid.map(c => c + width));
  tick(frame().players[1].stunMs);
  assert.equal(state.actors.p1.y, 0);
  assert.equal(runs.p1.value, before);
  tick(200);
  assert(state.actors.p1.y > 0);
  assert.equal(runs.p0.value, (first.nextMs + 1600) / 1000);
  assert.equal(runs.p1.value, (first.nextMs + 200) / 1000);
  for (let i = 0; i < width && frame().wave === 1; i++) tick(frame().nextMs);
  assert.equal(frame().wave, 2);
  assert(frame().warning.length && !frame().danger.length);
  tick(frame().nextMs);
  assert(frame().danger.every(c => c % width === 0));
});

test("벽과 참가자가 같은 순간에 반대 방향으로 줄을 바꿔도 충돌 판정", () => {
  const { state, tick, frame } = game("wall");
  Object.assign(state.actors.p0, { x: frame().warning[0], y: 1 });
  tick(frame().nextMs);
  tick(frame().nextMs - 130);
  assert.equal(frame().players[0].stunMs, 0);
  steerSurvival(state, "p0", 0, -1);
  tick(130);
  assert(frame().players[0].stunMs > 0);
});

test("용암은 예고한 칸만 분출하고 안전한 발판과 기절 회복 시간을 보장", () => {
  const { state, runs, tick, frame } = game("lava");
  for (let wave = 1; wave <= 6; wave++) {
    const { warning, danger, size, nextMs } = frame();
    assert.equal(frame().wave, wave);
    assert.equal(danger.length, 0);
    assert(warning.length > 0 && warning.length < size * size);
    const hot = new Set(warning);
    for (let y = 0; y <= size - 3; y++) {
      for (let x = 0; x <= size - 3; x++) {
        const safe = Array.from({ length: 9 }, (_, i) => (y + Math.floor(i / 3)) * size + x + i % 3);
        assert(safe.some(cell => !hot.has(cell)));
      }
    }
    const safe = Array.from({ length: size * size }, (_, i) => i).find(i => !hot.has(i));
    Object.assign(state.actors.p0, { x: warning[0] % size, y: Math.floor(warning[0] / size) });
    Object.assign(state.actors.p1, { x: safe % size, y: Math.floor(safe / size) });
    tick(nextMs - 1);
    assert(frame().players.every(p => p.stunMs === 0));
    tick(1);
    assert.deepEqual(frame().danger, warning);
    assert.equal(frame().warning.length, 0);
    assert.equal(frame().players[0].stunMs, 1400);
    assert.equal(frame().players[1].stunMs, 0);
    const frozen = runs.p0.value;
    tick(frame().nextMs);
    assert.equal(runs.p0.value, frozen);
    assert.equal(runs.p1.value, Math.floor((state.time - START) / 100) / 10);
  }
});

test("접촉 1회에 감염 보너스 3점, 전원 감염 뒤 누적 점수를 유지한 채 다음 웨이브 시작", () => {
  const { state, tick, frame, runs } = game("zombie", 3);
  const actors = Object.values(state.actors);
  const source = actors.find(a => a.infected);
  const [second, last] = actors.filter(a => !a.infected);
  assert.equal(actors.filter(a => a.infected).length, 1);
  tick(1000);
  assert.equal(runs[source.id].value, 0);
  assert.equal(runs[second.id].value, 1);
  Object.assign(source, { x: 1, y: 1 });
  Object.assign(second, { x: 1.5, y: 1 });
  Object.assign(last, { x: 2.2, y: 1 });
  tick(50);
  assert(second.infected && !last.infected);
  assert.equal(runs[source.id].value, 3);
  // 두 좀비가 동시에 닿아도 가장 가까운 좀비 한 명만 득점합니다.
  last.x = 1.6;
  tick(50);
  assert(frame().players.every(p => p.infected));
  assert.equal(runs[source.id].value, 3);
  assert.equal(runs[second.id].value, 4);
  assert.equal(runs[last.id].value, 1.1);
  const totals = frame().players.map(p => p.score);
  assert(frame().nextMs > 0);
  tick(frame().nextMs - 1);
  assert.equal(frame().wave, 1);
  tick(1);
  assert.equal(frame().wave, 2);
  assert.equal(frame().players.filter(p => p.infected).length, 1);
  assert.deepEqual(frame().players.map(p => p.score), totals);
  assert.equal(new Set(frame().players.map(p => p.y * state.size + p.x)).size, 3);
});

test("유일한 좀비 이탈 시 감염자가 다시 배정되고 재접속으로 감염이 해제되지 않음", () => {
  const { state, tick, frame } = game("zombie", 4);
  const first = frame().players.find(p => p.infected);
  syncSurvival(state, roster(4).filter(p => p.id !== first.id));
  assert.equal(frame().players.filter(p => p.infected).length, 1);
  tick(100);
  syncSurvival(state, roster(4));
  assert(frame().players.find(p => p.id === first.id).infected);
  assert.equal(frame().players.filter(p => p.infected).length, 2);
});

test("지연된 서버 틱도 여러 웨이브의 시간과 판정을 빠뜨리지 않음", () => {
  for (const kind of GAMES) {
    const normal = game(kind, 1);
    const delayed = game(kind, 1);
    for (let i = 0; i < 450; i++) normal.tick(100);
    delayed.tick(45000);
    assert.deepEqual(delayed.frame(), normal.frame());
    assert.deepEqual(delayed.runs, normal.runs);
  }
});

test("서버가 대각선 속도를 제한하고 잘못된 방향과 역행 시각을 무시", () => {
  const { state, tick, runs, frame } = game("wall");
  const a = state.actors.p0;
  Object.assign(a, { x: 2, y: 2 });
  for (let i = 0; i < 100; i++) steerSurvival(state, a.id, 1, 1);
  steerSurvival(state, a.id, NaN, 1);
  steerSurvival(state, a.id, 0, 2);
  tick(500);
  assert(Math.abs(Math.hypot(a.x - 2, a.y - 2) - 2.15) < 1e-8);
  const snapshot = frame();
  advanceSurvival(state, START, runs);
  advanceSurvival(state, Infinity, runs);
  assert.deepEqual(frame(), snapshot);
  snapshot.players[0].x = -10;
  snapshot.warning.length = 0;
  assert(frame().players[0].x > 0 && frame().warning.length > 0);
});

for (const kind of GAMES) {
  test(kind + " 1인 연습과 중도 입장, 이탈·재접속 점수 보존", () => {
    const { state, runs, tick, frame } = game(kind, 1);
    assert.deepEqual(frame().players.map(p=>p.id), ["p0"]);
    const start = state.actors.p0.x;
    steerSurvival(state, "p0", start === 0 ? 1 : -1, 0);
    tick(200);
    assert.notEqual(state.actors.p0.x, start);
    steerSurvival(state, "p0", 0, 0);
    tick(5000);
    assert.equal(frame().players.length, 1);
    assert.deepEqual(Object.keys(runs), ["p0"]);
    assert(runs.p0.played);
    if (kind === "zombie") {
      assert.equal(frame().wave, 1);
      assert.equal(frame().players[0].infected, false);
    }
    runs.p1 = newRun();
    runs.p2 = newRun();
    syncSurvival(state, roster(3));
    assert.deepEqual(frame().players.map(p=>p.id), ["p0","p1","p2"]);
    if (kind === "zombie") assert.equal(frame().players.filter(p => p.infected).length, 1);
    assert.equal(frame().players.find(p => p.id === "p1").score, 0);
    tick(500);
    const saved = runs.p0.value;
    syncSurvival(state, roster(3).slice(1));
    steerSurvival(state, "p0", -1, 0);
    tick(2000);
    assert.equal(runs.p0.value, saved);
    syncSurvival(state, roster(3));
    assert.equal(frame().players.find(p => p.id === "p0").score, saved);
    syncSurvival(state, []);
    tick(500);
    assert.equal(frame().players.length, 0);
    syncSurvival(state, roster(1));
    assert.deepEqual(frame().players.map(p=>p.id), ["p0"]);
  });

  test(kind + " 40명 45초 플레이와 JSON 복원 후 동일한 판정", () => {
    const { state, runs, tick, frame } = game(kind, 40);
    assert.deepEqual(frame(), game(kind, 40).frame());
    assert.notDeepEqual(frame(), game(kind, 40, 39).frame());
    const size = state.size;
    assert(size > game(kind, 1).state.size);
    assert.equal(new Set(frame().players.map(p => p.y * size + p.x)).size, 40);
    let restored = clone(state), restoredRuns = clone(runs);
    for (let i = 0; i < 450; i++) {
      if (i % 15 === 0) {
        for (const [index, { id }] of roster(40).entries()) {
          const angle = index * 2.4 + i / 15;
          for (const target of [state, restored]) steerSurvival(target, id, Math.cos(angle), Math.sin(angle));
        }
      }
      tick(100);
      advanceSurvival(restored, state.time, restoredRuns);
      const view = frame();
      assert.equal(view.players.length, 40);
      assert(view.nextMs >= 0);
      assert([...view.danger, ...view.warning].every(c => Number.isInteger(c) && c >= 0 && c < size * size));
      for (const p of view.players) {
        assert(p.x >= 0 && p.x <= size - 1 && p.y >= 0 && p.y <= size - 1);
        assert(p.stunMs >= 0 && p.score >= 0 && runs[p.id].played);
        assert.equal(p.score, runs[p.id].value);
        if (kind !== "zombie") assert(!p.infected && p.score <= 45);
      }
      if (i % 37 === 0) {
        assert.deepEqual(survivalFrame(restored), view);
        restored = clone(restored);
        restoredRuns = clone(restoredRuns);
      }
    }
    assert.equal(state.time, START + 45000);
    assert.deepEqual(survivalFrame(restored), frame());
    assert.deepEqual(restoredRuns, runs);
    assert(frame().players.some(p => p.score > 0));
    if (kind === "zombie") assert(Object.values(state.actors).some(actor => actor.bonus > 0));
    else assert(frame().wave > 1);
  });
}
