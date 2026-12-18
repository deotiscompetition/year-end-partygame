import type { Run } from "./engine";

type ItemKind = "speed" | "capacity" | "power" | "ride";
type Point = { x: number; y: number };

export type WaterFrame = {
  size: number;
  players: {
    id: string; name: string; x: number; y: number; speed: number; capacity: number; power: number;
    score: number; shield: boolean; ride: boolean; hp: number; trappedMs: number;
    moving?: boolean; blocking: boolean; blockCooldownMs: number; dx: number; dy: number;
  }[];
  walls: number[];
  crates: number[];
  items: { cell: number; kind: ItemKind }[];
  bombs: { cell: number; ms: number; owner: string; x: number; y: number }[];
  splashes: number[];
};

type Actor = Omit<WaterFrame["players"][number], "shield" | "trappedMs" | "blocking" | "blockCooldownMs"> & {
  online: boolean; mx: number; my: number;
  shieldUntil: number; trappedUntil: number; blockUntil: number; blockReadyAt: number;
};
type Throw = Point & { owner: string; dx: number; dy: number; until: number };

/** 시각은 모두 서버 기준 밀리초입니다. 난수와 봇 타이머도 함께 저장합니다. */
export type WaterState = {
  time: number; random: number; size: number;
  walls: number[]; crates: number[]; pads: number[]; nextPad: number; nextItem: number;
  actors: Record<string, Actor>;
  items: WaterFrame["items"];
  bombs: Throw[];
  splashes: { cell: number; until: number }[];
  botThinkAt: number; botThrowAt: number;
};

const BOT = "water-bot";
const ITEMS: ItemKind[] = ["speed", "capacity", "power", "ride"];
const THROW_SPEED = 8;
const COOLDOWN = 2000;
const cellOf = (size: number, point: Point) => Math.round(point.y) * size + Math.round(point.x);
const center = (size: number, cell: number) => ({ x: cell % size, y: Math.floor(cell / size) });
const active = (state: WaterState) => Object.values(state.actors).filter(actor => actor.online);
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const range = (actor: Actor) => 4 + actor.power;
const outside = (size: number, x: number, y: number) => x < 0 || y < 0 || x > size - 1 || y > size - 1;

function pick(state: WaterState, n: number): number {
  state.random = (Math.imul(state.random, 1664525) + 1013904223) >>> 0;
  return Math.floor(state.random / 4294967296 * n);
}

export function newWater(now: number, seed: number, count: number): WaterState {
  const state: WaterState = {
    time: now, random: seed >>> 0, size: 1, pads: [], walls: [], crates: [], nextPad: 0, nextItem: 0,
    actors: {}, items: [], bombs: [], splashes: [], botThinkAt: now, botThrowAt: now + 650,
  };
  grow(state, count);
  state.nextItem = pick(state, ITEMS.length);
  return state;
}

/** 중도 입장 시 오른쪽·아래쪽으로만 확장합니다. 기존 좌표와 파괴된 상자를 그대로 둡니다. */
function grow(state: WaterState, count: number): void {
  const old = state.size;
  const size = (Math.ceil(Math.sqrt(Math.max(1, Math.min(500, count)))) + 2) * 3 + 1;
  if (size <= old) return;
  const reindex = (cell: number) => Math.floor(cell / old) * size + cell % old;
  state.size = size;
  state.pads = state.pads.map(reindex);
  state.walls = state.walls.map(reindex);
  state.crates = state.crates.map(reindex);
  for (const item of state.items) item.cell = reindex(item.cell);
  for (const splash of state.splashes) splash.cell = reindex(splash.cell);
  // 각 구역의 시작점 옆에는 상자와 벽을 배치하고, 경계 수로는 반드시 연결합니다.
  for (let y = 1; y < size; y += 3) {
    for (let x = 1; x < size; x += 3) {
      if (x < old && y < old) continue;
      const corner = pick(state, 4);
      const pad = (y + (corner >> 1)) * size + x + (corner & 1);
      const a = corner & 1 ? -1 : 1;
      const b = corner & 2 ? -size : size;
      const horizontal = pick(state, 2);
      state.crates.push(pad + (horizontal ? a : b));
      state.walls.push(pad + (horizontal ? b : a));
      if (pick(state, 4) !== 0) state.crates.push(pad + a + b);
      const index = pick(state, state.pads.length + 1);
      state.pads.push(state.pads[index] ?? pad);
      state.pads[index] = pad;
    }
  }
}

