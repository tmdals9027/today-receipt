// 실행: node --test supabase/functions/tests/session.test.ts  (Node 24 이상)
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  isMigratableAnonId,
  issueSession,
  resolveUserId,
  SessionError,
  verifySession,
} from "../_shared/session.ts";

const secret = "test-only-secret-".repeat(3);
const strict = { secret, allowLegacy: false };
const request = (token?: string) =>
  new Request("https://example.test", { headers: token ? { "x-session-token": token } : {} });

test("발급한 토큰으로 본인 ID를 얻는다", async () => {
  const token = await issueSession("toss:1", secret);
  assert.equal(await resolveUserId(request(token), "toss:2", strict), "toss:1");
});

test("토큰 없이 남의 ID만 보내면 거절한다", async () => {
  await assert.rejects(resolveUserId(request(), "toss:2", strict), SessionError);
});

test("내용을 바꾼 토큰, 다른 키로 만든 토큰, 깨진 토큰을 거절한다", async () => {
  const token = await issueSession("toss:1", secret);
  const forged = btoa(JSON.stringify({ sub: "toss:2", exp: 9999999999 })).replace(/=+$/, "");
  const other = await issueSession("toss:2", "another-secret-".repeat(3));
  for (const bad of [`${forged}.${token.split(".")[1]}`, other, "abc", "a.b", "%.%", `${token}.x`]) {
    await assert.rejects(verifySession(bad, secret), SessionError, bad);
  }
});

test("만료된 토큰을 거절한다", async () => {
  const token = await issueSession("toss:1", secret, 1000);
  await assert.rejects(verifySession(token, secret), SessionError);
});

test("전환 기간에는 옛 앱을 허용하지만 틀린 토큰은 거절한다", async () => {
  const legacy = { secret, allowLegacy: true };
  assert.equal(await resolveUserId(request(), "toss:2", legacy), "toss:2");
  await assert.rejects(resolveUserId(request("a.b"), "toss:2", legacy), SessionError);
});

test("비밀키가 없거나 짧으면 발급도 검증도 하지 않는다", async () => {
  await assert.rejects(issueSession("toss:1", ""));
  await assert.rejects(resolveUserId(request("a.b"), null, { secret: "short", allowLegacy: false }));
});

test("다른 토스 계정의 기록은 옮길 수 없다", () => {
  assert.equal(isMigratableAnonId("toss:2"), false);
  assert.equal(isMigratableAnonId(undefined), false);
  assert.equal(isMigratableAnonId(crypto.randomUUID()), true);
});
