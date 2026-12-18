import type { Run } from "./engine";

type Car = { id: string; name: string; x: number; distance: number; speed: number };
export type DriveFrame = { road: number; players: Car[] };
type Driver = Car & { lane: number; online: boolean; boostUntil: number; slowUntil: number };
export type DriveState = { time: number; road: number; drivers: Record<string, Driver> };

export const GAP = 44;
// 모든 차가 같은 코스에서 각자 아이템을 획득한다.
export function roadRow(seed: number, row: number) {
  let hash = Math.imul(row ^ seed, 0x45d9f3b);
  hash = Math.imul(hash ^ (hash >>> 16), 0x45d9f3b) >>> 0;
  const cone = hash % 3;
  return { cone: cone - 1, turbo: (cone + 1 + ((hash >>> 8) & 1)) % 3 - 1 };
}

export function syncDrive(state: DriveState, online: { id: string; nickname: string }[]) {
  for (const car of Object.values(state.drivers)) car.online = false;
  for (const { id, nickname } of online) {
    const car = state.drivers[id] ??= {
      id, name: nickname, x: 0, lane: 0, distance: 0, speed: 16, boostUntil: 0, slowUntil: 0, online: true,
    };
    car.online = true;
  }
}

export function turn(state: DriveState, id: string, x: number) {
  const car = state.drivers[id];
  if (car?.online) car.lane = Math.min(1, Math.max(-1, car.lane + Math.sign(x)));
}

export function advanceDrive(state: DriveState, until: number, runs: Record<string, Run>) {
  const cars = Object.values(state.drivers).filter(car => car.online);
  while (state.time < until) {
    const dt = Math.min(40, until - state.time);
    state.time += dt;
    for (const car of cars) {
      car.x += Math.max(-dt / 240, Math.min(dt / 240, car.lane - car.x));
      car.speed = state.time < car.slowUntil ? 10 : state.time < car.boostUntil ? 36 : Math.min(25, car.speed + dt / 100);
      const row = Math.floor(car.distance / GAP) + 1;
      car.distance += car.speed * dt / 1000;
      if (car.distance >= row * GAP) {
        const { cone, turbo } = roadRow(state.road, row);
        if (Math.abs(car.x - cone) < 0.45) {
          car.slowUntil = state.time + 1050;
          car.boostUntil = 0;
        } else if (Math.abs(car.x - turbo) < 0.45) {
          car.boostUntil = state.time + 1250;
        }
      }
    }
  }
  for (const car of cars) {
    const run = runs[car.id];
    if (run) {
      run.played = true;
      run.value = Math.floor(car.distance);
    }
  }
}

export function driveFrame(state: DriveState): DriveFrame {
  return { road: state.road, players: Object.values(state.drivers).filter(car => car.online)
    .map(({ id, name, x, distance, speed }) => ({ id, name, x, distance: Math.floor(distance * 10) / 10, speed: Math.round(speed) }))
    .sort((a, b) => b.distance - a.distance) };
}
