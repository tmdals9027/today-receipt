// 서버 시계는 UTC라서 그대로 쓰면 앱이 저장한 날짜와 어긋나요.
// 앱의 activeDateKey(src/lib/dateKey.ts)처럼 한국 시간 새벽 5시에 날짜가 넘어가게 계산해요.
const KST_OFFSET_HOURS = 9;
const DAY_CUTOFF_HOUR = 5;

export function koreaActiveDateKey(now = Date.now()): string {
  const shifted = now + (KST_OFFSET_HOURS - DAY_CUTOFF_HOUR) * 60 * 60 * 1000;
  return new Date(shifted).toISOString().slice(0, 10);
}