function place(state: WaterState, actor: Actor, occupied: Set<number>): void {
  const { size, pads } = state;
  let pad: number;
  do {
    pad = pads[state.nextPad];
    state.nextPad = (state.nextPad + 1) % pads.length;
  } while (occupied.has(pad) && occupied.size < pads.length);
  occupied.add(pad);
  Object.assign(actor, center(size, pad));
  actor.dx = actor.x < size / 2 ? 1 : -1;
  actor.dy = actor.mx = actor.my = 0;
}

function revive(state: WaterState, actor: Actor, occupied: Set<number>): void {
  actor.hp = 3;
  actor.shieldUntil = actor.trappedUntil + 2000;
  actor.trappedUntil = 0;
  place(state, actor, occupied);
}

export function syncWaterPlayers(state: WaterState, online: { id: string; nickname: string }[]): void {
  const names = new Map(online.map(player => [player.id, player.nickname]));
  grow(state, names.size);
  if (names.size === 1) names.set(BOT, "연습 봇");
  else if (state.actors[BOT]) {
    delete state.actors[BOT];
    state.bombs = state.bombs.filter(bomb => bomb.owner !== BOT);
  }
  const occupied = new Set<number>();
  for (const actor of Object.values(state.actors)) {
    if (!names.has(actor.id)) {
      actor.online = false;
      actor.mx = actor.my = 0;
      blockWater(state, actor.id, false);
    } else if (actor.online) occupied.add(cellOf(state.size, actor));
  }
  for (const [id, name] of names) {
    const previous = state.actors[id];
    const actor = previous ?? {
      id, name, online: true, x: 0, y: 0, dx: 1, dy: 0, mx: 0, my: 0,
      speed: 1, capacity: 1, power: 1, score: 0, hp: 3, ride: false,
      shieldUntil: 0, trappedUntil: 0, blockUntil: 0, blockReadyAt: 0,
    };
    if (!actor.hp && actor.trappedUntil <= state.time) revive(state, actor, occupied);
    else if (!previous || (!previous.online && actor.hp && occupied.has(cellOf(state.size, actor)))) place(state, actor, occupied);
    actor.online = true;
    actor.name = name;
    occupied.add(cellOf(state.size, actor));
    state.actors[id] = actor;
  }
}

/** 정지 입력은 이동만 멈추고 마지막 조준 방향은 유지합니다. */
export function steerWater(state: WaterState, id: string, x: number, y: number): void {
  const actor = state.actors[id];
  if (!actor?.online || !actor.hp || !Number.isFinite(x) || !Number.isFinite(y) || Math.abs(x) > 1 || Math.abs(y) > 1) return;
  const length = Math.hypot(x, y);
  if (length > 0) {
    actor.dx = x / length;
    actor.dy = y / length;
  }
  actor.mx = x / Math.max(1, length);
  actor.my = y / Math.max(1, length);
}

export function blockWater(state: WaterState, id: string, pressed: boolean): void {
  const actor = state.actors[id];
  if (!actor) return;
  const now = state.time;
  if (pressed) {
    if (!actor.online || !actor.hp || now < actor.blockReadyAt) return;
    actor.blockUntil = now + 1000;
    actor.blockReadyAt = actor.blockUntil + COOLDOWN;
  } else if (actor.blockUntil > now) {
    actor.blockUntil = now;
    actor.blockReadyAt = now + COOLDOWN;
  }
}

function clearLine(size: number, from: Point, to: Point, solids: Set<number>, endCell = -1): boolean {
  const steps = Math.ceil(distance(from, to) * 8);
  for (let i = 1; i < steps; i++) {
    const x = from.x + (to.x - from.x) * i / steps;
    const y = from.y + (to.y - from.y) * i / steps;
    const cell = Math.round(y) * size + Math.round(x);
    if (cell !== endCell && solids.has(cell)) return false;
  }
  return true;
}

/** 전방 약 37도 이내의 가까운 상대만 보정하고 발사 후에는 궤적을 바꾸지 않습니다. */
export function dropWater(state: WaterState, id: string): void {
  const actor = state.actors[id];
  if (!actor?.online || !actor.hp || actor.blockUntil > state.time) return;
  if (state.bombs.filter(bomb => bomb.owner === id).length >= actor.capacity) return;
  const solids = new Set([...state.walls, ...state.crates]);
  let { dx, dy } = actor;
  let best = Math.min(5, range(actor));
  for (const other of active(state)) {
    if (other === actor || !other.hp || other.shieldUntil > state.time) continue;
    const d = distance(actor, other);
    if (!d || d > best) continue;
    const x = (other.x - actor.x) / d, y = (other.y - actor.y) / d;
    if (x * actor.dx + y * actor.dy < 0.8 || !clearLine(state.size, actor, other, solids)) continue;
    dx = x;
    dy = y;
    best = d;
  }
  state.bombs.push({ owner: id, x: actor.x, y: actor.y, dx, dy, until: state.time + range(actor) * 1000 / THROW_SPEED });
}

