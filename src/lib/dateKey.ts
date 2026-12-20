// 기기의 "로컬" 날짜를 YYYY-MM-DD로 계산해요. new Date().toISOString()은 UTC 기준이라
// 한국 시간(UTC+9) 자정~오전 9시 사이엔 하루 전 날짜가 나오는 버그가 있었어요(2026-07-22,
// 실기기 테스트로 발견 — 새벽 0시대에 만든 영수증이 전날 날짜로 찍힘). 반드시 이 함수처럼
// getFullYear/getMonth/getDate(로컬 기준)로 계산해야 해요.
export function localDateKey(d: Date = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

// "하루 정산"의 하루는 자정이 아니라 이 시각에 넘어가요(2026-07-22 추가). 보통 하루 일과를
// 다 끝내고 자기 직전(새벽 1~2시)에 정산을 쓰는 경우가 많은데, 자정을 기준으로 딱 끊으면
// "방금 끝난 오늘" 얘기를 썼는데 벌써 "내일"로 찍히는 문제가 있었어요. 새벽 5시 이전에 쓴
// 건 전날(방금 끝난 하루)의 정산으로 쳐줘요. (달력의 "오늘" 칸 표시 자체는 실제 달력 날짜를
// 그대로 써요 — CalendarPage 참고. 이건 오직 "정산이 어느 날짜로 귀속되는지"에만 적용돼요.)
const DAY_CUTOFF_HOUR = 5;

export function activeDateKey(d: Date = new Date()): string {
  const shifted = new Date(d.getTime() - DAY_CUTOFF_HOUR * 60 * 60 * 1000);
  return localDateKey(shifted);
}