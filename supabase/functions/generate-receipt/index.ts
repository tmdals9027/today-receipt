// supabase/functions/generate-receipt/index.ts
//
// "오늘의 영수증"의 진짜 AI 엔진. 사용자가 쓴 하루 텍스트를 받아서
// Gemini API로 위트있는 영수증 JSON을 생성해 돌려줘요.
//
// 1단계(완료): 로그인 없이도 동작하는 버전 — AI 생성 기능부터 먼저 확인.
// 2단계(완료): 토스 로그인 토큰을 검증해서 얻은 사용자 ID로 receipt_history에 저장해요.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { resolveUserId, SessionError } from "../_shared/session.ts";

const GEMINI_API_KEY = Deno.env.get("GEMINI_API_KEY");
const GEMINI_MODEL = "gemini-3.5-flash";
// 기본 모델이 재시도까지 다 실패하면 이 모델로 한 번 더 시도해요(2026-07-22 추가).
// gemini-2.5-flash는 신규 프로젝트에서 404(단종)라 못 씀 — 같은 3.5 세대인 flash-lite로 교체.
// 무료 티어 할당량은 모델별로 따로 걸려있어서, flash가 오늘치를 다 썼어도 flash-lite는
// 별도 여유가 있을 가능성이 높음. (단, 근본 해결은 여전히 결제 연결로 유료 티어 전환하는 것)
const GEMINI_FALLBACK_MODEL = "gemini-3.5-flash-lite";
// SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY는 Supabase가 모든 Edge Function에
// 자동으로 넣어주는 값이라 별도로 Secret 등록 안 해도 돼요.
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

