/* ==========================================================================
   BATTLE SPACE - PvE 전용 모드 관리자 (js/pve-mode.js)
   --------------------------------------------------------------------------
   [역할]
   - 현재 탑(전구) 등반 로그라이크 PvE 규칙을 전담 관리합니다.
   - PvE에서는 턴 제한시간 타이머를 사용하지 않습니다 (useTurnTimer: false).
   - 1전구 ~ 5전구(BOSS) + 6전구 이상 무한 심우주 전선 진행을 담당합니다.
   - PvE 규칙만 바꾸고 싶을 때는 이 파일과 js/tower-config.js 만 수정하면 됩니다.
   ========================================================================== */

(function (global) {
  'use strict';

  const TOWER = global.TOWER_CONFIG;

  const PveMode = {
    id: 'pve',
    label: 'PvE · 전구 원정',
    useTurnTimer: false,         // PvE에서는 턴 타이머 완전 제거
    showDifficultyControl: true, // PvE에서만 사격통제 AI 난이도 선택 표시
    useTowerProgression: true,   // 전구 등반 & 다음 라운드 증강 선택 사용

    /* js/augments-data.js 의 turnAugmentEnabled / turnAugments 에 자동 연동 */
    get useRoundAugments() {
      const cfg = global.AUGMENTS_CONFIG;
      if (!cfg || !cfg.turnAugmentEnabled) return false;
      const list = cfg.turnAugments || [];
      const debugList = cfg.debugTurnAugments || [];
      return debugList.length > 0 || list.some((a) => a && a.enabled !== false);
    },

    get useNextRoundAugments() {
      const cfg = global.AUGMENTS_CONFIG;
      if (!cfg || cfg.nextRoundAugmentEnabled === false) return false;
      const list = cfg.nextRoundAugments || [];
      const debugList = cfg.debugNextRoundAugments || [];
      return debugList.length > 0 || list.some((a) => a && a.enabled !== false);
    },

    getDefaultPlayerName() {
      return '아군 함대';
    },

    getMatchInfo(floorNumber) {
      const defined = TOWER.floors.find((f) => f.floor === floorNumber);
      if (defined) return { ...defined };
      return TOWER.createEndlessFloor(floorNumber);
    },

    getOpponentDisplayName(matchInfo) {
      return matchInfo.enemyName;
    },

    resolveDifficulty(matchInfo, dropdownValue) {
      if (dropdownValue && dropdownValue !== 'auto') {
        return dropdownValue;
      }
      return matchInfo.aiDifficulty;
    },

    /* PvE에서는 타이머 없음 (0 반환) */
    getTurnTimeLimitSeconds() {
      return 0;
    },

    getDifficultyControlLabel() {
      return '사격통제 AI';
    },

    getDifficultyOptionLabels() {
      return {
        auto: '자동 · 전구별 사격통제',
        random: '고정 · 무작위 탐색',
        'hunt-target': '고정 · 탐색 & 추적',
        probability: '고정 · 확률 밀도 사격통제'
      };
    },

    getHeaderTitle(matchInfo, opponentName) {
      return `${matchInfo.title} — ${opponentName}`;
    },

    getHeaderBadgeText(matchInfo, activeDiff, enemyShield) {
      const aiText =
        activeDiff === 'random'
          ? '무작위 탐색'
          : activeDiff === 'probability'
            ? '확률 밀도 사격통제'
            : '탐색 & 추적';
      const shieldText = enemyShield > 0 ? ` · 적 방어막 ${enemyShield}` : '';
      return `${aiText}${shieldText}`;
    },

    getProgressNodes(currentFloor) {
      const floorList = TOWER.floors.map((f) => f.floor);
      if (currentFloor > floorList[floorList.length - 1]) {
        floorList.push(currentFloor);
      }
      return floorList.map((fNum) => ({
        text: fNum % 5 === 0 ? `${fNum}S ★` : `${fNum}S`,
        cleared: fNum < currentFloor,
        current: fNum === currentFloor,
        boss: fNum % 5 === 0
      }));
    },

    getLabels(floorNumber) {
      return {
        setupBadge: `${floorNumber}전구 배치`,
        battleBadge: `${floorNumber}전구 교전 중`,
        startButton: `${floorNumber}전구 출격`,
        restartButton: '1전구부터 재출격',
        playAgainButton: '1전구부터 새 원정 시작',
        floorStat: `${floorNumber}S`,
        enemyBoardTagSuffix: 'ENEMY FLEET',
        setupFirstNote:
          '우주 전함을 선택한 뒤 아군 전함 구역을 클릭해 배치하세요. (R 키 / 우클릭 회전, 배치된 전함 클릭 시 회수)'
      };
    },

    /* PvE에서 상대 턴 실행 (기존 AI 사격통제) */
    scheduleOpponentTurn(ctx) {
      const delay = ctx.aiDelayMs || 480;
      ctx.scheduleAiShot(delay);
    },

    /* PvE 승리 시: 다음 라운드 증강 3지선다 -> 5전구 보스 클리어 또는 다음 전구 */
    handleVictory(ctx) {
      ctx.incrementEnemiesDefeated();
      ctx.addLog(
        `=== ${ctx.matchInfo.title} [${ctx.opponentName}] 격파 완료! ===`,
        'sunk'
      );
      if (this.useNextRoundAugments) {
        ctx.openAugmentDraft('tower');
      } else {
        this.handleAfterTowerDraft(ctx);
      }
    },

    handleAfterTowerDraft(ctx) {
      const finalDefinedFloor = TOWER.floors[TOWER.floors.length - 1].floor;
      if (ctx.currentFloor === finalDefinedFloor) {
        ctx.showBossClearBanner(
          '★ 은하 전선 제패! 제국 초거대 우주전함 기함단을 격침했습니다! ★',
          `5전구 보스 클리어 · 총 격파 ${ctx.enemiesDefeated}함대 · 보유 핵심 증강 ${ctx.totalTowerStacks}개 · 누적 명중률 ${ctx.accuracy}%`
        );
        return;
      }
      ctx.advanceToFloor(ctx.currentFloor + 1);
    },

    handleDefeat(ctx) {
      const structureNote = ctx.aliveStructures > 0 ? ' (구조물만 남아 패배)' : '';
      ctx.showDefeatBanner(
        `함대전 패배 — ${ctx.currentFloor}전구 (${ctx.opponentName})${structureNote}`,
        `격파한 적 ${ctx.enemiesDefeated}함대 · 획득 핵심 증강 ${ctx.totalTowerStacks}개 · 누적 명중률 ${ctx.accuracy}%`,
        `=== ${ctx.currentFloor}전구에서 아군 우주 전함이 모두 격침되었습니다${structureNote}. 적 함대 배치가 공개됩니다. ===`
      );
    }
  };

  global.PveMode = PveMode;
})(window);
