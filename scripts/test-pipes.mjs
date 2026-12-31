import test from "node:test";
import assert from "node:assert/strict";
import { applyPipes, pipeBoard, pipeFlow, turnPipe } from "../src/game/pipes.ts";

const fresh = () => ({ value: 0, index: 0, wrong: 0, played: false, out: false, finishedAt: null });
const press = (run, cell) => ({ type: "field", index: run.index, cells: [cell], action: 0 });

// 정답 경로를 참조하지 않고 직선과 곡선의 조합만으로 해답을 찾는다.
function solve(board) {
  const size = Math.sqrt(board.length);
  const used = new Set();
  function visit(i, from) {
    if (i < 0 || i >= board.length || used.has(i)) return;
    used.add(i);
    let piece = board[i];
    for (let turns = 0; turns < 4; turns++) {
      if (piece & from) {
        const to = piece ^ from;
        const moves = Array(turns).fill(i);
        if (i === board.length - 1 && to === 2) return moves;
        if (!(to === 2 && (i + 1) % size === 0 || to === 8 && i % size === 0)) {
          const tail = visit(i + ({1:-size, 2:1, 4:size, 8:-1})[to], ({1:4, 2:8, 4:1, 8:2})[to]);
          if (tail) return moves.concat(tail);
        }
      }
      piece = ((piece * 2) % 16) + (piece >= 8 ? 1 : 0);
    }
    used.delete(i);
  }
  return visit(0, 8);
}

test("새 판은 미완성이며 640개 시드와 난이도 조합을 실제 입력으로 풀 수 있다", () => {
  for (let seed = 0; seed < 64; seed++) {
    let run = fresh();
    for (let score = 0; score < 10; score++) {
      const board = run.field ?? pipeBoard(seed, 0);
      assert.deepEqual(board, pipeBoard(seed, score));
      assert.equal(board.length, score < 3 ? 9 : 16);
      assert.equal(pipeFlow(board).complete, false);
      assert.equal(pipeFlow(board).inlets[0], 8);
      const moves = solve(board);
      assert.ok(moves?.length);
      for (const cell of moves) {
        const previous = run;
        if (run.field) Object.freeze(run.field);
        run = applyPipes(Object.freeze(run), press(run, cell), seed);
        assert.equal(run.index, previous.index + 1);
        assert.equal(run.played, true);
      }
      assert.equal(run.value, score + 1);
      assert.equal(run.finishedAt, null);
    }
  }
});

test("잘못된 칸과 중복 입력, 여러 칸 동시 회전, 다른 조작, 종료 후 입력을 거부한다", () => {
  const run = fresh(), input = press(run, 0);
  for (const cells of [null, "0", [], [0, 1], [-1], [1.5], [9], [35]]) {
    assert.equal(applyPipes(run, { ...input, cells }, 123), run);
  }
  assert.equal(applyPipes(run, { ...input, action: 1 }, 123), run);
  const next = applyPipes(run, input, 123);
  assert.equal(applyPipes(next, input, 123), next);
  assert.deepEqual(next.field, turnPipe(pipeBoard(123, 0), 0));
  for (const done of [{ ...run, out: true }, { ...run, finishedAt: 0 }]) {
    assert.equal(applyPipes(done, input, 123), done);
  }
});

test("물을 새 행으로 넘기거나 출구 반대편에서 득점할 수 없다", () => {
  assert.equal(pipeFlow(Array(9).fill(10)).complete, false);
  const path = [10, 10, 12, 5, 5, 5, 5, 5, 3];
  assert.equal(pipeFlow(path).complete, true);
  assert.equal(pipeFlow(turnPipe(path, 8)).complete, false);
  assert.equal(pipeFlow(turnPipe(path, 0)).inlets.some(Boolean), false);
});
