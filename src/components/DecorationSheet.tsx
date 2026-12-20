import { useAppState } from "../context/AppState";
import type { ReceiptTheme, FrameStyle, PatternStyle, StickerPack } from "../context/AppState";

const THEME_OPTIONS: { key: ReceiptTheme; label: string; swatch: string }[] = [
  { key: "mono", label: "화이트 베이직", swatch: "#191f28" },
  { key: "pink", label: "핑크 러블리", swatch: "#ff3d80" },
  { key: "mint", label: "민트 프레시", swatch: "#00b389" },
  { key: "lemon", label: "레몬 상큼", swatch: "#e6a300" },
  { key: "lavender", label: "라벤더 몽환", swatch: "#8b5cf6" },
];

const FRAME_OPTIONS: { key: FrameStyle; label: string }[] = [
  { key: "basic", label: "기본" },
  { key: "polaroid", label: "폴라로이드" },
  { key: "pin", label: "압정" },
];

const PATTERN_OPTIONS: { key: PatternStyle; label: string }[] = [
  { key: "none", label: "없음" },
  { key: "dot", label: "도트" },
  { key: "grid", label: "그리드" },
];

const STICKER_OPTIONS: { key: StickerPack; label: string }[] = [
  { key: "none", label: "없음" },
  { key: "sparkle", label: "✨ 설레는 하루" },
  { key: "calm", label: "🍃 차분한 하루" },
  { key: "fire", label: "🔥 불태운 하루" },
];

interface Props {
  open: boolean;
  onClose: () => void;
}

// 영수증을 다이어리 꾸미듯 커스텀할 수 있는 바텀시트예요. 색깔 테마(기존 기능)까지
// 여기 한 군데로 합쳐서, "🎨 영수증 꾸미기" 버튼 하나로 색/프레임/패턴/스티커를
// 다 고를 수 있게 했어요. 상태는 AppState에 있으니 여기선 그냥 useAppState로 읽고 씁니다.
export default function DecorationSheet({ open, onClose }: Props) {
  const {
    theme,
    setTheme,
    frameStyle,
    setFrameStyle,
    patternStyle,
    setPatternStyle,
    stickerPack,
    setStickerPack,
  } = useAppState();

  if (!open) return null;

  return (
    <div className="deco-sheet-backdrop" onClick={onClose}>
      <div className="deco-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="deco-sheet-handle" />
        <div className="deco-sheet-title">🎨 영수증 꾸미기</div>

        <div className="deco-section">
          <div className="deco-section-label">🎨 색깔 테마</div>
          <div className="chip-row">
            {THEME_OPTIONS.map((opt) => (
              <button
                key={opt.key}
                className={`chip ${theme === opt.key ? "active" : ""}`}
                onClick={() => setTheme(opt.key)}
              >
                <span className="chip-swatch-dot" style={{ background: opt.swatch }} />
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="deco-section">
          <div className="deco-section-label">📄 종이/프레임</div>
          <div className="chip-row">
            {FRAME_OPTIONS.map((opt) => (
              <button
                key={opt.key}
                className={`chip ${frameStyle === opt.key ? "active" : ""}`}
                onClick={() => setFrameStyle(opt.key)}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="deco-section">
          <div className="deco-section-label">🌈 패턴 배경</div>
          <div className="chip-row">
            {PATTERN_OPTIONS.map((opt) => (
              <button
                key={opt.key}
                className={`chip ${patternStyle === opt.key ? "active" : ""}`}
                onClick={() => setPatternStyle(opt.key)}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="deco-section" style={{ marginBottom: 0 }}>
          <div className="deco-section-label">🎀 스티커</div>
          <div className="chip-row">
            {STICKER_OPTIONS.map((opt) => (
              <button
                key={opt.key}
                className={`chip ${stickerPack === opt.key ? "active" : ""}`}
                onClick={() => setStickerPack(opt.key)}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <button className="deco-sheet-close" onClick={onClose}>
          완료
        </button>
      </div>
    </div>
  );
}