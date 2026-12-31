import type { Run, GameInput } from "./engine";

type GardenInput = Extract<GameInput, { type: "field" }>;
type Crop = "weed" | "soil" | "flower";
export const GARDEN_COLUMNS = 4;
const size = GARDEN_COLUMNS * 3;

// 판 번호만 난수에 사용한다. 꽃을 건드리거나 다른 순서로 뽑아도 다음 밭은 같다.
function layout(seed: number, stage: number) {
  let state = (seed ^ Math.imul(stage + 1, 0x9e3779b1)) >>> 0;
  function pick(n: number) {
    state = (state + 0x6d2b79f5) >>> 0;
    let x = Math.imul(state ^ (state >>> 15), state | 1);
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    return ((x ^ (x >>> 14)) >>> 0) % n;
  }
  const order = Array.from({ length: size }, (_, i) => i);
  for (let i = size - 1; i > 0; i--) {
    const j = pick(i + 1);
    [order[i], order[j]] = [order[j], order[i]];
  }
  const total = 4 + pick(Math.min(stage + 1, 4));
  const flowers = 2 + pick(Math.min(stage + 1, 3));
  return { order, total, flowers };
}

// field = [완료한 판 수, 이번 판에서 처리한 칸의 비트 마스크, 연속 성공 수]
export function gardenBoard(run: Run, seed: number) {
  const [stage = 0, touched = 0, streak = 0] = run.field ?? [];
  const action = stage % 2;
  const { order, total, flowers } = layout(seed, stage);
  const cells: Crop[] = Array(size).fill(action ? "weed" : "soil");
  const targets: number[] = [];
  for (let i = 0; i < total; i++) {
    const cell = order[i];
    if (touched & (1 << cell)) continue;
    cells[cell] = action ? "soil" : "weed";
    targets.push(cell);
  }
  for (let i = total; i < total + flowers; i++) cells[order[i]] = "flower";
  return { stage, action, total, cells, targets, touched, streak };
}

export function applyGarden(run: Run, input: GardenInput, seed: number): Run {
  if (run.out || run.finishedAt !== null || input.type !== "field" || input.index !== run.index
      || !Array.isArray(input.cells) || input.cells.length !== 1) return run;
  const cell = input.cells[0];
  if (!Number.isInteger(cell) || cell < 0 || cell >= size) return run;
  const board = gardenBoard(run, seed);
  const bit = 1 << cell;
  if (input.action !== board.action || (board.touched & bit)) return run;
  const touched = board.touched | bit;
  if (board.cells[cell] === "flower") {
    return { ...run, played: true, index: run.index + 1, wrong: run.wrong + 1,
      value: Math.max(0, run.value - 5), field: [board.stage, touched, 0] };
  }
  if (!board.targets.includes(cell)) return run;
  const streak = board.streak + 1;
  const clear = board.targets.length === 1;
  const points = 10 + (streak % 3 === 0 ? 5 : 0) + (clear ? 20 : 0);
  return { ...run, played: true, index: run.index + 1, value: run.value + points,
    field: clear ? [board.stage + 1, 0, streak] : [board.stage, touched, streak] };
}
