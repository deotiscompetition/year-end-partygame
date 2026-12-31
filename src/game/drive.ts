import type { Run } from "./engine";

export type RaceWeather = "sun" | "rain" | "snow";
type Item = "shield" | "boost";
type Car = {
  id: string; name: string; x: number; distance: number; speed: number;
  altitude: number; drift: number; charge: number; item: Item | null; rings: number;
};
type EdgeHit = "rail" | "cliff";
type Player = Car & { driftReady: boolean; shieldMs: number; boostMs: number; edgeHit?: EdgeHit | null };
type Impact = "rim" | "wall" | "mine"; // rim은 이전 저장 상태의 감속 표시용
type FlightStatus = { targetAltitude: number; impact: Impact | null; slowMs: number; vx: number; vy: number };
export type DriveFrame =
  | { road: number; weather?: RaceWeather; flight: true; players: (Player & FlightStatus)[] }
  | { road: number; weather?: RaceWeather; flight?: false; players: (Player & { [K in keyof FlightStatus]?: never })[] };
type Stick = { x: number; y: number; vx: number; vy: number; until: number; cliffAt?: number };
type Slide = { from: number; initialV: number; elapsed: number };
type Driver = Car & {
  lane: number; online: boolean; boostUntil: number; slowUntil: number;
  shieldUntil: number; driftUntil: number; climbAt: number;
  targetAltitude?: number; impact?: Impact; stick?: Stick;
  edgeHit?: EdgeHit; edgeLock?: number; slide?: Slide;
};
export type DriveState = { time: number; road: number; drivers: Record<string, Driver>; flight?: boolean; weather?: RaceWeather };

export const GAP = 44;
const LANE_MS = 240;
const DRIFT_MS = 1500;
const STICK_MS = 420;
const FLIGHT_SPEED = 2.8;
const FLIGHT_RESPONSE = {
  sun:  { steer: 13, brake: 24, brakeMs: 240 },
  rain: { steer: 9, brake: 10, brakeMs: 480 },
  snow: { steer: 6.5, brake: 5.5, brakeMs: 800 },
};
const ROAD_SLIP = {
  rain: { travelMs: 280, reverseMs: 40, overshoot: 0.08, settleMs: 160 },
  snow: { travelMs: 315, reverseMs: 140, overshoot: 0.18, settleMs: 240 },
};
const CLIFF_MS = 250;
const AUTO_BOOST_MS = 1250;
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
    const connected = ids.has(car.id);
    if (state.flight && (!connected || !car.online)) {
      delete car.stick;
      car.lane = car.x;
      car.targetAltitude = car.altitude;
      car.climbAt = 0;
    }
    car.online = connected;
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

export function steerFlight(state: DriveState, id: string, x: number, y: number): void {
  const car = state.drivers[id];
  if (!state.flight || !car?.online || !Number.isFinite(x) || !Number.isFinite(y)) return;
  if (!x && !y) {
    if (car.stick) car.stick.until = Math.min(car.stick.until, state.time);
    return;
  }
  restore(car);
  car.lane = car.x;
  car.targetAltitude = car.altitude;
  car.climbAt = 0;
  x = clamp(x);
  y = clamp(y);
  const scale = FLIGHT_SPEED / Math.max(1, Math.hypot(x, y));
  const stick: Stick = car.stick ??= { x: 0, y: 0, vx: 0, vy: 0, until: 0 };
  // 경계에 닿은 뒤 같은 쪽으로 미는 유지 신호는 최초 접촉 시각을 보존한다.
  if (stick.until <= state.time || stick.x * x <= 0 || car.x !== Math.sign(x)) stick.cliffAt = undefined;
  stick.x = x * scale;
  stick.y = y * scale;
  stick.until = state.time + STICK_MS;
}

// 조이스틱을 놓은 뒤에는 남은 관성을 취소하고 입력 방향의 다음 정수 칸으로 이동한다.
function nextLane(position: number, direction: number) {
  return clamp(direction > 0 ? Math.floor(position) + 1 : Math.ceil(position) - 1);
}

