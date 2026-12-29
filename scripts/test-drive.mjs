import assert from "node:assert/strict";
import test from "node:test";
import { newRun } from "../src/game/engine.ts";
import { encodeArena, decodeArena } from "../src/game/arenaWire.ts";
import { GAP, advanceDrive, driveAction, driveFrame, flightRow, roadRow, steerFlight, syncDrive, turn } from "../src/game/drive.ts";

const start = 1_800_001_234_567;
const players = Array.from({ length: 30 }, (_, i) => ({ id: "p" + i, nickname: "선수" + i }));
function race(flight = false, count = 1) {
  const s = { time: start, road: 42, drivers: {}, flight };
  syncDrive(s, players.slice(0, count));
  return s;
}
const tick = (s, ms, runs = {}) => advanceDrive(s, s.time + ms, runs);
const act = (s, action) => driveAction(s, "p0", action);
const player = s => driveFrame(s).players.find(p => p.id === "p0");

// 일반 주행·부스트에서 다음 행까지 정확히 100ms 남은 위치에 놓는다.
function approach(s, row, x, altitude = 0) {
  const speed = s.drivers.p0.boostUntil > s.time ? 36 : 25;
  Object.assign(s.drivers.p0, { lane: x, x, altitude, speed, distance: row * GAP - speed / 10 });
  if (s.flight) s.drivers.p0.targetAltitude = altitude;
}

test("차량 프레임 및 구 저장 상태 호환, 비행 경로의 시드 재현과 9칸 분포", () => {
  assert.equal(GAP, 44);
  const s = race();
  s.drivers.p0 = {id:"p0",name:"기존",x:0,lane:0,distance:18,speed:25,online:true,boostUntil:0,slowUntil:0};
  assert.deepEqual(driveFrame(s), {road:42,players:[{
    id:"p0",name:"기존",x:0,distance:18,speed:25,altitude:0,drift:0,driftReady:false,
    charge:0,item:null,shieldMs:0,boostMs:0,rings:0,
  }]});
  assert.equal(driveFrame(race(true)).flight, true);
  const cells = new Set();
  for (const seed of [0, 42, 0xffffffff]) {
    for (let row = 1; row <= 100; row++) {
      const path = flightRow(seed, row);
      assert.deepEqual(path, flightRow(seed, row));
      assert.ok(Object.values(path).every(v => [-1,0,1].includes(v)));
      assert.ok(path.ring !== path.hazard || path.altitude !== path.hazardAltitude);
      assert.ok(path.wall !== path.ring || path.wallAltitude !== path.altitude);
      assert.ok(path.wall !== path.hazard || path.wallAltitude !== path.hazardAltitude);
      cells.add(path.ring * 3 + path.altitude);
    }
  }
  assert.equal(cells.size, 9);
});

test("좌우 드리프트 완료 때만 50씩 충전, 100 상한과 수동 부스터 중복 방지", () => {
  const s = race();
  act(s, "up");
  assert.equal(player(s).altitude, 0);
  for (const direction of [-1, 1, 1]) {
    const before = player(s).charge;
    act(s, "drift");
    assert.ok(player(s).driftReady);
    turn(s, "p0", direction);
    turn(s, "p0", direction);
    act(s, "drift");
    tick(s, 239);
    assert.equal(player(s).drift, direction);
    assert.equal(player(s).driftReady, false);
    assert.equal(player(s).charge, before);
    tick(s, 1);
    assert.equal(player(s).drift, 0);
    assert.equal(player(s).charge, Math.min(100, before + 50));
    if (before === 0) act(s, "boost");
    assert.equal(player(s).boostMs, 0);
  }
  act(s, "boost");
  assert.equal(player(s).charge, 0);
  assert.equal(player(s).boostMs, 2000);
  assert.equal(player(s).speed, 36);
  tick(s, 100);
  act(s, "boost");
  assert.equal(player(s).boostMs, 1900);
});

