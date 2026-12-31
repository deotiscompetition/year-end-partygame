import type { GameInput, Run } from "./engine";

// 시계 방향으로 네 비트를 배치해 입구와 출구를 함께 회전한다.
const UP = 1, RIGHT = 2, DOWN = 4, LEFT = 8;
const opposite = (port: number) => ((port << 2) | (port >> 2)) & 15;
const rotate = (mask: number) => ((mask << 1) | (mask >> 3)) & 15;
const pieces = [UP | DOWN, LEFT | RIGHT, UP | RIGHT, RIGHT | DOWN, DOWN | LEFT, LEFT | UP];

export function pipeBoard(seed: number, score: number) {
  const side = score < 3 ? 3 : 4;
  let state = (seed ^ Math.imul(score + 1, 0x9e3779b9)) >>> 0;
  const pick = (limit: number) => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return Math.floor(state / 0x100000000 * limit);
  };
  const board = Array.from({ length: side * side }, () => pieces[pick(pieces.length)]);
  // 해답 경로부터 만든다. 큰 판에서는 빈 두 칸을 우회하는 굽이도 만든다.
  const path = [0];
  while (path.at(-1)! < board.length - 1) {
    const pos = path.at(-1)!;
    const right = side - 1 - pos % side;
    const down = side - 1 - Math.floor(pos / side);
    path.push(pos + (pick(right + down) < right ? 1 : side));
  }
  if (side === 4) {
    const index = pick(path.length - 1);
    const a = path[index], b = path[index + 1];
    for (const offset of b === a + 1 ? [side, -side] : [1, -1]) {
      if (offset === 1 && a % side === side - 1 || offset === -1 && a % side === 0) continue;
      if ([a + offset, b + offset].every(i => i >= 0 && i < board.length && !path.includes(i))) {
        path.splice(index + 1, 0, a + offset, b + offset);
        break;
      }
    }
  }
  function port(diff: number) {
    return diff === 1 ? RIGHT : diff === -1 ? LEFT : diff === side ? DOWN : UP;
  }
  path.forEach((pos, i) => {
    const inlet = i ? port(path[i - 1] - pos) : LEFT;
    const outlet = i + 1 < path.length ? port(path[i + 1] - pos) : RIGHT;
    board[pos] = inlet | outlet;
  });
  // 샘은 열어 두되 처음 섞는 칸의 입구를 반드시 어긋나게 한다.
  // 첫 판은 한두 번만 회전하면 꽃에 물을 줄 수 있다.
  const mistakes = Math.min(1 + score, path.length - 1, 6);
  const first = 1 + pick(path.length - mistakes);
  for (let i = first; i < first + mistakes; i++) {
    const pos = path[i];
    const inlet = port(path[i - 1] - pos);
    const original = board[pos];
    if (i === first) {
      const almost = rotate(rotate(rotate(original)));
      board[pos] = (almost & inlet) ? opposite(original) : almost;
    } else {
      const turns = (original === 5 || original === 10) ? 1 : 1 + pick(3);
      for (let t = 0; t < turns; t++) board[pos] = rotate(board[pos]);
    }
  }
  return board;
}

export function turnPipe(board: number[], position: number) {
  const next = board.slice();
  next[position] = rotate(board[position]);
  return next;
}

// 물이 들어오는 방향에 맞춰 각 칸의 물줄기가 흐르게 한다.
export function pipeFlow(board: number[]) {
  const side = Math.sqrt(board.length);
  const inlets: number[] = Array(board.length).fill(0);
  let cell = 0, inlet = LEFT;
  while ((board[cell] & inlet) && !inlets[cell]) {
    inlets[cell] = inlet;
    const outlet = board[cell] ^ inlet;
    if (outlet === RIGHT && cell % side === side - 1) return { inlets, complete: cell === board.length - 1 };
    if (outlet === LEFT && cell % side === 0) break;
    cell += outlet === UP ? -side : outlet === DOWN ? side : outlet === LEFT ? -1 : 1;
    inlet = opposite(outlet);
  }
  return { inlets, complete: false };
}

export function applyPipes(run: Run, input: Extract<GameInput, { type: "field" }>, seed: number): Run {
  if (run.out || run.finishedAt !== null || input.index !== run.index || input.action !== 0 ||
    !Array.isArray(input.cells) || input.cells.length !== 1) return run;
  const cell = input.cells[0];
  const board = run.field ?? pipeBoard(seed, run.value);
  if (!Number.isInteger(cell) || cell < 0 || cell >= board.length) return run;
  const next = turnPipe(board, cell);
  const solved = pipeFlow(next).complete;
  return {
    ...run, played: true, index: run.index + 1, value: run.value + Number(solved),
    field: solved ? pipeBoard(seed, run.value + 1) : next,
  };
}
