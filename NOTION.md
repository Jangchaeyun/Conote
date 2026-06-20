# 🚀 Conote — 실시간 협업 노트

WebSocket + Yjs(CRDT) + Redis 기반 **실시간 다중 사용자 협업 노트** 웹 서비스

> 📸 여기에 서비스 대표 스크린샷 추가

---

## 📌 프로젝트 소개

### 🎯 주요 목표

- 👥 여러 사용자가 **동시에 한 문서를 편집**하는 협업 노트 플랫폼 구축
- ⚡ **CRDT(Yjs)** 로 충돌 없는 실시간 동기화
- 🖱️ **Awareness 프로토콜**로 커서·접속자 실시간 공유
- 💾 **Redis** 기반 문서 영속화 · 버전 히스토리 · 댓글
- 🔐 **회원가입/로그인** 및 사용자별 노트 관리
- 🐳 **Docker** 기반 프로덕션 배포

---

## ⚡ 주요 기능

### 📝 실시간 협업 편집

> ⭐ **프로젝트 핵심 기능**

#### 🔄 동기화 프로세스

```
클라이언트 A/B TipTap 에디터 편집
    ↓
Yjs Doc 업데이트 (로컬 즉시 반영)
    ↓
WebSocket → WS 서버 (Sync Step1/2 + Update)
    ↓
서버 Y.Doc 병합 → 다른 클라이언트 브로드캐스트
    ↓
Redis debounce 저장 (0.5초) + 10초 주기 백업
```

#### ✨ 제공 기능

- ✍️ TipTap 리치 텍스트 에디터 (굵게, 기울임, 제목, 목록, 인용)
- 👤 **협업 커서** — 다른 사용자 이름·색상 라벨 표시
- 🟢 **접속자 표시** — 실시간 연결·동기화 상태
- 📋 **ID 복사** — 노트 UUID 클립보드 복사 (공유용)

---

### 🔐 인증 · 사용자

#### ✨ 제공 기능

- 📧 **회원가입** — 이메일, 비밀번호, 이름
- 🔑 **로그인/로그아웃** — JWT (7일 유효)
- 👤 로그인 시 **계정 이름**으로 협업 표시 (익명 세션 대체)
- 📂 로그인 사용자 **노트 자동 연결** (`claim`)

#### 🔒 보안

| 항목 | 방식 |
| --- | --- |
| 비밀번호 | bcrypt 해싱 |
| 인증 토큰 | JWT (HS256) |
| 저장 | Redis (`conote:user:*`) |

---

### 📂 노트 관리

#### ✨ 제공 기능

- ✨ **새 노트 만들기** — UUID 기반 고유 URL
- 🔗 **노트 참여** — ID 붙여넣기로 접속
- 📋 **노트 목록** — 최근·저장·내 노트 통합 (중복 제거, 최신순)
- 💾 **자동 저장** — 편집 후 Redis 영속화
- 🏠 **최근 노트** — localStorage 기반 방문 이력

---

### 💬 댓글

#### ✨ 제공 기능

- 💬 노트별 댓글 작성·조회
- ✅ **해결됨** 토글 (PATCH)
- 👤 작성자 이름·색상 표시
- 🔄 3초 polling 자동 갱신

---

### 🕐 버전 히스토리

#### ✨ 제공 기능

- 📌 **수동 저장** — 버전 이름 지정
- 🤖 **자동 저장** — 10회 업데이트마다 스냅샷
- ↩️ **버전 복원** — 이전 상태로 되돌리기
- 📊 최대 50개 버전 유지 (Redis LIST + TRIM)

---

## 🏗️ 시스템 아키텍처

### 💻 로컬 개발

```
┌─────────────┐     rewrite /api/*       ┌──────────────────┐
│  🌐 Browser │ ───────────────────────► │ ⚡ WS + API 서버  │
│  Next.js    │     ws://localhost:1234  │  :1234           │
│  :3000      │ ◄──────────────────────► │  Yjs Sync        │
└─────────────┘                          └────────┬─────────┘
                                                  │
                                                  ▼
                                         🗄️ Redis :6379
                                         (문서·버전·댓글·유저)
```

### 🐳 프로덕션 (Docker Compose)

```
┌─────────────┐
│  🌐 Browser │
└──────┬──────┘
       │ :3000 (Next.js)  ·  :1234 (WebSocket/API)
       ▼
┌─────────────┐
│  📦 conote  │  Next.js standalone + tsx WS 서버
│  app        │  (단일 컨테이너, concurrently)
└──────┬──────┘
       │ redis://redis:6379
       ▼
┌─────────────┐
│  🗄️ Redis   │  AOF 영속화 (redis_data volume)
└─────────────┘
```