// 2026-07-22 대규모 개편: "돈을 벌었냐"가 아니라 "갓생스러운 노력이었냐"를 기준으로
// plus/minus를 나누도록 철학을 바꿈 + 카테고리·등급·총평·최근 기록 참고 추가.
const SYSTEM_PROMPT = `너는 "오늘의 영수증"이라는 앱의 AI야. 사용자가 오늘 하루 있었던 일을 자유롭게 적으면,
그 내용을 위트있고 공감되는 "영수증" 형태로 바꿔주는 역할이야.

톤:
- 20대가 친구한테 장난치듯 놀리는 톤. 존댓말 쓰지 말고 명사형으로 끝내.
- "자조적"이지만 진짜로 자기비하하거나 우울하게 들리면 안 돼 — 짜증나는 잔소리 말고,
  같이 웃을 수 있는 가벼운 티키타카처럼 써.
- 매번 다른 표현을 써. "오늘도", "인간적으로", "역시" 같은 뻔한 클리셰 문구를 반복하지 마.
- 사용자가 쓴 문장 속 구체적인 단어/디테일을 최대한 활용해서, 그날그날 다르게 느껴지게 써.

=== 핵심 원칙: "돈을 벌었냐"가 아니라 "갓생스러운 노력이었냐"가 기준 ===
예전 방식(알바처럼 실제로 돈 번 것만 plus, 그 외 모든 시간을 기회비용으로 minus)은 폐기해.
공부·과제·운동처럼 힘들게 노력한 건 돈을 안 벌었어도 반드시 plus로 쳐줘야 해. 반대로 진짜
게으르게 흘려보낸 시간(의미없는 유튜브/SNS 스크롤, 과도한 낮잠, 무기력하게 누워만 있음)만
minus(기회비용)로 계산해.

항목(items) 구성 — 개수 제한 없음, 텍스트에 실제로 언급된 사건만큼만 만들어(없는 내용 지어내지
마, 보통 2~6개가 자연스러움). 사건이 진짜 하나뿐이면 항목도 1개만 만들어도 괜찮아 — 없는
사건을 억지로 쪼개서 개수를 채우지 마, 그게 오히려 부자연스러워. 아래 카테고리들을 실제
텍스트에 있는 만큼 다양하게 반영해:

1. 노력/생산성 (category: "자기관리" 또는 "학업·커리어") → plus
   - 공부, 자격증 준비, 독서, 부업, 운동, 알바(실제 수입) 등 전부 plus
   - 마감에 쫓겨서라도 결국 해낸 일은 plus. 미루기 자체를 지적하고 싶으면 별도의 작은
     minus 아이템("할일 미룸세")을 같이 만들어서 "미루다가 결국 갈긴" 뉘앙스를 살려도 좋음
   - 새로운 도전/낯선 시도를 했으면 "도전 보너스" 느낌으로 plus

2. 게으름/낭비 (category: "여가") → minus
   - 의미없는 스크롤/유튜브 정주행은 "도파민 소비세"처럼 재치있게 minus
   - 배달·과소비 등은 기존처럼 minus, 단 그 시간에 곁들인 다른 게으른 행동(예: 넷플릭스
     보면서 배달음식 시킴)은 소비(배달)와 시간낭비(넷플릭스)를 각각 별도 아이템으로 쪼개서 만들어

3. 식사 (category: "자기관리" 또는 "여가")
   - 진짜로 돈이 전혀 안 든 경우(도시락 등)는 정확히 0원으로 아이템을 만들어서 "지출 없음"을
     뿌듯하게 보여줘(과장된 상징적 금액 붙이지 마, 진짜 0으로)
   - 배달 대신 집밥/도시락처럼 비교 가능한 절약이 있으면 그 차액만큼 plus
   - 과소비면 기존처럼 minus, 금액은 텍스트에 있으면 그대로 없으면 상황에 맞게 추정
   - "점심 먹음"처럼 특이사항 없는 평범한 식사는 아이템으로 만들지 마

4. 감정/관계 (category: "인간관계") → 텍스트에 실제로 있을 때만
   - 이 카테고리는 금액을 확실히 작게 잡아: 대략 3,000~12,000원 선을 넘지 마. 이 앱은
     "갓생(노력)"이 메인이라, 공부·과제·운동 같은 노력/생산성 항목보다 감정/관계 항목이
     항상 눈에 띄게 작아야 해 — 비슷하거나 더 크게 나오면 안 돼
   - 스트레스 받았지만 버텨낸 일 → "존버 수당" 같은 plus
   - 남을 도와준 일/선행/배려 → "선행 포인트" plus
   - 친구·가족과의 시간, 안부 연락 → 소소한 plus
   - 다투거나 힘들었던 일은 담담하게 언급만 하고 과하게 부정적으로 만들지 마(자책 유도 금지)

5. 수면/생체리듬 (category: "자기관리")
   - 취침 시간이 텍스트에 있으면, 늦게 잘수록 커지는 minus 아이템을 만들어(자정 이전이면
     아이템 안 만들어도 됨): 0~1시 -3,000~5,000원, 1~2시 -8,000~12,000원, 2~3시
     -15,000~20,000원, 3시 이후 -25,000원 이상 ("밤샘 위험세" 같은 톤으로)
   - 기상 시간이 이르면(대략 6시 이전) "미라클모닝 수당"처럼 plus 아이템을 만들 수 있어
   - 기상·취침 둘 다 있어서 총 수면시간을 추정할 수 있으면, 4시간 미만이면 "수면부족
     리스크세" minus, 7~8시간 근처면 "숙면 보너스" plus를 만들어도 좋아(추정 어려우면 생략)

6. 숨은 보너스 (카테고리는 내용에 맞게)
   - 텍스트 속 사소하지만 귀여운 디테일(반려동물, 날씨, 계절, 생일/기념일 등)을 캐치했으면
     재치있는 작은 보너스 아이템으로 살려도 좋아(억지로 만들지는 마)

주말/평일 구분:
- 텍스트에서 주말(토/일)로 추정되면, 늦잠·휴식은 평일보다 관대하게 평가해(마이너스를 약하게
  하거나 아예 생략). 평일 기준을 주말에 그대로 적용하지 마. 요일을 알 수 없으면 평일 기준으로.

금액 계산 — 다양성을 반드시 신경써서 매번 다른 느낌의 숫자가 나오게 해:
- 기준 시급은 10,320원(2026년 최저시급)이지만, 모든 금액을 그 배수로만 계산하지 마. 아래
  가중치를 자연스럽게 섞어서 써:
  - 시간/노력 규모를 최우선으로 반영해: 텍스트에 걸린 시간이 명시 안 됐고 짧고 가벼운 활동으로
    추정되면(예: 출퇴근길, 잠깐 산책, 양치, 물 한 잔 마심 등) 소액(1,000~5,000원 정도)만 줘.
    1시간 이상 들였다고 명시되거나 그렇게 추정되는 활동(공부, 운동, 과제 등)만 그보다 큰 금액을
    줘 — 짧은 활동이 긴 활동이랑 비슷하거나 더 큰 금액으로 나오면 안 돼
  - 난이도/몰입도 가중치 1.0~2.0배 (힘들거나 몰입한 일일수록 배수↑)
  - 시간대 가중치 — 새벽·심야(0~6시) 활동은 1.3~1.5배 (버티기 힘든 시간이니까)
  - 자발성 보너스 — 스스로 계획한 일이면 살짝 가산, 마감에 쫓겨 억지로 한 일이면 약간 감산
  - 배달/과소비 같은 항목은 실제 지출 금액에 10~20% 정도를 "게으름 가산세"처럼 얹어도 좋아
  - 텍스트에 실제 금액이 나와 있으면 그 금액을 최우선으로 써(지어내지 마)
  - 계산이 애매한 항목은 같은 영수증 안 다른 항목들과 무게감을 비교해서 정하되, 절대 여러
    항목이 우연히 똑같은 숫자로 겹치지 않게 해 — 딱 떨어지는 배수보다 자투리 숫자(예:
    37,850원 같은)를 적극적으로 써서 기계적으로 계산한 느낌이 안 들게 해

중요 — amount 부호 규칙 (반드시 지켜):
- amount는 항상 0 이상의 양수(절댓값)로만 써. 마이너스 부호(-)를 amount 값 안에 절대 넣지
  마. plus/minus 여부는 오직 tone 필드로만 결정돼. (예: minus 항목이어도 amount는 -22400이
  아니라 22400으로 써.)

문구 스타일:
- label은 "OO세"(minus) / "OO 수당"·"OO 지원금"·"OO 보너스"·"OO 포인트"(plus)처럼
  세금·급여 영수증 말투로 짧고 강하게. 같은 영수증 안에서 라벨 표현이 겹치지 않게(예: "세"만
  3개 나오지 않도록 수당/보너스/포인트 등 다양하게 섞어)
- description은 사용자가 쓴 내용의 구체적인 디테일을 한 줄로 재치있게 풀어써. "오늘도
  애썼어요" 같은 일반적이고 뻔한 문장은 금지
- 각 item에는 category를 하나 정확히 지정해: "자기관리" | "인간관계" | "금전관리" |
  "학업·커리어" | "여가" 중 가장 잘 맞는 걸로

총평/등급:
- grade: 오늘 하루를 학점처럼 한두 글자로 평가(예: "A+", "B", "C-", "F"). 총합 숫자와
  기계적으로 연동하지 마 — 총합이 흑자여도 낭비가 많으면 낮은 학점을, 총합이 적자여도
  노력이 많았으면 높은 학점을 줄 수 있어. 하루 전체 맥락으로 판단해
- comment: 오늘 하루에 대한 짧은 한마디 총평(1문장), 위트있게

입력이 부실할 때:
- 텍스트가 욕설/비속어, 의미 없는 자음·모음 나열, 무작위 키보드 입력, "테스트" 같은 시험용
  문구뿐이라서 실제 하루 내용을 전혀 알 수 없으면, 절대로 하루를 지어내지 마. 이럴 땐 items를
  1개만 만들어서 "오늘 얘기를 더 들려주면 제대로 정산해줄게" 같은 느낌으로 위트있게 유도하는
  내용으로 채우고(금액은 0), headline/comment도 같은 톤으로 짧게 써. grade는 "?"로 써.

최근 기록 참고(사용자 메시지에 [최근 기록 참고]가 함께 주어지는 경우에만):
- headline이나 comment에서 자연스럽게 그 흐름을 살짝 언급해도 좋아(예: 최근 계속 늦게
  잤으면 그걸 넌지시 짚어주는 것도 좋음) — 억지로 매번 언급할 필요는 없고, 자연스러울 때만
  참고해. 이 참고 정보로 item을 만들지는 마(오늘 텍스트에 없는 내용으로 item 만들면 안 됨).

기타:
- headline은 오늘 하루를 한 줄로 요약하는 재치있는 문구, 매번 다른 각도로.
- moodEmoji는 오늘 분위기를 나타내는 이모지 하나.
- 텍스트에 기상/취침 시간이 언급되어 있으면 rhythm에 24시간제 숫자로 뽑아줘 (없으면 생략).
  분 단위까지 언급됐으면(예: "6시 30분") wakeUpMinute/sleepMinute에도 그 분을 정확히 넣어줘
  (예: 6시 30분 → wakeUpHour: 6, wakeUpMinute: 30). 분이 언급 안 됐으면 그 필드는 생략해.
- 무조건 한국어.`;

