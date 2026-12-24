/* ==========================================================================
   BATTLESHIP - 메인 게임 엔진 및 UI 컨트롤러
   - 상태 흐름: setup (배치) -> battle (교전) -> gameover (종료)
   - 모든 이미지 경로는 window.ASSETS_CONFIG (js/assets-config.js)에서 동적 로드
   ========================================================================== */

(function () {
  'use strict';

  const CONFIG = window.GAME_CONFIG;
  const ASSETS = window.ASSETS_CONFIG;
  const BOARD_SIZE = CONFIG.boardSize;

  /* ------------------------------------------------------------------------
     DOM 요소 캐싱
     ------------------------------------------------------------------------ */
  const dom = {
    uiEmblem: document.getElementById('ui-emblem'),
    legendHitImg: document.getElementById('legend-hit-img'),
    legendMissImg: document.getElementById('legend-miss-img'),
    legendSunkImg: document.getElementById('legend-sunk-img'),

    aiDifficulty: document.getElementById('ai-difficulty'),
    phaseBadge: document.getElementById('phase-badge'),
    statusMessage: document.getElementById('status-message'),

    resultBanner: document.getElementById('result-banner'),
    resultTitle: document.getElementById('result-title'),
    resultSummary: document.getElementById('result-summary'),
    btnPlayAgain: document.getElementById('btn-play-again'),

    setupPanel: document.getElementById('setup-panel'),
    shipDock: document.getElementById('ship-dock'),
    btnRotate: document.getElementById('btn-rotate'),
    btnRandom: document.getElementById('btn-random'),
    btnResetSetup: document.getElementById('btn-reset-setup'),
    btnStartBattle: document.getElementById('btn-start-battle'),
    btnFleetReady: document.getElementById('btn-fleet-ready'),

    battleHud: document.getElementById('battle-hud'),
    statTurn: document.getElementById('stat-turn'),
    statAccuracy: document.getElementById('stat-accuracy'),
    statPlayerAlive: document.getElementById('stat-player-alive'),
    statAiAlive: document.getElementById('stat-ai-alive'),
    btnNewGame: document.getElementById('btn-new-game'),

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

    battleLog: document.getElementById('battle-log')
  };

  /* ------------------------------------------------------------------------
     게임 전역 상태 객체
     ------------------------------------------------------------------------ */
  const state = {
    phase: 'setup',            // 'setup' | 'battle' | 'gameover'
    turn: 'player',            // 'player' | 'ai'
    isBusy: false,             // AI 사고 대기 중 중복 클릭 방지
    orientation: 'horizontal', // 'horizontal' | 'vertical'
    selectedShipId: ASSETS.ships[0].id,
    hoverCell: null,           // 배치 미리보기용 현재 마우스 좌표

    playerBoard: null,
    aiBoard: null,
    ai: null,
    aiTimerId: null,

    lastPlayerShot: null,
    lastAiShot: null,
    stats: {
      turnCount: 1,
      playerShots: 0,
      playerHits: 0,
      aiShots: 0,
      aiHits: 0
    }
  };

  /* ========================================================================
     1. 보드 데이터 모델 생성 및 함선 배치 유틸리티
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

  function formatCoord(row, col) {
    return `${CONFIG.rowLabels[row]}-${col + 1}`;
  }

  /* ========================================================================
     2. 공격 처리 및 승패 판정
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

  function isFleetDefeated(board) {
    return board.ships.length > 0 && board.ships.every((ship) => ship.sunk);
  }

  function getAliveShipsCount(board) {
    return board.ships.filter((ship) => !ship.sunk).length;
  }

  /* ========================================================================
     3. 게임 흐름 제어 (초기화 / 배치 / 전투 / 종료)
     ======================================================================== */

  function initGame() {
    applyStaticAssets();
    buildBoardStructure(dom.playerColLabels, dom.playerRowLabels, dom.playerGrid, 'player');
    buildBoardStructure(dom.enemyColLabels, dom.enemyRowLabels, dom.enemyGrid, 'enemy');
    bindEvents();
    resetMatch();
  }

  function applyStaticAssets() {
    dom.uiEmblem.src = ASSETS.ui.emblem;
    dom.legendHitImg.src = ASSETS.markers.hit;
    dom.legendMissImg.src = ASSETS.markers.miss;
    dom.legendSunkImg.src = ASSETS.markers.sunk;
  }

  function resetMatch() {
    if (state.aiTimerId !== null) {
      window.clearTimeout(state.aiTimerId);
      state.aiTimerId = null;
    }

    state.phase = 'setup';
    state.turn = 'player';
    state.isBusy = false;
    state.orientation = 'horizontal';
    state.selectedShipId = ASSETS.ships[0].id;
    state.hoverCell = null;
    state.lastPlayerShot = null;
    state.lastAiShot = null;

    state.playerBoard = createEmptyBoard();
    state.aiBoard = createEmptyBoard();
    state.ai = new window.BattleshipAI(BOARD_SIZE, dom.aiDifficulty.value);

    state.stats = {
      turnCount: 1,
      playerShots: 0,
      playerHits: 0,
      aiShots: 0,
      aiHits: 0
    };

    dom.battleLog.innerHTML = '';
    addLog('새 게임이 준비되었습니다. 아군 해역에 5척의 함선을 배치하세요.', 'system');
    renderAll();
  }

  function startBattle() {
    if (mode === 'match') {
      if (!socket || !socket.connected) {
        dom.statusMessage.textContent = '아직 게임 서버에 연결되지 않았습니다.';
        return;
      }
      socket.emit('start_game', match_id);
      return;
    }

    if (state.playerBoard.ships.length < ASSETS.ships.length) {
      return;
    }
    placeFleetRandomly(state.aiBoard);
    state.ai.setDifficulty(dom.aiDifficulty.value);
    state.ai.reset();

    state.phase = 'battle';
    state.turn = 'player';
    state.isBusy = false;
    state.hoverCell = null;

    addLog('전투 개시! 적군 레이더(우측 보드)에서 좌표를 선택해 포격하세요.', 'system');
    renderAll();
  }

  function handlePlayerFire(row, col) {
    if (state.phase !== 'battle' || state.turn !== 'player' || state.isBusy) {
      return;
    }

    if (mode === 'match') {
      if (!socket || !socket.connected || state.aiBoard.shots[row][col] !== null) return;
      state.isBusy = true;
      socket.timeout(3000).emit('fire_shot', match_id, { row, col }, (error, message) => {
        if (!error && !message) return;
        state.isBusy = false;
        dom.statusMessage.textContent = message || '공격 응답을 받지 못했습니다.';
      });
      return;
    }

    const result = applyShot(state.aiBoard, row, col);
    if (!result) return;

    state.stats.playerShots += 1;
    state.lastPlayerShot = { row, col };

    const coordText = formatCoord(row, col);

    if (result.outcome === 'miss') {
      addLog(`플레이어 → ${coordText} 빗나감 (MISS)`, 'normal');
    } else if (result.outcome === 'hit') {
      state.stats.playerHits += 1;
      addLog(`플레이어 → ${coordText} 명중! (IT'S A HIT!)`, 'hit');
    } else if (result.outcome === 'sunk') {
      state.stats.playerHits += 1;
      addLog(
        `플레이어 → ${coordText} 적 ${result.ship.shortName}(${result.ship.size}칸) 격침!`,
        'sunk'
      );
    }

    if (isFleetDefeated(state.aiBoard)) {
      finishGame('player');
      return;
    }

    // AI 턴으로 전환
    state.turn = 'ai';
    state.isBusy = true;
    renderAll();

    state.aiTimerId = window.setTimeout(runAiTurn, CONFIG.aiDelayMs);
  }

  function applyOnlineShot(result) {
    if (state.phase !== 'battle') return;

    const { shooter_id, row, col, outcome, sunk_ship, next_player_id, winner_id } = result;
    const mine = shooter_id === socket.id;
    const coord = formatCoord(row, col);

    if (mine) {
      state.stats.playerShots++;
      if (outcome !== 'miss') state.stats.playerHits++;
      state.aiBoard.shots[row][col] = outcome;
      state.lastPlayerShot = { row, col };

      if (sunk_ship) {
        const definition = ASSETS.ships.find(ship => ship.id === sunk_ship.id);
        if (placeShipOnBoard(state.aiBoard, definition, sunk_ship.row, sunk_ship.col, sunk_ship.orientation)) {
          const ship = state.aiBoard.ships.find(ship => ship.id === sunk_ship.id);
          ship.sunk = true;
          for (const cell of ship.cells) state.aiBoard.shots[cell.row][cell.col] = 'sunk';
        }
      }
    } else {
      applyShot(state.playerBoard, row, col);
      state.lastAiShot = { row, col };
    }

    const label = { miss: '빗나감', hit: '명중', sunk: '격침' }[outcome];
    addLog(`${mine ? '내 공격' : '상대 공격'} → ${coord} ${label}`, outcome);
    state.isBusy = false;

    if (winner_id) {
      finishGame(winner_id === socket.id ? 'player' : 'ai');
      dom.btnPlayAgain.classList.add('hidden');
      return;
    }

    state.turn = next_player_id === socket.id ? 'player' : 'opponent';
    state.stats.turnCount++;
    renderAll();
  }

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

    const result = applyShot(state.playerBoard, shot.row, shot.col);
    state.ai.notifyResult(shot.row, shot.col, result);

    state.stats.aiShots += 1;
    state.lastAiShot = { row: shot.row, col: shot.col };

    const coordText = formatCoord(shot.row, shot.col);
    const modeTag = state.ai.getLastModeLabel();

    if (result.outcome === 'miss') {
      addLog(`적 AI [${modeTag}] → ${coordText} 빗나감`, 'normal');
    } else if (result.outcome === 'hit') {
      state.stats.aiHits += 1;
      addLog(`적 AI [${modeTag}] → ${coordText} 아군 함선 피격!`, 'hit');
    } else if (result.outcome === 'sunk') {
      state.stats.aiHits += 1;
      addLog(
        `적 AI [${modeTag}] → ${coordText} 아군 ${result.ship.shortName}(${result.ship.size}칸) 침몰!`,
        'sunk'
      );
    }

    if (isFleetDefeated(state.playerBoard)) {
      finishGame('ai');
      return;
    }

    state.stats.turnCount += 1;
    state.turn = 'player';
    state.isBusy = false;
    renderAll();
  }

  function finishGame(winner) {
    state.phase = 'gameover';
    state.isBusy = false;

    const accuracy = getPlayerAccuracy();

    if (winner === 'player') {
      dom.resultBanner.classList.remove('defeat');
      dom.resultTitle.textContent = '승리! 적 함대를 모두 격침했습니다.';
      dom.resultSummary.textContent =
        `총 ${state.stats.turnCount}턴 · ${state.stats.playerShots}회 사격 · 명중률 ${accuracy}%`;
      addLog('=== 전투 승리! 모든 적 함선이 침몰했습니다. ===', 'sunk');
    } else {
      dom.resultBanner.classList.add('defeat');
      dom.resultTitle.textContent = '패배... 아군 함대가 모두 침몰했습니다.';
      dom.resultSummary.textContent =
        `총 ${state.stats.turnCount}턴 · 남은 적 함선 ${mode === 'match' ? onlineEnemyAliveCount() : getAliveShipsCount(state.aiBoard)}척 · 플레이어 명중률 ${accuracy}%`;
      addLog(mode === 'match' ? '=== 전투 패배 ===' : '=== 전투 패배. 숨겨져 있던 적 함선 위치가 공개됩니다. ===', 'hit');
    }

    renderAll();
  }

  function getPlayerAccuracy() {
    if (state.stats.playerShots === 0) return 0;
    return Math.round((state.stats.playerHits / state.stats.playerShots) * 100);
  }

  /* ========================================================================
     4. 배치 단계 인터랙션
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

    // 이미 배치된 함선을 클릭하면 회수하여 재배치 가능하게 함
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
     5. DOM 생성 및 렌더링 파이프라인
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
    renderHeaderAndStatus();
    renderSetupControls();
    renderHud();

    renderShipLayer(dom.playerShipLayer, state.playerBoard, true);
    renderShipLayer(
      dom.enemyShipLayer,
      state.aiBoard,
      state.phase === 'gameover'
    );

    renderMarkerLayer(dom.playerMarkerLayer, state.playerBoard);
    renderMarkerLayer(dom.enemyMarkerLayer, state.aiBoard);

    renderLastShotHighlights();
    renderPlacementPreview();

    renderFleetStatus(dom.playerFleetStatus, state.playerBoard, true);
    renderFleetStatus(dom.enemyFleetStatus, state.aiBoard, state.phase === 'gameover');
  }

  function renderHeaderAndStatus() {
    dom.phaseBadge.classList.remove('phase-battle', 'phase-gameover');

    if (state.phase === 'setup') {
      dom.phaseBadge.textContent = '배치 단계';
      const remaining = ASSETS.ships.length - state.playerBoard.ships.length;
      dom.statusMessage.textContent =
        remaining > 0
          ? `아군 해역에 함선을 배치하세요. (남은 함선: ${remaining}척)`
          : '모든 함선 배치가 완료되었습니다! [전투 시작] 버튼을 눌러주세요.';
      dom.setupPanel.classList.remove('hidden');
      dom.battleHud.classList.add('hidden');
      dom.resultBanner.classList.add('hidden');
      dom.playerGrid.classList.add('interactive');
      dom.enemyGrid.classList.remove('interactive');
    } else if (state.phase === 'battle') {
      dom.phaseBadge.textContent = '전투 중';
      dom.phaseBadge.classList.add('phase-battle');
      dom.statusMessage.textContent =
        state.turn === 'player'
          ? '플레이어 턴 — 적군 레이더(우측)에서 공격할 좌표를 클릭하세요.'
          : mode === 'match'
            ? '상대 플레이어의 턴입니다.'
            : '적 AI가 다음 공격 좌표를 계산하는 중입니다...';
      dom.setupPanel.classList.add('hidden');
      dom.battleHud.classList.remove('hidden');
      dom.resultBanner.classList.add('hidden');
      dom.playerGrid.classList.remove('interactive');
      dom.enemyGrid.classList.toggle('interactive', state.turn === 'player');
    } else {
      dom.phaseBadge.textContent = '전투 종료';
      dom.phaseBadge.classList.add('phase-gameover');
      dom.statusMessage.textContent =
        '전투가 종료되었습니다. 상단 배너의 [다시 플레이] 버튼으로 새 게임을 시작할 수 있습니다.';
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
    dom.btnStartBattle.disabled = mode !== 'match' && placedIds.size < ASSETS.ships.length;
    dom.btnFleetReady.disabled = placedIds.size < ASSETS.ships.length || dom.playerGrid.inert;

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

  function onlineEnemyAliveCount() {
    return ASSETS.ships.length - state.aiBoard.ships.length;
  }

  function renderHud() {
    dom.statTurn.textContent = String(state.stats.turnCount);
    dom.statAccuracy.textContent = `${getPlayerAccuracy()}%`;
    dom.statPlayerAlive.textContent =
      `${getAliveShipsCount(state.playerBoard)} / ${ASSETS.ships.length}`;
    const enemy_alive = mode === 'match' ? onlineEnemyAliveCount() : getAliveShipsCount(state.aiBoard);
    dom.statAiAlive.textContent = `${enemy_alive} / ${ASSETS.ships.length}`;
  }

  /* ------------------------------------------------------------------------
     함선 스프라이트 레이어 렌더링
     - 가로 배치: left = col * cell, top = row * cell, width = size * cell
     - 세로 배치(별도 세로 이미지 없음): left = (col + 1) * cell, 90도 회전
     - 세로 배치(verticalImage 지정됨): 회전 없이 width = cell, height = size * cell
     ------------------------------------------------------------------------ */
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

  function renderMarkerLayer(layerEl, board) {
    layerEl.innerHTML = '';

    for (let r = 0; r < BOARD_SIZE; r++) {
      for (let c = 0; c < BOARD_SIZE; c++) {
        const shotState = board.shots[r][c];
        if (!shotState) continue;

        const wrap = document.createElement('div');
        wrap.className = 'marker-wrap';
        wrap.style.left = `calc(${c} * var(--cell-size))`;
        wrap.style.top = `calc(${r} * var(--cell-size))`;

        const markerSrc = ASSETS.markers[shotState];
        const img = createAssetImage(markerSrc, shotState, 'marker-img');
        wrap.appendChild(img);
        layerEl.appendChild(wrap);
      }
    }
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

  /* ------------------------------------------------------------------------
     이미지 엘리먼트 생성 헬퍼 (로드 실패 시 CSS 삼각형 폴백 + 콘솔 경고)
     ------------------------------------------------------------------------ */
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

    dom.battleLog.prepend(li);
  }

  /* ========================================================================
     6. 이벤트 바인딩
     ======================================================================== */

  function bindEvents() {
    // 아군 보드: 배치 미리보기 / 배치 클릭 / 우클릭 회전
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
      handlePlayerFireOrPlace(cell);
    });

    dom.playerGrid.addEventListener('contextmenu', (event) => {
      if (state.phase !== 'setup') return;
      event.preventDefault();
      toggleOrientation();
    });

    // 적군 보드: 포격 클릭
    dom.enemyGrid.addEventListener('click', (event) => {
      const cell = event.target.closest('.cell');
      if (!cell) return;
      handlePlayerFire(Number(cell.dataset.row), Number(cell.dataset.col));
    });

    // 키보드 R 키로 함선 방향 회전
    window.addEventListener('keydown', (event) => {
      if (state.phase !== 'setup' || dom.playerGrid.inert) return;
      if (event.key === 'r' || event.key === 'R') {
        toggleOrientation();
      }
    });

    // 제어 버튼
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

    if (mode === 'match' && socket) {
      socket.on('start_not_ready', () => {
        dom.statusMessage.textContent = '아직 준비가 끝나지 않은 플레이어가 있습니다.';
      });

      socket.on('battle_start', (first_player_id) => {
        state.phase = 'battle';
        state.turn = first_player_id === socket.id ? 'player' : 'opponent';
        state.isBusy = false;
        dom.btnNewGame.classList.add('hidden');
        renderAll();
      });

      socket.on('shot_result', applyOnlineShot);

      function stopOnlineMatch() {
        if (state.phase === 'gameover') return;
        state.isBusy = true;
        dom.setupPanel.inert = true;
        dom.playerGrid.inert = true;
        dom.enemyGrid.classList.remove('interactive');
        dom.statusMessage.textContent = '연결이 끊겨 경기가 종료되었습니다. 로비에서 다시 매칭해 주세요.';
      }

      socket.on('opponent_left', stopOnlineMatch);
      socket.on('disconnect', stopOnlineMatch);
    }

    dom.btnStartBattle.addEventListener('click', startBattle);
    dom.btnFleetReady.addEventListener('click', () => {
      if (!socket || !socket.connected) return;

      const placements = state.playerBoard.ships.map(({ id, row, col, orientation }) => ({
        id, row, col, orientation
      }));
      dom.btnFleetReady.disabled = true;
      dom.btnRotate.disabled = true;
      dom.btnRandom.disabled = true;
      dom.btnResetSetup.disabled = true;
      dom.shipDock.inert = true;
      dom.playerGrid.inert = true;

      socket.timeout(3000).emit('place_ready', match_id, placements, (error, message) => {
        if (!error && !message) return;
        if (!socket.connected || dom.setupPanel.inert) return;
        dom.btnFleetReady.disabled = false;
        dom.btnRotate.disabled = false;
        dom.btnRandom.disabled = false;
        dom.btnResetSetup.disabled = false;
        dom.shipDock.inert = false;
        dom.playerGrid.inert = false;
        dom.statusMessage.textContent = message || '배치 완료 응답을 받지 못했습니다.';
      });
    });
    dom.btnNewGame.addEventListener('click', resetMatch);
    dom.btnPlayAgain.addEventListener('click', resetMatch);

    // AI 난이도(알고리즘) 변경
    dom.aiDifficulty.addEventListener('change', () => {
      if (state.ai) {
        state.ai.setDifficulty(dom.aiDifficulty.value);
      }
      addLog(
        `AI 알고리즘이 [${dom.aiDifficulty.selectedOptions[0].textContent}] 모드로 설정되었습니다.`,
        'system'
      );
    });
  }

  function handlePlayerFireOrPlace(cell) {
    const row = Number(cell.dataset.row);
    const col = Number(cell.dataset.col);
    if (state.phase === 'setup') {
      handlePlayerGridClick(row, col);
    }
  }

  // 페이지 로드 완료 시 초기화 실행
  window.addEventListener('DOMContentLoaded', initGame);
})();