test("드리프트 대기 연장·벽 밀기·역방향 취소·중간 발동으로 충전 불가", () => {
  const s = race();
  act(s, "drift");
  tick(s, 1499);
  act(s, "drift");
  assert.equal(player(s).driftReady, true);
  tick(s, 1);
  assert.equal(player(s).driftReady, false);
  turn(s, "p0", 1);
  act(s, "drift");
  tick(s, 240);
  act(s, "drift");
  turn(s, "p0", 1);
  turn(s, "p0", NaN);
  tick(s, 240);
  assert.equal(player(s).charge, 0);
  turn(s, "p0", -1);
  tick(s, 80);
  assert.equal(player(s).drift, -1);
  turn(s, "p0", 1);
  tick(s, 240);
  assert.equal(player(s).x, 1);
  assert.equal(player(s).charge, 0);
});

test("대기 종료 직전 시작한 드리프트는 저장 복원 후에도 차선 도착 시 한 번만 충전", () => {
  const s = race();
  act(s, "drift");
  tick(s, 1499);
  turn(s, "p0", -1);
  tick(s, 120);
  const copy = JSON.parse(JSON.stringify(s));
  syncDrive(copy, players.slice(0, 2));
  assert.equal(player(copy).drift, -1);
  tick(copy, 120);
  assert.equal(player(copy).charge, 50);
  tick(copy, 0);
  tick(copy, 120);
  assert.equal(player(copy).charge, 50);
});

test("기존 콘·터보, 짝수 행 빈 차선 아이템 한 칸과 방패 1회", () => {
  const s = race();
  for (const row of [1, 2, 4]) {
    const {cone, turbo} = roadRow(s.road, row);
    approach(s, row, -cone - turbo);
    tick(s, 100);
    assert.equal(player(s).item, row === 1 ? null : "shield");
  }
  act(s, "use");
  assert.equal(player(s).item, null);
  assert.equal(player(s).shieldMs, 4000);
  approach(s, 5, roadRow(s.road, 5).cone);
  tick(s, 100);
  assert.equal(player(s).shieldMs, 0);
  assert.equal(player(s).speed, 25);
  approach(s, 6, roadRow(s.road, 6).cone);
  tick(s, 100);
  assert.equal(player(s).speed, 10);
  tick(s, 1050);
  approach(s, 7, roadRow(s.road, 7).turbo);
  tick(s, 100);
  assert.equal(player(s).boostMs, 1250);
  assert.equal(player(s).speed, 36);
  const {cone, turbo} = roadRow(s.road, 8);
  approach(s, 8, -cone - turbo);
  tick(s, 100);
  act(s, "use");
  assert.equal(player(s).item, "boost");
  tick(s, 1150);
  act(s, "use");
  assert.equal(player(s).item, null);
  assert.equal(player(s).boostMs, 2000);
});

test("비행 전용 상하 조절, 동일 차선 다른 고도, 링 1회 지급과 위험물 감속", () => {
  const s = race(true);
  act(s, "drift");
  assert.equal(player(s).driftReady, false);
  act(s, "up");
  act(s, "down");
  assert.equal(player(s).altitude, 0);
  assert.equal(player(s).targetAltitude, 1);
  tick(s, 120);
  assert.equal(player(s).altitude, 0.5);
  tick(s, 120);
  assert.equal(player(s).altitude, 1);
  for (const altitude of [0, -1, -1]) {
    act(s, "down");
    assert.equal(player(s).targetAltitude, altitude);
    tick(s, 240);
    assert.equal(player(s).altitude, altitude);
  }
  const path = flightRow(s.road, 1);
  const other = [-1,0,1].find(h => h !== path.altitude &&
    (path.ring !== path.hazard || h !== path.hazardAltitude) && (path.ring !== path.wall || h !== path.wallAltitude));
  approach(s, 1, path.ring, other);
  tick(s, 100);
  assert.equal(player(s).rings, 0);
  assert.equal(player(s).speed, 25);
  for (const row of [2, 3]) {
    const {ring, altitude} = flightRow(s.road, row);
    approach(s, row, ring, altitude);
    tick(s, 100);
    assert.equal(player(s).boostMs, 1250);
    assert.equal(player(s).speed, 36);
    tick(s, 0);
    tick(s, 80);
    assert.equal(player(s).rings, row - 1);
    assert.equal(player(s).charge, (row - 1) * 50);
    assert.equal(player(s).item, row === 2 ? "shield" : "boost");
    if (row === 2) act(s, "use");
  }
  act(s, "boost");
  assert.equal(player(s).charge, 100);
  assert.equal(player(s).boostMs, 1170);
  for (const row of [4, 5]) {
    const {hazard, hazardAltitude} = flightRow(s.road, row);
    approach(s, row, hazard, hazardAltitude);
    tick(s, 100);
    assert.equal(player(s).shieldMs, 0);
    assert.equal(player(s).impact, row === 4 ? null : "mine");
    assert.equal(player(s).speed, row === 4 ? 36 : 10);
  }
  assert.equal(player(s).boostMs, 0);
  act(s, "boost");
  assert.equal(player(s).charge, 0);
  assert.equal(player(s).boostMs, 2000);
  assert.equal(player(s).slowMs, 0);
  act(s, "use");
  assert.equal(player(s).item, "boost");
  assert.equal(player(s).speed, 36);
});

