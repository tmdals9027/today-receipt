// "홈" 탭은 없어요 — 오늘 정산을 하기 전에는 애초에 이 탭바 자체가 안 보이고(App.tsx가
// 입력 화면만 보여줌), 정산을 끝내야 이 탭바가 나타나요. 그래서 "홈" 역할은 매일 반복되는
// 입력 게이트 화면이 대신해요.
export type PageKey = "receipt" | "room" | "calendar";

const TABS: { key: PageKey; label: string; icon: string }[] = [
  { key: "receipt", label: "영수증", icon: "🧾" },
  { key: "room", label: "랭킹방", icon: "🏆" },
  { key: "calendar", label: "캘린더", icon: "🗓️" },
];

interface BottomNavProps {
  active: PageKey;
  onChange: (page: PageKey) => void;
}

// ⚠️ 자체 제작한 하단 탭바예요. 앱인토스 오픈 정책의 "탭바 정책"을 반드시 확인한 뒤
// (개발자센터 > 디자인 가이드) 필요하면 TDS의 Tab 컴포넌트로 교체해주세요.
// https://developers-apps-in-toss.toss.im/intro/guide.html
export default function BottomNav({ active, onChange }: BottomNavProps) {
  return (
    <nav className="bottom-nav">
      {TABS.map((tab) => (
        <button
          key={tab.key}
          className={`bottom-nav-item ${active === tab.key ? "active" : ""}`}
          onClick={() => onChange(tab.key)}
        >
          <span className="bottom-nav-icon">{tab.icon}</span>
          <span className="bottom-nav-label">{tab.label}</span>
        </button>
      ))}
    </nav>
  );
}