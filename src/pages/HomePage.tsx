import { Button, Top } from "@toss/tds-mobile";
import { useState } from "react";
import { generateReceiptRemote } from "../lib/generateReceiptRemote";
import { useAppState } from "../context/AppState";

const PLACEHOLDER =
  "오늘 7시에 눈뜨자마자 헬스장 가서 1시간 웨이트하고, 학교 가서 오전 수업 듣고 점심은 도시락 싸가서 든든하게 먹었어. 오후엔 팀플 과제 때문에 도서관에서 3시간 넘게 자료조사하고 발표자료 만들었고, 그러고 나서 편의점 알바 4시간 뛰었어. 알바 끝나고 배고파서 배달로 마라탕 시켜먹으면서 넷플릭스 신작 2시간 정주행했고, 자기 전엔 친구랑 전화로 한 시간 정도 수다 떨면서 스트레스 풀었어. 결국 다이어리 쓰다가 새벽 1시 반쯤에 잠들었다.";

// "ㅗ" 한 글자, 자음/모음 나열, 빈 공백 같은 성의 없는(또는 의미 없는) 입력으로 AI 호출하는
// 걸 막는 최소 글자 수예요(2026-07-24 추가). 이 밑으로는 API를 아예 안 부르고 바로 안내해요.
const MIN_LENGTH = 15;

// 입력한 텍스트에 활동이 대략 몇 개나 들어있는지 감지해요(2026-07-24 추가). 정교한 분석이
// 아니라 "그리고/하고 나서/쉼표/마침표" 같은 구분자로 문장을 쪼개서 대략적인 개수만 세는
// 거예요 — 완벽하진 않지만, "활동이 1개뿐인 것 같으니 더 써달라"고 부드럽게 유도하는 용도로는
// 충분해요. 실제로 몇 개 항목을 만들지는 AI가 알아서 판단하고(제출을 막지 않음), 이건 어디까지나
// 입력 화면에서의 힌트 문구용이에요.
function countActivitySegments(text: string): number {
  const normalized = text.replace(/[!?]/g, ".");
  const segments = normalized
    .split(/[.,]|그리고|그러고|하고 나서|한 다음|이후에|그 다음에/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 4);
  return segments.length;
}

interface HomePageProps {
  onDone: () => void;
}

export default function HomePage({ onDone }: HomePageProps) {
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const { setReceipt } = useAppState();

  const trimmedText = text.trim();
  const showActivityNudge = trimmedText.length > 0 && countActivitySegments(trimmedText) < 2;

  async function handleSubmit() {
    const trimmed = text.trim();
    if (!trimmed || loading) return;
    if (trimmed.length < MIN_LENGTH) {
      setErrorMsg(`조금만 더 자세히 적어주세요! (최소 ${MIN_LENGTH}자)`);
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    try {
      // Supabase Edge Function(generate-receipt) → Gemini API로 실제 AI 영수증을 생성해요.
      const receipt = await generateReceiptRemote(text);
      setReceipt(receipt);
      onDone();
    } catch (error) {
      console.error("영수증 생성 실패:", error);
      setErrorMsg(
        error instanceof Error
          ? error.message
          : "영수증을 만드는 데 실패했어요. 잠시 후 다시 시도해주세요."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="screen">
      <Top
        title={<Top.TitleParagraph size={22}>오늘 하루, 어떠셨나요?</Top.TitleParagraph>}
        subtitleBottom={
          <Top.SubtitleParagraph size={15}>
            카톡 보내듯 편하게 적어주세요. AI가 알아서 힙한 영수증으로 바꿔드려요.
          </Top.SubtitleParagraph>
        }
      />

      <div className="push-card">
        <div className="push-card-icon">🌙</div>
        <div>
          <div className="push-card-title">오늘의 영수증</div>
          <div className="push-card-body">오늘 하루도 낭비하셨나요? 정산할 시간입니다</div>
        </div>
      </div>

      <textarea
        className="day-input"
        placeholder={PLACEHOLDER}
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={7}
      />
      <div className="day-input-hint">
        {showActivityNudge
          ? "📝 오늘 있었던 일을 2가지 이상 적어보면 더 풍성한 영수증이 나와요"
          : "💡 디테일하게 적을수록 AI가 더 찰떡같이 정산해줘요"}
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: "10px", padding: "0 24px 24px" }}>
        {errorMsg && (
          <div style={{ color: "#F04452", fontSize: 13, padding: "0 4px" }}>{errorMsg}</div>
        )}
        <Button color="dark" onClick={handleSubmit} loading={loading} disabled={!text.trim()}>
          {loading ? "AI가 정산하는 중..." : "오늘 하루 정산하기"}
        </Button>
        <Button variant="weak" onClick={() => setText(PLACEHOLDER)} disabled={loading}>
          예시로 체험하기
        </Button>
      </div>
    </div>
  );
}