// supabase/functions/moderation/index.ts
//
// 신고 · 차단 · 계정 제재 처리하는 서버 로직이에요. action 값으로 구분해요:
//  - "report": 특정 사용자를 신고 (자동 제재는 하지 않고 기록만 남김 — 관리자가 수동 검토)
//  - "block": 특정 사용자를 차단 (내 랭킹방 화면에서 그 사람이 안 보이게 됨)
//  - "unblock": 차단 해제
//  - "blocked-list": 내가 차단한 사람 목록 조회

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { resolveUserId, SessionError } from "../_shared/session.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-session-token",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...corsHeaders },
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const body = await req.json();
    const { action } = body;
    // 본문의 userId 대신 로그인 토큰으로 확인한 사용자 ID만 써요.
    const userId = await resolveUserId(req, body.userId, {
      secret: Deno.env.get("SESSION_SECRET") ?? "",
      allowLegacy: Deno.env.get("ALLOW_LEGACY_USER_ID") === "true",
    });

    const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

    if (action === "report") {
      const { targetUserId, targetNickname, roomId, reason } = body;
      if (!targetUserId || !reason) {
        return json({ error: "targetUserId와 reason이 필요해요." }, 400);
      }
      if (targetUserId === userId) {
        return json({ error: "본인은 신고할 수 없어요." }, 400);
      }

      await supabase.from("reports").insert({
        reporter_user_id: userId,
        reported_user_id: targetUserId,
        reported_nickname: targetNickname ?? null,
        room_id: roomId ?? null,
        reason,
      });

      // 자동 제재는 하지 않고 기록만 남겨요. 신고가 쌓이면 Supabase의 reports 테이블을
      // 직접 확인해서, 진짜 문제가 있을 때만 수동으로 banned_users에 등록하는 방식이에요.

      return json({ ok: true });
    }

    if (action === "block" || action === "unblock") {
      const { targetUserId, targetNickname } = body;
      if (!targetUserId) return json({ error: "targetUserId가 필요해요." }, 400);
      if (targetUserId === userId) return json({ error: "본인은 차단할 수 없어요." }, 400);

      if (action === "block") {
        await supabase.from("blocks").upsert(
          { blocker_user_id: userId, blocked_user_id: targetUserId, blocked_nickname: targetNickname ?? null },
          { onConflict: "blocker_user_id,blocked_user_id" }
        );
      } else {
        await supabase.from("blocks").delete().eq("blocker_user_id", userId).eq("blocked_user_id", targetUserId);
      }
      return json({ ok: true });
    }

    if (action === "blocked-list") {
      const { data } = await supabase
        .from("blocks")
        .select("blocked_user_id, blocked_nickname")
        .eq("blocker_user_id", userId);
      return json({
        // deno-lint-ignore no-explicit-any
        blocked: (data ?? []).map((r: any) => ({ userId: r.blocked_user_id, nickname: r.blocked_nickname })),
      });
    }

    return json({ error: "알 수 없는 요청이에요." }, 400);
  } catch (error) {
    if (error instanceof SessionError) return json({ error: error.message }, 401);
    console.error("moderation 오류:", error);
    return json({ error: "처리 중 오류가 발생했어요." }, 500);
  }
});