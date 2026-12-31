import type { GameInput, Run } from "./engine";

export const FRUIT_SIDE = 6;
const count = FRUIT_SIDE ** 2;
const neighbors = Array.from({ length: count }, (_, i) => {
  const row = Math.floor(i / FRUIT_SIDE);
  const col = i % FRUIT_SIDE;
  const cells: number[] = [];
  if (row > 0) cells.push(i - FRUIT_SIDE);
  if (col > 0) cells.push(i - 1);
  if (col + 1 < FRUIT_SIDE) cells.push(i + 1);
  if (row + 1 < FRUIT_SIDE) cells.push(i + FRUIT_SIDE);
  return cells;
});

export function fruitBoard(seed: number, index: number): number[] {
  // 판마다 독립적인 수열을 사용해 이전 경로와 관계없이 같은 판을 받는다.
  let state = seed ^ Math.imul(index + 1, 0x85ebca6b);
  function pick(limit: number) {
    state = (state + 0x9e3779b9) | 0;
    let x = Math.imul(state ^ (state >>> 16), 0x21f0aaad);
    x = Math.imul(x ^ (x >>> 15), 0x735a2d97);
    return ((x ^ (x >>> 15)) >>> 0) % limit;
  }
  const board = Array.from({ length: count }, () => pick(5));
  // 무작위 직교 경로를 하나 심어 매 판 보너스까지 도전할 수 있게 한다.
  const path = [pick(count)];
  while (path.length < 5) {
    const options = neighbors[path[path.length - 1]].filter(i => !path.includes(i));
    if (!options.length) break; // 모서리를 둘러싸더라도 네 칸은 이미 연결됐다.
    const next = options[pick(options.length)];
    board[next] = board[path[0]];
    path.push(next);
  }
  return board;
}

export function findFruitPath(board: number[]): number[] {
  for (let i = 0; i < count; i++) {
    const same = neighbors[i].filter(j => board[i] === board[j]);
    if (same.length >= 2) return [same[0], i, same[1]];
  }
  return [];
}

export function canJoinFruit(board: number[], from: number, to: number) {
  return board[from] === board[to] && neighbors[from].includes(to);
}

export function fruitScore(length: number) {
  return length < 3 ? 0 : length * 10 + (length - 3) * 5;
}

export function applyFruit(run: Run, input: Extract<GameInput, {type: "field"}>, seed: number): Run {
  if (run.out || run.finishedAt !== null || input.index !== run.index || input.action !== 0) return run;
  const { cells } = input;
  if (!Array.isArray(cells) || cells.length < 3 || cells.length > count) return run;
  const board = fruitBoard(seed, run.index);
  const used = new Set<number>();
  for (const cell of cells) {
    if (!Number.isInteger(cell) || cell < 0 || cell >= count || used.has(cell)) return run;
    if (used.size && !canJoinFruit(board, cells[used.size - 1], cell)) return run;
    used.add(cell);
  }
  return { ...run, index: run.index + 1, played: true, value: run.value + fruitScore(cells.length) };
}