test("황금 링 부스트 만료 후 보관형 부스터 사용, 수동 부스트 도중 링은 지속 시간을 줄이지 않음", () => {
  const s = race(true);
  s.drivers.p0.rings = 1;
  approach(s, 2, 0, -1);
  tick(s, 100);
  act(s, "use");
  assert.equal(player(s).item, "boost");
  tick(s, 1249);
  assert.equal(player(s).boostMs, 1);
  tick(s, 1);
  assert.equal(player(s).speed, 25);
  act(s, "use");
  assert.equal(player(s).item, null);
  assert.equal(player(s).boostMs, 2000);
  approach(s, 4, -1, -1);
  tick(s, 100);
  assert.equal(player(s).boostMs, 1900);
  assert.equal(player(s).rings, 3);
});

test("자동차는 양쪽 바깥 차선 도착 뒤 추가 입력만 난간 충돌, 안쪽 복귀 전 재충돌 없음", () => {
  for (const side of [-1, 1]) {
    const s = race();
    turn(s, "p0", side);
    tick(s, 239);
    turn(s, "p0", side);
    tick(s, 1);
    assert.equal(player(s).x, side);
    assert.ok(!("edgeHit" in player(s)));
    s.drivers.p0.item = "boost";
    act(s, "use");
    turn(s, "p0", side);
    assert.equal(player(s).edgeHit, "rail");
    assert.equal(player(s).speed, 10);
    assert.equal(player(s).boostMs, 0);
    tick(s, 1049);
    turn(s, "p0", side);
    tick(s, 1);
    assert.ok(!("edgeHit" in player(s)));
    turn(s, "p0", side);
    assert.ok(!("edgeHit" in player(s)));
    turn(s, "p0", -side);
    tick(s, 240);
    turn(s, "p0", side);
    tick(s, 240);
    turn(s, "p0", side);
    assert.equal(player(s).edgeHit, "rail");
  }
});

test("기존 링·기뢰 위치 유지, 3×3 중 여섯 빈칸은 안전", () => {
  const gate = flightRow(42, 1);
  assert.deepEqual([gate.ring, gate.altitude, gate.hazard, gate.hazardAltitude], [1,-1,0,0]);
  for (const x of [-1,0,1]) for (const y of [-1,0,1]) {
    const s = race(true);
    approach(s, 1, x, y);
    tick(s, 100);
    const p = player(s);
    const mine = x === gate.hazard && y === gate.hazardAltitude;
    const wall = x === gate.wall && y === gate.wallAltitude;
    assert.equal(p.impact, mine ? "mine" : wall ? "wall" : null);
    assert.equal(p.slowMs, mine || wall ? 1050 : 0);
    assert.equal(p.rings, Number(x === gate.ring && y === gate.altitude));
  }
});

test("가로 5·세로 4 환산 후 반지름 1.8까지 통과, 3.1까지 테두리 충돌", () => {
  const gate = flightRow(42, 1);
  for (const [dx,dy,rings,impact] of [
    [1.8,0,1,null], [1.08,1.44,1,null], [1.801,0,0,"rim"], [1.4,1.4,0,"rim"],
    [3.1,0,0,"rim"], [0,3.1,0,"rim"], [3.101,0,0,null], [0,3.101,0,null],
  ]) {
    const s = race(true);
    approach(s, 1, gate.ring - dx / 5, gate.altitude + dy / 4);
    tick(s, 100);
    tick(s, 0);
    const p = player(s);
    assert.equal(p.rings, rings);
    assert.equal(p.charge, rings * 50);
    assert.equal(p.impact, impact);
    assert.equal(p.slowMs, impact ? 1050 : 0);
  }
});

