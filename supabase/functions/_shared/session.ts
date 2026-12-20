// supabase/functions/_shared/session.ts
//
// 로그인한 사용자가 "본인"인지 서버가 확인하는 공통 코드예요.
// toss-login이 로그인 성공 때 서명된 토큰을 발급하고, 나머지 함수는 요청 헤더의 토큰을
// 검증해서 사용자 ID를 얻어요. 요청 본문의 userId는 누구나 바꿔 보낼 수 있어서 믿지 않아요.
//
// 필요한 Secret
//   SESSION_SECRET         32자 이상의 랜덤 문자열 (절대 앱 코드나 Git에 넣지 않기)
//   ALLOW_LEGACY_USER_ID   "true"면 토큰이 없는 옛 앱 버전을 임시로 허용. 전환이 끝나면 삭제.

export const SESSION_HEADER = "x-session-token";
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 30; // 30일
const MIN_SECRET_LENGTH = 32;

export class SessionError extends Error {}

const encoder = new TextEncoder();

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(text: string): Uint8Array<ArrayBuffer> {
  const binary = atob(text.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(binary, (c) => c.charCodeAt(0));
}

function importKey(secret: string): Promise<CryptoKey> {
  // 비밀키가 없거나 짧으면 토큰을 위조할 수 있으니, 통과시키지 않고 바로 실패해요.
  if (!secret || secret.length < MIN_SECRET_LENGTH) {
    throw new Error("SESSION_SECRET이 없거나 너무 짧아요.");
  }
  return crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"]
  );
}

const nowSeconds = () => Math.floor(Date.now() / 1000);

/** toss-login에서 토스 서버로 사용자를 확인한 "다음에만" 호출해요. */
export async function issueSession(
  userId: string,
  secret: string,
  now = nowSeconds()
): Promise<string> {
  const key = await importKey(secret);
  const payload = toBase64Url(
    encoder.encode(JSON.stringify({ sub: userId, exp: now + SESSION_TTL_SECONDS }))
  );
  const signature = await crypto.subtle.sign("HMAC", key, encoder.encode(payload));
  return `${payload}.${toBase64Url(new Uint8Array(signature))}`;
}

/** 서명과 만료를 확인하고 사용자 ID를 돌려줘요. 문제가 있으면 SessionError를 던져요. */
export async function verifySession(
  token: string,
  secret: string,
  now = nowSeconds()
): Promise<string> {
  const key = await importKey(secret);
  const invalid = () => new SessionError("로그인이 필요해요.");

  const parts = token.split(".");
  if (parts.length !== 2) throw invalid();

  let claims: { sub?: unknown; exp?: unknown };
  try {
    const ok = await crypto.subtle.verify(
      "HMAC",
      key,
      fromBase64Url(parts[1]),
      encoder.encode(parts[0])
    );
    if (!ok) throw invalid();
    claims = JSON.parse(new TextDecoder().decode(fromBase64Url(parts[0])));
  } catch {
    throw invalid();
  }

  if (typeof claims.sub !== "string" || !claims.sub) throw invalid();
  if (typeof claims.exp !== "number" || claims.exp <= now) throw invalid();
  return claims.sub;
}

/**
 * 요청을 보낸 사용자의 ID를 돌려줘요.
 * - 토큰이 있으면 토큰만 믿어요. 틀린 토큰이면 legacy 허용 중이어도 거절해요.
 * - 토큰이 없으면 거절해요. 전환 기간(allowLegacy)에만 본문의 ID를 임시로 받아줘요.
 */
export async function resolveUserId(
  req: Request,
  legacyUserId: unknown,
  options: { secret: string; allowLegacy: boolean }
): Promise<string> {
  const token = req.headers.get(SESSION_HEADER);
  if (token) return await verifySession(token, options.secret);
  if (options.allowLegacy && typeof legacyUserId === "string" && legacyUserId) {
    return legacyUserId;
  }
  throw new SessionError("로그인이 필요해요.");
}

/**
 * toss-login이 예전 익명 기록을 새 계정으로 옮겨도 되는 ID인지 확인해요.
 * "toss:"로 시작하는 ID는 이미 다른 사람의 계정일 수 있으니 절대 옮기면 안 돼요.
 */
export function isMigratableAnonId(id: unknown): id is string {
  return (
    typeof id === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)
  );
}
