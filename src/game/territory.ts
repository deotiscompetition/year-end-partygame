import type { Run } from "./engine";

// 0은 빈 땅, 양수는 개인 자리 번호 또는 조 번호. 전송할 때 참가자 ID는 제외한다.
export type LandView = { size: number; board: number; cells: number[]; gems: number[] };
export type Territory = LandView & { holders: string[]; last: Record<string, number> };
export const CLAIM_MS = 500;

function treasures(size: number, board: number) {
  // 각 구역을 바꾸며 보석을 하나씩 놓는다.
  const jewels: number[] = [];
  for (let y = 0; y < size - 1; y += 3) {
    for (let x = 0; x < size - 1; x += 3) {
      const n = board * 7 + x * 5 + y;
      jewels.push((y + n % Math.min(3, size - y)) * size + x + Math.floor(n / 3) % Math.min(3, size - x));
    }
  }
  return jewels;
}

export function newTerritory(count: number, board = 1): Territory {
  const size = count <= 4 ? 6 : count <= 12 ? 8 : 10;
  return { size, board, cells: Array(size * size).fill(0), gems: treasures(size, board),
    holders: Array(size * size).fill(""), last: {} };
}

export function landView({ size, board, cells, gems }: Territory): LandView {
  return { size, board, cells, gems };
}

// 새 깃발과 같은 색 깃발 사이에 낀 적 땅을 네 방향으로 뒤집는다.
export function enclosed(land: LandView, side: number, cell: number) {
  const { size, cells } = land;
  const captured: number[] = [];
  for (const [dx, dy] of [[1,0],[-1,0],[0,1],[0,-1]]) {
    const line: number[] = [];
    let x = cell % size + dx, y = Math.floor(cell / size) + dy;
    while (x >= 0 && x < size && y >= 0 && y < size) {
      const pos = y * size + x;
      if (!cells[pos]) break;
      if (cells[pos] === side) { captured.push(...line); break; }
      line.push(pos);
      x += dx;
      y += dy;
    }
  }
  return captured;
}

export function claim(land: Territory, runs: Record<string, Run>, player: string, side: number,
  board: number, cell: number, now: number, count: number) {
  const run = runs[player];
  if (!run || !Number.isInteger(side) || side < 1 || !Number.isInteger(cell) ||
    board !== land.board || land.cells[cell] !== 0 || now - (land.last[player] ?? -Infinity) < CLAIM_MS) return false;
  const flipped = enclosed(land, side, cell);
  land.last[player] = now;
  run.played = true;
  run.value += 1 + flipped.length + (land.gems.includes(cell) ? 2 : 0);
  for (const pos of flipped) runs[land.holders[pos]].value -= 1;
  for (const pos of [cell, ...flipped]) {
    land.cells[pos] = side;
    land.holders[pos] = player;
  }
  if (!land.cells.includes(0)) {
    // 완성한 판은 점수를 확정하고, 연속 입력의 재사용을 막기 위해 쿨다운을 유지한다.
    Object.assign(land, newTerritory(count, board + 1), { last: land.last });
  }
  return true;
}
