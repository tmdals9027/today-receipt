import { TossAds } from "@apps-in-toss/web-framework";
import { useEffect, useRef, useState } from "react";

// 콘솔 "인앱 광고 > 생성하기 > 광고 유형: 배너"로 새로 만든 광고 그룹의 ID로 반드시 교체하세요.
// (기존 WATERMARK_REWARD_AD_ID는 "리워드형"이라 재사용 불가 — 배너는 별도 그룹을 새로 만들어야 해요)
const BANNER_AD_GROUP_ID = "ait.v2.live.9df3859e4bef401c";

// 2026-07-24 추가: 랭킹방의 "AD · 배너 광고 영역" placeholder를 실제 광고로 교체.
// 리워드 광고(useWatermarkRewardAd)와 달리 사용자가 클릭/시청 안 해도 화면에 노출되는
// 것만으로 수익이 발생해요. TossAds.attachBanner는 리워드 광고가 쓰는
// loadFullScreenAd/showFullScreenAd와는 별개 API라서, 사용 전에 TossAds.initialize()로
// SDK 초기화를 먼저 해줘야 해요.
// 참고문서: https://developers-apps-in-toss.toss.im/bedrock/reference/framework/광고/BannerAd.html
export default function BannerAd() {
  const containerRef = useRef<HTMLDivElement>(null);
  const [isInitialized, setIsInitialized] = useState(false);

  // 1단계: SDK 초기화 (앱당 한 번만 하면 되지만, 훅 안에서 매번 호출해도 안전하게 설계되어
  // 있다고 가정 — 문제가 생기면 App.tsx 최상단으로 옮기는 것도 고려)
  useEffect(() => {
    try {
      if (!TossAds.initialize.isSupported()) {
        console.info("이 환경에서는 배너 광고가 지원되지 않아요. (샌드박스앱/토스앱에서 확인)");
        return;
      }
      TossAds.initialize({
        callbacks: {
          onInitialized: () => setIsInitialized(true),
          onInitializationFailed: (error) => {
            console.error("배너 광고 SDK 초기화 실패:", error);
          },
        },
      });
    } catch (error) {
      console.error("배너 광고 SDK 초기화 실패:", error);
    }
  }, []);

  // 2단계: 초기화가 끝나고 컨테이너 DOM이 준비되면 실제 배너를 붙임
  useEffect(() => {
    if (!isInitialized || !containerRef.current) return;

    let attached: { destroy: () => void } | undefined;
    try {
      attached = TossAds.attachBanner(BANNER_AD_GROUP_ID, containerRef.current, {
        theme: "auto",
        tone: "blackAndWhite",
        variant: "expanded",
        callbacks: {
          onNoFill: () => {
            // eCPM이 낮거나 지금 채울 광고가 없을 때 — 에러는 아니고, 그냥 이번엔 광고가
            // 안 뜨는 것뿐이라 사용자한텐 빈 공간으로 남음(정상 동작).
            console.info("배너 광고: 지금 채울 광고가 없어요(No Fill).");
          },
          onAdFailedToRender: (error) => {
            console.error("배너 광고 렌더링 실패:", error);
          },
        },
      });
    } catch (error) {
      console.error("배너 광고 연결 실패:", error);
    }

    // 언마운트(랭킹방 화면을 벗어날 때) 시 반드시 destroy — 안 하면 메모리 누수됨(공식 문서 안내)
    return () => {
      attached?.destroy();
    };
  }, [isInitialized]);

  // 컨테이너는 항상 화면 너비와 정확히 일치해야 하고(100%), 안쪽은 비워둬야 함(공식 가이드) —
  // 그래서 여기엔 아무 텍스트/자식 요소도 넣지 않음. 지원 안 되는 환경(PC 미리보기 등)에서는
  // isInitialized가 계속 false라 SDK가 아무것도 안 그리고, 그냥 빈 96px 자리만 차지함.
  return <div ref={containerRef} className="ad-banner-slot" />;
}
