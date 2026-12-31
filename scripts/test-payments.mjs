import { test } from "node:test";
import assert from "node:assert/strict";
import { checkout, DAY_MS, stillPaid } from "../worker/payments.ts";

function fixture() {
  const passes = new Map();
  const registry = {
    async issuePaidPass(pass) {
      if (!passes.has(pass.id)) passes.set(pass.id,pass);
      return !passes.get(pass.id).redeemedAt;
    }
  };
  const env = {
    ENVIRONMENT: "local",
    TOSS_CLIENT_KEY: "test_ck_"+crypto.randomUUID(),
    TOSS_SECRET_KEY: "test_sk_"+crypto.randomUUID(),
    REGISTRY: {idFromName:()=>0,get:()=>registry},
    ADMIN_LIMIT: {limit:async()=>({success:true})},
  };
  const api = (path,cookie="",body)=>checkout(new Request("https://example.test/api/payments/"+path,{
    method:body?"POST":"GET",headers:{cookie},body:JSON.stringify(body)
  }),env);
  async function order(){
    const res=await api("order","",{});
    const data=await res.json();
    assert.equal(data.amount,1000);
    const cookie=res.headers.getSetCookie().map(v=>v.split(";")[0]).join("; ");
    const paymentKey=crypto.randomUUID();
    const details={...data,paymentKey};
    const approvedAt=new Date(Date.now()-3*3600000).toISOString();
    const payment={...details,status:"DONE",currency:"KRW",totalAmount:1000,balanceAmount:1000,approvedAt};
    return {cookie,details,payment};
  }
  return {env,api,order,passes};
}

test("미설정 또는 운영에서 테스트 키 사용 시 결제 비활성화",async()=>{
  const {env,api}=fixture();
  env.ENVIRONMENT="production";
  assert.equal((await (await api("config")).json()).clientKey,null);
  delete env.TOSS_SECRET_KEY;
  assert.equal((await api("order","",{})).status,503);
});

test("다른 주문 쿠키와 금액 변조를 승인 요청 전에 차단",async t=>{
  const {api,order}=fixture();
  const {cookie,details}=await order();
  const request=t.mock.method(globalThis,"fetch",async()=>Response.json({}));
  assert.equal((await api("confirm",(await order()).cookie,details)).status,403);
  assert.equal((await api("confirm",cookie,{...details,amount:1})).status,400);
  assert.equal(request.mock.callCount(),0);
});

test("승인 응답이 끊기고 조회가 늦으면 동일 주문으로 다시 확인한다", async t => {
  const {api, order, passes} = fixture();
  const {cookie, details, payment} = await order();
  let visible = false;
  t.mock.method(globalThis, "fetch", async url => {
    if (url.endsWith("/confirm")) throw new Error("timeout");
    return visible ? Response.json(payment) : new Response(null, {status:404});
  });
  const confirm = () => api("confirm", cookie, details);
  assert.equal((await confirm()).status, 503);
  assert.equal(passes.size, 0);
  visible = true;
  assert.equal((await confirm()).status, 200);
  assert.equal(passes.size, 1);
});

test("신규 구매가 꺼져도 서버 확인이 가능한 기존 주문은 같은 브라우저에서 복구", async t => {
  const {env, api, order} = fixture();
  const {cookie, payment, details} = await order();
  t.mock.method(globalThis, "fetch", async () => Response.json(payment));
  delete env.TOSS_CLIENT_KEY;
  assert.equal((await api("order","",{})).status, 503);
  const config = await (await api("config",cookie)).json();
  assert.equal(config.clientKey, null);
  assert.equal(config.hasOrder, true);
  assert.equal((await (await api("config")).json()).hasOrder, false);
  assert.ok((await (await api("recent", cookie)).json()).code);
  assert.ok(await stillPaid(env, details.orderId, Date.parse(payment.approvedAt)));
  delete env.TOSS_SECRET_KEY;
  assert.equal((await api("recent",cookie)).status, 503);
  await assert.rejects(stillPaid(env,details.orderId,Date.parse(payment.approvedAt)));
});

test("승인 3시간 후에도 원래 만료 시각 고정, 중복·응답 유실 복구, 사용 뒤 재발급 차단",async t=>{
  const {api,order,passes,env}=fixture();
  const {cookie,details,payment}=await order();
  const issuedAt=Date.parse(payment.approvedAt);
  let valid=true;
  t.mock.method(globalThis,"fetch",async(url,options)=>{
    if (url.endsWith("/confirm")) {
      valid &&= options.headers.get("Idempotency-Key")===details.orderId && JSON.parse(options.body).amount===1000;
      throw new Error("lost response");
    }
    return Response.json(payment);
  });
  const attempt=async()=> (await api("confirm",cookie,details)).json();
  const [first,second]=await Promise.all([attempt(),attempt()]);
  assert.ok(valid && first.code && first.code===second.code);
  assert.equal(passes.size,1);
  assert.equal(first.expiresAt,issuedAt+DAY_MS);
  assert.ok((await (await api("recent",cookie)).json()).code===first.code);
  passes.get(details.orderId).redeemedAt=Date.now();
  assert.equal((await api("confirm",cookie,details)).status,409);
  payment.status="CANCELED";
  assert.ok(!await stillPaid(env,details.orderId,issuedAt));
});

test("미승인·취소·부분환불·금액·통화·주문·결제 식별자 불일치 및 기한 경과 거절",async t=>{
  const {api,order,passes}=fixture();
  const {cookie,details,payment}=await order();
  let change;
  t.mock.method(globalThis,"fetch",async()=>Response.json({...payment,...change}));
  for(change of [{status:"READY"},{status:"CANCELED"},{balanceAmount:500},{totalAmount:123},{currency:"USD"},
    {orderId:"invalid"},{paymentKey:"invalid"},{approvedAt:new Date(Date.now()-DAY_MS).toISOString()}]){
    assert.ok(!(await api("confirm",cookie,details)).ok);
  }
  assert.equal(passes.size,0);
});
