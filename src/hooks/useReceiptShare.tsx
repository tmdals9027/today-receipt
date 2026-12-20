import { saveBase64Data, share } from "@apps-in-toss/web-framework";
import { toPng } from "html-to-image";
import { useCallback, useEffect, useRef, useState } from "react";
import type { RefObject } from "react";

/** 저장/공유 흐름의 현재 단계 — 어디서 멈추는지 화면에서 바로 보이게 하려고 추적해요.
 * (2026-07-23: 구글폰트를 뺐는데도 인스타 갔다온 뒤 무한멈춤이 재현돼서, 다음번엔 정확히
 * 어느 단계에서 멈추는지 실기기에서 눈으로 확인하려고 임시로 추가한 진단용 상태예요.
 * 2026-07-24: 실기기 테스트로 "캡처중 → 저장중"까지 뜨고 저장중(saveBase64Data)에서
 * 멈춘다는 게 재현 확인됨(꾸민 영수증/기본 영수증 둘 다 동일) — 꾸미기 기능과는 무관.
 * ⚠️ location.reload()로 강제 복구를 시도했다가 오히려 완전멈춤/검은화면으로 더 악화됨
 * (토스인앱 웹뷰는 네이티브가 직접 관리하는 구조라 임의 새로고침이 안전하지 않은 것으로
 * 보임) — 그래서 다시 "로컬 상태만 초기화" 방식으로 되돌림. 원인 확정되면 이 상태 표시는
 * 지워도 돼요. */
export type ShareStep = "idle" | "capturing" | "saving" | "sharing";

interface UseReceiptShareReturn {
  isSharing: boolean;
  shareStep: ShareStep;
  /** 영수증 DOM을 이미지로 저장 + 초대 링크와 함께 공유 시트를 띄워요. */
  saveAndShare: (
    receiptRef: RefObject<HTMLElement | null>,
    inviteText: string,
    tossLink: string | null
  ) => Promise<void>;
}

// 인스타그램/사진첩 같은 외부 앱으로 넘어갔다가 돌아왔을 때, 네이티브 공유 브릿지(saveBase64Data
// / share)의 Promise가 응답 없이 영원히 멈춰있는 경우가 실기기에서 확인됐어요(2026-07-22,
// "저장 버튼 로딩 스피너가 안 풀리고 심하면 앱이 먹통됨" 버그). 브릿지가 응답을 안 줘도 일정
// 시간 뒤엔 강제로 실패 처리해서 로딩 상태를 풀어주는 안전장치예요.
const BRIDGE_TIMEOUT_MS = 15000;

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`${label} 응답이 ${ms}ms 안에 오지 않았어요(타임아웃)`));
    }, ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

/**
 * "영수증 저장하고 공유하기" 버튼용 훅.
 *
 * ⚠️ 앱인토스 웹 브릿지(@apps-in-toss/web-framework)의 `share()`는 텍스트 공유만 지원해요
 * (네이티브 이미지 첨부 공유는 현재 공개 API에 없어요). 대신 `saveBase64Data`가 내부적으로
 * OS 공유시트(iOS 공유 시트)를 띄우는 방식으로 동작해요(토스 개발자 커뮤니티 확인, 2026-07) —
 * 그 공유 시트에 인스타그램이 설치돼 있으면 자동으로 뜨고, 거기서 선택하면 인스타 스토리
 * 화면으로 이미지가 바로 전달돼요(실기기 테스트로 확인됨). 그래서 실제 플로우는 2단계예요:
 *   1) `saveBase64Data`로 영수증 이미지를 저장 → OS 공유 시트가 뜸(여기서 인스타그램 선택 가능)
 *   2) `share`로 "영수증 확인해봐 + 앱 설치 링크(getTossShareLink로 발급)" 텍스트를 이어서 공유
 * 사용자는 인스타 스토리로 넘어간 화면에서 손으로 위치/크기를 맞추면 됩니다.
 * (링크 자체는 상위 페이지에서 useEffect로 한 번만 발급해 재사용해요 — ReceiptPage 참고)
 * 참고: https://developers-apps-in-toss.toss.im (공유하기 / 데이터 저장 문서),
 *       https://techchat-apps-in-toss.toss.im/t/savebase64data-os/2156 (커뮤니티 확인글)
 *
 * ⚠️ 2026-07-24 실기기 재현 패턴: 같은 세션에서 "첫 번째" 저장하고 공유하기는 항상 정상
 * 동작하는데, 인스타로 나갔다가 토스로 돌아온 뒤 "두 번째"로 다시 누르면 saveBase64Data
 * 단계에서 응답 없이 멈춤(꾸미기 여부와 무관). location.reload()로 강제 복구를 시도했다가
 * 오히려 더 심하게 멈추는 현상이 생겨서 되돌림 — 지금은 로컬 상태(isSharing/shareStep)만
 * 풀어줘서 최소한 다른 버튼들은 계속 누를 수 있는 상태로 유지함.
 */
export function useReceiptShare(): UseReceiptShareReturn {
  const [isSharing, setIsSharing] = useState(false);
  const [shareStep, setShareStep] = useState<ShareStep>("idle");
  const isSharingRef = useRef(isSharing);
  isSharingRef.current = isSharing;

  // 안전장치 2단계: 인스타그램/사진첩으로 나갔다가 앱 화면으로 돌아왔는데(visibilitychange)
  // 아직도 로딩 중이면, 위 타임아웃(15초)까지 기다리지 않고 2초 뒤 바로 강제로 풀어줘요.
  // 화면에 돌아왔다는 건 이미 사용자가 외부 앱에서 할 일을 마쳤다는 뜻이라 더 기다릴 이유가 없어요.
  useEffect(() => {
    function handleVisibility() {
      if (document.visibilityState === "visible" && isSharingRef.current) {
        setTimeout(() => {
          if (isSharingRef.current) {
            console.warn("공유 흐름 복귀 후에도 로딩이 안 풀려서 강제로 해제해요.");
            setIsSharing(false);
            setShareStep("idle");
          }
        }, 2000);
      }
    }
    document.addEventListener("visibilitychange", handleVisibility);
    return () => document.removeEventListener("visibilitychange", handleVisibility);
  }, []);

  const saveAndShare = useCallback(
    async (receiptRef: RefObject<HTMLElement | null>, inviteText: string, tossLink: string | null) => {
      if (!receiptRef.current || isSharing) return;
      setIsSharing(true);
      setShareStep("capturing");
      try {
        const dataUrl = await withTimeout(
          toPng(receiptRef.current, {
            pixelRatio: 3,
            backgroundColor: "#ffffff",
            fontEmbedCSS: "",
          }),
          BRIDGE_TIMEOUT_MS,
          "영수증 이미지 캡처"
        );
        const base64 = dataUrl.split(",")[1] ?? "";

        setShareStep("saving");
        await withTimeout(
          saveBase64Data({
            data: base64,
            fileName: `today-receipt-${Date.now()}.png`,
            mimeType: "image/png",
          }),
          BRIDGE_TIMEOUT_MS,
          "이미지 저장"
        );

        setShareStep("sharing");
        const message = tossLink ? `${inviteText}\n${tossLink}` : inviteText;
        await withTimeout(share({ message }), BRIDGE_TIMEOUT_MS, "공유 시트");
      } catch (error) {
        console.error("영수증 저장/공유 실패:", error);
      } finally {
        setIsSharing(false);
        setShareStep("idle");
      }
    },
    [isSharing]
  );

  return { isSharing, shareStep, saveAndShare };
}