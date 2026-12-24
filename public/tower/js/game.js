/* ==========================================================================
   BATTLESHIP ROGUELIKE - 메인 게임 엔진 (탑 등반 + 라운드/층별 증강 통합)
   --------------------------------------------------------------------------
   게임 흐름:
   1) setup      : 현재 층(1F~) 아군 함선 배치 (2층부터는 이전 배치 자동 유지)
   2) battle     : 교대 포격 진행
                   - 나와 적이 각각 5번씩 선택(교전)할 때마다 [라운드 증강 1개] 선택
   3) draft      : 라운드 증강 또는 층 클리어(영구 탑 증강) 3지선다 모달 대기
   4) floorclear : 보스 층(5F) 클리어 시 무한 등반(6F+) 또는 새 런 선택
   5) gameover   : 패배 시 탑 등반 기록 요약 및 1층부터 재도전
   ========================================================================== */

(function () {
  'use strict';

  const CONFIG = window.GAME_CONFIG;
  const ASSETS = window.ASSETS_CONFIG;
  const TOWER = window.TOWER_CONFIG;
  const AUGMENTS = window.AUGMENTS_CONFIG;
  const AUG_ENGINE = window.AugmentEngine;
  const BOARD_SIZE = CONFIG.boardSize;

  /* ------------------------------------------------------------------------
     DOM 요소 캐싱
     ------------------------------------------------------------------------ */
  const dom = {
    uiEmblem: document.getElementById('ui-emblem'),
    legendHitImg: document.getElementById('legend-hit-img'),
    legendMissImg: document.getElementById('legend-miss-img'),
    legendSunkImg: document.getElementById('legend-sunk-img'),
    legendRadarImg: document.getElementById('legend-radar-img'),
    legendShieldImg: document.getElementById('legend-shield-img'),

    aiDifficulty: document.getElementById('ai-difficulty'),
    phaseBadge: document.getElementById('phase-badge'),
    statusMessage: document.getElementById('status-message'),

    /* 탑 등반 상태 바 */
    towerFloorTitle: document.getElementById('tower-floor-title'),
    towerEnemyDesc: document.getElementById('tower-enemy-desc'),
    towerEnemyBadge: document.getElementById('tower-enemy-badge'),
    towerProgressNodes: document.getElementById('tower-progress-nodes'),

    /* 라운드 증강 카운터 & 방어막 표시 */
    roundNumberLabel: document.getElementById('round-number-label'),
    roundPlayerPips: document.getElementById('round-player-pips'),
    roundAiPips: document.getElementById('round-ai-pips'),
    roundCounterText: document.getElementById('round-counter-text'),
    roundGaugeHint: document.getElementById('round-gauge-hint'),

    /* 보유 증강 트레이 */
    towerAugmentsTray: document.getElementById('tower-augments-tray'),
    roundAugmentsTray: document.getElementById('round-augments-tray'),

    /* 결과 배너 (탑 정복 / 런 실패) */
    resultBanner: document.getElementById('result-banner'),
    resultTitle: document.getElementById('result-title'),
    resultSummary: document.getElementById('result-summary'),
    btnContinueEndless: document.getElementById('btn-continue-endless'),
    btnPlayAgain: document.getElementById('btn-play-again'),

    /* 배치 패널 */
    setupPanel: document.getElementById('setup-panel'),
    setupFloorNote: document.getElementById('setup-floor-note'),
    shipDock: document.getElementById('ship-dock'),
    btnRotate: document.getElementById('btn-rotate'),
    btnRandom: document.getElementById('btn-random'),
    btnResetSetup: document.getElementById('btn-reset-setup'),
    btnStartBattle: document.getElementById('btn-start-battle'),

    /* 전투 HUD */
    battleHud: document.getElementById('battle-hud'),
    statFloor: document.getElementById('stat-floor'),
    statShields: document.getElementById('stat-shields'),
    statAccuracy: document.getElementById('stat-accuracy'),
    statPlayerAlive: document.getElementById('stat-player-alive'),
    statAiAlive: document.getElementById('stat-ai-alive'),
    btnNewRun: document.getElementById('btn-new-run'),

    /* 액티브 전술 스킬 바 */
    skillBar: document.getElementById('skill-bar'),

    /* 보드 2개 */
    playerColLabels: document.getElementById('player-col-labels'),
    playerRowLabels: document.getElementById('player-row-labels'),
    playerGrid: document.getElementById('player-grid'),
    playerShipLayer: document.getElementById('player-ship-layer'),
    playerMarkerLayer: document.getElementById('player-marker-layer'),
    playerFleetStatus: document.getElementById('player-fleet-status'),

    enemyColLabels: document.getElementById('enemy-col-labels'),
    enemyRowLabels: document.getElementById('enemy-row-labels'),
    enemyGrid: document.getElementById('enemy-grid'),
    enemyShipLayer: document.getElementById('enemy-ship-layer'),
    enemyMarkerLayer: document.getElementById('enemy-marker-layer'),
    enemyFleetStatus: document.getElementById('enemy-fleet-status'),

    /* 증강 선택 모달 */
    augmentModal: document.getElementById('augment-modal'),
    augmentModalBadge: document.getElementById('augment-modal-badge'),
    augmentModalTitle: document.getElementById('augment-modal-title'),
    augmentModalSubtitle: document.getElementById('augment-modal-subtitle'),
    augmentCards: document.getElementById('augment-cards'),

    battleLog: document.getElementById('battle-log')
  };

  /* ------------------------------------------------------------------------
     게임 전역 상태 객체
     ------------------------------------------------------------------------ */
  const state = {
    phase: 'setup',            // 'setup' | 'battle' | 'boss_clear' | 'gameover'
    turn: 'player',            // 'player' | 'ai'
    isBusy: false,
    orientation: 'horizontal',
    selectedShipId: ASSETS.ships[0].id,
    hoverCell: null,
    enemyHoverCell: null,

    /* 탑 등반 런(Run) 영구 상태 */
    run: {
      floor: 1,
      enemiesDefeated: 0,
      towerAugments: [],       // [{ id, stacks, def }]
      savedPlayerLayout: null, // 다음 층 이동 시 이전 함선 배치 자동 복원용
      totalShots: 0,
      totalHits: 0
    },

    /* 현재 층 전투 상태 */
    floorInfo: null,
    playerBoard: null,
    aiBoard: null,
    ai: null,
    aiTimerId: null,

    roundNumber: 1,
    playerRoundActions: 0,
    aiRoundActions: 0,
    extraPlayerTurns: 0,
    hitStreakCounter: 0,

    playerShield: 0,
    enemyShield: 0,
    enemyRadarPings: new Set(),
    shieldFlashes: [],         // [{ owner: 'player'|'enemy', row, col, id }]

    /* 액티브 스킬 잔탄 & 현재 선택 모드 */
    skillCharges: {},          // { line_h: 0, line_v: 0, cross: 0, sonar_3x3: 0 }
    selectedSkillId: null,     // null이면 기본 1칸 포격
    roundAugmentsPicked: [],   // 이번 층에서 고른 라운드 증강 기록

    /* 증강 선택 모달 상태 */
    pendingDraft: null,        // null | { type: 'round'|'tower', choices: [...] }

    lastPlayerShot: null,
    lastAiShot: null
  };

  /* ========================================================================
     1. 보드 데이터 모델 및 함선 배치 유틸리티
     ======================================================================== */

  function createEmptyBoard() {
    return {
      grid: Array.from({ length: BOARD_SIZE }, () => Array(BOARD_SIZE).fill(null)),
      shots: Array.from({ length: BOARD_SIZE }, () => Array(BOARD_SIZE).fill(null)),
      ships: []
    };
  }

  function getShipCoords(row, col, size, orientation) {
    const coords = [];
    for (let i = 0; i < size; i++) {
      const r = orientation === 'vertical' ? row + i : row;
      const c = orientation === 'horizontal' ? col + i : col;
      coords.push({ row: r, col: c });
    }
    return coords;
  }

  function canPlaceShip(board, row, col, size, orientation) {
    const coords = getShipCoords(row, col, size, orientation);
    return coords.every(({ row: r, col: c }) => {
      const inBounds = r >= 0 && r < BOARD_SIZE && c >= 0 && c < BOARD_SIZE;
      return inBounds && board.grid[r][c] === null;
    });
  }

  function placeShipOnBoard(board, shipDef, row, col, orientation) {
    if (!canPlaceShip(board, row, col, shipDef.size, orientation)) {
      return false;
    }

    const cells = getShipCoords(row, col, shipDef.size, orientation);
    const shipInstance = {
      id: shipDef.id,
      name: shipDef.name,
      shortName: shipDef.shortName,
      size: shipDef.size,
      image: shipDef.image,
      verticalImage: shipDef.verticalImage,
      row,
      col,
      orientation,
      cells,
      hits: 0,
      sunk: false
    };

    cells.forEach(({ row: r, col: c }, index) => {
      board.grid[r][c] = { shipId: shipDef.id, partIndex: index };
    });

    board.ships.push(shipInstance);
    return true;
  }

  function removeShipFromBoard(board, shipId) {
    const index = board.ships.findIndex((s) => s.id === shipId);
    if (index === -1) return null;

    const [removed] = board.ships.splice(index, 1);
    removed.cells.forEach(({ row, col }) => {
      board.grid[row][col] = null;
    });

    return removed;
  }

  function placeFleetRandomly(board) {
    board.grid = Array.from({ length: BOARD_SIZE }, () => Array(BOARD_SIZE).fill(null));
    board.ships = [];

    for (const shipDef of ASSETS.ships) {
      let placed = false;
      let attempts = 0;

      while (!placed && attempts < 300) {
        attempts++;
        const orientation = Math.random() < 0.5 ? 'horizontal' : 'vertical';
        const row = Math.floor(Math.random() * BOARD_SIZE);
        const col = Math.floor(Math.random() * BOARD_SIZE);
        placed = placeShipOnBoard(board, shipDef, row, col, orientation);
      }
    }
  }

  function restoreSavedLayout(board, layout) {
    if (!Array.isArray(layout) || layout.length === 0) return false;
    let allPlaced = true;

    for (const entry of layout) {
      const shipDef = ASSETS.ships.find((s) => s.id === entry.id);
      if (!shipDef) continue;
      const ok = placeShipOnBoard(board, shipDef, entry.row, entry.col, entry.orientation);
      if (!ok) allPlaced = false;
    }

    return allPlaced && board.ships.length === ASSETS.ships.length;
  }

  function formatCoord(row, col) {
    return `${CONFIG.rowLabels[row]}-${col + 1}`;
  }

  function getFloorInfo(floorNumber) {
    const defined = TOWER.floors.find((f) => f.floor === floorNumber);
    if (defined) return defined;
    return TOWER.createEndlessFloor(floorNumber);
  }

  function resolveFloorAiDifficulty(floorInfo) {
    const override = dom.aiDifficulty.value;
    if (override && override !== 'auto') {
      return override;
    }
    return floorInfo.aiDifficulty;
  }

  /* ========================================================================
     2. 공격 처리, 방어막/회피, 정찰 및 수리 로직
     ======================================================================== */

  function applyShot(board, row, col) {
    if (board.shots[row][col] !== null) {
      return null;
    }

    const occupant = board.grid[row][col];

    if (!occupant) {
      board.shots[row][col] = 'miss';
      return { outcome: 'miss' };
    }

    board.shots[row][col] = 'hit';
    const targetShip = board.ships.find((s) => s.id === occupant.shipId);
    targetShip.hits += 1;

    if (targetShip.hits >= targetShip.size) {
      targetShip.sunk = true;
      targetShip.cells.forEach(({ row: r, col: c }) => {
        board.shots[r][c] = 'sunk';
      });
      return {
        outcome: 'sunk',
        ship: targetShip,
        sunkShipCells: targetShip.cells
      };
    }

    return {
      outcome: 'hit',
      ship: targetShip
    };
  }

  function revealRandomEnemyShipCells(count) {
    const candidates = [];

    for (const ship of state.aiBoard.ships) {
      if (ship.sunk) continue;
      for (const cell of ship.cells) {
        const key = `${cell.row},${cell.col}`;
        if (
          state.aiBoard.shots[cell.row][cell.col] === null &&
          !state.enemyRadarPings.has(key)
        ) {
          candidates.push(cell);
        }
      }
    }

    const revealed = [];
    for (let i = 0; i < count && candidates.length > 0; i++) {
      const idx = Math.floor(Math.random() * candidates.length);
      const [picked] = candidates.splice(idx, 1);
      state.enemyRadarPings.add(`${picked.row},${picked.col}`);
      revealed.push(picked);
    }

    return revealed;
  }

  function repairDamagedPlayerCells(amount) {
    const damaged = [];

    for (const ship of state.playerBoard.ships) {
      if (ship.sunk) continue;
      for (const cell of ship.cells) {
        if (state.playerBoard.shots[cell.row][cell.col] === 'hit') {
          damaged.push({ ship, row: cell.row, col: cell.col });
        }
      }
    }

    let repairedCount = 0;
    for (let i = 0; i < amount && damaged.length > 0; i++) {
      const idx = Math.floor(Math.random() * damaged.length);
      const [item] = damaged.splice(idx, 1);
      state.playerBoard.shots[item.row][item.col] = null;
      item.ship.hits = Math.max(0, item.ship.hits - 1);
      if (state.ai) {
        state.ai.removeActiveHit(item.row, item.col);
      }
      repairedCount += 1;
    }

    return repairedCount;
  }

  function triggerShieldFlash(owner, row, col) {
    const flashId = `${Date.now()}-${Math.random()}`;
    state.shieldFlashes.push({ owner, row, col, id: flashId });
    renderMarkerLayer(dom.playerMarkerLayer, state.playerBoard, 'player');
    renderMarkerLayer(dom.enemyMarkerLayer, state.aiBoard, 'enemy');

    window.setTimeout(() => {
      state.shieldFlashes = state.shieldFlashes.filter((f) => f.id !== flashId);
      renderMarkerLayer(dom.playerMarkerLayer, state.playerBoard, 'player');
      renderMarkerLayer(dom.enemyMarkerLayer, state.aiBoard, 'enemy');
    }, 950);
  }

  function isFleetDefeated(board) {
    return board.ships.length > 0 && board.ships.every((ship) => ship.sunk);
  }

  function getAliveShipsCount(board) {
    return board.ships.filter((ship) => !ship.sunk).length;
  }

  function getRunAccuracy() {
    if (state.run.totalShots === 0) return 0;
    return Math.round((state.run.totalHits / state.run.totalShots) * 100);
  }

  /* ========================================================================
     3. 게임 초기화 & 탑 등반 층 전환
     ======================================================================== */

  function initGame() {
    applyStaticAssets();
    buildBoardStructure(dom.playerColLabels, dom.playerRowLabels, dom.playerGrid, 'player');
    buildBoardStructure(dom.enemyColLabels, dom.enemyRowLabels, dom.enemyGrid, 'enemy');
    bindEvents();
    startNewRun();
  }

  function applyStaticAssets() {
    dom.uiEmblem.src = ASSETS.ui.emblem;
    dom.legendHitImg.src = ASSETS.markers.hit;
    dom.legendMissImg.src = ASSETS.markers.miss;
    dom.legendSunkImg.src = ASSETS.markers.sunk;
    dom.legendRadarImg.src = ASSETS.markers.radar;
    dom.legendShieldImg.src = ASSETS.markers.shield;
  }

  function startNewRun() {
    clearPendingAiTimer();

    state.run = {
      floor: 1,
      enemiesDefeated: 0,
      towerAugments: [],
      savedPlayerLayout: null,
      totalShots: 0,
      totalHits: 0
    };

    state.skillCharges = createEmptySkillCharges();
    dom.battleLog.innerHTML = '';
    addLog('새로운 탑 등반 런이 시작되었습니다! 1층 출격을 준비하세요.', 'system');

    prepareFloorSetup(1);
  }

  function createEmptySkillCharges() {
    const charges = {};
    Object.keys(AUGMENTS.skills || {}).forEach((id) => {
      charges[id] = 0;
    });
    return charges;
  }

  function clearPendingAiTimer() {
    if (state.aiTimerId !== null) {
      window.clearTimeout(state.aiTimerId);
      state.aiTimerId = null;
    }
  }

  function prepareFloorSetup(floorNumber) {
    clearPendingAiTimer();

    state.run.floor = floorNumber;
    state.floorInfo = getFloorInfo(floorNumber);
    state.phase = 'setup';
    state.turn = 'player';
    state.isBusy = false;
    state.pendingDraft = null;
    state.hoverCell = null;
    state.enemyHoverCell = null;
    state.selectedSkillId = null;
    state.lastPlayerShot = null;
    state.lastAiShot = null;

    state.roundNumber = 1;
    state.playerRoundActions = 0;
    state.aiRoundActions = 0;
    state.extraPlayerTurns = 0;
    state.hitStreakCounter = 0;
    state.playerShield = 0;
    state.enemyShield = state.floorInfo.enemyStartShield || 0;
    state.enemyRadarPings = new Set();
    state.shieldFlashes = [];
    state.roundAugmentsPicked = [];

    if (!AUGMENTS.keepRoundChargesAcrossFloors) {
      state.skillCharges = createEmptySkillCharges();
    }

    state.playerBoard = createEmptyBoard();
    state.aiBoard = createEmptyBoard();
    state.ai = new window.BattleshipAI(
      BOARD_SIZE,
      resolveFloorAiDifficulty(state.floorInfo)
    );

    // 2층 이상에서는 이전 층에 배치했던 함대 진형을 자동 복원
    const restored = restoreSavedLayout(state.playerBoard, state.run.savedPlayerLayout);
    if (restored) {
      state.selectedShipId = null;
    } else {
      state.selectedShipId = ASSETS.ships[0].id;
    }

    addLog(
      `=== [${state.floorInfo.title}] ${state.floorInfo.enemyName} 조우 준비 ===`,
      'system'
    );
    renderAll();
  }

  function startBattle() {
    if (state.playerBoard.ships.length < ASSETS.ships.length) {
      return;
    }

    // 다음 층 편의성을 위해 현재 함선 배치 저장
    state.run.savedPlayerLayout = state.playerBoard.ships.map((ship) => ({
      id: ship.id,
      row: ship.row,
      col: ship.col,
      orientation: ship.orientation
    }));

    placeFleetRandomly(state.aiBoard);
    state.ai.setDifficulty(resolveFloorAiDifficulty(state.floorInfo));
    state.ai.reset();

    state.phase = 'battle';
    state.turn = 'player';
    state.isBusy = false;
    state.hoverCell = null;
    state.enemyHoverCell = null;

    // 탑 영구 증강의 전투 시작 효과 일괄 적용
    applyBattleStartPassives();

    addLog(
      `${state.floorInfo.title} 전투 개시! (${AUGMENTS.exchangesPerRound}회씩 교전 시 라운드 증강 획득)`,
      'system'
    );
    renderAll();
  }

  function applyBattleStartPassives() {
    const passives = AUG_ENGINE.computePassiveSummary(state.run.towerAugments);

    if (passives.startShield > 0) {
      state.playerShield += passives.startShield;
      addLog(`[영구 증강] 전투 시작 방어막 +${passives.startShield} 적용`, 'augment');
    }

    if (passives.startReveal > 0) {
      const cells = revealRandomEnemyShipCells(passives.startReveal);
      if (cells.length > 0) {
        const list = cells.map((c) => formatCoord(c.row, c.col)).join(', ');
        addLog(`[영구 증강] 선제 정찰 드론이 적 좌표(${list})를 탐지했습니다!`, 'augment');
      }
    }

    Object.entries(passives.startSkills).forEach(([skillId, charges]) => {
      if (charges > 0) {
        addSkillCharge(skillId, charges);
        const skillDef = AUG_ENGINE.getSkillDefinition(skillId);
        if (skillDef) {
          addLog(`[영구 증강] 개전 보급: [${skillDef.shortName}] +${charges}`, 'augment');
        }
      }
    });
  }

  function addSkillCharge(skillId, amount) {
    state.skillCharges[skillId] = (state.skillCharges[skillId] || 0) + amount;
  }

  /* ========================================================================
     4. 플레이어 사격 & 스킬 발동
     ======================================================================== */

  function handleEnemyGridClick(row, col) {
    if (
      state.phase !== 'battle' ||
      state.turn !== 'player' ||
      state.isBusy ||
      state.pendingDraft
    ) {
      return;
    }

    // 1) 소나 스캔 스킬(턴 소모 없음) 처리
    if (state.selectedSkillId === 'sonar_3x3') {
      executeSonarSkill(row, col);
      return;
    }

    // 2) 일반 포격 또는 광역 공격 스킬 처리
    const skillId = state.selectedSkillId;
    const targets = AUG_ENGINE.getSkillTargetCells(skillId, row, col, BOARD_SIZE);
    const validTargets = targets.filter(
      (pt) => state.aiBoard.shots[pt.row][pt.col] === null
    );

    if (validTargets.length === 0) {
      return;
    }

    if (skillId) {
      state.skillCharges[skillId] = Math.max(0, (state.skillCharges[skillId] || 0) - 1);
      const skillDef = AUG_ENGINE.getSkillDefinition(skillId);
      addLog(
        `플레이어 [스킬: ${skillDef ? skillDef.shortName : skillId}] → ${formatCoord(row, col)} 일제 포격!`,
        'augment'
      );
      state.selectedSkillId = null;
    }

    const passives = AUG_ENGINE.computePassiveSummary(state.run.towerAugments);
    let anyShipSunk = false;
    const hitCoordsThisAction = [];

    for (const pt of validTargets) {
      const outcome = resolveSinglePlayerShot(pt.row, pt.col);
      if (outcome === 'hit' || outcome === 'sunk') {
        hitCoordsThisAction.push(pt);
      }
      if (outcome === 'sunk') {
        anyShipSunk = true;
      }
    }

    // [영구 증강] 연쇄 유폭 탄두: 명중 시 확률적으로 인접 미공격 칸 1곳 자동 추가 포격
    if (passives.chainHitChance > 0 && hitCoordsThisAction.length > 0 && !isFleetDefeated(state.aiBoard)) {
      if (Math.random() < passives.chainHitChance) {
        const origin = hitCoordsThisAction[Math.floor(Math.random() * hitCoordsThisAction.length)];
        const neighbors = [
          { row: origin.row - 1, col: origin.col },
          { row: origin.row + 1, col: origin.col },
          { row: origin.row, col: origin.col - 1 },
          { row: origin.row, col: origin.col + 1 }
        ].filter(
          (n) =>
            n.row >= 0 &&
            n.row < BOARD_SIZE &&
            n.col >= 0 &&
            n.col < BOARD_SIZE &&
            state.aiBoard.shots[n.row][n.col] === null
        );

        if (neighbors.length > 0) {
          const bonus = neighbors[Math.floor(Math.random() * neighbors.length)];
          addLog(
            `[영구 증강] 연쇄 유폭 발동! ${formatCoord(bonus.row, bonus.col)} 자동 추가 타격!`,
            'augment'
          );
          const chainOutcome = resolveSinglePlayerShot(bonus.row, bonus.col);
          if (chainOutcome === 'sunk') {
            anyShipSunk = true;
          }
        }
      }
    }

    // [영구 증강] 탄착 분석 컴퓨터: 누적 N회 명중마다 자동 정찰
    if (
      passives.hitStreakThreshold > 0 &&
      hitCoordsThisAction.length > 0 &&
      !isFleetDefeated(state.aiBoard)
    ) {
      state.hitStreakCounter += hitCoordsThisAction.length;
      while (state.hitStreakCounter >= passives.hitStreakThreshold) {
        state.hitStreakCounter -= passives.hitStreakThreshold;
        const found = revealRandomEnemyShipCells(passives.hitStreakReveal);
        if (found.length > 0) {
          const txt = found.map((c) => formatCoord(c.row, c.col)).join(', ');
          addLog(`[영구 증강] 탄착 분석 완료 → 적 좌표(${txt}) 추가 탐지!`, 'augment');
        }
      }
    }

    // [영구 증강] 격침 추진 오버클럭: 함선 침몰 시 추가 공격 턴 획득
    if (anyShipSunk && passives.extraTurnOnSunk > 0 && !isFleetDefeated(state.aiBoard)) {
      state.extraPlayerTurns += passives.extraTurnOnSunk;
      addLog(
        `[영구 증강] 격침 추진 발동! 추가 공격 기회 +${passives.extraTurnOnSunk} 획득!`,
        'augment'
      );
    }

    state.playerRoundActions += 1;

    // 적 함대 전멸 판정 -> 층 클리어 보상(영구 탑 증강 1개 선택)
    if (isFleetDefeated(state.aiBoard)) {
      handleFloorVictory();
      return;
    }

    // 추가 공격 기회가 있으면 플레이어 턴 유지
    if (state.extraPlayerTurns > 0) {
      state.extraPlayerTurns -= 1;
      addLog('추가 공격 기회 발동! 한 번 더 포격할 수 있습니다.', 'augment');
      renderAll();
      return;
    }

    // AI 턴으로 전환
    state.turn = 'ai';
    state.isBusy = true;
    renderAll();

    state.aiTimerId = window.setTimeout(runAiTurn, CONFIG.aiDelayMs);
  }

  function resolveSinglePlayerShot(row, col) {
    if (state.aiBoard.shots[row][col] !== null) return null;

    state.run.totalShots += 1;
    state.lastPlayerShot = { row, col };

    const coordText = formatCoord(row, col);
    const occupant = state.aiBoard.grid[row][col];

    // 적 방어막이 존재하고 함선 칸을 명중시킨 경우 방어막이 흡수
    if (occupant && state.enemyShield > 0) {
      state.enemyShield -= 1;
      triggerShieldFlash('enemy', row, col);
      addLog(
        `플레이어 → ${coordText} 적 방어막에 차단됨! (적 남은 방어막: ${state.enemyShield})`,
        'system'
      );
      return 'shielded';
    }

    // 해당 칸에 있던 레이더 핑 제거
    state.enemyRadarPings.delete(`${row},${col}`);

    const result = applyShot(state.aiBoard, row, col);
    if (!result) return null;

    if (result.outcome === 'miss') {
      addLog(`플레이어 → ${coordText} 빗나감 (MISS)`, 'normal');
    } else if (result.outcome === 'hit') {
      state.run.totalHits += 1;
      addLog(`플레이어 → ${coordText} 명중! (IT'S A HIT!)`, 'hit');
    } else if (result.outcome === 'sunk') {
      state.run.totalHits += 1;
      addLog(
        `플레이어 → ${coordText} 적 ${result.ship.shortName}(${result.ship.size}칸) 격침!`,
        'sunk'
      );
    }

    return result.outcome;
  }

  function executeSonarSkill(row, col) {
    state.skillCharges.sonar_3x3 = Math.max(0, (state.skillCharges.sonar_3x3 || 0) - 1);
    state.selectedSkillId = null;

    const area = AUG_ENGINE.getSkillTargetCells('sonar_3x3', row, col, BOARD_SIZE);
    let detectedCount = 0;

    for (const pt of area) {
      const hasShip = Boolean(state.aiBoard.grid[pt.row][pt.col]);
      const unshot = state.aiBoard.shots[pt.row][pt.col] === null;
      if (hasShip && unshot) {
        state.enemyRadarPings.add(`${pt.row},${pt.col}`);
        detectedCount += 1;
      }
    }

    addLog(
      `[소나 탐지] ${formatCoord(row, col)} 중심 3×3 스캔 완료 → 적 함선 ${detectedCount}칸 포착! (턴 유지)`,
      'augment'
    );
    renderAll();
  }

  /* ========================================================================
     5. AI 턴 & 라운드 증강 판정 (기본 5교전)
     ======================================================================== */

  function runAiTurn() {
    state.aiTimerId = null;
    if (state.phase !== 'battle') return;

    const remainingPlayerShipSizes = state.playerBoard.ships
      .filter((ship) => !ship.sunk)
      .map((ship) => ship.size);

    const shot = state.ai.chooseShot(state.playerBoard.shots, remainingPlayerShipSizes);
    if (!shot) {
      state.isBusy = false;
      state.turn = 'player';
      renderAll();
      return;
    }

    const coordText = formatCoord(shot.row, shot.col);
    const modeTag = state.ai.getLastModeLabel();
    const occupant = state.playerBoard.grid[shot.row][shot.col];
    const passives = AUG_ENGINE.computePassiveSummary(state.run.towerAugments);

    state.lastAiShot = { row: shot.row, col: shot.col };

    let blockedByDefense = false;

    if (occupant) {
      // 1) 회피 기동 증강 판정
      if (passives.evasionChance > 0 && Math.random() < passives.evasionChance) {
        blockedByDefense = true;
        state.ai.notifyResult(shot.row, shot.col, { outcome: 'miss' });
        triggerShieldFlash('player', shot.row, shot.col);
        addLog(
          `[영구 증강] 회피 기동 성공! 적 AI [${modeTag}]의 ${coordText} 포격을 회피했습니다!`,
          'augment'
        );
      } else if (state.playerShield > 0) {
        // 2) 아군 방어막 흡수 판정
        blockedByDefense = true;
        state.playerShield -= 1;
        state.ai.notifyResult(shot.row, shot.col, { outcome: 'miss' });
        triggerShieldFlash('player', shot.row, shot.col);
        addLog(
          `[방어막] 적 AI [${modeTag}]의 ${coordText} 명중탄을 차단했습니다! (남은 방어막: ${state.playerShield})`,
          'augment'
        );
      }
    }

    if (!blockedByDefense) {
      const result = applyShot(state.playerBoard, shot.row, shot.col);
      state.ai.notifyResult(shot.row, shot.col, result);

      if (result.outcome === 'miss') {
        addLog(`적 AI [${modeTag}] → ${coordText} 빗나감`, 'normal');
      } else if (result.outcome === 'hit') {
        addLog(`적 AI [${modeTag}] → ${coordText} 아군 함선 피격!`, 'hit');
      } else if (result.outcome === 'sunk') {
        addLog(
          `적 AI [${modeTag}] → ${coordText} 아군 ${result.ship.shortName}(${result.ship.size}칸) 침몰!`,
          'sunk'
        );
      }
    }

    state.aiRoundActions += 1;

    // 패배 판정
    if (isFleetDefeated(state.playerBoard)) {
      finishRunDefeat();
      return;
    }

    state.isBusy = false;
    state.turn = 'player';

    // ★ 라운드 증강 조건 확인: 나와 적이 설정된 횟수(기본 5회)씩 선택(교전) 완료 시 발동
    const needed = AUGMENTS.exchangesPerRound || 5;
    if (state.playerRoundActions >= needed && state.aiRoundActions >= needed) {
      state.playerRoundActions = 0;
      state.aiRoundActions = 0;
      state.roundNumber += 1;

      // 매 라운드 완료 보급형 영구 증강 발동
      Object.entries(passives.roundSkills).forEach(([skillId, charges]) => {
        if (charges > 0) {
          addSkillCharge(skillId, charges);
          const skillDef = AUG_ENGINE.getSkillDefinition(skillId);
          if (skillDef) {
            addLog(
              `[영구 증강] 라운드 보급선: [${skillDef.shortName}] +${charges} 자동 보급!`,
              'augment'
            );
          }
        }
      });

      openAugmentDraft('round');
      return;
    }

    renderAll();
  }

  /* ========================================================================
     6. 증강 선택 모달 (라운드 증강 & 탑 층 클리어 영구 증강)
     ======================================================================== */

  function openAugmentDraft(draftType) {
    const choices = AUG_ENGINE.rollDraftChoices(
      draftType,
      state.run.towerAugments,
      AUGMENTS.draftChoiceCount
    );

    if (choices.length === 0) {
      // 모든 증강이 비활성화되었거나 최대 중첩인 경우 안전하게 진행
      if (draftType === 'tower') {
        proceedAfterTowerDraft();
      } else {
        renderAll();
      }
      return;
    }

    state.pendingDraft = {
      type: draftType,
      choices
    };

    renderAll();
  }

  function selectAugmentChoice(augmentDef) {
    if (!state.pendingDraft || !augmentDef) return;

    const draftType = state.pendingDraft.type;
    state.pendingDraft = null;

    if (draftType === 'round') {
      applyRoundAugment(augmentDef);
      renderAll();
      return;
    }

    if (draftType === 'tower') {
      addTowerAugment(augmentDef);
      proceedAfterTowerDraft();
    }
  }

  function applyRoundAugment(augmentDef) {
    state.roundAugmentsPicked.push(augmentDef);
    const eff = augmentDef.effect || {};

    switch (eff.type) {
      case 'skill_charge':
        addSkillCharge(eff.skillId, eff.charges || 1);
        addLog(`[라운드 증강] ${augmentDef.name} 획득! 하단 전술 스킬에서 선택해 사용하세요.`, 'augment');
        break;

      case 'instant_reveal': {
        const revealed = revealRandomEnemyShipCells(eff.count || 1);
        const coords = revealed.map((c) => formatCoord(c.row, c.col)).join(', ');
        addLog(
          revealed.length > 0
            ? `[라운드 증강] ${augmentDef.name} 발동 → 적 함선 좌표(${coords}) 포착!`
            : `[라운드 증강] ${augmentDef.name} 발동 (탐지 가능한 미발견 좌표 없음)`,
          'augment'
        );
        break;
      }

      case 'instant_shield':
        state.playerShield += eff.amount || 1;
        addLog(
          `[라운드 증강] ${augmentDef.name} 발동 → 아군 방어막 +${eff.amount || 1} (현재 ${state.playerShield})`,
          'augment'
        );
        break;

      case 'instant_repair': {
        const repaired = repairDamagedPlayerCells(eff.amount || 1);
        if (repaired > 0) {
          addLog(`[라운드 증강] ${augmentDef.name} 발동 → 아군 피격 부위 ${repaired}칸 수리 완료!`, 'augment');
        } else {
          state.playerShield += 1;
          addLog(`[라운드 증강] ${augmentDef.name} → 수리할 피격 부위가 없어 방어막 +1 대체 지급!`, 'augment');
        }
        break;
      }

      case 'instant_extra_turn':
        state.extraPlayerTurns += eff.amount || 1;
        addLog(
          `[라운드 증강] ${augmentDef.name} 발동 → 이번 턴 추가 공격 기회 +${eff.amount || 1} 획득!`,
          'augment'
        );
        break;

      default:
        addLog(`[라운드 증강] ${augmentDef.name} 선택`, 'augment');
        break;
    }
  }

  function addTowerAugment(augmentDef) {
    const existing = state.run.towerAugments.find((item) => item.id === augmentDef.id);
    if (existing) {
      existing.stacks += 1;
    } else {
      state.run.towerAugments.push({
        id: augmentDef.id,
        stacks: 1,
        def: augmentDef
      });
    }

    addLog(`[탑 영구 증강 획득] ${augmentDef.name} — 다음 층부터 영구 적용됩니다!`, 'sunk');
  }

  function handleFloorVictory() {
    clearPendingAiTimer();
    state.isBusy = false;
    state.run.enemiesDefeated += 1;

    addLog(
      `=== ${state.floorInfo.title} [${state.floorInfo.enemyName}] 격파 완료! 영구 증강을 선택하세요. ===`,
      'sunk'
    );

    // 적 1명 격파할 때마다 영구 탑 증강 1개 획득
    openAugmentDraft('tower');
  }

  function proceedAfterTowerDraft() {
    const finalDefinedFloor = TOWER.floors[TOWER.floors.length - 1].floor;

    // 5층 보스 최초 정복 시 축하 배너 + 무한 등반 선택 제공
    if (state.run.floor === finalDefinedFloor) {
      state.phase = 'boss_clear';
      dom.resultBanner.classList.remove('defeat');
      dom.resultTitle.textContent = '★ 탑 정복 성공! 심해 제독 기함을 격파했습니다! ★';
      dom.resultSummary.textContent =
        `5층 보스 클리어 · 총 격파 ${state.run.enemiesDefeated}회 · 보유 영구 증강 ${getTotalTowerStacks()}개 · 누적 명중률 ${getRunAccuracy()}%`;
      dom.btnContinueEndless.classList.remove('hidden');
      renderAll();
      return;
    }

    // 다음 층으로 이동
    prepareFloorSetup(state.run.floor + 1);
  }

  function finishRunDefeat() {
    clearPendingAiTimer();
    state.phase = 'gameover';
    state.isBusy = false;
    state.pendingDraft = null;

    dom.resultBanner.classList.add('defeat');
    dom.resultTitle.textContent = `탑 등반 실패 — ${state.run.floor}층 (${state.floorInfo.enemyName})에서 격침`;
    dom.resultSummary.textContent =
      `처치한 적 ${state.run.enemiesDefeated}명 · 획득한 영구 증강 ${getTotalTowerStacks()}개 · 누적 명중률 ${getRunAccuracy()}%`;
    dom.btnContinueEndless.classList.add('hidden');

    addLog(
      `=== ${state.run.floor}층에서 아군 함대가 전멸했습니다. 적 함대 배치가 공개됩니다. ===`,
      'hit'
    );
    renderAll();
  }

  function getTotalTowerStacks() {
    return state.run.towerAugments.reduce((sum, item) => sum + item.stacks, 0);
  }

  /* ========================================================================
     7. 배치 단계 인터랙션
     ======================================================================== */

  function selectNextUnplacedShip() {
    const placedIds = new Set(state.playerBoard.ships.map((s) => s.id));
    const nextShip = ASSETS.ships.find((s) => !placedIds.has(s.id));
    state.selectedShipId = nextShip ? nextShip.id : null;
  }

  function toggleOrientation() {
    state.orientation = state.orientation === 'horizontal' ? 'vertical' : 'horizontal';
    renderSetupControls();
    renderPlacementPreview();
  }

  function handlePlayerGridClick(row, col) {
    if (state.phase !== 'setup') return;

    const existing = state.playerBoard.grid[row][col];
    if (existing) {
      const removed = removeShipFromBoard(state.playerBoard, existing.shipId);
      if (removed) {
        state.selectedShipId = removed.id;
        state.orientation = removed.orientation;
        renderAll();
      }
      return;
    }

    if (!state.selectedShipId) return;
    const shipDef = ASSETS.ships.find((s) => s.id === state.selectedShipId);
    if (!shipDef) return;

    const placed = placeShipOnBoard(
      state.playerBoard,
      shipDef,
      row,
      col,
      state.orientation
    );

    if (placed) {
      selectNextUnplacedShip();
      renderAll();
    }
  }

  /* ========================================================================
     8. DOM 생성 및 렌더링 파이프라인
     ======================================================================== */

  function buildBoardStructure(colEl, rowEl, gridEl, owner) {
    colEl.innerHTML = '';
    rowEl.innerHTML = '';
    gridEl.innerHTML = '';

    for (let i = 0; i < BOARD_SIZE; i++) {
      const colLabel = document.createElement('span');
      colLabel.textContent = String(i + 1);
      colEl.appendChild(colLabel);

      const rowLabel = document.createElement('span');
      rowLabel.textContent = CONFIG.rowLabels[i];
      rowEl.appendChild(rowLabel);
    }

    for (let r = 0; r < BOARD_SIZE; r++) {
      for (let c = 0; c < BOARD_SIZE; c++) {
        const cell = document.createElement('div');
        cell.className = 'cell';
        cell.dataset.row = String(r);
        cell.dataset.col = String(c);
        cell.dataset.owner = owner;
        cell.style.backgroundImage = `url("${ASSETS.board.waterTile}")`;
        gridEl.appendChild(cell);
      }
    }
  }

  function renderAll() {
    renderTowerHeader();
    renderHeaderAndStatus();
    renderSetupControls();
    renderHudAndRoundGauge();
    renderSkillBar();
    renderAugmentTrays();
    renderAugmentModal();

    renderShipLayer(dom.playerShipLayer, state.playerBoard, true);
    renderShipLayer(
      dom.enemyShipLayer,
      state.aiBoard,
      state.phase === 'gameover' || state.phase === 'boss_clear'
    );

    renderMarkerLayer(dom.playerMarkerLayer, state.playerBoard, 'player');
    renderMarkerLayer(dom.enemyMarkerLayer, state.aiBoard, 'enemy');

    renderLastShotHighlights();
    renderPlacementPreview();
    renderEnemySkillPreview();

    renderFleetStatus(dom.playerFleetStatus, state.playerBoard, true);
    renderFleetStatus(
      dom.enemyFleetStatus,
      state.aiBoard,
      state.phase === 'gameover' || state.phase === 'boss_clear'
    );
  }

  function renderTowerHeader() {
    const info = state.floorInfo;
    dom.towerFloorTitle.textContent = `${info.title} — ${info.enemyName}`;
    dom.towerEnemyDesc.textContent = info.description;

    const activeAi = resolveFloorAiDifficulty(info);
    const aiText =
      activeAi === 'random'
        ? '무작위 탐색'
        : activeAi === 'probability'
          ? '확률 밀도 AI'
          : '탐색 & 추적 AI';
    const shieldText = state.enemyShield > 0 ? ` · 적 방어막 ${state.enemyShield}` : '';
    dom.towerEnemyBadge.textContent = `${aiText}${shieldText}`;
    dom.towerEnemyBadge.classList.toggle('boss-badge', Boolean(info.isBoss));

    // 탑 층 진행 노드 (1F ~ 5F, 6층 이상이면 현재 무한층 추가 표시)
    dom.towerProgressNodes.innerHTML = '';
    const floorList = TOWER.floors.map((f) => f.floor);
    if (state.run.floor > floorList[floorList.length - 1]) {
      floorList.push(state.run.floor);
    }

    floorList.forEach((fNum) => {
      const node = document.createElement('span');
      node.className = 'tower-node';
      if (fNum < state.run.floor) node.classList.add('cleared');
      if (fNum === state.run.floor) node.classList.add('current');
      if (fNum % 5 === 0) node.classList.add('boss');
      node.textContent = fNum % 5 === 0 ? `${fNum}F ★` : `${fNum}F`;
      dom.towerProgressNodes.appendChild(node);
    });
  }

  function renderHeaderAndStatus() {
    dom.phaseBadge.classList.remove('phase-battle', 'phase-gameover');

    if (state.phase === 'setup') {
      dom.phaseBadge.textContent = `${state.run.floor}층 배치`;
      const remaining = ASSETS.ships.length - state.playerBoard.ships.length;
      dom.statusMessage.textContent =
        remaining > 0
          ? `${state.run.floor}층 출격 준비: 아군 해역에 함선을 배치하세요. (남은 함선: ${remaining}척)`
          : `${state.run.floor}층 출격 준비 완료! 배치를 수정하거나 [${state.run.floor}층 출격] 버튼을 누르세요.`;
      dom.setupPanel.classList.remove('hidden');
      dom.battleHud.classList.add('hidden');
      dom.resultBanner.classList.add('hidden');
      dom.playerGrid.classList.add('interactive');
      dom.enemyGrid.classList.remove('interactive');
    } else if (state.phase === 'battle') {
      dom.phaseBadge.textContent = `${state.run.floor}층 전투 중`;
      dom.phaseBadge.classList.add('phase-battle');

      if (state.pendingDraft) {
        dom.statusMessage.textContent =
          state.pendingDraft.type === 'round'
            ? '라운드 완료! 아래 팝업에서 라운드 증강 1개를 선택하세요.'
            : '적 함대 격파! 탑 영구 증강 1개를 선택하세요.';
      } else if (state.selectedSkillId) {
        const skillDef = AUG_ENGINE.getSkillDefinition(state.selectedSkillId);
        dom.statusMessage.textContent =
          `[전술 스킬 선택됨: ${skillDef.name}] 적군 레이더에서 목표 좌표를 클릭하세요!`;
      } else {
        dom.statusMessage.textContent =
          state.turn === 'player'
            ? '플레이어 턴 — 적군 레이더(우측)에서 포격할 좌표를 클릭하세요.'
            : `${state.floorInfo.enemyName} AI가 공격 좌표를 계산하는 중입니다...`;
      }

      dom.setupPanel.classList.add('hidden');
      dom.battleHud.classList.remove('hidden');
      dom.resultBanner.classList.add('hidden');
      dom.playerGrid.classList.remove('interactive');
      dom.enemyGrid.classList.toggle(
        'interactive',
        state.turn === 'player' && !state.pendingDraft
      );
    } else {
      dom.phaseBadge.textContent =
        state.phase === 'boss_clear' ? '탑 정복!' : '런 종료';
      dom.phaseBadge.classList.add('phase-gameover');
      dom.statusMessage.textContent =
        state.phase === 'boss_clear'
          ? '5층 보스를 격파했습니다! 6층 무한 등반을 이어가거나 새 런을 시작할 수 있습니다.'
          : '탑 등반이 종료되었습니다. 1층부터 새 런에 도전해 보세요.';
      dom.setupPanel.classList.add('hidden');
      dom.battleHud.classList.remove('hidden');
      dom.resultBanner.classList.remove('hidden');
      dom.playerGrid.classList.remove('interactive');
      dom.enemyGrid.classList.remove('interactive');
    }
  }

  function renderSetupControls() {
    dom.btnRotate.textContent =
      state.orientation === 'horizontal' ? '방향: 가로 (R)' : '방향: 세로 (R)';

    const placedIds = new Set(state.playerBoard.ships.map((s) => s.id));
    dom.btnStartBattle.disabled = placedIds.size < ASSETS.ships.length;
    dom.btnStartBattle.textContent = `${state.run.floor}층 출격`;

    dom.setupFloorNote.textContent =
      state.run.floor === 1
        ? '함선을 선택한 뒤 아군 해역을 클릭해 배치하세요. (R 키 / 우클릭 회전, 배치된 함선 클릭 시 회수)'
        : '이전 층의 함대 진형이 자동 유지되었습니다. 원하는 대로 수정하거나 바로 출격하세요!';

    dom.shipDock.innerHTML = '';

    for (const shipDef of ASSETS.ships) {
      const isPlaced = placedIds.has(shipDef.id);
      const isSelected = state.selectedShipId === shipDef.id;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'dock-item';
      if (isPlaced) btn.classList.add('placed');
      if (isSelected) btn.classList.add('selected');

      btn.innerHTML = `
        <div class="dock-item-top">
          <span>${shipDef.shortName} (${shipDef.size}칸)</span>
          <span class="dock-status">${isPlaced ? '배치 완료' : '대기'}</span>
        </div>
        <div class="dock-preview"></div>
      `;

      const previewBox = btn.querySelector('.dock-preview');
      previewBox.appendChild(createAssetImage(shipDef.image, shipDef.name, ''));

      btn.addEventListener('click', () => {
        if (isPlaced) {
          removeShipFromBoard(state.playerBoard, shipDef.id);
        }
        state.selectedShipId = shipDef.id;
        renderAll();
      });

      dom.shipDock.appendChild(btn);
    }
  }

  function renderHudAndRoundGauge() {
    dom.statFloor.textContent = `${state.run.floor}F`;
    dom.statShields.textContent = `아군 ${state.playerShield} / 적 ${state.enemyShield}`;
    dom.statAccuracy.textContent = `${getRunAccuracy()}%`;
    dom.statPlayerAlive.textContent =
      `${getAliveShipsCount(state.playerBoard)} / ${ASSETS.ships.length}`;
    dom.statAiAlive.textContent =
      `${getAliveShipsCount(state.aiBoard)} / ${ASSETS.ships.length}`;

    // 라운드 교전 게이지 (예: 나 0/5 · 적 0/5)
    const needed = AUGMENTS.exchangesPerRound || 5;
    const pCount = Math.min(needed, state.playerRoundActions);
    const aCount = Math.min(needed, state.aiRoundActions);

    dom.roundNumberLabel.textContent = `라운드 ${state.roundNumber}`;
    dom.roundCounterText.textContent = `나 ${pCount}/${needed} · 적 ${aCount}/${needed}`;
    if (dom.roundGaugeHint) {
      dom.roundGaugeHint.textContent = `나·적 ${needed}회씩 교전 시 라운드 증강 선택`;
    }

    renderPips(dom.roundPlayerPips, pCount, needed, 'player-pip');
    renderPips(dom.roundAiPips, aCount, needed, 'ai-pip');
  }

  function renderPips(container, filled, total, className) {
    container.innerHTML = '';
    for (let i = 0; i < total; i++) {
      const pip = document.createElement('span');
      pip.className = `round-pip ${className}`;
      if (i < filled) pip.classList.add('filled');
      container.appendChild(pip);
    }
  }

  function renderSkillBar() {
    dom.skillBar.innerHTML = '';

    // 기본 1칸 포격 버튼
    const normalBtn = document.createElement('button');
    normalBtn.type = 'button';
    normalBtn.className = 'skill-btn';
    if (state.selectedSkillId === null) normalBtn.classList.add('active');
    normalBtn.innerHTML = `<span>일반 포격 (1칸)</span><span class="skill-count">∞</span>`;
    normalBtn.addEventListener('click', () => {
      state.selectedSkillId = null;
      renderAll();
    });
    dom.skillBar.appendChild(normalBtn);

    // 충전된 전술 스킬 버튼들
    Object.values(AUGMENTS.skills || {}).forEach((skillDef) => {
      const charges = state.skillCharges[skillDef.id] || 0;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'skill-btn';
      if (charges === 0) btn.classList.add('empty');
      if (state.selectedSkillId === skillDef.id) btn.classList.add('active');
      btn.disabled = charges === 0 || state.phase !== 'battle' || state.turn !== 'player';
      btn.title = skillDef.description;

      const icon = createAssetImage(skillDef.icon, skillDef.shortName, 'skill-icon');
      const label = document.createElement('span');
      label.textContent = skillDef.shortName;
      const count = document.createElement('span');
      count.className = 'skill-count';
      count.textContent = String(charges);

      btn.appendChild(icon);
      btn.appendChild(label);
      btn.appendChild(count);

      btn.addEventListener('click', () => {
        if (charges <= 0) return;
        state.selectedSkillId =
          state.selectedSkillId === skillDef.id ? null : skillDef.id;
        renderAll();
      });

      dom.skillBar.appendChild(btn);
    });
  }

  function renderAugmentTrays() {
    // 1) 탑 영구 증강 목록
    dom.towerAugmentsTray.innerHTML = '';
    if (state.run.towerAugments.length === 0) {
      dom.towerAugmentsTray.innerHTML =
        '<span class="tray-empty">적 함대를 격파하면 영구 증강을 획득합니다.</span>';
    } else {
      state.run.towerAugments.forEach((entry) => {
        const chip = document.createElement('span');
        chip.className = 'aug-chip tower-chip';
        chip.title = entry.def.description;
        chip.appendChild(createAssetImage(entry.def.icon, entry.def.name, ''));
        const txt = document.createElement('span');
        txt.textContent =
          entry.stacks > 1 ? `${entry.def.name} ×${entry.stacks}` : entry.def.name;
        chip.appendChild(txt);
        dom.towerAugmentsTray.appendChild(chip);
      });
    }

    // 2) 이번 층 라운드 증강 목록
    dom.roundAugmentsTray.innerHTML = '';
    if (state.roundAugmentsPicked.length === 0) {
      dom.roundAugmentsTray.innerHTML =
        `<span class="tray-empty">나와 적이 ${AUGMENTS.exchangesPerRound}번씩 공격하면 라운드 증강을 얻습니다.</span>`;
    } else {
      state.roundAugmentsPicked.forEach((aug) => {
        const chip = document.createElement('span');
        chip.className = 'aug-chip round-chip';
        chip.title = aug.description;
        chip.appendChild(createAssetImage(aug.icon, aug.name, ''));
        const txt = document.createElement('span');
        txt.textContent = aug.name;
        chip.appendChild(txt);
        dom.roundAugmentsTray.appendChild(chip);
      });
    }
  }

  function renderAugmentModal() {
    if (!state.pendingDraft) {
      dom.augmentModal.classList.add('hidden');
      return;
    }

    const { type, choices } = state.pendingDraft;
    dom.augmentModal.classList.remove('hidden');

    if (type === 'round') {
      dom.augmentModalBadge.textContent = `라운드 ${state.roundNumber - 1} 완료 보상`;
      dom.augmentModalBadge.className = 'modal-badge round-badge';
      dom.augmentModalTitle.textContent = '라운드 전술 증강 선택';
      dom.augmentModalSubtitle.textContent =
        `나와 적이 ${AUGMENTS.exchangesPerRound}회씩 교전을 마쳤습니다! 이번 전투에 즉시 적용할 증강 1개를 고르세요.`;
    } else {
      dom.augmentModalBadge.textContent = `${state.run.floor}층 적 격파 보상`;
      dom.augmentModalBadge.className = 'modal-badge tower-badge';
      dom.augmentModalTitle.textContent = '탑 등반 영구 증강 선택';
      dom.augmentModalSubtitle.textContent =
        `${state.floorInfo.enemyName}을(를) 물리쳤습니다! 탑 등반 내내 유지되는 영구 증강 1개를 선택하세요.`;
    }

    dom.augmentCards.innerHTML = '';

    choices.forEach((aug) => {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = `augment-card rarity-${aug.rarity || 'common'}`;

      const ownedEntry =
        type === 'tower'
          ? state.run.towerAugments.find((item) => item.id === aug.id)
          : null;
      const stackBadge = ownedEntry
        ? `현재 ${ownedEntry.stacks}중첩 → ${ownedEntry.stacks + 1}중첩`
        : aug.category || (type === 'tower' ? '영구 증강' : '라운드 증강');

      const headerDiv = document.createElement('div');
      headerDiv.className = 'augment-card-top';
      headerDiv.innerHTML = `<span class="aug-category">${stackBadge}</span>`;

      const iconWrap = document.createElement('div');
      iconWrap.className = 'augment-card-icon';
      iconWrap.appendChild(createAssetImage(aug.icon, aug.name, ''));

      const title = document.createElement('h3');
      title.textContent = aug.name;

      const desc = document.createElement('p');
      desc.textContent = aug.description;

      const cta = document.createElement('span');
      cta.className = 'augment-card-cta';
      cta.textContent = '이 증강 선택';

      card.appendChild(headerDiv);
      card.appendChild(iconWrap);
      card.appendChild(title);
      card.appendChild(desc);
      card.appendChild(cta);

      card.addEventListener('click', () => selectAugmentChoice(aug));
      dom.augmentCards.appendChild(card);
    });
  }

  function renderShipLayer(layerEl, board, revealAll) {
    layerEl.innerHTML = '';

    for (const ship of board.ships) {
      if (!revealAll && !ship.sunk) {
        continue;
      }

      const wrap = document.createElement('div');
      wrap.className = 'ship-sprite-wrap';
      if (ship.sunk) {
        wrap.classList.add('is-sunk');
      }

      const useSeparateVertical =
        ship.orientation === 'vertical' && Boolean(ship.verticalImage);

      if (ship.orientation === 'horizontal') {
        wrap.style.left = `calc(${ship.col} * var(--cell-size))`;
        wrap.style.top = `calc(${ship.row} * var(--cell-size))`;
        wrap.style.width = `calc(${ship.size} * var(--cell-size))`;
        wrap.style.height = 'var(--cell-size)';
      } else if (useSeparateVertical) {
        wrap.style.left = `calc(${ship.col} * var(--cell-size))`;
        wrap.style.top = `calc(${ship.row} * var(--cell-size))`;
        wrap.style.width = 'var(--cell-size)';
        wrap.style.height = `calc(${ship.size} * var(--cell-size))`;
      } else {
        wrap.classList.add('vertical-rotated');
        wrap.style.left = `calc(${ship.col + 1} * var(--cell-size))`;
        wrap.style.top = `calc(${ship.row} * var(--cell-size))`;
        wrap.style.width = `calc(${ship.size} * var(--cell-size))`;
        wrap.style.height = 'var(--cell-size)';
      }

      const imgSrc = useSeparateVertical ? ship.verticalImage : ship.image;
      const img = createAssetImage(imgSrc, ship.name, 'ship-sprite-img');
      wrap.appendChild(img);
      layerEl.appendChild(wrap);
    }
  }

  function renderMarkerLayer(layerEl, board, owner) {
    layerEl.innerHTML = '';

    // 1) 적 보드의 레이더 탐지 핑 마커 (아직 사격하지 않은 칸에만 표시)
    if (owner === 'enemy') {
      state.enemyRadarPings.forEach((key) => {
        const [r, c] = key.split(',').map(Number);
        if (board.shots[r][c] !== null) return;
        appendMarker(layerEl, r, c, ASSETS.markers.radar, 'radar', 'radar-pulse');
      });
    }

    // 2) 일반 명중 / 빗나감 / 침몰 마커
    for (let r = 0; r < BOARD_SIZE; r++) {
      for (let c = 0; c < BOARD_SIZE; c++) {
        const shotState = board.shots[r][c];
        if (!shotState) continue;
        appendMarker(layerEl, r, c, ASSETS.markers[shotState], shotState, '');
      }
    }

    // 3) 방어막/회피 순간 플래시 마커
    state.shieldFlashes
      .filter((f) => f.owner === owner)
      .forEach((f) => {
        appendMarker(layerEl, f.row, f.col, ASSETS.markers.shield, 'shield', 'shield-flash');
      });
  }

  function appendMarker(layerEl, row, col, src, alt, extraClass) {
    const wrap = document.createElement('div');
    wrap.className = `marker-wrap ${extraClass}`.trim();
    wrap.style.left = `calc(${col} * var(--cell-size))`;
    wrap.style.top = `calc(${row} * var(--cell-size))`;
    wrap.appendChild(createAssetImage(src, alt, 'marker-img'));
    layerEl.appendChild(wrap);
  }

  function renderLastShotHighlights() {
    dom.playerGrid.querySelectorAll('.last-shot').forEach((el) => el.classList.remove('last-shot'));
    dom.enemyGrid.querySelectorAll('.last-shot').forEach((el) => el.classList.remove('last-shot'));

    if (state.lastAiShot) {
      const cell = getCellEl(dom.playerGrid, state.lastAiShot.row, state.lastAiShot.col);
      if (cell) cell.classList.add('last-shot');
    }

    if (state.lastPlayerShot) {
      const cell = getCellEl(dom.enemyGrid, state.lastPlayerShot.row, state.lastPlayerShot.col);
      if (cell) cell.classList.add('last-shot');
    }
  }

  function renderPlacementPreview() {
    dom.playerGrid
      .querySelectorAll('.preview-valid, .preview-invalid')
      .forEach((el) => el.classList.remove('preview-valid', 'preview-invalid'));

    if (state.phase !== 'setup' || !state.hoverCell || !state.selectedShipId) {
      return;
    }

    const shipDef = ASSETS.ships.find((s) => s.id === state.selectedShipId);
    if (!shipDef) return;

    const { row, col } = state.hoverCell;
    const valid = canPlaceShip(
      state.playerBoard,
      row,
      col,
      shipDef.size,
      state.orientation
    );
    const coords = getShipCoords(row, col, shipDef.size, state.orientation);
    const cls = valid ? 'preview-valid' : 'preview-invalid';

    coords.forEach(({ row: r, col: c }) => {
      const cell = getCellEl(dom.playerGrid, r, c);
      if (cell) cell.classList.add(cls);
    });
  }

  function renderEnemySkillPreview() {
    dom.enemyGrid
      .querySelectorAll('.skill-preview, .sonar-preview')
      .forEach((el) => el.classList.remove('skill-preview', 'sonar-preview'));

    if (
      state.phase !== 'battle' ||
      state.turn !== 'player' ||
      state.pendingDraft ||
      !state.enemyHoverCell ||
      !state.selectedSkillId
    ) {
      return;
    }

    const { row, col } = state.enemyHoverCell;
    const targets = AUG_ENGINE.getSkillTargetCells(
      state.selectedSkillId,
      row,
      col,
      BOARD_SIZE
    );
    const cls = state.selectedSkillId === 'sonar_3x3' ? 'sonar-preview' : 'skill-preview';

    targets.forEach(({ row: r, col: c }) => {
      const cell = getCellEl(dom.enemyGrid, r, c);
      if (cell) cell.classList.add(cls);
    });
  }

  function renderFleetStatus(containerEl, board, isRevealed) {
    containerEl.innerHTML = '';

    for (const shipDef of ASSETS.ships) {
      const placedShip = board.ships.find((s) => s.id === shipDef.id);
      const isSunk = placedShip ? placedShip.sunk : false;

      const pill = document.createElement('span');
      pill.className = 'fleet-pill';
      if (isSunk) pill.classList.add('sunk');

      const img = createAssetImage(shipDef.image, shipDef.shortName, '');
      const label = document.createElement('span');
      const statusText = isSunk
        ? '침몰'
        : isRevealed && !placedShip
          ? '미배치'
          : `${shipDef.size}칸`;
      label.textContent = `${shipDef.shortName} · ${statusText}`;

      pill.appendChild(img);
      pill.appendChild(label);
      containerEl.appendChild(pill);
    }
  }

  function createAssetImage(src, altText, className) {
    const img = document.createElement('img');
    img.src = src;
    img.alt = altText;
    if (className) img.className = className;

    img.addEventListener('error', () => {
      console.warn(`[BATTLESHIP] 이미지를 불러올 수 없습니다: ${src}`);
      const fallback = document.createElement('div');
      fallback.className = 'fallback-triangle';
      fallback.title = `이미지 누락: ${src}`;
      img.replaceWith(fallback);
    });

    return img;
  }

  function getCellEl(gridEl, row, col) {
    if (row < 0 || row >= BOARD_SIZE || col < 0 || col >= BOARD_SIZE) {
      return null;
    }
    return gridEl.children[row * BOARD_SIZE + col] || null;
  }

  function addLog(message, type) {
    const li = document.createElement('li');
    li.textContent = message;
    if (type === 'hit') li.className = 'log-hit';
    if (type === 'sunk') li.className = 'log-sunk';
    if (type === 'system') li.className = 'log-system';
    if (type === 'augment') li.className = 'log-augment';

    dom.battleLog.prepend(li);
  }

  /* ========================================================================
     9. 이벤트 바인딩
     ======================================================================== */

  function bindEvents() {
    // 아군 보드: 배치 미리보기 / 클릭 배치·회수 / 우클릭 회전
    dom.playerGrid.addEventListener('mousemove', (event) => {
      if (state.phase !== 'setup') return;
      const cell = event.target.closest('.cell');
      if (!cell) return;
      state.hoverCell = {
        row: Number(cell.dataset.row),
        col: Number(cell.dataset.col)
      };
      renderPlacementPreview();
    });

    dom.playerGrid.addEventListener('mouseleave', () => {
      state.hoverCell = null;
      renderPlacementPreview();
    });

    dom.playerGrid.addEventListener('click', (event) => {
      const cell = event.target.closest('.cell');
      if (!cell) return;
      if (state.phase === 'setup') {
        handlePlayerGridClick(Number(cell.dataset.row), Number(cell.dataset.col));
      }
    });

    dom.playerGrid.addEventListener('contextmenu', (event) => {
      if (state.phase !== 'setup') return;
      event.preventDefault();
      toggleOrientation();
    });

    // 적군 보드: 스킬 범위 미리보기 & 포격 클릭
    dom.enemyGrid.addEventListener('mousemove', (event) => {
      if (state.phase !== 'battle') return;
      const cell = event.target.closest('.cell');
      if (!cell) return;
      state.enemyHoverCell = {
        row: Number(cell.dataset.row),
        col: Number(cell.dataset.col)
      };
      renderEnemySkillPreview();
    });

    dom.enemyGrid.addEventListener('mouseleave', () => {
      state.enemyHoverCell = null;
      renderEnemySkillPreview();
    });

    dom.enemyGrid.addEventListener('click', (event) => {
      const cell = event.target.closest('.cell');
      if (!cell) return;
      handleEnemyGridClick(Number(cell.dataset.row), Number(cell.dataset.col));
    });

    // 키보드 단축키: R (회전), Escape (선택 스킬 취소)
    window.addEventListener('keydown', (event) => {
      if (state.phase === 'setup' && (event.key === 'r' || event.key === 'R')) {
        toggleOrientation();
      } else if (state.phase === 'battle' && event.key === 'Escape' && state.selectedSkillId) {
        state.selectedSkillId = null;
        renderAll();
      }
    });

    // 배치 제어 버튼
    dom.btnRotate.addEventListener('click', toggleOrientation);

    dom.btnRandom.addEventListener('click', () => {
      placeFleetRandomly(state.playerBoard);
      state.selectedShipId = null;
      state.hoverCell = null;
      renderAll();
    });

    dom.btnResetSetup.addEventListener('click', () => {
      state.playerBoard = createEmptyBoard();
      state.selectedShipId = ASSETS.ships[0].id;
      state.hoverCell = null;
      renderAll();
    });

    dom.btnStartBattle.addEventListener('click', startBattle);

    // 런 재시작 & 무한 등반
    dom.btnNewRun.addEventListener('click', startNewRun);
    dom.btnPlayAgain.addEventListener('click', startNewRun);
    dom.btnContinueEndless.addEventListener('click', () => {
      prepareFloorSetup(state.run.floor + 1);
    });

    // AI 난이도 수동 오버라이드 (기본은 탑 층별 자동)
    dom.aiDifficulty.addEventListener('change', () => {
      if (state.ai && state.floorInfo) {
        state.ai.setDifficulty(resolveFloorAiDifficulty(state.floorInfo));
      }
      addLog(
        `AI 알고리즘 설정이 [${dom.aiDifficulty.selectedOptions[0].textContent}] 모드로 변경되었습니다.`,
        'system'
      );
      renderTowerHeader();
    });
  }

  window.addEventListener('DOMContentLoaded', initGame);
})();
