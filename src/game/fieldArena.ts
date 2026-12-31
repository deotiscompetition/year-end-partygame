import type { Run } from "./engine";

export type FieldKind = "paint" | "territory" | "garden" | "fruit" | "pipes";
type Aim = { x: number; y: number; angle: number; pitch: number };
type Player = Aim & { id: string; name: string; side: number; score: number; combo: number; actionAt: number };
export type FieldFrame = {
  field: FieldKind; size: number; time: number; players: Player[]; cells: number[]; owners: number[]; board: number;
};
type Actor = Player & {
  online: boolean; dx: number; dy: number; until: number; active: boolean; nextAction: number;
  lastFruit: number; lastPoint: number;
};
export type FieldState = Omit<FieldFrame, "players"> & {
  actors: Record<string, Actor>; seed: number; holders: string[]; remaining: number;
};
type Surface = Pick<FieldFrame, "field" | "size" | "cells" | "owners">;

const eye = .83;
const cooldown = { paint: 125, territory: 500, garden: 325, fruit: 300, pipes: 375 };
const clamp = (n: number, low: number, high: number) => Math.max(low, Math.min(high, n));

// 바닥 뒤로 북·동·남·서 면, 각 면은 아래부터 3단. 반대편도 좌표 증가 순이다.
export function wallIndex(size: number, face: number, layer: number, along: number) {
  return size * size + (face * 3 + layer) * size + along;
}

/** 눈높이에서 조준선을 쏘아 처음 닿는 바닥 또는 벽을 찾는다. y는 장면의 z 좌표다. */
export function fieldAim(size: number, { x, y, angle, pitch }: Aim) {
  const dx = Math.sin(angle), dy = -Math.cos(angle);
  const tx = dx === 0 ? Infinity : ((dx > 0 ? size : 0) - x) / dx;
  const ty = dy === 0 ? Infinity : ((dy > 0 ? size : 0) - y) / dy;
  const slope = Math.tan(pitch);
  const floor = slope < 0 ? -eye / slope : Infinity;
  const d = Math.min(tx, ty, floor);
  const px = clamp(x + d * dx, 0, size), py = clamp(y + d * dy, 0, size);
  const ix = Math.min(size - 1, Math.floor(px)), iy = Math.min(size - 1, Math.floor(py));
  if (d === floor) return { index: iy * size + ix, x: px, y: py, height: 0 };
  const height = eye + slope * d;
  if (height >= 3) return null;
  const face = tx < ty ? (dx > 0 ? 1 : 3) : (dy > 0 ? 2 : 0);
  return { index: wallIndex(size, face, Math.floor(height), tx < ty ? iy : ix), x: px, y: py, height };
}

/** 화면의 조준 표시와 서버의 실제 판정이 같은 규칙을 쓴다. */
export function fieldTarget(frame: Surface, player: Aim & { side: number }): number {
  const { size, cells, field, owners } = frame;
  const { x, y, angle, pitch } = player;
  if (field === "paint") return fieldAim(size, player)?.index ?? -1;
  const here = Math.floor(y) * size + Math.floor(x);
  if (field === "territory") return owners[here] === 0 ? here : -1;

  const distance = pitch < -.6 ? Math.min(1, -eye / Math.tan(pitch)) : 1;
  const dx = Math.sin(angle), dy = -Math.cos(angle);
  let target = -1, best = Infinity;
  for (let j = Math.max(0, Math.floor(y - 1)); j <= Math.min(size - 1, Math.floor(y + 1)); j++) {
    for (let i = Math.max(0, Math.floor(x - 1)); i <= Math.min(size - 1, Math.floor(x + 1)); i++) {
      const cell = j * size + i, value = cells[cell];
      if (field === "garden" ? value === 2 : field === "fruit" ? !value : value !== 5) continue;
      const a = i + .5 - x, b = j + .5 - y;
      if (a * a + b * b > 2.25 || (a * dx + b * dy < -.35 && cell !== here)) continue;
      const error = (a - dx * distance) ** 2 + (b - dy * distance) ** 2;
      if (error < best) { best = error; target = cell; }
    }
  }
  return target;
}

