# Conote — 실시간 협업 노트

WebSocket + Yjs(CRDT) + Redis 기반의 실시간 다중 사용자 협업 노트 애플리케이션입니다.

## 핵심 기능

| 기능 | 설명 | 기술 |
|------|------|------|
| **다중 사용자 동시 편집** | 충돌 없는 실시간 공동 편집 | Yjs CRDT + TipTap |
| **커서 위치 공유** | 다른 사용자의 커서/이름 실시간 표시 | y-protocols Awareness |
| **버전 히스토리** | 자동/수동 스냅샷 저장 및 복원 | Redis + Yjs State Vector |
| **댓글** | 문서에 대한 피드백 스레드 | REST API + Redis |

## 시스템 아키텍처

```
┌─────────────┐     WebSocket      ┌──────────────────┐
│  Next.js    │◄──────────────────►│  WS Server       │
│  (Client)   │                    │  (Yjs Sync)      │
│  TipTap+Yjs │     REST API       │                  │
│             │◄──────────────────►│  Version/Comment │
└─────────────┘                    │  API             │
                                   └────────┬─────────┘
                                            │
                                   ┌────────▼─────────┐
                                   │  Redis           │
                                   │  · Pub/Sub (동기화)│
                                   │  · Doc Persist   │
                                   │  · Snapshots     │
                                   │  · Comments      │
                                   └──────────────────┘
```

### 동시성 처리 (CRDT)

Yjs는 **CRDT(Conflict-free Replicated Data Type)** 를 사용하여 네트워크 지연이나 동시 편집 시에도 데이터 일관성을 보장합니다.

- 각 클라이언트는 로컬에서 즉시 편집 (Optimistic Update)
- 변경 사항은 WebSocket으로 인코딩된 바이너리 업데이트로 전파
- Redis Pub/Sub으로 여러 WS 서버 인스턴스 간 동기화 가능 (수평 확장)

### 실시간 처리

1. **Sync Protocol** — Yjs 문서 상태 동기화 (Step 1/2 + Update)
2. **Awareness Protocol** — 커서 위치, 사용자 정보 브로드캐스트
3. **Redis Pub/Sub** — 멀티 인스턴스 환경에서 업데이트 팬아웃

## 시작하기

### 사전 요구사항

- Node.js 18+
- Docker (Redis용)

### 설치 및 실행

```bash
# 의존성 설치
npm install

# 환경 변수 설정
cp .env.example .env.local

# Redis 실행
docker compose up -d

# 개발 서버 실행 (Next.js + WebSocket 서버)
npm run dev
```

- 프론트엔드: http://localhost:3000
- WebSocket/API 서버: ws://localhost:1234

### 사용 방법

1. 홈에서 **새 노트 만들기** 클릭
2. 생성된 URL을 팀원에게 공유
3. 여러 브라우저/탭에서 동시 접속하여 실시간 편집 확인
4. 사이드 패널에서 댓글 작성 및 버전 히스토리 관리

## 기술 스택

- **Frontend**: Next.js 15, React 19, TipTap, Tailwind CSS
- **실시간 동기화**: WebSocket, Yjs, y-protocols (커스텀 Provider)
- **인프라**: Redis (Pub/Sub, Persistence)
- **언어**: TypeScript

## 프로젝트 구조

```
Conote/
├── src/
│   ├── app/              # Next.js App Router
│   ├── components/       # UI 컴포넌트
│   ├── hooks/            # 협업 훅
│   └── lib/              # 설정/유틸
├── server/
│   ├── index.ts          # HTTP + WebSocket 서버
│   ├── yjs-server.ts     # Yjs 동기화 로직
│   └── redis.ts          # Redis 영속성/버전/댓글
└── docker-compose.yml    # Redis
```

## 포트폴리오 어필 포인트

- **실시간 처리**: WebSocket 기반 양방향 통신, Awareness 프로토콜
- **동시성**: CRDT 기반 충돌 해결, Optimistic UI
- **시스템 설계**: Redis Pub/Sub을 통한 수평 확장 가능한 아키텍처, 관심사 분리(WS 서버 / API / 클라이언트)
