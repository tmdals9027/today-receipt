export type ItemTone = 'plus' | 'minus';

export type ItemCategory = '자기관리' | '인간관계' | '금전관리' | '학업·커리어' | '여가';

export interface ReceiptItem {
  label: string;
  description: string; // "킹받는 설명" — 짧은 코멘트
  amount: number; // positive number; sign decided by tone
  tone: ItemTone;
  emoji: string;
  category?: ItemCategory;
}

export interface DailyRhythm {
  wakeUpHour?: number; // 0-23
  wakeUpMinute?: number; // 0-59, 텍스트에 분 단위까지 언급됐을 때만
  sleepHour?: number; // 0-23
  sleepMinute?: number; // 0-59, 텍스트에 분 단위까지 언급됐을 때만
}

export interface Receipt {
  id: string;
  dateKey: string; // YYYY-MM-DD
  createdAt: string;
  sourceText: string;
  items: ReceiptItem[];
  total: number;
  headline: string;
  moodEmoji: string;
  /** 오늘 하루 학점(예: "A+", "C-"). 총합 숫자와 기계적으로 연동되지 않는, AI의 맥락적 평가예요. */
  grade?: string;
  /** 오늘 하루에 대한 짧은 한마디 총평. */
  comment?: string;
  rhythm: DailyRhythm;
}

export interface Friend {
  id: string;
  name: string;
  emoji: string;
  total: number;
  isMe?: boolean;
  items?: ReceiptItem[];
}