function fill(s: FieldState) {
  const n = s.size;
  let seed = s.seed ^ Math.imul(s.board, 0x9e3779b1);
  const random = (limit: number) => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return Math.floor(seed / 0x100000000 * limit);
  };
  s.cells.fill(0);
  s.owners.fill(0);
  s.holders.fill("");
  s.remaining = n * n;
  switch (s.field) {
    case "paint": break;
    case "territory":
      for (let start = 0; start < n * n; start += 9) {
        s.cells[start + random(Math.min(9, n * n - start))] = 1;
      }
      break;
    case "garden":
      for (let i = 0; i < s.cells.length; i++) s.cells[i] = random(3) ? 1 : 0;
      break;
    case "fruit":
      // 같은 과일을 잇기 쉽도록 두 칸씩 작은 군락을 만든다.
      for (let j = 0; j < n; j += 2) for (let i = 0; i < n; i += 2) {
        const fruit = 1 + random(5);
        for (let y = j; y < Math.min(n, j + 2); y++) for (let x = i; x < Math.min(n, i + 2); x++) {
          s.cells[y * n + x] = fruit;
        }
      }
      break;
    case "pipes":
      // 각 행에 독립적인 샘. 5=세로, 10=가로, 16=급수 완료 비트.
      s.remaining = n;
      for (let start = 0; start < n * n; start += n) {
        s.cells.fill(10, start, start + n);
        const first = start + 1 + random(3);
        s.cells.fill(26, start, first);
        for (let i = first; i < start + n - 1; i += 2 + random(3)) s.cells[i] = 5;
      }
      break;
  }
}

export function newField(kind: FieldKind, now: number, seed: number, count: number): FieldState {
  const size = clamp(Math.ceil(4 * Math.sqrt(Math.max(1, count))), 10, 28);
  const length = size * size + (kind === "paint" ? 12 * size : 0);
  const state: FieldState = {
    field: kind, size, time: now, seed, board: 1, remaining: 0, actors: {},
    cells: Array(length), owners: Array(length), holders: Array(length),
  };
  fill(state);
  return state;
}

export function syncField(s: FieldState, online: { id: string; nickname: string; side: number }[]) {
  const present = new Set(online.map(p => p.id));
  const used = new Set<number>();
  const n = s.size;
  for (const a of Object.values(s.actors)) {
    a.online = present.has(a.id);
    if (a.online) used.add(Math.floor(a.y) * n + Math.floor(a.x));
    else { a.active = false; a.until = s.time; a.dx = a.dy = 0; }
  }
  // 실제 접속한 사람만 배치한다. 중앙 근처에서 시작하되 격자 간격을 두어 시야를 확보한다.
  let slots: number[] | undefined;
  for (const { id, nickname, side } of online) {
    const a = s.actors[id];
    if (a) { a.name = nickname; a.side = side; continue; }
    if (!slots) {
      const stride = clamp(Math.floor(n / Math.ceil(Math.sqrt(online.length))), 1, 3);
      const center = Math.floor(n / 2);
      const cost = (cell: number) => {
        const x = cell % n - center, y = Math.floor(cell / n) - center;
        return x * x + y * y + (x % stride || y % stride ? n * n : 0);
      };
      slots = Array.from({ length: n * n }, (_, i) => i).filter(i => !used.has(i)).sort((a, b) => cost(b) - cost(a));
    }
    // 소규모 경기는 중앙을 바라보는 원형 배치로 시작해 첫 화면에서 다른 선수가 보이게 한다.
    if (online.length <= 8 && slots.length) {
      const bearing = (Object.keys(s.actors).length * 2 * Math.PI) / online.length;
      const px = n * (.5 + .32 * Math.sin(bearing)), py = n * (.5 + .32 * Math.cos(bearing));
      const dist = (cell:number) => Math.hypot(cell%n+.5-px, Math.floor(cell/n)+.5-py);
      slots.sort((a,b)=>dist(b)-dist(a));
    }
    const slot = slots.pop() ?? Object.keys(s.actors).length % (n * n);
    const x = slot % n + .5, y = Math.floor(slot / n) + .5;
    s.actors[id] = {
      id, name: nickname, x, y, side, angle: Math.atan2(n / 2 - x, y - n / 2),
      pitch: s.field === "paint" ? -.165 : -.315, online: true,
      score: 0, combo: 0, actionAt: 0, active: false, nextAction: s.time, until: s.time,
      dx: 0, dy: 0, lastFruit: 0, lastPoint: 0,
    };
  }
}

function gain(s: FieldState, a: Actor, points: number) {
  if (s.time - a.lastPoint > 3000) a.combo = 0;
  a.lastPoint = s.time;
  a.combo++;
  a.score += points;
}

function occupy(s: FieldState, a: Actor, cell: number) {
  const prev = s.actors[s.holders[cell]];
  if (prev) prev.score--;
  gain(s, a, 1);
  s.owners[cell] = a.side;
  s.holders[cell] = a.id;
}

