/* ==========================================================================
   BATTLE SPACE - 메인 UI (로비 / 모드 선택 화면) 컨트롤러 (js/main-ui.js)
   --------------------------------------------------------------------------
   - PvE(js/pve-game.js)와 PvP(js/pvp-game.js)를 완전히 독립된 엔진으로 호출합니다.
   - 모드 전환 또는 메인 메뉴 복귀 시 비활성 엔진의 stop()을 반드시 호출해
     타이머와 이벤트 충돌을 방지합니다.
   ========================================================================== */

(function (global) {
  'use strict';

  const dom = {
    mainMenuScreen: document.getElementById('main-menu-screen'),
    gameScreen: document.getElementById('game-screen'),
    mainEmblem: document.getElementById('main-ui-emblem'),

    /* PvE 진입 버튼 */
    btnEnterPve: document.getElementById('btn-enter-pve'),

    /* PvP 설정 입력 & 진입 버튼 */
    pvpPlayerName: document.getElementById('pvp-player-name'),
    pvpOpponentName: document.getElementById('pvp-opponent-name'),
    pvpLobbyTimerMeta: document.getElementById('pvp-lobby-timer-meta'),
    pvpFixedTimerText: document.getElementById('pvp-fixed-timer-text'),
    pvpRoundAugments: document.getElementById('pvp-round-augments'),
    btnEnterPvp: document.getElementById('btn-enter-pvp'),

    /* 게임 화면 내부의 메인 메뉴 복귀 버튼 */
    btnBackMain: document.getElementById('btn-back-main')
  };

  function stopAllModes() {
    if (global.PveGame && typeof global.PveGame.stop === 'function') {
      global.PveGame.stop();
    }
    if (global.PvpGame && typeof global.PvpGame.stop === 'function') {
      global.PvpGame.stop();
    }
  }

  function showMainMenu() {
    stopAllModes();
    if (dom.gameScreen) dom.gameScreen.classList.add('hidden');
    if (dom.mainMenuScreen) dom.mainMenuScreen.classList.remove('hidden');
  }

  function showGameScreen() {
    if (dom.mainMenuScreen) dom.mainMenuScreen.classList.add('hidden');
    if (dom.gameScreen) dom.gameScreen.classList.remove('hidden');
  }

  function syncLobbyDefaults() {
    if (dom.mainEmblem && global.ASSETS_CONFIG) {
      dom.mainEmblem.src = global.ASSETS_CONFIG.ui.emblem;
    }

    if (global.PVP_CONFIG) {
      const cfg = global.PVP_CONFIG;
      if (dom.pvpPlayerName && !dom.pvpPlayerName.value) {
        dom.pvpPlayerName.value = cfg.defaultPlayerName;
      }
      if (dom.pvpLobbyTimerMeta) {
        dom.pvpLobbyTimerMeta.textContent = `양쪽 턴 ${cfg.turnTimeSeconds}초 고정 · 로컬/커스텀`;
      }
      if (dom.pvpFixedTimerText) {
        dom.pvpFixedTimerText.textContent = `양쪽 유저 ${cfg.turnTimeSeconds}초 고정`;
      }
      if (dom.pvpRoundAugments) {
        dom.pvpRoundAugments.checked = Boolean(cfg.enableRoundAugments);
      }
    }
  }

  function bindMainUiEvents() {
    if (dom.btnEnterPve) {
      dom.btnEnterPve.addEventListener('click', () => {
        stopAllModes();
        showGameScreen();
        global.PveGame.start();
      });
    }

    if (dom.btnEnterPvp) {
      dom.btnEnterPvp.addEventListener('click', () => {
        const pvpOptions = {
          playerName: dom.pvpPlayerName ? dom.pvpPlayerName.value : '',
          opponentName: dom.pvpOpponentName ? dom.pvpOpponentName.value : '',
          enableRoundAugments: dom.pvpRoundAugments
            ? dom.pvpRoundAugments.checked
            : true
        };
        stopAllModes();
        showGameScreen();
        global.PvpGame.start(pvpOptions);
      });
    }

    if (dom.btnBackMain) {
      dom.btnBackMain.addEventListener('click', showMainMenu);
    }
  }

  function initMainUi() {
    syncLobbyDefaults();
    bindMainUiEvents();
    showMainMenu();
  }

  global.MainUI = {
    showMainMenu,
    showGameScreen
  };

  window.addEventListener('DOMContentLoaded', initMainUi);
})(window);
