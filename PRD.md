# Product Requirements Document (PRD): Inkwarden — Living Parchment

**Document Purpose:** 기존 웹 게임(SF·슈터·퍼즐·물리 견인)과 완전히 다른 **실시간 프리핸드 서예 잉크 드로잉 액션 디펜스** 장르로, 데스크톱 마우스와 모바일 터치 모두에서 3초 만에 손맛을 전달하고 크레이지게임즈(CrazyGames) QA 독창성 심사와 수익화를 동시에 겨냥한 상세 개발 기획서입니다.  
**Target Platform:** CrazyGames (Desktop Web & Mobile Web, 16:9 Responsive)  
**Target Rating:** PEGI 12  
**Target Tech Stack:** TypeScript + Vite + HTML5 Canvas 2D (Polyline Collision, Mirror-Reflection Raycast, Closed-Loop Polygon Detection) + Web Audio API + CrazyGames HTML5 SDK v3  

## 1. 제품 개요 및 차별화 전략

### 1.1 한 줄 컨셉 (High-Concept Pitch)
**"마법 양피지 위에서 마우스나 손가락으로 직접 장벽·반사경·번개 회로·도화선을 실시간으로 그려 적의 탄막을 튕겨내고, 닫힌 원(봉인진)으로 그림자 군세를 한꺼번에 소멸시키는 프리핸드 드로잉 액션 디펜스."**

### 1.2 시장 차별화 포인트 (Why It Stands Out on CrazyGames)
- **마우스·터치 그 자체가 무기인 독창적 조작:** 버튼 연타나 자동 사격 대신, 플레이어가 **선을 긋는 각도·곡선·속도**가 곧 물리적 반사각, 전류 경로, 폭파 범위가 됩니다.
- **포털 썸네일 압도적 시인성 (Warm Parchment & Sumi-e):** 어두운 네온 배경 일색인 웹 게임 목록 속에서, 따뜻한 **고대 양피지(`#F5EFE0`) + 먹물 흑색(`#1C1917`) + 금박(`#D97706`) + 주홍(`#DC2626`)** 팔레트와 필압이 느껴지는 동적 붓터치(Calligraphy Stroke)로 즉시 시선을 사로잡습니다.
- **데스크톱·모바일 동시 최적화:** 마우스 드래그와 터치 스와이프가 100% 동일한 직관적 조작으로 작동해 모바일 웹 리텐션까지 극대화합니다.
- **초경량 번들:** 절차적 한지/양피지 노이즈 텍스처 + 가변 폭 폴리라인 붓 렌더링 + Web Audio 동양풍 현악·타악·붓질 효과음 합성으로 초기 용량을 **4MB 이하**로 유지합니다.

## 2. 핵심 게임플레이 루프 및 온보딩

### 2.1 실시간 드로잉 전투 루프
화면 중앙의 **등불(Soul Lantern, `100 HP`)**을 향해 사방에서 그림자 정령(Ink Shades)과 투사체가 몰려옵니다. 플레이어는 잉크 게이지(**Inkwell**)를 소비해 화면에 직접 선을 그어 방어하고 반격합니다.
1. **긋기(Draw):** 마우스 좌클릭 드래그(또는 터치 드래그)로 캔버스에 실시간으로 선을 그립니다. 속도가 빠를수록 얇고 날카로운 붓끝, 느릴수록 두껍고 튼튼한 선이 그려집니다.
2. **상호작용(React):**
   - 그려진 **흑먹(Obsidian Ink)** 선은 적의 이동을 막고, 적의 투사체를 **정확한 물리 입사각=반사각**으로 튕겨내 적에게 되돌려줍니다(Parry Reflect).
   - 선을 한 바퀴 닫아 **폐곡선(Sealing Circle)**을 완성하면, 그 안에 갇힌 모든 적이 즉시 봉인·폭발하며 잉크가 대량 회복됩니다.
