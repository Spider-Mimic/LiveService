/* ==========================================================================
   BATTLE SPACE - PvP 전용 모드 관리자 (js/pvp-mode.js)
   --------------------------------------------------------------------------
   [역할 & 수정 가이드]
   - 유저 간 PvP 전용 규칙, 양쪽 턴 제한시간(30초 고정), 닉네임, 전적을
     PvE와 완전히 분리해 관리합니다.
   - 통신(WebSocket / WebRTC 등)은 현재 미구현 상태이며,
     하단의 [PvP 통신 확장 훅] 영역만 연결하면 실시간 온라인 PvP로 확장할 수 있습니다.
   - PvP 규칙·제한시간을 수정할 때는 아래 PVP_CONFIG 만 편집하세요.
   ========================================================================== */

(function (global) {
  'use strict';

  /* ========================================================================
     ★ PvP 전용 설정 (여기서 자유롭게 수정하세요)
     ======================================================================== */
  const PVP_CONFIG = {
    /* 양쪽 유저 턴 제한시간(초) — 30초 고정 */
    turnTimeSeconds: 30,

    /* 기본 내 닉네임 */
    defaultPlayerName: 'Commander_1P',

    /* 상대 닉네임을 비워뒀을 때 배정되는 임의 유저 닉네임 풀 */
    opponentNamePool: [
      'NovaStriker',
      'VegaCommander',
      'OrionWolf',
      'PulsarAce',
      'NebulaHawk',
      'ZephyrZero',
      'AegisDrifter',
      'HyperionX',
      'CosmosValkyrie',
      'StellarPhantom'
    ],

    /* PvP에서 다음 라운드(재대전) 진입 시 증강 선택을 사용할지 여부 (메인 UI에서 토글 가능) */
    enableRoundAugments: true,

    /* PvP 상대 기본 방어막 (공정 대전 기본값 0) */
    opponentStartShield: 0,

    /* 통신 미구현 상태에서 로컬 테스트용 임시 상대 동작 설정 (UI에 미표시) */
    localTestResponseMs: 900,
    localTestFallbackLogic: 'hunt-target'
  };

  /* PvP 런타임 세션 상태 (재대전 시 전적 유지) */
  const pvpSession = {
    matchCount: 1,
    playerWins: 0,
    opponentWins: 0,
    playerName: PVP_CONFIG.defaultPlayerName,
    customOpponentName: '',
    enableRoundAugments: PVP_CONFIG.enableRoundAugments
  };

  function pickRandomOpponentName(previousName) {
    const candidates = PVP_CONFIG.opponentNamePool.filter((n) => n !== previousName);
    const pool = candidates.length > 0 ? candidates : PVP_CONFIG.opponentNamePool;
    return pool[Math.floor(Math.random() * pool.length)];
  }

  const PvpMode = {
    id: 'pvp',
    label: 'PvP · 함대 대전',
    useTurnTimer: true,           // PvP는 양쪽 모두 턴 제한시간 사용 (30초 고정)
    showDifficultyControl: false, // PvP는 유저 대전이므로 난이도 선택 UI 숨김
    useTowerProgression: false,   // PvP는 라운드/재대전 매치 구조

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
      if (!pvpSession.enableRoundAugments) return false;
      if (!cfg || cfg.nextRoundAugmentEnabled === false) return false;
      const list = cfg.nextRoundAugments || [];
      const debugList = cfg.debugNextRoundAugments || [];
      return debugList.length > 0 || list.some((a) => a && a.enabled !== false);
    },

    /* 메인 UI(로비)에서 입력한 PvP 옵션을 세션에 반영 */
    configureSession(options) {
      const opts = options || {};
      pvpSession.matchCount = 1;
      pvpSession.playerWins = 0;
      pvpSession.opponentWins = 0;
      pvpSession.playerName =
        (opts.playerName || '').trim() || PVP_CONFIG.defaultPlayerName;
      pvpSession.customOpponentName = (opts.opponentName || '').trim();
      pvpSession.enableRoundAugments =
        typeof opts.enableRoundAugments === 'boolean'
          ? opts.enableRoundAugments
          : PVP_CONFIG.enableRoundAugments;
    },

    getDefaultPlayerName() {
      return pvpSession.playerName;
    },

    getMatchInfo(matchNumber) {
      pvpSession.matchCount = matchNumber;
      return {
        floor: matchNumber,
        enemyName: pvpSession.customOpponentName || '상대 사령관',
        title: `PvP 매치 #${matchNumber}`,
        aiDifficulty: PVP_CONFIG.localTestFallbackLogic,
        aiLabel: `턴 제한 ${PVP_CONFIG.turnTimeSeconds}초`,
        enemyStartShield: PVP_CONFIG.opponentStartShield,
        isBoss: false,
        description:
          `유저 대전 PvP 모드입니다. 양쪽 모두 턴 제한시간 ${PVP_CONFIG.turnTimeSeconds}초 고정이 적용되며, js/pvp-mode.js 에서 규칙과 통신 훅을 수정할 수 있습니다.`
      };
    },

    getOpponentDisplayName(matchInfo, previousName) {
      if (pvpSession.customOpponentName) {
        return pvpSession.customOpponentName;
      }
      return pickRandomOpponentName(previousName);
    },

    resolveDifficulty() {
      return PVP_CONFIG.localTestFallbackLogic;
    },

    /* 양쪽 유저 턴 제한시간(초) — 30초 고정 */
    getTurnTimeLimitSeconds() {
      return PVP_CONFIG.turnTimeSeconds;
    },

    getDifficultyControlLabel() {
      return '';
    },

    getDifficultyOptionLabels() {
      return {};
    },

    getHeaderTitle(matchInfo, opponentName) {
      return `${matchInfo.title} — ${pvpSession.playerName} vs ${opponentName}`;
    },

    getHeaderBadgeText(matchInfo, activeDiff, enemyShield) {
      const shieldText = enemyShield > 0 ? ` · 상대 방어막 ${enemyShield}` : '';
      return `PvP · 양쪽 턴 ${PVP_CONFIG.turnTimeSeconds}초 고정${shieldText}`;
    },

    /* PvP에서는 탑 층 노드 대신 매치 전적 배지를 표시 */
    getProgressNodes() {
      return [
        {
          text: `${pvpSession.playerName} ${pvpSession.playerWins}승`,
          cleared: pvpSession.playerWins > pvpSession.opponentWins,
          current: false,
          boss: false
        },
        {
          text: `매치 #${pvpSession.matchCount}`,
          cleared: false,
          current: true,
          boss: false
        },
        {
          text: `상대 ${pvpSession.opponentWins}승`,
          cleared: false,
          current: false,
          boss: pvpSession.opponentWins > pvpSession.playerWins
        }
      ];
    },

    getLabels(matchNumber) {
      return {
        setupBadge: `PvP #${matchNumber} 배치`,
        battleBadge: `PvP #${matchNumber} 대전 중`,
        startButton: `PvP 라운드 #${matchNumber} 시작`,
        restartButton: 'PvP 매치 초기화',
        playAgainButton: pvpSession.enableRoundAugments
          ? '다음 라운드 (증강 선택)'
          : '다음 PvP 라운드',
        floorStat: `M#${matchNumber}`,
        enemyBoardTagSuffix: 'OPPONENT',
        setupFirstNote:
          'PvP 함대 배치를 완료한 뒤 대전 시작을 누르세요. (R 키 / 우클릭 회전, 배치된 전함 클릭 시 회수)'
      };
    },

    /* ======================================================================
       ★ [PvP 통신 확장 훅] — 현재 통신 미구현 (추후 WebSocket / WebRTC 연결 지점)
       ====================================================================== */

    /* 플레이어가 사격/스킬을 실행했을 때 호출됨 (추후 서버/상대에게 패킷 전송용) */
    onLocalPlayerAction(payload) {
      // TODO (추후 통신 연결 시):
      // socket.emit('pvp:shot', payload);
      return payload;
    },

    /* 상대 턴 시작 시 호출됨 (현재는 통신 없이 로컬 테스트 상대로 동작) */
    scheduleOpponentTurn(ctx) {
      // TODO (추후 통신 연결 시):
      // 아래 로컬 자동 응답 대신 원격 상대의 'pvp:shot' 수신 이벤트를 대기하도록 교체하세요.
      const limitMs = Math.max(1000, PVP_CONFIG.turnTimeSeconds * 1000);
      const delay = Math.min(PVP_CONFIG.localTestResponseMs, limitMs - 200);
      ctx.scheduleAiShot(Math.max(250, delay));
    },

    /* PvP 매치 승리 처리 */
    handleVictory(ctx) {
      pvpSession.playerWins += 1;
      ctx.incrementEnemiesDefeated();
      ctx.showPvpResultBanner(
        true,
        `★ PvP 승리! ${ctx.opponentName}의 함대를 격멸했습니다! ★`,
        `전적 ${pvpSession.playerName} ${pvpSession.playerWins}승 : ${pvpSession.opponentWins}승 상대 · 누적 명중률 ${ctx.accuracy}%`
      );
      ctx.addLog(
        `=== [PvP 승리] ${pvpSession.playerName}이(가) ${ctx.opponentName}을(를) 격파했습니다! ===`,
        'sunk'
      );
    },

    /* PvP 매치 패배 처리 */
    handleDefeat(ctx) {
      pvpSession.opponentWins += 1;
      const structureNote = ctx.aliveStructures > 0 ? ' (구조물만 남아 패배)' : '';
      ctx.showPvpResultBanner(
        false,
        `PvP 패배 — ${ctx.opponentName}에게 격침되었습니다${structureNote}`,
        `전적 ${pvpSession.playerName} ${pvpSession.playerWins}승 : ${pvpSession.opponentWins}승 상대 · 누적 명중률 ${ctx.accuracy}%`
      );
      ctx.addLog(
        `=== [PvP 패배] ${ctx.opponentName}의 함대에 격침되었습니다${structureNote}. 상대 함대 배치가 공개됩니다. ===`,
        'hit'
      );
    },

    getNextRematchNumber() {
      return pvpSession.matchCount + 1;
    }
  };

  global.PVP_CONFIG = PVP_CONFIG;
  global.PvpMode = PvpMode;
})(window);
