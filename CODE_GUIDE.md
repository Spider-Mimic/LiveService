# BATTLESHIP TOWER — 로그라이크 증강 해전 코드 해설 및 편집 가이드

클래식 보드게임 **Battleship(배틀쉽)** 규칙에 **탑 등반 로그라이크**와 **이중 증강 시스템(라운드 증강 + 적 처치 영구 증강)**을 결합한 HTML 초반 데모입니다.  
별도의 서버나 빌드 도구 없이 `index.html`을 브라우저로 바로 열어 실행할 수 있습니다.

---

## 1. 폴더 및 파일 구조

```text
battle space/
├── index.html                  # 메인 화면 구조 (탑 배너, 증강 트레이, 2개 보드, 드래프트 모달)
├── CODE_GUIDE.md               # 현재 문서 (코드 주석 해설 + 이미지/증강 편집 가이드)
├── css/
│   └── style.css               # 레이아웃, 3단 보드 레이어, 라운드 게이지, 증강 카드 모달 스타일
├── js/
│   ├── assets-config.js        # ★ 이미지(PNG/JPG) 경로 & 함선 규격 설정 파일
│   ├── tower-config.js         # ★ 탑 등반 층별 적 이름 / AI 난이도 / 방어막 설정 파일
│   ├── augments-data.js        # ★ 증강 추가·수정·삭제 전용 데이터 파일 (가장 자주 편집하는 곳)
│   ├── augments-engine.js      # ★ 증강 통합 엔진 (추첨, 액티브 스킬·라운드 효과·패시브 훅 실행)
│   ├── ai.js                   # 알고리즘 기반 상대 AI (무작위 / 탐색&추적 / 확률 밀도)
│   └── game.js                 # 메인 게임 엔진 (탑 진행, 라운드 카운터, 배치/전투/렌더링)
└── assets/                     # ★ 교체 가능한 임시 삼각형 도형 PNG 이미지 16종
    ├── ui_emblem.png           # 상단 타이틀 엠블럼 (160x160)
    ├── board_water.png         # 바다 격자 타일 (100x100)
    ├── ship_carrier.png        # 항공모함 5칸 (500x100)
    ├── ship_battleship.png     # 전함 4칸 (400x100)
    ├── ship_cruiser.png        # 순양함 3칸 (300x100)
    ├── ship_submarine.png      # 잠수함 3칸 (300x100)
    ├── ship_destroyer.png      # 구축함 2칸 (200x100)
    ├── marker_hit.png          # 명중 마커 (100x100)
    ├── marker_miss.png         # 빗나감 마커 (100x100)
    ├── marker_sunk.png         # 침몰 마커 (100x100)
    ├── marker_radar.png        # 레이더 탐지 마커 (100x100)
    ├── marker_shield.png       # 방어막/회피 차단 마커 (100x100)
    ├── aug_strike.png          # 화력 증강 아이콘 (100x100)
    ├── aug_radar.png           # 정찰 증강 아이콘 (100x100)
    ├── aug_shield.png          # 방어 증강 아이콘 (100x100)
    └── aug_utility.png         # 전술/시너지 증강 아이콘 (100x100)
```

---

## 2. 로그라이크 탑 등반 & 증강 게임 규칙

### ① 라운드별 증강 선택 (`roundAugments`)
- 전투 중 **플레이어가 5회, 적 AI가 5회** 공격을 주고받으면(`나 5/5 · 적 5/5`) 1라운드가 완료됩니다.
- 라운드가 끝나는 즉시 **라운드 전술 증강 3지선다 모달**이 뜨며, 1개를 선택해 즉시 적용하거나 전술 스킬(가로 3칸, 세로 3칸, 십자 5칸, 3×3 소나 탐지)을 충전합니다.
- 라운드 카운터는 `0/5`으로 초기화되어 다음 라운드(`라운드 2`, `라운드 3`...)로 이어집니다.

### ② 탑 등반 적 처치 영구 증강 (`towerAugments`)
- 탑은 기본 **1층 ~ 5층(BOSS)**으로 구성되어 있으며, 5층 보스 격파 후에는 **6층 이상 무한 등반**도 가능합니다.
- **한 명의 적 함대를 격파할 때마다** 3지선다 **탑 영구 증강 1개**를 획득하며, 이는 런이 끝날 때까지 모든 다음 층에 영구 중첩 적용됩니다.
- 다음 층으로 올라갈 때는 이전 층에 배치해 둔 아군 함선 진형이 자동 복원되므로 바로 출격하거나 원하는 함선만 빠르게 재배치할 수 있습니다.
- 전투 중 패배하면 런이 종료되며, 도달 층수와 처치 수 요약 후 1층부터 새 런을 시작합니다.

