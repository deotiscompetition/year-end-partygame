import type { Run } from "./engine";

export type TagItem = "shield" | "speed" | "wall" | "trap";
type Point = { x: number; y: number };
type Wall = Point & { vertical: boolean; until: number };
type Trap = Point & { owner: string; until: number };
type Pickup = Point & { kind: TagItem; readyAt: number };

export type TagFrame = {
  players: {
    id: string; name: string; x: number; y: number; it: boolean; score: number; dashMs: number;
    item: TagItem | null; freezeMs: number; shieldMs: number; speedMs: number; slowMs: number;
  }[];
  items: { x: number; y: number; kind: TagItem }[];
  walls: { x: number; y: number; vertical: boolean; ms: number }[];
  traps: { x: number; y: number; owner: string; ms: number }[];
};

type Actor = {
  id: string; name: string; x: number; y: number;
  dx: number; dy: number; safeMs: number; online: boolean; dashReady?: number;
  facingX?: number; facingY?: number;
  item?: TagItem | null; shieldUntil?: number; speedUntil?: number; slowUntil?: number;
};

/** 방과 함께 저장합니다. 방향과 누적 밀리초는 서버에서만 사용합니다. */
export type TagState = {
  actors: Record<string, Actor>;
  it: string | null;
  disconnectedIt?: string;
  disconnectedFreezeUntil?: number;
  time: number;
  nextTagAt: number;
  items: Pickup[];
  walls: Wall[];
  traps: Trap[];
};

const TOUCH = 1.15;
const FREEZE_MS = 2000;
const WALL_HALF = 2.5;
const RESPAWN_MS = 8000;
const DASH_MS = 650;
const DASH_COOLDOWN_MS = 4500;
export const TAG_EDGE = 80;
const ZONE = TAG_EDGE / 2;
const ITEM_STEP = ZONE / 2;
const ITEM_SIDE = 8;
const clamp = (v: number) => Math.max(-TAG_EDGE, Math.min(TAG_EDGE, v));
const seconds = (actor: Actor) => Math.floor(actor.safeMs / 100) / 10;
const active = (state: TagState) => Object.values(state.actors).filter(actor => actor.online);

export function newTag(now: number): TagState {
  return { actors: {}, it: null, time: now, nextTagAt: now, items: makeItems(), walls: [], traps: [] };
}

// 구역마다 네 종류를 하나씩 배치하고, 이웃 구역에서는 순서를 바꿉니다.
function makeItems(): Pickup[] {
  const kinds: TagItem[] = ["shield", "speed", "wall", "trap"];
  return Array.from({ length: ITEM_SIDE ** 2 }, (_, i) => {
    const col = i % ITEM_SIDE, row = Math.floor(i / ITEM_SIDE);
    const offset = Math.floor(col / 2) + Math.floor(row / 2);
    return {
      x: (col + 0.5) * ITEM_STEP - TAG_EDGE, y: (row + 0.5) * ITEM_STEP - TAG_EDGE,
      kind: kinds[(offset + col % 2 + 2 * (row % 2)) % 4], readyAt: 0,
    };
  });
}

/** 아이템 추가 전에 저장된 진행 중인 방도 위치와 점수를 이어받습니다. */
function restore(state: TagState): void {
  state.items ??= makeItems();
  state.walls ??= [];
  state.traps ??= [];
  // 이전 버전에서 저장한 경기의 가상 참가자는 재개하지 않는다.
  if (state.actors["tag-bot"]) {
    delete state.actors["tag-bot"];
    if (state.it === "tag-bot") state.it = null;
  }
}

// 한 사분면의 네 구역에 두 자리씩 둡니다. 첫 8명은 중앙에, 이후에는
// 한 명뿐인 구역에서도 경계 건너편 상대와 12m 거리에서 추격을 시작합니다.
const starts = [
  [6, 6], [12, 18], [6, 58], [58, 34], [58, 46], [18, 58], [62, 22], [62, 58],
];

