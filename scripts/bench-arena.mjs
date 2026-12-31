// node scripts/bench-arena.mjs — 외부 접속 없이 Worker의 80ms 틱을 재생한다.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { performance } from "node:perf_hooks";
import { encodeArena, decodeArena } from "../src/game/arenaWire.ts";
import { advanceDrive, driveAction, driveFrame, steerFlight, syncDrive, turn } from "../src/game/drive.ts";
import { advanceTag, dashTag, newTag, steerTag, syncTagPlayers, tagFrame, useTagItem as activateItem } from "../src/game/tag.ts";
import { newRun } from "../src/game/engine.ts";

const start = 1_800_001_234_567, seed = 42, tickMs = 80, ticks = 375, repeats = 7;
const roster = Array.from({ length: 50 }, (_, i) => ({
  id: "p" + String(i).padStart(11, "0"), nickname: "참가자" + i,
}));
// 입력 생성 비용을 제외하고 매번 같은 조작을 적용한다.
const commands = Array.from({ length: ticks }, (_, t) => roster.map(({ id }, i) => {
  const angle = i * 2.3 + t * 0.083;
  return { id, x: Math.cos(angle), y: Math.sin(angle), step: t + i };
}));

function replay(game, verify = false) {
  const tag = game === "tag", flight = game === "flight";
  const state = tag ? newTag(start) : { time: start, road: seed, drivers: {}, flight, weather: "snow" };
  const runs = Object.fromEntries(roster.map(p => [p.id, newRun()]));
  if (tag) syncTagPlayers(state, roster, seed);
  else syncDrive(state, roster);
  const hash = verify && createHash("sha256");
  const ms = { input: 0, advance: 0, frame: 0, encode: 0, server: 0, decode: 0 };
  let bytes = 0;
  for (let t = 0; t < ticks; t++) {
    const begin = performance.now();
    for (const { id, x, y, step } of commands[t]) {
      if (tag) {
        steerTag(state, id, x, y);
        if (step % 60 === 0) dashTag(state, id);
        if (step % 15 === 0) activateItem(state, id);
      } else {
        if (flight) steerFlight(state, id, x, y);
        else if (step % 6 === 0) {
          driveAction(state, id, "drift");
          turn(state, id, x);
        }
        if (step % 18 === 0) driveAction(state, id, "use");
        if (step % 30 === 0) driveAction(state, id, "boost");
      }
    }
    const input = performance.now();
    const now = start + (t + 1) * tickMs;
    if (tag) advanceTag(state, now, runs);
    else advanceDrive(state, now, runs);
    const advance = performance.now();
    const frame = tag ? tagFrame(state) : driveFrame(state);
    const built = performance.now();
    // 서버는 압축 프레임을 한 번만 직렬화해 모든 수신자에게 공유한다.
    const wire = encodeArena(frame, start);
    const encoded = performance.now();
    const decoded = decodeArena(JSON.parse(wire));
    const end = performance.now();
    ms.input += input - begin;
    ms.advance += advance - input;
    ms.frame += built - advance;
    ms.encode += encoded - built;
    ms.server += encoded - begin;
    ms.decode += end - encoded;
    bytes += Buffer.byteLength(wire);
    if (verify) {
      assert.equal(decoded.frame.players.length, roster.length);
      assert.deepEqual(decoded.frame, JSON.parse(JSON.stringify(frame)));
      hash.update(wire);
    }
  }
  return { ms, bytes, digest: verify && hash.update(JSON.stringify(runs)).digest("hex") };
}

console.log(`Node ${process.version} / 50명 / ${ticks}프레임 / ${repeats}회 중앙값 (ms), decode는 한 클라이언트 기준`);
for (const game of ["drive", "flight", "tag"]) {
  const { bytes, digest } = replay(game, true);
  replay(game);
  const results = Array.from({ length: repeats }, () => replay(game).ms);
  const medians = Object.keys(results[0]).map(key => {
    const sorted = results.map(r => r[key]).sort((a,b) => a-b);
    return key + "=" + sorted[Math.floor(repeats / 2)].toFixed(2);
  });
  const kbps = bytes / (ticks * tickMs);
  console.log(game, medians.join(" "), "bytes/frame=" + Math.round(bytes / ticks),
    "50인 합산 kB/s=" + (kbps * roster.length).toFixed(1), "전송·점수 SHA256=" + digest);
}