function hit(state: WaterState, actor: Actor, owner: Actor): void {
  if (actor.shieldUntil > state.time || actor.blockUntil > state.time) return;
  if (actor.ride) {
    actor.ride = false;
    return;
  }
  actor.hp -= 1;
  owner.score += 1;
  if (actor.hp > 0) return;
  owner.score += 3;
  actor.trappedUntil = state.time + 4000;
  actor.mx = actor.my = 0;
}

function splash(state: WaterState, cell: number): void {
  const prior = state.splashes.find(entry => entry.cell === cell);
  if (prior) prior.until = state.time + 350;
  else state.splashes.push({ cell, until: state.time + 350 });
}

function fly(state: WaterState, ms: number, actors: Actor[], solids: Set<number>, crates: Set<number>): void {
  const { size, time } = state;
  state.bombs = state.bombs.filter(bomb => {
    const step = THROW_SPEED * ms / 1000;
    const x = bomb.x + bomb.dx * step, y = bomb.y + bomb.dy * step;
    if (outside(size, x, y)) {
      splash(state, cellOf(size, bomb));
      return false;
    }
    bomb.x = x;
    bomb.y = y;
    const cell = cellOf(size, bomb);
    const owner = state.actors[bomb.owner];
    if (solids.has(cell)) {
      if (crates.delete(cell)) {
        owner.score += 1;
        state.items.push({ cell, kind: ITEMS[state.nextItem] });
        state.nextItem = (state.nextItem + 1) % ITEMS.length;
      }
    } else {
      const target = actors.find(actor => actor !== owner && actor.hp > 0 && distance(actor, bomb) <= 0.48);
      if (target) hit(state, target, owner);
      else if (bomb.until > time) return true;
    }
    splash(state, cell);
    return false;
  });
  // 같은 순간에 상자를 맞힌 투척물은 전부 멈추고 점수와 아이템은 한 번만 줍니다.
  if (crates.size !== state.crates.length) {
    for (const cell of state.crates) if (!crates.has(cell)) solids.delete(cell);
    state.crates = [...crates];
  }
}

function move(state: WaterState, actor: Actor, ms: number, solids: Set<number>): void {
  const { size } = state;
  const step = (3 + (actor.speed - 1) * 0.6 + (actor.ride ? 1.5 : 0)) * ms / 1000;
  const clamp = (v: number) => Math.max(0, Math.min(size - 1, v));
  const free = (x: number, y: number) => {
    for (const i of [-0.21, 0.21]) for (const j of [-0.21, 0.21]) {
      if (solids.has(Math.round(y + j) * size + Math.round(x + i))) return false;
    }
    return true;
  };
  const x = clamp(actor.x + actor.mx * step), y = clamp(actor.y + actor.my * step);
  if (x !== actor.x && free(x, actor.y)) actor.x = x;
  if (y !== actor.y && free(actor.x, y)) actor.y = y;
  const cell = cellOf(size, actor);
  const pickup = state.items.findIndex(item => item.cell === cell);
  if (pickup >= 0) {
    const [item] = state.items.splice(pickup, 1);
    if (item.kind === "ride") actor.ride = true;
    else actor[item.kind] = Math.min(5, actor[item.kind] + 1);
  }
}

/** 가까워도 벽에 가려진 상대에게는 수로를 따라 접근합니다. */
function approach(state: WaterState, bot: Actor, human: Actor, solids: Set<number>): void {
  const { size } = state;
  const start = cellOf(size, bot), end = cellOf(size, human);
  const seen = new Set([start]);
  const queue = [{ cell: start, first: start }];
  for (const { cell, first } of queue) {
    if (cell === end) {
      const point = center(size, first);
      const dx = point.x - bot.x, dy = point.y - bot.y;
      const length = Math.max(1, Math.hypot(dx, dy));
      steerWater(state, BOT, dx / length, dy / length);
      return;
    }
    for (const next of [cell - 1, cell + 1, cell - size, cell + size]) {
      if (next < 0 || next >= size * size || seen.has(next) || solids.has(next)) continue;
      if (Math.abs(next % size - cell % size) > 1) continue;
      seen.add(next);
      queue.push({ cell: next, first: cell === start ? next : first });
    }
  }
}

