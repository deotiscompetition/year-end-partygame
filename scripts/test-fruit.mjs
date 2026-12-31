import assert from "node:assert/strict";
import test from "node:test";
import { applyInput, newRun } from "../src/game/engine.ts";
import { applyFruit, findFruitPath, fruitBoard, fruitScore } from "../src/game/fruit.ts";

const submit = (cells, index = 0, action = 0) => Object.freeze({ type: "field", index, action, cells: Object.freeze(cells) });
const adjacent = (a, b) => Math.abs(a % 6 - b % 6) + Math.abs(Math.floor(a / 6) - Math.floor(b / 6)) === 1;

function bonusPath(board, path = []) {
  if (path.length === 4) return path;
  const prev = path.at(-1);
  for (let i = 0; i < board.length; i++) {
    if (path.includes(i) || (path.length && (board[prev] !== board[i] || !adjacent(prev, i)))) continue;
    const result = bonusPath(board, [...path, i]);
    if (result) return result;
  }
}

test("같은 시드와 순번은 같은 판, 2,000개 보드에서 수확 가능한 연결 보장", () => {
  for (const seed of [0, 57, -1, 4294967295]) {
    for (let i = 0; i < 500; i++) {
      const board = fruitBoard(seed, i);
      assert.deepEqual(board, fruitBoard(seed, i));
      assert.equal(board.length, 36);
      assert.ok(board.every(n => Number.isInteger(n) && n >= 0 && n < 5));
      const path = findFruitPath(board);
      assert.equal(path.length, 3);
      assert.equal(new Set(path).size, 3);
      assert.ok(path.every((n, j) => board[n] === board[path[0]] && (!j || adjacent(n, path[j - 1]))));
      assert.ok(bonusPath(board));
    }
  }
  assert.notDeepEqual(fruitBoard(88, 0), fruitBoard(88, 1));
  assert.notDeepEqual(fruitBoard(0, 1), fruitBoard(1, 1));
});

test("수확 점수와 길이 보너스, 양방향 수확 및 재전송 무시", () => {
  const seed = 12;
  const anchor = Object.freeze(newRun());
  const board = fruitBoard(seed, 0);
  const path = findFruitPath(board);
  const harvested = applyFruit(anchor, submit(path), seed);
  assert.deepEqual(harvested, { ...anchor, index: 1, value: 30, played: true });
  assert.deepEqual(applyFruit(anchor, submit([...path].reverse()), seed), harvested);
  assert.equal(applyFruit(anchor, submit(bonusPath(board)), seed).value, 45);
  assert.equal(applyFruit(harvested, submit(path), seed), harvested);
  assert.deepEqual([0, 2, 3, 4, 5].map(fruitScore), [0, 0, 30, 45, 60]);
  let run = harvested;
  for (let i = 1; i <= 100; i++) {
    const next = applyFruit(Object.freeze(run), submit(findFruitPath(fruitBoard(seed, i)), i), seed);
    assert.deepEqual(next, { ...run, value: 30 * (i + 1), index: i + 1 });
    run = next;
  }
});

test("공용 엔진에서 같은 연결을 두 번 보내도 한 번만 수확하고 다른 종류를 섞으면 무시", () => {
  const def = { id:"fruit", kind:"field" };
  const seed = 42;
  const board = fruitBoard(seed, 0);
  const run = Object.freeze(newRun());
  const input = submit(findFruitPath(board));
  const first = applyInput(def, run, input, seed, 2000, 1000);
  assert.equal(first.value, 30);
  assert.equal(applyInput(def, first, input, seed, 2100, 1000), first);
  const start = board.findIndex((n,i) => i % 6 <= 3 && n !== board[i+1]);
  assert.ok(start >= 0);
  assert.equal(applyInput(def, run, submit([start,start+1,start+2]), seed, 2000, 1000), run);
});

test("반복·다른 종류·대각선·행 경계·임의 동작·끝난 판은 모두 무시", () => {
  const run = Object.freeze(newRun());
  const seed = 12;
  const board = fruitBoard(seed, 0);
  const path = findFruitPath(board);
  const [a,b,c] = path;
  const other = board.findIndex(n => n !== board[a]);
  for (const cells of [[], [a], [a,b], [a,b,a], [a,b,c,b], [a,b,other], [a,1.25,c],
    [a,-1,c], [36,b,c], [a,NaN,c], [a,"1",c], Array(37).fill(a)]) {
    assert.equal(applyFruit(run,submit(cells),seed),run);
  }
  for (const action of [1, 7, undefined, "0", null]) {
    assert.equal(applyFruit(run,{ ...submit(path), action },seed),run);
  }
  for (const cells of [[5,6,7], [0,7,8], [1,3,4]]) {
    let challenge = 0;
    while (challenge < 1000 && new Set(cells.map(i => fruitBoard(challenge,0)[i])).size !== 1) challenge++;
    assert.ok(challenge < 1000);
    assert.equal(applyFruit(run,submit(cells),challenge),run);
  }
  for (const end of [{ out: true }, { finishedAt: 40 }]) {
    const closed = Object.freeze({ ...run, ...end });
    assert.equal(applyFruit(closed,submit(path),seed),closed);
  }
});
