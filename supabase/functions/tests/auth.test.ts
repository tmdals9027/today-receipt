// 서버 함수 5개가 남의 ID를 믿지 않는지 실제 함수 코드를 불러와서 확인해요. DB, 토스, AI는 가짜예요.
// 실행: node --test supabase/functions/tests/*.test.ts  (Node 24 이상)
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { beforeEach, test } from "node:test";
import { issueSession, verifySession } from "../_shared/session.ts";
import { db } from "./fake-supabase.ts";

registerHooks({
  resolve: (specifier, context, next) =>
    specifier.startsWith("https://esm.sh/@supabase/supabase-js")
      ? { url: new URL("./fake-supabase.ts", import.meta.url).href, shortCircuit: true }
      : next(specifier, context),
});

const SECRET = "test-only-secret-".repeat(3);
const env: Record<string, string> = {
  SUPABASE_URL: "http://fake", SUPABASE_SERVICE_ROLE_KEY: "fake", GEMINI_API_KEY: "fake",
  TOSS_MTLS_CERT: "fake", TOSS_MTLS_KEY: "fake", SESSION_SECRET: SECRET,
};
type Handler = (req: Request) => Promise<Response>;
let served: Handler;
Object.assign(globalThis, {
  Deno: {
    env: { get: (k: string) => env[k] },
    serve: (h: Handler) => { served = h; },
    createHttpClient: () => ({}),
  },
});

let aiCalls = 0;
globalThis.fetch = (async (input: string | URL | Request) => {
  const url = String(input);
  const reply = (body: unknown) => new Response(JSON.stringify(body));
  if (url.includes("generate-token")) return reply({ resultType: "SUCCESS", success: { accessToken: "t" } });
  if (url.includes("login-me")) return reply({ resultType: "SUCCESS", success: { userKey: "me" } });
  aiCalls++;
  const text = JSON.stringify({ items: [{ amount: 100, tone: "plus" }], headline: "h" });
  return reply({ candidates: [{ content: { parts: [{ text }] } }] });
}) as typeof fetch;

const handlers: Record<string, Handler> = {};
for (const name of ["toss-login", "get-receipt-history", "room-sync", "moderation", "generate-receipt"]) {
  await import(`../${name}/index.ts`);
  handlers[name] = served!;
}

const ME = "toss:me";
const VICTIM = "toss:victim";
const ANON = "11111111-2222-4333-8444-555555555555";
const myToken = await issueSession(ME, SECRET);

async function call(name: string, body: unknown, token?: string) {
  const res = await handlers[name](
    new Request("http://fake", {
      method: "POST",
      headers: token ? { "x-session-token": token } : {},
      body: JSON.stringify(body),
    })
  );
  return { status: res.status, body: await res.json() };
}

beforeEach(() => {
  delete env.ALLOW_LEGACY_USER_ID;
  env.SESSION_SECRET = SECRET;
  aiCalls = 0;
  for (const k of Object.keys(db)) delete db[k];
  db.receipt_history = [
    { id: "v1", anon_user_id: VICTIM, date_key: "2026-01-01", source_text: "비밀 일기" },
    { id: "a1", anon_user_id: ANON, date_key: "2026-01-02", source_text: "로그인 전 기록" },
    { id: "m1", anon_user_id: ME, date_key: "2026-01-03", source_text: "내 기록" },
  ];
  db.rooms = [{ id: "r1", code: "ABC234", name: "방" }];
  db.room_members = [
    { room_id: "r1", user_id: VICTIM, nickname: "피해자" },
    { room_id: "r1", user_id: ME, nickname: "나" },
  ];
  db.blocks = [{ blocker_user_id: VICTIM, blocked_user_id: "toss:x" }];
});

const attacks: [string, Record<string, unknown>][] = [
  ["get-receipt-history", { anonUserId: VICTIM }],
  ["generate-receipt", { anonUserId: VICTIM, sourceText: "덮어쓰기", dateKey: "2026-01-01" }],
  ["room-sync", { userId: VICTIM, action: "list" }],
  ["room-sync", { userId: VICTIM, action: "status", roomId: "r1" }],
  ["room-sync", { userId: VICTIM, action: "leave", roomId: "r1" }],
  ["room-sync", { userId: VICTIM, action: "comment", roomId: "r1", targetUserId: ME, body: "사칭" }],
  ["moderation", { userId: VICTIM, action: "blocked-list" }],
  ["moderation", { userId: VICTIM, action: "unblock", targetUserId: "toss:x" }],
];

