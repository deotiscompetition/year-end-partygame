import type { Run, GameInput } from "./engine";

export const PAINT_SIZE = 6;
export const PAINT_BONUS = 10;
const area = PAINT_SIZE ** 2;

// 0은 마스킹 테이프, 나머지는 타일마다 드러나는 물감의 색 번호.
const patterns = [
  ["044440", "004400", "111112", "131312", "013120", "001200"], // 딸기
  ["003300", "033330", "035530", "035530", "113311", "106601"], // 로켓
  ["011110", "131131", "111111", "113311", "037730", "033330"], // 버섯
  ["010010", "131111", "111112", "111122", "011220", "001200"], // 하트
  ["606606", "666666", "665566", "666666", "033330", "066660"], // 왕관
  ["400004", "440044", "444444", "474474", "433334", "044440"], // 고양이
  ["006600", "066760", "006611", "666660", "566650", "055550"], // 오리
  ["001100", "011110", "117171", "111111", "033330", "004400"], // 수박
] as const;

// field = [완성한 판 수, 앞 18칸 비트, 뒤 18칸 비트]. 드래그를 몇 번에 나눠도 같은 판을 받는다.
export function paintPattern(run: Run, seed: number) {
  const round = run.field?.[0] ?? 0;
  const mix = Math.imul(seed ^ (seed >>> 16), 0x9e3779b1) >>> 0;
  // 8종을 중복 없이 모두 거치는 홀수 간격.
  const id = (mix + round * (1 + 2 * ((mix >>> 16) & 3))) % patterns.length;
  return { round, id, mask: patterns[id].join("") };
}

/** -1 장애물, 0 빈 타일, 양수는 이미 칠한 색 번호. */
export function paintBoard(run: Run, seed: number): number[] {
  const { mask } = paintPattern(run, seed);
  return Array.from(mask, (color, cell) => {
    if (color === "0") return -1;
    const bits = run.field?.[cell < 18 ? 1 : 2] ?? 0;
    return bits & (1 << (cell % 18)) ? Number(color) : 0;
  });
}

export function applyPaint(run: Run, input: Extract<GameInput, { type: "field" }>, seed: number): Run {
  if (run.out || run.finishedAt !== null || input.type !== "field" || input.action !== 0 ||
      input.index !== run.index || !Array.isArray(input.cells) || !input.cells.length || input.cells.length > area) return run;

  const board = paintBoard(run, seed);
  const field = run.field ? [...run.field] : [0, 0, 0];
  let last = -1;
  for (const cell of input.cells) {
    if (!Number.isInteger(cell) || cell < 0 || cell >= area || board[cell] !== 0) return run;
    // 한 입력 안에서 벽을 건너뛰거나 행 끝에서 다음 행 처음으로 순간 이동할 수 없다.
    if (last >= 0 && (Math.abs(cell % PAINT_SIZE - last % PAINT_SIZE) > 1 ||
        Math.abs(Math.floor(cell / PAINT_SIZE) - Math.floor(last / PAINT_SIZE)) > 1)) return run;
    board[cell] = 1;
    field[cell < 18 ? 1 : 2] |= 1 << (cell % 18);
    last = cell;
  }
  const complete = !board.includes(0);
  return {
    ...run, played: true, index: run.index + 1,
    field: complete ? [field[0] + 1, 0, 0] : field,
    value: run.value + input.cells.length + (complete ? PAINT_BONUS : 0),
  };
}