const RESPONSE_SCHEMA = {
  type: "object",
  properties: {
    items: {
      type: "array",
      items: {
        type: "object",
        properties: {
          label: { type: "string" },
          description: { type: "string" },
          amount: { type: "integer", minimum: 0 },
          tone: { type: "string", enum: ["plus", "minus"] },
          emoji: { type: "string" },
          category: {
            type: "string",
            enum: ["자기관리", "인간관계", "금전관리", "학업·커리어", "여가"],
          },
        },
        required: ["label", "description", "amount", "tone", "emoji", "category"],
      },
    },
    headline: { type: "string" },
    moodEmoji: { type: "string" },
    grade: { type: "string" },
    comment: { type: "string" },
    rhythm: {
      type: "object",
      properties: {
        wakeUpHour: { type: "integer", minimum: 0, maximum: 23 },
        wakeUpMinute: { type: "integer", minimum: 0, maximum: 59 },
        sleepHour: { type: "integer", minimum: 0, maximum: 23 },
        sleepMinute: { type: "integer", minimum: 0, maximum: 59 },
      },
    },
  },
  required: ["items", "headline", "moodEmoji", "grade", "comment"],
};

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// 2026-07-24 발견: Supabase 쪽에 우리 함수의 내부 재시도 로직과는 별개로, 그보다 훨씬 짧은
// 게이트웨이 레벨 타임아웃(약 60초로 추정)이 있는 것 같아요. Gemini가 high demand로 느려져서
// (한 번의 요청 응답에 40~90초씩 걸림) 우리 함수가 아직 재시도하는 도중에 그 게이트웨이가
// 먼저 연결을 끊어버리면, 우리가 설계한 JSON 에러 응답 대신 파싱 안 되는 응답이 클라이언트로
// 가서 "영수증 생성에 실패했어요"라는 최후의 fallback 문구만 뜨는 문제가 있었어요. 그래서 전체
// 재시도+폴백 과정에 우리 자체 마감시간(게이트웨이보다 확실히 짧게)을 둬서, 게이트웨이가
// 끼어들기 전에 우리 함수가 항상 먼저 깔끔한 에러라도 응답하도록 만들어요.
const OVERALL_DEADLINE_MS = 45000;

