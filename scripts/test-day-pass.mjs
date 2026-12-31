// Wrangler에 포함된 빌드 도구로 실제 Worker를 임시 로컬 환경에서 실행한다.
// 모든 외부 fetch는 아래 모의 결제 서비스에서 끝나며 운영 키와 저장소를 사용하지 않는다.
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { randomBytes } from "node:crypto";

const require = createRequire(import.meta.url);
const fromWrangler = createRequire(require.resolve("wrangler"));
const { build } = fromWrangler("esbuild");
const { Miniflare, convertV4MiniflareOptions } = fromWrangler("miniflare");
const day = 86400000;

async function localWorker(t, payments) {
  // 결제 승인 직후 첫 방 개설에서만 결제사 조회 장애를 재현한다.
  const mock = `
    let paid, reads = 0;
    async function mockToss(url, options) {
      const path = new URL(url).pathname;
      if (path === "/v1/payments/confirm") {
        const {orderId, paymentKey, amount} = JSON.parse(options.body);
        if (amount !== 1000) return new Response(null, {status:400});
        paid = {orderId, paymentKey, totalAmount:amount, balanceAmount:amount, currency:"KRW",
          approvedAt:${JSON.stringify(payments?.approvedAt ?? null)}, status:"DONE"};
      } else if (!paid || path !== "/v1/payments/orders/" + paid.orderId) {
        return new Response(null, {status:404});
      } else if (++reads === 1) return new Response(null,{status:503});
      return Response.json(paid);
    }
  `;
  const { outputFiles } = await build({
    define:{fetch:"mockToss"}, banner:{js:mock},
    entryPoints:["worker/index.ts"], write:false, bundle:true, format:"esm", external:["cloudflare:workers"],
  });
  const password = crypto.randomUUID();
  const server = new Miniflare(convertV4MiniflareOptions({cf:false,
    modules:true, script:outputFiles[0].text, compatibilityDate:"2026-08-31",
    bindings:{
      ENVIRONMENT:"local", ADMIN_PASSWORD:password,
      ...(payments && { TOSS_CLIENT_KEY:"test_ck_"+crypto.randomUUID(), TOSS_SECRET_KEY:"test_sk_"+crypto.randomUUID() }),
    },
    durableObjects:{ ROOMS:{className:"Room",useSQLite:true}, REGISTRY:{className:"Registry",useSQLite:true} },
    ratelimits:{ADMIN_LIMIT:{namespace_id:"2001",simple:{limit:30,period:60}}},
  }));
  t.after(() => server.dispose());
  async function api(path, body, cookie = "") {
    return server.dispatchFetch("http://localhost/api/"+path,{
      headers:{"content-type":"application/json",cookie},
      method:body ? "POST" : "GET",body:body ? JSON.stringify(body) : undefined,
    });
  }
  return {api,password};
}

test("카드 승인부터 발급·개설·복구·종료까지, 승인 시각 기준 24시간 및 중복 사용 차단",async t=>{
  const paid = {paymentKey:crypto.randomUUID(),
    approvedAt:new Date(Date.now()-3600000).toISOString()};
  const {api,password} = await localWorker(t,paid);
  const order = await api("payments/order",{});
  assert.equal(order.status,201);
  const cookie = order.headers.getSetCookie().map(s=>s.split(";")[0]).join("; ");
  const {orderId,amount} = await order.json();
  const result = await api("payments/confirm",{orderId,amount,paymentKey:paid.paymentKey},cookie);
  assert.equal(result.status,200);
  const ticket = await result.json();
  const request = {mode:"solo",ticketCode:ticket.code,creationKey:randomBytes(32).toString("hex")};
  assert.equal((await api("rooms",request)).status,503);
  const results = await Promise.all([api("rooms",request),api("rooms",request)]);
  assert.deepEqual(results.map(r=>r.status).sort(),[201,403]);
  const room = await results.find(r=>r.ok).json();
  assert.equal(room.access,"day");
  assert.equal(room.expiresAt,Date.parse(paid.approvedAt)+day);
  assert.equal((await (await api("payments/recent",null,cookie)).json()).code,null);
  const restore = () => api("rooms/recover",{creationKey:request.creationKey});
  const recovered = await (await restore()).json();
  assert.ok(recovered.adminToken && recovered.adminToken===room.adminToken && recovered.code===room.code);
  const dashboard=await (await api("dashboard",{password})).json();
  assert.ok(dashboard.rooms.length===1 && !("recoveryHash" in dashboard.rooms[0]));
  assert.ok((await api("rooms/"+room.code+"/close",{password})).ok);
  assert.equal((await restore()).status,404);
  assert.equal((await api("rooms",request)).status,403);
});

test("온라인 결제 미설정 환경에서도 수동 발급권은 개설 가능하고 회수된 코드는 거절", async t=>{
  const {api,password} = await localWorker(t,null);
  assert.equal((await api("payments/order",{})).status,503);
  const issue = async()=> (await api("tickets",{password,paymentConfirmed:true})).json();
  const revoked = await issue();
  assert.ok((await api("tickets/"+revoked.pass.id+"/revoke",{password})).ok);
  assert.equal((await api("rooms",{ticketCode:revoked.code})).status,403);
  const active=await issue();
  const created = await api("rooms",{ticketCode:active.code});
  assert.equal(created.status,201);
  assert.equal((await created.json()).expiresAt,active.pass.expiresAt);
});