// 32명 이후에도 16구역을 한 바퀴씩 채웁니다. 6×6 후보 중 위 두 자리와
// 겹치지 않는 30개를 구역별로 확보하면 총 512자리입니다.
const reserves = [0, 1, 2, 3].map(zone => {
  const seats: number[][] = [];
  for (let i = 0; i < 36; i++) {
    const x = (zone % 2) * ZONE + 3 + (i % 6) * 6.8;
    const y = Math.floor(zone / 2) * ZONE + 3 + Math.floor(i / 6) * 6.8;
    if (starts.every(([sx, sy]) => Math.hypot(x - sx, y - sy) >= 5)) seats.push([x, y]);
  }
  return seats;
});

function spawn(id: string, name: string, x: number, y: number): Actor {
  return { id, name, x, y, dx: 0, dy: 0, safeMs: 0, online: true };
}

function spawnPlayer(id: string, name: string, index: number): Actor {
  // 외곽의 맞닿은 두 구역은 경계 양쪽을 한 쌍씩 채웁니다.
  const sidePair = index >= 12 && index < 20;
  const group = sidePair ? 3 + index % 2 : Math.floor(index / 4);
  const mirror = sidePair ? Math.floor((index - 12) / 2) : index % 4;
  const extra = group - starts.length;
  const [x, y] = starts[group] ?? reserves[extra % 4][Math.floor(extra / 4)];
  const flipY = group === 0 || group === 2 ? mirror >= 2 : mirror === 1 || mirror === 2;
  return spawn(id, name, mirror % 2 ? -x : x, flipY ? -y : y);
}

/** 접속이 끊긴 동안에는 움직이거나 득점하지 않습니다. 재접속하면 원래 자리에서 이어갑니다. */
export function syncTagPlayers(state: TagState, online: { id: string; nickname: string }[], seed: number): void {
  restore(state);
  const ids = new Set(online.map(player => player.id));
  for (const actor of Object.values(state.actors)) {
    actor.online = ids.has(actor.id);
    if (!actor.online) actor.dx = actor.dy = 0;
  }
  let index = Object.keys(state.actors).length;
  for (const { id, nickname } of online) {
    state.actors[id] ??= spawnPlayer(id, nickname, index++);
  }
  // 임시 술래가 아직 아무도 잡지 않았다면 끊겼던 술래가 역할까지 이어받습니다.
  if (ids.size >= 2 && state.disconnectedIt && ids.has(state.disconnectedIt)) {
    state.it = state.disconnectedIt;
    state.nextTagAt = state.disconnectedFreezeUntil ?? state.nextTagAt;
    delete state.disconnectedIt;
    delete state.disconnectedFreezeUntil;
    return;
  }
  if (ids.size >= 2 && state.it && state.actors[state.it]?.online) return;
  if (state.it && !state.disconnectedIt) {
    state.disconnectedIt = state.it;
    state.disconnectedFreezeUntil = state.nextTagAt;
  }
  state.it = ids.size >= 2 ? online[seed % online.length].id : null;
  state.nextTagAt = state.it ? state.time + FREEZE_MS : state.time;
}

/** 입력 빈도나 대각선 이동으로 최고 속도를 넘지 못합니다. */
export function steerTag(state: TagState, id: string, x: number, y: number): void {
  const actor = state.actors[id];
  if (!actor?.online || !Number.isFinite(x) || !Number.isFinite(y)) return;
  const length = Math.max(1, Math.hypot(x, y));
  actor.dx = x / length;
  actor.dy = y / length;
  if (x || y) {
    actor.facingX = actor.dx;
    actor.facingY = actor.dy;
  }
}

const frozen = (state: TagState, id: string) => state.it === id && state.time < state.nextTagAt;

export function dashTag(state: TagState, id: string) {
  const actor = state.actors[id];
  if (actor?.online && !frozen(state, id) && state.time >= (actor.dashReady ?? 0)) actor.dashReady = state.time + DASH_COOLDOWN_MS;
}

