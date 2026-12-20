import { Button, Top } from "@toss/tds-mobile";
import { useRef, useState } from "react";
import ReceiptView from "../components/ReceiptView";
import DecorationSheet from "../components/DecorationSheet";
import { useAppState } from "../context/AppState";
import { useWatermarkRewardAd } from "../hooks/useWatermarkRewardAd";
import { useReceiptShare } from "../hooks/useReceiptShare";
import { useTossInviteLink } from "../hooks/useTossInviteLink";

// 영수증 상단에 표시할 닉네임을 여기서 바로 설정/수정할 수 있게 해주는 작은 인라인 편집기예요.
// 로그인 전이라 정식 프로필이 없어서, 이 기기에 저장해두는 값이에요(닉네임.ts 참고).
function NicknameEditor() {
  const { nickname, setNickname } = useAppState();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(nickname);

  if (editing) {
    return (
      <div className="nickname-edit-row">
        <input
          className="nickname-input"
          value={draft}
          onChange={(e) => setDraft(e.target.value.slice(0, 8))}
          placeholder="이름/별명 (최대 8자)"
          autoFocus
        />
        <button
          className="nickname-save-btn"
          onClick={() => {
            setNickname(draft.trim());
            setEditing(false);
          }}
        >
          완료
        </button>
      </div>
    );
  }

  return (
    <button
      className="nickname-display-btn"
      onClick={() => {
        setDraft(nickname);
        setEditing(true);
      }}
    >
      {nickname ? `${nickname}님 ✏️` : "영수증에 내 이름 넣기 ✏️"}
    </button>
  );
}

interface ReceiptPageProps {
  onGoHome: () => void;
  onGoRoom: () => void;
}

export default function ReceiptPage({ onGoHome, onGoRoom }: ReceiptPageProps) {
  const {
    receipt,
    watermarkRemoved,
    removeWatermark,
    theme,
    frameStyle,
    patternStyle,
    stickerPack,
    nickname,
    canRedoToday,
    startRedo,
  } = useAppState();
  const [decoOpen, setDecoOpen] = useState(false);
  const receiptRef = useRef<HTMLDivElement>(null);
  const ad = useWatermarkRewardAd();
  const { isSharing, shareStep, saveAndShare } = useReceiptShare();
  const { tossLink, qrDataUrl } = useTossInviteLink();

  // 임시 진단용 — 무한멈춤이 정확히 어느 단계에서 나는지 화면에서 바로 보려고 넣었어요.
  // 원인이 확정되면 이 라벨은 지워도 돼요.
  const SHARE_STEP_LABEL: Record<string, string> = {
    capturing: "📸 캡처 중...",
    saving: "💾 저장 중...",
    sharing: "📤 공유 시트 여는 중...",
  };

  if (!receipt) {
    return (
      <div className="screen">
        <Top title={<Top.TitleParagraph size={22}>아직 영수증이 없어요</Top.TitleParagraph>} />
        <div style={{ padding: "0 24px" }}>
          <Button color="dark" onClick={onGoHome}>
            하루 정산하러 가기
          </Button>
        </div>
      </div>
    );
  }

  async function handleWatchAd() {
    const earned = await ad.playAndWait();
    if (earned) removeWatermark();
  }

  // 잘못 적었을 때 광고 보고 오늘 하루를 다시 쓸 수 있게 해줘요. 랭킹방 어뷰징 방지를 위해
  // 하루 1번만 가능하고(canRedoToday), 같은 워터마크제거용 광고 그룹을 재사용해요.
  async function handleRedo() {
    const earned = await ad.playAndWait();
    if (earned) startRedo();
  }

  return (
    <div className="screen">
      <Top title={<Top.TitleParagraph size={22}>오늘의 영수증</Top.TitleParagraph>} />

      <div style={{ display: "flex", justifyContent: "center", marginBottom: 4 }}>
        <NicknameEditor />
      </div>

      <div className="story-frame">
        <ReceiptView
          ref={receiptRef}
          receipt={receipt}
          theme={theme}
          frameStyle={frameStyle}
          patternStyle={patternStyle}
          stickerPack={stickerPack}
          watermark={!watermarkRemoved}
          qrDataUrl={qrDataUrl}
          nickname={nickname}
        />
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: "10px", padding: "0 24px 24px" }}>
        {!watermarkRemoved ? (
          <Button
            color="dark"
            variant="weak"
            loading={ad.isPlaying}
            onClick={handleWatchAd}
          >
            🎬 광고 한 번으로 워터마크 제거 + 영수증 꾸미기 잠금해제
          </Button>
        ) : (
          <>
            <div className="ad-reward-confirm">✅ 워터마크 제거 + 꾸미기 기능 잠금 완료!</div>
            <button className="deco-trigger-btn" onClick={() => setDecoOpen(true)}>
              🎨 영수증 꾸미기
            </button>
          </>
        )}

        <Button
          color="dark"
          loading={isSharing}
          onClick={() =>
            saveAndShare(receiptRef, "오늘 하루 정산 결과 확인해봐 👀 나도 오늘의 영수증 써봐!", tossLink)
          }
        >
          📸 영수증 저장하고 공유하기
        </Button>

        {isSharing && shareStep !== "idle" && (
          <div className="share-step-toast">{SHARE_STEP_LABEL[shareStep]}</div>
        )}

        <Button variant="weak" onClick={onGoRoom}>
          찐친 랭킹방 보러가기 →
        </Button>

        {canRedoToday && (
          <Button variant="weak" loading={ad.isPlaying} onClick={handleRedo}>
            🎬 광고 보고 오늘 다시 쓰기 (하루 1회)
          </Button>
        )}
      </div>

      <DecorationSheet open={decoOpen} onClose={() => setDecoOpen(false)} />
    </div>
  );
}