function enclose(s: FieldState, a: Actor, cell: number) {
  const n = s.size;
  occupy(s, a, cell);
  s.remaining--;
  if (s.cells[cell] === 1) a.score += 2;
  // 포위로 바뀐 칸은 땅 점수만 이전한다. 보석 보너스는 최초 획득자에게 남는다.
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    let x = cell % n + dx, y = Math.floor(cell / n) + dy;
    const line: number[] = [];
    while (x >= 0 && x < n && y >= 0 && y < n) {
      const index = y * n + x;
      if (!s.owners[index]) break;
      if (s.owners[index] === a.side) {
        for (const pos of line) occupy(s, a, pos);
        break;
      }
      line.push(index);
      x += dx;
      y += dy;
    }
  }
}

function water(s: FieldState, a: Actor, cell: number) {
  s.cells[cell] = 10;
  s.holders[cell] = a.id;
  s.owners[cell] = a.side;
  const end = cell - cell % s.size + s.size;
  // 나중에 상류가 연결돼도 하류를 먼저 고친 사람이 그 칸의 득점을 받는다.
  if (!(s.cells[cell - 1] & 16)) return;
  for (let i = cell; i < end; i++) {
    if (s.cells[i] !== 10) return;
    const contributor = s.actors[s.holders[i]] ?? a;
    s.cells[i] |= 16;
    s.owners[i] = contributor.side;
    gain(s, contributor, 1);
  }
  s.remaining--;
  a.score += 5;
}

function act(s: FieldState, a: Actor) {
  const cell = fieldTarget(s, a);
  a.nextAction = s.time + cooldown[s.field];
  if (cell === -1 && s.field !== "paint") return;
  a.actionAt = s.time;
  switch (s.field) {
    case "paint":
      if (cell >= 0 && s.owners[cell] !== a.side) occupy(s, a, cell);
      break;
    case "territory":
      enclose(s, a, cell);
      break;
    case "garden":
      if (s.cells[cell] === 1) s.cells[cell] = 0;
      else { s.cells[cell] = 2; s.remaining--; }
      s.owners[cell] = a.side;
      gain(s, a, 1);
      break;
    case "fruit":
      if (a.lastFruit !== s.cells[cell] || s.time - a.lastPoint > 3000) a.combo = 0;
      a.lastFruit = s.cells[cell];
      s.cells[cell] = 0;
      s.owners[cell] = a.side;
      gain(s, a, Math.min(5, a.combo + 1));
      s.remaining--;
      break;
    case "pipes":
      water(s, a, cell);
      break;
  }
  if (s.remaining === 0) {
    s.board++;
    fill(s);
  }
}

export function steerField(s: FieldState, id: string, x: number, y: number, angle: number, active: boolean, pitch = 0) {
  const a = s.actors[id];
  if (!a?.online || ![x, y, angle, pitch].every(Number.isFinite)) return;
  const length = Math.max(1, Math.hypot(x, y));
  a.dx = x / length;
  a.dy = y / length;
  a.angle = Math.atan2(Math.sin(angle), Math.cos(angle));
  a.pitch = clamp(pitch, -Math.PI / 2, Math.PI / 2);
  a.until = s.time + 500;
  a.active = active;
  // 두 서버 틱 사이에 눌렀다 놓은 경우도 한 번 반영한다.
  if (active && s.time >= a.nextAction) act(s, a);
}

export function advanceField(s: FieldState, until: number, runs: Record<string, Run>) {
  const actors = Object.values(s.actors);
  // 다음 행동 시각으로 바로 이동해 서버 틱 간격과 무관하게 같은 횟수로 발사한다.
  while (s.time < until) {
    let end = until;
    for (const a of actors) {
      if (a.online && a.active && a.nextAction < a.until) end = Math.min(end, a.nextAction);
    }
    for (const a of actors) {
      if (!a.online || a.until <= s.time) continue;
      const length = (Math.min(a.until, end) - s.time) * .0035;
      a.x = clamp(a.x + length * a.dx, .2, s.size - .2);
      a.y = clamp(a.y + length * a.dy, .2, s.size - .2);
    }
    s.time = end;
    for (const a of actors) {
      if (!a.online) continue;
      if (end >= a.until) a.active = false;
      if (a.active && end >= a.nextAction) act(s, a);
      if (end - a.lastPoint > 3000) a.combo = 0;
    }
  }
  for (const a of actors) {
    const run = runs[a.id];
    if (!run) continue;
    if (a.online) run.played = true;
    run.value = a.score;
  }
}

export function fieldFrame(s: FieldState): FieldFrame {
  const players = Object.values(s.actors).filter(a => a.online).map(a => ({
    id: a.id, name: a.name, x: a.x, y: a.y, side: a.side, angle: a.angle, pitch: a.pitch,
    score: a.score, combo: a.combo, actionAt: a.actionAt,
  })).sort((a, b) => b.score - a.score);
  return { field: s.field, size: s.size, time: s.time, players, cells: s.cells.slice(), owners: s.owners.slice(), board: s.board };
}
