// src/lib/moderationApi.ts
//
// 신고 · 차단 서버(moderation Edge Function) 호출 함수들이에요.

import { getAnonymousUserId } from "./anonymousUser";
import { callFunction } from "./session";

export interface BlockedUser {
  userId: string;
  nickname: string | null;
}

interface ModerationResponse {
  ok?: boolean;
  blocked?: BlockedUser[];
  error?: string;
}

async function callModeration(body: Record<string, unknown>): Promise<ModerationResponse> {
  const res = await callFunction("moderation", body);

  const resJson = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(resJson.error ?? "요청 처리에 실패했어요.");
  }
  return resJson;
}

export type ReportReason = "부적절한 닉네임" | "불쾌한 콘텐츠" | "스팸/도배" | "기타";

export function reportUser(targetUserId: string, targetNickname: string, roomId: string, reason: ReportReason) {
  return callModeration({
    action: "report",
    userId: getAnonymousUserId(),
    targetUserId,
    targetNickname,
    roomId,
    reason,
  });
}

export function blockUser(targetUserId: string, targetNickname: string) {
  return callModeration({
    action: "block",
    userId: getAnonymousUserId(),
    targetUserId,
    targetNickname,
  });
}

export function unblockUser(targetUserId: string) {
  return callModeration({
    action: "unblock",
    userId: getAnonymousUserId(),
    targetUserId,
  });
}

export async function getBlockedUsers(): Promise<BlockedUser[]> {
  const res = await callModeration({ action: "blocked-list", userId: getAnonymousUserId() });
  return res.blocked ?? [];
}