for (const [name, body] of attacks) {
  test(`${name} ${body.action ?? ""}: 토큰 없이 남의 ID를 보내면 401, 데이터는 그대로`, async () => {
    const before = structuredClone(db);
    assert.equal((await call(name, body)).status, 401);
    assert.deepEqual(db, before);
    assert.equal(aiCalls, 0);
  });
}

test("내 토큰으로 남의 ID를 보내도 내 기록만 나온다", async () => {
  const res = await call("get-receipt-history", { anonUserId: VICTIM }, myToken);
  assert.deepEqual(res.body.map((r: { sourceText: string }) => r.sourceText), ["내 기록"]);
});

test("내 토큰으로 남을 방에서 내보내거나 사칭할 수 없다", async () => {
  await call("room-sync", { userId: VICTIM, action: "comment", roomId: "r1", targetUserId: VICTIM, body: "hi" }, myToken);
  assert.equal(db.room_comments[0].author_user_id, ME);
  await call("room-sync", { userId: VICTIM, action: "leave", roomId: "r1" }, myToken);
  assert.deepEqual(db.room_members.map((m) => m.user_id), [VICTIM]);
});

test("내 토큰으로 남의 차단 목록을 바꿀 수 없고, 영수증은 내 이름으로 저장된다", async () => {
  await call("moderation", { userId: VICTIM, action: "unblock", targetUserId: "toss:x" }, myToken);
  assert.equal(db.blocks.length, 1);
  const res = await call("generate-receipt", { anonUserId: VICTIM, sourceText: "a", dateKey: "2026-02-01" }, myToken);
  assert.equal(res.status, 200);
  assert.equal(db.receipt_history.find((r) => r.date_key === "2026-02-01")?.anon_user_id, ME);
});

test("로그인하면 쓸 수 있는 토큰을 주고 익명 기록을 옮긴다", async () => {
  const res = await call("toss-login", { authorizationCode: "c", prevAnonUserId: ANON });
  assert.equal(await verifySession(res.body.sessionToken, SECRET), ME);
  assert.equal(db.receipt_history.find((r) => r.id === "a1")?.anon_user_id, ME);
});

test("로그인할 때 남의 토스 ID를 보내도 기록을 가져올 수 없다", async () => {
  const res = await call("toss-login", { authorizationCode: "c", prevAnonUserId: VICTIM });
  assert.equal(res.status, 200);
  assert.equal(db.receipt_history.find((r) => r.id === "v1")?.anon_user_id, VICTIM);
});

test("SESSION_SECRET이 없으면 로그인이 실패하고 기록도 옮기지 않는다", async () => {
  delete env.SESSION_SECRET;
  assert.equal((await call("toss-login", { authorizationCode: "c", prevAnonUserId: ANON })).status, 500);
  assert.equal(db.receipt_history.find((r) => r.id === "a1")?.anon_user_id, ANON);
});

test("전환 기간에는 옛 앱이 계속 동작한다", async () => {
  env.ALLOW_LEGACY_USER_ID = "true";
  assert.equal((await call("get-receipt-history", { anonUserId: ME })).body.length, 1);
  assert.equal((await call("room-sync", { userId: ME, action: "list" })).body.rooms.length, 1);
});

test("브라우저 사전 요청이 토큰 헤더를 허용한다", async () => {
  for (const [name, handler] of Object.entries(handlers)) {
    const res = await handler(new Request("http://fake", { method: "OPTIONS" }));
    assert.match(res.headers.get("access-control-allow-headers")!, /x-session-token/, name);
  }
});

// 앱은 한국 시간 새벽 5시에 날짜를 넘겨요. 랭킹방도 같은 날짜를 봐야 해요.
for (const [kst, dateKey] of [
  ["2026-12-21T04:59:00+09:00", "2026-12-20"],
  ["2026-12-21T05:00:00+09:00", "2026-12-21"],
  ["2026-12-21T08:59:00+09:00", "2026-12-21"],
  ["2026-12-21T23:30:00+09:00", "2026-12-21"],
]) {
  test(`랭킹방은 ${kst}에 ${dateKey} 영수증과 댓글을 보여준다`, async (t) => {
    t.mock.timers.enable({ apis: ["Date"], now: Date.parse(kst) });
    db.receipt_history.push({ id: "t1", anon_user_id: ME, date_key: dateKey, total: 777, items: [] });
    const res = await call("room-sync", { action: "comment", roomId: "r1", targetUserId: ME, body: "굿" }, myToken);
    const me = res.body.members.find((m: { userId: string }) => m.userId === ME);
    assert.equal(me.total, 777);
    assert.equal(me.comments.length, 1);
    assert.equal(db.room_comments[0].date_key, dateKey);
  });
}