3. **잉크 증발 및 순환:** 그려진 선은 기본 `5.0초` 동안 유지된 뒤 종이에 스며들듯 페이드아웃됩니다(화면이 지저분해지지 않도록 자연 정리 + 지속적인 손놀림 유도).
4. **챕터 클리어 & 서재 강화:** 웨이브(또는 보스)를 막아내면 **Gold Leaf(금박 재화)**를 획득하고, 서재(**Scriptorium**)에서 붓과 잉크 능력을 영구 업그레이드합니다.

### 2.2 1클릭 즉시 진입 온보딩
- 타이틀 화면은 중앙 등불이 은은하게 타오르는 양피지 캔버스이며, `PLAY` 1클릭으로 **Chapter 01**이 즉시 시작됩니다.
- 시작 2초 뒤 화면 우측에서 느린 붉은 투사체 1발이 날아오며, 등불 앞에 반투명 점선 가이드와 `DRAG TO REFLECT` 3단어 힌트만 표시됩니다. 선을 한 번 그어 투사체를 반사해 적을 처치하는 순간 규칙을 100% 이해합니다.

### 2.3 조작 체계 (Desktop & Mobile)

| 입력 장치 | 선 그리기 | 잉크 전환 (흑먹 / 청뇌 / 주홍) | 잉크 전체 지우기 (환원) | 일시정지 |
| :--- | :--- | :--- | :--- | :--- |
| 데스크톱 | 마우스 좌클릭 드래그 | 키보드 `1` `2` `3`, 마우스 휠, 또는 하단 잉크병 클릭 | `Space` 또는 우클릭 (남은 잉크 30% 환원) | `P` / `Esc` |
| 모바일 터치 | 화면 직접 손가락 드래그 | 하단 대형 잉크병 3개 탭 | 우측 하단 `WIPE` 버튼 | 상단 `\|\|` |

- **필수 처리:** `Space` 및 터치 스크롤/줌 방지(`touch-action: none`, `e.preventDefault()`).

## 3. 3종 마법 잉크, 브러시 및 적 콘텐츠 설계

### 3.1 마법 잉크 3종 (핵심 전략 깊이)

| 잉크 종류 | 색상 | 소모량 | 핵심 물리·전투 메커니즘 | 시너지 콤보 |
| :--- | :--- | :--- | :--- | :--- |
| **Obsidian Ink** (기본 해금) | 먹색 (`#1C1917`) + 금테 | 낮음 | 견고한 물리 장벽. 적 탄막을 **반사각대로 반사(2.5× 데미지)**. 폐곡선 완성 시 내부 적 **봉인 폭발**. | 반사된 탄막이 주홍 잉크에 닿으면 즉시 점화 |
| **Ember Ink** (Ch.03 해금) | 주홍 (`#DC2626`) | 보통 | 바닥에 깔리는 가연성 도화선. 탄막이나 불꽃이 닿으면 선을 따라 고속으로 불길이 번지며 경로 위 적을 **연쇄 화염 폭발**. | 적 이동 경로에 지그재그로 깔고 반사탄으로 점화 |
| **Aether Ink** (Ch.06 해금) | 코발트 (`#2563EB`) | 높음 | 전도체 잉크. 맵에 생성되는 **마나 수정(Mana Pylons)** 2개를 선으로 연결하면 `6초`간 고압 번개 장막을 형성해 통과하는 적을 감전·둔화. | 번개 장막으로 적을 묶은 뒤 흑먹 폐곡선으로 일망타진 |

