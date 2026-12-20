// src/lib/anonymousUser.ts
//
// 로그인(토스 로그인) 붙이기 전까지 임시로 쓰는 "이 기기 사용자" 식별값.
// 앱을 처음 켰을 때 한 번 랜덤 ID를 만들어서 기기에 저장해두고,
// 그다음부턴 계속 같은 값을 재사용해요. 진짜 로그인은 아니지만,
// 같은 기기에서는 "내 기록"이 계속 이어지도록 해줘요.
//
// 나중에 토스 로그인이 붙으면, 이 값 대신 토스에서 받은 진짜 사용자 식별값(userKey)을
// 쓰도록 교체할 예정이에요 (지금 만든 서버 저장 구조는 그대로 재사용 가능).

import { getSessionToken } from "./session";

export const STORAGE_KEY = "today-receipt:anon-user-id";

function generateId(): string {
  // 일부 웹뷰 환경엔 crypto.randomUUID가 없어서, 있으면 쓰고 없으면 직접 만들어요.
  // 보안용 값이 아니라 그냥 "이 기기" 구분용이라 이 정도 랜덤이면 충분해요.
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    try {
      return crypto.randomUUID();
    } catch {
      // 아래 폴백으로 진행
    }
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function getAnonymousUserId(): string {
  try {
    const existing = localStorage.getItem(STORAGE_KEY);
    if (existing) return existing;

    const fresh = generateId();
    localStorage.setItem(STORAGE_KEY, fresh);
    return fresh;
  } catch {
    // localStorage를 쓸 수 없는 아주 예외적인 환경 대비용 — 이 경우 새로고침 시마다
    // 새 ID가 생겨서 기록이 이어지지 않지만, 앱 자체는 계속 동작하도록 막지는 않아요.
    return generateId();
  }
}

// 토스 로그인 성공 후, 이 기기의 식별자를 실제 사용자 식별자(toss:userKey)로 덮어써요.
// generateReceiptRemote / getReceiptHistory는 항상 getAnonymousUserId()를 호출하니까,
// 이후로는 자동으로 이 값을 쓰게 돼요.
export function setAnonymousUserId(id: string): void {
  try {
    localStorage.setItem(STORAGE_KEY, id);
  } catch {
    // 저장 실패해도 앱이 멈추면 안 되니 조용히 무시해요.
  }
}

// 지금 저장된 식별자가 "진짜 토스 로그인"으로 받은 값인지 확인해요.
export function isLoggedInWithToss(): boolean {
  try {
    // 토큰이 없으면(업데이트 전에 로그인한 사람, 만료된 사람) 한 번 다시 로그인해야 해요.
    return (
      (localStorage.getItem(STORAGE_KEY) ?? "").startsWith("toss:") && getSessionToken() !== null
    );
  } catch {
    return false;
  }
}