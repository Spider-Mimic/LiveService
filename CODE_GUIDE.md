# BATTLESHIP HTML 데모 — 코드 해설 및 이미지 교체 가이드

클래식 보드게임 **Battleship(배틀쉽)**의 규칙(10×10 좌표판, 5척 함대 배치, 교대 포격, 명중/빗나감/침몰 판정)을 참고하여 제작한 초반 데모입니다.  
별도의 서버나 빌드 도구 없이 `index.html` 파일을 브라우저로 바로 열어서 실행할 수 있습니다.

---

## 1. 폴더 및 파일 구조

```text
battle space/
├── index.html                  # 메인 화면 구조 (헤더, 배치 패널, 2개 보드, 로그)
├── CODE_GUIDE.md               # 현재 문서 (코드 주석 해설 + 이미지 교체 가이드)
├── css/
│   └── style.css               # 레이아웃, 3단 레이어 정렬, 회전 공식, 반응형 스타일
├── js/
│   ├── assets-config.js        # ★ 게임 기본 설정 & 이미지(PNG/JPG) 경로 관리 파일
│   ├── ai.js                   # ★ 알고리즘 기반 상대 AI (무작위 / 탐색&추적 / 확률 밀도)
│   └── game.js                 # 메인 게임 엔진 (배치, 턴 진행, 승패 판정, 화면 렌더링)
└── assets/                     # ★ 임시 삼각형 도형 이미지(.png) 모음 (교체 대상)
    ├── ui_emblem.png           # 상단 타이틀 엠블럼 (160x160)
    ├── board_water.png         # 바다 격자 한 칸 배경 타일 (100x100)
    ├── ship_carrier.png        # 항공모함 5칸 (500x100)
    ├── ship_battleship.png     # 전함 4칸 (400x100)
    ├── ship_cruiser.png        # 순양함 3칸 (300x100)
    ├── ship_submarine.png      # 잠수함 3칸 (300x100)
    ├── ship_destroyer.png      # 구축함 2칸 (200x100)
    ├── marker_hit.png          # 명중 마커 (100x100)
    ├── marker_miss.png         # 빗나감 마커 (100x100)
    └── marker_sunk.png         # 침몰 마커 (100x100)
```

---

## 2. 이미지 소스 교체 방법 (PNG / JPG 커스터마이징)

현재 `assets/` 폴더에는 추후 그래픽 교체를 쉽게 테스트할 수 있도록 **임시 삼각형 도형 기반 `.png` 이미지**가 들어 있습니다.  
원하는 디자인의 `.png` 또는 `.jpg` 파일로 교체하는 방법은 두 가지입니다.

### 방법 A. 같은 파일명으로 덮어쓰기 (코드 수정 불필요)
1. `assets/` 폴더 안의 파일을 원하는 `.png` 이미지로 같은 이름으로 덮어씁니다.  
   (예: `assets/ship_carrier.png` 교체)
2. 브라우저에서 새로고침(`F5` 또는 `Ctrl + F5`)하면 즉시 반영됩니다.

### 방법 B. 새 파일명이나 `.jpg` 확장자 사용하기 (`js/assets-config.js` 수정)
1. 새 이미지를 `assets/` 폴더에 넣습니다. (예: `assets/my_carrier.jpg`)
2. `js/assets-config.js`를 열고 해당 항목의 경로만 수정합니다.

```javascript
// js/assets-config.js 예시
ships: [
  {
    id: 'carrier',
    name: '항공모함 (Carrier)',
    shortName: '항공모함',
    size: 5,
    image: 'assets/my_carrier.jpg', // ← 파일명 또는 확장자(.jpg/.png) 변경
    verticalImage: null             // ← 세로 전용 이미지가 있으면 경로 입력
  }
]
```

