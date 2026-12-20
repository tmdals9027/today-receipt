// src/lib/tossLogin.ts
//
// 진짜 "토스로 로그인" 버튼을 눌렀을 때 실행되는 함수예요.
// 1) 토스 SDK(appLogin)로 인가코드를 받고
// 2) 우리 서버(toss-login Edge Function)에 보내서 실제 사용자 식별자(userKey)로 교환하고
// 3) 그 값을 이 기기의 식별자로 저장해요 (앞으로 모든 기록이 이 값 기준으로 쌓임)
//
// ⚠️ appLogin()은 샌드박스앱/토스앱 안에서만 동작해요. 브라우저 미리보기에서는 에러가 나요.

import { appLogin } from "@apps-in-toss/web-framework";
import { getAnonymousUserId, setAnonymousUserId } from "./anonymousUser";
import { callFunction, saveSessionToken } from "./session";

export async function loginWithToss(): Promise<string> {
  // 1) 토스 로그인 창을 띄우고 인가코드를 받아요.
  const { authorizationCode, referrer } = await appLogin();

  // 2) 지금까지 이 기기가 쓰던 임시 익명 ID(있다면) — 기록 이전에 사용해요.
  const prevAnonUserId = getAnonymousUserId();

  // 3) 우리 서버에 인가코드를 보내서 진짜 사용자 식별자로 교환해요.
  const res = await callFunction("toss-login", { authorizationCode, referrer, prevAnonUserId });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error ?? "토스 로그인에 실패했어요.");
  }

  const { userKey, sessionToken } = (await res.json()) as {
    userKey: string;
    sessionToken?: string;
  };
  if (!sessionToken) {
    throw new Error("로그인 확인에 실패했어요. 잠시 후 다시 시도해주세요.");
  }

  // 4) 로그인 토큰을 저장하고, 이 기기의 식별자를 진짜 사용자 식별자로 교체해요.
  saveSessionToken(sessionToken);
  setAnonymousUserId(userKey);

  return userKey;
}