test("벽 면·모서리와 조종석 반경 0.35 접촉 경계", () => {
  const {wall, wallAltitude} = flightRow(42, 1);
  for (const [dx,dy,hit] of [
    [2.45,0,true], [2.451,0,false], [0,2,true], [0,2.001,false],
    [2.31,1.93,true], [2.32,1.93,false],
  ]) {
    const s = race(true);
    approach(s, 1, wall - dx / 5, wallAltitude - dy / 4);
    tick(s, 100);
    assert.equal(player(s).impact, hit ? "wall" : null);
  }
});

test("상승·하강 중 통과 시각의 테두리 충돌, 1050ms 후 회복과 틱 독립성", () => {
  for (const action of ["up","down"]) {
    for (const interval of [10, 80, 600]) {
      const s = race(true);
      const {ring,altitude} = flightRow(s.road, 1);
      approach(s, 1, ring, action === "up" ? altitude : altitude + 1);
      s.drivers.p0.distance = GAP - 3; // 120ms 뒤 실제 고도는 -0.5
      act(s, action);
      for (let ms = 0; ms < 600; ms += interval) tick(s, Math.min(interval, 600 - ms));
      assert.equal(player(s).altitude, action === "up" ? 0 : -1);
      assert.equal(player(s).impact, "rim");
      assert.equal(player(s).rings, 0);
      assert.equal(player(s).slowMs, 570);
      assert.equal(player(s).speed, 10);
      tick(s, 569);
      assert.equal(player(s).slowMs, 1);
      tick(s, 1);
      assert.equal(player(s).slowMs, 0);
      assert.equal(player(s).impact, null);
      tick(s, 1500);
      assert.equal(player(s).speed, 25);
    }
  }
});

test("테두리와 벽이 겹치는 구간도 방패 한 번만 사용, 다음 벽에서 감속", () => {
  // 시드 42의 6행은 링 바로 아래에 벽이 있다.
  const s = race(true);
  const gate = flightRow(s.road, 6);
  assert.equal(gate.ring,gate.wall);
  assert.equal(gate.altitude - gate.wallAltitude,1);
  approach(s, 6, gate.ring, gate.altitude - 0.6);
  s.drivers.p0.item = "shield";
  act(s, "use");
  tick(s, 100);
  tick(s, 1);
  assert.equal(player(s).shieldMs, 0);
  assert.equal(player(s).impact, null);
  assert.equal(player(s).speed, 25);
  const next = flightRow(s.road, 7);
  approach(s, 7, next.wall, next.wallAltitude);
  tick(s, 100);
  assert.equal(player(s).impact, "wall");
  assert.equal(player(s).slowMs, 1050);
  s.drivers.p0.item = "boost";
  act(s, "use");
  assert.equal(player(s).impact, null);
  assert.equal(player(s).slowMs, 0);
});

test("재접속 시 거리·충전·아이템 보존, 중단한 드리프트와 미접속 입력 무효", () => {
  let s = race();
  Object.assign(s.drivers.p0, {item:"shield",charge:50});
  act(s, "drift");
  turn(s, "p0", 1);
  tick(s, 100);
  const distance = player(s).distance;
  syncDrive(s, []);
  act(s, "use");
  tick(s, 3000);
  s = JSON.parse(JSON.stringify(s));
  syncDrive(s, players.slice(0,1));
  assert.equal(player(s).distance, distance);
  tick(s, 300);
  assert.equal(player(s).charge, 50);
  assert.equal(player(s).item, "shield");
  assert.equal(player(s).drift, 0);
});