---

## 3. 증강 수정 / 추가 / 삭제 방법 (`js/augments-data.js`)

증강은 앞으로 계속 밸런싱·수정·삭제할 수 있도록 **`js/augments-data.js` 한 파일에 데이터만 따로 분리**해 두었습니다.  
`game.js`나 `augments-engine.js`를 건드리지 않고도 아래처럼 자유롭게 편집할 수 있습니다.

### 1) 증강 삭제 또는 임시 비활성화
- 배열에서 해당 객체 블록을 지우거나, `enabled: false`로 바꾸면 추첨 후보에서 즉시 제외됩니다.

### 2) 라운드 발동 횟수 / 선택지 개수 변경
```javascript
window.AUGMENTS_CONFIG = {
  exchangesPerRound: 5,            // 나와 적이 몇 번씩 공격하면 라운드 증강 발동할지
  draftChoiceCount: 3,             // 증강 선택 시 보여줄 카드 개수
  keepRoundChargesAcrossFloors: false // true로 바꾸면 라운드 스킬 잔탄을 다음 층으로 이월
};
```

### 3) 지원하는 증강 효과 타입 (`effect.type`) 레퍼런스

#### [A] `roundAugments` (라운드 증강용)
| `effect.type` | 필수 속성 | 동작 설명 |
| :--- | :--- | :--- |
| `skill_charge` | `skillId`, `charges` | 전술 스킬(`line_h`, `line_v`, `cross`, `sonar_3x3`) 잔탄 충전 |
| `instant_reveal` | `count` | 숨겨진 적 함선 좌표 `count`칸 즉시 레이더 탐지 |
| `instant_shield` | `amount` | 아군 방어막 `+amount` 즉시 충전 |
| `instant_repair` | `amount` | 침몰하지 않은 피격 칸 `amount`칸 복구 (피격 칸 없으면 방어막 +1) |
| `instant_extra_turn` | `amount` | 이번 턴 추가 공격 기회 `+amount` 즉시 부여 |

#### [B] `towerAugments` (적 처치 / 층 클리어 영구 증강용)
| `effect.type` | 필수 속성 | 동작 설명 |
| :--- | :--- | :--- |
| `passive_start_shield` | `amount` | 매 층 전투 시작 시 아군 방어막 `+amount` 부여 |
| `passive_start_reveal` | `count` | 매 층 전투 시작 시 적 함선 좌표 `count`칸 자동 탐지 |
| `passive_chain_hit` | `chance` | 명중 시 `chance`(0~1) 확률로 인접 미공격 칸 1곳 자동 추가 포격 |
| `passive_extra_turn_on_sunk` | `amount` | 적 함선을 침몰시킬 때마다 즉시 추가 공격 기회 `+amount` 부여 |
| `passive_evasion` | `chance` | 적의 명중 공격을 `chance` 확률로 회피(빗나감 처리) |
| `passive_round_skill` | `skillId`, `charges` | 매 라운드(5교전) 완료 시 지정 스킬 자동 보급 |
| `passive_hit_streak_reveal` | `hitsNeeded`, `revealCount` | 누적 `hitsNeeded`회 명중할 때마다 숨겨진 적 함선 `revealCount`칸 자동 탐지 |
| `passive_start_skill` | `skillId`, `charges` | 매 층 전투 시작 시 지정 스킬 기본 충전 |

---

## 4. 이미지 소스 교체 방법 (PNG / JPG 커스터마이징)

- **방법 A (파일 덮어쓰기):** `assets/` 폴더 안의 `.png` 파일을 같은 이름의 새 이미지로 덮어쓰고 새로고침(`F5`).
- **방법 B (파일명·`.jpg` 확장자 변경):**
  - 함선/마커/바다/엠블럼: `js/assets-config.js`의 경로 수정
  - 증강 카드/스킬 아이콘: `js/augments-data.js` 각 증강의 `icon` 경로 수정
- **권장 비율:**
  - 마커 / 바다 타일 / 증강 아이콘: `1 : 1` (예: `100×100`)
  - 함선(가로 기준): `칸 수 : 1` (예: 5칸 항공모함 `500×100`). `verticalImage`가 `null`이면 세로 배치 시 자동으로 90도 회전됩니다.

---

## 5. 파일별 코드 상세 해설

