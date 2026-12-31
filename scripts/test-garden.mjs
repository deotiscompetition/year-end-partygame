import assert from "node:assert/strict";
import test from "node:test";
import { applyGarden, gardenBoard } from "../src/game/garden.ts";
import { applyInput, newRun } from "../src/game/engine.ts";

const seed = 42;
const board = run => gardenBoard(run, seed);
function first(run) {
  const g = board(run);
  return { type: "field", index: run.index, cells: [g.targets[0]], action: g.action };
}
const select = (run, cell) => applyGarden(run, { ...first(run), cells: [cell] }, seed);
const correct = run => applyGarden(run, first(run), seed);

test("첫 입력은 공통 엔진과 같은 결과이며 Run과 입력을 변경하지 않는다", () => {
  const run = Object.freeze(newRun());
  const input = Object.freeze(first(run));
  Object.freeze(input.cells);
  const next = applyGarden(run, input, seed);
  assert.notEqual(next, run);
  assert.deepEqual(run, newRun());
  assert.equal(next.played, true);
  assert.equal(next.index, 1);
  assert.equal(next.value, 10);
  assert.deepEqual(applyInput({ kind: "field", id: "garden" }, run, input, seed, 100, 0), next);
  Object.freeze(next.field);
  assert.equal(correct(Object.freeze(next)).index, 2);
});

test("잘못된 칸·동작·인덱스, 반복 입력과 종료 후 요청은 같은 객체로 거절", () => {
  for (let run of [newRun(), correct(correct(correct(correct(newRun()))))]) {
    const g = board(run);
    const input = first(run);
    const other = g.cells.findIndex((crop, i) => crop !== "flower" && !g.targets.includes(i));
    for (const invalid of [
      {type:"tap"}, {index: run.index - 1}, {index: run.index + 1}, {action: 1-g.action},
      {action: 7}, {action: 0.5}, {action: String(g.action)}, {cells:null}, {cells:[]},
      {cells:g.targets}, {cells:[35]}, {cells:[12]}, {cells:[-1]}, {cells:[1.2]},
      {cells:[NaN]}, {cells:["0"]}, {cells:[other]},
    ]) assert.equal(applyGarden(run, {...input, ...invalid}, seed), run);
    for (const ended of [{...run, out:true}, {...run, finishedAt:100}]) {
      assert.equal(applyGarden(ended, input, seed), ended);
    }
    run = correct(run);
    assert.equal(applyGarden(run, input, seed), run);
    assert.equal(select(run, input.cells[0]), run);
  }
});

test("정답 10점, 세 번마다 5점, 밭 완성 20점과 다음 판 연속 보너스", () => {
  let run = newRun();
  for (const expected of [10,20,35,65,75,90]) {
    const previous = board(run);
    run = correct(run);
    assert.equal(run.value, expected);
    const g = board(run);
    if (previous.targets.length > 1) {
      assert.equal(g.cells[previous.targets[0]], previous.action ? "weed" : "soil");
      assert.equal(g.targets.length, previous.targets.length - 1);
    }
  }
  assert.equal(board(run).stage, 1);
  assert.equal(board(run).action, 1);
  assert.equal(board(run).streak, 6);
});

test("꽃은 한 번만 감점, 최저 0점, 연속 초기화, 다음 밭은 실수·입력 순서와 무관", () => {
  const initial = newRun();
  const g = board(initial);
  const flower = g.cells.indexOf("flower");
  const zero = select(initial, flower);
  assert.equal(zero.value, 0);
  assert.equal(zero.wrong, 1);
  assert.equal(zero.index, 1);
  assert.equal(zero.played, true);
  assert.equal(select(zero, flower), zero);
  const perfect = g.targets.reduce(select, initial);
  let run = select(initial, g.targets.at(-1));
  run = select(run, flower);
  assert.equal(run.value, 5);
  assert.equal(board(run).streak, 0);
  run = g.targets.slice(0, -1).reverse().reduce(select, run);
  assert.equal(run.value, 60);
  assert.deepEqual(board(run).cells, board(perfect).cells);
  assert.deepEqual(board(run).targets, board(perfect).targets);
});

test("여러 시드로 200판씩 번갈아 진행하고 중간 저장 복원 뒤에도 배치와 누적 점수가 동일", () => {
  const openings = new Set();
  for (const key of [0, 1, 42, 0xffffffff]) {
    let run = newRun();
    const patterns = new Set();
    for (let stage = 0; stage < 200; stage++) {
      const g = gardenBoard(run, key);
      assert.equal(g.action, stage % 2);
      assert.equal(g.stage, stage);
      assert.equal(g.cells.length, 12);
      assert.ok(g.total >= 4 && g.total <= 7);
      assert.equal(new Set(g.targets).size, g.total);
      assert.ok(g.cells.filter(c => c === "flower").length >= 2);
      patterns.add(g.cells.join());
      if (!stage) openings.add(g.cells.join());
      for (const cell of g.targets) {
        assert.equal(g.cells[cell], g.action ? "soil" : "weed");
        const copy = JSON.parse(JSON.stringify(run));
        const input = {type:"field", index:run.index, action:g.action, cells:[cell]};
        run = applyGarden(run, input, key);
        assert.deepEqual(run, applyGarden(copy, input, key));
        assert.equal(run.index, copy.index + 1);
        assert.equal(run.finishedAt, null);
        assert.equal(run.out, false);
      }
      assert.equal(run.value, run.index * 10 + Math.floor(run.index / 3) * 5 + (stage + 1) * 20);
    }
    assert.ok(patterns.size > 180);
  }
  assert.equal(openings.size, 4);
});
