import type { Run } from "./engine";

export type SurvivalFrame = {
  survival: "wall" | "lava" | "zombie";
  size: number;
  players: { id: string; name: string; x: number; y: number; score: number; infected: boolean; stunMs: number }[];
  danger: number[];
  warning: number[];
  wave: number;
  nextMs: number;
};

type Actor = {
  id: string; name: string; online: boolean;
  x: number; y: number; dx: number; dy: number;
  safeMs: number; bonus: number; infected: boolean; stunUntil: number;
};

/** 서버의 절대 시각과 난수 진행 상태까지 함께 저장합니다. */
export type SurvivalState = {
  survival: SurvivalFrame["survival"];
  size: number;
  time: number;
  random: number;
  actors: Record<string, Actor>;
  pads: number[];
  danger: number[];
  warning: number[];
  wave: number;
  nextAt: number | null;
  wall: { side: number; row: number; gap: number };
};

const BOT = "survival-bot";
const STUN_MS = 1400;
const INFECTION_BONUS = 3;
const CONTACT = 0.85;
const active = (state: SurvivalState) => Object.values(state.actors).filter(actor => actor.online);
const score = (actor: Actor) => (Math.floor(actor.safeMs / 100) + actor.bonus * 10) / 10;
const cellOf = (size: number, actor: Actor) => Math.round(actor.y) * size + Math.round(actor.x);

function pick(state: SurvivalState, n: number): number {
  state.random = (Math.imul(state.random, 1664525) + 1013904223) >>> 0;
  return Math.floor(state.random / 4294967296 * n);
}

export function newSurvival(kind: SurvivalFrame["survival"], now: number, seed: number, count: number): SurvivalState {
  // 다섯 칸마다 통과할 수 있는 두 칸을 두고, 시작 위치 사이에는 한 칸씩 여유를 둡니다.
  const size = Math.max(10, Math.ceil(Math.sqrt(Math.min(500, Math.max(1, count))) * 2 / 5) * 5);
  const state: SurvivalState = {
    survival: kind, size, time: now, random: seed >>> 0, actors: {}, pads: [],
    danger: [], warning: [], wave: 1, nextAt: null,
    wall: { side: seed & 3, row: -1, gap: 0 },
  };
  for (let y = 0; y < size; y += 2) {
    for (let x = 0; x < size; x += 2) {
      const i = pick(state, state.pads.length + 1);
      state.pads.push(state.pads[i] ?? y * size + x);
      state.pads[i] = y * size + x;
    }
  }
  if (kind === "wall") startWall(state);
  if (kind === "lava") warnLava(state);
  return state;
}

function place(state: SurvivalState, actor: Actor, occupied: Set<number>): void {
  const { size, pads } = state;
  let cell = pads.find(c => !occupied.has(c));
  if (cell === undefined) {
    // 라운드 도중 시작 인원보다 더 많이 들어오는 경우에도 지도를 바꾸지 않습니다.
    cell = 0;
    while (cell < size * size && occupied.has(cell)) cell++;
    if (cell === size * size) cell = pads[pick(state, pads.length)];
  }
  actor.x = cell % size;
  actor.y = Math.floor(cell / size);
  occupied.add(cell);
}

function seedInfection(state: SurvivalState, actors: Actor[]): void {
  if (!actors.length || actors.some(actor => actor.infected)) return;
  const bot = state.actors[BOT];
  const first = bot ? (state.wave % 2 ? bot : actors.find(actor => actor !== bot)!) : actors[pick(state, actors.length)];
  first.infected = true;
}