test("비행 중 부스트 재입력으로 연장·차감 불가, 접속이 끊겨도 만료", () => {
  const s = race(true);
  Object.assign(s.drivers.p0, {charge:100, item:"boost"});
  act(s, "use");
  tick(s, 200);
  act(s, "boost");
  assert.equal(player(s).charge, 100);
  assert.equal(player(s).boostMs, 1800);
  syncDrive(s, []);
  tick(s, 2100);
  syncDrive(s, players.slice(0,1));
  assert.equal(player(s).speed, 25);
  assert.equal(player(s).boostMs, 0);
  act(s, "boost");
  assert.equal(player(s).charge, 0);
  assert.equal(player(s).boostMs, 2000);
});

const steer = (s, x, y) => steerFlight(s, "p0", x, y);
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-8, `${a} != ${b}`);

test("바깥 링 수집 후 249ms까지 안전, 250ms에 절벽 충돌, 유지 신호로 감속 연장 불가", () => {
  const s = race(true);
  approach(s, 1, 1, -1);
  for (let i = 0; i < 2; i++) {
    steer(s, 1, 0);
    tick(s, 100);
  }
  steer(s, 0.5, 0);
  tick(s, 49);
  assert.equal(player(s).rings, 1);
  assert.equal(player(s).boostMs, 1101);
  assert.ok(!("edgeHit" in player(s)));
  tick(s, 1);
  assert.equal(player(s).edgeHit, "cliff");
  assert.equal(player(s).impact, null);
  assert.equal(player(s).slowMs, 1050);
  assert.equal(player(s).boostMs, 0);
  for (let i = 0; i < 11; i++) {
    steer(s, 1, 0);
    tick(s, 100);
  }
  assert.equal(player(s).slowMs, 0);
  assert.ok(!("edgeHit" in player(s)));
  steer(s, -1, 0);
  tick(s, 100);
  steer(s, 1, 0);
  tick(s, 300);
  steer(s, 1, 0);
  tick(s, 250);
  assert.equal(player(s).edgeHit, "cliff");
});

test("절벽 접촉 전 이동 시간 제외, 한 틱에 접촉·충돌·신호 만료 처리", () => {
  for (const step of [1, 100, 350, 500]) {
    const s = race(true);
    if (step === 350) s.time = 0;
    // 왼쪽 경계까지 지수 가속으로 정확히 100ms 걸리는 위치
    const x = -1 + 2.8 * (0.1 + Math.expm1(-1.3) / 13);
    Object.assign(s.drivers.p0, { lane: x, x });
    steer(s, -1, 0);
    if (step === 350) {
      tick(s, 350);
      assert.equal(player(s).slowMs, 1050);
      tick(s, 150);
    } else {
      for (let t = 0; t < 500; t += step) tick(s, step);
    }
    assert.equal(player(s).x, -1);
    assert.equal(player(s).edgeHit, "cliff");
    assert.equal(player(s).slowMs, 900);
    close(s.drivers.p0.distance, 16 * 0.35 + 5 * 0.35 ** 2 + 10 * 0.15);
  }
});

test("조이스틱 중립·수직 전환·재접속은 절벽 대기 초기화, 신호 만료 후 관성은 충돌 제외", () => {
  for (const stop of ["neutral", "vertical", "reconnect"]) {
    const s = race(true);
    Object.assign(s.drivers.p0, { x: -1, lane: -1 });
    steer(s, -1, 0);
    tick(s, 249);
    if (stop === "reconnect") {
      syncDrive(s, []);
      syncDrive(s, players.slice(0, 1));
    } else steer(s, 0, Number(stop === "vertical"));
    tick(s, 100);
    steer(s, -1, 0);
    tick(s, 249);
    assert.equal(player(s).slowMs, 0);
    tick(s, 1);
    assert.equal(player(s).edgeHit, "cliff");
  }
  const s = race(true);
  steer(s, 1, 0);
  tick(s, 900);
  assert.equal(player(s).x, 1);
  assert.equal(player(s).slowMs, 0);
});

test("방패가 난간과 절벽을 한 번 방어하면 같은 경계의 반복 입력과 저장 복원에도 안전", () => {
  for (const flight of [false, true]) {
    let s = race(flight);
    Object.assign(s.drivers.p0, { x: 1, lane: 1, item: "shield", charge: 100 });
    act(s, "use");
    act(s, "boost");
    for (let i = 0; i < 2; i++) {
      if (flight) steer(s, 1, 0);
      else turn(s, "p0", 1);
      tick(s, 300);
      assert.equal(player(s).shieldMs, 0);
      assert.equal(player(s).speed, 36);
      assert.ok(!("edgeHit" in player(s)));
      s = JSON.parse(JSON.stringify(s));
    }
  }
});

