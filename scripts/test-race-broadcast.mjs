import test from "node:test";
import assert from "node:assert/strict";
import { nearbyRivals, racePlaces } from "../src/game/raceBroadcast.ts";

const racer = (id, distance, x = 0, altitude = 0) => ({ id, distance, x, altitude });

test("선두 카메라는 추격 팩을 포함하지만 개인 시야는 유지한다", () => {
  const cars = [racer("a", 153), racer("b", 152, -1), racer("c", 145), racer("d", 144, 1)];
  assert.deepEqual(nearbyRivals(cars, cars[0]), []);
  assert.deepEqual(nearbyRivals(cars, cars[0], true).map(v=>v.id), ["c","b"]);
  assert.deepEqual(nearbyRivals(cars, cars[2]).map(v=>v.id), ["b","a"]);
  assert.deepEqual(nearbyRivals(cars, cars[2], true).map(v=>v.id), ["d","b","a"]);
});

test("동시 출발 50명은 같은 위치에 겹치지 않고 정수 거리 동점은 같은 순위다", () => {
  const pack = Array.from({length:50},(_,i)=>racer(String(i), 0, i%3-1));
  assert.equal(nearbyRivals(pack,pack[0],true).length,2);
  assert.deepEqual(racePlaces(pack),Array(50).fill(1));
  const overtaking = [racer("b",50.9),racer("a",50.1),racer("d",49.8),racer("c",46)];
  assert.deepEqual(racePlaces(overtaking),[1,1,3,4]);
  assert.deepEqual(nearbyRivals(overtaking,overtaking[0],true).map(p=>p.id),["c"]);
});

test("시점 고정 시 먼 차량과 뒤쪽 중복 차량을 제외한다", () => {
  const racers=[racer("far",212,1),racer("ahead",211,1),racer("cam",101),racer("behind",99,1),racer("other",97,1)];
  assert.deepEqual(nearbyRivals(racers,racers[2],true).map(p=>p.id),["other","ahead"]);
  assert.deepEqual(racePlaces([]),[]);
});