---

## 🛠️ 기술 스택

### 🎨 Frontend

| 구분 | 기술 |
| --- | --- |
| Framework | Next.js 15 (App Router, standalone) |
| Language | TypeScript 5.8 |
| UI | React 19 · Tailwind CSS 4 |
| Editor | TipTap 2.11 (Collaboration + CollaborationCursor) |
| CRDT | Yjs 13 · y-protocols · lib0 |
| HTTP | Fetch API (`src/lib/auth.ts`, `src/lib/config.ts`) |
| Font | Pretendard Variable |

### ⚙️ Backend

| 구분 | 기술 |
| --- | --- |
| Runtime | Node.js 20 · tsx |
| WebSocket | ws 8 |
| CRDT Sync | Yjs + y-protocols (Sync + Awareness) |
| Database | Redis 7 (ioredis) |
| Auth | bcryptjs · jsonwebtoken |

### 🐳 DevOps · Infra

| 구분 | 기술 |
| --- | --- |
| Container | Docker (multi-stage build) |
| Orchestration | Docker Compose (dev Redis + prod full stack) |
| Process | concurrently (Next.js + WS 서버 동시 실행) |

---

## 📁 프로젝트 구조

```
Conote/
├── src/
│   ├── app/
│   │   ├── page.tsx                  # 홈 (노트 생성·참여·목록)
│   │   ├── login/page.tsx            # 로그인
│   │   ├── signup/page.tsx           # 회원가입
│   │   ├── layout.tsx                # AuthProvider + AppHeader
│   │   └── note/[id]/
│   │       ├── page.tsx              # dynamic import (SSR off)
│   │       └── NotePageClient.tsx    # 노트 메인 UI
│   ├── components/
│   │   ├── CollaborativeEditor.tsx   # TipTap + Yjs 에디터
│   │   ├── EditorToolbar.tsx         # 서식 툴바
│   │   ├── PresenceBar.tsx           # 접속자·동기화 상태
│   │   ├── SidePanel.tsx             # 댓글·버전 패널
│   │   ├── AppHeader.tsx             # 글로벌 헤더
│   │   └── AuthProvider.tsx          # 인증 Context
│   ├── hooks/
│   │   └── useCollaboration.ts       # Y.Doc + ConoteProvider
│   └── lib/
│       ├── config.ts                 # URL, 노트 ID, 클립보드
│       ├── auth.ts                   # 로그인·회원가입·claim
│       └── ws-provider.ts            # 커스텀 Yjs WebSocket Provider
├── server/
│   ├── index.ts                      # HTTP REST + WebSocket 서버
│   ├── yjs-server.ts                 # Yjs 동기화·저장·Awareness
│   ├── redis.ts                      # Redis CRUD·키 스키마
│   └── auth.ts                       # JWT·bcrypt 유틸
├── docker-compose.yml                # 개발용 Redis
├── docker-compose.prod.yml           # 프로덕션 (app + redis)
├── Dockerfile                        # 프로덕션 이미지
├── next.config.ts                    # API rewrite + standalone
└── .env.example
```

---

## 🗄️ Redis 데이터 모델

### 📄 문서 · 노트

| 키 | 타입 | 설명 |
| --- | --- | --- |
| `conote:doc:{id}` | Buffer | Yjs 문서 바이너리 상태 |
| `conote:note:{id}:meta` | JSON | NoteMeta (preview, ownerId, timestamps) |
| `conote:notes:index` | ZSET | 전체 노트 인덱스 (updatedAt score) |

### 🕐 버전

| 키 | 타입 | 설명 |
| --- | --- | --- |
| `conote:versions:{id}` | LIST | 버전 ID 목록 (최대 50) |
| `conote:version:{id}:{verId}` | JSON | VersionSnapshot (state base64) |

### 💬 댓글

| 키 | 타입 | 설명 |
| --- | --- | --- |
| `conote:comments:{id}` | JSON | Comment[] 배열 |

### 👤 사용자

| 키 | 타입 | 설명 |
| --- | --- | --- |
| `conote:user:{id}` | JSON | UserRecord (email, passwordHash, name) |
| `conote:user:email:{email}` | STRING | email → userId 매핑 |
| `conote:user:{userId}:notes` | ZSET | 사용자별 노트 인덱스 |

### 📋 스키마 예시