### 이미지 제작 시 권장 비율 및 회전 규칙
| 구분 | 파일명 예시 | 권장 가로:세로 비율 | 비고 |
| :--- | :--- | :---: | :--- |
| 바다 타일 / 마커 | `board_water.png`, `marker_*.png` | `1 : 1` (예: `100×100`) | 투명 배경 PNG 권장 (마커) |
| 함선 (가로 기준) | `ship_carrier.png` (5칸) | `칸 수 : 1` (예: `500×100`) | 오른쪽을 향하는 가로 이미지 1장만 준비하면 됨 |
| 세로 함선 (선택) | `verticalImage` 속성 | `1 : 칸 수` (예: `100×500`) | `null`이면 가로 이미지를 자동으로 90도 회전해 표시 |

> **참고:** 경로에 오타가 있거나 이미지 파일이 없을 경우, 화면이 깨지지 않도록 `game.js`의 `createAssetImage()` 함수가 자동으로 임시 CSS 삼각형을 대신 표시하고 브라우저 개발자 도구 콘솔(`F12`)에 경고 메시지를 출력합니다.

---

## 3. 파일별 코드 상세 해설 (주석 설명서)

### 3-1. `index.html` — 화면 구조와 스크립트 로드 순서

- **상단 헤더 (`.top-header`)**
  - `#ui-emblem`: `ASSETS_CONFIG.ui.emblem` 이미지를 표시합니다.
  - `#ai-difficulty`: AI 알고리즘 모드(`random`, `hunt-target`, `probability`)를 선택합니다.
  - `#phase-badge`: 현재 단계(`배치 단계` / `전투 중` / `전투 종료`)를 뱃지로 표시합니다.
- **상태 바 (`.status-bar`) & 결과 배너 (`#result-banner`)**
  - `#status-message`: 현재 플레이어가 해야 할 행동을 안내합니다.
  - `.marker-legend`: `marker_hit`, `marker_miss`, `marker_sunk` 이미지를 그대로 불러와 범례로 보여줍니다.
- **배치 패널 (`#setup-panel`) vs 전투 HUD (`#battle-hud`)**
  - 배치 단계에서는 `#setup-panel`(함선 도크, 회전/랜덤/초기화/전투 시작 버튼)만 보이고, 전투가 시작되면 `#battle-hud`(턴 수, 명중률, 생존 함선 수)로 전환됩니다.
- **보드 2개 (`.boards-stage`)**
  - 좌측 `#player-board-wrapper`: 아군 해역(Ocean Grid). 내 함선과 적이 쏜 마커가 표시됩니다.
  - 우측 `#enemy-board-wrapper`: 적군 레이더(Target Grid). 클릭해서 포격하며, 적이 침몰한 함선만 모습을 드러냅니다.
  - 각 보드의 `.board-viewport` 내부는 **3개 레이어**로 구성됩니다.
    1. `.board-grid` (`z-index: 1`): 10×10 바다 셀 (클릭/호버 이벤트 담당)
    2. `.ship-layer` (`z-index: 2`): 함선 PNG 스프라이트 (`pointer-events: none`으로 클릭 통과)
    3. `.marker-layer` (`z-index: 3`): 명중/빗나감/침몰 PNG 마커 (항상 함선 위에 표시)
- **스크립트 로드 순서 (하단 `<script>`)**
  1. `js/assets-config.js` → 설정/에셋 전역 객체 등록
  2. `js/ai.js` → `BattleshipAI` 클래스 등록
  3. `js/game.js` → 위 두 객체를 참조해 게임 초기화

---

### 3-2. `css/style.css` — 격자 정렬과 함선 90도 회전 원리

- **`--cell-size` CSS 변수**
  - 데스크톱 `42px`, 모바일(520px 이하) `30px`로 정의됩니다.
  - 격자 전체 크기(`calc(var(--cell-size) * 10)`), 함선 위치(`calc(col * var(--cell-size))`), 마커 위치가 모두 같은 변수를 공유하므로 화면 크기가 바뀌어도 1px 오차 없이 정렬됩니다.
