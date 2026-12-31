import test from "node:test";
import assert from "node:assert/strict";
import { roundBudget } from "../src/game/roundBudget.ts";

test("카운트다운과 경기 시간이 방 만료와 일치하면 시간 부족으로 판정한다", () => {
  const game = [{ durationSec: 60 }];
  for (const [ms, fits] of [[62999, false], [63000, false], [63001, true]]) {
    const result = roundBudget(ms, 3000, game);
    assert.equal(result.requiredMs, 63000);
    assert.equal(result.fits, fits);
  }
});

test("카운트다운 중 만료되면 시작할 수 없고, 결과 확인 여유는 안내만 한다", () => {
  const game = [{ durationSec: 5 }];
  for (const ms of [-1, 0, 2999, 3000]) assert.equal(roundBudget(ms, 3000, game).canStart, false);
  assert.equal(roundBudget(3001, 3000, game).canStart, true);
  assert.equal(roundBudget(8000, 3000, game).tight, false);
  assert.equal(roundBudget(8001, 3000, game).tight, true);
  assert.equal(roundBudget(18000, 3000, game).tight, true);
  assert.equal(roundBudget(18001, 3000, game).tight, false);
});

test("추천 순서에는 남은 경기마다 카운트다운과 지정 시간을 더한다", () => {
  const games = [{ durationSec: 12 }, { durationSec: 35 }, { durationSec: 30 }];
  assert.equal(roundBudget(86000, 3000, games).requiredMs, 86000);
  assert.equal(roundBudget(86000, 3000, games).fits, false);
  assert.equal(roundBudget(86001, 3000, games).fits, true);
  assert.equal(roundBudget(86000, 3000, games.slice(1)).requiredMs, 71000);
  assert.deepEqual(roundBudget(0, 3000, []), { requiredMs: 0, canStart: false, fits: true, tight: false });
});
