/* ==========================================================================
   SPACE BATTLE TOWER - 메인 게임 엔진 (우주 함대전 + 핵심 증강 12종 통합)
   --------------------------------------------------------------------------
   주요 규칙:
   1) 기본 보드 10×10 (양자광통신 획득 시 아군 보드 11×11 확장)
   2) 기본 우주선 6척: 4×1 (1), 3×1 (2), 2×1 (3)
   3) 2D 우주선/구조물 지원: 3×3 탐사선, 5×2 타이탄, 1×1 에너지 벡터 해석기, 6×2 중성자 가속기
   4) 구조물 규칙: 어떤 경우에도 이동 불가 · 아군 우주선이 모두 파괴되어 구조물만 남으면 패배
   5) 증강 실행 로직은 모두 js/augments-engine.js 에 통합 위임
   ========================================================================== */

(function () {
  'use strict';

  const CONFIG = window.GAME_CONFIG;
  const ASSETS = window.ASSETS_CONFIG;
  const AUGMENTS = window.AUGMENTS_CONFIG;
  const AUG_ENGINE = window.AugmentEngine;

  let nextUnitUid = 1;
  function createUid(prefix) {
    nextUnitUid += 1;
    return `${prefix}_${nextUnitUid}`;
  }

  /* ------------------------------------------------------------------------
     DOM 요소 캐싱
     ------------------------------------------------------------------------ */
  const dom = {
    uiEmblem: document.getElementById('ui-emblem'),
    legendHitImg: document.getElementById('legend-hit-img'),
    legendMissImg: document.getElementById('legend-miss-img'),
    legendSunkImg: document.getElementById('legend-sunk-img'),
    legendRadarImg: document.getElementById('legend-radar-img'),
    legendEmptyImg: document.getElementById('legend-empty-img'),
    legendShieldImg: document.getElementById('legend-shield-img'),

    aiDifficulty: document.getElementById('ai-difficulty'),
    phaseBadge: document.getElementById('phase-badge'),
    statusMessage: document.getElementById('status-message'),

    towerFloorTitle: document.getElementById('tower-floor-title'),
    towerEnemyDesc: document.getElementById('tower-enemy-desc'),
    towerEnemyBadge: document.getElementById('tower-enemy-badge'),
    towerProgressNodes: document.getElementById('tower-progress-nodes'),

    roundNumberLabel: document.getElementById('round-number-label'),
    roundPlayerPips: document.getElementById('round-player-pips'),
    roundAiPips: document.getElementById('round-ai-pips'),
    roundCounterText: document.getElementById('round-counter-text'),
    roundGaugeHint: document.getElementById('round-gauge-hint'),

    towerAugmentsTray: document.getElementById('tower-augments-tray'),
    roundAugmentsTray: document.getElementById('round-augments-tray'),

    resultBanner: document.getElementById('result-banner'),
    resultTitle: document.getElementById('result-title'),
    resultSummary: document.getElementById('result-summary'),
    btnContinueEndless: document.getElementById('btn-continue-endless'),
    btnPlayAgain: document.getElementById('btn-play-again'),

    setupPanel: document.getElementById('setup-panel'),
    setupFloorNote: document.getElementById('setup-floor-note'),
    shipDock: document.getElementById('ship-dock'),
    btnRotate: document.getElementById('btn-rotate'),
    btnRandom: document.getElementById('btn-random'),
    btnResetSetup: document.getElementById('btn-reset-setup'),
    btnStartBattle: document.getElementById('btn-start-battle'),

    battleHud: document.getElementById('battle-hud'),
    hudStats: document.querySelector('#battle-hud .hud-stats'),
    statFloor: document.getElementById('stat-floor'),
    statTurn: document.getElementById('stat-turn'),
    statShields: document.getElementById('stat-shields'),
    statAccuracy: document.getElementById('stat-accuracy'),
    statPlayerAlive: document.getElementById('stat-player-alive'),
    statAiAlive: document.getElementById('stat-ai-alive'),
    playerTimerCard: null,
    opponentTimerCard: null,
    statPlayerTimerLabel: null,
    statPlayerTimer: null,
    statOpponentTimerLabel: null,
    statOpponentTimer: null,
    roundGaugeBox: document.querySelector('.round-gauge-box'),
    btnNewRun: document.getElementById('btn-new-run'),
    unitTimersStrip: document.getElementById('unit-timers-strip'),
    skillBar: document.getElementById('skill-bar'),

    playerBoardFrame: document.getElementById('player-board-frame'),
    playerBoardSizeTag: document.getElementById('player-board-size-tag'),
    playerColLabels: document.getElementById('player-col-labels'),
    playerRowLabels: document.getElementById('player-row-labels'),
    playerGrid: document.getElementById('player-grid'),
    playerShipLayer: document.getElementById('player-ship-layer'),
    playerMarkerLayer: document.getElementById('player-marker-layer'),
    playerFleetStatus: document.getElementById('player-fleet-status'),

    enemyBoardFrame: document.getElementById('enemy-board-frame'),
    enemyBoardSizeTag: document.getElementById('enemy-board-size-tag'),
    enemyColLabels: document.getElementById('enemy-col-labels'),
    enemyRowLabels: document.getElementById('enemy-row-labels'),
    enemyGrid: document.getElementById('enemy-grid'),
    enemyShipLayer: document.getElementById('enemy-ship-layer'),
    enemyMarkerLayer: document.getElementById('enemy-marker-layer'),
    enemyFleetStatus: document.getElementById('enemy-fleet-status'),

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
    phase: 'setup', // 'setup' | 'battle' | 'boss_clear' | 'gameover'
    turn: 'player', // 'player' | 'ai'
    isBusy: false,
    orientation: 'horizontal',
    laserAxis: 'horizontal', // 중성자 레이저 축 ('horizontal' | 'vertical')
    selectedShipId: null,
    hoverCell: null,
    enemyHoverCell: null,

    /* 런(Run) 영구 상태 */
    run: {
      floor: 1,
      enemiesDefeated: 0,
      playerBoardSize: CONFIG.boardSize,
      enemyBoardSize: CONFIG.boardSize,
      towerAugments: [],     // [{ id, stacks, def }]
      bonusShips: [],        // 영구 추가된 우주선 정의 목록
      lockedStructures: [],  // 영구 이동 불가 구조물 배치 좌표 목록
      savedShipLayout: null, // 이동 가능한 우주선 배치 복원용
      totalShots: 0,
      totalHits: 0
    },

    /* 활성 게임 모드 핸들러 (window.PveMode | window.PvpMode) */
    modeHandler: window.PveMode,
    playerName: '아군 함대',

    /* 현재 섹터/매치 전투 상태 */
    floorInfo: null,
    opponentName: '',
    playerBoard: null,
    aiBoard: null,
    ai: null,
    aiTimerId: null,

    /* PvP 전용 양쪽 턴 제한시간 타이머 상태 (PvE에서는 비활성) */
    turnTimer: {
      limitSeconds: 0,
      playerRemaining: 0,
      opponentRemaining: 0,
      intervalId: null
    },

    battleTurn: 0,
    roundNumber: 1,
    playerRoundActions: 0,
    aiRoundActions: 0,
    extraPlayerTurns: 0,

    enemyShield: 0,
    enemyRadarPings: new Set(),
    enemyEmptyPings: new Set(),
    sarScans: [],      // [{ row, col, count, id }]
    shieldFlashes: [], // [{ owner, row, col, id }]

    /* 유닛 생존 타이머 & 쿨타임 */
    timers: {
      probe: 0,
      titan: 0,
      neutron: 0
    },
    sarCooldownRemaining: 0,
    sarCooldownMax: 10,
    bibleArmed: false,

    /* 액티브 스킬/아이템 잔탄 & 선택 상태 */
    skillCharges: {},
    selectedSkillId: null,
    roundAugmentsPicked: [],

    pendingDraft: null,
    lastPlayerShot: null,
    lastAiShot: null
  };

  /* ========================================================================
     1. 2D 보드 데이터 모델 & 우주선/구조물 배치 유틸리티
     ======================================================================== */

  function createEmptyBoard(boardSize) {
    const size = boardSize || CONFIG.boardSize;
    return {
      size,
      grid: Array.from({ length: size }, () => Array(size).fill(null)),
      shots: Array.from({ length: size }, () => Array(size).fill(null)),
      ships: []
    };
  }

  function expandBoardData(board, newSize) {
    if (!board || board.size >= newSize) return;
    const oldSize = board.size;

    for (let r = 0; r < oldSize; r++) {
      while (board.grid[r].length < newSize) {
        board.grid[r].push(null);
        board.shots[r].push(null);
      }
    }
    while (board.grid.length < newSize) {
      board.grid.push(Array(newSize).fill(null));
      board.shots.push(Array(newSize).fill(null));
    }
    board.size = newSize;
  }

  function getUnitSpan(width, height, orientation) {
    const w = width || 1;
    const h = height || 1;
    if (orientation === 'vertical') {
      return { cols: h, rows: w };
    }
    return { cols: w, rows: h };
  }

  function getUnitCoords(row, col, width, height, orientation) {
    const { cols, rows } = getUnitSpan(width, height, orientation);
    const coords = [];
    for (let dr = 0; dr < rows; dr++) {
      for (let dc = 0; dc < cols; dc++) {
        coords.push({ row: row + dr, col: col + dc });
      }
    }
    return coords;
  }

  function canPlaceUnit(board, row, col, width, height, orientation) {
    const coords = getUnitCoords(row, col, width, height, orientation);
    return coords.every(({ row: r, col: c }) => {
      const inBounds = r >= 0 && r < board.size && c >= 0 && c < board.size;
      return inBounds && board.grid[r][c] === null;
    });
  }

  function placeUnitOnBoard(board, unitDef, row, col, orientation) {
    const width = unitDef.width || unitDef.size || 1;
    const height = unitDef.height || 1;
    if (!canPlaceUnit(board, row, col, width, height, orientation)) {
      return null;
    }

    const cells = getUnitCoords(row, col, width, height, orientation);
    const unitInstance = {
      id: unitDef.id,
      templateId: unitDef.templateId || unitDef.id,
      name: unitDef.name,
      shortName: unitDef.shortName,
      kind: unitDef.kind || 'ship',
      unitType: unitDef.unitType || 'base_ship',
      immovable: Boolean(unitDef.immovable || unitDef.kind === 'structure'),
      width,
      height,
      size: width * height,
      image: unitDef.image,
      verticalImage: unitDef.verticalImage || null,
      row,
      col,
      orientation,
      cells,
      hits: 0,
      sunk: false
    };

    cells.forEach(({ row: r, col: c }, index) => {
      board.grid[r][c] = { shipId: unitInstance.id, partIndex: index };
    });

    board.ships.push(unitInstance);
    return unitInstance;
  }

  function removeUnitFromBoard(board, unitId) {
    const index = board.ships.findIndex((s) => s.id === unitId);
    if (index === -1) return null;

    const target = board.ships[index];
    if (target.immovable || target.kind === 'structure') {
      return null;
    }

    const [removed] = board.ships.splice(index, 1);
    removed.cells.forEach(({ row, col }) => {
      board.grid[row][col] = null;
    });

    return removed;
  }

  /* 보드에서 유닛이 들어갈 수 있는 모든 유효 후보 중 랜덤 배치 */
  function placeUnitRandomly(board, unitDef) {
    const width = unitDef.width || unitDef.size || 1;
    const height = unitDef.height || 1;
    const orientations = width === height ? ['horizontal'] : ['horizontal', 'vertical'];
    const candidates = [];

    for (const ori of orientations) {
      const { cols, rows } = getUnitSpan(width, height, ori);
      for (let r = 0; r <= board.size - rows; r++) {
        for (let c = 0; c <= board.size - cols; c++) {
          if (canPlaceUnit(board, r, c, width, height, ori)) {
            candidates.push({ row: r, col: c, orientation: ori });
          }
        }
      }
    }

    if (candidates.length === 0) return null;
    const picked = candidates[Math.floor(Math.random() * candidates.length)];
    return placeUnitOnBoard(board, unitDef, picked.row, picked.col, picked.orientation);
  }

  /* 현재 플레이어가 보유한 모든 이동 가능 우주선(기본 6척 + 추가 우주선) 목록 */
  function getAllPlayerMovableShipDefs() {
    return [...ASSETS.ships, ...state.run.bonusShips];
  }

  /* 아군 보드의 고정 구조물은 절대 건드리지 않고, 이동 가능한 우주선만 초기화 */
  function clearMovableShipsOnly(board) {
    const movableIds = board.ships
      .filter((u) => !u.immovable && u.kind !== 'structure')
      .map((u) => u.id);
    movableIds.forEach((id) => removeUnitFromBoard(board, id));
  }

  /* 이동 가능한 우주선만 랜덤 재배치 (큰 유닛 우선 배치해 실패 방지) */
  function placeMovableShipsRandomly(board, shipDefs) {
    clearMovableShipsOnly(board);
    const sorted = shipDefs.slice().sort((a, b) => (b.width * b.height) - (a.width * a.height));
    for (const def of sorted) {
      placeUnitRandomly(board, def);
    }
  }

  function placeEnemyFleetRandomly(board) {
    board.grid = Array.from({ length: board.size }, () => Array(board.size).fill(null));
    board.ships = [];
    const sorted = ASSETS.ships.slice().sort((a, b) => (b.width * b.height) - (a.width * a.height));
    for (const def of sorted) {
      placeUnitRandomly(board, def);
    }
  }

  function restoreLockedStructures(board) {
    for (const st of state.run.lockedStructures) {
      const placed =
        st.row !== null && st.col !== null
          ? placeUnitOnBoard(board, st, st.row, st.col, st.orientation)
          : null;
      if (!placed) {
        const fallback = placeUnitRandomly(board, st);
        if (fallback) {
          st.row = fallback.row;
          st.col = fallback.col;
          st.orientation = fallback.orientation;
        }
      }
    }
  }

  function restoreSavedShipLayout(board, layout) {
    if (!Array.isArray(layout) || layout.length === 0) return false;
    const allDefs = getAllPlayerMovableShipDefs();
    let placedCount = 0;

    for (const entry of layout) {
      const def = allDefs.find((s) => s.id === entry.id);
      if (!def) continue;
      if (placeUnitOnBoard(board, def, entry.row, entry.col, entry.orientation)) {
        placedCount += 1;
      }
    }

    return placedCount > 0;
  }

  function formatCoord(row, col) {
    const label = CONFIG.rowLabels[row] || String(row + 1);
    return `${label}-${col + 1}`;
  }

  function getFloorInfo(floorNumber) {
    return state.modeHandler.getMatchInfo(floorNumber);
  }

  function resolveFloorAiDifficulty(floorInfo) {
    return state.modeHandler.resolveDifficulty(floorInfo, dom.aiDifficulty.value);
  }

  function isTurnTimerEnabled() {
    return Boolean(state.modeHandler && state.modeHandler.useTurnTimer);
  }

  function getTurnTimeLimitSeconds() {
    if (!isTurnTimerEnabled()) return 0;
    const difficulty = state.floorInfo
      ? resolveFloorAiDifficulty(state.floorInfo)
      : 'hunt-target';
    return state.modeHandler.getTurnTimeLimitSeconds(difficulty);
  }

  function stopTurnTimer() {
    if (state.turnTimer.intervalId !== null) {
      window.clearInterval(state.turnTimer.intervalId);
      state.turnTimer.intervalId = null;
    }
  }

  function resetTurnTimersToLimit() {
    const limit = getTurnTimeLimitSeconds();
    state.turnTimer.limitSeconds = limit;
    state.turnTimer.playerRemaining = limit;
    state.turnTimer.opponentRemaining = limit;
  }

  function startTurnTimerFor(side) {
    stopTurnTimer();

    if (!isTurnTimerEnabled()) {
      renderTurnTimerUI();
      return;
    }

    const limit = getTurnTimeLimitSeconds();
    state.turnTimer.limitSeconds = limit;

    if (side === 'player') {
      state.turnTimer.playerRemaining = limit;
    } else {
      state.turnTimer.opponentRemaining = limit;
    }

    renderTurnTimerUI();

    if (state.phase !== 'battle' || state.pendingDraft || limit <= 0) {
      return;
    }

    state.turnTimer.intervalId = window.setInterval(() => {
      tickTurnTimer(side);
    }, 1000);
  }

  function tickTurnTimer(side) {
    if (
      !isTurnTimerEnabled() ||
      state.phase !== 'battle' ||
      state.pendingDraft ||
      state.turn !== side
    ) {
      stopTurnTimer();
      return;
    }

    if (side === 'player') {
      state.turnTimer.playerRemaining = Math.max(0, state.turnTimer.playerRemaining - 1);
      renderTurnTimerUI();
      renderHeaderAndStatus();

      if (state.turnTimer.playerRemaining <= 0) {
        stopTurnTimer();
        handlePlayerTurnTimeout();
      }
      return;
    }

    state.turnTimer.opponentRemaining = Math.max(0, state.turnTimer.opponentRemaining - 1);
    renderTurnTimerUI();
    renderHeaderAndStatus();

    if (state.turnTimer.opponentRemaining <= 0) {
      stopTurnTimer();
      handleOpponentTurnTimeout();
    }
  }

  /* 아직 선택(사격)되지 않은 빈칸(미공격 칸) 중 완전 무작위 1칸 선택 */
  function pickRandomUnshotCell(board) {
    if (!board) return null;
    const emptyCells = [];
    for (let r = 0; r < board.size; r++) {
      for (let c = 0; c < board.size; c++) {
        if (board.shots[r][c] === null) {
          emptyCells.push({ row: r, col: c });
        }
      }
    }
    if (emptyCells.length === 0) return null;
    return emptyCells[Math.floor(Math.random() * emptyCells.length)];
  }

  function handlePlayerTurnTimeout() {
    if (
      !isTurnTimerEnabled() ||
      state.phase !== 'battle' ||
      state.turn !== 'player' ||
      state.isBusy ||
      state.pendingDraft
    ) {
      return;
    }

    state.selectedSkillId = null;
    const target = pickRandomUnshotCell(state.aiBoard);
    if (target) {
      addLog(
        `[시간 초과] ${state.playerName} 턴 제한시간(${state.turnTimer.limitSeconds}초) 종료 → 빈칸 ${formatCoord(target.row, target.col)} 무작위 선택!`,
        'system'
      );
      handleEnemyGridClick(target.row, target.col);
      return;
    }

    transitionToOpponentTurn();
  }

  function handleOpponentTurnTimeout() {
    if (
      !isTurnTimerEnabled() ||
      state.phase !== 'battle' ||
      state.turn !== 'ai' ||
      state.pendingDraft
    ) {
      return;
    }

    clearPendingAiTimer();
    const target = pickRandomUnshotCell(state.playerBoard);
    if (target) {
      addLog(
        `[시간 초과] ${state.opponentName} 턴 제한시간(${state.turnTimer.limitSeconds}초) 종료 → 빈칸 ${formatCoord(target.row, target.col)} 무작위 선택!`,
        'system'
      );
      runAiTurn(target);
      return;
    }

    runAiTurn();
  }

  /* ========================================================================
     2. 공격 처리, 정찰, 패배 판정 (구조물만 남으면 패배!)
     ======================================================================== */

  function applyShot(board, row, col) {
    if (board.shots[row][col] !== null) {
      return null;
    }

    const occupant = board.grid[row][col];

    if (!occupant) {
      board.shots[row][col] = 'miss';
      return { outcome: 'miss', unit: null };
    }

    board.shots[row][col] = 'hit';
    const targetUnit = board.ships.find((s) => s.id === occupant.shipId);
    targetUnit.hits += 1;

    if (targetUnit.hits >= targetUnit.size) {
      targetUnit.sunk = true;
      targetUnit.cells.forEach(({ row: r, col: c }) => {
        board.shots[r][c] = 'sunk';
      });
      return {
        outcome: 'sunk',
        unit: targetUnit,
        ship: targetUnit,
        sunkShipCells: targetUnit.cells
      };
    }

    return {
      outcome: 'hit',
      unit: targetUnit,
      ship: targetUnit
    };
  }

  /* 적 보드의 미공격·미공개 타일 중 랜덤 1칸 공개 (기체/빈 공간 구분 표시) */
  function revealRandomEnemyTile() {
    const candidates = [];
    for (let r = 0; r < state.aiBoard.size; r++) {
      for (let c = 0; c < state.aiBoard.size; c++) {
        const key = `${r},${c}`;
        if (
          state.aiBoard.shots[r][c] === null &&
          !state.enemyRadarPings.has(key) &&
          !state.enemyEmptyPings.has(key)
        ) {
          candidates.push({ row: r, col: c });
        }
      }
    }

    if (candidates.length === 0) return null;
    const picked = candidates[Math.floor(Math.random() * candidates.length)];
    const key = `${picked.row},${picked.col}`;
    const hasUnit = Boolean(state.aiBoard.grid[picked.row][picked.col]);

    if (hasUnit) {
      state.enemyRadarPings.add(key);
    } else {
      state.enemyEmptyPings.add(key);
    }

    return { row: picked.row, col: picked.col, hasUnit };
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

  /*
   * 패배 판정 핵심 규칙:
   * - 구조물(kind === 'structure')을 제외한 우주선(kind === 'ship')만 카운트!
   * - 따라서 우주선이 모두 파괴되어 구조물만 남아도 즉시 패배 처리됩니다.
   */
  function getShipsOnly(board) {
    return board.ships.filter((u) => u.kind !== 'structure');
  }

  function getStructuresOnly(board) {
    return board.ships.filter((u) => u.kind === 'structure');
  }

  function isFleetDefeated(board) {
    const ships = getShipsOnly(board);
    return ships.length > 0 && ships.every((ship) => ship.sunk);
  }

  function getAliveShipsCount(board) {
    return getShipsOnly(board).filter((ship) => !ship.sunk).length;
  }

  function getRunAccuracy() {
    if (state.run.totalShots === 0) return 0;
    return Math.round((state.run.totalHits / state.run.totalShots) * 100);
  }

  /* ========================================================================
     3. 게임 초기화, 섹터 전환 & AugmentEngine 컨텍스트
     ======================================================================== */

  function initGame() {
    applyStaticAssets();
    ensureTurnTimerDom();
    bindEvents();
  }

  /* PvP 전용 양쪽 턴 타이머 카드 생성 (PvE에서는 자동 숨김) */
  function ensureTurnTimerDom() {
    if (dom.hudStats && !dom.statPlayerTimer) {
      const playerCard = document.createElement('div');
      playerCard.className = 'stat-card hidden';
      playerCard.innerHTML =
        '<span class="stat-label" id="stat-player-timer-label">아군 턴 시간</span>' +
        '<strong id="stat-player-timer">20초</strong>';

      const oppCard = document.createElement('div');
      oppCard.className = 'stat-card hidden';
      oppCard.innerHTML =
        '<span class="stat-label" id="stat-opponent-timer-label">상대 턴 시간</span>' +
        '<strong id="stat-opponent-timer">20초</strong>';

      dom.hudStats.appendChild(playerCard);
      dom.hudStats.appendChild(oppCard);

      dom.playerTimerCard = playerCard;
      dom.opponentTimerCard = oppCard;
      dom.statPlayerTimerLabel = playerCard.querySelector('#stat-player-timer-label');
      dom.statPlayerTimer = playerCard.querySelector('#stat-player-timer');
      dom.statOpponentTimerLabel = oppCard.querySelector('#stat-opponent-timer-label');
      dom.statOpponentTimer = oppCard.querySelector('#stat-opponent-timer');
    }
  }

  function syncDifficultyControlForMode() {
    const controlGroup = dom.aiDifficulty ? dom.aiDifficulty.closest('.control-group') : null;
    const showControl = Boolean(state.modeHandler.showDifficultyControl);

    if (controlGroup) {
      controlGroup.classList.toggle('hidden', !showControl);
    }

    if (!showControl) {
      return;
    }

    const diffLabel = document.querySelector('label[for="ai-difficulty"]');
    if (diffLabel) {
      diffLabel.textContent = state.modeHandler.getDifficultyControlLabel();
    }

    if (dom.aiDifficulty) {
      const labels = state.modeHandler.getDifficultyOptionLabels();
      Array.from(dom.aiDifficulty.options).forEach((opt) => {
        if (labels[opt.value]) {
          opt.textContent = labels[opt.value];
        }
      });
      dom.aiDifficulty.value = 'auto';
    }
  }

  function startMode(modeId, options) {
    clearPendingAiTimer();
    stopTurnTimer();

    if (modeId === 'pvp' && window.PvpMode) {
      window.PvpMode.configureSession(options);
      state.modeHandler = window.PvpMode;
    } else {
      state.modeHandler = window.PveMode;
    }

    state.playerName = state.modeHandler.getDefaultPlayerName();
    state.opponentName = '';
    syncDifficultyControlForMode();
    startNewRun();
  }

  function pauseAndCleanup() {
    clearPendingAiTimer();
    stopTurnTimer();
  }

  function applyStaticAssets() {
    dom.uiEmblem.src = ASSETS.ui.emblem;
    dom.legendHitImg.src = ASSETS.markers.hit;
    dom.legendMissImg.src = ASSETS.markers.miss;
    dom.legendSunkImg.src = ASSETS.markers.sunk;
    dom.legendRadarImg.src = ASSETS.markers.radar;
    dom.legendEmptyImg.src = ASSETS.markers.scannedEmpty;
    dom.legendShieldImg.src = ASSETS.markers.shield;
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

  function startNewRun() {
    clearPendingAiTimer();
    stopTurnTimer();

    state.run = {
      floor: 1,
      enemiesDefeated: 0,
      playerBoardSize: CONFIG.boardSize,
      enemyBoardSize: CONFIG.boardSize,
      towerAugments: [],
      bonusShips: [],
      lockedStructures: [],
      savedShipLayout: null,
      totalShots: 0,
      totalHits: 0
    };

    state.skillCharges = createEmptySkillCharges();
    state.sarCooldownRemaining = 0;
    state.bibleArmed = false;

    dom.battleLog.innerHTML = '';
    if (state.modeHandler.id === 'pvp') {
      addLog(
        `BATTLE SPACE [PvP] — ${state.playerName}님의 대전이 준비되었습니다! 6척의 우주 전함을 배치하고 대전을 시작하세요.`,
        'system'
      );
    } else {
      addLog(
        'BATTLE SPACE [PvE] — 새로운 SF 우주 전함 원정이 시작되었습니다! 6척의 우주 전함을 배치하고 출격하세요.',
        'system'
      );
    }

    prepareFloorSetup(1);
  }

  function prepareFloorSetup(floorNumber) {
    clearPendingAiTimer();
    stopTurnTimer();

    state.run.floor = floorNumber;
    state.floorInfo = getFloorInfo(floorNumber);
    state.opponentName = state.modeHandler.getOpponentDisplayName(
      state.floorInfo,
      state.opponentName
    );
    resetTurnTimersToLimit();
    state.phase = 'setup';
    state.turn = 'player';
    state.isBusy = false;
    state.pendingDraft = null;
    state.hoverCell = null;
    state.enemyHoverCell = null;
    state.selectedSkillId = null;
    state.laserAxis = 'horizontal';
    state.lastPlayerShot = null;
    state.lastAiShot = null;

    state.battleTurn = 0;
    state.roundNumber = 1;
    state.playerRoundActions = 0;
    state.aiRoundActions = 0;
    state.extraPlayerTurns = 0;
    state.enemyShield = state.floorInfo.enemyStartShield || 0;
    state.enemyRadarPings = new Set();
    state.enemyEmptyPings = new Set();
    state.sarScans = [];
    state.shieldFlashes = [];
    state.roundAugmentsPicked = [];
    state.timers = { probe: 0, titan: 0, neutron: 0 };
    state.sarCooldownRemaining = 0;
    state.bibleArmed = false;

    // 중성자 레이저는 매 섹터 전투 시작 후 3턴 생존 시 충전
    state.skillCharges.neutron_laser = 0;
    if (!AUGMENTS.keepRoundChargesAcrossFloors) {
      state.skillCharges = createEmptySkillCharges();
    }

    state.playerBoard = createEmptyBoard(state.run.playerBoardSize);
    state.aiBoard = createEmptyBoard(state.run.enemyBoardSize);

    buildBoardStructure(
      dom.playerBoardFrame,
      dom.playerColLabels,
      dom.playerRowLabels,
      dom.playerGrid,
      'player',
      state.playerBoard.size
    );
    buildBoardStructure(
      dom.enemyBoardFrame,
      dom.enemyColLabels,
      dom.enemyRowLabels,
      dom.enemyGrid,
      'enemy',
      state.aiBoard.size
    );

    state.ai = new window.BattleshipAI(
      state.playerBoard.size,
      resolveFloorAiDifficulty(state.floorInfo)
    );

    // 1) 이동 불가 구조물을 기존 좌표에 먼저 고정 복원
    restoreLockedStructures(state.playerBoard);

    // 2) 이전 섹터의 우주선 배치 복원 (새로 얻은 추가 우주선은 대기 독에 표시)
    restoreSavedShipLayout(state.playerBoard, state.run.savedShipLayout);
    selectNextUnplacedShip();

    const timerNote = isTurnTimerEnabled()
      ? ` (양쪽 턴 제한시간: ${state.turnTimer.limitSeconds}초)`
      : '';
    addLog(
      `=== [${state.floorInfo.title}] ${state.opponentName} 조우 준비${timerNote} ===`,
      'system'
    );
    renderAll();
  }

  function startBattle() {
    const requiredShips = getAllPlayerMovableShipDefs();
    const placedMovableCount = getShipsOnly(state.playerBoard).length;
    if (placedMovableCount < requiredShips.length) {
      return;
    }

    // 다음 섹터 복원용으로 이동 가능한 우주선 배치 저장
    state.run.savedShipLayout = getShipsOnly(state.playerBoard).map((ship) => ({
      id: ship.id,
      row: ship.row,
      col: ship.col,
      orientation: ship.orientation
    }));

    placeEnemyFleetRandomly(state.aiBoard);
    state.ai.setBoardSize(state.playerBoard.size);
    state.ai.setDifficulty(resolveFloorAiDifficulty(state.floorInfo));
    state.ai.reset();

    state.phase = 'battle';
    state.turn = 'player';
    state.isBusy = false;
    state.hoverCell = null;
    state.enemyHoverCell = null;

    AUG_ENGINE.onBattleStart(state.run.towerAugments, createAugmentContext());
    resetTurnTimersToLimit();

    const timerText = isTurnTimerEnabled()
      ? `양쪽 턴 제한시간 ${state.turnTimer.limitSeconds}초`
      : '제한시간 없음';
    const roundText = state.modeHandler.useRoundAugments
      ? ` · ${AUGMENTS.exchangesPerRound}교전마다 라운드 증강`
      : '';
    addLog(
      `${state.floorInfo.title} — [${state.opponentName}]와(과) 교전 개시! (${timerText}${roundText})`,
      'system'
    );
    renderAll();
    if (isTurnTimerEnabled()) {
      startTurnTimerFor('player');
    }
  }

  /* AugmentEngine 에 전달할 게임 상태 조작 컨텍스트 */
  function createAugmentContext() {
    return {
      playerBoardSize: state.playerBoard ? state.playerBoard.size : state.run.playerBoardSize,
      enemyBoardSize: state.aiBoard ? state.aiBoard.size : state.run.enemyBoardSize,
      formatCoord,
      getRowLabel(row) {
        return CONFIG.rowLabels[row] || String(row + 1);
      },
      addLog,

      /* 스킬 / 아이템 / 턴 상태 조작 */
      getSkillCharges(skillId) {
        return state.skillCharges[skillId] || 0;
      },
      setSkillCharges(skillId, count) {
        state.skillCharges[skillId] = Math.max(0, count);
      },
      addSkillCharge(skillId, amount) {
        state.skillCharges[skillId] = (state.skillCharges[skillId] || 0) + amount;
      },
      consumeSkillCharge(skillId) {
        state.skillCharges[skillId] = Math.max(0, (state.skillCharges[skillId] || 0) - 1);
      },
      clearSelectedSkill() {
        state.selectedSkillId = null;
      },
      getLaserAxis() {
        return state.laserAxis;
      },
      addExtraPlayerTurns(amount) {
        state.extraPlayerTurns += amount;
      },

      /* 타이머 & 쿨타임 조작 */
      incrementTimer(key) {
        state.timers[key] = (state.timers[key] || 0) + 1;
        return state.timers[key];
      },
      resetNeutronChargeCounter() {
        state.timers.neutron = 0;
      },
      clearNeutronLaserCharge() {
        state.skillCharges.neutron_laser = 0;
        state.timers.neutron = 0;
        if (state.selectedSkillId === 'neutron_laser') {
          state.selectedSkillId = null;
        }
      },
      unlockSarRadar(cooldownTurns) {
        state.sarCooldownMax = cooldownTurns || 10;
        state.sarCooldownRemaining = 0;
        state.skillCharges.sar_radar = 1;
      },
      startSarCooldown() {
        state.sarCooldownRemaining = state.sarCooldownMax || 10;
      },
      tickSarCooldown() {
        if (state.sarCooldownRemaining > 0) {
          state.sarCooldownRemaining -= 1;
        }
        return state.sarCooldownRemaining;
      },
      recordSarScan(row, col, count) {
        state.sarScans.push({
          row,
          col,
          count,
          id: `${Date.now()}-${Math.random()}`
        });
      },

      /* 성경 아이템 토글 */
      isBibleArmed() {
        return state.bibleArmed;
      },
      setBibleArmed(val) {
        state.bibleArmed = Boolean(val);
      },
      toggleBibleArmed() {
        state.bibleArmed = !state.bibleArmed;
        return state.bibleArmed;
      },

      /* 보드 조회 & 특수 액션 */
      isEnemyCellUnshot(row, col) {
        return (
          row >= 0 &&
          row < state.aiBoard.size &&
          col >= 0 &&
          col < state.aiBoard.size &&
          state.aiBoard.shots[row][col] === null
        );
      },
      isPlayerCellUnshot(row, col) {
        return (
          row >= 0 &&
          row < state.playerBoard.size &&
          col >= 0 &&
          col < state.playerBoard.size &&
          state.playerBoard.shots[row][col] === null
        );
      },
      isEnemyFleetDefeated() {
        return isFleetDefeated(state.aiBoard);
      },
      hasAlivePlayerUnitType(unitType) {
        return state.playerBoard.ships.some(
          (u) => u.unitType === unitType && !u.sunk
        );
      },
      firePlayerShot(row, col) {
        return resolveSinglePlayerShot(row, col);
      },
      pickRandomUnshotEnemyCells(count) {
        const pool = [];
        for (let r = 0; r < state.aiBoard.size; r++) {
          for (let c = 0; c < state.aiBoard.size; c++) {
            if (state.aiBoard.shots[r][c] === null) {
              pool.push({ row: r, col: c });
            }
          }
        }
        const picked = [];
        for (let i = 0; i < count && pool.length > 0; i++) {
          const idx = Math.floor(Math.random() * pool.length);
          picked.push(pool.splice(idx, 1)[0]);
        }
        return picked;
      },
      countAliveEnemyShipsInArea(cells) {
        const foundShipIds = new Set();
        for (const pt of cells) {
          const occ = state.aiBoard.grid[pt.row][pt.col];
          if (!occ) continue;
          const unit = state.aiBoard.ships.find((u) => u.id === occ.shipId);
          if (unit && unit.kind !== 'structure' && !unit.sunk) {
            foundShipIds.add(unit.id);
          }
        }
        return foundShipIds.size;
      },
      revealRandomEnemyTile,

      /* 양자광통신: 아군 보드 11×11 확장 */
      expandPlayerBoard(targetSize) {
        const newSize = Math.min(CONFIG.maxBoardSize, Math.max(state.run.playerBoardSize, targetSize));
        state.run.playerBoardSize = newSize;
        if (state.playerBoard && state.playerBoard.size < newSize) {
          expandBoardData(state.playerBoard, newSize);
          buildBoardStructure(
            dom.playerBoardFrame,
            dom.playerColLabels,
            dom.playerRowLabels,
            dom.playerGrid,
            'player',
            newSize
          );
        }
        if (state.ai) {
          state.ai.setBoardSize(newSize);
        }
      },

      /* 추가 우주선 / 이동 불가 구조물 지급 */
      grantBonusUnits(templateId, count) {
        const tpl = ASSETS.specialUnits[templateId];
        if (!tpl) return 0;

        let deployed = 0;
        for (let i = 0; i < count; i++) {
          const unitDef = {
            ...tpl,
            id: createUid(templateId)
          };

          if (tpl.kind === 'structure') {
            const placed = placeUnitRandomly(state.playerBoard, unitDef);
            state.run.lockedStructures.push({
              ...unitDef,
              row: placed ? placed.row : null,
              col: placed ? placed.col : null,
              orientation: placed ? placed.orientation : 'horizontal'
            });
            if (placed) {
              deployed += 1;
            }
          } else {
            state.run.bonusShips.push(unitDef);
            const placed = placeUnitRandomly(state.playerBoard, unitDef);
            if (placed) {
              deployed += 1;
            }
          }
        }
        return deployed;
      },

      /* 하이재킹 신호: 적 배/구조물 복제해 아군 랜덤 타일에 배치 */
      deployHijackedUnitToPlayer(enemyUnit) {
        const isStructure = enemyUnit.kind === 'structure';
        const clonedDef = {
          id: createUid('hijack'),
          templateId: enemyUnit.templateId || enemyUnit.id,
          name: `[탈취] ${enemyUnit.name}`,
          shortName: `탈취 ${enemyUnit.shortName}`,
          kind: enemyUnit.kind || 'ship',
          unitType: enemyUnit.unitType || 'hijacked',
          immovable: isStructure,
          width: enemyUnit.width || enemyUnit.size || 1,
          height: enemyUnit.height || 1,
          size: (enemyUnit.width || enemyUnit.size || 1) * (enemyUnit.height || 1),
          image: enemyUnit.image,
          verticalImage: enemyUnit.verticalImage || null
        };
        return placeUnitRandomly(state.playerBoard, clonedDef);
      }
    };
  }

  /* ========================================================================
     4. 플레이어 사격 & 액티브 스킬/아이템 발동
     ======================================================================== */

  function handleInstantSkillClick(skillId) {
    if (
      state.phase !== 'battle' ||
      state.turn !== 'player' ||
      state.isBusy ||
      state.pendingDraft
    ) {
      return;
    }

    const ctx = createAugmentContext();
    const res = AUG_ENGINE.executeInstantSkill(skillId, ctx);
    if (!res.executed) return;

    // 군집 미사일 등 즉시 타격 스킬로 적 우주선을 격침했을 때 환호 & 승리 판정
    AUG_ENGINE.onAfterPlayerShot(state.run.towerAugments, res, ctx);

    if (isFleetDefeated(state.aiBoard)) {
      handleFloorVictory();
      return;
    }

    renderAll();
  }

  function handleEnemyGridClick(row, col) {
    if (
      state.phase !== 'battle' ||
      state.turn !== 'player' ||
      state.isBusy ||
      state.pendingDraft
    ) {
      return;
    }

    const ctx = createAugmentContext();
    const shotResult = AUG_ENGINE.executeSkill(state.selectedSkillId, row, col, ctx);
    if (!shotResult.executed) {
      return;
    }

    // 턴을 소모하지 않는 스킬(SAR 레이더 등)이면 화면만 갱신하고 턴 유지
    if (!shotResult.consumesTurn) {
      renderAll();
      return;
    }

    // 플레이어 포격 직후 패시브 훅 (환호 등)
    AUG_ENGINE.onAfterPlayerShot(state.run.towerAugments, shotResult, ctx);

    state.playerRoundActions += 1;

    // 적 우주선 전멸 판정 -> 섹터 클리어 영구 증강 선택
    if (isFleetDefeated(state.aiBoard)) {
      handleFloorVictory();
      return;
    }

    // PvP 통신 확장 훅 호출 (PvP 모드에서만 존재)
    if (typeof state.modeHandler.onLocalPlayerAction === 'function') {
      state.modeHandler.onLocalPlayerAction({
        skillId: state.selectedSkillId,
        row,
        col,
        turn: state.battleTurn
      });
    }

    // 추가 공격 기회가 있으면 플레이어 턴 유지
    if (state.extraPlayerTurns > 0) {
      state.extraPlayerTurns -= 1;
      addLog('추가 공격 기회 발동! 한 번 더 포격할 수 있습니다.', 'augment');
      renderAll();
      if (isTurnTimerEnabled()) {
        startTurnTimerFor('player');
      }
      return;
    }

    transitionToOpponentTurn();
  }

  function transitionToOpponentTurn() {
    state.turn = 'ai';
    state.isBusy = true;
    renderAll();

    if (isTurnTimerEnabled()) {
      startTurnTimerFor('ai');
    }

    state.modeHandler.scheduleOpponentTurn({
      aiDelayMs: CONFIG.aiDelayMs,
      turnLimitSeconds: state.turnTimer.limitSeconds,
      scheduleAiShot(delayMs) {
        state.aiTimerId = window.setTimeout(runAiTurn, delayMs);
      }
    });
  }

  function resolveSinglePlayerShot(row, col) {
    if (state.aiBoard.shots[row][col] !== null) return null;

    state.run.totalShots += 1;
    state.lastPlayerShot = { row, col };

    const coordText = formatCoord(row, col);
    const occupant = state.aiBoard.grid[row][col];

    // 적 방어막 흡수 판정
    if (occupant && state.enemyShield > 0) {
      state.enemyShield -= 1;
      triggerShieldFlash('enemy', row, col);
      addLog(
        `플레이어 → ${coordText} 적 방어막에 차단됨! (적 남은 방어막: ${state.enemyShield})`,
        'system'
      );
      return { outcome: 'shielded', unit: null };
    }

    state.enemyRadarPings.delete(`${row},${col}`);
    state.enemyEmptyPings.delete(`${row},${col}`);

    const result = applyShot(state.aiBoard, row, col);
    if (!result) return null;

    if (result.outcome === 'miss') {
      addLog(`플레이어 → ${coordText} 빗나감 (MISS)`, 'normal');
    } else if (result.outcome === 'hit') {
      state.run.totalHits += 1;
      addLog(`플레이어 → ${coordText} 명중! (HIT!)`, 'hit');
    } else if (result.outcome === 'sunk') {
      state.run.totalHits += 1;
      addLog(
        `플레이어 → ${coordText} 적 ${result.unit.shortName}(${result.unit.width}×${result.unit.height}) 파괴!`,
        'sunk'
      );
    }

    return result;
  }

  /* ========================================================================
     5. AI 턴, 성경 오차, 유닛 피격 훅, 턴 타이머 & 라운드 증강 판정
     ======================================================================== */

  function runAiTurn(forcedShot) {
    state.aiTimerId = null;
    stopTurnTimer();
    if (state.phase !== 'battle') return;

    const remainingPlayerUnitDims = state.playerBoard.ships
      .filter((u) => !u.sunk)
      .map((u) => ({ width: u.width, height: u.height }));

    const rawShot =
      forcedShot || state.ai.chooseShot(state.playerBoard.shots, remainingPlayerUnitDims);
    if (!rawShot) {
      state.isBusy = false;
      state.turn = 'player';
      renderAll();
      startTurnTimerFor('player');
      return;
    }

    const ctx = createAugmentContext();

    // [아이템: 성경] 활성화 시 상대가 선택한 칸에서 1칸 오차 적용
    const shot = AUG_ENGINE.onEnemyAim(rawShot, ctx);
    const coordText = formatCoord(shot.row, shot.col);
    state.lastAiShot = { row: shot.row, col: shot.col };

    const result = applyShot(state.playerBoard, shot.row, shot.col);
    if (result) {
      state.ai.notifyResult(shot.row, shot.col, result);

      if (result.outcome === 'miss') {
        addLog(`${state.opponentName} → ${coordText} 빗나감`, 'normal');
      } else if (result.outcome === 'hit') {
        const label = result.unit.kind === 'structure' ? '구조물' : '우주선';
        addLog(`${state.opponentName} → ${coordText} 아군 ${result.unit.shortName}(${label}) 피격!`, 'hit');
        AUG_ENGINE.onPlayerUnitHit(result.unit, result.outcome, ctx);
      } else if (result.outcome === 'sunk') {
        const label = result.unit.kind === 'structure' ? '구조물' : '우주선';
        addLog(
          `${state.opponentName} → ${coordText} 아군 ${result.unit.shortName}(${label}) 파괴!`,
          'sunk'
        );
        AUG_ENGINE.onPlayerUnitHit(result.unit, result.outcome, ctx);
      }
    }

    state.aiRoundActions += 1;
    state.battleTurn += 1;

    // 패배 판정: 아군 우주선이 모두 파괴되면(구조물만 남아도) 즉시 패배!
    if (isFleetDefeated(state.playerBoard)) {
      finishRunDefeat();
      return;
    }

    // 턴 종료 시 생존 유닛 타이머 & 쿨타임 갱신 (탐사선 5턴 · 타이탄 3턴 · 중성자 3턴 · SAR 10턴)
    AUG_ENGINE.onTurnEnd(state.run.towerAugments, ctx);

    state.isBusy = false;
    state.turn = 'player';

    // 라운드 증강 조건 확인 (활성화된 모드에서 나·상대 N회씩 교전)
    if (state.modeHandler.useRoundAugments) {
      const needed = AUGMENTS.exchangesPerRound || 5;
      if (state.playerRoundActions >= needed && state.aiRoundActions >= needed) {
        state.playerRoundActions = 0;
        state.aiRoundActions = 0;
        state.roundNumber += 1;
        openAugmentDraft('round');
        return;
      }
    }

    renderAll();
    if (isTurnTimerEnabled()) {
      startTurnTimerFor('player');
    }
  }

  /* ========================================================================
     6. 증강 선택 모달 (라운드 증강 & 섹터 클리어 영구 증강)
     ======================================================================== */

  function openAugmentDraft(draftType) {
    stopTurnTimer();

    const choices = AUG_ENGINE.rollDraftChoices(
      draftType,
      state.run.towerAugments,
      AUGMENTS.draftChoiceCount
    );

    if (choices.length === 0) {
      if (draftType === 'tower') {
        proceedAfterTowerDraft();
      } else {
        renderAll();
        if (state.phase === 'battle') {
          startTurnTimerFor('player');
        }
      }
      return;
    }

    state.pendingDraft = {
      type: draftType,
      choices
    };

    renderAll();
  }

  function recordPersistentAugment(augmentDef) {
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
  }

  function selectAugmentChoice(augmentDef) {
    if (!state.pendingDraft || !augmentDef) return;

    const draftType = state.pendingDraft.type;
    state.pendingDraft = null;

    if (draftType === 'round') {
      state.roundAugmentsPicked.push(augmentDef);
    }

    if (draftType === 'tower' || augmentDef.persistent) {
      recordPersistentAugment(augmentDef);
    }

    AUG_ENGINE.applyAugmentEffect(augmentDef, createAugmentContext());

    if (draftType === 'tower') {
      proceedAfterTowerDraft();
      return;
    }

    renderAll();
    if (state.phase === 'battle' && state.turn === 'player') {
      startTurnTimerFor('player');
    }
  }

  function buildModeOutcomeContext() {
    const aliveStructures = getStructuresOnly(state.playerBoard).filter((u) => !u.sunk).length;
    return {
      currentFloor: state.run.floor,
      matchInfo: state.floorInfo,
      opponentName: state.opponentName,
      enemiesDefeated: state.run.enemiesDefeated,
      totalTowerStacks: getTotalTowerStacks(),
      accuracy: getRunAccuracy(),
      aliveStructures,
      addLog,
      incrementEnemiesDefeated() {
        state.run.enemiesDefeated += 1;
      },
      openAugmentDraft,
      advanceToFloor(nextFloor) {
        prepareFloorSetup(nextFloor);
      },
      showBossClearBanner(title, summary) {
        state.phase = 'boss_clear';
        dom.resultBanner.classList.remove('defeat');
        dom.resultTitle.textContent = title;
        dom.resultSummary.textContent = summary;
        dom.btnContinueEndless.classList.remove('hidden');
        renderAll();
      },
      showDefeatBanner(title, summary, logText) {
        state.phase = 'gameover';
        state.isBusy = false;
        state.pendingDraft = null;
        dom.resultBanner.classList.add('defeat');
        dom.resultTitle.textContent = title;
        dom.resultSummary.textContent = summary;
        dom.btnContinueEndless.classList.add('hidden');
        if (logText) addLog(logText, 'hit');
        renderAll();
      },
      showPvpResultBanner(isWin, title, summary) {
        state.phase = isWin ? 'boss_clear' : 'gameover';
        state.isBusy = false;
        state.pendingDraft = null;
        dom.resultBanner.classList.toggle('defeat', !isWin);
        dom.resultTitle.textContent = title;
        dom.resultSummary.textContent = summary;
        dom.btnContinueEndless.classList.add('hidden');
        renderAll();
      }
    };
  }

  function handleFloorVictory() {
    clearPendingAiTimer();
    stopTurnTimer();
    state.isBusy = false;
    state.modeHandler.handleVictory(buildModeOutcomeContext());
  }

  function proceedAfterTowerDraft() {
    if (typeof state.modeHandler.handleAfterTowerDraft === 'function') {
      state.modeHandler.handleAfterTowerDraft(buildModeOutcomeContext());
      return;
    }
    prepareFloorSetup(state.run.floor + 1);
  }

  function finishRunDefeat() {
    clearPendingAiTimer();
    stopTurnTimer();
    state.modeHandler.handleDefeat(buildModeOutcomeContext());
  }

  function getTotalTowerStacks() {
    return state.run.towerAugments.reduce((sum, item) => sum + item.stacks, 0);
  }

  /* ========================================================================
     7. 배치 단계 인터랙션 (구조물 이동 불가 강제!)
     ======================================================================== */

  function selectNextUnplacedShip() {
    const placedIds = new Set(state.playerBoard.ships.map((s) => s.id));
    const allMovable = getAllPlayerMovableShipDefs();
    const nextShip = allMovable.find((s) => !placedIds.has(s.id));
    state.selectedShipId = nextShip ? nextShip.id : null;
  }

  function toggleOrientation() {
    if (!state.playerBoard) return;
    if (state.phase === 'battle' && state.selectedSkillId === 'neutron_laser') {
      state.laserAxis = state.laserAxis === 'horizontal' ? 'vertical' : 'horizontal';
      renderHeaderAndStatus();
      renderEnemySkillPreview();
      return;
    }
    state.orientation = state.orientation === 'horizontal' ? 'vertical' : 'horizontal';
    renderSetupControls();
    renderPlacementPreview();
  }

  function handlePlayerGridClick(row, col) {
    if (state.phase !== 'setup') return;

    const existing = state.playerBoard.grid[row][col];
    if (existing) {
      const unit = state.playerBoard.ships.find((u) => u.id === existing.shipId);
      if (unit && (unit.immovable || unit.kind === 'structure')) {
        addLog(`[구조물] ${unit.shortName}은(는) 어떤 경우에도 이동할 수 없습니다.`, 'system');
        dom.statusMessage.textContent = `구조물(${unit.shortName})은 어떤 경우에도 이동할 수 없습니다!`;
        return;
      }

      const removed = removeUnitFromBoard(state.playerBoard, existing.shipId);
      if (removed) {
        state.selectedShipId = removed.id;
        state.orientation = removed.orientation;
        renderAll();
      }
      return;
    }

    if (!state.selectedShipId) return;
    const shipDef = getAllPlayerMovableShipDefs().find((s) => s.id === state.selectedShipId);
    if (!shipDef) return;

    const placed = placeUnitOnBoard(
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

  function buildBoardStructure(frameEl, colEl, rowEl, gridEl, owner, boardSize) {
    frameEl.style.setProperty('--board-size', String(boardSize));
    colEl.innerHTML = '';
    rowEl.innerHTML = '';
    gridEl.innerHTML = '';

    for (let i = 0; i < boardSize; i++) {
      const colLabel = document.createElement('span');
      colLabel.textContent = String(i + 1);
      colEl.appendChild(colLabel);

      const rowLabel = document.createElement('span');
      rowLabel.textContent = CONFIG.rowLabels[i] || String(i + 1);
      rowEl.appendChild(rowLabel);
    }

    for (let r = 0; r < boardSize; r++) {
      for (let c = 0; c < boardSize; c++) {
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
    renderUnitTimersStrip();
    renderSkillBar();
    renderAugmentTrays();
    renderAugmentModal();

    const labels = state.modeHandler.getLabels(state.run.floor);
    dom.playerBoardSizeTag.textContent = `${state.playerBoard.size}×${state.playerBoard.size} · ${state.playerName}`;
    dom.enemyBoardSizeTag.textContent = `${state.aiBoard.size}×${state.aiBoard.size} · ${state.opponentName || labels.enemyBoardTagSuffix}`;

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
    dom.towerFloorTitle.textContent = state.modeHandler.getHeaderTitle(info, state.opponentName);
    dom.towerEnemyDesc.textContent = info.description;

    const activeDiff = resolveFloorAiDifficulty(info);
    dom.towerEnemyBadge.textContent = state.modeHandler.getHeaderBadgeText(
      info,
      activeDiff,
      state.enemyShield
    );
    dom.towerEnemyBadge.classList.toggle('boss-badge', Boolean(info.isBoss));

    dom.towerProgressNodes.innerHTML = '';
    const nodes = state.modeHandler.getProgressNodes(state.run.floor);
    nodes.forEach((n) => {
      const node = document.createElement('span');
      node.className = 'tower-node';
      if (n.cleared) node.classList.add('cleared');
      if (n.current) node.classList.add('current');
      if (n.boss) node.classList.add('boss');
      node.textContent = n.text;
      dom.towerProgressNodes.appendChild(node);
    });
  }

  function renderHeaderAndStatus() {
    const labels = state.modeHandler.getLabels(state.run.floor);
    dom.phaseBadge.classList.remove('phase-battle', 'phase-gameover');
    dom.btnNewRun.textContent = labels.restartButton;
    dom.btnPlayAgain.textContent = labels.playAgainButton;

    if (state.phase === 'setup') {
      dom.phaseBadge.textContent = labels.setupBadge;
      const allMovable = getAllPlayerMovableShipDefs();
      const placedCount = getShipsOnly(state.playerBoard).length;
      const remaining = allMovable.length - placedCount;
      dom.statusMessage.textContent =
        remaining > 0
          ? `${labels.setupBadge} 준비: 아군 전함 구역에 우주 전함을 배치하세요. (남은 전함: ${remaining}척)`
          : `${labels.setupBadge} 완료! 진형을 조정하거나 [${labels.startButton}]을 누르세요.`;
      dom.setupPanel.classList.remove('hidden');
      dom.battleHud.classList.add('hidden');
      dom.resultBanner.classList.add('hidden');
      dom.playerGrid.classList.add('interactive');
      dom.enemyGrid.classList.remove('interactive');
    } else if (state.phase === 'battle') {
      dom.phaseBadge.textContent = labels.battleBadge;
      dom.phaseBadge.classList.add('phase-battle');

      if (state.pendingDraft) {
        dom.statusMessage.textContent =
          state.pendingDraft.type === 'round'
            ? '5교전 라운드 완료! 아래 팝업에서 라운드 증강 1개를 선택하세요.'
            : '상대 함대 격멸! 핵심 영구 증강 1개를 선택하세요.';
      } else if (state.selectedSkillId) {
        const skillDef = AUG_ENGINE.getSkillDefinition(state.selectedSkillId);
        const extraHint =
          state.selectedSkillId === 'neutron_laser'
            ? ` (방향: ${state.laserAxis === 'vertical' ? '세로 줄' : '가로 줄'} · R키로 전환)`
            : '';
        dom.statusMessage.textContent =
          `[스킬 선택됨: ${skillDef.name}]${extraHint} 적 함대 레이더에서 목표 좌표를 클릭하세요!`;
      } else if (isTurnTimerEnabled()) {
        dom.statusMessage.textContent =
          state.turn === 'player'
            ? `${state.playerName} 턴 (남은 시간 ${state.turnTimer.playerRemaining}초) — 우측 레이더에서 좌표를 클릭하거나 스킬/아이템을 사용하세요.`
            : `${state.opponentName} 턴 (남은 시간 ${state.turnTimer.opponentRemaining}초) — 좌표를 조준하는 중입니다...`;
      } else {
        dom.statusMessage.textContent =
          state.turn === 'player'
            ? '아군 함대 턴 — 적 함대 레이더(우측)에서 함포 사격 좌표를 클릭하거나 하단 스킬/아이템을 사용하세요.'
            : `${state.opponentName} 사격통제 AI가 좌표를 조준하는 중입니다...`;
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
        state.modeHandler.id === 'pvp'
          ? state.phase === 'boss_clear'
            ? 'PvP 승리!'
            : 'PvP 종료'
          : state.phase === 'boss_clear'
            ? '은하 제패!'
            : '함대 전멸';
      dom.phaseBadge.classList.add('phase-gameover');
      dom.statusMessage.textContent =
        state.modeHandler.id === 'pvp'
          ? 'PvP 매치가 종료되었습니다. 재대전을 시작하거나 메인 메뉴로 돌아갈 수 있습니다.'
          : state.phase === 'boss_clear'
            ? '5전구 보스 함대를 격침했습니다! 6전구 무한 심우주 전선을 계속하거나 새 원정을 시작할 수 있습니다.'
            : '모든 아군 우주 전함이 격침되었습니다. 1전구부터 새 원정에 도전해 보세요.';
      dom.setupPanel.classList.add('hidden');
      dom.battleHud.classList.remove('hidden');
      dom.resultBanner.classList.remove('hidden');
      dom.playerGrid.classList.remove('interactive');
      dom.enemyGrid.classList.remove('interactive');
    }
  }

  function renderSetupControls() {
    const labels = state.modeHandler.getLabels(state.run.floor);
    dom.btnRotate.textContent =
      state.orientation === 'horizontal' ? '방향: 가로 (R)' : '방향: 세로 (R)';

    const allMovable = getAllPlayerMovableShipDefs();
    const placedIds = new Set(state.playerBoard.ships.map((s) => s.id));
    const placedMovableCount = allMovable.filter((s) => placedIds.has(s.id)).length;
    dom.btnStartBattle.disabled = placedMovableCount < allMovable.length;
    dom.btnStartBattle.textContent = labels.startButton;

    const hasStructures = state.run.lockedStructures.length > 0;
    dom.setupFloorNote.textContent =
      state.run.floor === 1
        ? labels.setupFirstNote
        : hasStructures
          ? '이전 진형이 유지되었습니다. 구조물은 어떤 경우에도 이동할 수 없으며, 우주 전함만 재배치할 수 있습니다.'
          : '이전 매치의 우주 전함 진형이 자동 유지되었습니다. 원하는 대로 수정하거나 바로 시작하세요!';

    dom.shipDock.innerHTML = '';

    for (const shipDef of allMovable) {
      const isPlaced = placedIds.has(shipDef.id);
      const isSelected = state.selectedShipId === shipDef.id;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'dock-item';
      if (isPlaced) btn.classList.add('placed');
      if (isSelected) btn.classList.add('selected');

      btn.innerHTML = `
        <div class="dock-item-top">
          <span>${shipDef.shortName} (${shipDef.width}×${shipDef.height})</span>
          <span class="dock-status">${isPlaced ? '배치 완료' : '대기'}</span>
        </div>
        <div class="dock-preview"></div>
      `;

      const previewBox = btn.querySelector('.dock-preview');
      previewBox.appendChild(createAssetImage(shipDef.image, shipDef.name, ''));

      btn.addEventListener('click', () => {
        if (isPlaced) {
          removeUnitFromBoard(state.playerBoard, shipDef.id);
        }
        state.selectedShipId = shipDef.id;
        renderAll();
      });

      dom.shipDock.appendChild(btn);
    }
  }

  function renderHudAndRoundGauge() {
    const labels = state.modeHandler.getLabels(state.run.floor);
    dom.statFloor.textContent = labels.floorStat;
    dom.statTurn.textContent = `${state.battleTurn}T`;
    dom.statShields.textContent = `${state.enemyShield}`;
    dom.statAccuracy.textContent = `${getRunAccuracy()}%`;

    const playerShipsTotal = getShipsOnly(state.playerBoard).length;
    const playerStructuresAlive = getStructuresOnly(state.playerBoard).filter((u) => !u.sunk).length;
    const structTag = playerStructuresAlive > 0 ? ` (구조물 ${playerStructuresAlive})` : '';
    dom.statPlayerAlive.textContent = `${getAliveShipsCount(state.playerBoard)} / ${playerShipsTotal}${structTag}`;
    dom.statAiAlive.textContent = `${getAliveShipsCount(state.aiBoard)} / ${getShipsOnly(state.aiBoard).length}`;

    if (dom.roundGaugeBox) {
      dom.roundGaugeBox.classList.toggle('hidden', !state.modeHandler.useRoundAugments);
    }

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
    renderTurnTimerUI();
  }

  function renderTurnTimerUI() {
    if (!dom.playerTimerCard || !dom.opponentTimerCard) return;

    const showTimers = isTurnTimerEnabled();
    dom.playerTimerCard.classList.toggle('hidden', !showTimers);
    dom.opponentTimerCard.classList.toggle('hidden', !showTimers);

    if (!showTimers) return;

    const isBattle = state.phase === 'battle' && !state.pendingDraft;
    const isPlayerActive = isBattle && state.turn === 'player';
    const isOpponentActive = isBattle && state.turn === 'ai';

    if (dom.statPlayerTimerLabel) {
      dom.statPlayerTimerLabel.textContent = `${state.playerName} 턴`;
    }
    if (dom.statOpponentTimerLabel) {
      dom.statOpponentTimerLabel.textContent = `${state.opponentName} 턴`;
    }

    dom.statPlayerTimer.textContent = `${state.turnTimer.playerRemaining}초`;
    dom.statOpponentTimer.textContent = `${state.turnTimer.opponentRemaining}초`;

    const playerWarn = isPlayerActive && state.turnTimer.playerRemaining <= 5;
    const oppWarn = isOpponentActive && state.turnTimer.opponentRemaining <= 5;

    dom.statPlayerTimer.style.color = playerWarn
      ? '#f87171'
      : isPlayerActive
        ? '#38bdf8'
        : '#94a3b8';
    dom.statOpponentTimer.style.color = oppWarn
      ? '#f87171'
      : isOpponentActive
        ? '#fbbf24'
        : '#94a3b8';
  }

  function renderUnitTimersStrip() {
    const pills = [];
    const passives = AUG_ENGINE.computePassiveSummary(state.run.towerAugments);

    if (state.playerBoard.ships.some((u) => u.unitType === 'probe' && !u.sunk)) {
      const mod = state.timers.probe % passives.probeIntervalTurns;
      pills.push({
        text: `탐사선 스캔: ${mod}/${passives.probeIntervalTurns}턴`,
        cls: ''
      });
    }

    if (state.playerBoard.ships.some((u) => u.unitType === 'titan' && !u.sunk)) {
      const mod = state.timers.titan % passives.titanIntervalTurns;
      pills.push({
        text: `타이탄 추가공격: ${mod}/${passives.titanIntervalTurns}턴`,
        cls: ''
      });
    }

    if (state.playerBoard.ships.some((u) => u.unitType === 'neutron_accel' && !u.sunk)) {
      const ready = (state.skillCharges.neutron_laser || 0) > 0;
      pills.push({
        text: ready
          ? '중성자 레이저: 발사 가능!'
          : `중성자 가속기 충전: ${state.timers.neutron}/${passives.neutronChargeTurns}턴`,
        cls: ready ? 'ready' : 'warn'
      });
    }

    if (passives.hasSarRadar) {
      const ready = (state.skillCharges.sar_radar || 0) > 0;
      pills.push({
        text: ready
          ? 'SAR 레이더: 사용 가능 (턴 소모 없음)'
          : `SAR 레이더 쿨타임: ${state.sarCooldownRemaining}턴`,
        cls: ready ? 'ready' : ''
      });
    }

    if (state.bibleArmed) {
      pills.push({
        text: '성경 활성화됨: 다음 적 공격 1칸 오차 대기',
        cls: 'armed'
      });
    }

    if (state.extraPlayerTurns > 0) {
      pills.push({
        text: `추가 공격 기회 +${state.extraPlayerTurns}`,
        cls: 'ready'
      });
    }

    dom.unitTimersStrip.innerHTML = '';
    if (pills.length === 0) {
      dom.unitTimersStrip.classList.add('hidden');
      return;
    }

    dom.unitTimersStrip.classList.remove('hidden');
    pills.forEach((p) => {
      const span = document.createElement('span');
      span.className = `timer-pill ${p.cls}`.trim();
      span.textContent = p.text;
      dom.unitTimersStrip.appendChild(span);
    });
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
    normalBtn.innerHTML = `<span>함포 사격 (1칸)</span><span class="skill-count">∞</span>`;
    normalBtn.addEventListener('click', () => {
      state.selectedSkillId = null;
      renderAll();
    });
    dom.skillBar.appendChild(normalBtn);

    // 액티브 스킬 / 아이템 버튼들
    Object.values(AUGMENTS.skills || {}).forEach((skillDef) => {
      const charges = state.skillCharges[skillDef.id] || 0;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'skill-btn';
      if (charges === 0) btn.classList.add('empty');
      if (state.selectedSkillId === skillDef.id) btn.classList.add('active');
      if (skillDef.id === 'bible' && state.bibleArmed) btn.classList.add('armed');
      btn.disabled = charges === 0 || state.phase !== 'battle' || state.turn !== 'player';
      btn.title = skillDef.description;

      const icon = createAssetImage(skillDef.icon, skillDef.shortName, 'skill-icon');
      const label = document.createElement('span');
      label.textContent =
        skillDef.id === 'bible' && state.bibleArmed
          ? `${skillDef.shortName} (활성)`
          : skillDef.shortName;

      const count = document.createElement('span');
      count.className = 'skill-count';
      if (skillDef.id === 'sar_radar' && charges === 0 && state.sarCooldownRemaining > 0) {
        count.textContent = `${state.sarCooldownRemaining}T`;
      } else {
        count.textContent = String(charges);
      }

      btn.appendChild(icon);
      btn.appendChild(label);
      btn.appendChild(count);

      btn.addEventListener('click', () => {
        if (charges <= 0) return;
        if (skillDef.instantActivate) {
          handleInstantSkillClick(skillDef.id);
          return;
        }
        state.selectedSkillId =
          state.selectedSkillId === skillDef.id ? null : skillDef.id;
        renderAll();
      });

      dom.skillBar.appendChild(btn);
    });
  }

  function renderAugmentTrays() {
    dom.towerAugmentsTray.innerHTML = '';
    if (state.run.towerAugments.length === 0) {
      dom.towerAugmentsTray.innerHTML =
        '<span class="tray-empty">핵심 영구 증강(전장·우주선·구조물·정보)이 여기에 표시됩니다.</span>';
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
      dom.augmentModalTitle.textContent = '라운드 핵심 증강 선택';
      dom.augmentModalSubtitle.textContent =
        `나와 적이 ${AUGMENTS.exchangesPerRound}회씩 교전을 마쳤습니다! 증강 1개를 선택하세요.`;
    } else {
      dom.augmentModalBadge.textContent = `${state.run.floor}전구 상대 함대 격멸 보상`;
      dom.augmentModalBadge.className = 'modal-badge tower-badge';
      dom.augmentModalTitle.textContent = '전구 정복 핵심 증강 선택';
      dom.augmentModalSubtitle.textContent =
        `${state.opponentName}을(를) 격멸했습니다! 다음 전구로 이어갈 핵심 증강 1개를 선택하세요.`;
    }

    dom.augmentCards.innerHTML = '';

    choices.forEach((aug) => {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = `augment-card rarity-${aug.rarity || 'common'}`;

      const ownedEntry = state.run.towerAugments.find((item) => item.id === aug.id);
      const badgeLabel = ownedEntry
        ? `${aug.category} · ${ownedEntry.stacks}중첩 → ${ownedEntry.stacks + 1}중첩`
        : aug.category || '핵심 증강';

      const headerDiv = document.createElement('div');
      headerDiv.className = 'augment-card-top';
      headerDiv.innerHTML = `<span class="aug-category">${badgeLabel}</span>`;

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

    for (const unit of board.ships) {
      if (!revealAll && !unit.sunk) {
        continue;
      }

      const wrap = document.createElement('div');
      wrap.className = 'ship-sprite-wrap';
      if (unit.sunk) wrap.classList.add('is-sunk');
      if (unit.kind === 'structure') wrap.classList.add('is-structure');

      const useSeparateVertical =
        unit.orientation === 'vertical' && Boolean(unit.verticalImage);

      if (unit.orientation === 'horizontal') {
        wrap.style.left = `calc(${unit.col} * var(--cell-size))`;
        wrap.style.top = `calc(${unit.row} * var(--cell-size))`;
        wrap.style.width = `calc(${unit.width} * var(--cell-size))`;
        wrap.style.height = `calc(${unit.height} * var(--cell-size))`;
      } else if (useSeparateVertical) {
        wrap.style.left = `calc(${unit.col} * var(--cell-size))`;
        wrap.style.top = `calc(${unit.row} * var(--cell-size))`;
        wrap.style.width = `calc(${unit.height} * var(--cell-size))`;
        wrap.style.height = `calc(${unit.width} * var(--cell-size))`;
      } else {
        // verticalImage 가 null이면 가로 assets 이미지를 90도 자동 회전 (2D width×height 대응)
        wrap.classList.add('vertical-rotated');
        wrap.style.left = `calc(${unit.col + unit.height} * var(--cell-size))`;
        wrap.style.top = `calc(${unit.row} * var(--cell-size))`;
        wrap.style.width = `calc(${unit.width} * var(--cell-size))`;
        wrap.style.height = `calc(${unit.height} * var(--cell-size))`;
      }

      const imgSrc = useSeparateVertical ? unit.verticalImage : unit.image;
      const img = createAssetImage(imgSrc, unit.name, 'ship-sprite-img');
      wrap.appendChild(img);
      layerEl.appendChild(wrap);
    }
  }

  function renderMarkerLayer(layerEl, board, owner) {
    layerEl.innerHTML = '';

    if (owner === 'enemy') {
      // 1) 적 기체 탐지 핑
      state.enemyRadarPings.forEach((key) => {
        const [r, c] = key.split(',').map(Number);
        if (board.shots[r][c] !== null) return;
        appendMarker(layerEl, r, c, ASSETS.markers.radar, '기체 탐지', 'radar-pulse');
      });

      // 2) 빈 우주 공간 확인 핑 (탐사선/에너지 벡터 해석기 공개 결과)
      state.enemyEmptyPings.forEach((key) => {
        const [r, c] = key.split(',').map(Number);
        if (board.shots[r][c] !== null) return;
        appendMarker(layerEl, r, c, ASSETS.markers.scannedEmpty, '빈 공간 확인', 'scanned-empty');
      });

      // 3) SAR 레이더 3×3 척수 결과 배지 (스캔된 실제 범위 크기에 맞춰 표시 · 위치 비공개)
      state.sarScans.forEach((scan) => {
        const badge = document.createElement('div');
        badge.className = 'sar-scan-badge';
        const minRow = Math.max(0, scan.row - 1);
        const maxRow = Math.min(board.size - 1, scan.row + 1);
        const minCol = Math.max(0, scan.col - 1);
        const maxCol = Math.min(board.size - 1, scan.col + 1);
        badge.style.left = `calc(${minCol} * var(--cell-size))`;
        badge.style.top = `calc(${minRow} * var(--cell-size))`;
        badge.style.width = `calc(${maxCol - minCol + 1} * var(--cell-size))`;
        badge.style.height = `calc(${maxRow - minRow + 1} * var(--cell-size))`;
        badge.innerHTML = `<span class="sar-scan-label">SAR: ${scan.count}척</span>`;
        layerEl.appendChild(badge);
      });
    }

    // 4) 명중 / 빗나감 / 파괴 마커
    for (let r = 0; r < board.size; r++) {
      for (let c = 0; c < board.size; c++) {
        const shotState = board.shots[r][c];
        if (!shotState) continue;
        appendMarker(layerEl, r, c, ASSETS.markers[shotState], shotState, '');
      }
    }

    // 5) 방어막 순간 플래시
    state.shieldFlashes
      .filter((f) => f.owner === owner)
      .forEach((f) => {
        appendMarker(layerEl, f.row, f.col, ASSETS.markers.shield, '방어막', 'shield-flash');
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
      const cell = getCellEl(dom.playerGrid, state.playerBoard.size, state.lastAiShot.row, state.lastAiShot.col);
      if (cell) cell.classList.add('last-shot');
    }

    if (state.lastPlayerShot) {
      const cell = getCellEl(dom.enemyGrid, state.aiBoard.size, state.lastPlayerShot.row, state.lastPlayerShot.col);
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

    const shipDef = getAllPlayerMovableShipDefs().find((s) => s.id === state.selectedShipId);
    if (!shipDef) return;

    const { row, col } = state.hoverCell;
    const valid = canPlaceUnit(
      state.playerBoard,
      row,
      col,
      shipDef.width,
      shipDef.height,
      state.orientation
    );
    const coords = getUnitCoords(row, col, shipDef.width, shipDef.height, state.orientation);
    const cls = valid ? 'preview-valid' : 'preview-invalid';

    coords.forEach(({ row: r, col: c }) => {
      const cell = getCellEl(dom.playerGrid, state.playerBoard.size, r, c);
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
      state.aiBoard.size,
      { laserAxis: state.laserAxis }
    );
    const cls = state.selectedSkillId === 'sar_radar' ? 'sonar-preview' : 'skill-preview';

    targets.forEach(({ row: r, col: c }) => {
      const cell = getCellEl(dom.enemyGrid, state.aiBoard.size, r, c);
      if (cell) cell.classList.add(cls);
    });
  }

  function renderFleetStatus(containerEl, board, isPlayer) {
    containerEl.innerHTML = '';

    const unitsToShow = isPlayer ? board.ships : board.ships.length > 0 ? board.ships : ASSETS.ships;

    for (const unit of unitsToShow) {
      const isSunk = Boolean(unit.sunk);
      const isStruct = unit.kind === 'structure';

      const pill = document.createElement('span');
      pill.className = 'fleet-pill';
      if (isSunk) pill.classList.add('sunk');
      if (isStruct) pill.classList.add('structure-pill');

      const img = createAssetImage(unit.image, unit.shortName, '');
      const label = document.createElement('span');
      const roleTag = isStruct ? '구조물' : `${unit.width}×${unit.height}`;
      const statusText = isSunk ? '파괴' : roleTag;
      label.textContent = `${unit.shortName} · ${statusText}`;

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
      const fallback = document.createElement('div');
      fallback.className = 'fallback-triangle';
      fallback.title = `이미지 누락: ${src}`;
      img.replaceWith(fallback);
    });

    return img;
  }

  function getCellEl(gridEl, boardSize, row, col) {
    if (row < 0 || row >= boardSize || col < 0 || col >= boardSize) {
      return null;
    }
    return gridEl.children[row * boardSize + col] || null;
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

    // 키보드 단축키: R (배치 회전 / 중성자 레이저 가로·세로 전환), Escape (선택 스킬 취소)
    window.addEventListener('keydown', (event) => {
      const tag = event.target && event.target.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || !state.playerBoard) {
        return;
      }
      if (event.key === 'r' || event.key === 'R') {
        if (state.phase === 'setup' || (state.phase === 'battle' && state.selectedSkillId === 'neutron_laser')) {
          toggleOrientation();
        }
      } else if (state.phase === 'battle' && event.key === 'Escape' && state.selectedSkillId) {
        state.selectedSkillId = null;
        renderAll();
      }
    });

    dom.btnRotate.addEventListener('click', toggleOrientation);

    dom.btnRandom.addEventListener('click', () => {
      placeMovableShipsRandomly(state.playerBoard, getAllPlayerMovableShipDefs());
      state.selectedShipId = null;
      state.hoverCell = null;
      renderAll();
    });

    dom.btnResetSetup.addEventListener('click', () => {
      clearMovableShipsOnly(state.playerBoard);
      selectNextUnplacedShip();
      state.hoverCell = null;
      renderAll();
    });

    dom.btnStartBattle.addEventListener('click', startBattle);

    dom.btnNewRun.addEventListener('click', () => {
      if (state.modeHandler.id === 'pvp') {
        prepareFloorSetup(state.run.floor);
      } else {
        startNewRun();
      }
    });
    dom.btnPlayAgain.addEventListener('click', () => {
      if (state.modeHandler.id === 'pvp' && state.modeHandler.getNextRematchNumber) {
        prepareFloorSetup(state.modeHandler.getNextRematchNumber());
      } else {
        startNewRun();
      }
    });
    dom.btnContinueEndless.addEventListener('click', () => {
      prepareFloorSetup(state.run.floor + 1);
    });

    dom.aiDifficulty.addEventListener('change', () => {
      if (state.ai && state.floorInfo) {
        state.ai.setDifficulty(resolveFloorAiDifficulty(state.floorInfo));
      }
      resetTurnTimersToLimit();
      if (isTurnTimerEnabled() && state.phase === 'battle' && !state.pendingDraft) {
        startTurnTimerFor(state.turn);
      }
      const timerSuffix = isTurnTimerEnabled()
        ? ` (양쪽 턴 제한시간: ${state.turnTimer.limitSeconds}초)`
        : '';
      addLog(
        `난이도 설정이 [${dom.aiDifficulty.selectedOptions[0].textContent}] 모드로 변경되었습니다.${timerSuffix}`,
        'system'
      );
      renderTowerHeader();
      renderHeaderAndStatus();
      renderTurnTimerUI();
    });
  }

  window.BattleSpaceGame = {
    startMode,
    pauseAndCleanup
  };

  window.addEventListener('DOMContentLoaded', initGame);
})();