/** 봇은 가까운 위험을 막고, 시야가 트이면 상대를 겨눕니다. 가려진 동안에는 상자를 엽니다. */
function think(state: WaterState, bot: Actor, human: Actor, solids: Set<number>): void {
  const { time, size } = state;
  state.botThinkAt = time + 150;
  if (state.bombs.some(b => b.owner === human.id && distance(b, bot) < 2 && (bot.x - b.x) * b.dx + (bot.y - b.y) * b.dy > 0)) {
    blockWater(state, BOT, true);
  }
  let target: Point = human;
  if (!human.hp || distance(bot, human) > range(bot) || !clearLine(size, bot, human, solids)) {
    let best = range(bot);
    for (const crate of state.crates) {
      const pos = center(size, crate);
      const d = distance(bot, pos);
      if (d < best && clearLine(size, bot, pos, solids, crate)) {
        target = pos;
        best = d;
      }
    }
    if (target === human) {
      approach(state, bot, human, solids);
      return;
    }
  }
  const d = distance(bot, target);
  const dx = (target.x - bot.x) / (d || 1), dy = (target.y - bot.y) / (d || 1);
  const close = target === human ? 2.2 : 0.5;
  steerWater(state, BOT, d > close ? dx : 0, d > close ? dy : 0);
  if (d > 0 && d <= range(bot) && time >= state.botThrowAt && bot.blockUntil <= time) {
    bot.dx = dx;
    bot.dy = dy;
    dropWater(state, BOT);
    state.botThrowAt = time + 1100;
  }
}

export function advanceWater(state: WaterState, until: number, runs: Record<string, Run>): void {
  if (!Number.isFinite(until) || until < state.time) return;
  const actors = active(state);
  const bot = state.actors[BOT], human = bot && actors.find(actor => actor !== bot);
  const crates = new Set(state.crates), solids = new Set([...state.walls, ...crates]);
  // 최대 25ms 간격으로 충돌을 검사하고 투척 종료와 부활 시각에서 정확히 끊습니다.
  while (state.time < until) {
    if (bot?.hp && human && state.time >= state.botThinkAt) think(state, bot, human, solids);
    let next = Math.min(until, state.time + 25);
    for (const bomb of state.bombs) next = Math.min(next, bomb.until);
    for (const actor of actors) if (!actor.hp && actor.trappedUntil > state.time) next = Math.min(next, actor.trappedUntil);
    const ms = next - state.time;
    state.time = next;
    for (const actor of actors) {
      if (actor.hp) move(state, actor, ms, solids);
      else if (actor.trappedUntil <= next) {
        revive(state, actor, new Set(actors.map(other => cellOf(state.size, other))));
      }
    }
    state.splashes = state.splashes.filter(splash => splash.until > next);
    if (state.bombs.length) fly(state, ms, actors, solids, crates);
  }
  for (const actor of Object.values(state.actors)) {
    const run = runs[actor.id];
    if (!run || actor.id === BOT) continue;
    if (actor.online) run.played = true;
    run.value = actor.score;
  }
}

export function waterFrame(state: WaterState): WaterFrame {
  const { size, time } = state;
  return {
    size, walls: [...state.walls], crates: [...state.crates],
    players: active(state).map(({ id, name, x, y, speed, capacity, power, score, ride, hp, dx, dy,
      shieldUntil, trappedUntil, blockUntil, blockReadyAt, mx, my }) => ({
      moving: hp > 0 && !!(mx || my),
      id, name, x: Math.round(x * 1000) / 1000, y: Math.round(y * 1000) / 1000,
      speed, capacity, power, score, ride, hp, dx, dy,
      shield: shieldUntil > time, trappedMs: Math.max(0, trappedUntil - time),
      blocking: blockUntil > time, blockCooldownMs: blockUntil > time ? 0 : Math.max(0, blockReadyAt - time),
    })),
    items: state.items.map(item => ({ ...item })),
    bombs: state.bombs.map(bomb => ({
      owner: bomb.owner, cell: cellOf(size, bomb), ms: bomb.until - time, x: bomb.x, y: bomb.y,
    })),
    splashes: state.splashes.map(splash => splash.cell),
  };
}
