// src/lib/redoLimit.ts
//
// "광고 보고 다시 쓰기" 기능의 하루 1회 제한을 관리해요. 랭킹방 순위를 광고 반복 시청으로
// 무한정 다시 쓰기 하면서 어뷰징하는 걸 막기 위한 용도예요. 마지막으로 다시 쓰기를 쓴
// 날짜(dateKey)만 이 기기에 저장해두고, 오늘 날짜와 다르면 다시 사용할 수 있어요.

const STORAGE_KEY = "today-receipt:redo-used-date";

export function getRedoUsedDate(): string | null {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

export function markRedoUsedToday(dateKey: string): void {
  try {
    localStorage.setItem(STORAGE_KEY, dateKey);
  } catch {
    // 저장 실패해도 앱은 계속 동작해야 하니 조용히 무시해요.
  }
}