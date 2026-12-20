// supabase/functions/toss-login/index.ts
//
// 진짜 "토스 로그인" 서버 처리. 클라이언트가 appLogin()으로 받은 인가코드(authorizationCode)를
// 받아서:
//  1) 토스 서버에 mTLS로 요청 → AccessToken 발급
//  2) 그 AccessToken으로 사용자 정보(userKey) 조회
//  3) (있다면) 기존 임시 익명 ID로 쌓인 기록을 새 userKey로 옮겨줌
//  4) userKey(를 우리 식별자 형식으로 감싼 값)와 서명된 로그인 토큰을 클라이언트에 돌려줌
//
// 클라이언트는 이 값을 받아서 anonymousUser.ts가 쓰던 localStorage 키에 덮어써요.
// 그러면 앞으로의 모든 요청(generate-receipt, get-receipt-history)이 자동으로
// 이 진짜 사용자 식별자를 쓰게 돼요 — 구조를 새로 안 만들어도 자연스럽게 교체됨.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { isMigratableAnonId, issueSession } from "../_shared/session.ts";

const TOSS_MTLS_CERT = Deno.env.get("TOSS_MTLS_CERT");
const TOSS_MTLS_KEY = Deno.env.get("TOSS_MTLS_KEY");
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

  if (!TOSS_MTLS_CERT || !TOSS_MTLS_KEY) {
    return json({ error: "서버에 mTLS 인증서(secret)가 설정되어 있지 않아요." }, 500);
  }

  try {
    const { authorizationCode, referrer, prevAnonUserId } = await req.json();
    if (!authorizationCode || typeof authorizationCode !== "string") {
      return json({ error: "authorizationCode가 필요해요." }, 400);
    }

    const client = Deno.createHttpClient({
      cert: TOSS_MTLS_CERT,
      key: TOSS_MTLS_KEY,
    });

    // 1) 인가코드 → AccessToken
    const tokenRes = await fetch(
      "https://apps-in-toss-api.toss.im/api-partner/v1/apps-in-toss/user/oauth2/generate-token",
      {
        method: "POST",
        // @ts-ignore - Deno 전용 mTLS 옵션
        client,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          authorizationCode,
          referrer: referrer ?? "DEFAULT",
        }),
      }
    );
    const tokenJson = await tokenRes.json();
    if (tokenJson.resultType !== "SUCCESS") {
      console.error("토큰 발급 실패:", JSON.stringify(tokenJson));
      return json({ error: "토스 로그인 처리에 실패했어요. 다시 시도해주세요." }, 502);
    }
    const accessToken = tokenJson.success.accessToken as string;

    // 2) AccessToken → 사용자 정보(userKey)
    const meRes = await fetch(
      "https://apps-in-toss-api.toss.im/api-partner/v1/apps-in-toss/user/oauth2/login-me",
      {
        method: "GET",
        // @ts-ignore
        client,
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${accessToken}`,
        },
      }
    );
    const meJson = await meRes.json();
    if (meJson.resultType !== "SUCCESS") {
      console.error("사용자 정보 조회 실패:", JSON.stringify(meJson));
      return json({ error: "사용자 정보를 가져오는 데 실패했어요." }, 502);
    }

    const userKey = String(meJson.success.userKey);
    const tossUserId = `toss:${userKey}`;

    // 토큰을 먼저 만들어요. 서버 설정이 잘못됐으면 기록을 옮기기 전에 실패해야 해요.
    const sessionToken = await issueSession(tossUserId, Deno.env.get("SESSION_SECRET") ?? "");

    // 3) 이전 임시 익명 ID로 쌓인 기록이 있으면, 겹치지 않는 날짜만 새 ID로 옮겨줘요.
    //    다른 사람의 토스 계정 ID("toss:...")를 보내 기록을 가져가지 못하게 익명 ID만 허용해요.
    //    (실패해도 로그인 자체는 계속 진행 — 기록 이전은 부가 기능)
    if (isMigratableAnonId(prevAnonUserId)) {
      try {
        const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);
        const { data: existingRows } = await supabase
          .from("receipt_history")
          .select("date_key")
          .eq("anon_user_id", tossUserId);
        const existingDates = new Set((existingRows ?? []).map((r: { date_key: string }) => r.date_key));

        const { data: prevRows } = await supabase
          .from("receipt_history")
          .select("id, date_key")
          .eq("anon_user_id", prevAnonUserId);

        for (const row of prevRows ?? []) {
          if (existingDates.has(row.date_key)) continue;
          await supabase.from("receipt_history").update({ anon_user_id: tossUserId }).eq("id", row.id);
        }
      } catch (mergeErr) {
        console.error("기록 이전 중 오류(무시하고 계속):", mergeErr);
      }
    }

    return json({ userKey: tossUserId, sessionToken });
  } catch (error) {
    console.error("toss-login 오류:", error);
    return json({ error: "토스 로그인 처리 중 오류가 발생했어요." }, 500);
  }
});