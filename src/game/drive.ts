import type { Run } from "./engine";

type Item = "shield" | "boost";
type Car = {
  id: string; name: string; x: number; distance: number; speed: number;
  altitude: number; drift: number; charge: number; item: Item | null; rings: number;
};
type Player = Car & { driftReady: boolean; shieldMs: number; boostMs: number };
type Impact = "rim" | "wall" | "mine";
type FlightStatus = { targetAltitude: number; impact: Impact | null; slowMs: number };
export type DriveFrame =
  | { road: number; flight: true; players: (Player & FlightStatus)[] }
  | { road: number; flight?: false; players: (Player & { targetAltitude?: never; impact?: never; slowMs?: never })[] };
type Driver = Car & {
  lane: number; online: boolean; boostUntil: number; slowUntil: number;
  shieldUntil: number; driftUntil: number; climbAt: number;
  targetAltitude?: number; impact?: Impact;
};
export type DriveState = { time: number; road: number; drivers: Record<string, Driver>; flight?: boolean };

export const GAP = 44;
const LANE_MS = 240;
const DRIFT_MS = 1500;
const clamp = (x: number) => Math.max(-1, Math.min(1, x));

function rowHash(seed: number, row: number) {
  const hash = Math.imul(row ^ seed, 0x45d9f3b);
  return Math.imul(hash ^ (hash >>> 16), 0x45d9f3b) >>> 0;
}

// 기존 도로 배치는 그대로 유지한다.
export function roadRow(seed: number, row: number) {
  const hash = rowHash(seed, row);
  const cone = hash % 3;
  return { cone: cone - 1, turbo: (cone + 1 + ((hash >>> 8) & 1)) % 3 - 1 };
}

export function flightRow(seed: number, row: number) {
  const hash = rowHash(seed, row);
  // 기존 링·기뢰 위치를 유지하고 나머지 일곱 칸 중 하나를 벽으로 고른다.
  const cell = hash % 9;
  const mineOffset = 1 + ((hash >>> 8) % 8);
  const obstacle = (cell + mineOffset) % 9;
  const offset = 1 + ((hash >>> 16) % 7);
  const wall = (cell + offset + Number(offset >= mineOffset)) % 9;
  return {
    ring: cell % 3 - 1, altitude: Math.floor(cell / 3) - 1,
    hazard: obstacle % 3 - 1, hazardAltitude: Math.floor(obstacle / 3) - 1,
    wall: wall % 3 - 1, wallAltitude: Math.floor(wall / 3) - 1,
  };
}

function equipment() {
  return { altitude: 0, drift: 0, charge: 0, item: null, rings: 0, shieldUntil: 0, driftUntil: 0, climbAt: 0 };
}

// 기능 추가 전에 저장된 경기의 거리·속도·기존 효과를 보존한다.
function restore(car: Driver) {
  if (car.charge === undefined) Object.assign(car, equipment());
}

export function syncDrive(state: DriveState, online: { id: string; nickname: string }[]) {
  const ids = new Set(online.map(p => p.id));
  for (const car of Object.values(state.drivers)) {
    restore(car);
    car.online = ids.has(car.id);
    if (!car.online) car.drift = car.driftUntil = 0;
    if (car.boostUntil <= state.time && car.speed > 25) car.speed = 25;
  }
  for (const { id, nickname } of online) {
    if (Object.hasOwn(state.drivers, id)) {
      state.drivers[id].name = nickname;
    } else {
      const car: Driver = {
        id, name: nickname, x: 0, lane: 0, distance: 0, speed: 16, boostUntil: 0, slowUntil: 0, online: true,
        ...equipment(),
      };
      Object.defineProperty(state.drivers, id, { value: car, enumerable: true, writable: true, configurable: true });
    }
  }
}

export function turn(state: DriveState, id: string, x: number) {
  const car = state.drivers[id];
  if (!car?.online || !Number.isFinite(x) || !x) return;
  restore(car);
  const direction = Math.sign(x);
  const next = clamp(car.lane + direction);
  if (next === car.lane || car.drift === direction) return;
  if (car.drift) car.drift = 0; // 이동 완료 전 반대 방향으로 취소
  else if (!state.flight && car.driftUntil > state.time && car.x === car.lane) {
    car.drift = direction;
    car.driftUntil = 0;
  }
  car.lane = next;
}

function boost(car: Driver, now: number, duration: number) {
  car.boostUntil = Math.max(car.boostUntil, now + duration);
  car.slowUntil = 0;
  car.speed = 36;
}

export function driveAction(state: DriveState, id: string, action: "drift" | "use" | "boost" | "up" | "down"): void {
  const car = state.drivers[id];
  if (!car?.online) return;
  restore(car);
  const now = state.time;
  if (action === "drift") {
    if (!state.flight && !car.drift && car.x === car.lane && car.driftUntil <= now) car.driftUntil = now + DRIFT_MS;
  } else if (action === "up" || action === "down") {
    if (!state.flight || now < car.climbAt || (car.targetAltitude ?? car.altitude) !== car.altitude) return;
    const next = clamp(car.altitude + (action === "up" ? 1 : -1));
    if (next === car.altitude) return;
    car.targetAltitude = next;
    car.climbAt = now + LANE_MS;
  } else if (action === "boost" && car.charge === 100 && now >= car.boostUntil) {
    car.charge = 0;
    boost(car, now, 2000);
  } else if (action === "use" && car.item) {
    if (car.item === "shield" && now >= car.shieldUntil) car.shieldUntil = now + 4000;
    else if (car.item === "boost" && now >= car.boostUntil) boost(car, now, 2000);
    else return;
    car.item = null;
  }
}