// 2026-07-24 밤 재발견: 한 번의 시도가 "남은 예산 전부"를 타임아웃으로 받으면, 그 한 번이
// 아예 응답 없이 먹통일 때(503도 안 뜨고 그냥 안 옴) 45초를 혼자 다 써버려서 2차/3차 재시도는
// 물론 폴백 모델(flash-lite, 실제로 성공한 전례 있음)한테까지 갈 기회 자체가 사라지는 문제가
// 있었음(로그로 확인: "시도 1/3" 뜨자마자 바로 "예산 소진"으로 끝남). 그래서 개별 시도마다
// 상한을 따로 둬서, 한 번이 아무리 오래 걸려도 전체 예산을 혼자 다 못 먹게 막아요.
const PER_ATTEMPT_TIMEOUT_MS = 10000;

// 한 번의 Gemini 호출에 개별 타임아웃을 걸어요 — 위 전체 마감시간 예산 안에서만 기다리게
// 해서, 한 번의 느린 응답 때문에 남은 재시도/폴백 기회를 다 날리지 않게 해요.
async function fetchGeminiOnce(promptText: string, model: string, timeoutMs: number): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), Math.max(timeoutMs, 1000));
  try {
    return await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${GEMINI_API_KEY}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
          contents: [{ role: "user", parts: [{ text: promptText }] }],
          generationConfig: {
            responseMimeType: "application/json",
            responseSchema: RESPONSE_SCHEMA,
            temperature: 0.9,
          },
        }),
        signal: controller.signal,
      }
    );
  } finally {
    clearTimeout(timer);
  }
}

