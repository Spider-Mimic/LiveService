/* ==========================================================================
   BATTLE SPACE - PvE 전용 게임 엔진 (js/pve-game.js)
   --------------------------------------------------------------------------
   [역할]
   - PvE(1~5전구 + 무한 심우주 등반 로그라이크) 전용 게임 루프 및 렌더링을 담당합니다.
   - PvE에서는 턴 제한시간 타이머를 사용하지 않습니다.
   - PvP 코드와 완전히 분리되어 있으므로 PvE 규칙/밸런스 수정 시 PvP에 영향이 없습니다.
   ========================================================================== */

(function (global) {
  'use strict';

  const CONFIG = global.GAME_CONFIG;
  const ASSETS = global.ASSETS_CONFIG;
  const AUGMENTS = global.AUGMENTS_CONFIG;
  const AUG_ENGINE = global.AugmentEngine;
  const MODE = global.PveMode;

  let nextUnitUid = 1;
  function createUid(prefix) {
    nextUnitUid += 1;
    return `pve_${prefix}_${nextUnitUid}`;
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

    roundGaugeBox: document.querySelector('.round-gauge-box'),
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
    statFloor: document.getElementById('stat-floor'),
    statTurn: document.getElementById('stat-turn'),
    statShields: document.getElementById('stat-shields'),
    statAccuracy: document.getElementById('stat-accuracy'),
    statPlayerAlive: document.getElementById('stat-player-alive'),
    statAiAlive: document.getElementById('stat-ai-alive'),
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
     PvE 전역 상태 객체
     ------------------------------------------------------------------------ */
  const state = {
    isActive: false,
    phase: 'setup', // 'setup' | 'battle' | 'boss_clear' | 'gameover'
    turn: 'player', // 'player' | 'ai'
    isBusy: false,
    orientation: 'horizontal',
    laserAxis: 'horizontal',
    selectedShipId: null,
    hoverCell: null,
    enemyHoverCell: null,

    playerName: '아군 함대',
    opponentName: '',

    run: {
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
    },

    floorInfo: null,
    playerBoard: null,
    aiBoard: null,
    ai: null,
    aiTimerId: null,

    battleTurn: 0,
    roundNumber: 1,
    playerRoundActions: 0,
    aiRoundActions: 0,
    extraPlayerTurns: 0,

    enemyShield: 0,
    enemyRadarPings: new Set(),
    enemyEmptyPings: new Set(),
    sarScans: [],
    gammaScans: [],
    shieldFlashes: [],

    timers: {
      probe: 0,
      titan: 0,
      neutron: 0,
      sun: 0,
      moon: 0
    },
    sarCooldownRemaining: 0,
    sarCooldownMax: 10,
    bibleArmed: false,
    gravityNextTurnSeconds: 0,
    tachyonLanceUnlocked: false,
    ofThrusterUsed: false,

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
      immovable: Boolean(unitDef.immovable),
      setupMovable: Boolean(unitDef.setupMovable),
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
    if (target.immovable) {
      return null;
    }

    const [removed] = board.ships.splice(index, 1);
    removed.cells.forEach(({ row, col }) => {
      board.grid[row][col] = null;
    });

    return removed;
  }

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

  function getAllPlayerMovableShipDefs() {
    return [...ASSETS.ships, ...state.run.bonusShips];
  }

  function getMovableUnitsOnly(board) {
    return board.ships.filter((u) => !u.immovable);
  }

  function clearMovableShipsOnly(board) {
    const movableIds = getMovableUnitsOnly(board).map((u) => u.id);
    movableIds.forEach((id) => removeUnitFromBoard(board, id));
  }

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

  function relocatePlayerShipRandomly(ship, incomingShot) {
    const board = state.playerBoard;
    if (!board || !ship || ship.immovable || ship.kind === 'structure') return null;

    // 기존 피격 부위(partIndex) 보존
    const hitPartIndices = new Set();
    ship.cells.forEach(({ row, col }, idx) => {
      if (board.shots[row][col] === 'hit') {
        hitPartIndices.add(idx);
      }
    });

    // 기존 위치 점유 해제
    const oldRow = ship.row;
    const oldCol = ship.col;
    const oldOri = ship.orientation;
    ship.cells.forEach(({ row, col }) => {
      board.grid[row][col] = null;
    });

    const orientations = ship.width === ship.height ? ['horizontal'] : ['horizontal', 'vertical'];
    const candidates = [];

    for (const ori of orientations) {
      const { cols, rows } = getUnitSpan(ship.width, ship.height, ori);
      for (let r = 0; r <= board.size - rows; r++) {
        for (let c = 0; c <= board.size - cols; c++) {
          if (r === oldRow && c === oldCol && ori === oldOri) continue;
          const coords = getUnitCoords(r, c, ship.width, ship.height, ori);
          const valid = coords.every(({ row: cr, col: cc }) => {
            if (incomingShot && cr === incomingShot.row && cc === incomingShot.col) {
              return false;
            }
            return board.grid[cr][cc] === null && board.shots[cr][cc] === null;
          });
          if (valid) {
            candidates.push({ row: r, col: c, orientation: ori, coords });
          }
        }
      }
    }

    if (candidates.length === 0) {
      // 이동 가능한 빈 공간이 없으면 원위치 복원
      ship.cells.forEach(({ row, col }, idx) => {
        board.grid[row][col] = { shipId: ship.id, partIndex: idx };
      });
      return null;
    }

    // 기존 피격 마커 정리 (AI 추적 기록에서도 제거)
    ship.cells.forEach(({ row, col }) => {
      if (board.shots[row][col] === 'hit') {
        board.shots[row][col] = null;
        if (state.ai) state.ai.removeActiveHit(row, col);
      }
    });

    const picked = candidates[Math.floor(Math.random() * candidates.length)];
    ship.row = picked.row;
    ship.col = picked.col;
    ship.orientation = picked.orientation;
    ship.cells = picked.coords;

    ship.cells.forEach(({ row, col }, idx) => {
      board.grid[row][col] = { shipId: ship.id, partIndex: idx };
      if (hitPartIndices.has(idx)) {
        board.shots[row][col] = 'hit';
      }
    });

    return { row: ship.row, col: ship.col };
  }

  /* [초공간 도약] 생존 중인 모든 이동 가능 우주선을 랜덤한 위치로 일제 순간이동 */
  function hyperspaceJumpAllPlayerShips() {
    const board = state.playerBoard;
    if (!board) return 0;

    const aliveShips = board.ships.filter(
      (u) => u.kind !== 'structure' && !u.immovable && !u.sunk
    );
    if (aliveShips.length === 0) return 0;

    // 기존 좌표 백업 및 보드 점유 해제
    const backups = new Map();
    aliveShips.forEach((ship) => {
      backups.set(ship.id, {
        row: ship.row,
        col: ship.col,
        orientation: ship.orientation,
        cells: ship.cells.slice()
      });
      ship.cells.forEach(({ row, col }) => {
        board.grid[row][col] = null;
        if (board.shots[row][col] === 'hit') {
          board.shots[row][col] = null;
          if (state.ai) state.ai.removeActiveHit(row, col);
        }
      });
    });

    const sorted = aliveShips.slice().sort((a, b) => b.size - a.size);
    let movedCount = 0;

    for (const ship of sorted) {
      const orientations = ship.width === ship.height ? ['horizontal'] : ['horizontal', 'vertical'];
      const cleanCandidates = [];
      const fallbackCandidates = [];

      for (const ori of orientations) {
        const { cols, rows } = getUnitSpan(ship.width, ship.height, ori);
        for (let r = 0; r <= board.size - rows; r++) {
          for (let c = 0; c <= board.size - cols; c++) {
            const coords = getUnitCoords(r, c, ship.width, ship.height, ori);
            const noUnitOverlap = coords.every(({ row: cr, col: cc }) => board.grid[cr][cc] === null);
            if (!noUnitOverlap) continue;

            const allUnshot = coords.every(({ row: cr, col: cc }) => board.shots[cr][cc] === null);
            if (allUnshot) {
              cleanCandidates.push({ row: r, col: c, orientation: ori, coords });
            } else if (coords.every(({ row: cr, col: cc }) => board.shots[cr][cc] !== 'sunk')) {
              fallbackCandidates.push({ row: r, col: c, orientation: ori, coords });
            }
          }
        }
      }

      const pool = cleanCandidates.length > 0 ? cleanCandidates : fallbackCandidates;
      const chosen =
        pool.length > 0
          ? pool[Math.floor(Math.random() * pool.length)]
          : backups.get(ship.id);

      ship.row = chosen.row;
      ship.col = chosen.col;
      ship.orientation = chosen.orientation;
      ship.cells = chosen.coords || chosen.cells;

      ship.cells.forEach(({ row: cr, col: cc }, idx) => {
        board.grid[cr][cc] = { shipId: ship.id, partIndex: idx };
      });
      movedCount += 1;
    }

    return movedCount;
  }

  /* [궤도 절단 포격] 무작위 가로 일직선 세로 3칸을 아군·적군 구분 없이 전부 삭제 */
  function executeOrbitalCleaveBand(rowCount) {
    const height = rowCount || 3;
    const minSize = Math.min(state.playerBoard.size, state.aiBoard.size);
    const maxStart = Math.max(0, minSize - height);
    const startRow = Math.floor(Math.random() * (maxStart + 1));

    let sunkEnemyShipsCount = 0;
    const ctx = createAugmentContext();

    for (let r = startRow; r < startRow + height; r++) {
      // 1) 적 보드 가로 일직선 전체 삭제
      if (r < state.aiBoard.size) {
        for (let c = 0; c < state.aiBoard.size; c++) {
          if (state.aiBoard.shots[r][c] === null) {
            const res = resolveSinglePlayerShot(r, c);
            if (res && res.outcome === 'sunk' && res.unit && res.unit.kind !== 'structure') {
              sunkEnemyShipsCount += 1;
            }
          }
        }
      }

      // 2) 아군 보드 가로 일직선 전체 삭제 (아군·적군 구분 없음)
      if (r < state.playerBoard.size) {
        for (let c = 0; c < state.playerBoard.size; c++) {
          if (state.playerBoard.shots[r][c] === null) {
            const allyRes = applyShot(state.playerBoard, r, c);
            if (allyRes) {
              if (state.ai) state.ai.notifyResult(r, c, allyRes);
              if (allyRes.outcome === 'hit' || allyRes.outcome === 'sunk') {
                const hitHook = AUG_ENGINE.onPlayerUnitHit(
                  allyRes.unit,
                  allyRes.outcome,
                  state.run.towerAugments,
                  ctx
                );
                if (hitHook && hitHook.sunkEnemyShipsCount > 0) {
                  sunkEnemyShipsCount += hitHook.sunkEnemyShipsCount;
                }
              }
            }
          }
        }
      }
    }

    return { startRow, rowCount: height, sunkEnemyShipsCount };
  }

  function formatCoord(row, col) {
    const label = CONFIG.rowLabels[row] || String(row + 1);
    return `${label}-${col + 1}`;
  }

  function resolveFloorAiDifficulty(floorInfo) {
    return MODE.resolveDifficulty(floorInfo, dom.aiDifficulty.value);
  }

  /* ========================================================================
     2. 공격 처리, 정찰, 패배 판정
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

    // 규칙: 배(우주선)와 타키온 충전기는 한 부위만 맞아도 즉시 침몰(파괴)!
    // (에너지 벡터 해석기는 1×1, 그 외 대형 구조물은 전 부위 파괴 기준 유지)
    const requiredHits =
      targetUnit.kind === 'structure' && targetUnit.unitType !== 'tachyon_charger'
        ? targetUnit.size
        : 1;

    if (targetUnit.hits >= requiredHits) {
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
      if (!state.isActive) return;
      state.shieldFlashes = state.shieldFlashes.filter((f) => f.id !== flashId);
      renderMarkerLayer(dom.playerMarkerLayer, state.playerBoard, 'player');
      renderMarkerLayer(dom.enemyMarkerLayer, state.aiBoard, 'enemy');
    }, 950);
  }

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
     3. PvE 진입 / 종료 / 전구 전환
     ======================================================================== */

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

  function hidePvpOnlyHudElements() {
    const pCard = document.getElementById('pvp-player-timer-card');
    const oCard = document.getElementById('pvp-opponent-timer-card');
    if (pCard) pCard.classList.add('hidden');
    if (oCard) oCard.classList.add('hidden');
  }

  function syncDifficultyControlForPve() {
    const controlGroup = dom.aiDifficulty ? dom.aiDifficulty.closest('.control-group') : null;
    if (controlGroup) {
      controlGroup.classList.remove('hidden');
    }

    const diffLabel = document.querySelector('label[for="ai-difficulty"]');
    if (diffLabel) {
      diffLabel.textContent = MODE.getDifficultyControlLabel();
    }

    if (dom.aiDifficulty) {
      const labels = MODE.getDifficultyOptionLabels();
      Array.from(dom.aiDifficulty.options).forEach((opt) => {
        if (labels[opt.value]) {
          opt.textContent = labels[opt.value];
        }
      });
      dom.aiDifficulty.value = 'auto';
    }
  }

  function start() {
    state.isActive = true;
    state.playerName = MODE.getDefaultPlayerName();
    applyStaticAssets();
    hidePvpOnlyHudElements();
    syncDifficultyControlForPve();
    startNewRun();
  }

  function stop() {
    state.isActive = false;
    clearPendingAiTimer();
    state.pendingDraft = null;
    if (dom.augmentModal) {
      dom.augmentModal.classList.add('hidden');
    }
  }

  function startNewRun() {
    clearPendingAiTimer();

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
    addLog(
      'BATTLE SPACE [PvE] — 새로운 SF 우주 전함 원정이 시작되었습니다! 6척의 우주 전함을 배치하고 출격하세요.',
      'system'
    );

    prepareFloorSetup(1);
  }

  function prepareFloorSetup(floorNumber) {
    clearPendingAiTimer();

    state.run.floor = floorNumber;
    state.floorInfo = MODE.getMatchInfo(floorNumber);
    state.opponentName = MODE.getOpponentDisplayName(state.floorInfo);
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
    state.gammaScans = [];
    state.shieldFlashes = [];
    state.roundAugmentsPicked = [];
    state.timers = { probe: 0, titan: 0, neutron: 0, sun: 0, moon: 0 };
    state.sarCooldownRemaining = 0;
    state.bibleArmed = false;
    state.gravityNextTurnSeconds = 0;
    state.tachyonLanceUnlocked = false;
    state.ofThrusterUsed = false;

    // 새 라운드(전구) 시작 시 모든 증강 스킬/아이템 사용 횟수를 초기 기본 횟수로 리필
    state.skillCharges = createEmptySkillCharges();

    state.playerBoard = createEmptyBoard(state.run.playerBoardSize);
    state.aiBoard = createEmptyBoard(state.run.enemyBoardSize);

    AUG_ENGINE.resetSkillChargesForNewRound(state.run.towerAugments, createAugmentContext());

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

    state.ai = new global.BattleshipAI(
      state.playerBoard.size,
      resolveFloorAiDifficulty(state.floorInfo)
    );

    restoreLockedStructures(state.playerBoard);
    restoreSavedShipLayout(state.playerBoard, state.run.savedShipLayout);
    selectNextUnplacedShip();

    addLog(
      `=== [${state.floorInfo.title}] ${state.opponentName} 조우 준비 ===`,
      'system'
    );
    renderAll();
  }

  function startBattle() {
    const requiredShips = getAllPlayerMovableShipDefs();
    const placedMovableCount = getMovableUnitsOnly(state.playerBoard).length;
    if (placedMovableCount < requiredShips.length) {
      return;
    }

    state.run.savedShipLayout = getMovableUnitsOnly(state.playerBoard).map((ship) => ({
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

    addLog(
      `${state.floorInfo.title} — [${state.opponentName}] 교전 개시! (격파 시 다음 라운드 증강 선택)`,
      'system'
    );
    renderAll();
  }

  /* AugmentEngine 에 전달할 PvE 컨텍스트 */
  function createAugmentContext() {
    return {
      playerBoardSize: state.playerBoard ? state.playerBoard.size : state.run.playerBoardSize,
      enemyBoardSize: state.aiBoard ? state.aiBoard.size : state.run.enemyBoardSize,
      formatCoord,
      getRowLabel(row) {
        return CONFIG.rowLabels[row] || String(row + 1);
      },
      addLog,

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

      isInBattle() {
        return state.phase === 'battle';
      },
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
      isGravityArmed() {
        return state.gravityNextTurnSeconds > 0;
      },
      armGravityTimer(seconds) {
        state.gravityNextTurnSeconds = seconds || 10;
      },
      recordGammaScan(col, count) {
        state.gammaScans.push({
          col,
          count,
          id: `${Date.now()}-${Math.random()}`
        });
      },
      isTachyonLanceUnlocked() {
        return state.tachyonLanceUnlocked;
      },
      unlockTachyonLance() {
        state.tachyonLanceUnlocked = true;
        state.skillCharges.tachyon_lance = (state.skillCharges.tachyon_lance || 0) + 1;
      },
      isOfThrusterUsed() {
        return state.ofThrusterUsed;
      },
      markOfThrusterUsed() {
        state.ofThrusterUsed = true;
      },
      triggerPlayerShieldFlash(row, col) {
        triggerShieldFlash('player', row, col);
      },
      getPlayerUnitsByType(unitType) {
        return state.playerBoard.ships.filter((u) => u.unitType === unitType && !u.sunk);
      },
      consumeUnitFromBoard(unitId) {
        const idx = state.playerBoard.ships.findIndex((u) => u.id === unitId);
        if (idx === -1) return null;
        const [removed] = state.playerBoard.ships.splice(idx, 1);
        removed.cells.forEach(({ row, col }) => {
          state.playerBoard.grid[row][col] = null;
        });
        return removed;
      },
      getEnemyUnitsAtCoords(coords) {
        const seen = new Set();
        const units = [];
        for (const pt of coords) {
          if (pt.row < 0 || pt.row >= state.aiBoard.size || pt.col < 0 || pt.col >= state.aiBoard.size) {
            continue;
          }
          const occ = state.aiBoard.grid[pt.row][pt.col];
          if (!occ || seen.has(occ.shipId)) continue;
          seen.add(occ.shipId);
          const unit = state.aiBoard.ships.find((u) => u.id === occ.shipId);
          if (unit && !unit.sunk) units.push(unit);
        }
        return units;
      },
      relocatePlayerShipRandomly,
      hyperspaceJumpAllPlayerShips,
      executeOrbitalCleaveBand,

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

      grantBonusUnits(templateId, count) {
        const tpl = ASSETS.specialUnits[templateId];
        if (!tpl) return 0;

        let deployed = 0;
        for (let i = 0; i < count; i++) {
          const unitDef = {
            ...tpl,
            id: createUid(templateId)
          };

          if (tpl.kind === 'structure' && !tpl.setupMovable) {
            const placed = placeUnitRandomly(state.playerBoard, unitDef);
            state.run.lockedStructures.push({
              ...unitDef,
              row: placed ? placed.row : null,
              col: placed ? placed.col : null,
              orientation: placed ? placed.orientation : 'horizontal'
            });
            if (placed) deployed += 1;
          } else {
            state.run.bonusShips.push(unitDef);
            const placed = placeUnitRandomly(state.playerBoard, unitDef);
            if (placed) deployed += 1;
          }
        }
        return deployed;
      },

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
      !state.isActive ||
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

    AUG_ENGINE.onAfterPlayerShot(state.run.towerAugments, res, ctx);

    if (isFleetDefeated(state.aiBoard)) {
      handleFloorVictory();
      return;
    }

    if (isFleetDefeated(state.playerBoard)) {
      finishRunDefeat();
      return;
    }

    if (res.consumesTurn) {
      state.playerRoundActions += 1;
      if (state.extraPlayerTurns > 0) {
        state.extraPlayerTurns -= 1;
        addLog('추가 공격 기회 발동! 한 번 더 포격할 수 있습니다.', 'augment');
        renderAll();
        return;
      }
      state.turn = 'ai';
      state.isBusy = true;
      renderAll();
      MODE.scheduleOpponentTurn({
        aiDelayMs: CONFIG.aiDelayMs,
        scheduleAiShot(delayMs) {
          state.aiTimerId = window.setTimeout(runAiTurn, delayMs);
        }
      });
      return;
    }

    renderAll();
  }

  function handleEnemyGridClick(row, col) {
    if (
      !state.isActive ||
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

    if (!shotResult.consumesTurn) {
      renderAll();
      return;
    }

    AUG_ENGINE.onAfterPlayerShot(state.run.towerAugments, shotResult, ctx);

    state.playerRoundActions += 1;

    if (isFleetDefeated(state.aiBoard)) {
      handleFloorVictory();
      return;
    }

    if (isFleetDefeated(state.playerBoard)) {
      finishRunDefeat();
      return;
    }

    if (state.extraPlayerTurns > 0) {
      state.extraPlayerTurns -= 1;
      addLog('추가 공격 기회 발동! 한 번 더 포격할 수 있습니다.', 'augment');
      renderAll();
      return;
    }

    state.turn = 'ai';
    state.isBusy = true;
    renderAll();

    MODE.scheduleOpponentTurn({
      aiDelayMs: CONFIG.aiDelayMs,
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
     5. PvE AI 턴 & 라운드 증강 판정
     ======================================================================== */

  function runAiTurn() {
    state.aiTimerId = null;
    if (!state.isActive || state.phase !== 'battle') return;

    const ctx = createAugmentContext();

    // PvE에서는 타이머가 없으므로 중력 조작장치 예약만 소모 안내
    if (state.gravityNextTurnSeconds > 0) {
      state.gravityNextTurnSeconds = 0;
      addLog('[중력 조작장치] PvE에는 턴 타이머가 없어 시간 고정 효과가 적용되지 않았습니다.', 'system');
    }

    // [고양이 AI 바이러스] 10% 확률로 적 턴 스킵
    if (AUG_ENGINE.shouldSkipEnemyTurn(state.run.towerAugments, ctx)) {
      state.aiRoundActions += 1;
      state.battleTurn += 1;
      AUG_ENGINE.onTurnEnd(state.run.towerAugments, ctx);
      state.isBusy = false;
      state.turn = 'player';

      if (MODE.useRoundAugments) {
        const needed = AUGMENTS.exchangesPerTurnAugment || AUGMENTS.exchangesPerRound || 5;
        if (state.playerRoundActions >= needed && state.aiRoundActions >= needed) {
          state.playerRoundActions = 0;
          state.aiRoundActions = 0;
          state.roundNumber += 1;
          openAugmentDraft('round');
          return;
        }
      }
      renderAll();
      return;
    }

    const remainingPlayerUnitDims = state.playerBoard.ships
      .filter((u) => !u.sunk)
      .map((u) => ({ width: u.width, height: u.height }));

    const rawShot = state.ai.chooseShot(state.playerBoard.shots, remainingPlayerUnitDims);
    if (!rawShot) {
      state.isBusy = false;
      state.turn = 'player';
      renderAll();
      return;
    }

    const modeTag = state.ai.getLastModeLabel();
    const shot = AUG_ENGINE.onEnemyAim(rawShot, ctx);
    const coordText = formatCoord(shot.row, shot.col);
    state.lastAiShot = { row: shot.row, col: shot.col };

    const occupant = state.playerBoard.grid[shot.row][shot.col];
    const targetUnit = occupant
      ? state.playerBoard.ships.find((u) => u.id === occupant.shipId)
      : null;

    // [십자가 20% 방어 · O-F 순간 추진기 1회 회피]
    const defense = AUG_ENGINE.onBeforePlayerHit(state.run.towerAugments, shot, targetUnit, ctx);

    if (defense.blocked) {
      if (defense.markAsMiss) {
        state.playerBoard.shots[shot.row][shot.col] = 'miss';
      }
      state.ai.notifyResult(shot.row, shot.col, { outcome: 'miss' });
    } else {
      const result = applyShot(state.playerBoard, shot.row, shot.col);
      if (result) {
        state.ai.notifyResult(shot.row, shot.col, result);

        if (result.outcome === 'miss') {
          addLog(`${state.opponentName} [${modeTag}] → ${coordText} 빗나감`, 'normal');
        } else if (result.outcome === 'hit') {
          const label = result.unit.kind === 'structure' ? '구조물' : '우주선';
          addLog(
            `${state.opponentName} [${modeTag}] → ${coordText} 아군 ${result.unit.shortName}(${label}) 피격!`,
            'hit'
          );
          AUG_ENGINE.onPlayerUnitHit(result.unit, result.outcome, state.run.towerAugments, ctx);
        } else if (result.outcome === 'sunk') {
          const label = result.unit.kind === 'structure' ? '구조물' : '우주선';
          addLog(
            `${state.opponentName} [${modeTag}] → ${coordText} 아군 ${result.unit.shortName}(${label}) 파괴!`,
            'sunk'
          );
          const hitHook = AUG_ENGINE.onPlayerUnitHit(
            result.unit,
            result.outcome,
            state.run.towerAugments,
            ctx
          );
          if (hitHook && hitHook.sunkEnemyShipsCount > 0) {
            AUG_ENGINE.onAfterPlayerShot(state.run.towerAugments, hitHook, ctx);
          }
          if (isFleetDefeated(state.aiBoard)) {
            handleFloorVictory();
            return;
          }
        }
      }
    }

    state.aiRoundActions += 1;
    state.battleTurn += 1;

    if (isFleetDefeated(state.playerBoard)) {
      finishRunDefeat();
      return;
    }

    AUG_ENGINE.onTurnEnd(state.run.towerAugments, ctx);

    state.isBusy = false;
    state.turn = 'player';

    if (MODE.useRoundAugments) {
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
  }

  /* ========================================================================
     6. 증강 선택 & PvE 전구 승패 처리
     ======================================================================== */

  function openAugmentDraft(draftType) {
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
    if (!state.isActive || !state.pendingDraft || !augmentDef) return;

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
  }

  function buildOutcomeContext() {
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
      }
    };
  }

  function handleFloorVictory() {
    clearPendingAiTimer();
    state.isBusy = false;
    MODE.handleVictory(buildOutcomeContext());
  }

  function proceedAfterTowerDraft() {
    MODE.handleAfterTowerDraft(buildOutcomeContext());
  }

  function finishRunDefeat() {
    clearPendingAiTimer();
    MODE.handleDefeat(buildOutcomeContext());
  }

  function getTotalTowerStacks() {
    return state.run.towerAugments.reduce((sum, item) => sum + item.stacks, 0);
  }

  /* ========================================================================
     7. 배치 단계 인터랙션
     ======================================================================== */

  function selectNextUnplacedShip() {
    const placedIds = new Set(state.playerBoard.ships.map((s) => s.id));
    const allMovable = getAllPlayerMovableShipDefs();
    const nextShip = allMovable.find((s) => !placedIds.has(s.id));
    state.selectedShipId = nextShip ? nextShip.id : null;
  }

  function toggleOrientation() {
    if (!state.isActive || !state.playerBoard) return;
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
    if (!state.isActive || state.phase !== 'setup') return;

    const existing = state.playerBoard.grid[row][col];
    if (existing) {
      const unit = state.playerBoard.ships.find((u) => u.id === existing.shipId);
      if (unit && unit.immovable) {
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
     8. 렌더링 파이프라인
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
    if (!state.isActive) return;

    renderTowerHeader();
    renderHeaderAndStatus();
    renderSetupControls();
    renderHudAndRoundGauge();
    renderUnitTimersStrip();
    renderSkillBar();
    renderAugmentTrays();
    renderAugmentModal();

    const labels = MODE.getLabels(state.run.floor);
    dom.playerBoardSizeTag.textContent = `${state.playerBoard.size}×${state.playerBoard.size} · ${state.playerName}`;
    dom.enemyBoardSizeTag.textContent = `${state.aiBoard.size}×${state.aiBoard.size} · ${labels.enemyBoardTagSuffix}`;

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
    dom.towerFloorTitle.textContent = MODE.getHeaderTitle(info, state.opponentName);
    dom.towerEnemyDesc.textContent = info.description;

    const activeDiff = resolveFloorAiDifficulty(info);
    dom.towerEnemyBadge.textContent = MODE.getHeaderBadgeText(
      info,
      activeDiff,
      state.enemyShield
    );
    dom.towerEnemyBadge.classList.toggle('boss-badge', Boolean(info.isBoss));

    dom.towerProgressNodes.innerHTML = '';
    MODE.getProgressNodes(state.run.floor).forEach((n) => {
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
    const labels = MODE.getLabels(state.run.floor);
    dom.phaseBadge.classList.remove('phase-battle', 'phase-gameover');
    dom.btnNewRun.textContent = labels.restartButton;
    dom.btnPlayAgain.textContent = labels.playAgainButton;

    if (state.phase === 'setup') {
      dom.phaseBadge.textContent = labels.setupBadge;
      const allMovable = getAllPlayerMovableShipDefs();
      const placedCount = getMovableUnitsOnly(state.playerBoard).length;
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
            : '적 함대 격멸! 핵심 영구 증강 1개를 선택하세요.';
      } else if (state.selectedSkillId) {
        const skillDef = AUG_ENGINE.getSkillDefinition(state.selectedSkillId);
        const extraHint =
          state.selectedSkillId === 'neutron_laser'
            ? ` (방향: ${state.laserAxis === 'vertical' ? '세로 줄' : '가로 줄'} · R키로 전환)`
            : '';
        dom.statusMessage.textContent =
          `[스킬 선택됨: ${skillDef.name}]${extraHint} 적 함대 레이더에서 목표 좌표를 클릭하세요!`;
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
      dom.phaseBadge.textContent = state.phase === 'boss_clear' ? '은하 제패!' : '함대 전멸';
      dom.phaseBadge.classList.add('phase-gameover');
      dom.statusMessage.textContent =
        state.phase === 'boss_clear'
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
    const labels = MODE.getLabels(state.run.floor);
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
          : '이전 전구의 우주 전함 진형이 자동 유지되었습니다. 원하는 대로 수정하거나 바로 출격하세요!';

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
        if (!state.isActive) return;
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
    const labels = MODE.getLabels(state.run.floor);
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
      dom.roundGaugeBox.classList.toggle('hidden', !MODE.useRoundAugments);
    }

    const needed = AUGMENTS.exchangesPerTurnAugment || AUGMENTS.exchangesPerRound || 5;
    const pCount = Math.min(needed, state.playerRoundActions);
    const aCount = Math.min(needed, state.aiRoundActions);

    dom.roundNumberLabel.textContent = `턴 증강 ${state.roundNumber}`;
    dom.roundCounterText.textContent = `나 ${pCount}/${needed} · 적 ${aCount}/${needed}`;
    if (dom.roundGaugeHint) {
      dom.roundGaugeHint.textContent = `나·적 ${needed}회씩 교전 시 턴 증강 선택`;
    }

    renderPips(dom.roundPlayerPips, pCount, needed, 'player-pip');
    renderPips(dom.roundAiPips, aCount, needed, 'ai-pip');
  }

  function renderUnitTimersStrip() {
    const pills = [];
    const passives = AUG_ENGINE.computePassiveSummary(state.run.towerAugments);

    if (state.playerBoard.ships.some((u) => u.unitType === 'probe' && !u.sunk)) {
      const mod = state.timers.probe % passives.probeIntervalTurns;
      pills.push({ text: `탐사선 스캔: ${mod}/${passives.probeIntervalTurns}턴`, cls: '' });
    }

    if (state.playerBoard.ships.some((u) => u.unitType === 'titan' && !u.sunk)) {
      const mod = state.timers.titan % passives.titanIntervalTurns;
      pills.push({ text: `타이탄 추가공격: ${mod}/${passives.titanIntervalTurns}턴`, cls: '' });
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
      pills.push({ text: '성경 활성화됨: 다음 적 공격 1칸 오차 대기', cls: 'armed' });
    }

    if (state.gravityNextTurnSeconds > 0) {
      pills.push({ text: `중력 조작장치 대기: 다음 적 턴 ${state.gravityNextTurnSeconds}초`, cls: 'armed' });
    }

    const totalTachyon = state.playerBoard.ships.filter((u) => u.unitType === 'tachyon_charger').length;
    if (totalTachyon > 0) {
      const aliveTachyon = state.playerBoard.ships.filter((u) => u.unitType === 'tachyon_charger' && !u.sunk).length;
      const lanceReady = (state.skillCharges.tachyon_lance || 0) > 0;
      pills.push({
        text: lanceReady
          ? '타키온 랜스: 발사 가능! (랜덤 20칸)'
          : `타키온 충전기 생존: ${aliveTachyon}/${totalTachyon}`,
        cls: lanceReady ? 'ready' : 'warn'
      });
    }

    if (passives.hasSun) {
      const mod = state.timers.sun % passives.sunIntervalTurns;
      pills.push({ text: `해(추가 공격): ${mod}/${passives.sunIntervalTurns}턴`, cls: '' });
    }

    if (passives.hasMoon) {
      const mod = state.timers.moon % passives.moonIntervalTurns;
      pills.push({ text: `달(타일 공개): ${mod}/${passives.moonIntervalTurns}턴`, cls: '' });
    }

    if (passives.hasOfThruster) {
      pills.push({
        text: state.ofThrusterUsed ? 'O-F 순간 추진기: 사용 완료' : 'O-F 순간 추진기: 대기 중 (1회)',
        cls: state.ofThrusterUsed ? '' : 'ready'
      });
    }

    if (state.extraPlayerTurns > 0) {
      pills.push({ text: `추가 공격 기회 +${state.extraPlayerTurns}`, cls: 'ready' });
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

    const normalBtn = document.createElement('button');
    normalBtn.type = 'button';
    normalBtn.className = 'skill-btn';
    if (state.selectedSkillId === null) normalBtn.classList.add('active');
    normalBtn.innerHTML = '<span>함포 사격 (1칸)</span><span class="skill-count">∞</span>';
    normalBtn.addEventListener('click', () => {
      if (!state.isActive) return;
      state.selectedSkillId = null;
      renderAll();
    });
    dom.skillBar.appendChild(normalBtn);

    Object.values(AUGMENTS.skills || {}).forEach((skillDef) => {
      const charges = state.skillCharges[skillDef.id] || 0;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'skill-btn';
      if (charges === 0) btn.classList.add('empty');
      if (state.selectedSkillId === skillDef.id) btn.classList.add('active');
      if (
        (skillDef.id === 'bible' && state.bibleArmed) ||
        (skillDef.id === 'gravity_manipulator' && state.gravityNextTurnSeconds > 0)
      ) {
        btn.classList.add('armed');
      }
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
        if (!state.isActive || charges <= 0) return;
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
    if (!MODE.useRoundAugments) {
      dom.roundAugmentsTray.innerHTML =
        '<span class="tray-empty">전투 중 턴 증강 비활성 · 전구(라운드) 격파 시 다음 라운드 증강을 선택합니다.</span>';
    } else if (state.roundAugmentsPicked.length === 0) {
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
      dom.augmentModalBadge.textContent = `${state.run.floor}전구 적 함대 격멸 보상`;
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
      if (!revealAll && !unit.sunk) continue;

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
        wrap.classList.add('vertical-rotated');
        wrap.style.left = `calc(${unit.col + unit.height} * var(--cell-size))`;
        wrap.style.top = `calc(${unit.row} * var(--cell-size))`;
        wrap.style.width = `calc(${unit.width} * var(--cell-size))`;
        wrap.style.height = `calc(${unit.height} * var(--cell-size))`;
      }

      const imgSrc = useSeparateVertical ? unit.verticalImage : unit.image;
      wrap.appendChild(createAssetImage(imgSrc, unit.name, 'ship-sprite-img'));
      layerEl.appendChild(wrap);
    }
  }

  function renderMarkerLayer(layerEl, board, owner) {
    layerEl.innerHTML = '';

    if (owner === 'enemy') {
      state.enemyRadarPings.forEach((key) => {
        const [r, c] = key.split(',').map(Number);
        if (board.shots[r][c] !== null) return;
        appendMarker(layerEl, r, c, ASSETS.markers.radar, '기체 탐지', 'radar-pulse');
      });

      state.enemyEmptyPings.forEach((key) => {
        const [r, c] = key.split(',').map(Number);
        if (board.shots[r][c] !== null) return;
        appendMarker(layerEl, r, c, ASSETS.markers.scannedEmpty, '빈 공간 확인', 'scanned-empty');
      });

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

      state.gammaScans.forEach((scan) => {
        const badge = document.createElement('div');
        badge.className = 'sar-scan-badge gamma-scan-badge';
        badge.style.left = `calc(${scan.col} * var(--cell-size))`;
        badge.style.top = '0px';
        badge.style.width = 'var(--cell-size)';
        badge.style.height = `calc(${board.size} * var(--cell-size))`;
        badge.innerHTML = `<span class="sar-scan-label">γ:${scan.count}</span>`;
        layerEl.appendChild(badge);
      });
    }

    for (let r = 0; r < board.size; r++) {
      for (let c = 0; c < board.size; c++) {
        const shotState = board.shots[r][c];
        if (!shotState) continue;
        appendMarker(layerEl, r, c, ASSETS.markers[shotState], shotState, '');
      }
    }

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

    if (state.phase !== 'setup' || !state.hoverCell || !state.selectedShipId) return;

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
    const cls =
      state.selectedSkillId === 'sar_radar' || state.selectedSkillId === 'gamma_radar'
        ? 'sonar-preview'
        : 'skill-preview';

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
      label.textContent = `${unit.shortName} · ${isSunk ? '파괴' : roleTag}`;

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
    if (row < 0 || row >= boardSize || col < 0 || col >= boardSize) return null;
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
     9. 이벤트 바인딩 (state.isActive 가 true 일 때만 동작)
     ======================================================================== */

  function bindEvents() {
    dom.playerGrid.addEventListener('mousemove', (event) => {
      if (!state.isActive || state.phase !== 'setup') return;
      const cell = event.target.closest('.cell');
      if (!cell) return;
      state.hoverCell = { row: Number(cell.dataset.row), col: Number(cell.dataset.col) };
      renderPlacementPreview();
    });

    dom.playerGrid.addEventListener('mouseleave', () => {
      if (!state.isActive) return;
      state.hoverCell = null;
      renderPlacementPreview();
    });

    dom.playerGrid.addEventListener('click', (event) => {
      if (!state.isActive || state.phase !== 'setup') return;
      const cell = event.target.closest('.cell');
      if (!cell) return;
      handlePlayerGridClick(Number(cell.dataset.row), Number(cell.dataset.col));
    });

    dom.playerGrid.addEventListener('contextmenu', (event) => {
      if (!state.isActive || state.phase !== 'setup') return;
      event.preventDefault();
      toggleOrientation();
    });

    dom.enemyGrid.addEventListener('mousemove', (event) => {
      if (!state.isActive || state.phase !== 'battle') return;
      const cell = event.target.closest('.cell');
      if (!cell) return;
      state.enemyHoverCell = { row: Number(cell.dataset.row), col: Number(cell.dataset.col) };
      renderEnemySkillPreview();
    });

    dom.enemyGrid.addEventListener('mouseleave', () => {
      if (!state.isActive) return;
      state.enemyHoverCell = null;
      renderEnemySkillPreview();
    });

    dom.enemyGrid.addEventListener('click', (event) => {
      if (!state.isActive) return;
      const cell = event.target.closest('.cell');
      if (!cell) return;
      handleEnemyGridClick(Number(cell.dataset.row), Number(cell.dataset.col));
    });

    window.addEventListener('keydown', (event) => {
      if (!state.isActive || !state.playerBoard) return;
      const tag = event.target && event.target.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (event.key === 'r' || event.key === 'R') {
        if (state.phase === 'setup' || (state.phase === 'battle' && state.selectedSkillId === 'neutron_laser')) {
          toggleOrientation();
        }
      } else if (state.phase === 'battle' && event.key === 'Escape' && state.selectedSkillId) {
        state.selectedSkillId = null;
        renderAll();
      }
    });

    dom.btnRotate.addEventListener('click', () => {
      if (!state.isActive) return;
      toggleOrientation();
    });

    dom.btnRandom.addEventListener('click', () => {
      if (!state.isActive) return;
      placeMovableShipsRandomly(state.playerBoard, getAllPlayerMovableShipDefs());
      state.selectedShipId = null;
      state.hoverCell = null;
      renderAll();
    });

    dom.btnResetSetup.addEventListener('click', () => {
      if (!state.isActive) return;
      clearMovableShipsOnly(state.playerBoard);
      selectNextUnplacedShip();
      state.hoverCell = null;
      renderAll();
    });

    dom.btnStartBattle.addEventListener('click', () => {
      if (!state.isActive) return;
      startBattle();
    });

    dom.btnNewRun.addEventListener('click', () => {
      if (!state.isActive) return;
      startNewRun();
    });

    dom.btnPlayAgain.addEventListener('click', () => {
      if (!state.isActive) return;
      startNewRun();
    });

    dom.btnContinueEndless.addEventListener('click', () => {
      if (!state.isActive) return;
      prepareFloorSetup(state.run.floor + 1);
    });

    dom.aiDifficulty.addEventListener('change', () => {
      if (!state.isActive) return;
      if (state.ai && state.floorInfo) {
        state.ai.setDifficulty(resolveFloorAiDifficulty(state.floorInfo));
      }
      addLog(
        `AI 사격통제 설정이 [${dom.aiDifficulty.selectedOptions[0].textContent}] 모드로 변경되었습니다.`,
        'system'
      );
      renderTowerHeader();
    });
  }

  window.addEventListener('DOMContentLoaded', bindEvents);

  global.PveGame = {
    start,
    stop
  };
})(window);
