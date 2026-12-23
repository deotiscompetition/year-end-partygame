import type { Run } from "./engine";

export const TRAIL_LENGTH = 300;
export const TRAIL_GAP = 20;
export const TRAIL_POSE_MS = 850;
const COOLDOWN_MS = 1100;
const SHAKE_MS = 140;
const LANE_MS = 220;
const DRAG = 2.5;

type Item = "shield" | "boost";
type Pose = "jump" | "slide";
const OBSTACLES = ["jump", "slide", "block"] as const;

export function trailObstacle(row: number): Pose | "block" {
  return OBSTACLES[(row - 1) % OBSTACLES.length];
}

export type TrailFrame = {
  trail: true;
  seed: number;
  players: {
    id: string; name: string; x: number; distance: number; speed: number;
    item: Item | null; shieldMs: number; boostMs: number; slowMs: number; finishMs: number | null;
    pose: Pose | null; poseMs: number; cooldownMs: number; blockedRow: number;
  }[];
};

type Runner = {
  id: string; name: string; online: boolean; time: number; shakeAt: number;
  lane: number; x: number; distance: number; speed: number; finishMs: number | null;
  item: Item | null; shieldUntil: number; boostUntil: number; slowUntil: number;
  motion?: { pose: Pose; at: number };
  blockedRow?: number;
};
export type TrailState = { startedAt: number; time: number; seed: number; runners: Record<string, Runner> };

// 숲·해안·야간 경계에서도 행 번호는 1~14로 이어진다. 획득 여부는 참가자별로 판정한다.
export function trailRow(seed: number, row: number): { block: number; pickup: number; item: Item } {
  let hash = Math.imul(row ^ seed, 0x45d9f3b);
  hash = Math.imul(hash ^ (hash >>> 16), 0x45d9f3b);
  hash = (hash ^ (hash >>> 16)) >>> 0;
  const lane = hash % 3;
  return {
    block: lane - 1,
    pickup: (lane + 1 + ((hash >>> 8) & 1)) % 3 - 1,
    item: hash & 0x10000 ? "shield" : "boost",
  };
}

export function newTrail(now: number, seed: number): TrailState {
  return { startedAt: now, time: now, seed, runners: {} };
}

export function syncTrail(s: TrailState, online: { id: string; nickname: string }[]): void {
  const ids = new Set(online.map(p => p.id));
  for (const r of Object.values(s.runners)) {
    if (!ids.has(r.id)) {
      r.online = false;
      r.speed = 0;
    }
  }
  for (const { id, nickname } of online) {
    if (!Object.hasOwn(s.runners, id)) {
      const runner: Runner = {
        id, name: nickname, online: true, time: s.time, shakeAt: s.time - SHAKE_MS,
        lane: 0, x: 0, distance: 0, speed: 0, finishMs: null, item: null,
        shieldUntil: s.time, boostUntil: s.time, slowUntil: s.time,
      };
      Object.defineProperty(s.runners, id, { value: runner, enumerable: true });
    }
    const r = s.runners[id];
    if (!r.online) r.time = Math.max(r.time, s.time);
    r.online = true;
    r.name = nickname;
  }
}

// 발동 시각 하나로 동작과 공용 재사용 시간을 계산한다. 접속이 끊겨도 시간은 흐른다.
function remaining(r: Runner, duration: number): number {
  return r.motion ? Math.max(0, Math.ceil(r.motion.at + duration - r.time)) : 0;
}

function activePose(r: Runner): Pose | null {
  return r.motion && remaining(r, TRAIL_POSE_MS) > 0 ? r.motion.pose : null;
}

function crossRow(r: Runner, seed: number, row: number) {
  const { block, pickup, item } = trailRow(seed, row);
  // 차선 경계까지 빈틈 없이 판정하며 정확히 경계에 있을 때에는 장애물이 우선한다.
  if (Math.abs(r.x - block) <= 0.5 + 1e-7) {
    // 통과 순간에 회피하면 방패를 보존한다. 고정 장벽에는 대응 동작이 없다.
    if (activePose(r) === trailObstacle(row)) return;
    if (r.shieldUntil > r.time) { r.shieldUntil = r.time; r.blockedRow = row; }
    else r.slowUntil = r.time + 1200;
  } else if (Math.abs(r.x - pickup) <= 0.5 && !r.item) {
    r.item = item;
  }
}

const multiplier = (r: Runner) => r.time < r.slowUntil ? 0.4 : 1;
const velocity = (r: Runner) => (r.speed + (r.time < r.boostUntil ? 5 : 0)) * multiplier(r);

