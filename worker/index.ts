import catalog from "../src/content/games.json";
import type { GameMode } from "../src/game/protocol";
import { checkout, DAY_MS, hashPass, stillPaid } from "./payments";
import { Registry } from "./registry";
import { Room, type Env } from "./room";

export { Registry, Room };

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const MAX_TITLE = 30;
const DEFAULT_TITLE = "연말 대항전";
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });

function newCode(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(4));
  return [...bytes].map(b => ALPHABET[b % ALPHABET.length]).join("");
}

function newPassCode(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(12));
  return [...bytes].map(byte => alphabet[byte % alphabet.length]).join("");
}

/** 다른 사이트에서 방을 만들거나 접속하지 못하게 합니다. 로컬 개발에서는 폰 테스트를 위해 열어 둡니다. */
function allowedOrigin(request: Request, env: Env): boolean {
  if (env.ENVIRONMENT !== "production") return true;
  const origin = request.headers.get("Origin");
  return origin === new URL(request.url).origin;
}

async function samePassword(a: string, b: string): Promise<boolean> {
  const hash = async (value: string) => new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)));
  const [left, right] = await Promise.all([hash(a), hash(b)]);
  return left.every((byte, i) => byte === right[i]);
}

type AdminBody = { paymentConfirmed?: unknown; free?: unknown; password?: unknown; ticketCode?: unknown; title?: unknown; mode?: unknown; creationKey?: unknown };

/** 관리자 요청 확인. 통과하면 본문을, 아니면 오류 응답을 돌려줍니다. */
async function authorize(request: Request, env: Env): Promise<AdminBody | Response> {
  const ip = request.headers.get("CF-Connecting-IP") ?? "local";
  const { success } = await env.ADMIN_LIMIT.limit({ key: ip });
  if (!success) return json({ error: "RATE_LIMITED" }, 429);
  // 비밀번호를 등록하지 않은 운영 환경에서는 아무도 관리자 기능을 쓸 수 없습니다.
  if (!env.ADMIN_PASSWORD) return json({ error: "ADMIN_PASSWORD_NOT_SET" }, 503);
  const body = await request.json<AdminBody>().catch(() => null);
  if (typeof body?.password !== "string" || !(await samePassword(body.password, env.ADMIN_PASSWORD))) return json({ error: "BAD_PASSWORD" }, 401);
  return body;
}