export function syncSurvival(state: SurvivalState, online: { id: string; nickname: string }[]): void {
  const names = new Map(online.map(player => [player.id, player.nickname]));
  if (names.size === 1) names.set(BOT, "연습 봇");
  else delete state.actors[BOT];
  const occupied = new Set(state.danger);
  for (const actor of Object.values(state.actors)) {
    actor.online = names.has(actor.id);
    if (actor.online) occupied.add(cellOf(state.size, actor));
    else actor.dx = actor.dy = 0;
  }
  for (const [id, name] of names) {
    if (Object.hasOwn(state.actors, id)) {
      state.actors[id].name = name;
      continue;
    }
    const actor: Actor = {
      id, name, online: true, x: 0, y: 0, dx: 0, dy: 0,
      safeMs: 0, bonus: 0, infected: false, stunUntil: 0,
    };
    place(state, actor, occupied);
    state.actors[id] = actor;
  }
  if (state.survival === "zombie" && state.nextAt === null) seedInfection(state, active(state));
}

export function steerSurvival(state: SurvivalState, id: string, x: number, y: number): void {
  const actor = state.actors[id];
  if (!actor?.online || id === BOT || !Number.isFinite(x) || !Number.isFinite(y) || Math.abs(x) > 1 || Math.abs(y) > 1) return;
  const length = Math.max(1, Math.hypot(x, y));
  actor.dx = x / length;
  actor.dy = y / length;
}

/** 진행 방향 앞쪽 세 줄을 미리 표시해 확대 화면에서도 빈틈을 볼 수 있게 합니다. */
function wallCells(state: SurvivalState, row: number): number[] {
  const { size, wall } = state;
  if (row < 0 || row >= size) return [];
  const line = wall.side < 2 ? row : size - 1 - row;
  const cells: number[] = [];
  for (let i = 0; i < size; i++) {
    const lane = i % 5;
    if (lane === wall.gap || lane === wall.gap + 1) continue;
    cells.push(wall.side % 2 ? i * size + line : line * size + i);
  }
  return cells;
}

function showWall(state: SurvivalState): void {
  const row = state.wall.row;
  state.danger = wallCells(state, row);
  state.warning = [1, 2, 3].flatMap(offset => wallCells(state, row + offset));
  state.nextAt = state.time + (row < 0 ? 1200 : Math.max(180, 280 - 10 * (state.wave - 1)));
}

function startWall(state: SurvivalState): void {
  state.wall.row = -1;
  state.wall.gap = state.wave === 1 ? pick(state, 4) : (state.wall.gap + 1 + pick(state, 3)) % 4;
  showWall(state);
}

function warnLava(state: SurvivalState): void {
  const { size, wave } = state;
  const safeX = pick(state, 3), safeY = pick(state, 3);
  const percent = Math.min(78, 48 + (wave - 1) * 2);
  state.danger = [];
  state.warning = [];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      // 모든 3×3 영역에 최소 한 칸은 안전하게 남겨 둡니다.
      if (x % 3 === safeX && y % 3 === safeY) continue;
      if (pick(state, 100) < percent) state.warning.push(y * size + x);
    }
  }
  state.nextAt = state.time + Math.max(1000, 1800 - 50 * (wave - 1));
}

function transition(state: SurvivalState, actors: Actor[]): void {
  if (state.survival === "wall") {
    state.wall.row++;
    if (state.wall.row < state.size) return showWall(state);
    state.wave++;
    state.wall.side = (state.wall.side + 1) % 4;
    startWall(state);
  } else if (state.survival === "lava") {
    if (state.warning.length) {
      state.danger = state.warning;
      state.warning = [];
      state.nextAt = state.time + 900;
    } else {
      state.wave++;
      warnLava(state);
    }
  } else {
    state.wave++;
    state.nextAt = null;
    const occupied = new Set<number>();
    for (const actor of Object.values(state.actors)) {
      actor.infected = false;
      if (actor.online) place(state, actor, occupied);
    }
    seedInfection(state, actors);
  }
}

/** 한 시점에 여러 좀비가 닿으면 가장 가까운 한 명만 득점합니다. */
function spread(state: SurvivalState, actors: Actor[]): void {
  if (state.nextAt !== null || !actors.length) return;
  const sources = actors.filter(actor => actor.infected);
  for (const target of actors) {
    if (target.infected) continue;
    let closest = CONTACT * CONTACT;
    let source: Actor | undefined;
    for (const actor of sources) {
      const d = (actor.x - target.x) ** 2 + (actor.y - target.y) ** 2;
      if (d <= closest) {
        source = actor;
        closest = d;
      }
    }
    if (source) {
      target.infected = true;
      source.bonus += INFECTION_BONUS;
    }
  }
  if (actors.every(actor => actor.infected)) state.nextAt = state.time + 1200;
}