// 속도 변화 또는 행 통과까지 적분한다. 입력 사이에 여러 행을 지나도 판정 시각은 틱 주기와 무관하다.
function move(s: TrailState, r: Runner, until: number) {
  while (r.time < until && r.finishMs === null) {
    let end = until;
    if (r.boostUntil > r.time) end = Math.min(end, r.boostUntil);
    if (r.slowUntil > r.time) end = Math.min(end, r.slowUntil);
    const stop = r.time + r.speed * 1000 / DRAG;
    if (r.speed > 0) end = Math.min(end, stop);
    const v = velocity(r);
    const decel = r.speed > 0 ? DRAG * multiplier(r) : 0;
    const row = Math.floor(r.distance / TRAIL_GAP) + 1;
    const gap = row * TRAIL_GAP - r.distance;
    let dt = (end - r.time) / 1000;
    const travel = dt * (v - decel * dt / 2);
    const crossing = v > 0 && travel + 1e-9 >= gap;
    if (crossing) {
      // d = vt - at²/2를 풀어 같은 틱의 완주자도 실제 통과 시각으로 구분한다.
      dt = Math.min(dt, 2 * gap / (v + Math.sqrt(Math.max(0, v * v - 2 * decel * gap))));
      // 분할 적분 오차로 정확한 만료 시점이 직전 순간으로 판정되지 않도록 한다.
      const at = r.time + dt * 1000;
      const ms = Math.round(at);
      end = Math.min(end, Math.abs(at - ms) < 1e-7 ? ms : at);
    }
    const side = dt * 1000 / LANE_MS;
    r.x = Math.abs(r.lane - r.x) <= side + 1e-7 ? r.lane : r.x + Math.sign(r.lane - r.x) * side;
    r.speed = end >= stop ? 0 : Math.max(0, r.speed - DRAG * dt);
    r.time = end;
    r.distance = crossing ? row * TRAIL_GAP : r.distance + travel;
    if (r.distance >= TRAIL_LENGTH) {
      r.finishMs = Math.round(r.time - s.startedAt);
      r.speed = 0;
      delete r.motion;
      r.boostUntil = r.shieldUntil = r.slowUntil = r.time;
    } else if (crossing) crossRow(r, s.seed, row);
  }
}

export function trailAction(s: TrailState, id: string, action: "shake" | "left" | "right" | "use" | Pose, now: number): void {
  const r = s.runners[id];
  if (!r?.online || !Number.isFinite(now) || now < r.time || r.finishMs !== null) return;
  move(s, r, now);
  if (r.finishMs !== null) return;
  if (action === "jump" || action === "slide") {
    if (remaining(r, COOLDOWN_MS) === 0) r.motion = { pose: action, at: now };
  } else if (action === "shake" && now - r.shakeAt >= SHAKE_MS) {
    r.shakeAt = now;
    r.speed = Math.min(9, r.speed + 1.8);
  } else if ((action === "left" || action === "right") && r.x === r.lane) {
    r.lane = Math.max(-1, Math.min(1, r.lane + (action === "left" ? -1 : 1)));
  } else if (action === "use" && r.item) {
    if (r.item === "shield") r.shieldUntil = now + 4000;
    else r.boostUntil = now + 2000;
    r.item = null;
  }
}

const meters = (r: Runner) => Math.floor(r.distance * 100) / 100;

export function advanceTrail(s: TrailState, until: number, runs: Record<string, Run>): void {
  if (!Number.isFinite(until) || until < s.time) return;
  s.time = until;
  for (const r of Object.values(s.runners)) {
    if (!r.online) continue;
    move(s, r, until);
    const run = runs[r.id];
    if (!run) continue;
    run.played = true;
    run.value = meters(r);
    run.finishedAt = r.finishMs;
  }
}

export function trailFrame(s: TrailState): TrailFrame {
  return {
    trail: true, seed: s.seed,
    players: Object.values(s.runners).filter(r => r.online).map(r => ({
      id: r.id, name: r.name, x: Math.round(r.x * 1000) / 1000, distance: meters(r),
      speed: Math.round(velocity(r) * 100) / 100, item: r.item, finishMs: r.finishMs,
      pose: activePose(r), poseMs: remaining(r, TRAIL_POSE_MS), cooldownMs: remaining(r, COOLDOWN_MS),
      blockedRow: r.blockedRow ?? 0,
      shieldMs: Math.max(0, Math.ceil(r.shieldUntil - r.time)),
      boostMs: Math.max(0, Math.ceil(r.boostUntil - r.time)),
      slowMs: Math.max(0, Math.ceil(r.slowUntil - r.time)),
    })).sort((a, b) => b.distance - a.distance || (a.finishMs ?? 0) - (b.finishMs ?? 0)),
  };
}