**NoteMeta**
```json
{
  "id": "uuid",
  "preview": "안녕하세요...",
  "createdAt": "ISO8601",
  "updatedAt": "ISO8601",
  "ownerId": "user-uuid (optional)"
}
```

**Comment**
```json
{
  "id": "uuid",
  "author": "장채윤",
  "authorColor": "#60a5fa",
  "text": "댓글 내용",
  "createdAt": "ISO8601",
  "resolved": false
}
```

---

## 🔌 주요 API

### 🔐 인증

```
POST   /api/auth/signup          { email, password, name }
POST   /api/auth/login           { email, password }
GET    /api/auth/me              Authorization: Bearer {token}
GET    /api/auth/me/notes        내 노트 목록
```

### 📂 노트

```
GET    /api/notes                저장된 노트 목록
POST   /api/notes/{id}/claim     노트 소유 연결 (인증 필요)
```

### 💬 댓글 · 버전

```
GET    /api/{docId}/comments
POST   /api/{docId}/comments
PATCH  /api/{docId}/comments/{id}

GET    /api/{docId}/versions
POST   /api/{docId}/versions              { label, createdBy }
POST   /api/{docId}/versions/{id}/restore
```

### 🔌 WebSocket

```
ws://{host}:1234/{docId}
```

| 메시지 타입 | 설명 |
| --- | --- |
| Sync (0) | Yjs Step1/Step2/Update |
| Awareness (1) | 커서·사용자 정보 |

---

## 🔧 기술적 문제 해결

### 🔄 Redis 로드 전 빈 문서 동기화

> ❌ **문제**
> 서버가 Redis에서 문서를 불러오기 전에 빈 Y.Doc이 클라이언트에 동기화되어 저장된 내용이 사라짐
>
> ✅ **해결**
> `shared.ready` 완료 후에만 Sync Step1 전송 · 클라이언트 메시지도 ready 이후 처리 · 빈 state로 기존 Redis 데이터 덮어쓰기 방지

### 📡 Yjs Step2 미전송으로 내용 미표시

> ❌ **문제**
> "동기화 완료" 표시되지만 에디터가 비어 있음 (Redis에는 데이터 존재)
>
> ✅ **해결**
> 클라이언트-서버 모델에 맞게 연결 시 **Step2(전체 문서) + Step1** 순서 전송 · 클라이언트는 Step2 수신 후에만 synced 처리

### 💥 Redis 연결 실패 시 서버 크래시

> ❌ **문제**
> Docker 미실행 시 ioredis 오류로 WS/API 서버 전체 종료 → Next.js 프록시가 plain text 500 반환
>
> ✅ **해결**
> Redis error 핸들러 · API 503 JSON 응답 · 클라이언트 JSON 파싱 fallback 메시지

### ⚛️ SSR Hydration / CollaborationCursor 오류

> ❌ **문제**
> SSR 시 Yjs provider 미준비, 브라우저 확장 DOM 주입으로 Hydration 불일치
>
> ✅ **해결**
> `dynamic(..., { ssr: false })` · provider·synced 준비 후 에디터 마운트 · `"use client"` 분리

### 🌐 API 프록시 (개발)

> ❌ **문제**
> 클라이언트가 `localhost:1234` 직접 호출 시 CORS·연결 문제
>
> ✅ **해결**
> `next.config.ts` rewrite로 `/api/*` → WS 서버 프록시 · `API_URL=""` 상대 경로 사용

---

## 🏆 프로젝트 성과

- ⚡ **Yjs CRDT** 기반 충돌 없는 실시간 협업 편집 구현
- 🖱️ **Awareness** 프로토콜로 커서·접속자 실시간 공유
- 💾 **Redis** 문서 영속화 + debounce/주기적 자동 저장
- 🕐 **버전 히스토리** 자동·수동 스냅샷 및 복원
- 💬 **댓글** REST API + polling UI
- 🔐 **JWT 인증** 회원가입/로그인 + 사용자별 노트 연결
- 🎨 **TipTap** 에디터 + 서식 툴바 + 다크 테마 UI
- 🐳 **Docker** multi-stage 프로덕션 배포 파이프라인
- 🔧 커스텀 **ConoteProvider** (y-websocket 대체, 네이티브 의존성 회피)

---

## 🖥️ 화면 구성

> 📸 여기에 실제 캡처 이미지 추가