export function useTagItem(state: TagState, id: string): void {
  const actor = state.actors[id];
  if (!actor?.online || !actor.item || frozen(state, id)) return;
  restore(state);
  switch (actor.item) {
    case "shield":
      actor.shieldUntil = state.time + 4000;
      if (state.it === id) actor.slowUntil = 0;
      break;
    case "speed":
      actor.speedUntil = state.time + 4000;
      break;
    case "wall": {
      const dx = actor.facingX ?? 1, dy = actor.facingY ?? 0;
      const vertical = Math.abs(dx) >= Math.abs(dy);
      const along = (v: number) => Math.max(-TAG_EDGE + WALL_HALF, Math.min(TAG_EDGE - WALL_HALF, v));
      const x = vertical ? clamp(actor.x - Math.sign(dx) * 1.5) : along(actor.x);
      const y = vertical ? along(actor.y) : clamp(actor.y - Math.sign(dy) * 1.5);
      state.walls.push({ x, y, vertical, until: state.time + 5000 });
      break;
    }
    case "trap":
      state.traps.push({ x: actor.x, y: actor.y, owner: id, until: state.time + 10000 });
      break;
  }
  actor.item = null;
}

/** 한 틱 안에 벽을 건너는 대시와 벽 너머의 술래 접촉을 같은 선분으로 검사합니다. */
function crosses(from: Point, to: Point, wall: Pick<Wall, "x" | "y" | "vertical">): boolean {
  const delta = wall.vertical ? to.x - from.x : to.y - from.y;
  if (!delta) return false;
  const t = (wall.vertical ? wall.x - from.x : wall.y - from.y) / delta;
  if (t <= 0 || t > 1) return false;
  return Math.abs(wall.vertical
    ? from.y + t * (to.y - from.y) - wall.y
    : from.x + t * (to.x - from.x) - wall.x) <= WALL_HALF;
}

export function tagSpeed(it: boolean, boosted: boolean, slowed: boolean) {
  return (it ? 10.5 : 7.2) * (boosted ? 1.5 : 1) * (slowed ? 0.5 : 1);
}

function move(state: TagState, actor: Actor, ms: number): void {
  if (frozen(state, actor.id) || (!actor.dx && !actor.dy)) return;
  const dashEnd = (actor.dashReady ?? 0) - DASH_COOLDOWN_MS + DASH_MS;
  const dashMs = Math.min(ms, Math.max(0, dashEnd - state.time));
  const speed = tagSpeed(actor.id === state.it, (actor.speedUntil ?? 0) > state.time, (actor.slowUntil ?? 0) > state.time);
  const distance = speed * (ms + dashMs * 0.9) / 1000;
  const to = tagDestination(actor, actor.dx * distance, actor.dy * distance, state.walls);
  actor.x = to.x;
  actor.y = to.y;
}

// 화면에서 다음 발을 내디딜 위치에도 서버와 같은 경계·벽 판정을 적용한다.
export function tagDestination(actor: Point, dx: number, dy: number, walls: Pick<Wall, "x" | "y" | "vertical">[]): Point {
  const to = { x: clamp(actor.x + dx), y: clamp(actor.y + dy) };
  for (const wall of walls) {
    if (!crosses(actor, to, wall)) continue;
    // 수직 성분만 막아 벽을 따라 움직이다가 끝에서 돌아갈 수 있게 합니다.
    const axis = wall.vertical ? "x" : "y";
    to[axis] = wall[axis] + Math.sign(actor[axis] - wall[axis]) * 0.01;
  }
  return to;
}

// 기본 격자에서 획득 반경은 칸 반폭보다 작아 현재 칸의 아이템만 검사하면 된다.
// 저장된 배치나 순서가 다르면 원래 순차 탐색을 유지한다.
function regularGrid(items: Pickup[]) {
  return items.length === ITEM_SIDE ** 2 && items.every((p, i) =>
    p.x === (i % ITEM_SIDE + 0.5) * ITEM_STEP - TAG_EDGE &&
    p.y === (Math.floor(i / ITEM_SIDE) + 0.5) * ITEM_STEP - TAG_EDGE);
}

function collectible(p: Pickup, actor: Actor, now: number) {
  return p.readyAt <= now && (p.x - actor.x) ** 2 + (p.y - actor.y) ** 2 <= 1.2 ** 2;
}

