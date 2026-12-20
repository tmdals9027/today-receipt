import { Button, Top } from "@toss/tds-mobile";
import { useState } from "react";
import { loginWithToss } from "../lib/tossLogin";

// 앱을 켜면 무조건 제일 먼저 보여주는 로그인 전용 화면이에요 (App.tsx가 로그인 전이면
// 다른 화면은 아예 렌더링하지 않고 이 화면만 보여줘요 — 예전처럼 로그인 없이 둘러보는
// 모드는 없앴어요).
//
// 이 미니앱은 토스 안에서만 열 수 있어서, 여기 오는 사람은 이미 토스 계정이 있어요.
// 그래서 이 "로그인"은 새 계정을 만드는 게 아니라 "이 앱한테 내 기록을 이어서 보여줄 수
// 있게 한 번 연결하기" 정도의 가벼운 동의예요 — appLogin() 팝업 한 번이면 끝나요.
export default function LoginGatePage() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleStart() {
    if (loading) return;
    setLoading(true);
    setError(null);
    try {
      await loginWithToss();
      // 로그인 성공 후엔 새로고침해서 앱을 다시 시작해요. AppState가 새로 연결된 사용자
      // 식별자(userKey) 기준으로 지난 기록을 다시 불러오게 하려면 이 방법이 제일 확실해요
      // (캘린더 탭의 기존 로그인 버튼도 같은 방식을 써요).
      window.location.reload();
    } catch (err) {
      console.error("토스 로그인 실패:", err);
      setError(
        err instanceof Error ? err.message : "토스 로그인에 실패했어요. 잠시 후 다시 시도해주세요."
      );
      setLoading(false);
    }
  }

  return (
    <div className="app-shell">
      <div
        className="app-content"
        style={{
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          minHeight: "100vh",
          padding: "0 24px",
        }}
      >
        <Top
          title={<Top.TitleParagraph size={22}>오늘 하루, 정산해볼까요?</Top.TitleParagraph>}
          subtitleBottom={
            <Top.SubtitleParagraph size={15}>
              토스 계정으로 시작하면 오늘부터의 기록이 안전하게 쌓이고, 친구들이랑 랭킹방도
              같이 할 수 있어요.
            </Top.SubtitleParagraph>
          }
        />

        {error && (
          <div style={{ color: "#F04452", fontSize: 13, margin: "4px 0 12px" }}>{error}</div>
        )}

        <div style={{ marginTop: 24 }}>
          <Button color="dark" onClick={handleStart} loading={loading}>
            시작하기
          </Button>
        </div>
      </div>
    </div>
  );
}