import type { Run } from "./engine";

export type TagFrame = {
  players: { id: string; name: string; x: number; y: number; it: boolean; score: number }[];
};

type Actor = {
  id: string; name: string; x: number; y: number;
  dx: number; dy: number; safeMs: number; online: boolean;
};

/** 방과 함께 저장합니다. 방향과 누적 밀리초는 서버에서만 사용합니다. */
export type TagState = {
  actors: Record<string, Actor>;
  it: string | null;
  disconnectedIt?: string;
  time: number;
  nextTagAt: number;
};

const BOT = "tag-bot";
const TOUCH = 1.15;
const COOLDOWN_MS = 1200;
const clamp = (v: number) => Math.max(-10, Math.min(10, v));
const seconds = (actor: Actor) => Math.floor(actor.safeMs / 100) / 10;
const active = (state: TagState) => Object.values(state.actors).filter(actor => actor.online);

export function newTag(now: number): TagState {
  return { actors: {}, it: null, time: now, nextTagAt: now };
}

function spawn(id: string, name: string, index: number): Actor {
  // 황금각으로 안쪽부터 채워 인원이 늘어도 기존 위치가 바뀌지 않습니다.
  const angle = index * Math.PI * (3 - Math.sqrt(5));
  const radius = Math.sqrt(12 + (index * 2.3) % 80);
  return { id, name, x: radius * Math.cos(angle), y: radius * Math.sin(angle), dx: 0, dy: 0, safeMs: 0, online: true };
}

/** 접속이 끊긴 동안에는 움직이거나 득점하지 않습니다. 재접속하면 원래 자리에서 이어갑니다. */
export function syncTagPlayers(state: TagState, online: { id: string; nickname: string }[], seed: number): void {
  const ids = new Set(online.map(player => player.id));
  for (const actor of Object.values(state.actors)) {
    if (actor.id === BOT) continue;
    actor.online = ids.has(actor.id);
    if (!actor.online) actor.dx = actor.dy = 0;
  }
  if (online.length !== 1) delete state.actors[BOT];
  let index = Object.keys(state.actors).length;
  for (const { id, nickname } of online) {
    state.actors[id] ??= spawn(id, nickname, index++);
  }
  if (online.length === 1 && !state.actors[BOT]) {
    const human = state.actors[online[0].id];
    const bot = spawn(BOT, "연습 봇", 1);
    bot.x = human.x > 0 ? -5 : 5;
    bot.y = 0;
    state.actors[BOT] = bot;
  }
  // 임시 술래가 아직 아무도 잡지 않았다면 끊겼던 술래가 역할까지 이어받습니다.
  if (state.disconnectedIt && ids.has(state.disconnectedIt)) {
    state.it = state.disconnectedIt;
    delete state.disconnectedIt;
    return;
  }
  if (state.it && state.actors[state.it]?.online) return;
  if (state.it && state.it !== BOT) state.disconnectedIt = state.it;
  state.it = online.length === 1 ? BOT : online.length ? online[seed % online.length].id : null;
  state.nextTagAt = state.time + COOLDOWN_MS;
}

/** 입력 빈도나 대각선 이동으로 최고 속도를 넘지 못합니다. */
export function steerTag(state: TagState, id: string, x: number, y: number): void {
  const actor = state.actors[id];
  if (!actor?.online) return;
  const length = Math.max(1, Math.hypot(x, y));
  actor.dx = x / length;
  actor.dy = y / length;
}

/** 타이머가 늦게 실행돼도 한 번에 서로를 통과하지 않게 짧은 간격으로 판정합니다. */
export function advanceTag(state: TagState, until: number, runs: Record<string, Run>): void {
  const actors = active(state);
  const bot = state.actors[BOT];
  const human = bot && actors.find(actor => actor !== bot);
  while (state.time < until && state.it) {
    const ms = Math.min(50, until - state.time);
    const it = state.actors[state.it];
    if (bot && human) {
      const sign = bot === it ? 1 : -1;
      steerTag(state, BOT, sign * (human.x - bot.x), sign * (human.y - bot.y));
    }
    for (const actor of actors) {
      if (actor !== it) actor.safeMs += ms;
      const speed = (actor === it ? 6.5 : 5) * (actor === bot ? 0.8 : 1);
      actor.x = clamp(actor.x + actor.dx * speed * ms / 1000);
      actor.y = clamp(actor.y + actor.dy * speed * ms / 1000);
    }
    state.time += ms;
    if (state.time < state.nextTagAt) continue;
    let closest = TOUCH;
    let caught: Actor | undefined;
    for (const actor of actors) {
      if (actor === it) continue;
      const distance = Math.hypot(actor.x - it.x, actor.y - it.y);
      if (distance > closest) continue;
      closest = distance;
      caught = actor;
    }
    if (caught) {
      state.it = caught.id;
      delete state.disconnectedIt;
      state.nextTagAt = state.time + COOLDOWN_MS;
    }
  }
  state.time = Math.max(state.time, until);
  for (const actor of actors) {
    const run = runs[actor.id];
    if (!run) continue; // 연습 봇은 순위에서 제외합니다.
    run.played = true;
    run.value = seconds(actor);
  }
}

export function tagFrame(state: TagState): TagFrame {
  return {
    players: active(state).map(actor => ({
      id: actor.id, name: actor.name, it: actor.id === state.it, score: seconds(actor),
      x: Math.round(actor.x * 100) / 100, y: Math.round(actor.y * 100) / 100,
    })),
  };
}
