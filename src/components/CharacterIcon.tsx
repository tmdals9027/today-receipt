// 찐친 랭킹방에서 쓰는 캐릭터 아이콘이에요. 예전엔 그냥 이모지(🐰🐯🦊 등)를 썼는데,
// 로고·썸네일 톤(둥글고 귀여운 얼굴 + 볼터치)이랑 안 어울려서 같은 스타일로 통일한
// 커스텀 SVG 캐릭터 8종으로 교체했어요. 새로운 캐릭터를 추가하고 싶으면 CHARACTER_IDS에
// id를 추가하고 아래 switch에 그림을 하나 더 그려주면 돼요.

export type CharacterId =
  | "bear"
  | "rabbit"
  | "tiger"
  | "fox"
  | "panda"
  | "cat"
  | "star"
  | "moon";

export const CHARACTER_IDS: CharacterId[] = [
  "bear",
  "rabbit",
  "tiger",
  "fox",
  "panda",
  "cat",
  "star",
  "moon",
];

const CHARACTER_LABEL: Record<CharacterId, string> = {
  bear: "곰돌이",
  rabbit: "토끼",
  tiger: "호랑이",
  fox: "여우",
  panda: "판다",
  cat: "고양이",
  star: "별",
  moon: "달",
};

export function characterLabel(id: string): string {
  return CHARACTER_LABEL[id as CharacterId] ?? id;
}

// 모든 캐릭터가 공유하는 얼굴 파츠(볼터치 + 눈 + 웃는 입)예요. 캐릭터마다 귀/무늬만 다르고
// 표정은 통일해서 세트로 봤을 때 한 브랜드처럼 보이게 했어요.
function Face({ cheek = "#ffffff", cheekOpacity = 0.55 }: { cheek?: string; cheekOpacity?: number }) {
  return (
    <>
      <ellipse cx="14.5" cy="24" rx="3.6" ry="2.3" fill={cheek} opacity={cheekOpacity} />
      <ellipse cx="25.5" cy="24" rx="3.6" ry="2.3" fill={cheek} opacity={cheekOpacity} />
      <circle cx="16.2" cy="17.5" r="2.1" fill="#191f28" />
      <circle cx="23.8" cy="17.5" r="2.1" fill="#191f28" />
      <path
        d="M15.5 21.5C15.5 21.5 17.8 24.5 20 24.5C22.2 24.5 24.5 21.5 24.5 21.5"
        stroke="#191f28"
        strokeWidth="1.9"
        strokeLinecap="round"
        fill="none"
      />
    </>
  );
}

interface CharacterIconProps {
  id: string;
  size?: number;
}

