import { forwardRef } from "react";
import type { Receipt } from "../types";
import type { ReceiptTheme, FrameStyle, PatternStyle, StickerPack } from "../context/AppState";

interface Props {
  receipt: Receipt;
  theme: ReceiptTheme;
  frameStyle: FrameStyle;
  patternStyle: PatternStyle;
  stickerPack: StickerPack;
  watermark: boolean;
  qrDataUrl: string | null;
  nickname?: string;
}

// 프리셋 스티커 세트 — 위치/각도는 목업(sticker-mockup.html)에서 확인한 값을 그대로 씀.
const STICKER_CONFIG: Record<StickerPack, { emoji: string; style: React.CSSProperties }[]> = {
  none: [],
  sparkle: [
    { emoji: "✨", style: { top: 16, left: 10, transform: "rotate(-14deg)", fontSize: 20 } },
    { emoji: "🩷", style: { bottom: 54, right: 12, transform: "rotate(10deg)", fontSize: 22 } },
  ],
  calm: [
    { emoji: "🍃", style: { top: 18, left: 12, transform: "rotate(-8deg)", fontSize: 18, opacity: 0.75 } },
    { emoji: "🌙", style: { bottom: 16, left: 14, transform: "rotate(6deg)", fontSize: 18, opacity: 0.75 } },
  ],
  fire: [{ emoji: "🔥", style: { top: 16, left: 10, transform: "rotate(-16deg)", fontSize: 24 } }],
};

const THEME_STYLE: Record<ReceiptTheme, { bg: string; accent: string; edge: string }> = {
  mono: { bg: "#ffffff", accent: "#191f28", edge: "#eceff2" },
  pink: { bg: "#fff0f5", accent: "#ff3d80", edge: "#ffb8d4" },
  mint: { bg: "#eefaf4", accent: "#00b389", edge: "#b6ecd9" },
  lemon: { bg: "#fffbe8", accent: "#e6a300", edge: "#ffe79a" },
  lavender: { bg: "#f6f1ff", accent: "#8b5cf6", edge: "#dcc9ff" },
};

function formatWon(n: number) {
  const sign = n < 0 ? "-" : "+";
  return `${sign}${Math.abs(n).toLocaleString("ko-KR")}원`;
}

function formatHour(h: number, m?: number) {
  return `${String(h).padStart(2, "0")}:${String(m ?? 0).padStart(2, "0")}`;
}

function dateLabel(dateKey: string) {
  return dateKey.split("-").join(".");
}

const ReceiptView = forwardRef<HTMLDivElement, Props>(
  ({ receipt, theme, frameStyle, patternStyle, stickerPack, watermark, qrDataUrl, nickname }, ref) => {
    const { rhythm } = receipt;
    const t = THEME_STYLE[theme];
    const cssVars = {
      "--r-bg": t.bg,
      "--r-accent": t.accent,
      "--r-edge": t.edge,
    } as React.CSSProperties;

    const frameClass = frameStyle === "polaroid" ? "frame-polaroid" : frameStyle === "pin" ? "frame-pin" : "";
    const patternClass = patternStyle !== "none" ? `pat-${patternStyle}` : "";
    const paperClass = ["receipt-paper", frameClass, patternClass].filter(Boolean).join(" ");

    return (
      <div ref={ref} className={paperClass} style={cssVars}>
        {stickerPack !== "none" &&
          STICKER_CONFIG[stickerPack].map((s, i) => (
            <span className="receipt-sticker" style={s.style} key={i} aria-hidden>
              {s.emoji}
            </span>
          ))}

        {frameStyle === "pin" && (
          <span className="receipt-pin" aria-hidden>
            📌
          </span>
        )}

        {watermark && (
          <div className="receipt-watermark-overlay" aria-hidden>
            {Array.from({ length: 7 }).map((_, row) => (
              <div className="receipt-watermark-row" key={row}>
                {Array.from({ length: 6 }).fill("오늘의 영수증").join("　　")}
              </div>
            ))}
          </div>
        )}

        {receipt.grade && (
          <div className="receipt-grade-stamp" aria-hidden>
            <span className="receipt-grade-stamp-label">등급</span>
            <span className="receipt-grade-stamp-value">{receipt.grade}</span>
          </div>
        )}

        {frameStyle !== "polaroid" && <div className="receipt-serrated receipt-serrated-top" />}
        <div className="receipt-inner">
          {nickname && nickname.trim() && (
            <div className="receipt-brand-name">{nickname.trim()}님의</div>
          )}
          <div className="receipt-brand">오늘의 영수증</div>
          <div className="receipt-sub">TODAY'S VALUE RECEIPT</div>
          <div className="receipt-date">{dateLabel(receipt.dateKey)}</div>

          {(rhythm.wakeUpHour !== undefined || rhythm.sleepHour !== undefined) && (
            <div className="receipt-rhythm">
              {rhythm.wakeUpHour !== undefined && (
                <span>🌅 기상 {formatHour(rhythm.wakeUpHour, rhythm.wakeUpMinute)}</span>
              )}
              {rhythm.sleepHour !== undefined && (
                <span>🌙 취침 {formatHour(rhythm.sleepHour, rhythm.sleepMinute)}</span>
              )}
            </div>
          )}

          <div className="receipt-divider" />

          <div className="receipt-headline">
            {receipt.moodEmoji} {receipt.headline}
          </div>

          <div className="receipt-divider" />

          <ul className="receipt-items">
            {receipt.items.map((item, i) => (
              <li key={i}>
                <div className="receipt-item-main">
                  <span className="receipt-item-label">
                    {item.emoji} {item.label}
                  </span>
                  <span className={`receipt-item-amount ${item.tone}`}>
                    {formatWon(item.tone === "plus" ? item.amount : -item.amount)}
                  </span>
                </div>
                {item.description && <div className="receipt-item-desc">"{item.description}"</div>}
                {item.category && <div className="receipt-item-category">#{item.category}</div>}
              </li>
            ))}
          </ul>

          <div className="receipt-divider dashed" />

          <div className="receipt-total-box">
            <div className="receipt-total-row">
              <span>오늘의 총합</span>
              <span className={receipt.total >= 0 ? "plus" : "minus"}>{formatWon(receipt.total)}</span>
            </div>
            <div className="receipt-total-caption">
              {receipt.total >= 0 ? "흑자 인생 🎉" : "적자 인생 😮‍💨"}
            </div>
            {receipt.comment && <div className="receipt-comment">"{receipt.comment}"</div>}
          </div>

          <div className="receipt-divider" />

          <div className="receipt-barcode" aria-hidden>
            {Array.from({ length: 36 }).map((_, i) => (
              <span key={i} style={{ width: (i % 3) + 1 }} />
            ))}
          </div>
          <div className="receipt-footer">THANK YOU FOR YOUR DAY</div>

          {qrDataUrl && (
            <>
              <div className="receipt-divider dashed" />
              <div className="receipt-invite">
                <img className="receipt-qr" src={qrDataUrl} alt="앱 설치 QR 코드" />
                <div className="receipt-invite-text">
                  <div>📲 나도 정산해보기</div>
                  <div className="receipt-invite-code">QR 스캔하고 설치</div>
                </div>
              </div>
            </>
          )}
        </div>
        {frameStyle !== "polaroid" && <div className="receipt-serrated receipt-serrated-bottom" />}
      </div>
    );
});

ReceiptView.displayName = "ReceiptView";
export default ReceiptView;