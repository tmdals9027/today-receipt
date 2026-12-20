import { loadFullScreenAd, showFullScreenAd } from "@apps-in-toss/web-framework";
import { useCallback, useEffect, useRef, useState } from "react";

// 콘솔 "인앱 광고 > 광고 그룹 > 워터마크제거_리워드"에서 발급받은 실제 광고 그룹 ID예요.
// (2026-07-21 교체 완료)
const WATERMARK_REWARD_AD_ID = "ait.v2.live.9593c0190ecb4c64";

interface UseWatermarkRewardAdReturn {
  isAdLoaded: boolean;
  isSupported: boolean;
  isPlaying: boolean;
  /** 광고 시청이 끝나고 보상을 받으면 true를 반환하는 Promise. 사용자가 중간에 닫으면 false. */
  playAndWait: () => Promise<boolean>;
}

/**
 * "워터마크 제거 + 컬러 테마 잠금해제"용 보상형 전면 광고 훅.
 * @apps-in-toss/web-framework 공식 샘플(useInAppAds)의 구조를 그대로 따르되,
 * 광고 시청 완료 이벤트를 Promise로 감싸서 페이지 쪽 로직을 단순하게 만들었어요.
 * 참고문서: https://developers-apps-in-toss.toss.im/ads/intro.html
 */
export function useWatermarkRewardAd(): UseWatermarkRewardAdReturn {
  const [isAdLoaded, setIsAdLoaded] = useState(false);
  const [isSupported, setIsSupported] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const unregisterRef = useRef<(() => void) | null>(null);

  const load = useCallback(() => {
    setIsAdLoaded(false);
    try {
      unregisterRef.current = loadFullScreenAd({
        options: { adGroupId: WATERMARK_REWARD_AD_ID },
        onEvent: (event) => {
          if (event.type === "loaded") setIsAdLoaded(true);
        },
        onError: (error) => {
          console.error("광고 로드 실패:", error);
        },
      });
    } catch (error) {
      console.error("광고 로드 실패:", error);
      setIsAdLoaded(false);
    }
  }, []);

  useEffect(() => {
    try {
      const supported = loadFullScreenAd.isSupported();
      setIsSupported(supported);
      if (supported) load();
    } catch (error) {
      console.error("광고 지원 여부 확인 실패:", error);
      setIsSupported(false);
    }

    return () => {
      try {
        unregisterRef.current?.();
      } catch (error) {
        console.error("광고 정리(cleanup) 중 에러:", error);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const playAndWait = useCallback(() => {
    return new Promise<boolean>((resolve) => {
      if (!isSupported) {
        // 브라우저 프리뷰 등 광고 미지원 환경 — 데모용으로 바로 보상 처리
        console.info("이 환경에서는 인앱 광고가 지원되지 않아요. (샌드박스앱/토스앱에서 실행해주세요)");
        resolve(true);
        return;
      }
      if (!isAdLoaded) {
        console.info("아직 광고가 로드되지 않았어요.");
        resolve(false);
        return;
      }

      setIsPlaying(true);
      try {
        showFullScreenAd({
          options: { adGroupId: WATERMARK_REWARD_AD_ID },
          onEvent: (event) => {
            switch (event.type) {
              case "userEarnedReward":
                resolve(true);
                break;
              case "dismissed":
                setIsPlaying(false);
                setIsAdLoaded(false);
                load();
                break;
              case "failedToShow":
                setIsPlaying(false);
                setIsAdLoaded(false);
                load();
                resolve(false);
                break;
            }
          },
          onError: (error) => {
            console.error("광고 표시 실패:", error);
            setIsPlaying(false);
            setIsAdLoaded(false);
            load();
            resolve(false);
          },
        });
      } catch (error) {
        console.error("광고 표시 실패:", error);
        setIsPlaying(false);
        setIsAdLoaded(false);
        load();
        resolve(false);
      }
    });
  }, [isAdLoaded, isSupported, load]);

  return { isAdLoaded, isSupported, isPlaying, playAndWait };
}