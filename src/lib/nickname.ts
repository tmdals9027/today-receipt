// src/lib/nickname.ts
//
// 영수증 상단에 "OOO님의 오늘의 영수증"처럼 표시할 닉네임이에요. 로그인 전이라 정식 프로필은
// 없고, 이 기기에 사용자가 직접 입력해서 저장해두는 값이에요. 찐친 랭킹방 닉네임과는 별개 값
// 이에요 — 방에 안 들어간 사람도 자기 영수증에 이름을 넣고 싶을 수 있으니까요.

const STORAGE_KEY = "today-receipt:nickname";

export function getNickname(): string {
  try {
    return localStorage.getItem(STORAGE_KEY) ?? "";
  } catch {
    return "";
  }
}

export function saveNickname(nickname: string): void {
  try {
    localStorage.setItem(STORAGE_KEY, nickname);
  } catch {
    // 저장 실패해도 앱은 계속 동작해야 하니 조용히 무시해요.
  }
}