- **가로 함선 이미지를 세로로 정확히 회전시키는 수학 공식**
  - 가로 이미지 박스(`width = size × cell`, `height = 1 × cell`)를 왼쪽 위 모서리(`transform-origin: 0 0`) 기준으로 시계 방향 90도 회전하면, X축이 음수 방향(`-cell ~ 0`)으로 돌아갑니다.
  - 따라서 시작 X좌표를 오른쪽으로 한 칸 이동한 `left = (col + 1) * cell`에 둔 뒤 `rotate(90deg)`를 적용하면, 회전 결과가 정확히 `col` 열의 `row ~ row + size - 1` 행을 덮게 됩니다.

---

### 3-3. `js/assets-config.js` — 게임 설정 및 에셋 매니페스트

- `window.GAME_CONFIG`
  - `boardSize`: 보드 크기 (기본 `10`, 10×10)
  - `rowLabels`: 행 좌표 라벨 (`A`~`J`)
  - `aiDelayMs`: 플레이어 사격 후 AI가 응사하기까지의 연출 대기 시간 (기본 `520ms`)
- `window.ASSETS_CONFIG`
  - `ui`, `board`, `markers`, `ships` 네 묶음으로 모든 이미지 경로를 중앙 집중 관리합니다.
  - `game.js`는 파일 경로를 코드에 직접 하드코딩하지 않고 전부 이 객체에서 읽어옵니다.

---

### 3-4. `js/ai.js` — 알고리즘 기반 상대 AI (`BattleshipAI`)

상대 AI는 플레이어의 실제 함선 위치(`playerBoard.grid`)를 **절대 훔쳐보지 않고**, 오직 자신이 쏜 결과(`shotsGrid`: `null | 'miss' | 'hit' | 'sunk'`)와 생존 함선 크기 목록만 보고 판단하는 공정한 알고리즘으로 구현되어 있습니다.

#### 지원하는 3가지 알고리즘 모드

1. **초급 — `random` (무작위 탐색)**
   - `pickRandomUnshot()`: 아직 사격하지 않은 모든 칸을 수집해 그중 무작위로 한 칸을 선택합니다.
2. **중급 (기본) — `hunt-target` (탐색 & 추적 알고리즘)**
   - **Hunt(탐색) 모드**: 아직 미침몰 명중 기록(`activeHits`)이 없을 때 실행됩니다. 가장 작은 함선(구축함)이 2칸이므로, 체스판처럼 `(row + col) % 2 === parity` 조건을 만족하는 칸만 골라 쏘면 전체 칸의 절반만 탐색해도 모든 함선을 반드시 발견할 수 있습니다.
   - **Target(추적) 모드**: 명중(`hit`)이 발생하면 `activeHits`에 좌표를 저장하고 즉시 추적 모드로 전환합니다.
     - `findLineExtensionCandidates()`: 미침몰 명중이 같은 행 또는 같은 열에 2칸 이상 모이면 **가로/세로 축을 감지**하여 양끝 연장선(`min - 1`, `max + 1`)을 최우선 공격합니다.
     - 아직 1칸만 맞았거나 연장선 양끝이 막혔다면(예: 함선 2척이 나란히 붙어 있는 경우), `activeHits`의 상하좌우 미공격 인접 칸을 탐색합니다.
   - **`notifyResult()`의 침몰 정리 로직**: 함선이 침몰(`sunk`)하면 방금 침몰한 함선에 속한 좌표만 `activeHits`에서 제거합니다. 만약 인접한 다른 함선을 먼저 스쳐 맞힌 기록이 남아 있다면 추적 모드를 끊지 않고 이어갑니다.
