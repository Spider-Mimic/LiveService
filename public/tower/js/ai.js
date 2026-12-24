/* ==========================================================================
   SPACE BATTLE TOWER - 알고리즘 기반 상대 AI 모듈
   --------------------------------------------------------------------------
   - 동적 보드 크기(10×10 / 양자광통신 11×11) 지원
   - 2D 우주선/구조물 규격(width × height) 확률 밀도 계산 지원
   지원 모드:
   1) 'random'      : 미공격 칸 중 무작위 공격
   2) 'hunt-target' : 체스판 패리티 탐색(Hunt) + 명중 시 축 고정 집중 추적(Target)
   3) 'probability' : 남은 유닛 규격(w×h)을 보드에 대입해 확률 밀도 히트맵 계산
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
      this.activeHits = [];
      this.parity = Math.random() < 0.5 ? 0 : 1;
      this.lastModeLabel = '탐색';
    }

    setDifficulty(difficulty) {
      this.difficulty = difficulty;
    }

    setBoardSize(newSize) {
      this.boardSize = newSize;
    }

    removeActiveHit(row, col) {
      this.activeHits = this.activeHits.filter(
        (hit) => !(hit.row === row && hit.col === col)
      );
    }

    getLastModeLabel() {
      return this.lastModeLabel;
    }

    notifyResult(row, col, result) {
      if (!result) return;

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

    chooseShot(shotsGrid, remainingUnitDims) {
      const gridSize = Array.isArray(shotsGrid) ? shotsGrid.length : this.boardSize;
      this.boardSize = gridSize;

      let choice = null;

      if (this.difficulty === 'random') {
        this.lastModeLabel = '무작위 스캔';
        choice = this.pickRandomUnshot(shotsGrid);
      } else if (this.difficulty === 'probability') {
        choice = this.pickByProbability(shotsGrid, remainingUnitDims);
      } else {
        choice = this.pickByHuntTarget(shotsGrid);
      }

      if (!choice || !this.isUnshot(shotsGrid, choice.row, choice.col)) {
        choice = this.pickRandomUnshot(shotsGrid);
      }

      return choice;
    }

    /* [모드 1] 무작위 스캔 */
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

    /* [모드 2] 탐색(Hunt) & 추적(Target) */
    pickByHuntTarget(shotsGrid) {
      if (this.activeHits.length > 0) {
        const target = this.pickTargetCell(shotsGrid);
        if (target) {
          this.lastModeLabel = '집중 추적';
          return target;
        }
      }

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
      if (this.activeHits.length >= 2) {
        const lineCandidates = this.findLineExtensionCandidates(shotsGrid);
        if (lineCandidates.length > 0) {
          return this.pickRandomItem(lineCandidates);
        }
      }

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
      const byRow = new Map();
      const byCol = new Map();

      for (const hit of this.activeHits) {
        if (!byRow.has(hit.row)) byRow.set(hit.row, []);
        if (!byCol.has(hit.col)) byCol.set(hit.col, []);
        byRow.get(hit.row).push(hit.col);
        byCol.get(hit.col).push(hit.row);
      }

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

    /* [모드 3] 2D 규격 지원 확률 밀도(Probability Density Heatmap) */
    pickByProbability(shotsGrid, remainingUnitDims) {
      const dims =
        remainingUnitDims && remainingUnitDims.length > 0
          ? remainingUnitDims.map((item) =>
              typeof item === 'number'
                ? { width: item, height: 1 }
                : { width: item.width || 2, height: item.height || 1 }
            )
          : [{ width: 2, height: 1 }];

      const scores = Array.from({ length: this.boardSize }, () =>
        Array(this.boardSize).fill(0)
      );

      let hasActiveHit = false;

      for (const dim of dims) {
        const orientations =
          dim.width === dim.height
            ? [{ rows: dim.height, cols: dim.width }]
            : [
                { rows: dim.height, cols: dim.width },
                { rows: dim.width, cols: dim.height }
              ];

        for (const ori of orientations) {
          for (let r = 0; r <= this.boardSize - ori.rows; r++) {
            for (let c = 0; c <= this.boardSize - ori.cols; c++) {
              let blocked = false;
              let hitOverlap = 0;

              for (let dr = 0; dr < ori.rows && !blocked; dr++) {
                for (let dc = 0; dc < ori.cols; dc++) {
                  const cellState = shotsGrid[r + dr][c + dc];
                  if (cellState === 'miss' || cellState === 'sunk') {
                    blocked = true;
                    break;
                  }
                  if (cellState === 'hit') {
                    hitOverlap++;
                    hasActiveHit = true;
                  }
                }
              }

              if (blocked) continue;
              const weight = hitOverlap > 0 ? 1 + hitOverlap * 28 : 1;

              for (let dr = 0; dr < ori.rows; dr++) {
                for (let dc = 0; dc < ori.cols; dc++) {
                  if (shotsGrid[r + dr][c + dc] === null) {
                    scores[r + dr][c + dc] += weight;
                  }
                }
              }
            }
          }
        }
      }

      this.lastModeLabel = hasActiveHit ? '확률 집중 추적' : '확률 밀도 스캔';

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