### 3.2 그림자 적 아키타입 6종 및 보스 3종
- **Wisp:** 빠르고 작은 그림자 점. 장벽에 막히면 갉아먹어 내구도를 깎음.
- **Spitter:** 일정 거리에서 붉은 잉크탄 발사(반사각으로 되돌려 처치하는 핵심 타깃).
- **Lancer:** 1.0초 조준 후 직선 돌진 — 빗면 장벽을 그려 궤도를 꺾어 벽이나 다른 적에게 충돌시키면 즉사.
- **Swarm Weaver:** 이동하면서 작은 Wisp를 소환 — 폐곡선 봉인진으로 한 번에 감싸 처치하는 것이 효율적.
- **Nullifier:** 직선 장벽을 파괴하는 충격파 보유 — Aether 번개 회로 또는 Ember 도화선으로 대응.
- **Mirror Fiend:** 반사된 탄막을 한 번 더 되받아침(핑퐁 패링 쾌감).
- **Boss 1 (Ch.05 — Blot Serpent):** 양피지를 S자로 가로지르는 거대 먹물 뱀. 머리 부위에 반사탄 4회 명중 시 격파.
- **Boss 2 (Ch.10 — Cinder Moth):** 화염 탄막 부채꼴 발사. 곡선 흑먹 반사경으로 탄막을 모아 역공.
- **Boss 3 (Ch.15 — The Great Eraser):** 플레이어가 그린 선을 지우며 접근하는 최종 보스. 격파 시 `SDK.game.happytime()` 호출 및 **Endless Scroll** 해금.

### 3.3 영구 성장(Scriptorium) 및 해금 브러시 3종

| 업그레이드 항목 | 최대 레벨 | 효과 | 비용 공식 (Gold Leaf) |
| :--- | :--- | :--- | :--- |
| **Inkwell Capacity** | 8 | 최대 잉크 보유량 +15% | `60 * (Lv + 1)^1.4` |
| **Ink Flow** | 8 | 초당 잉크 자연 회복량 +12% | `70 * (Lv + 1)^1.45` |
| **Reflect Mastery** | 6 | 탄막 반사 데미지 및 반사 속도 +15% | `80 * (Lv + 1)^1.45` |
| **Seal Resonance** | 6 | 폐곡선 봉인진 폭발 데미지 +20% & 잉크 환급 증가 | `90 * (Lv + 1)^1.5` |
| **Lantern Ward** | 6 | 중앙 등불 최대 HP `100 → 220` | `65 * (Lv + 1)^1.4` |

- **해금 브러시 3종:**
  1. **Calligrapher Brush (기본):** 균형형.
  2. **Twin Nib (500 Gold Leaf):** 선을 그으면 일정 간격으로 평행선 2줄이 동시 생성(강력한 이중 방벽).
  3. **Phoenix Quill (1,200 Gold Leaf):** 모든 반사탄에 화염 속성 자동 부여(Ember 잉크 즉시 점화 가능).

## 4. 타격감 및 시청각 연출("Game Juice")

1. **가변 폭 붓터치 & 먹물 튐:** 포인터 이동 속도에 반비례하는 가변 선 두께 계산 + 급격한 방향 전환 시 미세한 먹물 방울(Ink Droplet) 파티클 비산.
2. **퍼펙트 패리 반사:** 투사체가 닿기 직전 `0.25s` 이내에 선을 그어 막으면 **PERFECT REFLECT!** 황금 섬광 + `40ms` 히트스톱 + 맑은 징(Gong) 화음 재생 + 잉크 25% 즉시 회복.
3. **봉인진 완성 연출:** 선의 끝이 기존 선과 교차해 폐곡선이 닫히는 순간, 내부 다각형 영역이 금박 문양으로 번쩍이며 안쪽으로 수축 폭발합니다.
4. **Web Audio 절차적 사운드:** 붓질 시 미세한 종이 마찰음(Bandpass Noise), 반사 시 맑은 목탁/현악 탄현음(Karplus-Strong 또는 감쇠 사인파), 도화선 연소 시 치직거리는 스파크음, 봉인 폭발 시 깊은 북소리(Taiko Thump) 합성.

## 5. 수익화 및 크레이지게임즈 광고 QA 준수 규격