function interact(state: TagState, actors: Actor[], grid: boolean): void {
  for (const actor of actors) {
    if (actor.item) continue;
    let item: Pickup | undefined;
    if (grid) {
      const col = Math.floor((actor.x + TAG_EDGE) / ITEM_STEP);
      const row = Math.floor((actor.y + TAG_EDGE) / ITEM_STEP);
      item = state.items[row * ITEM_SIDE + col];
      if (!item || !collectible(item, actor, state.time)) continue;
    } else {
      item = state.items.find(p => collectible(p, actor, state.time));
      if (!item) continue;
    }
    actor.item = item.kind;
    item.readyAt = state.time + RESPAWN_MS;
  }
  if (!state.traps.length) return;
  state.traps = state.traps.filter(trap => {
    if (trap.until <= state.time) return false;
    const victim = actors.find(a => a.id !== trap.owner && Math.abs(a.x - trap.x) <= 1.2 &&
      Math.hypot(a.x - trap.x, a.y - trap.y) <= 1.2);
    if (!victim) return true;
    if (victim.id !== state.it || (victim.shieldUntil ?? 0) <= state.time) victim.slowUntil = state.time + 3000;
    return false;
  });
}

/** 타이머가 늦게 실행돼도 한 번에 서로를 통과하지 않게 짧은 간격으로 판정합니다. */
export function advanceTag(state: TagState, until: number, runs: Record<string, Run>): void {
  if (!Number.isFinite(until) || until < state.time) return;
  restore(state);
  const actors = active(state);
  const grid = regularGrid(state.items);
  while (state.time < until && actors.length) {
    let next = Math.min(state.time + 30, until);
    if (state.nextTagAt > state.time) next = Math.min(next, state.nextTagAt);
    for (const wall of state.walls) next = Math.min(next, wall.until);
    for (const actor of actors) {
      if (actor.speedUntil && actor.speedUntil > state.time) next = Math.min(next, actor.speedUntil);
      if (actor.slowUntil && actor.slowUntil > state.time) next = Math.min(next, actor.slowUntil);
    }
    const ms = next - state.time;
    const it = state.it ? state.actors[state.it] : null;
    for (const actor of actors) {
      if (actor !== it) actor.safeMs += ms;
      move(state, actor, ms);
    }
    state.time = next;
    if (state.walls.length) state.walls = state.walls.filter(wall => wall.until > state.time);
    interact(state, actors, grid);
    if (!it || state.time < state.nextTagAt) continue;
    let closest = TOUCH;
    let caught: Actor | undefined;
    for (const actor of actors) {
      if (actor === it || (actor.shieldUntil ?? 0) > state.time) continue;
      const dx = actor.x - it.x;
      if (Math.abs(dx) > closest) continue;
      const distance = Math.hypot(dx, actor.y - it.y);
      if (distance > closest || state.walls.some(wall => crosses(it, actor, wall))) continue;
      closest = distance;
      caught = actor;
    }
    if (caught) {
      state.it = caught.id;
      delete state.disconnectedIt;
      delete state.disconnectedFreezeUntil;
      state.nextTagAt = state.time + FREEZE_MS;
    }
  }
  state.time = until;
  if (!state.it) {
    state.walls = state.walls.filter(wall => wall.until > until);
    state.traps = state.traps.filter(trap => trap.until > until);
  }
  for (const actor of actors) {
    const run = runs[actor.id];
    if (!run) continue;
    run.played = true;
    run.value = seconds(actor);
  }
}

export function tagFrame(state: TagState): TagFrame {
  restore(state);
  const remaining = (until = 0) => Math.max(0, until - state.time);
  return {
    players: active(state).map(actor => ({
      id: actor.id, name: actor.name, it: actor.id === state.it, score: seconds(actor), dashMs: remaining(actor.dashReady),
      item: actor.item ?? null, freezeMs: actor.id === state.it ? remaining(state.nextTagAt) : 0,
      shieldMs: remaining(actor.shieldUntil), speedMs: remaining(actor.speedUntil), slowMs: remaining(actor.slowUntil),
      x: Math.round(actor.x * 100) / 100, y: Math.round(actor.y * 100) / 100,
    })),
    items: state.items.filter(p => p.readyAt <= state.time).map(({ x, y, kind }) => ({ x, y, kind })),
    walls: state.walls.map(({ x, y, vertical, until }) => ({ x, y, vertical, ms: remaining(until) })),
    traps: state.traps.map(({ x, y, owner, until }) => ({ x, y, owner, ms: remaining(until) })),
  };
}