export default function CharacterIcon({ id, size = 34 }: CharacterIconProps) {
  const cid = (CHARACTER_IDS as string[]).includes(id) ? (id as CharacterId) : "bear";

  return (
    <svg width={size} height={size} viewBox="0 0 40 40" fill="none" xmlns="http://www.w3.org/2000/svg">
      {cid === "bear" && (
        <>
          <circle cx="9" cy="9" r="5" fill="#C99770" />
          <circle cx="31" cy="9" r="5" fill="#C99770" />
          <circle cx="20" cy="21" r="15" fill="#E7BD91" />
          <Face cheek="#FFC2D1" cheekOpacity={0.9} />
        </>
      )}

      {cid === "rabbit" && (
        <>
          <ellipse cx="12.5" cy="7" rx="3.6" ry="9" fill="#FFF3E8" stroke="#F4DFC9" strokeWidth="1.2" />
          <ellipse cx="27.5" cy="7" rx="3.6" ry="9" fill="#FFF3E8" stroke="#F4DFC9" strokeWidth="1.2" />
          <ellipse cx="12.5" cy="8" rx="1.6" ry="5.5" fill="#FFC2D1" />
          <ellipse cx="27.5" cy="8" rx="1.6" ry="5.5" fill="#FFC2D1" />
          <circle cx="20" cy="22" r="14" fill="#FFFBF3" stroke="#F4E6D2" strokeWidth="1" />
          <Face cheek="#FFC2D1" cheekOpacity={0.85} />
        </>
      )}

      {cid === "tiger" && (
        <>
          <circle cx="9" cy="10" r="5.2" fill="#FF9F45" />
          <circle cx="31" cy="10" r="5.2" fill="#FF9F45" />
          <circle cx="9" cy="10" r="2.4" fill="#FFE3C2" />
          <circle cx="31" cy="10" r="2.4" fill="#FFE3C2" />
          <circle cx="20" cy="21" r="15" fill="#FFAB5C" />
          <path d="M10 11L14 14M30 11L26 14M9 18L14 18.5M31 18L26 18.5" stroke="#E4791F" strokeWidth="1.6" strokeLinecap="round" />
          <Face cheek="#FFE3C2" cheekOpacity={0.9} />
        </>
      )}

      {cid === "fox" && (
        <>
          <path d="M6 4L14 13L5 15Z" fill="#FF8A4C" />
          <path d="M34 4L26 13L35 15Z" fill="#FF8A4C" />
          <circle cx="20" cy="21" r="15" fill="#FFA766" />
          <ellipse cx="20" cy="27" rx="6" ry="5" fill="#FFF3E8" />
          <Face cheek="#FFD9BE" cheekOpacity={0.8} />
        </>
      )}

      {cid === "panda" && (
        <>
          <circle cx="9" cy="9" r="5.5" fill="#2B2620" />
          <circle cx="31" cy="9" r="5.5" fill="#2B2620" />
          <circle cx="20" cy="21" r="15" fill="#FFFFFF" stroke="#EFEFEF" strokeWidth="1" />
          <ellipse cx="16.2" cy="17.5" rx="3.6" ry="4.4" fill="#2B2620" />
          <ellipse cx="23.8" cy="17.5" rx="3.6" ry="4.4" fill="#2B2620" />
          <circle cx="16.6" cy="17" r="1.7" fill="#fff" />
          <circle cx="24.2" cy="17" r="1.7" fill="#fff" />
          <ellipse cx="14.5" cy="24.5" rx="3" ry="1.8" fill="#FFC2D1" opacity="0.9" />
          <ellipse cx="25.5" cy="24.5" rx="3" ry="1.8" fill="#FFC2D1" opacity="0.9" />
          <path
            d="M15.5 22C15.5 22 17.8 25 20 25C22.2 25 24.5 22 24.5 22"
            stroke="#2B2620"
            strokeWidth="1.9"
            strokeLinecap="round"
            fill="none"
          />
        </>
      )}

      {cid === "cat" && (
        <>
          <path d="M7 6L15 14L6 15Z" fill="#C9BFFF" />
          <path d="M33 6L25 14L34 15Z" fill="#C9BFFF" />
          <circle cx="20" cy="21" r="15" fill="#DCD4FF" />
          <path d="M17 27Q20 29 23 27" stroke="#7C6EE0" strokeWidth="1.3" fill="none" strokeLinecap="round" />
          <Face cheek="#FFC2D1" cheekOpacity={0.75} />
        </>
      )}

      {cid === "star" && (
        <>
          <path
            d="M20 3L24.5 14.5L37 15.5L27.5 23.5L30.5 36L20 29L9.5 36L12.5 23.5L3 15.5L15.5 14.5Z"
            fill="#FFD23F"
          />
          <circle cx="16.5" cy="19.5" r="1.9" fill="#191f28" />
          <circle cx="23.5" cy="19.5" r="1.9" fill="#191f28" />
          <path
            d="M16 23.5C16 23.5 18 26 20 26C22 26 24 23.5 24 23.5"
            stroke="#191f28"
            strokeWidth="1.7"
            strokeLinecap="round"
            fill="none"
          />
          <ellipse cx="13" cy="25.5" rx="2.6" ry="1.7" fill="#fff" opacity="0.6" />
          <ellipse cx="27" cy="25.5" rx="2.6" ry="1.7" fill="#fff" opacity="0.6" />
        </>
      )}

      {cid === "moon" && (
        <>
          <path
            d="M25 4C15.6 4 8 11.6 8 21C8 30.4 15.6 38 25 38C29 38 32.6 36.6 35.5 34.2C29 33.4 24 27.8 24 21C24 14.2 29 8.6 35.5 7.8C32.6 5.4 29 4 25 4Z"
            fill="#AEB8FF"
          />
          <circle cx="15.5" cy="20" r="1.8" fill="#191f28" />
          <circle cx="21.5" cy="17" r="1.8" fill="#191f28" />
          <path
            d="M14 24C14 24 16.5 27 19 26.5"
            stroke="#191f28"
            strokeWidth="1.6"
            strokeLinecap="round"
            fill="none"
          />
          <ellipse cx="12" cy="25" rx="2.3" ry="1.5" fill="#fff" opacity="0.6" />
        </>
      )}
    </svg>
  );
}