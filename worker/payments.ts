import type { Env } from "./room";

export const DAY_MS = 86_400_000;
const PRICE = 1000;
const API = "https://api.tosspayments.com/v1/payments";
const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const reply = (data: object, status = 200, headers = new Headers()) => {
  headers.set("Cache-Control", "private, no-store");
  return Response.json(data, { status, headers });
};
export async function hashPass(value: string) {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2,"0")).join("");
}

function canVerify(env: Env) {
  return !!env.TOSS_SECRET_KEY?.startsWith(env.ENVIRONMENT === "production" ? "live_sk_" : "test_sk_");
}

function configured(env: Env) {
  const prefix = env.ENVIRONMENT === "production" ? "live" : "test";
  return env.TOSS_CLIENT_KEY?.startsWith(prefix + "_ck_") && canVerify(env);
}

type Payment = {
  status: string; orderId: string; paymentKey: string; approvedAt: string;
  currency: string; totalAmount: number; balanceAmount: number;
};
async function toss(env: Env, orderId: string, paymentKey?: string): Promise<Payment | null> {
  const headers = new Headers({ Authorization: "Basic " + btoa(env.TOSS_SECRET_KEY + ":") });
  if (paymentKey) {
    headers.set("Content-Type","application/json");
    headers.set("Idempotency-Key",orderId);
  }
  const res = await fetch(API + (paymentKey ? "/confirm" : "/orders/" + orderId), {
    method: paymentKey ? "POST" : "GET", headers, redirect: "error",
    body: paymentKey ? JSON.stringify({ orderId, paymentKey, amount:PRICE }) : undefined,
    signal: AbortSignal.timeout(30000),
  });
  if (!res.ok) {
    if (res.status >= 500 || [401,403,408,429].includes(res.status)) throw new Error("TOSS_UNAVAILABLE");
    return null;
  }
  const data = await res.json<Payment>();
  if (data.orderId !== orderId || data.status !== "DONE" || data.currency !== "KRW" ||
      data.totalAmount !== PRICE || data.balanceAmount !== PRICE || !data.paymentKey ||
      (paymentKey && data.paymentKey !== paymentKey) || !Number.isFinite(Date.parse(data.approvedAt))) return null;
  return data;
}

// 구매자의 브라우저만 코드를 다시 계산할 수 있게 무작위 주문별 쿠키와 서버 서명을 함께 사용한다.
async function signature(secret: string, message: string) {
  const utf = new TextEncoder();
  const key = await crypto.subtle.importKey("raw",utf.encode(secret),{ name:"HMAC",hash:"SHA-256" },false,["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC",key,utf.encode(message)));
}
async function identity(secret: string, nonce: string) {
  const bytes = await signature(secret, "day-pass:"+PRICE+":"+nonce);
  const id = [...bytes.slice(0,16)].map(b=>b.toString(16).padStart(2,"0")).join("");
  const orderId = [id.slice(0,8),id.slice(8,12),id.slice(12,16),id.slice(16,20),id.slice(20)].join("-");
  const code = [...bytes.slice(16,28)].map(b=>alphabet[b%32]).join("");
  return { orderId, code };
}

export async function stillPaid(env: Env, id: string, issuedAt: number) {
  if (!canVerify(env)) throw new Error("TOSS_UNAVAILABLE");
  const data = await toss(env,id);
  return data && Date.parse(data.approvedAt) === issuedAt;
}

export async function checkout(request: Request, env: Env) {
  const path = new URL(request.url).pathname;
  const read = request.method === "GET";
  const recent = read && path === "/api/payments/recent";
  const ready = configured(env);
  const hasOrder = /(?:^|;\s*)lastOrder=/.test(request.headers.get("Cookie") ?? "");
  if (read && path === "/api/payments/config") return reply({ clientKey:ready ? env.TOSS_CLIENT_KEY : null, amount:PRICE, hasOrder });
  if (recent && !hasOrder) return reply({code:null});
  if (!canVerify(env) || (!ready && path === "/api/payments/order")) return reply({error:"NOT_CONFIGURED"},503);
  const secret = env.TOSS_SECRET_KEY!;
  const ip = request.headers.get("CF-Connecting-IP") ?? "local";
  if (!(await env.ADMIN_LIMIT.limit({key:"payments:"+ip})).success) return reply({error:"RATE_LIMITED"},429);
  const headers = new Headers();
  const cookie = (name:string, value:string) => headers.append("Set-Cookie",
    name+"="+value+"; Path=/api/payments/; HttpOnly; SameSite=Lax; Max-Age=93600"+(env.ENVIRONMENT==="production"?"; Secure":""));
  if (request.method === "POST" && path === "/api/payments/order") {
    const nonce = crypto.randomUUID();
    const {orderId} = await identity(secret,nonce);
    cookie("purchase_"+orderId,nonce);
    cookie("lastOrder",orderId);
    return reply({orderId,amount:PRICE},201,headers);
  }
  if (!recent && !(request.method==="POST" && path==="/api/payments/confirm")) return reply({error:"NOT_FOUND"},404);
  const cookies = new Map((request.headers.get("Cookie") ?? "").split(/;\s*/).map(item=> {
    const [name,value]=item.split("=");
    return [name,value] as const;
  }));
  const body = recent ? null : await request.json<{orderId:string;amount:number;paymentKey:string}>().catch(()=>null);
  const id = recent ? cookies.get("lastOrder") : body?.orderId;
  const nonce = cookies.get("purchase_"+id);
  if (!nonce || typeof id !== "string" || !/^[a-f0-9-]{36}$/.test(id)) return recent ? reply({code:null}) : reply({error:"INVALID_ORDER"},403);
  const {orderId,code} = await identity(secret,nonce);
  if (orderId !== id) return reply({error:"INVALID_ORDER"},403);
  if (!recent && (body?.amount !== PRICE || typeof body.paymentKey !== "string" || !body.paymentKey || body.paymentKey.length>200))
    return reply({error:"INVALID_ORDER"},400);

  const registry = env.REGISTRY.get(env.REGISTRY.idFromName("main"));
  try {
    // 응답 유실이나 재시도 시 주문 조회로 실제 승인 결과를 복원한다.
    let data: Payment | null = null;
    let uncertain = false;
    if (body) {
      try { data = await toss(env,id,body.paymentKey); }
      catch { uncertain = true; }
    }
    if (!data) data = await toss(env,id);
    // 승인 응답 시간 초과 직후에는 조회 결과도 아직 없을 수 있다.
    if (uncertain && !data) return reply({error:"PAYMENT_UNAVAILABLE"},503);
    if (!data || (body && body.paymentKey !== data.paymentKey)) return recent ? reply({code:null}) : reply({error:"PAYMENT_FAILED"},409);
    const issuedAt = Date.parse(data.approvedAt);
    const expiresAt = issuedAt + DAY_MS;
    if (expiresAt <= Date.now() || issuedAt > Date.now()+60000) return recent ? reply({code:null}) : reply({code:null,error:"EXPIRED"},410);
    const valid = await registry.issuePaidPass({
      id, source:"toss", codeHash:await hashPass(code), issuedAt, expiresAt, redeemedAt:null, revokedAt:null, roomCode:null,
    });
    if (!valid) return recent ? reply({code:null}) : reply({error:"TICKET_UNAVAILABLE"},409);
    cookie("lastOrder",id);
    return reply({code,expiresAt},200,headers);
  } catch {
    return reply({error:"PAYMENT_UNAVAILABLE"},503);
  }
}
