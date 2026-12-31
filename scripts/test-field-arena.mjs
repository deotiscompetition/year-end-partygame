import test from "node:test";
import assert from "node:assert/strict";
import {
  advanceField, fieldAim, fieldFrame, fieldTarget, newField, steerField, syncField, wallIndex,
} from "../src/game/fieldArena.ts";

const games = ["paint", "territory", "garden", "fruit", "pipes"];
const roster = count => Array.from({ length: count }, (_, i) => ({
  id: "p" + i, nickname: "선수" + i, side: i + 1,
}));

function match(game, count = 1) {
  const state = newField(game, 1000, 114, count);
  const people = roster(count);
  const runs = Object.fromEntries(people.map(p => [p.id, { value: 0, played: false }]));
  syncField(state, people);
  return { state, runs, people };
}

function tap(state, actor, cell, pitch = -Math.PI / 2) {
  actor.x = cell % state.size + .5;
  actor.y = Math.floor(cell / state.size) + .5;
  for (const active of [true, false]) steerField(state, actor.id, 0, 0, 0, active, pitch);
}

test("5종의 인원별 크기·중앙 분산 및 동시 이동, 실제 참가자만 표시", () => {
  for (const game of games) for (const [count, size] of [[1, 10], [30, 22], [50, 28]]) {
    const { state: s, runs, people } = match(game, count);
    const before = fieldFrame(s);
    assert.equal(before.size, size);
    assert.equal(before.players.length, count);
    assert.equal(new Set(before.players.map(p => p.x + "," + p.y)).size, count);
    assert.equal(before.cells.length, size * size + (game === "paint" ? size * 12 : 0));
    assert.deepEqual(before.cells, newField(game, 1000, 114, count).cells);
    const center = size / 2;
    for (const p of before.players) steerField(s, p.id, Math.sign(center - p.x), Math.sign(center - p.y), .5, false, -.5);
    advanceField(s, 2000, runs);
    for (const p of before.players) {
      const next = s.actors[p.id];
      assert.ok(Math.abs(Math.hypot(next.x - p.x, next.y - p.y) - 1.75) < 1e-6);
      assert.equal(next.pitch, -.5);
      assert.equal(runs[p.id].played, true);
    }
    const saved = fieldFrame(s);
    syncField(s, []);
    assert.equal(fieldFrame(s).players.length, 0);
    steerField(s, "p0", 1, 0, 0, true);
    advanceField(s, 3000, runs);
    syncField(s, people);
    assert.deepEqual(fieldFrame(s).players, saved.players);
    assert.deepEqual(fieldFrame(s).owners, saved.owners);
    assert.deepEqual(fieldFrame(JSON.parse(JSON.stringify(s))), fieldFrame(s));
  }
});

test("페인트 눈높이 .83의 바닥·벽 4면 3단·허공 판정과 모서리 인덱스", () => {
  const p = { x: 2.5, y: 4.5, pitch: 0, angle: 0 };
  for (const [face, angle, distance, along] of [
    [0, 0, 4.5, 2], [1, Math.PI / 2, 7.5, 4], [2, Math.PI, 5.5, 2], [3, -Math.PI / 2, 2.5, 4],
  ]) {
    for (const layer of [0, 1, 2]) {
      const pitch = Math.atan((layer + .5 - .83) / distance);
      const hit = fieldAim(10, { ...p, angle, pitch });
      assert.equal(hit.index, wallIndex(10, face, layer, along));
      assert.ok(Math.abs(hit.height - (layer + .5)) < 1e-6);
    }
  }
  assert.equal(fieldAim(10, { ...p, pitch: .7 }), null);
  assert.equal(fieldAim(10, { ...p, pitch: -Math.atan(.83 / 2) }).index, 22);
  const hit = fieldAim(10, { ...p, x: 5, y: 5, angle: 3 * Math.PI / 4 });
  assert.ok(hit.index >= 100 && hit.index < 220);
  assert.equal(wallIndex(10, 3, 2, 9), 219);
});

test("페인트는 이동만으로 칠해지지 않고 한 칸을 덮으면 이전 사람의 점수를 이전한다", () => {
  const { state: s, people, runs } = match("paint", 3);
  people[2].side = 1;
  syncField(s, people);
  steerField(s, "p0", 1, 0, 0, false);
  advanceField(s, 1500, runs);
  assert.equal(s.owners.some(Boolean), false);
  tap(s, s.actors.p0, 52);
  tap(s, s.actors.p2, 52);
  assert.equal(s.actors.p0.score, 1);
  assert.equal(s.actors.p2.score, 0);
  tap(s, s.actors.p1, 52);
  advanceField(s, 1625, runs);
  assert.equal(runs.p0.value, 0);
  assert.equal(runs.p1.value, 1);
  assert.equal(s.owners[52], 2);
  tap(s, s.actors.p1, 52, 0);
  assert.equal(s.owners[wallIndex(10, 0, 0, 2)], 2);
  assert.equal(s.actors.p1.score, 2);
});

test("페인트 연사는 서버 호출 간격과 관계없이 500ms간 최대 네 발", () => {
  const { state: s, runs } = match("paint");
  steerField(s, "p0", 1, 0, 0, true, 0);
  const other = structuredClone(s);
  advanceField(s, 2100, runs);
  for (let t = 1005; t <= 2100; t += 5) advanceField(other, t, runs);
  assert.deepEqual(s.owners, other.owners);
  assert.equal(s.actors.p0.actionAt, 1375);
  assert.ok(Math.abs(s.actors.p0.x - other.actors.p0.x) < 1e-6);
  assert.ok(!s.actors.p0.active);
});