크레이지게임즈 [Advertisement Requirements](https://docs.crazygames.com/requirements/ads/)를 100% 준수합니다.

### 5.1 광고 배치 매트릭스

| 광고 유형 | 노출 시점 | 조건 및 제한 | 비광고 대안 (필수) |
| :--- | :--- | :--- | :--- |
| **Midgame Ad** | 챕터 클리어 후 `NEXT CHAPTER` 클릭 시 | 2~3챕터마다 자연스러운 전환 지점에 요청(SDK가 최대 3분당 1회 자동 페이싱). 재시도·서재·설정 클릭 시 호출 **절대 금지**. | 해당 없음 |
| **Rewarded Ad #1** | 등불 HP 0 도달 시 (`REKINDLE LANTERN`) | 챕터당 최대 1회(Wave 3 이상에서만 제안). 등불 HP 50% 복구 + 주변 적 소멸. **직후 Midgame 광고 연속 호출 금지.** | `120 Gold Leaf` 소비 또는 동일 스타일의 `END CHAPTER` 버튼 |
| **Rewarded Ad #2** | 챕터/보스 클리어 결과 화면 (`2× GOLD LEAF`) | 클리어 보상 화면에서 1회 제안. | 동일 크기·폰트·색상의 `CLAIM 1×` 버튼 상시 제공 |
| **Rewarded Ad #3** | 서재(Scriptorium) 준비 화면 (`GOLDEN INK BLESSING`) | 챕터 시작 전 일시정지 화면에서만 표시(전투 중 노출 금지). 다음 1챕터 동안 잉크 회복 속도 +30%. | `100 Gold Leaf`로 동일 축복 구매 가능 |

### 5.2 QA 반려 방지 필수 안전장치
- **동등한 선택 UI:** `CLAIM 1×`, `END CHAPTER` 버튼은 보상형 광고 버튼과 동일한 크기·폰트·명도 대비로 즉시 클릭 가능해야 합니다.
- **광고 아이콘 표기:** 모든 보상형 광고 버튼에 비디오 아이콘과 `Ad` 라벨을 명시합니다.
- **전투 중 노출 금지:** 드로잉 전투가 진행되는 캔버스 위에는 보상형 광고 버튼이나 배너를 배치하지 않습니다.
- **Basic Launch & AdBlock 폴백:** 광고 비활성화 또는 `adError` 발생 시 멈춤 없이 즉시 복귀하며, 먹통 버튼이 남지 않도록 `Ad unavailable` 안내와 Gold Leaf 대안 버튼만 노출합니다.
- **광고 요청 중 UI 차단:** `requestAd()` 호출 시점부터 `adFinished`/`adError`까지 입력 차단 스피너를 띄우고 `adStarted`에서 오디오 음소거 및 게임 일시정지, 종료 시 복구합니다.

## 6. UI/UX, 반응형 레이아웃 및 현지화 규격

- **논리 해상도:** `1280 × 720` (16:9). 데스크톱 비전체화면(`821×462`, `907×510`), 전체화면(`1920×1080`), 모바일(`800×450`) 및 `devicePixelRatio: 1`에서 양피지 배경 대비 WCAG 4.5:1 이상 명암비를 확보한 짙은 먹색(`#1C1917`) 굵은 폰트(본문 `18px+`, 버튼 `22px+`)를 사용합니다.
- **HUD 구성:**
  - 상단 좌측: 등불 HP 바, 현재 챕터·웨이브 표시(`CH. 04 — WAVE 2/4`).
  - 상단 우측: 보유 Gold Leaf, **음소거 토글 버튼(필수)**, 일시정지 버튼.
  - 하단 중앙: 잉크 게이지 바(Inkwell) + 3종 잉크병 선택 슬롯(키 번호 `1` `2` `3` 표기).
- **금지 요소:** 커스텀 전체화면 버튼 금지, 외부 게임 링크 및 앱스토어 링크 금지.
- **언어 및 등급:** 영어(English) 기본 필수(`SDK.user.systemInfo.locale` 기반 로케일 감지 및 영어 폴백), 유혈 없는 그림자/먹물 표현으로 **PEGI 12** 준수.

## 7. 기술 아키텍처 및 기하학 드로잉 엔진 스펙

### 7.1 핵심 기하학 알고리즘 (`InkGeometry.ts`)
AI 에이전트가 성능 저하 없이 정확한 드로잉 물리(반사·봉인진·연소)를 구현할 수 있도록 3가지 경량 수학 모듈을 명시합니다.
1. **폴리라인 샘플링 & 가변 폭 렌더링:**
   - 포인터 이동 거리가 `MIN_SEG_LEN = 12px` 이상일 때마다 정점 `(x, y, width, createdAt)` 추가(최대 동시 세그먼트 `240`개 캡으로 60 FPS 보장).
   - 각 세그먼트는 생명주기(`TTL = 5.0s`)와 내구도(`hp`)를 가집니다.
2. **선분-원 충돌 및 거울 반사 (Reflection Raycast):**
   - 투사체의 이동 벡터 $\mathbf{v}$가 흑먹 세그먼트 $(\mathbf{p}_1, \mathbf{p}_2)$와 교차하면 단위 법선 벡터 $\hat{\mathbf{n}}$을 구해 정확히 반사합니다:
     $$\mathbf{v}' = \mathbf{v} - 2(\mathbf{v} \cdot \hat{\mathbf{n}})\hat{\mathbf{n}}$$
   - 세그먼트 생성 후 `0.25s` 이내 반사 시 `isPerfectParry = true` 판정.
3. **폐곡선(Sealing Circle) 감지 & 다각형 내부 판정:**
   - 현재 그리는 선의 최신 세그먼트가 같은 획의 이전 세그먼트(최소 6개 정점 이전)와 교차하면 교차점 사이의 정점 배열로 단순 다각형(Polygon)을 추출합니다.
   - 다각형 면적이 최소 임계치(`2,500 px²`) 이상이면 **Sealing Circle** 발동 → Ray-Casting Point-in-Polygon 알고리즘으로 내부 적을 전부 탐지해 봉인 폭발 처리.
4. **고정 타임스텝 (`1/60s`):** 60Hz, 144Hz, 165Hz 모든 모니터에서 적 이동, 잉크 증발, 연소 전파 속도가 완전히 동일하도록 `FIXED_DT = 1/60`, `MAX_FRAME_DT = 0.05s` 누적기를 사용합니다.

### 7.2 프로젝트 디렉토리 구조
```text
inkwarden-living-parchment/
├── index.html                   # CrazyGames SDK v3 <script> 최상단 로드
├── package.json
├── tsconfig.json
├── vite.config.ts               # base: './' 상대 경로 빌드 필수
├── README.md
├── .gitignore
└── src/
    ├── main.ts                  # SDK.init() -> SaveManager.load() -> Engine.start()
    ├── core/
    │   ├── Engine.ts            # 60Hz Fixed-Timestep + 16:9 ResizeObserver
    │   ├── PointerInput.ts      # 통합 Pointer Events (마우스 + 터치 + 스크롤 방지)
    │   ├── AudioManager.ts      # Web Audio 붓질/반사/북소리 신스 + 음소거 연동
    │   └── SaveManager.ts       # CrazyGames SDK.data 래퍼 + offline localStorage 폴백
    ├── sdk/
    │   └── CrazyGamesAdapter.ts # SDK v3 래퍼 (local / crazygames / disabled / AdBlock)
    ├── game/
    │   ├── InkGeometry.ts       # 폴리라인 샘플링, 선분 반사, 폐곡선·다각형 내부 판정
    │   ├── InkSystem.ts         # 3종 잉크(Obsidian/Ember/Aether) 수명·연소·전류 시뮬레이션
    │   ├── CombatDirector.ts    # 15개 챕터 + 보스 3종 + Endless Scroll 스포너
    │   └── data/                # chapters.ts, enemies.ts, brushes.ts, upgrades.ts, locales.ts
    └── ui/
        ├── ParchmentRenderer.ts # 절차적 양피지 텍스처, 가변 폭 붓터치, 먹물 파티클
        └── ScriptoriumUI.ts     # 서재 업그레이드, 챕터 선택, 결과/광고 스피너 모달
```

## 8. CrazyGames HTML5 SDK v3 연동 명세

[CrazyGames SDK v3 공식 문서](https://docs.crazygames.com/sdk/intro/) 규격을 따릅니다.
1. **초기화:** `<head>` 최상단에 `<script src="https://sdk.crazygames.com/crazygames-sdk-v3.js"></script>` 삽입 후 `await window.CrazyGames.SDK.init()` 완료 대기.
2. **라이프사이클:** 로딩 구간 `loadingStart()` / `loadingStop()`, 전투 드로잉 중 `gameplayStart()`, 서재·일시정지·결과·부활 모달 시 `gameplayStop()`, 보스(Ch.05, 10, 15) 격파 및 최고 기록 경신 시 `happytime()` 호출.
3. **광고 상태 머신:** `SDK.ad.requestAd("midgame" | "rewarded", callbacks)` 호출 즉시 입력 차단 스피너 표시, `adStarted`에서 오디오 음소거 및 시뮬레이션 정지, `adFinished` 및 `adError`에서 해제·복구.
4. **클라우드 세이브:** 키 `inkwarden_save_v1`에 클리어 챕터, 보유 Gold Leaf, 서재 업그레이드 레벨, 해금 브러시, Endless 최고 점수, 음소거 설정을 JSON으로 `SDK.data.setItem()` / `getItem()`에 저장.

## 9. 개발 마일스톤 및 CrazyGames QA 체크리스트

### 9.1 에이전트 구현 마일스톤
1. **Milestone 1 (Calligraphy Physics Core):** Vite + TS 세팅, 60Hz 고정 타임스텝, 양피지 캔버스, 가변 폭 흑먹 붓터치, 투사체 거울 반사 및 폐곡선 봉인진 감지 구현.
2. **Milestone 2 (3 Inks & Enemies):** Ember 도화선 연쇄 연소, Aether 마나 수정 번개 장막, 적 6종 + 보스 3종, 퍼펙트 패리 히트스톱 및 Web Audio 절차적 효과음 구현.
3. **Milestone 3 (15 Chapters & Scriptorium):** 15개 챕터 데이터, Endless Scroll 모드, 서재 업그레이드 및 브러시 3종, 영어/로케일 시스템, 모바일 터치 UI 구현.
4. **Milestone 4 (SDK v3 & QA Hardening):** `CrazyGamesAdapter.ts` 통합, AdBlock/광고 비활성화 폴백 검증, `144Hz` 속도 일관성 및 `821×462` 가독성 검증, `dist/` ZIP 패키징.

### 9.2 최종 QA 통과 체크리스트
- [ ] 초기 다운로드 20MB 이하, 전체 250MB 이하, 파일 수 1,500개 이하, 모든 에셋이 상대 경로(`./`)인가?
- [ ] `60Hz`와 `144Hz` 환경에서 적 속도, 잉크 회복/증발 속도, 도화선 연소 속도가 동일한가?
- [ ] `821×462`, `907×510`, `1920×1080`, `800×450` 화면에서 하단 잉크병 UI와 등불 HUD가 겹치거나 잘리지 않는가?
- [ ] 마우스 드래그와 모바일 터치 드래그 모두 지연이나 브라우저 스크롤 없이 매끄럽게 그려지는가?
- [ ] 1클릭 진입 후 10초 이내에 첫 투사체 반사 쾌감을 경험할 수 있는가?
- [ ] 커스텀 전체화면 버튼, 외부 게임 링크, 앱스토어 링크가 완전히 없는가?
- [ ] 영어 UI가 기본 적용되며 PEGI 12 기준을 충족하는가?
- [ ] AdBlock 활성화 및 Basic Launch(광고 비활성화) 상태에서 멈춤이나 먹통 버튼이 없는가?
- [ ] 보상형 광고의 `CLAIM 1×`, `END CHAPTER` 버튼이 광고 버튼과 동등한 스타일로 즉시 노출되는가?
- [ ] CrazyGames Preview Tool에서 `loadingStart/Stop`, `gameplayStart/Stop`, `requestAd`, `SDK.data` 이벤트가 에러 없이 기록되는가?