test("조이스틱 원형 제한과 비례 가속, 작은 입력 유지, 자동차와 비정상 입력 무시", () => {
  const road = race();
  steer(road, 1, 1);
  assert.deepEqual(road, race());
  const s = race(true);
  steer(s, NaN, 1);
  steer(s, 1, Infinity);
  steerFlight(s, "missing", 1, 1);
  assert.deepEqual(s, race(true));
  const small = race(true);
  let speed = 0;
  for (let i = 0; i < 5; i++) {
    steer(s, 1, -1);
    steer(small, 0.01, 0);
    tick(s, 100);
    tick(small, 100);
    const p = player(s);
    close(p.x, -p.altitude);
    close(p.vx, -p.vy);
    close(player(small).x, Math.SQRT2 * p.x * 0.01);
    const next = Math.hypot(p.vx, p.vy);
    assert.ok(next > speed && next <= 2.8);
    speed = next;
  }
  assert.ok(speed > 2.79);
});

test("마지막 유지신호 420ms 뒤 자동 해제와 수동 해제의 관성 및 정지 위치 일치", () => {
  const s = race(true);
  steer(s, -0.3, 0.4);
  tick(s, 100);
  steer(s, -0.3, 0.4);
  const copy = structuredClone(s);
  tick(s, 420);
  const before = player(s);
  assert.ok(before.vy > 1.11);
  tick(s, 50);
  assert.ok(player(s).altitude > before.altitude && player(s).vy < before.vy / 2);
  tick(s, 190);
  const stopped = player(s);
  assert.equal(stopped.vx, 0);
  assert.equal(stopped.vy, 0);
  tick(s, 800);
  assert.equal(player(s).x, stopped.x);
  assert.equal(player(s).altitude, stopped.altitude);
  tick(copy, 300);
  steer(copy, -0.3, 0.4);
  tick(copy, 120);
  steer(copy, 0, 0);
  tick(copy, 1040);
  close(player(copy).x, stopped.x);
  close(player(copy).altitude, stopped.altitude);
});

test("조이스틱과 기존 이동 중첩 차단, 해제 후 정수 칸 이동 허용", () => {
  const s = race(true);
  turn(s, "p0", 1);
  act(s, "up");
  tick(s, 60);
  steer(s, 0, -0.5);
  turn(s, "p0", -1);
  act(s, "up");
  tick(s, 100);
  const p = player(s);
  assert.equal(p.x, 0.25);
  assert.ok(p.altitude > 0 && p.altitude < 0.25 && p.vy < 0);
  steer(s, 0, 0);
  turn(s, "p0", -1);
  act(s, "down");
  tick(s, 240);
  assert.equal(player(s).altitude, 0);
  assert.equal(player(s).x, 0);
});

test("접속자 갱신·저장 복원은 조작 유지, 본인 재접속은 위치만 유지", () => {
  const s = race(true);
  steer(s, 0.3, -0.4);
  tick(s, 100);
  const copy = JSON.parse(JSON.stringify(s));
  syncDrive(copy, players.slice(0, 2));
  tick(s, 100);
  tick(copy, 100);
  assert.deepEqual(player(copy), player(s));
  const p = player(s);
  syncDrive(s, []);
  steer(s, -1, 1);
  syncDrive(s, players.slice(0, 1));
  tick(s, 300);
  assert.deepEqual([player(s).x, player(s).altitude, player(s).vx, player(s).vy], [p.x, p.altitude, 0, 0]);
});

