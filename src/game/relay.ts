import type { Run } from "./engine";

export const RELAY_BEATS = [3000, 4000, 4500] as const;
export const RELAY_PERIOD = 6000;
export const RELAY_WINDOW = 180;
const BOOST_MS = 2000;
const BOOST_SPEED = 5;
const DRAG = 3.5;
const MAX_DELAY = 350;
const MIN_SHAKE = 140;

export type RelayFrame = {
  relay: true;
  startedAt: number;
  players: {
    id: string; name: string; distance: number; speed: number; boostMs: number; hits: number; failed: boolean;
  }[];
};

type Runner = {
  id: string; name: string; online: boolean; joinedAt: number;
  time: number; distance: number; speed: number; boostUntil: number;
  lastAt: number; pushedAt: number; receivedAt: number;
  cycle: number; hits: number; failed: boolean;
};

export type RelayState = { startedAt: number; time: number; runners: Record<string, Runner> };

export function newRelay(now: number): RelayState {
  return { startedAt: now, time: now, runners: {} };
}

export function syncRelay(state: RelayState, online: { id: string; nickname: string }[]): void {
  const ids = new Set(online.map(p => p.id));
  for (const runner of Object.values(state.runners)) {
    if (!ids.has(runner.id)) runner.online = false;
  }
  for (const { id, nickname } of online) {
    const now = state.time;
    if (!Object.hasOwn(state.runners, id)) {
      Object.defineProperty(state.runners, id, { enumerable: true, value: {
        id, name: nickname, online: true, joinedAt: now, time: now, distance: 0, speed: 0,
        boostUntil: now, lastAt: now - 1, pushedAt: now - MIN_SHAKE, receivedAt: now - MIN_SHAKE,
        cycle: -1, hits: 0, failed: false,
      } satisfies Runner });
    }
    const runner = state.runners[id];
    if (!runner.online) runner.joinedAt = now;
    runner.name = nickname;
    runner.online = true;
  }
}

// 서버 틱과 입력 사이의 감속 구간을 적분한다. 정지·부스트 만료 시점을 넘겨 계산하지 않는다.
function move(runner: Runner, until: number): void {
  if (until <= runner.time) return;
  const seconds = Math.min((until - runner.time) / 1000, runner.speed / DRAG);
  const boosted = Math.max(0, Math.min(until, runner.boostUntil) - runner.time);
  if (runner.online) {
    runner.distance += seconds * (runner.speed - DRAG * seconds / 2) + boosted * BOOST_SPEED / 1000;
  }
  runner.speed = Math.max(0, runner.speed - DRAG * seconds);
  runner.time = until;
}

export function shakeRelay(state: RelayState, id: string, at: number, receivedAt: number): void {
  const runner = state.runners[id];
  if (!runner?.online || !Number.isFinite(at) || !Number.isFinite(receivedAt) ||
      receivedAt < runner.time || at > receivedAt + 80 || receivedAt - at > MAX_DELAY) return;
  if (at < runner.joinedAt || at <= runner.lastAt) return;

  // 시계 보정 전 원본으로 중복을 거른다. 속도와 부스트는 서버 수신 시각부터 적용한다.
  runner.lastAt = at;
  at = Math.min(at, receivedAt);
  const elapsed = at - state.startedAt;
  const cycle = Math.floor(elapsed / RELAY_PERIOD);
  const phase = elapsed % RELAY_PERIOD;
  if (runner.cycle !== cycle) {
    runner.cycle = cycle;
    runner.hits = 0;
    runner.failed = false;
  }
  const allowed = at - runner.pushedAt >= MIN_SHAKE && receivedAt - runner.receivedAt >= 90;
  const inPattern = phase >= RELAY_BEATS[0] - RELAY_WINDOW && phase <= RELAY_BEATS[2] + RELAY_WINDOW;
  if (inPattern && !runner.failed && runner.hits < RELAY_BEATS.length) {
    const beat = RELAY_BEATS.findIndex(t => Math.abs(phase - t) <= RELAY_WINDOW);
    // 연타 제한에 걸린 추가 입력도 박자 사이에 끼워 넣으면 이번 주기는 실패한다.
    if (!allowed || beat !== runner.hits) {
      runner.failed = true;
    } else {
      runner.hits++;
    }
  }
  if (!allowed) return;
  move(runner, receivedAt);
  runner.pushedAt = at;
  runner.receivedAt = receivedAt;
  runner.speed = Math.min(10, runner.speed + 1.8);
  if (inPattern && runner.hits === RELAY_BEATS.length && runner.boostUntil <= receivedAt) {
    runner.boostUntil = receivedAt + BOOST_MS;
  }
}

const meters = (runner: Runner) => Math.floor(runner.distance * 10 + 1e-8) / 10;

export function advanceRelay(state: RelayState, until: number, runs: Record<string, Run>): void {
  if (!Number.isFinite(until) || until < state.time) return;
  state.time = until;
  for (const runner of Object.values(state.runners)) {
    move(runner, state.time);
    const run = runs[runner.id];
    if (!runner.online || !run) continue;
    run.played = true;
    run.value = meters(runner);
  }
}

export function relayFrame(state: RelayState): RelayFrame {
  return {
    relay: true, startedAt: state.startedAt,
    players: Object.values(state.runners).filter(r => r.online).map(r => {
      const boostMs = Math.max(0, r.boostUntil - r.time);
      const speed = r.speed + (boostMs ? BOOST_SPEED : 0);
      const elapsed = r.time - state.startedAt;
      const current = r.cycle === Math.floor(elapsed / RELAY_PERIOD);
      const hits = current ? r.hits : 0;
      const nextBeat = RELAY_BEATS[hits];
      // 아직 도착할 수 있는 입력은 기다린 뒤, 무입력으로 놓친 박자도 실패로 표시한다.
      const missed = nextBeat !== undefined && elapsed % RELAY_PERIOD > nextBeat + RELAY_WINDOW + MAX_DELAY;
      return {
        id: r.id, name: r.name, distance: meters(r), speed: Math.round(speed * 100) / 100, boostMs,
        hits, failed: (current && r.failed) || missed,
      };
    }).sort((a, b) => b.distance - a.distance),
  };
}
