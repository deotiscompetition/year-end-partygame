import assert from "node:assert/strict";
import test from "node:test";
import { newRun } from "../src/game/engine.ts";
import {
  newRelay, syncRelay, shakeRelay, advanceRelay, relayFrame, RELAY_BEATS, RELAY_PERIOD, RELAY_WINDOW,
} from "../src/game/relay.ts";

const start = 1_800_000_012_345;
const players = Array.from({length: 30}, (_, i) => ({ id: "p" + i, nickname: "선수" + i }));
function race(count = 1) {
  const state = newRelay(start);
  syncRelay(state, players.slice(0, count));
  return state;
}
const shake = (s, ms, delay = 0, id = "p0") => shakeRelay(s, id, start + ms, start + ms + delay);
const frame = s => relayFrame(s).players[0];
const tick = (s, ms, runs = {}) => advanceRelay(s, start + ms, runs);

test("절대시각과 ±180ms 경계, 다음 주기 초기화와 2초 부스트", () => {
  assert.deepEqual(RELAY_BEATS, [3000, 4000, 4500]);
  assert.equal(RELAY_PERIOD, 6000);
  assert.equal(RELAY_WINDOW, 180);
  for (const offset of [-180, 0, 180]) {
    const s = race();
    assert.equal(relayFrame(s).startedAt, start);
    for (const [i, beat] of RELAY_BEATS.entries()) {
      shake(s, beat + offset, 90);
      assert.equal(frame(s).hits, i + 1);
      assert.equal(frame(s).boostMs, i === 2 ? 2000 : 0);
    }
    tick(s, 6000);
    assert.equal(frame(s).hits, 0);
    assert.equal(frame(s).failed, false);
    assert.equal(frame(s).boostMs, 590 + offset);
    tick(s, 6590 + offset);
    assert.equal(frame(s).boostMs, 0);
  }
});

test("한 박자 누락·범위 이탈·박자 사이 추가 흔들기·연타는 가속 보상 제외", () => {
  for (const times of [
    [3000, 4500], [2819, 4000, 4500], [3000, 4000, 4681],
    [3000, 3010, 4000, 4500], [3000, 3500, 4000, 4500],
    Array.from({length: 101}, (_, i) => 2700 + i * 20),
  ]) {
    const s = race();
    for (const ms of times) shake(s, ms);
    assert.equal(frame(s).boostMs, 0);
    assert.ok(frame(s).speed <= 10);
    for (const beat of RELAY_BEATS) shake(s, 6000 + beat);
    assert.equal(frame(s).boostMs, 2000);
  }
});

test("첫 박자 누락 시 두 번째 박자는 실패, 무입력 실패와 다음 주기 초기화", () => {
  const s = race();
  shake(s, 4000);
  assert.equal(frame(s).hits, 0);
  assert.equal(frame(s).failed, true);
  shake(s, 4500);
  assert.equal(frame(s).boostMs, 0);
  tick(s, 6000);
  assert.equal(frame(s).failed, false);
  tick(s, 9600);
  assert.equal(frame(s).failed, true);
  tick(s, 12000);
  assert.equal(frame(s).failed, false);
});

test("미래 80ms는 수신 시각으로 제한하고 81ms는 거절", () => {
  const s = race();
  shake(s, 2820, -80);
  assert.ok(frame(s).speed > 0);
  assert.equal(frame(s).hits, 0);
  shake(s, 3081, -81);
  assert.equal(frame(s).hits, 0);
  shake(s, 3080, -80);
  shake(s, 3080, 20);
  assert.equal(frame(s).hits, 1);
  assert.equal(frame(s).failed, false);
  shake(s, 4500);
  assert.equal(frame(s).hits, 1);
  assert.equal(frame(s).failed, true);
});

test("중복·역순·과거·미래·비정상·미등록 입력 무시, 수신 시각도 연타 제한", () => {
  const s = race();
  shake(s, 3000);
  const before = structuredClone(s);
  shake(s, 3000, 50);
  shake(s, 2999, 80);
  shake(s, 4000, 700);
  shake(s, 4000, -81);
  shake(s, NaN);
  shake(s, 4000, Infinity);
  shake(s, 4000, 0, "missing");
  assert.deepEqual(s, before);
  shake(s, 4000);
  shake(s, 4500);
  assert.equal(frame(s).boostMs, 2000);
  const spam = race();
  shake(spam, 0, 300);
  shake(spam, 150, 150);
  shake(spam, 300);
  assert.equal(frame(spam).speed, 1.8);
});

test("연속 흔들기 가속과 자연 정지, 틱 간격에 무관한 거리와 순위", () => {
  const s = race(2);
  const runs = { p0: newRun(), p1: newRun() };
  for (const t of [0, 200, 400]) shake(s, t);
  assert.ok(frame(s).speed > 1.8);
  const copy = structuredClone(s);
  tick(s, 600, runs);
  assert.ok(frame(s).speed < frame(copy).speed);
  tick(s, 3000, runs);
  for (let ms = 410; ms <= 3000; ms += 10) tick(copy, ms);
  assert.deepEqual(relayFrame(s), relayFrame(copy));
  assert.equal(frame(s).speed, 0);
  assert.equal(runs.p0.played, true);
  assert.equal(runs.p0.value, frame(s).distance);
  assert.ok(runs.p0.value > runs.p1.value);
  const before = structuredClone(s);
  tick(s, 800, runs);
  assert.deepEqual(s, before);
});

test("재접속 시 거리와 박자 보존, 미접속 중 득점과 과거 입력 차단", () => {
  let s = race();
  const runs = { p0: newRun() };
  shake(s, 3000);
  tick(s, 3200, runs);
  const distance = runs.p0.value;
  syncRelay(s, []);
  shake(s, 3700);
  tick(s, 3900, runs);
  assert.equal(relayFrame(s).players.length, 0);
  s = JSON.parse(JSON.stringify(s));
  syncRelay(s, players.slice(0, 1));
  assert.equal(frame(s).distance, distance);
  shake(s, 3850, 100);
  assert.equal(frame(s).hits, 1);
  shake(s, 4000);
  shake(s, 4500);
  assert.equal(frame(s).boostMs, 2000);
  tick(s, 4600, runs);
  assert.ok(runs.p0.value > distance);
});

test("30명 45초 점수와 관리자 지정 60초까지 연장", () => {
  const s = race(30);
  const runs = Object.fromEntries(players.map(p => [p.id, newRun()]));
  for (let ms = 0; ms < 45000; ms += 100) {
    tick(s, ms, runs);
    if (ms % 200 === 0) for (const p of players) shake(s, ms, 0, p.id);
  }
  tick(s, 45000, runs);
  assert.equal(relayFrame(s).players.length, 30);
  assert.ok(Object.values(runs).every(r => r.played && r.value > 0 && r.value === frame(s).distance));
  const distance = runs.p0.value;
  shake(s, 46000);
  tick(s, 60000, runs);
  assert.equal(s.time, start + 60000);
  assert.ok(runs.p0.value > runs.p1.value && runs.p1.value > distance);
});
