// src/lib/getReceiptHistory.ts
//
// "get-receipt-history" Supabase Edge Function을 호출해서, 이 기기(익명 ID)로 저장된
// 지난 영수증 기록을 전부 받아와요. 캘린더 화면에서 사용.

import type { Receipt } from "../types";
import { getAnonymousUserId } from "./anonymousUser";
import { callFunction } from "./session";

/**
 * dateKey를 key로 갖는 Record 형태로 돌려줘요 (AppState의 history 형태와 동일).
 * 실패하거나 저장된 기록이 없으면 빈 객체를 돌려줘요 — 캘린더가 빈 화면으로 자연스럽게 보여요.
 */
export async function getReceiptHistory(): Promise<Record<string, Receipt>> {
  try {
    const res = await callFunction("get-receipt-history", { anonUserId: getAnonymousUserId() });

    if (!res.ok) return {};

    const receipts = (await res.json()) as Receipt[];
    const byDate: Record<string, Receipt> = {};
    receipts.forEach((r) => {
      byDate[r.dateKey] = r;
    });
    return byDate;
  } catch (error) {
    console.error("영수증 기록 불러오기 실패:", error);
    return {};
  }
}