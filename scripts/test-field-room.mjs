// 로컬 Worker를 127.0.0.1:8946에서 실행한 뒤 node --test scripts/test-field-room.mjs
// 개인전과 조 대항전 체험 방을 한 개씩 만들고 각 방의 만료 정책으로 정리한다.
import test from "node:test";
import { setTimeout as sleep } from "node:timers/promises";
import WebSocket from "next/dist/compiled/ws/index.js";
import { decodeArena } from "../src/game/arenaWire.ts";

const origin = "http://127.0.0.1:8946";
const games = ["paint", "territory", "garden", "fruit", "pipes"];
const names = ["나래", "구름", "햇살", "솔잎"];

// 네트워크 예외와 응답 원문에는 방 정보가 포함될 수 있어 정해 둔 검사명만 출력한다.
class Failed extends Error {}
function check(ok, label) {
  if (!ok) throw new Failed(label);
}

async function exercise(t, mode) {
  const created = await fetch(origin + "/api/rooms", {
    method: "POST", redirect: "error", signal: AbortSignal.timeout(10000),
    headers: { "content-type": "application/json", "user-agent": "local-field-" + crypto.randomUUID() },
    body: JSON.stringify({ mode, free: true, creationKey: crypto.randomUUID().replaceAll("-", "").repeat(2) }),
  });
  check(created.status === 201, "로컬 체험 방 만들기");
  const { code, adminToken, screenKey } = await created.json();
  check(/^[A-Z2-9]{4}$/.test(code) && adminToken && screenKey, "방 개설 응답");
  const endpoint = origin.replace("http:", "ws:") + "/api/rooms/" + code + "/ws?arena=1";
  const entryCode = crypto.randomUUID().slice(0, 7);
  const connections = new Set();
  t.after(() => {
    for (const socket of connections) socket.terminate();
    connections.clear();
  });
  let failure;
  let step = "방 설정";
  async function wait(label, ready) {
    const end = performance.now() + 12000;
    while (true) {
      check(!failure, step + " 중 " + failure);
      if (ready()) return;
      check(performance.now() < end, step + " · " + label + " 시간 초과");
      await sleep(20);
    }
  }

  async function connect(role) {
    // 전광판은 일반 프레임, 참가자는 표 압축 프레임을 받는다.
    const packed = role !== "전광판";
    const socket = new WebSocket(packed ? endpoint : endpoint.split("?")[0], { followRedirects: false, handshakeTimeout: 8000 });
    connections.add(socket);
    const latest = Object.create(null);
    socket.onmessage = event => {
      try {
        const message = JSON.parse(event.data);
        if (message.t === "error") {
          if (message.code === "BAD_MESSAGE" && latest.expectLegacy > 0) latest.expectLegacy--;
          else failure = role + " 요청 거절";
        }
        if (message.t === "arena1" || message.t === "tag") {
          if ((message.t === "arena1") !== packed) failure = role + " 프레임 형식";
          latest.scene = packed ? decodeArena(message) : message;
        }
        latest[message.t] = message;
      } catch {
        failure = role + " 응답 해석 실패";
      }
    };
    socket.onerror = socket.onclose = () => {
      if (connections.has(socket)) failure = role + " 연결 실패";
    };
    await wait(role + " 연결", () => socket.readyState === WebSocket.OPEN);
    return {
      latest,
      send: data => socket.send(JSON.stringify(data)),
      disconnect() { connections.delete(socket); socket.terminate(); },
    };
  }

  const admin = await connect("진행자");
  const screen = await connect("전광판");
  admin.send({ t: "admin", token: adminToken });
  screen.send({ t: "screen", key: screenKey });
  await wait("인증", () => admin.latest.admin && screen.latest.screenOk);
  admin.send({
    t: "setup", title: "로컬 게임 검증", mode, entryCode, teams: mode === "team" ? ["여름", "겨울"] : [],
    billboardLines: ["게임", "준비", "시작"], billboardTicker: "로컬 테스트",
    gameIds: games, durations: Object.fromEntries(games.map(id => [id, 45])),
  });
  await wait("게임 목록 저장", () => [admin, screen].every(c => {
    const stage = c.latest.stage?.stage;
    return stage?.phase === "lobby" && stage.entryCode === entryCode && stage.mode === mode
      && games.every(game => stage.gameIds.includes(game));
  }));
  const teams = admin.latest.stage.stage.teams;
  check(teams.length === (mode === "team" ? 2 : 0), "조 생성 수");
  const players = await Promise.all(names.map(async (nickname, i) => {
    const client = await connect("참가자");
    const teamId = teams[Math.floor(i / 2)]?.id ?? "";
    client.send({ t: "join", entryCode, teamId, name: "선수", nickname });
    await wait("참가자 등록", () => client.latest.joined);
    const { personal, token } = client.latest.joined;
    check(token && personal?.playerId && personal.teamId === teamId, "참가자 조 배정");
    return { client, token, teamId, id: personal.playerId, score: 0 };
  }));
  const viewers = () => [admin, screen, ...players.map(p => p.client)];
  async function phase(name, gameId, command) {
    if (command) admin.send(command);
    await wait(name, () => viewers().every(c => {
      const stage = c.latest.stage?.stage;
      return stage?.phase === name && stage.gameId === gameId && stage.playerCount === players.length;
    }));
    return admin.latest.stage.stage;
  }

  async function playField({ startedAt, gameId }) {
    const actor = (frame, i) => frame.players.find(a => a.id === players[i].id);
    const scene = () => screen.latest.scene.frame;
    const shared = (predicate, expected = players) => [screen, ...expected.map(p => p.client)].every(c => {
      const msg = c.latest.scene;
      return msg?.startedAt === startedAt && msg.frame.field === gameId &&
        msg.frame.players.length === expected.length &&
        expected.every(p => msg.frame.players.some(a => a.id === p.id)) && predicate(msg.frame);
    });
    await wait("실시간 명단", () => shared(() => true));
    const initial = scene();
    const n = initial.size;
    check(initial.cells.length === n * n + (gameId === "paint" ? 12 * n : 0) &&
      initial.owners.length === initial.cells.length && initial.owners.every(v => v === 0), "공유 지형 초기화");
    const sides = players.map((_, i) => actor(initial, i).side);
    check(sides.every(side => side > 0) && new Set(sides).size === (teams.length ? 2 : 4), "참가 색상 수");
    if (teams.length) check(sides[0] === sides[1] && sides[2] === sides[3] && sides[0] !== sides[2], "같은 조의 색상");

    const send = (i, x, y, active = false, start = startedAt) => players[i].client.send({
      t: "fieldMove", startedAt: start, x, y, angle: 0, pitch: -1.48, active,
    });
    // 이전 판 입력은 거절하고, 타임스탬프가 다른 유효한 이동은 무시한다.
    const legacy = players[0].client;
    legacy.latest.expectLegacy = 2;
    legacy.send({ t: "claim", startedAt, board: 1, cell: 0 });
    legacy.send({ t: "input", startedAt, inputs: [{ at: Date.now(),
      input: { type: "field", action: 0, cells: [0], index: 0 } }] });
    send(0, 1, 0, true, startedAt - 1);
    await wait("이전 판 입력 차단", () => !legacy.latest.expectLegacy && scene().time > initial.time + 200);
    check(scene().players.every(a => a.score === 0 && a.actionAt === 0)
      && actor(scene(), 0).x === actor(initial, 0).x && scene().owners.every(v => !v), "구식 입력·이전 라운드 차단");

    // 실제 조이스틱 입력으로 이동한다. 한 번의 방향 신호는 500ms 후 자동 해제된다.
    players.forEach((_, i) => send(i, .6, 0));
    await wait("4명 모두 이동", () => shared(f => f.players.every(a =>
      a.x > initial.players.find(p => p.id === a.id).x + .7 && a.pitch === -1.48)));
    players.forEach((_, i) => send(i, 0, 0));
    const moved = scene().time;
    await wait("정지 반영", () => scene().time > moved + 200);

    // 먼저 두 명이 각자 한 칸을 조작한다. 물길에서는 샘과 연결된 첫 번째 굽이를 찾아간다.
    const aims = [0, 1].map(i => {
      const a = actor(scene(), i);
      if (gameId !== "pipes") return Math.floor(a.y) * n + Math.floor(a.x);
      const row = (i + 1) * 3;
      return scene().cells.indexOf(5, row * n);
    });
    check(aims.every(cell => cell >= 0) && aims[0] !== aims[1], "서로 다른 조작 지점");
    if (gameId === "pipes") {
      await Promise.all(aims.map(async (cell, i) => {
        const destX = cell % n + .5, destY = Math.floor(cell / n) + .5;
        const end = performance.now() + 8000;
        while (true) {
          const a = actor(scene(), i);
          const dx = destX - a.x, dy = destY - a.y;
          if (Math.hypot(dx, dy) < .2) break;
          check(performance.now() < end, "파이프 위치 이동");
          const d = Math.max(1, Math.hypot(dx, dy));
          send(i, dx / d, dy / d);
          await sleep(75);
        }
        send(i, 0, 0);
      }));
    }
    const values = [0, 0, 0, 0];
    for (const [i, cell] of aims.entries()) {
      values[i] = gameId === "territory" && initial.cells[cell] === 1 ? 3 : 1;
      if (gameId === "pipes") {
        const end = cell + n - cell % n;
        const next = initial.cells.indexOf(5, cell + 1);
        values[i] = next >= 0 && next < end ? next - cell : end - cell + 5;
      }
      send(i, 0, 0, true);
      send(i, 0, 0);
    }
    const scored = f => players.every((_, i) => actor(f, i).score === values[i] && actor(f, i).side === sides[i])
      && aims.every((cell, i) => f.owners[cell] === sides[i] && actor(f, i).actionAt >= startedAt);
    await wait("참가자·전광판 소유권과 득점", () => shared(scored));
    const saved = scene();
    const sameBoard = f => f.board === saved.board && f.cells.every((v, i) => v === saved.cells[i])
      && f.owners.every((v, i) => v === saved.owners[i]);
    await wait("전체 공유 지도", () => shared(sameBoard));

    // 실제 한 명만 접속한 동안에도 가상 선수가 생기지 않고 오프라인 기여도는 유지해야 한다.
    const remaining = players.slice(3);
    for (const p of players.slice(0, 3)) p.client.disconnect();
    await wait("한 명만 접속", () => shared(sameBoard, remaining));
    const alone = scene().time;
    await wait("1인 명단 유지", () => shared(f => sameBoard(f) && f.time >= alone + 500, remaining));
    await Promise.all(players.slice(0, 3).map(async p => {
      p.client = await connect("복귀 참가자");
      p.client.send({ t: "resume", token: p.token });
      await wait("참가자 본인 복원", () => p.client.latest.personal?.personal.playerId === p.id);
    }));
    await wait("위치·점수·소유권 복원", () => shared(f => scored(f) && sameBoard(f) &&
      players.every((_, i) => actor(f, i).x === actor(saved, i).x && actor(f, i).y === actor(saved, i).y)));
    return values;
  }

  const totals = new Map(teams.map(team => [team.id, 0]));
  for (const [index, gameId] of games.entries()) {
    step = gameId;
    await phase("select", null, { t: "openSelect" });
    await phase("rules", gameId, { t: "pick", gameId });
    await phase("countdown", gameId, { t: "start" });
    const playing = await phase("playing", gameId);
    const { startedAt } = playing;
    check(startedAt > 0 && playing.played.length === index, gameId + " 라운드 초기화");
    const values = await playField(playing);
    await wait("전광판 점수", () => {
      const message = screen.latest.plazaScores;
      if (message?.startedAt !== startedAt || screen.latest.stage.stage.top.length !== players.length) return false;
      const scores = new Map(message.scores);
      return players.every((p, i) => Number.parseFloat(scores.get(p.id)) === values[i]);
    });
    const result = await phase("result", gameId, { t: "endGame" });
    await wait("결과 수신", () => admin.latest.admin.rounds.length === index + 1
      && players.every(p => p.client.latest.personal?.personal.ranked === players.length));
    const round = admin.latest.admin.rounds[index];
    check(round.gameId === gameId && round.participants === players.length && round.total === players.length
      && result.played[index]?.gameId === gameId && round.endedAt < playing.phaseEndsAt, gameId + " 수동 종료 및 통계");
    const individual = values.map((value, i) => {
      const personal = players[i].client.latest.personal.personal;
      const rank = 1 + values.filter(other => other > value).length;
      const points = 100 * (players.length - rank) / (players.length - 1);
      players[i].score += Math.round(points);
      check(personal.run?.played && personal.run.value === value && personal.rank === rank
        && personal.score === players[i].score, gameId + " 개인 기록 및 누적 점수");
      return points;
    });
    check(result.teamRanking.length === teams.length && round.teamRanking.length === teams.length, gameId + " 조 순위 수");
    const averages = teams.map(team => individual.reduce((sum, n, i) =>
      sum + (players[i].teamId === team.id ? n : 0), 0) / 2);
    teams.forEach(({ id }, i) => {
      const rank = averages[i] >= averages[1 - i] ? 1 : 2;
      const points = rank === 1 ? 10 : 7;
      for (const rows of [result.teamRanking, round.teamRanking, screen.latest.stage.stage.teamRanking]) {
        const row = rows.find(r => r.teamId === id);
        check(row?.members === 2 && row.rank === rank && row.points === points
          && Math.abs(row.average - averages[i]) < 1e-8, gameId + " 조별 평균 및 순위");
      }
      totals.set(id, totals.get(id) + points);
      check(result.teams.find(team => team.id === id)?.score === totals.get(id), gameId + " 조별 누적 점수");
    });
    const played = result.played[index];
    check(played.mvps.length === values.filter(v => v === Math.max(...values)).length &&
      played.mvps.every(m => m.value === Math.max(...values)), "개인 최우수 결과");
    check(played.winners.length === teams.length / 2 && (!teams.length || played.winners[0] === teams[0].id),
      "승리 조 일치");
    t.diagnostic(gameId + " 4명 이동·공유 지도·1인·재접속·개인 순위" + (teams.length ? "·조 순위" : "") + " 확인");
  }
  const final = await phase("final", null, { t: "finish" });
  check(final.played.length === games.length, "최종 기록 누락");
}

test("로컬 신규 5종 실시간 경기", { concurrency: 2 }, async t => {
  await Promise.all(["solo", "team"].map(mode => t.test(mode, { timeout: 120000 }, async sub => {
    try { await exercise(sub, mode); }
    catch (error) {
      if (error instanceof Failed) throw error;
      throw new Failed("로컬 Worker 접속 또는 응답 처리 실패");
    }
  })));
});
