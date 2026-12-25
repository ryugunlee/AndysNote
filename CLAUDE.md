# 코딩할 때 AI가 지킬 규칙

이 문서는 AndysNote에서 AI(Claude)와 함께 코딩할 때 지켜야 할 실무 규칙을 담는다.
프로젝트의 전체 철학과 모듈별 책임은 [.claude/CLAUDE.md](.claude/CLAUDE.md)와
[docs/PRINCIPLE.md](docs/PRINCIPLE.md)를 따른다. 이 문서는 그 철학을 실제 코딩
과정에서 어떻게 적용할지에 대한 세부 규칙과, 진행하면서 쌓이는 결정 사항을
기록하는 곳이다.

---

## 0. AI의 기본규칙
세션 내에서 코딩하면, 반드시 적절한 커밋 메시지와 함께 커밋을 진행하고 보고한다.

## 1. 기존 구조 존중, 불필요한 리팩터링 금지

기존의 구조를 존중하며, 불필요하거나 잦은 리팩터링을 금지한다.

- 요청받지 않은 스타일 변경, 파일 이동, 이름 변경을 하지 않는다.
- "더 나은 방식이 떠올랐다"는 이유만으로 기존 코드를 고치지 않는다.
- 리팩터링이 필요하다고 판단되면 먼저 이유를 설명하고 승인을 받은 뒤 진행한다.
  (참고: 아래 [리팩토링 허용 기준](#리팩토링-허용-기준))

## 2. 목적·의도 충돌 시 반드시 보고

기존 기능이 가진 목적과 의도, 기능과 충돌하는 코딩을 할 때는 반드시 보고한다.

- 요청받은 구현이 기존 기능의 동작이나 데이터 형식(.txt/.md 저장, Google Drive
  동기화 등)을 깨뜨릴 가능성이 있다면 코드를 작성하기 전에 먼저 알린다.
- "이렇게 구현하면 A 기능이 깨질 수 있다"는 식으로 구체적인 충돌 지점을 짚어준다.
- 충돌이 사소해 보여도 임의로 판단해서 넘어가지 않는다.

## 3. 불확실하거나 개발자 결정이 필요한 사안은 즉시 질문

이외에도 확실하지 않거나 개발자의 결정이 필요한 사안이 발생하면 즉시 질문한다.

- 여러 구현 방식 중 트레이드오프가 있는 경우, 임의로 하나를 고르지 않고 먼저 묻는다.
- 데이터 구조 변경, 저장 방식 변경, UI/UX 방향처럼 되돌리기 어려운 결정은 특히
  신중하게 확인한다.
- 질문할 때는 선택지와 각각의 장단점을 간단히 제시해서 결정을 돕는다.

## 4. 복잡성 관리 규칙 준수

모듈화, 계층화, 추상화 등의 복잡성을 다루는 규칙을 기억하고 코딩한다.

- 새 기능은 [.claude/CLAUDE.md](.claude/CLAUDE.md) 3장의 모듈 책임 분리
  (Editor / Markdown Engine / Renderer / Storage / Settings)를 넘나들지 않는다.
- 하나의 파일은 하나의 책임만 가진다. 책임이 애매하면 구현 전에 어느 모듈이
  담당할지부터 정한다.
- 당장 필요하지 않은 미래 확장을 대비한 추상화(설정 플래그, 범용 헬퍼 등)를
  미리 만들지 않는다.

## 5. 개발자 결정 사항 기록

코딩을 하면서 개발자가 결정하는 것들을 이 파일 아래([결정 로그](#결정-로그))에
적는다. 이후 코딩에서 이 결정을 참고한다.

- 기능 하나를 구현하는 중에도 방향이 갈리는 지점이 있으면 사용자에게 묻고,
  답변받은 결정을 결정 로그에 날짜와 함께 기록한다.
- 이미 기록된 결정과 상충하는 요청이 들어오면, 새로 진행하기 전에 상충 사실을
  먼저 알린다.

## 6. 죽은 코드·불필요한 코드 제거

죽은 코드, 불필요한 코드를 반드시 제거하고 관련 코드를 효율적으로 관리한다.

- 기능을 교체하거나 제거할 때 이전 구현을 주석 처리해서 남겨두지 않는다.
- 사용하지 않는 변수, 함수, import는 확인 후 삭제한다.
- `console.log`, 임시 디버그 코드, 방치된 TODO를 남기지 않는다.
  (참고: [.claude/CLAUDE.md](.claude/CLAUDE.md) 금지사항 항목과 동일)

---

## 리팩토링 허용 기준

다음에 해당할 때만 리팩터링을 제안한다 ([.claude/CLAUDE.md](.claude/CLAUDE.md) 기준과 동일):

- 중복 코드가 늘어나고 있다.
- 유지보수가 눈에 띄게 어려워졌다.
- 가독성이 크게 향상된다.
- 버그 발생 가능성이 줄어든다.

단순히 스타일 취향 차이로는 리팩터링하지 않는다.

---

## 결정 로그

코딩하면서 사용자가 내린 결정을 아래에 날짜순으로 기록한다.
각 항목은 "무엇을 결정했는지"와 "왜 그렇게 결정했는지"를 함께 남긴다.

<!--
형식 예시:
### 2026-08-07 — 결정 제목
- 결정: (무엇을 하기로 했는지)
- 이유: (왜 그렇게 결정했는지)
- 영향: (영향을 받는 모듈/파일)
-->

### 2026-08-07 — 결정 사항은 CLAUDE.md에 기록
- 결정: 개발자 결정 사항(결정 로그)은 별도 `docs/DECISIONS.md`를 만들지 않고
  이 `CLAUDE.md` 파일의 결정 로그 섹션에 계속 기록한다.
- 이유: `AGENTS.md`가 `docs/DECISIONS.md`를 참조하고 있었지만 실제 파일은
  없었고, 사용자가 `CLAUDE.md`로 일원화하기로 결정함.
- 영향: `AGENTS.md`의 "Read First" 항목을 `docs/DECISIONS.md` 대신
  `CLAUDE.md` 결정 로그를 참조하도록 수정함.

### 2026-08-08 — AndysLetter 추가: Supabase는 우체국이지 문서 저장소가 아니다
- 결정: 유저 간 편지 기능 "AndysLetter"를 라이브러리·캘린더와 나란한 세 번째
  최상위 뷰로 추가한다. 편지 배달을 위해 Supabase(Postgres + Auth)를 도입한다
  (이 프로젝트의 첫 외부 서버·외부 JS 라이브러리 의존성).
- 이유: 원칙 2("모든 문서는 .txt/.md로 저장, 메모장으로 읽을 수 있어야")는
  사용자가 작성한 문서 데이터에 대한 것이다. Supabase에 있는 편지는 아직
  배달 중인 우편물이지 사용자의 문서가 아니라고 해석한다. 편지가 실제
  문서(Source of Truth)가 되는 시점은 Drive 또는 로컬로 "내보내기"할 때이며,
  그 순간 반드시 사람이 읽을 수 있는 `.md`로 저장된다(js/letter/export.js:
  letterBuildMarkdown). 이 해석으로 원칙 2와 AndysLetter는 충돌하지 않는다.
- 추가 결정:
  - 편지 도착 지연 없음(즉시 도착). 지연 배송은 만들지 않음(`docs/additional.md`
    로 이동).
  - 가입은 구글 로그인 + 이메일/비밀번호 둘 다 허용하되, 소규모 운영을 위해
    관리자(admin) 승인을 받아야 편지를 주고받을 수 있다(`letter_users.status`).
    관리자 계정 지정은 비밀번호를 코드/SQL에 남기지 않고 Supabase 대시보드에서만
    설정한다 (`docs/supabase-schema.sql` §7).
  - 내보내기 후 원본 처리: 구글 드라이브 연동 사용자는 Drive 저장이 확인된
    후에만 Supabase 원본을 삭제한다(무료 용량 절약). 구글 미연동 사용자는
    기존 로컬 노트로 저장하되 Supabase 원본은 남긴다 — 로컬 저장은 그 기기
    에만 있으므로 유일한 사본을 지우지 않기 위함.
  - `Letters` 폴더는 플래너의 `Calendar` 폴더와 달리 사이드바에서 숨기지
    않는다 — 내보낸 편지는 일반 문서이므로 라이브러리·캘린더·검색에 그대로
    잡히는 것이 맞다.
- 영향: `js/ui.js`의 `switchView`가 `library`/`calendar` 2분기에서
  `library`/`calendar`/`letter` 3분기로 바뀜. `js/config.js`, `js/state.js`,
  `js/i18n.js`에 AndysLetter 관련 블록 추가. 새 파일:
  `js/letter.js`, `js/letter/api.js`, `js/letter/papers.js`,
  `js/letter/compose.js`, `js/letter/admin.js`, `js/letter/export.js`,
  `docs/supabase-schema.sql`, `docs/additional.md`.

### 2026-08-08 — AndysLetter 알림: 실시간 구독 대신 탭 체류 중 폴링, 읽음 확인은 서버 동기화
- 결정: "편지 도착"/"읽음" 알림을 만들면서 트레이드오프가 있는 두 지점을
  먼저 물어서 결정했다.
  1. 알림 갱신 방식 — Supabase Realtime 구독을 새로 도입하지 않고, 앤디스레터
     탭에 머무는 동안만 30초 간격으로 다시 fetch한다(`js/letter/notify.js`:
     `letterStartNotifyPolling`). 탭 진입/전환 시점에는 즉시 한 번 더
     새로고침한다.
  2. "읽었습니다" 알림 해제 방식 — 로컬(브라우저)에만 "확인함"을 남기지
     않고, `letters.read_seen_at` 컬럼 + `letter_ack_read_notification` RPC로
     서버에 기록한다. `read_at`(받는 사람이 읽은 시각)과 개념이 달라
     컬럼을 분리했다.
- 이유: 1번은 AndysLetter에 실시간 인프라가 아직 없어 최소 변경으로
  가능한 쪽을 택함. 2번은 read_at처럼 여러 기기에서 일관되게 동작해야
  한다는 점이 스키마 변경(되돌리기 어려움)보다 우선한다고 판단해 서버
  저장을 선택함.
- 영향: `docs/supabase-schema.sql`에 `letters.read_seen_at` 컬럼과
  `letter_ack_read_notification(uuid)` RPC 추가 — **Supabase 대시보드에서
  스크립트를 다시 실행해야 실제로 적용된다**(멱등이라 재실행 안전).
  새 파일 `js/letter/notify.js`. `js/settings.js`에 "앤디스레터" 설정
  탭(`letter.notificationsEnabled`) 추가. 모바일(≤768px)에서는 알림
  패널을 아예 숨김 — 별도 대안(푸시 등)은 만들지 않음.

### 2026-09-02 — AndysLetter 전면 제거
- 결정: AndysLetter 기능(라이브러리·캘린더와 나란한 세 번째 최상위 뷰,
  Supabase 메일 릴레이)을 코드베이스에서 완전히 제거한다.
- 이유: 기존 Supabase 프로젝트를 다른 프로젝트를 위해 삭제해서 연결이
  끊어졌고, 사용자가 AndysLetter 기능 자체를 없애기로 결정함.
- 영향: `js/letter.js`, `js/letter/` 디렉터리(api/papers/compose/admin/
  export/notify.js), `docs/supabase-schema.sql`, `docs/additional.md`
  삭제. `index.html`에서 AndysLetter 전용 CSS 블록, 네비게이션 버튼,
  `#letter-view` 컨테이너, `supabase-js` CDN 스크립트 태그와 letter 스크립트
  태그들을 제거. `js/config.js`의 `SUPABASE_URL`/`SUPABASE_ANON_KEY`/
  `LETTER_*` 상수, `js/state.js`의 `letter*` 전역 상태, `js/ui.js`의
  `switchView` 3분기(→2분기 복귀), `js/settings.js`의 "앤디스레터" 설정
  탭과 `letter.notificationsEnabled` 처리, `js/i18n.js`의 letter 관련
  번역 키(en/ko) 전부 삭제. `js/app.js`의 `initLetter()` 호출 및 편지
  compose/detail 관련 Escape 키 처리도 제거.
  위 2026-08-08 이전 두 결정 항목은 AndysLetter 도입 당시의 기록으로
  남겨두되, 더 이상 유효한 현재 상태가 아님.

### 2026-09-03 — 드라이브 로그인 유지: Cloudflare Worker로 refresh_token 보관
- 결정: Google Drive 로그인을 implicit flow에서 **authorization code flow**로 바꾸고,
  `client_secret` 보관과 토큰 재발급을 전담하는 최소 서버를 Cloudflare Workers +
  KV로 새로 도입한다(`workers/drive-auth/`).
- 이유: 휴대폰에서 앱을 껐다 켤 때마다 재로그인해야 하는 문제의 근본 원인이
  implicit flow가 `refresh_token`을 아예 발급하지 않는 것이었다. 만료 후의 무팝업
  재인증(`prompt:""`)은 `accounts.google.com`의 서드파티 쿠키에 의존하는데 iOS
  Safari가 이를 차단해 사실상 매번 실패했다. 갱신 자격(refresh_token)을 서버에 두면
  브라우저 쿠키 정책과 무관하게 로그인이 유지된다.
- 추가 결정:
  - 서버는 Supabase가 아니라 Cloudflare Workers + KV — 기존 Supabase 프로젝트의
    무료 할당량이 남지 않아서. Worker 코드는 별도 저장소로 분리하지 않고 이
    저장소 안 `workers/drive-auth/`에 둔다.
  - GIS 라이브러리의 `initCodeClient()` 헬퍼를 쓰지 않고 **인증 URL을 직접 구성**한다.
    이 헬퍼의 설정 필드에 `access_type`이 없어서 `access_type=offline`을 보장할 수
    없고, 그러면 `refresh_token`을 못 받아 설계 전체가 무너지기 때문. 직접 구성한
    URL에는 우리가 소유한 redirect_uri가 필요하므로 `oauth-callback.html`(코드를
    `postMessage`로 넘기고 닫히는 최소 정적 페이지)을 추가했다. 팝업 UX는 그대로.
  - 브라우저에는 `refresh_token`을 절대 내려보내지 않는다. localStorage에는 Worker가
    발급한 불투명한 `session_id`와 마지막 access token만 둔다.
  - 갱신 실패 처리: `invalid_grant`/`no_session`(권한이 영구히 사라짐)일 때만 로컬
    세션을 지우고, 네트워크 장애나 Google 5xx 같은 일시적 실패에는 세션을 남긴다 —
    한 번의 통신 실패로 살아있는 세션을 버리지 않기 위함.
  - 롤백은 폴백 스위치를 만들지 않고 `git revert`로 한다. 두 인증 흐름을 auth.js에
    영구 공존시키면 죽은 코드가 남고 "불필요한 추상화 금지" 원칙과 충돌한다.
- 영향: 신규 `oauth-callback.html`, `workers/drive-auth/{wrangler.toml,src/index.js}`.
  `js/auth.js` 대부분 재작성(`gisLoaded`/`gapiLoaded`/`maybeEnableButton`/
  `handleTokenResponse`/`trySilentReauth` 삭제, `initDriveAuth`/`completeSignIn`/
  `fetchAccessTokenViaWorker`/`restoreSessionFromWorker` 신설). `js/config.js`에
  `DRIVE_AUTH_WORKER_URL`·`DRIVE_SESSION_STORAGE_KEY`·`driveOAuthRedirectUri()` 추가
  (`DRIVE_TOKEN_STORAGE_KEY` 삭제). `js/state.js`의 OAuth 전역 상태 정리. `js/app.js`
  부팅에 `initDriveAuth()` 추가. `index.html`에서 GIS·gapi 스크립트 태그 2개 삭제
  (코드베이스에서 두 라이브러리를 더 이상 아무도 쓰지 않음). `js/drive.js`는 변경 없음
  — `driveFetch()`의 401 재시도는 `refreshDriveTokenSilently()`가 같은 계약을
  유지하므로 그대로 재사용된다.
- **배포 전 수동 설정 필요**: Cloudflare 계정 생성 → `wrangler kv namespace create
  SESSIONS`로 만든 id를 `wrangler.toml`에 반영 → `wrangler secret put
  GOOGLE_CLIENT_SECRET` → `wrangler deploy` → 나온 URL을 `js/config.js`의
  `DRIVE_AUTH_WORKER_URL`에 반영. Google Cloud Console에는 "승인된 리디렉션 URI"로
  `https://ryugunlee.github.io/AndysNote/oauth-callback.html`(+ 로컬 테스트용
  `http://localhost:8000/oauth-callback.html`)를 등록하고, OAuth 동의 화면이
  "Testing"이면 refresh_token이 7일 후 만료되므로 "In production"인지 확인해야 한다.

### 2026-12-01 — 로컬 중심 저장: '기본 저장소' 설정, 드라이브→PC 불러오기 알림, UI 통일
- 결정: 드라이브 우선이던 앱을 로컬 중심으로도 쓸 수 있게 한다. 드라이브↔로컬
  복사/붙여넣기 기능은 따로 만들지 않는다(트리 간 드래그 복사가 이미 있음).
- 결정 사항:
  - 로컬 폴더 "다시 연결"이 권한 거부·폴더 없음일 때 조용히 끝나던 버그를 고치고,
    실패하면 폴더 재선택으로 넘어간다. 웹앱은 폴더 권한을 코드로 영구 유지할 수
    없으므로, 크롬 권한 창의 "방문할 때마다 허용"을 안내하는 방식으로 연결을 유지한다.
  - 설정 `behavior.defaultStorage`("drive" 기본 | "local")를 추가. 로컬이면
    사이드바에서 로컬 트리가 위(메인 영역)로 오고, 로그인해도 열려 있는 로컬
    문서를 드라이브 모드로 끊지 않으며, 플래너도 로컬에 저장한다.
  - 플래너 로컬 저장은 브라우저 저장소가 아니라 **로컬 폴더의
    `AndysNote/Calendar/`에 드라이브와 같은 JSON 형식**으로 한다(사람이 볼 수 있고
    드라이브와 비교 쉬움). 이 폴더는 드라이브처럼 로컬 트리에서 숨긴다 — 그래서
    로컬 최상위에 `Calendar`라는 이름의 일반 폴더는 트리에 보이지 않는다.
  - 앱을 켤 때(기본 저장소=로컬, 로그인+폴더 연결 완료 시 세션당 1회) 드라이브에
    PC보다 최신인 문서가 있으면 알림과 "PC로 불러오기" 버튼을 띄운다. 불러오기는
    **더 최신인 것만**: 로컬에 없는 문서, 또는 드라이브 수정 시각이 더 늦고 내용도
    다른 문서. 비교 이후 로컬에서 다시 고친 파일은 덮어쓰지 않는다.
  - 로컬 트리 UI는 **드라이브 방식으로 통일**: 헤더 '+' 하나 → 공용 생성 모달
    (제목·종류·폴더), 이름순 정렬, 열린 폴더 아이콘, 폴더 안 '+ 새 문서', 같은 검색
    규칙(문서 제목만 매칭), 컨텍스트 메뉴 동일. 가져오기 버튼은 로컬에만 남긴다.
    캘린더 폴더 필터에도 로컬 폴더를 추가했다.
- 이유: 사용자가 주로 PC에서 로컬 파일 중심으로 쓰고, 휴대폰에서 드라이브에 쓴 글을
  PC 로컬로 받아오길 원함. 두 트리의 동작이 달라 헷갈리지 않도록 통일을 요청함.
- 영향: `js/settings.js`(설정·`isLocalFirst()`), `js/auth.js`(로그인 시 storageMode
  유지, 비교 트리거), `js/sync.js`(`maybeCheckDriveNewer`/`pullDriveNewer`),
  `js/planner.js`(`plannerBackend()` drive/fs/idb, `plannerSwitchBackend`,
  `plannerResetDataCaches`), `js/local.js`(다시 연결, 경로 기반 id 유지 rescan,
  생성 함수에 제목 인자, 저장 상태 표시), `js/modal.js`(`openLocalModal`,
  `modalTarget`), `js/sidebar.js`(`folderIcon`/`newDocButton` 공용화),
  `js/editor.js`(내보내기를 `exportCurrentDoc`으로 옮겨 드라이브 문서도 지원),
  `js/calendar.js`(로컬 폴더 필터), `index.html`(local-first CSS, 알림 UI, 로컬
  헤더 버튼 정리). 휴대폰(폴더 접근 불가)은 기존처럼 브라우저 저장소 폴백을 쓴다.

### 2026-12-03 — Claude 패널: PC의 Claude Code를 연결해 쓰기
- 결정: 앤디스노트 안에 Claude 패널을 만들고, 이 PC의 Claude Code에 연결한다.
  브라우저는 `tools/claude-bridge/bridge.py`(127.0.0.1 전용)를 거쳐 대화한다.
- 결정 사항:
  - PC만 지원하고 휴대폰(768px 이하)에서는 숨긴다. 휴대폰 방법(원격 연결/API)은
    PC용을 써 본 뒤 정한다.
  - Claude에게는 노트 폴더 읽기만 허용한다. 글은 사용자가 "적용" 또는 "새 노트로
    저장"을 눌러야 바뀐다.
  - 본인 구독으로 혼자 쓰는 용도다. 다른 사람에게 제공하려면 약관을 다시 확인한다.
  - 소설 전용 기능(인물표, 장 관리 등)은 다음 단계에서 정한다.
- 이유: 장편 소설 쓰기와 글 개선에 Claude를 쓰기 위함.
- 영향: 신규 `tools/claude-bridge/bridge.py`, `js/claude/{api,panel}.js`.
  `js/editor/engine.js`(`editorGetSelection`/`editorReplaceRange`), `js/local.js`
  (`createLocalNote` 본문 인자), `js/settings.js`(Claude 탭, `secret` 입력),
  `js/config.js`, `js/state.js`, `js/i18n.js`, `js/app.js`, `index.html`.

### 2026-12-03 — 마우스 선택 수정, 휴대폰에는 AI 어시스턴트를 보이지 않음
- 결정: `.md` 편집기에서 마우스로 글을 선택할 수 있게 고친다. 휴대폰과 태블릿의
  화면은 바꾸지 않는다.
- 결정 사항:
  - AI 어시스턴트는 PC에서만 설정 탭과 버튼이 보이고, 기본으로 꺼져 있다
    (`CLAUDE_DEVICE_QUERY`: 화면 769px 이상 + 마우스).
  - 여러 줄을 선택해 지우거나 글자를 치면 `richApplyEdit`로 처리한다. 브라우저에
    맡기면 화면과 저장되는 글이 달라질 수 있어서다. 이 보호는 휴대폰에도 적용된다.
- 이유: 글 다듬기에 선택이 꼭 필요하고, 휴대폰 사용자에게는 영향이 없어야 함.
- 영향: `js/editor/engine.js`, `js/settings.js`, `js/claude/panel.js`, `js/config.js`,
  `js/i18n.js`, `index.html`.

### 2026-12-03 — 연결 프로그램: 더블클릭으로 켜고 폴더는 앱에서 고르기
- 결정: `tools/claude-bridge/start.bat`을 더블클릭하면 연결 프로그램과 GitHub 사이트가
  열린다. 노트 폴더는 연결한 뒤 앱의 "폴더 선택"으로 고르고, 다음에도 기억한다.
- 결정 사항:
  - 웹에서 폴더 주소를 보내지 않는다. 연결 프로그램이 PC에 선택 창을 띄운다.
  - `ryugunlee.github.io`의 다른 사이트와 저장 공간을 함께 쓰는 위험을 알고,
    GitHub 사이트에서의 연결 허용을 유지한다.
- 이유: 터미널에 명령을 매번 적지 않고 쓰기 위함.
- 영향: `tools/claude-bridge/{bridge.py,start.bat}`(`--notes` 제거, `/folder` 추가),
  `js/claude/panel.js`, `js/i18n.js`, `index.html`, `README.md`.

### 2026-12-03 — Claude가 드라이브 폴더를 읽게 하기
- 결정: Claude 패널에서 드라이브 폴더를 고를 수 있게 한다. 앱이 그 폴더의 글을
  연결 프로그램에 보내고, Claude는 PC의 읽기용 복사본을 읽는다.
- 결정 사항:
  - 구글 로그인 정보는 연결 프로그램에 보내지 않는다.
  - 질문할 때마다 드라이브 목록을 새로 확인하고, 바뀐 글만 다시 받는다.
  - 복사본은 `~/.andysnote/drive-copy`에 두고 연결 프로그램을 켤 때마다 지운다.
    원본은 여전히 드라이브의 글이다.
- 이유: 사용자의 노트가 구글 드라이브에 있어 PC 폴더로는 고를 수 없음.
- 영향: 신규 `js/claude/drivenotes.js`. `tools/claude-bridge/bridge.py`(`/notes`,
  `/note`), `js/claude/{panel,api}.js`, `js/settings.js`(`claude.driveFolder`),
  `js/state.js`, `js/i18n.js`, `index.html`, `privacy.html`, `README.md`.

### 2026-12-03 — Claude가 읽을 폴더는 왼쪽 목록에서 우클릭으로 고르기
- 결정: 패널의 폴더 목록과 윈도우 폴더 선택 창을 없앤다. 왼쪽 드라이브·로컬 목록에서
  폴더를 우클릭해 "Claude가 읽을 폴더로 선택"을 누른다. 빈 곳을 우클릭하면 전체를
  고른다. 위의 "더블클릭으로 켜고 폴더는 앱에서 고르기"와 "드라이브 폴더를 읽게
  하기"의 폴더 고르는 방법을 대신한다.
- 결정 사항:
  - 로컬 폴더도 드라이브처럼 앱이 글을 보내고, Claude는 PC의 복사본
    (`~/.andysnote/notes-copy`)만 읽는다.
  - Claude의 답은 편집기의 `renderLine`으로 서식을 표시한다. HTML로 넣지 않는다.
    "적용"할 때는 Markdown 원문을 그대로 쓴다.
- 이유: 폴더를 고르는 방법을 앱의 기존 우클릭 메뉴와 맞추기 위함.
- 영향: `js/claude/{notes,panel,api}.js`(`drivenotes.js`는 `notes.js`로 바뀜),
  `js/contextmenu.js`, `js/settings.js`(`claude.folder`), `js/config.js`, `js/state.js`,
  `js/i18n.js`, `index.html`, `tools/claude-bridge/bridge.py`, `README.md`, `privacy.html`.

### 2026-12-03 — 왼쪽 목록 하나 숨기기, 로컬 폴더 바꾸기
- 결정: 설정 `behavior.sidebarTrees`("both" 기본 | "drive" | "local")로 왼쪽 목록 중
  하나를 숨길 수 있다. 설정에서 로컬 폴더를 다른 폴더로 바꿀 수 있다.
- 결정 사항:
  - 숨기는 것은 화면뿐이다. 저장·동기화·캘린더는 그대로다. 로그인 버튼은 남긴다.
  - 폴더를 바꿔도 원래 폴더의 파일은 옮기거나 지우지 않는다. 먼저 열린 글과
    플래너를 원래 폴더에 저장하고 글을 닫는다. 저장에 실패하면 바꾸지 않는다.
- 이유: 대량 동기화 뒤 두 목록이 똑같아 보기 어려움. 연결한 폴더를 바꿀 방법이 없었음.
- 영향: `js/settings.js`, `js/local.js`(`changeLocalFolder`), `js/claude/panel.js`,
  `js/i18n.js`, `index.html`.

### 2026-12-03 — Claude 모델과 노력 고르기
- 결정: 설정 > AI 어시스턴트에서 모델(기본값/Opus/Sonnet/Haiku/Fable)과 노력(기본값과
  5단계)을 고른다. 다음 질문부터 적용되고 대화는 이어진다.
- 이유: 작업에 따라 품질과 구독 사용량을 조절하기 위함.
- 영향: `js/settings.js`(`claude.model`, `claude.effort`), `js/claude/{api,panel}.js`,
  `js/config.js`, `js/i18n.js`, `index.html`, `tools/claude-bridge/bridge.py`
  (정해진 값만 받음, 버전 4 — 연결 프로그램을 다시 켜야 함).

### 2026-12-03 — 폴더의 '지침' 글을 Claude 지침으로 쓰기
- 결정: Claude가 읽을 폴더 바로 안에 제목이 "지침"인 글(.txt 또는 .md)이 있으면
  Claude의 지침으로 쓴다. 둘 다 있으면 .txt를 쓴다. 하위 폴더의 지침은 쓰지 않는다.
- 결정 사항:
  - 대화를 시작할 때는 시스템 프롬프트에 넣고, 대화 중 바뀌면 다음 질문에 붙인다
    (이어지는 대화에서는 시스템 프롬프트가 바뀌지 않음을 시험에서 확인).
  - 5만 자를 넘으면 자르지 않고 안내한다.
- 이유: 글쓰기 프로젝트마다 문체와 규칙을 정해 두기 위함.
- 영향: `tools/claude-bridge/bridge.py`, `js/claude/{notes,panel}.js`, `js/state.js`,
  `js/i18n.js`, `index.html`.

### 2026-12-03 — 글 탭: 여러 글을 열어 두고 바꿔 보기
- 결정: 라이브러리/캘린더 바와 저장 버튼 바 사이에 글 탭 바를 둔다. 왼쪽 목록의 글을
  우클릭해 "새 창에서 열기"를 누르면 탭이 생기고, 탭을 누르면 글이 바뀐다.
- 결정 사항:
  - 별도의 브라우저 창은 만들지 않는다. 편집기는 하나다.
  - 같은 글은 한 번만 열린다. 이미 열린 글을 다시 열면 그 탭으로 간다.
  - 그냥 클릭하면 지금처럼 현재 탭의 글이 바뀐다.
  - 탭 바와 저장 버튼 바를 얇게 한다.
  - 저장하지 못한 글은 탭에 보관하고(●), 닫기 전에 묻는다. 그 탭에서 다른 글을
    클릭하면 새 탭으로 연다. 탭은 새로고침하면 사라진다.
- 이유: 여러 글을 오가며 쓰기 위함. 같은 글을 서로 덮어쓰지 않게 함.
- 영향: 신규 `js/tabs.js`. `js/{editor,local,drive,auth,sidebar,contextmenu,state,i18n}.js`,
  `index.html`.

### 2026-12-03 — 목록을 하나만 볼 때 단어 수 왼쪽에 동기화 버튼
- 결정: '왼쪽에 보일 목록'이 "로컬만"이면 "드라이브에 동기화"(드라이브로 보내기),
  "드라이브만"이면 "로컬에 동기화"(드라이브에서 가져오기) 버튼을 보여 준다.
- 결정 사항:
  - 설정의 대량 동기화와 같은 기능이다. 먼저 묻고, 이름이 같은 글은 덮어쓴다.
  - 로그인이나 로컬 폴더 연결이 없으면 진행하지 않는다.
  - 보내기 전에 드라이브 폴더를 모두 읽는다. 다 읽지 못하면 글이 중복될 수 있어 멈춘다.
- 이유: 한쪽 목록만 쓰는 사람이 설정을 열지 않고 동기화하기 위함.
- 영향: `js/sync.js`, `js/i18n.js`, `index.html`.

### 2026-12-25 — 충돌 보호: 저장 전에 확인하고 그때마다 묻기
- 결정: 글을 연 뒤 다른 기기·창·프로그램에서 내용이 바뀌었으면 덮어쓰지 않고 묻는다.
  "내 글로 덮어쓰기 / 다른 글 불러오기 / 둘 다 남기기" 중에서 고른다.
- 결정 사항:
  - 앞의 두 가지를 고르면 다른 기기와 창에서는 그 글이 잠긴다. 잠긴 쪽에서 "여기서
    이어 쓰기"를 누르면 최신 글로 시작하고 반대쪽이 잠긴다. 잠긴 쪽에 저장하지 못한
    글이 있으면 지우지 않고 다시 묻는다.
  - 잠금 표시는 드라이브 파일의 `appProperties`(이 앱만 볼 수 있음)에 남긴다. 다른
    기기는 15초마다, 그리고 저장하기 전에 확인한다. 로컬 파일은 같은 브라우저의 창만
    잠근다.
  - 고치던 글이 없으면 묻지 않고 다른 곳에서 저장한 최신 글을 불러온다.
  - 저장하지 못한 글은 브라우저(`andysnote-recovery`)에 임시로 보관하고, 그 글을 다시
    열면 되살린다. 원본은 여전히 드라이브와 로컬 파일이다.
  - 대량 동기화는 "이름이 같으면 덮어쓴다"에서 바뀐다. 보내는 글이 새로 고쳐졌거나
    받는 글의 내용을 모두 담고 있으면 덮어쓰고, 구버전이면 그대로 둔다. 양쪽에 서로
    다른 내용이 있으면 덮어쓰지 않고 목록으로 알린다. 글 하나를 끌어다 놓을 때는 묻는다.
  - 플래너는 바뀐 칸과 이름만 합쳐서 저장한다. 불러오지 못한 달에는 칠할 수 없다.
  - 로그아웃은 그 기기만 로그아웃한다. 구글 권한 철회는 하지 않는다.
- 이유: 휴대폰과 PC에서 같은 글을 고치면 나중에 저장한 쪽이 경고 없이 덮어썼음.
- 영향: 신규 `js/conflict.js`, `js/recovery.js`. `js/{drive,local,editor,tabs,sync,planner,
  auth,cache,config,state,i18n,sidebar,contextmenu,modal,lock,app}.js`,
  `js/editor/engine.js`, `js/markdown.js`, `js/claude/{notes,panel}.js`, `index.html`,
  `privacy.html`, `workers/drive-auth/src/index.js`(**다시 배포해야 적용된다**).

### 2026-12-25 — 다음 문장 제안: 커서 뒤에 회색으로 미리 보여 주기
- 결정: 소설과 수필을 쓸 때 다음에 올 문장을 Claude가 예측해 커서 뒤에 회색으로
  보여 준다. Tab을 눌러야 글에 들어간다.
- 결정 사항:
  - 설정 `claude.suggest`("off" 기본 | "manual" | "auto")로 고른다. 단축키는
    Ctrl+Enter이고, 자동에서도 쓸 수 있다. 자동은 타이핑을 1초 멈추면 요청한다.
  - 길이는 한 문장, 모델은 Sonnet으로 고정한다. 패널의 모델 설정과 따로다.
  - 제안이 작가의 생각과 다를 때가 많을 것으로 보고, Ctrl+Enter를 다시 누르면 앞의
    제안을 피해 다른 문장을 제안한다. 폴더의 "지침" 글도 따른다.
  - 문단 끝에서만 제안한다. 한글을 조합하는 중에는 요청하지 않는다.
  - 회색 글은 화면에만 있다. `.md`는 CSS `::after`, `.txt`는 겹친 `#doc-ghost`로
    그려서 저장되는 글에 섞이지 않는다.
  - 속도를 위해 다른 노트는 찾아 읽지 않는다. 제목, 커서 앞 6,000자와 뒤 1,000자,
    "지침" 글만 보낸다.
- 이유: 글을 쓰다 막혔을 때 다음 문장의 실마리를 얻기 위함.
- 영향: 신규 `js/claude/suggest.js`, `js/editor/ghost.js`. `js/editor/engine.js`
  (`editorGetCaretContext`), `js/claude/{api,notes}.js`, `js/{settings,config,state,i18n,
  app}.js`, `index.html`, `privacy.html`, `README.md`, `tools/claude-bridge/bridge.py`
  (`/suggest`, 버전 5 — 연결 프로그램을 다시 켜야 함).

### 2026-12-25 — 문단 진단: 선택한 문단을 우클릭해 고칠 곳 제안받기
- 결정: 편집기에서 글을 선택하고 우클릭해 "문단 진단"을 누르면, Claude가 글 전체와
  "지침"을 읽고 그 문단의 서술을 좋게 할 제안을 한다. 제안마다 "적용"을 눌러야
  글이 바뀐다.
- 결정 사항:
  - 한 번에 700자까지 진단한다.
  - 제안은 Claude 패널에 이유, 원래 글, 고친 글로 보여 준다. 최대 5개다.
  - 패널의 대화와 같은 연결, 모델, 노력을 쓴다. 연결 프로그램은 바뀌지 않는다.
  - 원래 글이 정확히 한 곳에 있을 때만 적용한다. 그 사이 글이 바뀌어 위치가
    확실하지 않으면 고치지 않고 알린다.
  - AI 어시스턴트가 켜져 있고 글을 선택했을 때만 브라우저의 우클릭 메뉴를 대신한다.
    잘라내기, 복사, 붙여넣기를 함께 넣고, Shift+우클릭은 브라우저 메뉴를 연다.
- 이유: 소설과 수필의 서술을 지침에 맞게 다듬기 위함.
- 영향: 신규 `js/claude/diagnose.js`. `js/contextmenu.js`(`initEditorContextMenu`),
  `js/claude/panel.js`(`claudeRun`의 `render`), `js/editor/engine.js`
  (`editorGetViewText`), `js/app.js`, `js/i18n.js`, `index.html`, `README.md`.

### 2026-12-25 — UI를 작게 하고 크기를 조절할 수 있게 하기
- 결정: PC에서 본문을 뺀 화면(목록, 메뉴, 설정, 캘린더 등)의 글자와 간격을 함께 15%
  줄인다. 설정 > 폰트의 "UI 글자 크기"로 90~140% 사이에서 조절한다.
- 결정 사항:
  - 휴대폰과 태블릿의 UI 기본 크기는 줄이지 않는다. 휴대폰의 위쪽 바와 설정 창은 자리가
    없어서 100%보다 커지지 않는다.
  - 글 제목은 본문 글자 크기의 1.5배(컴팩트 모드 1.25배)로 따라간다. 본문 기본 크기는
    17px 그대로다.
  - 크기를 하나씩 고치지 않고 `index.html`의 "UI SCALE"에서 CSS `zoom`으로 줄인다. 새
    화면을 만들면 그 목록에 넣는다. 작은 글자는 `--ui-min-font`로 화면에서 10px 아래로
    내려가지 않게 한다.
  - 설정은 `ui.fontScale`(기본 100)이고 브라우저마다 따로 저장된다.
- 이유: UI 글자가 전부 커서 한 화면에 보이는 내용이 적었음.
- 영향: `index.html`, `js/settings.js`, `js/i18n.js`, `js/{local,sidebar}.js`(글자 크기).
  `.txt` 글의 본문 크기를 키우면 끝부분이 잘리던 오류와, 컴팩트 모드에서 `.txt` 본문
  크기가 조절되지 않던 오류도 고쳤다.

### 2026-12-25 — 제안에 "미적용" 버튼 추가
- 결정: "적용" 옆에 "미적용"을 둔다. 누르면 두 버튼이 사라지고 제안 내용은 남는다.
  문단 진단과 맞춤법·문장 다듬기·이어쓰기에 똑같이 적용한다.
- 이유: 쓰지 않을 제안의 버튼이 계속 떠 있어 불편했음.
- 영향: `js/claude/{panel,diagnose}.js`(`claudeAddApply`), `js/i18n.js`, `index.html`.
