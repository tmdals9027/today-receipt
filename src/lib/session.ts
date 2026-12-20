// src/lib/session.ts
//
// 토스 로그인에 성공하면 서버가 발급하는 로그인 토큰을 보관하고, 서버를 부를 때 헤더에 붙여요.
// 서버는 이 토큰으로 본인인지 확인해요 (supabase/functions/_shared/session.ts 참고).

const TOKEN_KEY = "today-receipt:session-token";
const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export function getSessionToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function saveSessionToken(token: string): void {
  localStorage.setItem(TOKEN_KEY, token);
}

function clearSessionToken(): void {
  try {
    localStorage.removeItem(TOKEN_KEY);
  } catch {
    // 지우지 못해도 앱이 멈추면 안 되니 조용히 무시해요.
  }
}

/** Edge Function을 로그인 토큰과 함께 호출해요. 토큰이 만료됐으면 로그인 화면으로 돌려보내요. */
export async function callFunction(name: string, body: unknown): Promise<Response> {
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
    throw new Error("VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY가 .env에 설정되어 있지 않아요.");
  }

  const token = getSessionToken();
  const res = await fetch(`${SUPABASE_URL}/functions/v1/${name}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
      apikey: SUPABASE_ANON_KEY,
      ...(token ? { "x-session-token": token } : {}),
    },
    body: JSON.stringify(body),
  });

  if (res.status === 401 && token) {
    clearSessionToken();
    window.location.reload();
  }
  return res;
}
