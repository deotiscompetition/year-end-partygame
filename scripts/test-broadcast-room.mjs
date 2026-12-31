// 127.0.0.1:8946의 로컬 Worker 전용. node --test scripts/test-broadcast-room.mjs
// 개인전과 조 대항전 체험 방은 각각 한 개를 생성하며 만료 정책으로 정리한다.
import test from "node:test";
import { setTimeout as sleep } from "node:timers/promises";
import WebSocket from "next/dist/compiled/ws/index.js";
import catalog from "../src/content/games.json" with { type: "json" };

const origin = "http://127.0.0.1:8946";
const gameIds = ["shake", "typing", "reflex"];
const names = ["나래", "구름", "햇살", "솔잎", "바다"];
const sentences = catalog.games.find(g => g.id === "typing").sentences;

// 응답, 주소, 인증 정보가 테스트 오류나 비교 결과에 출력되지 않도록 검사명만 사용한다.
class Failed extends Error {}
function check(ok, label) {
  if (!ok) throw new Failed(label);
}

async function exercise(t, mode) {
  const created = await fetch(origin + "/api/rooms", {
    method: "POST", redirect: "error", signal: AbortSignal.timeout(10000),
    headers: { "content-type": "application/json", "user-agent": "local-broadcast-" + crypto.randomUUID() },
    body: JSON.stringify({ mode, free: true, creationKey: crypto.randomUUID().replaceAll("-", "").repeat(2) }),
  });
  check(created.status === 201, "로컬 체험 방 만들기");
  const { code, adminToken, screenKey } = await created.json();
  check(/^[A-Z2-9]{4}$/.test(code) && adminToken && screenKey, "방 개설 응답");
  const endpoint = origin.replace("http:", "ws:") + "/api/rooms/" + code + "/ws";
  const entryCode = crypto.randomUUID().slice(0, 7);
  const typed = "!" + crypto.randomUUID();
  const privateName = "테스트참가자";
  const hidden = [typed, privateName, adminToken, screenKey, ...sentences];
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
      check(!failure, step + " · " + failure);
      if (ready()) return;
      check(performance.now() < end, step + " · " + label + " 시간 초과");
      await sleep(20);
    }
  }
  async function connect(role) {
    const socket = new WebSocket(endpoint, { followRedirects: false, handshakeTimeout: 8000 });
    connections.add(socket);
    const latest = Object.create(null);
    socket.onmessage = event => {
      try {
        const msg = JSON.parse(event.data);
        if (msg.t === "error") failure = role + " 요청 거절";
        if (role === "전광판") {
          if (hidden.some(s => event.data.includes(s))) failure = "전광판 비공개 정보 노출";
          if (msg.t === "plazaScores" && (latest.stage?.stage.phase !== "playing" ||
            latest.stage.stage.startedAt !== msg.startedAt)) failure = "전광판 라운드 불일치";
        } else if (msg.t === "plazaScores" || event.data.includes('"feeds"')) {
          failure = role + "에게 전광판 중계 전송";
        }
        latest[msg.t] = msg;
      } catch {
        failure = role + " 응답 해석 실패";
      }
    };
    socket.onerror = socket.onclose = () => {
      if (connections.has(socket)) failure = role + " 연결 종료";
    };
    await wait(role + " 연결", () => socket.readyState === WebSocket.OPEN);
    return {
      latest, send: data => socket.send(JSON.stringify(data)),
      disconnect() { connections.delete(socket); socket.terminate(); },
    };
  }

  const admin = await connect("진행자");
  let screen = await connect("전광판");
  admin.send({ t: "admin", token: adminToken });
  screen.send({ t: "screen", key: screenKey });
  await wait("인증", () => admin.latest.admin && screen.latest.screenOk);
  admin.send({
    t: "setup", title: "관전 검증", mode, entryCode, teams: mode === "team" ? ["여름", "겨울", "봄"] : [],
    billboardLines: ["게임", "준비", "시작"], billboardTicker: "로컬 테스트",
    gameIds, durations: { shake: 30, typing: 30, reflex: 15 },
  });
  await wait("설정 반영", () => [screen, admin].every(c => c.latest.stage?.stage.entryCode === entryCode));
  const teams = admin.latest.stage.stage.teams;
  check(teams.length === (mode === "team" ? 3 : 0), "조 생성 수");
  const players = await Promise.all(names.map(async (nickname, i) => {
    const client = await connect("참가자");
    const teamId = teams[i === 4 ? 2 : i % 2]?.id ?? "";
    client.send({ t: "join", name: privateName, nickname, entryCode, teamId });
    await wait("참가자 등록", () => client.latest.joined);
    const { personal, token } = client.latest.joined;
    check(token && personal.playerId && personal.teamId === teamId, "참가자 조 배정");
    hidden.push(token);
    return { client, id: personal.playerId };
  }));

  async function phase(name, gameId, command) {
    if (command) admin.send(command);
    await wait(name, () => [screen, admin, ...players.map(p => p.client)].every(c => {
      const stage = c.latest.stage?.stage;
      return stage?.phase === name && stage.gameId === gameId && stage.playerCount === names.length;
    }));
    return screen.latest.stage.stage;
  }

  for (const [round, gameId] of gameIds.entries()) {
    step = gameId;
    await phase("select", null, { t: "openSelect" });
    await phase("rules", gameId, { t: "pick", gameId });
    await phase("countdown", gameId, { t: "start" });
    const { startedAt } = await phase("playing", gameId);
    const input = (i, action) => players[i].client.send({
      t: "input", startedAt, inputs: [{ at: Date.now(), input: action }],
    });
    // 기대값은 참가자 등록 순서로 작성하고 실제 행은 scores의 id를 따라 찾는다.
    async function report(expected, emptyLabel) {
      await wait("전광판 순위", () => {
        const msg = screen.latest.plazaScores;
        return msg?.startedAt === startedAt && msg.feeds?.length === expected.length &&
          msg.feeds.every(([index, rank, value, wrong, status]) => {
            const i = players.findIndex(p => p.id === msg.scores[index]?.[0]);
            const row = expected[i];
            return row && row[0] === rank && row[1] === value && row[2] === wrong && row[3] === status;
          });
      });
      const { scores, feeds, teams: liveTeams, ...other } = screen.latest.plazaScores;
      check(Object.keys(other).length === 2 && scores.length === players.length &&
        new Map(scores).size === players.length && scores.every(row => row.length === 2), "기존 전광판 점수 형식");
      check(new Set(feeds.map(f => f[0])).size === expected.length && feeds.every((f, i) =>
        f.length === 5 && Number.isInteger(f[0]) && (!i || f[1] >= feeds[i - 1][1])), "등수 순서와 행 중복");
      const labels = new Map(scores);
      check(players.every((p, i) => labels.get(p.id) === (expected[i]?.[4] ?? emptyLabel)), "기록과 미참여 표시");
      check(mode === "solo" ? liveTeams === undefined : liveTeams?.length === teams.length, "모드별 조 순위 제공");
      return liveTeams ?? [];
    }

    await report([], { shake: "0회", typing: "0자", reflex: "대기" }[gameId]);
    let expected;
    let liveTeams;
    if (gameId === "shake") {
      // 원기록 평균은 여름 6.5 > 겨울 6. 순위 환산점수 평균은 겨울이 앞선다.
      // 같은 종류의 이전 라운드에서 늦게 도착한 묶음은 현재 기록을 바꾸면 안 된다.
      players[4].client.send({t:"input", startedAt: startedAt-5000, inputs:[{at:Date.now(),input:{type:"count",n:9}}]});
      [1, 6, 12, 6].forEach((n, i) => input(i, { type: "count", n }));
      const shake = (rank, value) => [rank, value, 0, 0, value + "회"];
      const first = await report([shake(4, 1), shake(2, 6), shake(1, 12), shake(2, 6)], "0회");
      if (teams.length) check(first[0].teamId === teams[1].id && first[0].rank === 1 &&
        Math.abs(first[0].average - 200 / 3) < 1e-8 && first[1].average === 50 && first[1].points === 7,
      "순위 환산점수 기준 조 순위");
      input(0, { type: "count", n: 5 });
      input(3, { type: "count", n: 6 });
      expected = [shake(3, 6), shake(3, 6), shake(1, 12), shake(1, 12)];
      liveTeams = await report(expected, "0회");
      if (teams.length) check(liveTeams.slice(0, 2).every(row => row.members === 2 && row.rank === 1 &&
        row.points === 10 && Math.abs(row.average - 200 / 3) < 1e-8) && liveTeams[2].teamId === teams[2].id &&
        liveTeams[2].members === 0 && liveTeams[2].points === 0 && liveTeams[2].rank === 3, "조 공동 1위와 미참여 조");
      screen.disconnect();
      screen = await connect("전광판");
      screen.send({ t: "screen", key: screenKey });
      await wait("전광판 명단 복원", () => screen.latest.plaza?.players.length === names.length);
      check(JSON.stringify(await report(expected, "0회")) === JSON.stringify(liveTeams), "재접속 시 조 순위 복원");
    } else if (gameId === "typing") {
      input(0, { type: "typed", text: typed, index: 0, done: true });
      expected = [[1, 0, 1, 0, "0자"]];
      liveTeams = await report(expected, "0자");
    } else {
      [245, 135, null].forEach((ms, i) => input(i, { type: "reflex", ms }));
      expected = [[2, 245, 0, 1, "245ms"], [1, 135, 0, 1, "135ms"], [3, 0, 0, 2, "실격"]];
      liveTeams = await report(expected, "대기");
    }
    const result = await phase("result", gameId, { t: "endGame" });
    await wait("개인 결과", () => admin.latest.admin.rounds.length === round + 1 &&
      players.every(p => p.client.latest.personal?.personal.ranked === expected.length));
    check(players.every((p, i) => p.client.latest.personal.personal.rank === (expected[i]?.[0] ?? null)),
      "전광판과 참가자 최종 등수 일치");
    check(JSON.stringify(result.teamRanking) === JSON.stringify(liveTeams), "중계와 확정 조 순위 일치");
  }
  await phase("final", null, { t: "finish" });
  check(!failure, failure);
}

test("로컬 전광판 일반 종목 중계", { concurrency: 2 }, async t => {
  await Promise.all(["solo", "team"].map(mode => t.test(mode, { timeout: 90000 }, async sub => {
    try { await exercise(sub, mode); }
    catch (error) {
      if (error instanceof Failed) throw error;
      throw new Failed("로컬 Worker 접속 또는 응답 처리 실패");
    }
  })));
});
