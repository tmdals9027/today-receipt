// supabase/functions/get-receipt-history/index.ts
//
// 로그인 토큰으로 확인한 사용자의 지난 영수증 기록을 전부 불러와요.
// 캘린더 화면에서 사용.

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
    const { anonUserId } = await req.json();
    const userId = await resolveUserId(req, anonUserId, {
      secret: Deno.env.get("SESSION_SECRET") ?? "",
      allowLegacy: Deno.env.get("ALLOW_LEGACY_USER_ID") === "true",
    });

    const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);
    const { data, error } = await supabase
      .from("receipt_history")
      .select("*")
      .eq("anon_user_id", userId)
      .order("date_key", { ascending: false });

    if (error) {
      console.error("receipt_history 조회 실패:", error.message);
      return json({ error: "기록을 불러오는 데 실패했어요." }, 500);
    }

    const receipts = (data ?? []).map((row) => ({
      id: row.id,
      dateKey: row.date_key,
      createdAt: row.created_at,
      sourceText: row.source_text ?? "",
      items: row.items,
      total: row.total,
      headline: row.headline,
      moodEmoji: row.mood_emoji,
      grade: row.grade ?? undefined,
      comment: row.comment ?? undefined,
      rhythm: row.rhythm ?? {},
    }));

    return json(receipts, 200);
  } catch (error) {
    if (error instanceof SessionError) return json({ error: error.message }, 401);
    console.error("get-receipt-history 오류:", error);
    return json({ error: "알 수 없는 오류가 발생했어요." }, 500);
  }
});