3. **고급 — `probability` (확률 밀도 히트맵 알고리즘)**
   - `pickByProbability()`: 매 턴마다 `10×10` 점수판(`scores`)을 0으로 초기화한 뒤, 아직 살아남은 아군 함선의 크기(`remainingShipSizes`)를 보드의 모든 가로/세로 위치에 대입해 봅니다.
   - `miss`나 `sunk` 칸과 겹치는 배치는 불가능하므로 건너뜁니다.
   - 가능한 배치라면 해당 배치에 포함된 미공격 칸에 점수를 더합니다. 이때 배치 안에 미침몰 명중(`hit`) 칸이 포함되어 있으면 높은 가중치(`1 + hitOverlap * 28`)를 부여합니다.
   - 모든 시뮬레이션이 끝나면 점수가 가장 높은 칸(함선이 존재할 확률이 수학적으로 가장 높은 칸)을 선택해 공격합니다.

---

### 3-5. `js/game.js` — 메인 게임 엔진 함수 요약

| 구역 | 주요 함수 | 역할 설명 |
| :--- | :--- | :--- |
| **1. 보드/배치 모델** | `createEmptyBoard()` | `grid`(함선 배치), `shots`(사격 기록), `ships`(함선 인스턴스 목록) 초기화 |
| | `canPlaceShip()` / `placeShipOnBoard()` | 보드 경계 이탈 및 기존 함선과 겹침 여부를 검사한 뒤 배치 |
| | `removeShipFromBoard()` | 배치 단계에서 이미 둔 함선을 클릭 시 회수하여 재배치 가능하게 함 |
| | `placeFleetRandomly()` | 5척의 함선을 겹치지 않게 무작위 자동 배치 (플레이어 랜덤 버튼 & AI 배치 공용) |
| **2. 전투 판정** | `applyShot()` | 좌표 사격 결과(`miss` / `hit` / `sunk`)를 계산하고 침몰 시 해당 함선 전체를 `sunk` 처리 |
| | `isFleetDefeated()` | 한쪽 함대의 5척이 모두 침몰했는지 판별 |
| **3. 게임 흐름** | `initGame()` / `resetMatch()` | DOM 생성, 이벤트 연결, 새 게임 상태 초기화 |
| | `startBattle()` | AI 함대를 랜덤 배치하고 `setup` → `battle` 상태로 전환 |
| | `handlePlayerFire()` | 플레이어 포격 처리 → 승리 검사 → `aiDelayMs` 후 `runAiTurn()` 예약 |
| | `runAiTurn()` | `BattleshipAI.chooseShot()` 호출 → 결과 적용 및 `notifyResult()` 피드백 → 패배 검사 |
| | `finishGame()` | 승패 배너 출력, 숨겨진 적 함선 전체 공개 |
| **4. 렌더링** | `renderAll()` | 헤더, 배치 패널, HUD, 함선 레이어, 마커 레이어, 최근 사격 강조, 함대 상태를 일괄 갱신 |
| | `renderShipLayer()` | `revealAll`이 `false`일 때(적 보드 교전 중)는 침몰한 함선만 표시, 게임 종료 시 전체 공개 |
| | `renderMarkerLayer()` | `shots` 배열을 순회하며 `ASSETS.markers[shotState]` PNG 마커를 해당 좌표에 배치 |
| | `createAssetImage()` | 이미지 엘리먼트를 생성하고, 로드 실패 시 삼각형 폴백 UI와 콘솔 경고 제공 |
| **5. 이벤트** | `bindEvents()` | 마우스 호버 미리보기, 클릭 배치/포격, 우클릭 및 `R` 키 회전, 버튼 및 난이도 드롭다운 연결 |

---

## 4. 추후 확장 아이디어

- **사운드 효과 추가**: `applyShot()`의 `miss` / `hit` / `sunk` 분기에 `new Audio('assets/sfx_hit.mp3').play()` 형태로 효과음을 연결할 수 있습니다.
- **애니메이션 스프라이트**: `assets/`의 정적 PNG를 GIF, WebP 애니메이션 또는 CSS 폭발 이펙트로 교체할 수 있습니다.
- **함선 규칙 변형**: `js/assets-config.js`의 `ships` 배열에 새 함선(예: 1칸 정찰정 등)을 추가하면 배치 도크, HUD, AI 확률 계산까지 자동으로 연동됩니다.
