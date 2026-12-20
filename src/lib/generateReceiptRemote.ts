import type { Receipt } from "../types";
import { getAnonymousUserId } from "./anonymousUser";
import { callFunction } from "./session";
import { activeDateKey } from "./dateKey";

/**
 * "generate-receipt" Supabase Edge Function을 호출해서 실제 Gemini AI가
 * 만든 영수증을 받아와요. (receiptEngine.ts의 키워드 목업을 대체)
 * 서버는 로그인 토큰으로 확인한 사용자에게 영수증 기록을 저장해요.
 */
export async function generateReceiptRemote(sourceText: string): Promise<Receipt> {
  // dateKey는 반드시 기기 쪽에서 계산해서 보내요 — 서버가 자체 시계(UTC)로 계산하면 한국
  // 새벽 시간대에 하루 전 날짜로 잘못 찍히는 버그가 있었어요(2026-07-22 발견). activeDateKey는
  // 자정이 아니라 새벽 5시를 하루 경계로 쳐서, 자기 직전(새벽 1~2시)에 쓴 건 "방금 끝난
  // 오늘"로 자동 귀속돼요.
  const res = await callFunction("generate-receipt", {
    sourceText,
    dateKey: activeDateKey(),
    anonUserId: getAnonymousUserId(),
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error ?? "영수증 생성에 실패했어요.");
  }

  return (await res.json()) as Receipt;
}