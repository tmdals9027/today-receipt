import { useState } from "react";
import "./App.css";
import BottomNav from "./components/BottomNav";
import type { PageKey } from "./components/BottomNav";
import HomePage from "./pages/HomePage";
import ReceiptPage from "./pages/ReceiptPage";
import RankingRoomPage from "./pages/RankingRoomPage";
import CalendarPage from "./pages/CalendarPage";
import LoginGatePage from "./pages/LoginGatePage";
import { AppStateProvider, useAppState } from "./context/AppState";
import { isLoggedInWithToss } from "./lib/anonymousUser";
import { activeDateKey as todayDateKey } from "./lib/dateKey";

// 앱 전체 흐름(매일 반복):
//  1) 로그인 전이면 → 로그인 화면만 보여줌 (탭바도 없음, 다른 화면 진입 자체가 불가능)
//  2) 로그인은 했는데 오늘 정산을 아직 안 했으면 → 입력 화면만 보여줌 (탭바 없음)
//  3) 오늘 정산을 끝냈으면 → 영수증 / 찐친방 / 캘린더 탭바가 나타나고 자유롭게 이동 가능
// "홈" 탭이 따로 없는 이유: 2번 단계의 입력 화면 자체가 예전 "홈"의 역할을 대신해요.
function AppShell() {
  const [page, setPage] = useState<PageKey>("receipt");
  const { receipt, history, historyLoaded, redoActive } = useAppState();

  // ── 1) 로그인 게이트 ──────────────────────────────────
  if (!isLoggedInWithToss()) {
    return <LoginGatePage />;
  }

  // 로그인은 했지만 서버에서 지난 기록(오늘 정산 여부 판단에 필요)을 아직 못 받아왔으면
  // 짧게 로딩만 보여줘요. 이게 없으면 이미 오늘 정산한 사람한테도 입력 화면이 순간
  // 깜빡였다가 사라지는 게 보일 수 있어요.
  if (!historyLoaded) {
    return (
      <div className="app-shell">
        <div className="app-content" style={{ padding: 24 }}>
          불러오는 중...
        </div>
      </div>
    );
  }

  // redoActive가 true면 "광고 보고 다시 쓰기"로 게이트를 일부러 다시 연 상태라서, 오늘 이미
  // 정산을 끝냈어도(history/receipt에 오늘 기록이 있어도) 입력 화면을 다시 보여줘야 해요.
  const doneToday = !redoActive && (!!history[todayDateKey()] || receipt?.dateKey === todayDateKey());

  // ── 2) 오늘 정산 게이트 (매일 반복) ──────────────────────
  if (!doneToday) {
    return (
      <div className="app-shell">
        <div className="app-content">
          <HomePage onDone={() => setPage("receipt")} />
        </div>
      </div>
    );
  }

  // ── 3) 오늘 정산 완료 → 탭 자유 이용 ──────────────────────
  return (
    <div className="app-shell">
      <div className="app-content">
        {page === "receipt" && (
          <ReceiptPage onGoHome={() => window.location.reload()} onGoRoom={() => setPage("room")} />
        )}
        {page === "room" && (
          <RankingRoomPage
            onGoReceipt={() => setPage("receipt")}
            onGoHome={() => setPage("receipt")}
          />
        )}
        {page === "calendar" && <CalendarPage />}
      </div>
      <BottomNav active={page} onChange={setPage} />
    </div>
  );
}

export default function App() {
  return (
    <AppStateProvider>
      <AppShell />
    </AppStateProvider>
  );
}