function guideBot(state: SurvivalState, bot: Actor, human: Actor): void {
  const { size, wall } = state;
  let dx = 0, dy = 0;
  if (state.survival === "zombie") {
    const direction = bot.infected ? 1 : -1;
    dx = direction * (human.x - bot.x);
    dy = direction * (human.y - bot.y);
  } else if (state.survival === "wall") {
    const pos = wall.side % 2 ? bot.y : bot.x;
    const delta = Math.floor(pos / 5) * 5 + wall.gap + 0.5 - pos;
    if (wall.side % 2) dy = delta;
    else dx = delta;
  } else {
    const unsafe = new Set(state.warning.length ? state.warning : state.danger);
    let best = Infinity;
    for (let cell = 0; cell < size * size; cell++) {
      if (unsafe.has(cell)) continue;
      const x = cell % size - bot.x, y = Math.floor(cell / size) - bot.y;
      const d = x * x + y * y;
      if (d < best) { best = d; dx = x; dy = y; }
    }
  }
  const length = Math.max(1, Math.hypot(dx, dy));
  bot.dx = dx / length;
  bot.dy = dy / length;
}

export function advanceSurvival(state: SurvivalState, until: number, runs: Record<string, Run>): void {
  if (!Number.isFinite(until) || until < state.time) return;
  const actors = active(state);
  const bot = state.actors[BOT], human = bot && actors.find(actor => actor !== bot);
  const clamp = (value: number) => Math.min(state.size - 1, Math.max(0, value));
  let danger = new Set(state.danger);
  // 지연된 틱도 예고·발동·기절 경계에서 나눠 처리하고 실제 생존 밀리초만 적립합니다.
  while (state.time < until) {
    const next = Math.min(until, state.time + 50, state.nextAt ?? Infinity);
    if (bot && human) guideBot(state, bot, human);
    for (const actor of actors) {
      const ms = next - Math.max(state.time, actor.stunUntil);
      if (ms <= 0) continue;
      if (!actor.infected) actor.safeMs += ms;
      const speed = (actor.infected ? 5.2 : 4.3) * (actor === bot ? 0.86 : 1);
      actor.x = clamp(actor.x + actor.dx * speed * ms / 1000);
      actor.y = clamp(actor.y + actor.dy * speed * ms / 1000);
    }
    state.time = next;
    // 벽과 선수가 서로 줄을 바꾸며 통과하지 않도록 이동 전·후의 벽을 모두 검사합니다.
    const previousWall = state.survival === "wall" && next === state.nextAt ? danger : null;
    if (next === state.nextAt) {
      transition(state, actors);
      danger = new Set(state.danger);
    }
    if (state.survival === "zombie") spread(state, actors);
    else if (danger.size || previousWall?.size) {
      for (const actor of actors) {
        const cell = cellOf(state.size, actor);
        if (actor.stunUntil <= next && (danger.has(cell) || previousWall?.has(cell))) actor.stunUntil = next + STUN_MS;
      }
    }
  }
  for (const actor of actors) {
    const run = runs[actor.id];
    if (!run || actor.id === BOT) continue;
    run.played = true;
    run.value = score(actor);
  }
}

export function survivalFrame(state: SurvivalState): SurvivalFrame {
  return {
    survival: state.survival, size: state.size, wave: state.wave,
    nextMs: state.nextAt === null ? 0 : Math.max(0, state.nextAt - state.time),
    danger: [...state.danger], warning: [...state.warning],
    players: active(state).map(actor => ({
      id: actor.id, name: actor.name, x: Math.round(actor.x * 100) / 100, y: Math.round(actor.y * 100) / 100,
      score: score(actor), infected: actor.infected, stunMs: Math.max(0, actor.stunUntil - state.time),
    })),
  };
}
