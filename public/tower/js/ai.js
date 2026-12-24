/* ==========================================================================
   BATTLESHIP - 알고리즘 기반 상대 AI 모듈
   --------------------------------------------------------------------------
   지원 모드:
   1) 'random'      : 아직 쏘지 않은 칸 중 무작위 공격
   2) 'hunt-target' : 체스판 패리티 탐색(Hunt) + 명중 시 축 고정 집중 추적(Target)
   3) 'probability' : 남은 함선 크기를 바탕으로 매 턴 확률 밀도(Heatmap) 계산
   ========================================================================== */

(function (global) {
  'use strict';

  const DIRECTIONS = [
    { dr: -1, dc: 0 },
    { dr: 1, dc: 0 },
    { dr: 0, dc: -1 },
    { dr: 0, dc: 1 }
  ];

  class BattleshipAI {
    constructor(boardSize, difficulty) {
      this.boardSize = boardSize;
      this.difficulty = difficulty || 'hunt-target';
      this.reset();
    }

    reset() {
      // 아직 침몰하지 않은 명중 좌표 목록 (Target 모드 추적용)
      this.activeHits = [];
      // 체스판 패리티(0 또는 1)를 판마다 랜덤 선택
      this.parity = Math.random() < 0.5 ? 0 : 1;
      // 전투 로그 표시용 최근 알고리즘 상태 텍스트
      this.lastModeLabel = '탐색';
    }

    setDifficulty(difficulty) {
      this.difficulty = difficulty;
    }

    removeActiveHit(row, col) {
      this.activeHits = this.activeHits.filter(
        (hit) => !(hit.row === row && hit.col === col)
      );
    }

    getLastModeLabel() {
      return this.lastModeLabel;
    }

    /* ----------------------------------------------------------------------
       공격 결과 피드백 수신
       - hit  : activeHits에 추가하여 다음 턴에 인접 칸을 집중 추적
       - sunk : 침몰한 함선의 좌표만 activeHits에서 제거 (인접한 다른 함선 명중은 유지)
       ---------------------------------------------------------------------- */
    notifyResult(row, col, result) {
      if (result.outcome === 'hit') {
        this.activeHits.push({ row, col });
        return;
      }

      if (result.outcome === 'sunk') {
        this.activeHits.push({ row, col });
        const sunkKeys = new Set(
          (result.sunkShipCells || []).map((cell) => `${cell.row},${cell.col}`)
        );
        this.activeHits = this.activeHits.filter(
          (hit) => !sunkKeys.has(`${hit.row},${hit.col}`)
        );
      }
    }

    /* ----------------------------------------------------------------------
       다음 공격 좌표 선택 (메인 진입점)
       ---------------------------------------------------------------------- */
    chooseShot(shotsGrid, remainingShipSizes) {
      let choice = null;

      if (this.difficulty === 'random') {
        this.lastModeLabel = '무작위 탐색';
        choice = this.pickRandomUnshot(shotsGrid);
      } else if (this.difficulty === 'probability') {
        choice = this.pickByProbability(shotsGrid, remainingShipSizes);
      } else {
        choice = this.pickByHuntTarget(shotsGrid);
      }

      // 어떤 상황에서도 유효한 미공격 좌표를 반환하도록 안전 폴백 처리
      if (!choice || !this.isUnshot(shotsGrid, choice.row, choice.col)) {
        choice = this.pickRandomUnshot(shotsGrid);
      }

      return choice;
    }

    /* ----------------------------------------------------------------------
       [모드 1] 무작위 탐색
       ---------------------------------------------------------------------- */
    pickRandomUnshot(shotsGrid) {
      const candidates = [];
      for (let r = 0; r < this.boardSize; r++) {
        for (let c = 0; c < this.boardSize; c++) {
          if (shotsGrid[r][c] === null) {
            candidates.push({ row: r, col: c });
          }
        }
      }
      return this.pickRandomItem(candidates);
    }

    /* ----------------------------------------------------------------------
       [모드 2] 탐색(Hunt) & 추적(Target) 알고리즘
       ---------------------------------------------------------------------- */
    pickByHuntTarget(shotsGrid) {
      // 1) 미침몰 명중 기록이 있으면 Target 모드 실행
      if (this.activeHits.length > 0) {
        const target = this.pickTargetCell(shotsGrid);
        if (target) {
          this.lastModeLabel = '집중 추적';
          return target;
        }
      }

      // 2) 아니면 체스판 패리티 기반 Hunt 모드 실행
      this.lastModeLabel = '패리티 탐색';
      const parityCells = [];

      for (let r = 0; r < this.boardSize; r++) {
        for (let c = 0; c < this.boardSize; c++) {
          if (shotsGrid[r][c] === null && (r + c) % 2 === this.parity) {
            parityCells.push({ row: r, col: c });
          }
        }
      }

      if (parityCells.length > 0) {
        return this.pickRandomItem(parityCells);
      }

      return this.pickRandomUnshot(shotsGrid);
    }

    pickTargetCell(shotsGrid) {
      // 2-A) 명중이 2칸 이상일 때 가로/세로 직선 축을 우선 연장
      if (this.activeHits.length >= 2) {
        const lineCandidates = this.findLineExtensionCandidates(shotsGrid);
        if (lineCandidates.length > 0) {
          return this.pickRandomItem(lineCandidates);
        }
      }

      // 2-B) 직선 연장이 불가능하면 모든 미침몰 명중 칸의 상하좌우 인접 칸 탐색
      const neighborMap = new Map();
      for (const hit of this.activeHits) {
        for (const dir of DIRECTIONS) {
          const nr = hit.row + dir.dr;
          const nc = hit.col + dir.dc;
          if (this.isUnshot(shotsGrid, nr, nc)) {
            neighborMap.set(`${nr},${nc}`, { row: nr, col: nc });
          }
        }
      }

      return this.pickRandomItem(Array.from(neighborMap.values()));
    }

    findLineExtensionCandidates(shotsGrid) {
      const candidates = new Map();

      // 같은 행(가로선)에 2개 이상의 미침몰 명중이 있는지 확인
      const byRow = new Map();
      const byCol = new Map();

      for (const hit of this.activeHits) {
        if (!byRow.has(hit.row)) byRow.set(hit.row, []);
        if (!byCol.has(hit.col)) byCol.set(hit.col, []);
        byRow.get(hit.row).push(hit.col);
        byCol.get(hit.col).push(hit.row);
      }

      // 가로 연장선 양끝 후보 추가
      for (const [row, cols] of byRow.entries()) {
        if (cols.length < 2) continue;
        const minCol = Math.min(...cols);
        const maxCol = Math.max(...cols);
        if (this.isUnshot(shotsGrid, row, minCol - 1)) {
          candidates.set(`${row},${minCol - 1}`, { row, col: minCol - 1 });
        }
        if (this.isUnshot(shotsGrid, row, maxCol + 1)) {
          candidates.set(`${row},${maxCol + 1}`, { row, col: maxCol + 1 });
        }
      }

      // 세로 연장선 양끝 후보 추가
      for (const [col, rows] of byCol.entries()) {
        if (rows.length < 2) continue;
        const minRow = Math.min(...rows);
        const maxRow = Math.max(...rows);
        if (this.isUnshot(shotsGrid, minRow - 1, col)) {
          candidates.set(`${minRow - 1},${col}`, { row: minRow - 1, col });
        }
        if (this.isUnshot(shotsGrid, maxRow + 1, col)) {
          candidates.set(`${maxRow + 1},${col}`, { row: maxRow + 1, col });
        }
      }

      return Array.from(candidates.values());
    }

    /* ----------------------------------------------------------------------
       [모드 3] 확률 밀도(Probability Density Heatmap) 알고리즘
       - 생존 중인 모든 아군 함선 크기를 10x10 보드에 배치해 보며 점수 누적
       - 미침몰 명중('hit')과 겹치는 배치에는 큰 가중치를 부여해 자동 정밀 추적
       ---------------------------------------------------------------------- */
    pickByProbability(shotsGrid, remainingShipSizes) {
      const sizes =
        remainingShipSizes && remainingShipSizes.length > 0
          ? remainingShipSizes
          : [2];

      const scores = Array.from({ length: this.boardSize }, () =>
        Array(this.boardSize).fill(0)
      );

      let hasActiveHit = false;

      for (const size of sizes) {
        // 가로 배치 시뮬레이션
        for (let r = 0; r < this.boardSize; r++) {
          for (let c = 0; c <= this.boardSize - size; c++) {
            let blocked = false;
            let hitOverlap = 0;

            for (let i = 0; i < size; i++) {
              const cellState = shotsGrid[r][c + i];
              if (cellState === 'miss' || cellState === 'sunk') {
                blocked = true;
                break;
              }
              if (cellState === 'hit') {
                hitOverlap++;
                hasActiveHit = true;
              }
            }

            if (blocked) continue;
            const weight = hitOverlap > 0 ? 1 + hitOverlap * 28 : 1;

            for (let i = 0; i < size; i++) {
              if (shotsGrid[r][c + i] === null) {
                scores[r][c + i] += weight;
              }
            }
          }
        }

        // 세로 배치 시뮬레이션
        for (let r = 0; r <= this.boardSize - size; r++) {
          for (let c = 0; c < this.boardSize; c++) {
            let blocked = false;
            let hitOverlap = 0;

            for (let i = 0; i < size; i++) {
              const cellState = shotsGrid[r + i][c];
              if (cellState === 'miss' || cellState === 'sunk') {
                blocked = true;
                break;
              }
              if (cellState === 'hit') {
                hitOverlap++;
                hasActiveHit = true;
              }
            }

            if (blocked) continue;
            const weight = hitOverlap > 0 ? 1 + hitOverlap * 28 : 1;

            for (let i = 0; i < size; i++) {
              if (shotsGrid[r + i][c] === null) {
                scores[r + i][c] += weight;
              }
            }
          }
        }
      }

      this.lastModeLabel = hasActiveHit ? '확률 집중 추적' : '확률 밀도 탐색';

      let maxScore = -1;
      let bestCells = [];

      for (let r = 0; r < this.boardSize; r++) {
        for (let c = 0; c < this.boardSize; c++) {
          if (shotsGrid[r][c] !== null) continue;
          const score = scores[r][c];
          if (score > maxScore) {
            maxScore = score;
            bestCells = [{ row: r, col: c }];
          } else if (score === maxScore) {
            bestCells.push({ row: r, col: c });
          }
        }
      }

      return this.pickRandomItem(bestCells);
    }

    /* ----------------------------------------------------------------------
       유틸리티 함수
       ---------------------------------------------------------------------- */
    isInBounds(row, col) {
      return row >= 0 && row < this.boardSize && col >= 0 && col < this.boardSize;
    }

    isUnshot(shotsGrid, row, col) {
      return this.isInBounds(row, col) && shotsGrid[row][col] === null;
    }

    pickRandomItem(list) {
      if (!list || list.length === 0) return null;
      const idx = Math.floor(Math.random() * list.length);
      return list[idx];
    }
  }

  global.BattleshipAI = BattleshipAI;
})(window);
