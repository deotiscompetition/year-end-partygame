import type { DriveFrame } from "./drive";

type Racer = DriveFrame["players"][number];

/** 서버는 거리 내림차순, 순위는 게임의 미터 단위 기록 기준이다. */
export function racePlaces(players: Racer[]) {
  const places: number[] = [];
  players.forEach((p, i) => places.push(i && Math.floor(p.distance) === Math.floor(players[i-1].distance) ? places[i-1] : i+1));
  return places;
}

/** 중계 카메라에 보이는 후속 팩까지 그린다. 같은 자리에 겹치면 가까운 한 대만 남긴다. */
export function nearbyRivals(players: Racer[], car: Racer, broadcast = false) {
  const occupied = new Set<number>();
  const rivals: Racer[] = [];
  for (let i=players.length-1;i>=0;i--) {
    const p=players[i];
    const gap=p.distance-car.distance;
    if (gap>110) break;
    if (p.id===car.id || gap < (broadcast ? -8 : 0)) continue;
    if (Math.abs(gap)<(broadcast?4:8) && Math.abs(car.altitude-p.altitude)<.55 && Math.abs(car.x-p.x)<.6) continue;
    const tile=Math.floor(gap/10)*9+Math.round(p.altitude)*3+Math.round(p.x);
    if (occupied.has(tile)) continue;
    occupied.add(tile);
    rivals.push(p);
  }
  return rivals;
}
