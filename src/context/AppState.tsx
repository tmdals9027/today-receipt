import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Receipt } from '../types';
import { getReceiptHistory } from '../lib/getReceiptHistory';
import { getNickname, saveNickname } from '../lib/nickname';
import { getRedoUsedDate, markRedoUsedToday } from '../lib/redoLimit';
import { activeDateKey as todayDateKey } from '../lib/dateKey';

export type ReceiptTheme = 'mono' | 'pink' | 'mint' | 'lemon' | 'lavender';

/** 영수증 꾸미기 — 종이/프레임 스타일 */
export type FrameStyle = 'basic' | 'polaroid' | 'pin';
/** 영수증 꾸미기 — 패턴 배경 */
export type PatternStyle = 'none' | 'dot' | 'grid';
/** 영수증 꾸미기 — 프리셋 스티커 세트 */
export type StickerPack = 'none' | 'sparkle' | 'calm' | 'fire';

interface AppStateShape {
  receipt: Receipt | null;
  setReceipt: (r: Receipt | null) => void;
  watermarkRemoved: boolean;
  removeWatermark: () => void;
  theme: ReceiptTheme;
  setTheme: (t: ReceiptTheme) => void;
  /** 영수증 꾸미기 — 종이/프레임 스타일 (기본/폴라로이드/압정) */
  frameStyle: FrameStyle;
  setFrameStyle: (f: FrameStyle) => void;
  /** 영수증 꾸미기 — 패턴 배경 */
  patternStyle: PatternStyle;
  setPatternStyle: (p: PatternStyle) => void;
  /** 영수증 꾸미기 — 프리셋 스티커 세트 */
  stickerPack: StickerPack;
  setStickerPack: (s: StickerPack) => void;
  /** 영수증에 "OOO님의"로 표시할 닉네임. 아직 설정 안 했으면 빈 문자열이에요. */
  nickname: string;
  setNickname: (n: string) => void;
  history: Record<string, Receipt>;
  addToHistory: (r: Receipt) => void;
  /** 서버에서 지난 기록을 다 불러왔는지 여부. 로그인 게이트를 통과한 다음 "오늘 정산했는지"를
   * 판단해야 하는데, 이 값이 true가 되기 전에 판단하면 실제로는 정산을 이미 했는데도 순간적으로
   * 입력 화면이 깜빡 보일 수 있어서 App.tsx가 이 값으로 로딩 상태를 구분해요. */
  historyLoaded: boolean;
  /** 오늘 "광고 보고 다시 쓰기"를 아직 안 썼으면 true. 하루 1회 제한이에요. */
  canRedoToday: boolean;
  /** true면 오늘 이미 정산했어도 App.tsx의 "오늘 정산 게이트"를 다시 열어서 입력 화면을 보여줘요.
   * 새로 정산을 제출하면(setReceipt) 자동으로 다시 false가 돼요. */
  redoActive: boolean;
  /** 광고 시청 성공 후 호출 — 오늘의 다시 쓰기 횟수를 소진하고 입력 화면을 다시 열어요. */
  startRedo: () => void;
}

const AppStateContext = createContext<AppStateShape | null>(null);

export function AppStateProvider({ children }: { children: ReactNode }) {
  const [receipt, setReceiptState] = useState<Receipt | null>(null);
  const [watermarkRemoved, setWatermarkRemoved] = useState(false);
  const [theme, setTheme] = useState<ReceiptTheme>('mono');
  const [frameStyle, setFrameStyle] = useState<FrameStyle>('basic');
  const [patternStyle, setPatternStyle] = useState<PatternStyle>('none');
  const [stickerPack, setStickerPack] = useState<StickerPack>('none');
  const [nickname, setNicknameState] = useState<string>(() => getNickname());
  const [history, setHistory] = useState<Record<string, Receipt>>({});
  const [historyLoaded, setHistoryLoaded] = useState(false);
  const [redoUsedDate, setRedoUsedDate] = useState<string | null>(() => getRedoUsedDate());
  const [redoActive, setRedoActive] = useState(false);

  useEffect(() => {
    // 서버(Supabase)에 저장된 지난 영수증 기록을 이 기기의 임시 익명 ID 기준으로 불러와요.
    getReceiptHistory().then((serverHistory) => {
      setHistory((prev) => ({ ...serverHistory, ...prev }));
      // 오늘 날짜 기록이 서버에 이미 있으면(예: 오늘 정산해두고 앱을 새로고침한 경우) 화면에
      // 바로 띄울 수 있게 receipt에도 채워둬요. 이미 이번 세션에서 만든 receipt가 있으면 그걸
      // 우선해요(더 최신 데이터일 수 있으니까).
      const todayReceipt = serverHistory[todayDateKey()];
      if (todayReceipt) {
        setReceiptState((prev) => prev ?? todayReceipt);
      }
      setHistoryLoaded(true);
    });
  }, []);

  function setReceipt(r: Receipt | null) {
    setReceiptState(r);
    if (r) {
      setHistory((prev) => ({ ...prev, [r.dateKey]: r }));
      // 새로 정산을 제출했으니(=다시 쓰기로 열어둔 입력 화면이든, 원래 흐름이든) 게이트를
      // 다시 닫아요. 안 그러면 다시 쓰기로 연 입력 화면이 제출 후에도 계속 열려있게 돼요.
      setRedoActive(false);
    }
  }

  const value = useMemo(
    () => ({
      receipt,
      setReceipt,
      watermarkRemoved,
      removeWatermark: () => setWatermarkRemoved(true),
      theme,
      setTheme,
      frameStyle,
      setFrameStyle,
      patternStyle,
      setPatternStyle,
      stickerPack,
      setStickerPack,
      nickname,
      setNickname: (n: string) => {
        setNicknameState(n);
        saveNickname(n);
      },
      history,
      addToHistory: (r: Receipt) =>
        setHistory((prev) => ({ ...prev, [r.dateKey]: r })),
      historyLoaded,
      canRedoToday: redoUsedDate !== todayDateKey(),
      redoActive,
      startRedo: () => {
        const today = todayDateKey();
        markRedoUsedToday(today);
        setRedoUsedDate(today);
        setRedoActive(true);
      },
    }),
    [
      receipt,
      watermarkRemoved,
      theme,
      frameStyle,
      patternStyle,
      stickerPack,
      nickname,
      history,
      historyLoaded,
      redoUsedDate,
      redoActive,
    ]
  );

  return <AppStateContext.Provider value={value}>{children}</AppStateContext.Provider>;
}

export function useAppState() {
  const ctx = useContext(AppStateContext);
  if (!ctx) throw new Error('useAppState must be used within AppStateProvider');
  return ctx;
}