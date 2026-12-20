# 오늘의 영수증

하루 동안 한 일을 글로 적으면 AI가 항목별 금액이 찍힌 영수증으로 바꿔 주는 토스 미니앱입니다. 기획부터 배포까지 혼자 만들었고, 현재 앱인토스에 출시되어 있습니다.

[토스에서 앱 열기](https://tossminiapp.com/d/today-receipt/launch?referrer=appsintoss.common_module_share)

## 주요 기능

- **AI 정산**: 공부나 운동은 수당으로, 늦잠이나 과소비는 세금으로 계산하고 학점과 한 줄 평을 붙입니다.
- **찐친 랭킹방**: 초대 코드로 친구를 모아 그날의 총합을 겨루고 댓글을 남깁니다. 방은 최대 5개까지 참여할 수 있습니다.
- **캘린더**: 지난 영수증을 날짜별로 다시 봅니다.
- **꾸미기와 공유**: 영수증에 테마, 프레임, 스티커를 적용해 이미지로 저장하고 공유합니다.
- **신고와 차단**: 차단한 사람은 내 랭킹방 화면에서 보이지 않습니다.

## 구조

```mermaid
flowchart LR
    A["토스 미니앱 (React)"] -->|로그인 토큰| B["Supabase Edge Functions"]
    B --> C["PostgreSQL"]
    B --> D["Gemini API"]
    B -->|mTLS| E["토스 로그인 API"]
```

| 영역 | 기술 |
|---|---|
| 앱 | React 18, TypeScript, Vite, TDS Mobile, 앱인토스 SDK 3 |
| 서버 | Supabase Edge Functions (Deno), PostgreSQL |
| AI | Gemini, JSON 스키마 출력 |

## 구현 포인트

- **로그인 토큰**: 토스 서버로 사용자를 확인한 뒤 HMAC-SHA256으로 서명한 30일짜리 토큰을 발급합니다. 서버는 요청 본문의 사용자 ID를 믿지 않고 토큰에서 꺼낸 ID만 씁니다.
- **AI 장애 대응**: 시도마다 10초, 전체 45초로 시간을 제한합니다. 기본 모델이 실패하면 남은 시간 안에서 보조 모델을 호출합니다.
- **AI 출력 보정**: 응답 형식은 JSON 스키마로 고정합니다. 모델이 금액을 음수로 줘도 부호가 뒤집히지 않도록 절댓값으로 바꾸고, 총합은 서버가 계산합니다.
- **순위 가리기**: 오늘 정산을 하지 않은 사람에게는 친구의 금액과 내용을 서버에서부터 보내지 않습니다.
- **하루의 기준**: 자기 직전에 쓰는 사람이 많아 새벽 5시 전에 쓴 영수증은 전날 기록으로 저장합니다.

## 실행 방법

Node.js 24 이상과 Supabase 프로젝트가 필요합니다.

```bash
npm install
cp .env.example .env   # Supabase URL과 anon 키 입력
npm run dev
```

광고, 저장, 공유 같은 토스 기능은 샌드박스 앱이나 토스 앱에서 확인해야 합니다.

서버 함수에는 아래 Secret을 등록합니다. 실제 값은 저장소에 넣지 않습니다.

| 이름 | 용도 |
|---|---|
| `GEMINI_API_KEY` | 영수증 생성 |
| `SESSION_SECRET` | 로그인 토큰 서명, 32자 이상의 랜덤 문자열 |
| `TOSS_MTLS_CERT`, `TOSS_MTLS_KEY` | 토스 로그인 API 인증서 |

데이터베이스 생성 SQL은 이 저장소에 없습니다. 함수가 쓰는 테이블은 `receipt_history`, `rooms`, `room_members`, `room_comments`, `reports`, `blocks`, `banned_users`입니다.

## 테스트

```bash
npm test
```

API 키나 실제 데이터베이스 없이 서버 함수를 불러와 실행합니다. 위조되거나 만료된 토큰, 남의 ID로 보낸 요청, 로그인할 때 남의 기록을 가져가려는 요청이 거절되는지 확인합니다.

## 폴더 구조

```
src/
  pages/        로그인, 정산 입력, 영수증, 랭킹방, 캘린더 화면
  components/   영수증, 꾸미기, 배너 광고, 탭바
  hooks/        보상형 광고, 저장과 공유, 초대 링크
  lib/          서버 호출, 로그인 토큰, 날짜 계산
supabase/functions/
  _shared/              로그인 토큰 발급과 검증
  toss-login/           토스 로그인
  generate-receipt/     AI 영수증 생성
  get-receipt-history/  지난 기록 조회
  room-sync/            랭킹방과 댓글
  moderation/           신고와 차단
  tests/                자동 테스트
```