| 화면 | 설명 |
| --- | --- |
| 🏠 홈 | Conote 로고 · 새 노트 · ID 참여 · 노트 목록 |
| 🔐 로그인/회원가입 | glass-card 폼 · 그라데이션 배경 |
| 📝 노트 편집 | TipTap 에디터 · 툴바 · 접속자 · ID 복사 |
| 💬 댓글 패널 | 댓글 목록 · 해결 토글 · 입력 |
| 🕐 버전 패널 | 버전 목록 · 수동 저장 · 복원 |
| 👥 협업 | 커서 라벨 · 접속자 아바타 · 동기화 상태 |

---

## ▶️ 로컬 실행

### 📋 사전 요구사항

- Node.js 18+
- Docker Desktop (Redis)

### 🚀 개발 모드

```powershell
# Redis
docker compose up -d

# 환경 변수
cp .env.example .env.local

# 개발 서버 (Next.js + WS)
npm install
npm run dev
```

| 서비스 | URL |
| --- | --- |
| 🌐 앱 | http://localhost:3000 |
| 🔌 WebSocket/API | ws://localhost:1234 |

### 🔐 환경 변수 (로컬)

```env
REDIS_URL=redis://localhost:6379
WS_PORT=1234
NEXT_PUBLIC_WS_URL=ws://localhost:1234
JWT_SECRET=your-dev-secret
```

---

## 🌐 배포 (Docker)

### 🐳 프로덕션 실행

```powershell
# .env.production 작성 (선택)
# NEXT_PUBLIC_WS_URL=ws://YOUR_HOST:1234
# JWT_SECRET=your-production-secret

docker compose -f docker-compose.prod.yml up --build -d
```

| 서비스 | 포트 |
| --- | --- |
| 🌐 Next.js | 3000 |
| 🔌 WebSocket/API | 1234 |
| 🗄️ Redis | 내부 (6379) |

### ☁️ 외부 서버 배포 시

| 설정 | 값 |
| --- | --- |
| `NEXT_PUBLIC_WS_URL` | `ws://서버IP또는도메인:1234` (빌드 시 반영) |
| `JWT_SECRET` | 임의의 긴 비밀키 |
| 방화벽 | 3000, 1234 포트 개방 |

> ⚠️ `NEXT_PUBLIC_WS_URL`은 **Docker 빌드 시점**에 포함됩니다. 변경 시 `--build` 재빌드 필요

### 📦 Docker 명령어

```powershell
# 로그 확인
docker logs conote-app-1 -f

# 중지
docker compose -f docker-compose.prod.yml down
```

---

## 🗺️ 로드맵

| 항목 | 상태 |
| --- | --- |
| 🔐 노트별 접근 권한 (비공개/초대) | 🔜 예정 |
| 🌐 Nginx 단일 포트 (3000만 노출) | 🔜 예정 |
| 📡 Redis Pub/Sub 멀티 WS 인스턴스 | 🔜 예정 |
| 🔒 WSS (TLS WebSocket) | 🔜 예정 |
| 📧 이메일 인증 · 비밀번호 재설정 | 🔜 예정 |
| 🔍 노트 검색 | 🔜 예정 |

---

## 🎨 UI 디자인

실제 서비스는 **다크 SaaS 스타일** (인디고·바이올렛 포인트 · glass-card · 그라데이션 배경)로 구성되어 있습니다.

| 요소 | 스타일 |
| --- | --- |
| 🌈 배경 | `#0c0f1a` + 인디고 radial 그라데이션 |
| 🃏 카드 | glass-card · `backdrop-blur` · 은은한 border |
| 💜 강조색 | indigo-400 ~ violet-400 그라데이션 |
| ✍️ 에디터 | 중앙 paper 레이아웃 · Pretendard · 넓은 여백 |
| 🟢 상태 | emerald (연결됨) · amber (동기화 중) |
| 👤 커서 | 사용자별 색상 · collaboration-cursor 라벨 |

▶️ `npm run dev` → http://localhost:3000 또는 Docker 배포 → http://localhost:3000

---

## 📚 포트폴리오 어필 포인트

| 영역 | 내용 |
| --- | --- |
| ⚡ 실시간 | WebSocket + Yjs Sync/Awareness 프로토콜 직접 구현 |
| 🧩 동시성 | CRDT 기반 Optimistic UI · 충돌 없는 병합 |
| 🏗️ 시스템 | Next.js + WS 서버 + Redis 관심사 분리 |
| 💾 영속화 | debounce 저장 · 빈 문서 덮어쓰기 방지 · 버전 스냅샷 |
| 🔐 인증 | JWT + bcrypt · 사용자-노트 연결 |
| 🐳 DevOps | Docker multi-stage · Compose prod stack |
| 🐛 문제해결 | sync race condition · Redis resilience · SSR 이슈 |