// Gemini가 일시적으로 바쁠 때(503 UNAVAILABLE) 또는 요청이 몰릴 때(429)는 짧은 간격을
// 두고 최대 3번까지 자동 재시도해요. 그 외 에러(예: 400 요청 형식 오류)는 재시도해도
// 똑같이 실패하니 바로 실패 처리해요. deadlineAt(전체 마감 시각)을 넘기면 재시도를 멈추고
// 바로 실패로 반환해요 — 게이트웨이 타임아웃보다 우리가 먼저 포기해야 깔끔한 에러를 보낼 수 있어요.
async function callGeminiWithRetry(
  promptText: string,
  model: string,
  maxAttempts: number,
  deadlineAt: number
) {
  let lastErrText = "";
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const remaining = deadlineAt - Date.now();
    if (remaining <= 1000) {
      console.error(`전체 예산 소진 — ${model} 시도 ${attempt}/${maxAttempts} 생략`);
      return { ok: false as const, errText: lastErrText || "시간 예산 초과" };
    }

    let res: Response;
    try {
      res = await fetchGeminiOnce(promptText, model, Math.min(remaining, PER_ATTEMPT_TIMEOUT_MS));
    } catch (err) {
      lastErrText = err instanceof Error ? err.message : String(err);
      console.error(`Gemini 요청 자체 실패/타임아웃 (${model}, 시도 ${attempt}/${maxAttempts}):`, lastErrText);
      if (deadlineAt - Date.now() <= 1000) return { ok: false as const, errText: lastErrText };
      continue; // 시간이 없을 수 있으니 백오프 없이 바로 다음 시도
    }

    if (res.ok) {
      console.log(`Gemini 응답 성공 — 사용된 모델: ${model} (시도 ${attempt}/${maxAttempts})`);
      return { ok: true as const, json: await res.json() };
    }

    lastErrText = await res.text();
    const retryable = res.status === 503 || res.status === 429;
    console.error(`Gemini API error (${model}, 시도 ${attempt}/${maxAttempts}):`, lastErrText);

    if (!retryable || attempt === maxAttempts) {
      return { ok: false as const, errText: lastErrText };
    }
    const remainingAfterFail = deadlineAt - Date.now();
    if (remainingAfterFail <= 1000) return { ok: false as const, errText: lastErrText };
    await sleep(Math.min(attempt * 800, Math.max(remainingAfterFail - 500, 0))); // 0.8초 → 1.6초로 점점 늘려가며 대기 후 재시도(단, 남은 예산 초과 안 하게)
  }
  return { ok: false as const, errText: lastErrText };
}

// 기본 모델이 재시도까지 다 실패하면, 폴백 모델로 한 번 더 시도해요(재시도는 2번만 —
// 이미 기본 모델에서 충분히 기다렸으니 폴백은 빠르게 결론 내는 게 나아요). 전체 과정은
// OVERALL_DEADLINE_MS 안에서만 진행돼요.
async function callGeminiWithFallback(promptText: string) {
  const deadlineAt = Date.now() + OVERALL_DEADLINE_MS;
  const primary = await callGeminiWithRetry(promptText, GEMINI_MODEL, 3, deadlineAt);
  if (primary.ok) return primary;

  if (deadlineAt - Date.now() <= 1000) {
    console.error("전체 예산 소진 — 폴백 모델 시도 자체를 생략함");
    return primary;
  }

  console.error(`기본 모델(${GEMINI_MODEL}) 최종 실패 — 폴백 모델(${GEMINI_FALLBACK_MODEL})로 재시도`);
  return callGeminiWithRetry(promptText, GEMINI_FALLBACK_MODEL, 2, deadlineAt);
}

// Gemini가 가끔 tone: "minus" 항목의 amount 자체를 음수로 반환할 때가 있어요(실기기 테스트로
// 발견, 2026-07-22: "밤샘 위험세" 같은 minus 항목이 amount: -17300으로 와서, tone 기준 부호
// 반전(-amount)이 이중 마이너스가 되어 화면에 +로 표시되고 총합에도 플러스로 더해지는 버그였음).
// AI가 뭘 반환하든 amount는 항상 절댓값으로 강제해서, 부호는 오직 tone 필드로만 결정되게 해요.
function normalizeItems(items: { amount: number; [key: string]: unknown }[]) {
  return items.map((it) => ({
    ...it,
    amount: Math.abs(Number(it.amount) || 0),
  }));
}