test("경계에 닿기 직전 반전과 모서리 정지의 틱 독립성", () => {
  function reverse(step) {
    const s = race(true);
    steer(s, 1, -1);
    tick(s, 300);
    steer(s, 1, -1);
    tick(s, 270);
    assert.ok(player(s).x > 0.97 && player(s).x < 1);
    steer(s, -1, 1);
    for (let ms = 0; ms < 200; ms += step) tick(s, step);
    const reversed = player(s);
    for (let i = 0; i < 10; i++) {
      steer(s, -1, 1);
      tick(s, 100);
    }
    const p = player(s);
    assert.deepEqual([p.x, p.altitude, p.vx, p.vy], [-1, 1, 0, 0]);
    return reversed;
  }
  const a = reverse(1), b = reverse(200);
  for (const key of ["x", "altitude", "vx", "vy"]) close(a[key], b[key]);
});

test("조이스틱 이동 중 행 통과 시점의 소수 좌표로 링·테두리·벽·기뢰 판정", () => {
  for (const [x, y, ms, impact, rings] of [
    [1, -1, 150, null, 1], [1, -1, 250, "rim", 0], [1, 1, 230, "wall", 0], [0, 0, 200, "mine", 0],
  ]) {
    for (const step of [10, 800]) {
      const s = race(true);
      approach(s, 1, x, y);
      s.drivers.p0.distance = GAP - ms * 0.025;
      steer(s, -1, 0);
      for (let t = 0; t < 800; t += step) tick(s, step);
      const p = player(s);
      assert.equal(p.impact, impact);
      assert.equal(p.rings, rings);
      assert.equal(p.slowMs, impact ? 1050 - 800 + ms : 0);
    }
  }
});

test("30명 조이스틱 100ms 유지신호와 비행 속도 압축 전송", () => {
  const s = race(true, 30);
  for (let t = 0; t < 45000; t += 100) {
    for (const [i, p] of players.entries()) {
      const angle = i + t / 500;
      steerFlight(s, p.id, Math.cos(angle), Math.sin(angle));
    }
    tick(s, 100);
    const frame = driveFrame(s);
    for (const p of frame.players) {
      assert.ok(Math.abs(p.x) <= 1 && Math.abs(p.altitude) <= 1);
      assert.ok(Math.hypot(p.vx, p.vy) <= 2.8 + 1e-9);
    }
    if (t % 5000 === 0) assert.deepEqual(decodeArena(JSON.parse(encodeArena(frame, start + t))).frame, frame);
  }
  assert.equal(driveFrame(s).players.length, 30);
});

for (const flight of [false, true]) {
  test((flight ? "비행" : "주행") + " 30명 거리 순위·압축 전송·틱 간격 대조", () => {
    function simulate(interval) {
      const s = race(flight, 30);
      const runs = Object.fromEntries(players.map(p => [p.id,newRun()]));
      for (let t = 0; t < 45000; t += interval) {
        if (t % 600 === 0) {
          for (const [i,p] of players.entries()) {
            const dir = (i + t / 600) % 4 < 2 ? -1 : 1;
            driveAction(s, p.id, flight ? (dir < 0 ? "down" : "up") : "drift");
            turn(s, p.id, dir);
            if (i % 3) driveAction(s, p.id, "use");
            if (i % 2) driveAction(s, p.id, "boost");
          }
        }
        tick(s, interval, runs);
      }
      const frame = driveFrame(s);
      assert.equal(frame.players.length, 30);
      assert.deepEqual(decodeArena(JSON.parse(encodeArena(frame, start))).frame, frame);
      frame.players.forEach((p,i)=>{
        assert.ok(runs[p.id].played && p.distance > 0);
        assert.equal(runs[p.id].value, Math.floor(p.distance));
        if (i) assert.ok(frame.players[i-1].distance >= p.distance);
      });
      return frame;
    }
    assert.deepEqual(simulate(20), simulate(600));
  });
}

test("30명 중 한 명만 측면 충돌해도 전송 표와 복원 결과 유지", () => {
  for (const flight of [false,true]) {
    const s = race(flight,30);
    Object.assign(s.drivers.p1,{x:1,lane:1});
    if(flight){
      steerFlight(s,"p1",1,0);
      tick(s,260);
    }else turn(s,"p1",1);
    const frame=driveFrame(s);
    const packet=JSON.parse(encodeArena(frame,start));
    assert.equal(packet.frame.players.rows.length,30);
    assert.equal(frame.players.find(p=>p.id==="p1").edgeHit,flight?"cliff":"rail");
    assert.deepEqual(decodeArena(packet).frame,frame);
  }
});