// 처음 속도를 보존하는 3차 곡선으로 목표를 살짝 넘긴 뒤 차선 중심에 복귀한다.
// 온라인일 때만 누적한 경과 시간으로 평가해 서버 틱과 접속 중단 시간에 영향을 받지 않는다.
function slideAt(slide: Slide, lane: number, grip: typeof ROAD_SLIP.rain) {
  const { from, initialV, elapsed } = slide;
  const delta = lane - from;
  const travel = grip.travelMs * Math.max(1, Math.abs(delta)) + (initialV * delta < 0 ? grip.reverseMs : 0);
  const extra = grip.overshoot * clamp(delta);
  const returning = elapsed >= travel;
  const duration = returning ? grip.settleMs : travel;
  const t = Math.min(1, (returning ? elapsed - travel : elapsed) / duration);
  const start = returning ? lane + extra : from;
  const span = returning ? -extra : delta + extra;
  const v = returning ? 0 : initialV;
  const seconds = duration / 1000;
  const x = clamp(start + span * t * t * (3 - 2 * t) + v * seconds * t * (1 - t) ** 2);
  const vx = 6 * span * t * (1 - t) / seconds + v * (1 - t) * (1 - 3 * t);
  const done = (returning && t === 1) || (lane !== 0 && x === lane);
  return { x: done ? lane : x, vx: done || Math.abs(x) === 1 ? 0 : vx, done };
}