function collide(car: Driver, now: number, impact?: Impact) {
  if (car.shieldUntil > now) {
    car.shieldUntil = 0;
    return;
  }
  if (impact) car.impact = impact;
  car.slowUntil = now + 1050;
  car.boostUntil = 0;
  car.speed = 10;
}

function crossFlight(car: Driver, gate: ReturnType<typeof flightRow>, now: number) {
  // 화면과 같은 가로 5, 세로 4 간격으로 환산한다. 범위가 겹쳐도 행당 한 번만 판정한다.
  const radius = Math.hypot((car.x - gate.ring) * 5, (car.altitude - gate.altitude) * 4);
  const epsilon = 1e-8;
  if (radius <= 1.8 + epsilon) {
    car.rings++;
    car.charge = Math.min(100, car.charge + 50);
    car.item ??= car.rings % 2 ? "shield" : "boost";
    return;
  }
  if (radius <= 3.1 + epsilon) return collide(car, now, "rim");

  // 사각 벽에서 조종석 중심까지의 최단 거리. 모서리에서도 반경 0.35만큼만 여유를 둔다.
  const dx = Math.max(0, Math.abs(car.x - gate.wall) * 5 - 2.1);
  const dy = Math.max(0, Math.abs(car.altitude - gate.wallAltitude) * 4 - 1.65);
  if (Math.hypot(dx, dy) <= 0.35 + epsilon) return collide(car, now, "wall");
  if (Math.round(car.x) === gate.hazard && Math.round(car.altitude) === gate.hazardAltitude) {
    collide(car, now, "mine");
  }
}

function cross(state: DriveState, car: Driver, row: number, now: number) {
  if (state.flight) return crossFlight(car, flightRow(state.road, row), now);
  const lane = Math.round(car.x);
  const { cone, turbo } = roadRow(state.road, row);
  if (lane === cone) collide(car, now);
  else if (lane === turbo) boost(car, now, 1250);
  else if (row % 2 === 0) car.item ??= row % 4 === 2 ? "shield" : "boost";
}

// 가속 종료, 효과 만료, 행 통과 시점에서 구간을 나눠 서버 틱 길이와 무관하게 계산한다.
function move(state: DriveState, car: Driver, until: number) {
  let now = state.time;
  while (now < until) {
    const slow = car.slowUntil > now, turbo = car.boostUntil > now;
    const speed = slow ? 10 : turbo ? 36 : Math.min(25, car.speed);
    const accelerating = !slow && !turbo && speed < 25;
    const cruiseAt = now + (25 - speed) * 100;
    const limit = slow ? car.slowUntil : turbo ? car.boostUntil : accelerating ? cruiseAt : until;
    const end = Math.min(until, limit);
    const row = Math.floor(car.distance / GAP) + 1;
    const gap = row * GAP - car.distance;
    const acceleration = accelerating ? 10 : 0;
    let dt = (end - now) / 1000;
    const distance = dt * (speed + acceleration * dt / 2);
    const crossing = distance + 1e-9 >= gap;
    if (crossing) {
      dt = Math.min(dt, 2 * gap / (speed + Math.sqrt(speed * speed + 2 * acceleration * gap)));
    }
    now = crossing ? Math.min(end, now + dt * 1000) : end;
    car.speed = (accelerating || turbo) && now >= limit ? 25 : speed + acceleration * dt;
    const side = dt * 1000 / LANE_MS;
    car.x = Math.abs(car.lane - car.x) <= side + 1e-6 ? car.lane : car.x + Math.sign(car.lane - car.x) * side;
    if (state.flight && car.targetAltitude !== undefined) {
      const delta = car.targetAltitude - car.altitude;
      car.altitude = Math.abs(delta) <= side + 1e-6 ? car.targetAltitude : car.altitude + Math.sign(delta) * side;
    }
    if (car.drift && car.x === car.lane) {
      car.charge = Math.min(100, car.charge + 50);
      car.drift = 0;
    }
    car.distance = crossing ? row * GAP : car.distance + distance;
    if (crossing) cross(state, car, row, now);
  }
}

export function advanceDrive(state: DriveState, until: number, runs: Record<string, Run>) {
  if (!Number.isFinite(until) || until < state.time) return;
  for (const car of Object.values(state.drivers)) {
    if (!car.online) continue;
    restore(car);
    move(state, car, until);
    const run = runs[car.id];
    if (run) {
      run.played = true;
      run.value = Math.floor(car.distance);
    }
  }
  state.time = until;
}

export function driveFrame(state: DriveState): DriveFrame {
  const online = Object.values(state.drivers).filter(car => car.online);
  function player(car: Driver): Player {
    restore(car);
    const { id, name, x, distance, speed, altitude, drift, charge, item, rings } = car;
    return {
      id, name, x, distance: Math.floor(distance * 10) / 10, speed: Math.round(speed),
      altitude, drift, charge, item, rings, driftReady: car.driftUntil > state.time,
      shieldMs: Math.max(0, Math.ceil(car.shieldUntil - state.time)),
      boostMs: Math.max(0, Math.ceil(car.boostUntil - state.time)),
    };
  }
  const rank = (a: Player, b: Player) => b.distance - a.distance;
  if (!state.flight) return { road: state.road, players: online.map(player).sort(rank) };
  const players = online.map(car => {
    const base = player(car);
    const slowMs = Math.max(0, Math.ceil(car.slowUntil - state.time - 1e-7));
    return {
      ...base, targetAltitude: car.targetAltitude ?? car.altitude,
      impact: slowMs ? car.impact ?? "mine" : null, slowMs,
    };
  });
  return { road: state.road, flight: true, players: players.sort(rank) };
}
