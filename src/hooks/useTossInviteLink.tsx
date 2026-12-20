import { getTossShareLink } from "@apps-in-toss/web-framework";
import QRCode from "qrcode";
import { useEffect, useState } from "react";

interface UseTossInviteLinkReturn {
  /** intoss:// 딥링크가 포함된 실제 토스 공유 링크. 아직 발급 전이거나 실패하면 null. */
  tossLink: string | null;
  /** tossLink를 인코딩한 스캔 가능한 QR 코드 이미지(dataURL). */
  qrDataUrl: string | null;
}

/**
 * 영수증 하단에 넣을 "친구 초대" QR/링크를 실제 앱인토스 SDK로 발급하는 훅.
 * `getTossShareLink`는 브라우저 미리보기에서는 동작하지 않고, 샌드박스앱/토스앱 안에서만 정상 동작해요.
 * 그래서 실패 시 조용히 null로 남겨두고, ReceiptView 쪽에서 QR 없이도 자연스럽게 보이도록 처리했어요.
 */
export function useTossInviteLink(): UseTossInviteLinkReturn {
  const [tossLink, setTossLink] = useState<string | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function run() {
      try {
        // appName은 apps-in-toss.config.ts의 appName과 동일해야 딥링크가 정상 동작해요.
        const link = await getTossShareLink("intoss://today-receipt");
        if (cancelled) return;
        setTossLink(link);
        const qr = await QRCode.toDataURL(link, { margin: 1, width: 160 });
        if (!cancelled) setQrDataUrl(qr);
      } catch (error) {
        // 브라우저 미리보기 등 미지원 환경 — 조용히 무시
        console.info("토스 공유 링크 발급 불가(샌드박스앱/토스앱에서만 동작):", error);
      }
    }

    run();
    return () => {
      cancelled = true;
    };
  }, []);

  return { tossLink, qrDataUrl };
}