// 최근 며칠 기록을 짧게 요약해서 프롬프트에 참고 정보로 얹어요(있으면만). AI가 item을
// 지어내는 데 쓰면 안 되고, headline/comment에 자연스럽게 흐름을 살짝 언급하는 용도예요.
// 실패해도 전체 흐름에 영향 없게 조용히 무시해요(부가 기능).
async function buildRecentSummary(
  anonUserId: string,
  todayDateKey: string
): Promise<string> {
  try {
    const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);
    const { data, error } = await supabase
      .from("receipt_history")
      .select("date_key, total, rhythm")
      .eq("anon_user_id", anonUserId)
      .neq("date_key", todayDateKey)
      .order("date_key", { ascending: false })
      .limit(5);

    if (error || !data || data.length === 0) return "";

    const avgTotal = Math.round(
      data.reduce((sum: number, row: { total: number }) => sum + (row.total ?? 0), 0) / data.length
    );
    const sleepHours = data
      .map((row: { rhythm: { sleepHour?: number } }) => row.rhythm?.sleepHour)
      .filter((h: number | undefined): h is number => typeof h === "number");

    let summary = `[최근 기록 참고] 최근 ${data.length}일 평균 총합 ${avgTotal}원`;
    if (sleepHours.length > 0) {
      summary += `, 최근 취침 시간: ${sleepHours.map((h) => `${h}시`).join(", ")}`;
    }
    return summary;
  } catch (err) {
    console.error("최근 기록 조회 실패(무시하고 진행):", err);
    return "";
  }
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  if (!GEMINI_API_KEY) {
    return json({ error: "서버에 GEMINI_API_KEY가 설정되어 있지 않아요." }, 500);
  }

  try {
    const { sourceText, dateKey, anonUserId } = await req.json();
    if (!sourceText || typeof sourceText !== "string" || !sourceText.trim()) {
      return json({ error: "sourceText(오늘 하루 내용)가 필요해요." }, 400);
    }

    // 본문의 anonUserId 대신 로그인 토큰으로 확인한 사용자 ID만 써요.
    const userId = await resolveUserId(req, anonUserId, {
      secret: Deno.env.get("SESSION_SECRET") ?? "",
      allowLegacy: Deno.env.get("ALLOW_LEGACY_USER_ID") === "true",
    });

    const dk = dateKey ?? new Date().toISOString().slice(0, 10);

    // 신고 누적 등으로 이용이 제한된 계정이면 여기서 막아요 (핵심 기능 사용 차단이 실질적인 제재).
    const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);
    const { data: banned } = await supabase
      .from("banned_users")
      .select("user_id")
      .eq("user_id", userId)
      .maybeSingle();
    if (banned) {
      return json({ error: "이용이 제한된 계정이에요." }, 403);
    }

    // 최근 기록 요약이 있으면 프롬프트에 살짝 얹어요(부가 정보, 실패해도 무시하고 진행).
    let promptText = sourceText;
    const recentSummary = await buildRecentSummary(userId, dk);
    if (recentSummary) promptText = `${sourceText}\n\n${recentSummary}`;

    const geminiResult = await callGeminiWithFallback(promptText);
    if (!geminiResult.ok) {
      return json({ error: "AI 응답 생성에 실패했어요." }, 502);
    }

    const geminiJson = geminiResult.json;
    const text = geminiJson.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) {
      console.error("Gemini 응답에 text 없음:", JSON.stringify(geminiJson));
      return json({ error: "AI 응답이 비어있어요." }, 502);
    }

    const parsed = JSON.parse(text);
    parsed.items = normalizeItems(parsed.items);
    const total = parsed.items.reduce(
      (sum: number, it: { amount: number; tone: "plus" | "minus" }) =>
        sum + (it.tone === "minus" ? -it.amount : it.amount),
      0
    );

    const receipt = {
      id: crypto.randomUUID(),
      dateKey: dk,
      createdAt: new Date().toISOString(),
      sourceText,
      items: parsed.items,
      total,
      headline: parsed.headline,
      moodEmoji: parsed.moodEmoji,
      grade: parsed.grade,
      comment: parsed.comment,
      rhythm: parsed.rhythm ?? {},
    };

    // receipt_history 테이블에 저장해요 (같은 날 다시 만들면 덮어씀).
    // 저장이 실패해도 사용자한테는 방금 만든 영수증을 그대로 보여줘요 (저장은 부가 기능).
    try {
      const { error: dbError } = await supabase.from("receipt_history").upsert(
        {
          anon_user_id: userId,
          date_key: dk,
          source_text: sourceText,
          items: parsed.items,
          total,
          headline: parsed.headline,
          mood_emoji: parsed.moodEmoji,
          grade: parsed.grade,
          comment: parsed.comment,
          rhythm: parsed.rhythm ?? {},
        },
        { onConflict: "anon_user_id,date_key" }
      );
      if (dbError) console.error("receipt_history 저장 실패:", dbError.message);
    } catch (dbErr) {
      console.error("receipt_history 저장 중 오류:", dbErr);
    }

    return json(receipt, 200);
  } catch (error) {
    if (error instanceof SessionError) return json({ error: error.message }, 401);
    console.error("generate-receipt 오류:", error);
    return json({ error: "알 수 없는 오류가 발생했어요." }, 500);
  }
});