### 5-1. `js/tower-config.js`
- `TOWER_CONFIG.floors`: 1층~5층의 적 함대 이름(`enemyName`), AI 알고리즘(`aiDifficulty`), 시작 방어막(`enemyStartShield`), 보스 여부(`isBoss`)를 정의합니다.
- `createEndlessFloor(floorNumber)`: 5층 클리어 이후 6층+ 무한 등반 시 층별 적 스펙을 자동 생성합니다.

### 5-2. `js/augments-engine.js`
- **추첨 & 합산**:
  - `getEnabledPool(poolType)` / `rollDraftChoices(poolType, ownedTowerAugments, count)`: 활성 증강 필터링 및 Fisher-Yates 3지선다 추첨 (`maxStacks` 도달 항목 자동 제외)
  - `computePassiveSummary(ownedTowerAugments)`: 보유 중인 모든 영구 증강의 스택을 합산해 패시브 요약 객체 생성
- **액티브 스킬 통합 (`skillHandlers` + `executeSkill` + `getSkillTargetCells`)**:
  - `line_h`, `line_v`, `cross`, `sonar_3x3`의 **범위 계산(`getTargetCells`)과 실제 실행(`execute`)**을 한 객체에 묶어 관리합니다.
- **라운드 증강 즉시 효과 (`roundEffectHandlers` + `applyRoundAugment`)**:
  - `skill_charge`, `instant_reveal`, `instant_shield`, `instant_repair`, `instant_extra_turn` 실행 로직이 한곳에 모여 있습니다.
- **영구 패시브 전투 4개 훅**:
  - `onBattleStart` (개전 방어막·정찰·스킬), `onAfterPlayerShot` (연쇄 유폭·탄착 분석·격침 추가 턴), `onBeforePlayerHit` (회피·방어막 차단), `onRoundComplete` (5교전 라운드 보급)
- **새 효과 타입·스킬 추가 방법**: `game.js`를 수정할 필요 없이 `augments-data.js`에 데이터를 추가하고, 이 파일의 `skillHandlers` / `roundEffectHandlers` / 패시브 훅만 편집하면 됩니다.

### 5-3. `js/ai.js` (`BattleshipAI`)
- `random` (무작위 탐색): 미공격 칸 중 무작위 선택 (1층 기본)
- `hunt-target` (탐색 & 추적): 체스판 패리티 `(r + c) % 2`로 탐색하다 명중 시 `activeHits`를 기반으로 가로/세로 축을 고정해 집중 추적 (2~3층 기본)
- `probability` (확률 밀도 계산): 매 턴 생존 함선 크기를 10×10 보드에 대입해 가장 확률이 높은 칸을 계산해 포격 (4~5층 및 무한층 기본)
- `removeActiveHit(row, col)`: 플레이어가 `[긴급 선체 수리]` 증강으로 피격 칸을 복구했을 때 AI의 추적 목록에서도 해당 좌표를 정리합니다.

### 5-4. `js/game.js`
- **런 상태(`state.run`) vs 층 상태(`state`) 분리**:
  - `state.run`에는 층수(`floor`), 격파 수(`enemiesDefeated`), 영구 증강(`towerAugments`), 직전 함대 진형(`savedPlayerLayout`), 누적 명중 통계가 유지됩니다.
  - `prepareFloorSetup(floorNumber)`가 새 층에 진입할 때 보드와 라운드 카운터만 초기화하고 `state.run`은 그대로 이어받습니다.
- **방어막 / 회피 소프트락 방지 설계**:
  - 방어막이나 회피가 적 명중탄을 막아낼 때는 해당 칸을 `'hit'`으로 바꾸지 않고 `null`(미피격)로 유지하며 순간 플래시(`marker_shield.png`)만 표시합니다. 따라서 방어막이 모두 소진된 뒤에도 적 AI가 정상적으로 아군 함선을 침몰시킬 수 있습니다.
- **라운드 증강 트리거 (`runAiTurn`)**:
  - 플레이어가 공격할 때 `state.playerRoundActions += 1`, AI가 공격할 때 `state.aiRoundActions += 1`을 누적합니다.
  - 두 값이 모두 `AUGMENTS.exchangesPerRound`(기본 5)에 도달하면 카운터를 `0`으로 리셋하고 `openAugmentDraft('round')`를 호출합니다.
- **적 격파 보상 (`handleFloorVictory`)**:
  - `isFleetDefeated(state.aiBoard)`가 `true`가 되면 `openAugmentDraft('tower')`를 호출해 영구 증강 1개를 선택하게 한 뒤 `proceedAfterTowerDraft()`로 다음 층(또는 5층 보스 클리어 화면)으로 진행합니다.