export function turn(state: DriveState, id: string, x: number) {
  const car = state.drivers[id];
  if (!car?.online || !Number.isFinite(x) || !x) return;
  restore(car);
  const direction = Math.sign(x);
  if (!state.flight && car.x === direction && car.lane === direction) {
    hitEdge(car, state.time, "rail");
    return;
  }
  if (car.stick && car.stick.until > state.time) return;
  const next = state.flight ? nextLane(car.lane, direction) : clamp(car.lane + direction);
  if (next === car.lane || car.drift === direction) return;
  if (car.stick) delete car.stick;
  if (car.drift) car.drift = 0; // 이동 완료 전 반대 방향으로 취소
  else if (!state.flight && car.driftUntil > state.time && car.x === car.lane) {
    car.drift = direction;
    car.driftUntil = 0;
  }
  if (!state.flight && state.weather && state.weather !== "sun") {
    const initialV = car.slide ? slideAt(car.slide, car.lane, ROAD_SLIP[state.weather]).vx : 0;
    car.slide = { from: car.x, initialV, elapsed: 0 };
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
    if (car.stick && car.stick.until > now) return;
    const next = nextLane(car.altitude, action === "up" ? 1 : -1);
    if (next === car.altitude) return;
    delete car.stick;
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

function hitEdge(car: Driver, now: number, edge: EdgeHit) {
  if (car.edgeLock === car.x) return;
  car.edgeLock = car.x;
  collide(car, now, undefined, edge);
}

function collide(car: Driver, now: number, impact?: Impact, edge?: EdgeHit) {
  if (car.shieldUntil > now) {
    car.shieldUntil = 0;
    return;
  }
  car.impact = impact;
  car.edgeHit = edge;
  car.slowUntil = now + 1050;
  car.boostUntil = 0;
  car.speed = 10;
}

function crossFlight(car: Driver, gate: ReturnType<typeof flightRow>, now: number) {
  // 화면과 같은 가로 5, 세로 4 간격으로 환산한다. 범위가 겹쳐도 행당 한 번만 판정한다.
  const radius = Math.hypot((car.x - gate.ring) * 5, (car.altitude - gate.altitude) * 4);
  const epsilon = 1e-8;
  if (radius <= 3.1 + epsilon) {
    car.rings++;
    car.charge = Math.min(100, car.charge + 50);
    if (radius <= 1.8 + epsilon) {
      car.item ??= car.rings % 2 ? "shield" : "boost";
      boost(car, now, AUTO_BOOST_MS);
    }
    return;
  }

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
  else if (lane === turbo) boost(car, now, AUTO_BOOST_MS);
  else if (row % 2 === 0) car.item ??= row % 4 === 2 ? "shield" : "boost";
}

// 단조 구간에서 경계에 처음 닿는 시각을 구해 틱 안에서의 접촉 시간까지 반영한다.
function edgeTime(pos: number, v: number, target: number, rate: number, dt: number, edge: number) {
  if (pos === edge) return 0;
  const at = (t: number) => pos + target * t + (target - v) * Math.expm1(-rate * t) / rate;
  if (edge * at(dt) < 1) return;
  let lo = 0, hi = dt;
  for (let i = 0; i < 32; i++) {
    const mid = (lo + hi) / 2;
    if (edge * at(mid) >= 1) hi = mid;
    else lo = mid;
  }
  return hi;
}

// dv/dt = rate * (target - v)를 위치까지 적분한다. 시간 단위는 초, 거리는 칸이다.
function flightAxis(pos: number, v: number, target: number, rate: number, dt: number) {
  // 반전 중 경계에 먼저 닿으면 접촉 순간부터 바깥 방향 속도만 없앤다.
  if (v * target < 0 && Math.abs(pos + v * dt) >= 1) {
    const edge = Math.sign(v);
    const peak = Math.min(dt, Math.log1p(-v / target) / rate);
    const touch = edgeTime(pos, v, target, rate, peak, edge);
    if (touch !== undefined) {
      dt -= touch;
      pos = edge;
      v = 0;
    }
  }
  const dv = (target - v) * -Math.expm1(-rate * dt);
  const position = clamp(pos + target * dt - dv / rate);
  const velocity = v + dv;
  return { position, velocity: position * Math.sign(velocity) >= 1 ? 0 : velocity };
}

function fly(car: Driver, stick: Stick, held: boolean, dt: number, rate: number) {
  const horizontal = flightAxis(car.x, stick.vx, held ? stick.x : 0, rate, dt);
  const vertical = flightAxis(car.altitude, stick.vy, held ? stick.y : 0, rate, dt);
  car.x = car.lane = horizontal.position;
  car.altitude = car.targetAltitude = vertical.position;
  stick.vx = horizontal.velocity;
  stick.vy = vertical.velocity;
}

// 가속 종료, 효과·입력 만료, 행 통과 시점에서 구간을 나눠 서버 틱 길이와 무관하게 계산한다.
function move(state: DriveState, car: Driver, until: number) {
  let now = state.time;
  const weather = state.weather ?? "sun";
  const response = FLIGHT_RESPONSE[weather];
  const grip = !state.flight && weather !== "sun" ? ROAD_SLIP[weather] : undefined;
  while (now < until) {
    const slow = car.slowUntil > now, turbo = car.boostUntil > now;
    const speed = slow ? 10 : turbo ? 36 : Math.min(25, car.speed);
    const accelerating = !slow && !turbo && speed < 25;
    const cruiseAt = now + (25 - speed) * 100;
    const limit = slow ? car.slowUntil : turbo ? car.boostUntil : accelerating ? cruiseAt : until;
    const stick = state.flight ? car.stick : undefined;
    const held = !!stick && now < stick.until;
    const changeAt = stick ? stick.until + (held ? 0 : response.brakeMs) : until;
    let end = Math.min(until, limit, Math.max(now, changeAt));
    if (held && stick.x && car.edgeLock === undefined) {
      // 최고 속도로도 경계에 닿을 수 없는 구간에서는 접촉 시각 계산을 생략한다.
      if (stick.cliffAt === undefined && 1 - Math.abs(car.x) <= FLIGHT_SPEED * (end - now) / 1000 + 1e-9) {
        const touch = edgeTime(car.x, stick.vx, stick.x, response.steer, (end - now) / 1000, Math.sign(stick.x));
        if (touch !== undefined) stick.cliffAt = now + touch * 1000 + CLIFF_MS;
      }
      if (stick.cliffAt !== undefined) end = Math.min(end, stick.cliffAt);
    }
    const row = Math.floor(car.distance / GAP) + 1;
    const gap = row * GAP - car.distance;
    const acceleration = accelerating ? 10 : 0;
    let dt = (end - now) / 1000;
    const distance = dt * (speed + acceleration * dt / 2);
    const crossing = distance + 1e-9 >= gap;
    if (crossing) {
      dt = Math.min(dt, 2 * gap / (speed + Math.sqrt(speed * speed + 2 * acceleration * gap)));
    }
    const previous = now;
    now = crossing ? Math.min(end, now + dt * 1000) : end;
    car.speed = (accelerating || turbo) && now >= limit ? 25 : speed + acceleration * dt;
    if (stick) {
      fly(car, stick, held, dt, held ? response.steer : response.brake);
      if (!held && now >= changeAt) car.stick = undefined;
    } else if (grip && car.slide) {
      car.slide.elapsed += now - previous;
      const motion = slideAt(car.slide, car.lane, grip);
      car.x = motion.x;
      if (motion.done) car.slide = undefined;
    } else {
      const side = dt * 1000 / LANE_MS;
      car.x = Math.abs(car.lane - car.x) <= side + 1e-6 ? car.lane : car.x + Math.sign(car.lane - car.x) * side;
      if (state.flight && car.targetAltitude !== undefined) {
        const delta = car.targetAltitude - car.altitude;
        car.altitude = Math.abs(delta) <= side + 1e-6 ? car.targetAltitude : car.altitude + Math.sign(delta) * side;
      }
    }
    if (car.edgeLock !== undefined && car.x !== car.edgeLock) car.edgeLock = undefined;
    // 이분 탐색 오차(최대 420ms / 2^32)로 정확히 250ms인 입력이 한 틱 늦어지지 않게 한다.
    if (held && stick.cliffAt !== undefined && now + 1e-7 >= stick.cliffAt) {
      stick.cliffAt = undefined;
      if (car.x === Math.sign(stick.x)) hitEdge(car, now, "cliff");
    }
    // 미끄러질 때도 목표 차선 중심을 처음 통과한 순간 한 번만 충전한다.
    if (car.drift && (car.x - car.lane) * car.drift >= 0) {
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
  const online: Driver[] = [];
  let showEdge = false;
  for (const car of Object.values(state.drivers)) {
    if (!car.online) continue;
    online.push(car);
    if (car.edgeHit && car.slowUntil > state.time) showEdge = true;
  }
  function player(car: Driver): Player {
    restore(car);
    const { id, name, x, distance, speed, altitude, drift, charge, item, rings } = car;
    const row: Player = {
      // 가속을 여러 틱으로 나눠 더해도 반올림 경계에서 표시 속도가 같도록 한다.
      id, name, x, distance: Math.floor(distance * 10) / 10, speed: Math.round(speed + 1e-10),
      altitude, drift, charge, item, rings, driftReady: car.driftUntil > state.time,
      shieldMs: Math.max(0, Math.ceil(car.shieldUntil - state.time)),
      boostMs: Math.max(0, Math.ceil(car.boostUntil - state.time)),
    };
    // 충돌 시에도 모든 행의 열을 통일해 arena1 압축을 유지한다.
    if (showEdge) row.edgeHit = car.slowUntil > state.time ? car.edgeHit ?? null : null;
    return row;
  }
  const rank = (a: Player, b: Player) => b.distance - a.distance;
  const course = { road: state.road, ...(state.weather ? { weather: state.weather } : {}) };
  if (!state.flight) return { ...course, players: online.map(player).sort(rank) };
  const players = online.map(car => {
    const row = player(car) as Player & FlightStatus;
    const slowMs = Math.max(0, Math.ceil(car.slowUntil - state.time - 1e-7));
    const targetAltitude = car.targetAltitude ?? car.altitude;
    row.targetAltitude = targetAltitude;
    row.vx = car.stick?.vx ?? Math.sign(car.lane - car.x) * 1000 / LANE_MS;
    row.vy = car.stick?.vy ?? Math.sign(targetAltitude - car.altitude) * 1000 / LANE_MS;
    row.impact = slowMs && !row.edgeHit ? car.impact ?? "mine" : null;
    row.slowMs = slowMs;
    return row;
  });
  return { ...course, flight: true, players: players.sort(rank) };
}