test("땅따먹기 최초 선점, 500ms 간격, 같은 조 포위, 보석 보존과 재접속", () => {
  const { state: s, people, runs } = match("territory", 3);
  people[2].side = 1;
  syncField(s, people);
  s.cells.fill(0); s.cells[22] = 1;
  tap(s, s.actors.p1, 22);
  tap(s, s.actors.p0, 22);
  tap(s, s.actors.p0, 21);
  assert.equal(s.owners[22], 2);
  assert.equal(s.owners[21], 0);
  advanceField(s, 1500, runs);
  assert.equal(runs.p1.value, 3);
  syncField(s, [people[0], people[2]]);
  tap(s, s.actors.p0, 21);
  tap(s, s.actors.p2, 23);
  advanceField(s, 1550, runs);
  assert.deepEqual(s.owners.slice(21, 24), [1, 1, 1]);
  assert.deepEqual(Object.values(runs).map(r => r.value), [1, 2, 2]);
  syncField(s, people);
  assert.equal(s.actors.p1.score, 2);
});

test("정원은 잡초와 맨흙을 한 번씩 처리하고 같은 조가 심은 꽃을 다시 수확할 수 없다", () => {
  const { state: s, people, runs } = match("garden", 2);
  people[1].side = 1;
  syncField(s, people);
  s.cells.fill(2);
  s.cells[11] = 0;
  s.cells[55] = 1;
  tap(s, s.actors.p0, 55);
  assert.equal(s.cells[55], 0);
  tap(s, s.actors.p1, 55);
  assert.equal(s.cells[55], 2);
  assert.equal(fieldTarget(s, s.actors.p0), -1);
  advanceField(s, 1500, runs);
  tap(s, s.actors.p0, 55);
  assert.deepEqual(Object.values(s.actors).map(a => a.score), [1, 1]);
});

test("과일은 전방부터 1.5칸 내만 수확하며 같은 종류 연속 득점은 5점까지", () => {
  const { state: s, runs } = match("fruit");
  const a = s.actors.p0;
  s.cells.fill(1);
  assert.equal(fieldTarget(s, { ...a, x: 5.5, y: 5.5, angle: 0, pitch: 0 }), 45);
  for (let i = 0; i < 6; i++) {
    tap(s, a, 20 + i);
    advanceField(s, s.time + 300, runs);
  }
  assert.equal(a.score, 1 + 2 + 3 + 4 + 5 + 5);
  s.cells[26] = 2;
  tap(s, a, 26);
  assert.equal(a.combo, 1);
  advanceField(s, s.time + 3001, runs);
  assert.equal(a.combo, 0);
  s.cells.fill(0);
  s.cells[28] = 1;
  assert.equal(fieldTarget(s, a), -1);
});

test("물길은 선행 작업자의 점수를 보존하고 모든 행 완성 후에만 다음 판을 연다", () => {
  const { state: s, runs } = match("pipes", 2);
  const board = fieldFrame(s);
  let total = 0;
  for (let start = 0; start < s.cells.length; start += s.size) {
    const row = s.cells.slice(start, start + s.size);
    const gaps = row.flatMap((v, i) => v === 5 ? [i] : []);
    assert.ok(gaps.length >= 2);
    total += s.size - gaps[0] + 5;
    for (const gap of gaps.reverse()) {
      const player = gap === gaps.at(-1) ? s.actors.p0 : s.actors.p1;
      tap(s, player, start + gap);
      advanceField(s, s.time + 375, runs);
    }
    if (start + s.size < s.cells.length) {
      assert.equal(s.board, 1);
      assert.ok(s.cells.slice(start, start + s.size).every(c => c === 26));
    }
  }
  assert.equal(s.board, 2);
  assert.ok(runs.p1.value > 0);
  assert.equal(runs.p0.value + runs.p1.value, total);
  assert.notDeepEqual(s.cells, board.cells);
});

test("각 종목 50명 45초 연속 이동·조작 때 저장·복원한 점수와 전송 상태가 일치한다", t => {
  for (const game of games) {
    const { state: s, runs, people } = match(game, 50);
    const start = performance.now();
    let bytes = 0;
    for (let tick = 0; tick < 450; tick++) {
      for (const [i, p] of people.entries()) {
        const angle = i * 1.57 + Math.floor(tick / 15) * .88;
        steerField(s, p.id, Math.sin(angle), -Math.cos(angle), angle, true, Math.sin(tick * .3) - .35);
      }
      advanceField(s, s.time + 100, runs);
      const frame = fieldFrame(s);
      const wire = JSON.stringify(frame);
      bytes += wire.length;
      if (tick % 50 === 0) assert.deepEqual(fieldFrame(JSON.parse(JSON.stringify(s))), JSON.parse(wire));
      for (const p of frame.players) {
        assert.ok(p.x > 0 && p.y > 0 && p.x < s.size && p.y < s.size);
        assert.ok(runs[p.id].played && p.score === runs[p.id].value && p.score >= 0);
      }
    }
    assert.ok(Object.values(runs).some(run => run.value > 0));
    if (game === "paint") assert.equal(Object.values(runs).reduce((sum, r) => sum + r.value, 0), s.owners.filter(Boolean).length);
    t.diagnostic(game + " · 450틱 " + Math.round(performance.now() - start) + "ms, 원본 JSON 평균 " + Math.round(bytes / 450) + "자");
  }
});
