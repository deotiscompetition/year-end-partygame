import assert from "node:assert/strict";
import test from "node:test";
import { applyInput, newRun } from "../src/game/engine.ts";
import { applyPaint, paintBoard, paintPattern } from "../src/game/paint.ts";

const input = (run, cells) => ({ type: "field", index: run.index, cells, action: 0 });
const blankCells = (run, seed) => paintBoard(run, seed).flatMap((n, i) => n === 0 ? [i] : []);

test("첫 칸 클릭, 공통 엔진 입력 및 재접속 후 중복 방지", () => {
  const seed = 324, run = Object.freeze(newRun());
  const cell = paintBoard(run, seed).indexOf(0);
  const click = input(run, [cell]);
  const next = applyInput({ kind: "field", id: "paint" }, run, click, seed, 12, 0);
  assert.notEqual(run, next);
  assert.deepEqual(next, applyPaint(run, click, seed));
  assert.equal(next.played, true);
  assert.equal(next.index, 1);
  assert.equal(next.value, 1);
  assert.equal(run.field, undefined);
  const restored = JSON.parse(JSON.stringify(next));
  assert.ok(paintBoard(restored, seed)[cell] > 0);
  assert.equal(applyPaint(restored, input(restored, [cell]), seed), restored);
  assert.equal(applyPaint(restored, input(run, blankCells(next,seed).slice(0,1)), seed), restored);
});

test("장애물·중복·도약·행 경계·형식 오류는 부분 득점 없이 거절", () => {
  const seed = 0, run = newRun();
  const board = paintBoard(run, seed);
  const first = board.indexOf(0), last = board.lastIndexOf(0), blocked = board.indexOf(-1);
  const correct = input(run, [first]);
  for (const cells of [[], [blocked], [first, blocked], [first, first], [first, last],
    [-1], [36], [0.5], [NaN], ["1"], [null], null, Array(37).fill(first)]) {
    assert.equal(applyPaint(run, { ...correct, cells }, seed), run);
  }
  for (const edit of [{ index: 1 }, { action: 1 }, { action: -1 }, { action: "0" }, { type: "guess" }]) {
    assert.equal(applyPaint(run, { ...correct, ...edit }, seed), run);
  }
  assert.equal(applyPaint(run,input(run,[17,18]),seed),run);
  for (const ended of [{ ...run, out: true }, { ...run, finishedAt: 0 }]) {
    assert.equal(applyPaint(ended,correct,seed),ended);
  }
  assert.deepEqual(run,newRun());
});

test("연속 드래그는 한 동작, 칠한 칸을 포함하는 재요청은 기존 상태 그대로", () => {
  const seed = 0;
  const run = newRun();
  const painted = applyPaint(run, input(run,[12,13,14,15,16,17]),seed);
  assert.equal(painted.index, 1);
  assert.equal(painted.value, 6);
  Object.freeze(painted.field);
  Object.freeze(painted);
  assert.equal(applyPaint(painted,input(painted,[18,12]),seed),painted);
  const diagonal = applyPaint(painted,input(painted,[18,25,32]),seed);
  assert.equal(diagonal.value,9);
  assert.equal(diagonal.index,2);
  assert.equal(paintBoard(painted,seed)[18],0);
  assert.notEqual(diagonal.field,painted.field);
});

test("시드별 8종 순환과 매 판 완성 보너스는 탭 순서·입력 묶음과 무관", () => {
  const starts = new Set();
  for (const seed of [0,1,17,128,0x7fffffff,0xffffffff]) {
    let taps = newRun(), drags = newRun(), score = 0;
    const masks = new Set();
    starts.add(paintPattern(taps,seed).mask);
    for (let round = 0; round < 40; round++) {
      const { mask } = paintPattern(taps,seed);
      if (round < 8) masks.add(mask);
      const cells = blankCells(taps,seed);
      assert.equal(mask.length,36);
      assert.ok(cells.length > 0 && cells.length < 36);
      assert.deepEqual(paintBoard(taps,seed),paintBoard(drags,seed));
      for (const c of cells.toReversed()) taps = applyPaint(taps,input(taps,[c]),seed);
      for (let i = 0; i < cells.length;) {
        let j = i+1;
        while (j < cells.length && cells[j] % 6 !== 0 && cells[j] === cells[j-1]+1) j++;
        drags = applyPaint(drags,input(drags,cells.slice(i,j)),seed);
        i = j;
      }
      score += cells.length + 10;
      for (const run of [taps,drags]) {
        assert.equal(run.value,score);
        assert.equal(paintPattern(run,seed).round,round+1);
        assert.ok(paintBoard(run,seed).every(n => n <= 0));
        assert.equal(run.out,false);
        assert.equal(run.finishedAt,null);
      }
    }
    assert.equal(masks.size,8);
    assert.ok(taps.index > drags.index);
  }
  assert.ok(starts.size>1);
});