const worker = {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === "/api/ready") return json({ ok: true });
    if (url.pathname === "/api/coffee" && request.method === "GET") {
      const profile = catalog.site.coffeeProfile;
      if (!/^[a-zA-Z0-9_-]{1,64}$/.test(profile)) return json({ error: "NOT_CONFIGURED" }, 404);
      return Response.redirect(`https://buymeacoffee.com/${profile}`, 302);
    }
    if (url.pathname.startsWith("/api/payments/")) {
      const localRead = request.method === "GET" && !request.headers.has("Origin") && request.headers.get("Sec-Fetch-Site") === "same-origin";
      if (!localRead && !allowedOrigin(request,env)) return json({error:"FORBIDDEN"},403);
      return checkout(request,env);
    }
    if (!allowedOrigin(request, env)) return json({ error: "FORBIDDEN" }, 403);

    if (url.pathname === "/api/dashboard" && request.method === "POST") {
      const auth = await authorize(request, env);
      if (auth instanceof Response) return auth;
      const registry = env.REGISTRY.get(env.REGISTRY.idFromName("main"));
      return json({ rooms: await registry.list(), passes: await registry.listPasses() });
    }

    if (url.pathname === "/api/tickets" && request.method === "POST") {
      const auth = await authorize(request, env);
      if (auth instanceof Response) return auth;
      if (auth.paymentConfirmed !== true) return json({ error: "PAYMENT_REQUIRED" }, 400);
      const code = newPassCode();
      const issuedAt = Date.now();
      const pass = { id: crypto.randomUUID(), codeHash: await hashPass(code), issuedAt, expiresAt: issuedAt + DAY_MS, redeemedAt: null, roomCode: null, revokedAt: null };
      await env.REGISTRY.get(env.REGISTRY.idFromName("main")).issuePass(pass);
      return json({ code, pass: { id: pass.id, issuedAt, expiresAt: pass.expiresAt, redeemedAt: null, roomCode: null, revokedAt: null } }, 201);
    }

    const revokePass = /^\/api\/tickets\/([0-9a-f-]{36})\/revoke$/.exec(url.pathname);
    if (revokePass && request.method === "POST") {
      const auth = await authorize(request, env);
      if (auth instanceof Response) return auth;
      const revoked = await env.REGISTRY.get(env.REGISTRY.idFromName("main")).revokePass(revokePass[1], Date.now());
      return json({ ok: revoked }, revoked ? 200 : 409);
    }

    const recovering = url.pathname === "/api/rooms/recover";
    if ((url.pathname === "/api/rooms" || recovering) && request.method === "POST") {
      const ip = request.headers.get("CF-Connecting-IP") ?? "local";
      const { success } = await env.ADMIN_LIMIT.limit({ key: ip });
      if (!success) return json({ error: "RATE_LIMITED" }, 429);
      const auth = await request.json<AdminBody>().catch(() => null);
      if (!auth) return json({ error: "BAD_MESSAGE" }, 400);
      // 개설 응답이 유실된 경우에만 개설 브라우저가 가진 일회성 난수로 복구한다.
      const creationKey = auth.creationKey;
      if ((recovering || creationKey !== undefined) &&
          (typeof creationKey !== "string" || !/^[a-f0-9]{64}$/.test(creationKey))) {
        return json({ error: "BAD_MESSAGE" }, 400);
      }
      const recoveryHash = creationKey ? await hashPass("create:" + creationKey) : null;
      if (recovering && recoveryHash) {
        const registry = env.REGISTRY.get(env.REGISTRY.idFromName("main"));
        const room = await registry.recoverCreatedRoom(recoveryHash);
        return room ? json(room) : json({ error: "ROOM_NOT_FOUND" }, 404);
      }
      const superAdmin = Boolean(env.ADMIN_PASSWORD && typeof auth.password === "string" && await samePassword(auth.password, env.ADMIN_PASSWORD));
      const ticketCode = typeof auth.ticketCode === "string" ? auth.ticketCode.toUpperCase().replace(/[^A-Z2-9]/g, "") : "";
      const free = auth.free === true && auth.ticketCode === undefined && auth.password === undefined;
      const agent = request.headers.get("User-Agent")?.trim();
      if (free && !agent) return json({ error: "BAD_MESSAGE" }, 400);
      const dailyHash = free ? await hashPass(`daily:${agent}`) : null;
      if (!superAdmin && !ticketCode && !free) {
        if (!env.ADMIN_PASSWORD) return json({ error: "ADMIN_PASSWORD_NOT_SET" }, 503);
        return json({ error: "BAD_PASSWORD" }, 401);
      }
      const requestedMode = auth.mode ?? "team";
      if (requestedMode !== "team" && requestedMode !== "solo") return json({ error: "BAD_MODE" }, 400);
      const mode: GameMode = requestedMode;
      const title = typeof auth.title === "string" ? auth.title.trim().slice(0, MAX_TITLE) : "";
      const registry = env.REGISTRY.get(env.REGISTRY.idFromName("main"));
      const passHash = !superAdmin && ticketCode ? await hashPass(ticketCode) : null;
      for (let attempt = 0; attempt < 5; attempt++) {
        const code = newCode();
        const pass = passHash ? await registry.redeemPass(passHash,Date.now(),code) : null;
        if (passHash && !pass) return json({ error: "TICKET_INVALID" }, 403);
        if (pass && pass.source === "toss" && passHash) {
          const paid = await stillPaid(env,pass.id,pass.issuedAt).catch(()=>undefined);
          if (!paid) {
            await registry.releasePass(passHash,code);
            return paid === undefined ? json({error:"PAYMENT_UNAVAILABLE"},503) : json({error:"TICKET_INVALID"},403);
          }
        }
        const stub = env.ROOMS.get(env.ROOMS.idFromName(code));
        const query = new URLSearchParams({ code, title: title || DEFAULT_TITLE, mode });
        if (pass) query.set("passExpiresAt",String(pass.expiresAt));
        if (free) query.set("free", "1");
        if (dailyHash && !await registry.reserveDailyRoom(dailyHash, code))
          return json({ error: "DAILY_LIMIT" }, 429);
        let response: Response;
        try {
          response = await stub.fetch(`https://room/init?${query}`, {
            method: "POST", headers: recoveryHash ? { "X-Creation-Hash": recoveryHash } : {},
          });
        } catch {
          if (dailyHash) await registry.releaseDailyRoom(dailyHash, code);
          if (passHash) await registry.releasePass(passHash, code);
          return json({ error: "NO_CODE" }, 503);
        }
        if (!response.ok && dailyHash) await registry.releaseDailyRoom(dailyHash, code);
        if (response.ok) return json({ code, ...(await response.json<{ adminToken: string; screenKey: string }>()) }, 201);
        if (passHash) await registry.releasePass(passHash, code);
        if (response.status === 410) return json({ error:"TICKET_INVALID" },403);
        if (response.status !== 409) return json({ error: "NO_CODE" }, 503);
      }
      return json({ error: "NO_CODE" }, 503);
    }

    const close = /^\/api\/rooms\/([A-Z2-9]{4})\/close$/.exec(url.pathname);
    if (close && request.method === "POST") {
      const auth = await authorize(request, env);
      if (auth instanceof Response) return auth;
      const response = await env.ROOMS.get(env.ROOMS.idFromName(close[1])).fetch("https://room/close", { method: "POST" });
      // 이미 없는 방이면 목록에 남은 줄만 지웁니다.
      if (!response.ok) await env.REGISTRY.get(env.REGISTRY.idFromName("main")).remove(close[1]);
      return json({ ok: true });
    }

    const ws = /^\/api\/rooms\/([A-Z2-9]{4})\/ws$/.exec(url.pathname);
    if (ws) {
      if (request.headers.get("Upgrade")?.toLowerCase() !== "websocket") return json({ error: "EXPECTED_WEBSOCKET" }, 426);
      const path = url.searchParams.get("arena") === "1" ? "ws?arena=1" : "ws";
      return env.ROOMS.get(env.ROOMS.idFromName(ws[1])).fetch("https://room/" + path, request);
    }

    return json({ error: "NOT_FOUND" }, 404);
  },
};

export default worker;
