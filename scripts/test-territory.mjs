import assert from "node:assert/strict";
import test from "node:test";
import { claim, enclosed, landView, newTerritory, CLAIM_MS } from "../src/game/territory.ts";
import { newRun } from "../src/game/engine.ts";

test("땅따먹기 인원별 지도와 외부 공개 범위", () => {
  for (const [count, size] of [[1,6],[4,6],[5,8],[12,8],[13,10],[50,10],[500,10]]) {
    const land = newTerritory(count);
    assert.equal(land.size, size);
    assert.deepEqual(Object.keys(landView(land)).sort(), ["board","cells","gems","size"]);
    assert.equal(land.cells.length, size ** 2);
    assert.equal(land.gems.length, new Set(land.gems).size);
    assert.ok(land.gems.every(i => i >= 0 && i < size ** 2));
  }
});

test("선점한 칸, 만료된 판, 연타, 잘못된 좌표는 기록에 영향을 주지 않는다", () => {
  const land = newTerritory(4);
  const runs = { a: newRun(), b: newRun() };
  const place = (id, cell, now, board = 1) => claim(land, runs, id, id === "a" ? 1 : 2, board, cell, now, 4);
  assert.ok(place("a", land.gems[0], 0));
  assert.equal(runs.a.value, 3);
  assert.equal(place("b", land.gems[0], 1), false);
  assert.equal(place("a", 0, CLAIM_MS - 1), false);
  assert.ok(place("a", 0, CLAIM_MS));
  for (const cell of [-1,1.5,NaN,36,99]) assert.equal(place("b", cell, 1000), false);
  assert.equal(place("b", 1, 1000, 2), false);
  assert.deepEqual(runs.b, newRun());
  assert.equal(runs.a.value, 4);
});

test("네 방향으로 같은 조 깃발 사이에 낀 상대 땅만 뒤집고 보석 보너스는 남긴다", () => {
  const land = newTerritory(4);
  const runs = { a: newRun(), b: newRun(), c: newRun() };
  const edges = [2,12,16,26], middle = [8,13,15,20];
  land.gems = [8];
  for (const [i,cell] of edges.entries()) assert.ok(claim(land,runs,"a",1,1,cell,i*500,4));
  for (const [i,cell] of middle.entries()) assert.ok(claim(land,runs,"b",2,1,cell,i*500,4));
  assert.deepEqual(new Set(enclosed(land,1,14)),new Set(middle));
  assert.ok(claim(land,runs,"c",1,1,14,2000,4));
  assert.equal(runs.a.value,4);
  assert.equal(runs.c.value,5);
  assert.equal(runs.b.value,2);
  assert.ok(middle.every(i => land.holders[i] === "c" && land.cells[i] === 1));
});

test("행 경계와 빈 칸을 건너뛴 포위 방지", () => {
  const land = newTerritory(3);
  land.cells[6] = 2;
  land.cells[7] = 1;
  land.cells[11] = 2;
  land.cells[23] = 1;
  assert.deepEqual(enclosed(land,1,5), []);
});

test("지도 완성 시 점수·대기시간을 보존하고 판과 지도를 교체", () => {
  const land = newTerritory(1), runs = {a:newRun()};
  const expected = land.cells.length + 2 * land.gems.length;
  for(let i = 0; i < 36; i++) assert.ok(claim(land,runs,"a",1,1,i,i*500,1));
  assert.equal(land.board,2);
  assert.ok(land.cells.every(i => !i));
  assert.equal(runs.a.value,expected);
  assert.equal(claim(land,runs,"a",1,2,1,17501,1),false);
  assert.equal(claim(land,runs,"a",1,1,1,18000,1),false);
  assert.ok(claim(land,runs,"a",1,2,1,18000,1));
});

test("50명이 뛰는 동안 총점은 깃발과 획득한 보석의 합이다", () => {
  const land = newTerritory(50);
  const runs = Object.fromEntries(Array.from({length:50},(_,i) => ["p"+i, newRun()]));
  let total = 0;
  for (let i = 0; i < 2000; i++) {
    const cell = i * 67 % 100;
    const id = "p"+(i%50);
    total += land.gems.includes(cell) ? 3 : 1;
    assert.ok(claim(land,runs,id,1+i%50,land.board,cell,i*10,50));
  }
  assert.equal(land.board,21);
  assert.equal(Object.values(runs).reduce((n,r)=>n+r.value,0),total);
  assert.ok(Object.values(runs).every(r=>r.played && r.value>=0));
});
