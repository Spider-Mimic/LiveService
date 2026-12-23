/* ==========================================================================
   BATTLESHIP - 증강(Augment) 통합 처리 엔진
   --------------------------------------------------------------------------
   [구조 안내]
   - 데이터 정의(이름·설명·수치)  : js/augments-data.js
   - 증강 동작 로직(추첨·스킬·효과·패시브 훅) : 현재 파일 (js/augments-engine.js)
   - 보드 렌더링 & 턴 진행        : js/game.js

   새로운 라운드 증강 / 액티브 스킬 / 영구 패시브 동작을 추가·수정할 때는
   game.js를 건드리지 않고 augments-data.js 와 이 파일만 편집하면 됩니다.
   ========================================================================== */

(function (global) {
  'use strict';

  function getConfig() {
    return global.AUGMENTS_CONFIG;
  }

  /* ========================================================================
     1. 증강 풀 조회 & 3지선다 드래프트 추첨
     ======================================================================== */

  function getEnabledPool(poolType) {
    const cfg = getConfig();
    const rawList = poolType === 'tower' ? cfg.towerAugments : cfg.roundAugments;
    return (rawList || []).filter((item) => item && item.enabled !== false);
  }

  /*
   * 증강 드래프트(3지선다) 추첨
   * - tower 풀의 경우 maxStacks 에 도달한 증강은 자동으로 후보에서 제외
   */
  function rollDraftChoices(poolType, ownedTowerAugments, countOverride) {
    const cfg = getConfig();
    const count = countOverride || cfg.draftChoiceCount || 3;
    const enabledList = getEnabledPool(poolType);

    let eligible = enabledList;

    if (poolType === 'tower' && Array.isArray(ownedTowerAugments)) {
      const stackMap = new Map();
      ownedTowerAugments.forEach((entry) => {
        stackMap.set(entry.id, entry.stacks);
      });

      eligible = enabledList.filter((aug) => {
        const currentStacks = stackMap.get(aug.id) || 0;
        const maxStacks = aug.maxStacks || 99;
        return currentStacks < maxStacks;
      });
    }

    // Fisher-Yates 셔플 후 상위 count개 반환
    const shuffled = eligible.slice();
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = shuffled[i];
      shuffled[i] = shuffled[j];
      shuffled[j] = tmp;
    }

    return shuffled.slice(0, Math.min(count, shuffled.length));
  }

  /* ========================================================================
     2. 탑 영구 증강 패시브 합산 계산
     ======================================================================== */

  function computePassiveSummary(ownedTowerAugments) {
    const summary = {
      startShield: 0,
      startReveal: 0,
      chainHitChance: 0,
      extraTurnOnSunk: 0,
      evasionChance: 0,
      startSkills: {},
      roundSkills: {},
      hitStreakThreshold: 0,
      hitStreakReveal: 0
    };

    if (!Array.isArray(ownedTowerAugments)) {
      return summary;
    }

    for (const owned of ownedTowerAugments) {
      const def = owned.def;
      const stacks = owned.stacks || 1;
      if (!def || !def.effect) continue;

      const eff = def.effect;

      switch (eff.type) {
        case 'passive_start_shield':
          summary.startShield += (eff.amount || 1) * stacks;
          break;
        case 'passive_start_reveal':
          summary.startReveal += (eff.count || 1) * stacks;
          break;
        case 'passive_chain_hit':
          summary.chainHitChance = Math.min(
            0.9,
            summary.chainHitChance + (eff.chance || 0.25) * stacks
          );
          break;
        case 'passive_extra_turn_on_sunk':
          summary.extraTurnOnSunk += (eff.amount || 1) * stacks;
          break;
        case 'passive_evasion':
          summary.evasionChance = Math.min(
            0.55,
            summary.evasionChance + (eff.chance || 0.15) * stacks
          );
          break;
        case 'passive_start_skill':
          if (eff.skillId) {
            summary.startSkills[eff.skillId] =
              (summary.startSkills[eff.skillId] || 0) + (eff.charges || 1) * stacks;
          }
          break;
        case 'passive_round_skill':
          if (eff.skillId) {
            summary.roundSkills[eff.skillId] =
              (summary.roundSkills[eff.skillId] || 0) + (eff.charges || 1) * stacks;
          }
          break;
        case 'passive_hit_streak_reveal':
          summary.hitStreakThreshold = eff.hitsNeeded || 3;
          summary.hitStreakReveal += (eff.revealCount || 1) * stacks;
          break;
        default:
          break;
      }
    }

    return summary;
  }

  /* ========================================================================
     3. 액티브 전술 스킬 핸들러 (범위 계산 + 실제 실행 통합)
     ------------------------------------------------------------------------
     새 액티브 스킬 추가 시:
     1) js/augments-data.js 의 skills 에 정의 추가
     2) 아래 skillHandlers 에 동일 ID로 getTargetCells / execute 등록
     ======================================================================== */

  function getSkillDefinition(skillId) {
    const cfg = getConfig();
    return (cfg.skills && cfg.skills[skillId]) || null;
  }

  /* 공용 공격형 스킬(및 일반 1칸 포격) 실행 헬퍼 */
  function executeAttackSkill(skillId, row, col, ctx) {
    const targets = getSkillTargetCells(skillId, row, col, ctx.boardSize);
    const validTargets = targets.filter((pt) => ctx.isEnemyCellUnshot(pt.row, pt.col));

    if (validTargets.length === 0) {
      return {
        executed: false,
        consumesTurn: false,
        hitCoords: [],
        anyShipSunk: false
      };
    }

    if (skillId) {
      ctx.consumeSkillCharge(skillId);
      const skillDef = getSkillDefinition(skillId);
      ctx.addLog(
        `플레이어 [스킬: ${skillDef ? skillDef.shortName : skillId}] → ${ctx.formatCoord(row, col)} 일제 포격!`,
        'augment'
      );
      ctx.clearSelectedSkill();
    }

    let anyShipSunk = false;
    const hitCoords = [];

    for (const pt of validTargets) {
      const outcome = ctx.firePlayerShot(pt.row, pt.col);
      if (outcome === 'hit' || outcome === 'sunk') {
        hitCoords.push(pt);
      }
      if (outcome === 'sunk') {
        anyShipSunk = true;
      }
    }

    return {
      executed: true,
      consumesTurn: true,
      hitCoords,
      anyShipSunk
    };
  }

  const skillHandlers = {
    line_h: {
      getTargetCells(row, col) {
        return [
          { row, col: col - 1 },
          { row, col },
          { row, col: col + 1 }
        ];
      },
      execute(row, col, ctx) {
        return executeAttackSkill('line_h', row, col, ctx);
      }
    },

    line_v: {
      getTargetCells(row, col) {
        return [
          { row: row - 1, col },
          { row, col },
          { row: row + 1, col }
        ];
      },
      execute(row, col, ctx) {
        return executeAttackSkill('line_v', row, col, ctx);
      }
    },

    cross: {
      getTargetCells(row, col) {
        return [
          { row, col },
          { row: row - 1, col },
          { row: row + 1, col },
          { row, col: col - 1 },
          { row, col: col + 1 }
        ];
      },
      execute(row, col, ctx) {
        return executeAttackSkill('cross', row, col, ctx);
      }
    },

    sonar_3x3: {
      getTargetCells(row, col) {
        const cells = [];
        for (let dr = -1; dr <= 1; dr++) {
          for (let dc = -1; dc <= 1; dc++) {
            cells.push({ row: row + dr, col: col + dc });
          }
        }
        return cells;
      },
      execute(row, col, ctx) {
        ctx.consumeSkillCharge('sonar_3x3');
        ctx.clearSelectedSkill();

        const area = getSkillTargetCells('sonar_3x3', row, col, ctx.boardSize);
        let detectedCount = 0;

        for (const pt of area) {
          if (ctx.hasEnemyShipAt(pt.row, pt.col) && ctx.isEnemyCellUnshot(pt.row, pt.col)) {
            ctx.markEnemyRadarPing(pt.row, pt.col);
            detectedCount += 1;
          }
        }

        ctx.addLog(
          `[소나 탐지] ${ctx.formatCoord(row, col)} 중심 3×3 스캔 완료 → 적 함선 ${detectedCount}칸 포착! (턴 유지)`,
          'augment'
        );

        return {
          executed: true,
          consumesTurn: false,
          hitCoords: [],
          anyShipSunk: false
        };
      }
    }
  };

  /* 액티브 스킬별 타겟 좌표 목록 계산 (미리보기 & 실제 발사 공용) */
  function getSkillTargetCells(skillId, row, col, boardSize) {
    const handler = skillId && skillHandlers[skillId];
    const raw = handler ? handler.getTargetCells(row, col) : [{ row, col }];

    return raw.filter(
      (pt) => pt.row >= 0 && pt.row < boardSize && pt.col >= 0 && pt.col < boardSize
    );
  }

  /* 액티브 스킬(또는 일반 1칸 포격) 실행 진입점 */
  function executeSkill(skillId, row, col, ctx) {
    const handler = skillId && skillHandlers[skillId];
    if (handler && typeof handler.execute === 'function') {
      return handler.execute(row, col, ctx);
    }
    return executeAttackSkill(null, row, col, ctx);
  }

  /* ========================================================================
     4. 라운드 증강 즉시 효과 핸들러 (effect.type 별 실행 로직)
     ------------------------------------------------------------------------
     새 라운드 효과 타입 추가 시 아래 roundEffectHandlers 에 함수 1개만 추가
     ======================================================================== */

  const roundEffectHandlers = {
    skill_charge(augmentDef, eff, ctx) {
      ctx.addSkillCharge(eff.skillId, eff.charges || 1);
      ctx.addLog(
        `[라운드 증강] ${augmentDef.name} 획득! 하단 전술 스킬에서 선택해 사용하세요.`,
        'augment'
      );
    },

    instant_reveal(augmentDef, eff, ctx) {
      const revealed = ctx.revealEnemyShipCells(eff.count || 1);
      const coords = revealed.map((c) => ctx.formatCoord(c.row, c.col)).join(', ');
      ctx.addLog(
        revealed.length > 0
          ? `[라운드 증강] ${augmentDef.name} 발동 → 적 함선 좌표(${coords}) 포착!`
          : `[라운드 증강] ${augmentDef.name} 발동 (탐지 가능한 미발견 좌표 없음)`,
        'augment'
      );
    },

    instant_shield(augmentDef, eff, ctx) {
      const amount = eff.amount || 1;
      const currentShield = ctx.addPlayerShield(amount);
      ctx.addLog(
        `[라운드 증강] ${augmentDef.name} 발동 → 아군 방어막 +${amount} (현재 ${currentShield})`,
        'augment'
      );
    },

    instant_repair(augmentDef, eff, ctx) {
      const repaired = ctx.repairPlayerCells(eff.amount || 1);
      if (repaired > 0) {
        ctx.addLog(
          `[라운드 증강] ${augmentDef.name} 발동 → 아군 피격 부위 ${repaired}칸 수리 완료!`,
          'augment'
        );
      } else {
        ctx.addPlayerShield(1);
        ctx.addLog(
          `[라운드 증강] ${augmentDef.name} → 수리할 피격 부위가 없어 방어막 +1 대체 지급!`,
          'augment'
        );
      }
    },

    instant_extra_turn(augmentDef, eff, ctx) {
      const amount = eff.amount || 1;
      ctx.addExtraPlayerTurns(amount);
      ctx.addLog(
        `[라운드 증강] ${augmentDef.name} 발동 → 이번 턴 추가 공격 기회 +${amount} 획득!`,
        'augment'
      );
    }
  };

  function applyRoundAugment(augmentDef, ctx) {
    const eff = (augmentDef && augmentDef.effect) || {};
    const handler = roundEffectHandlers[eff.type];

    if (typeof handler === 'function') {
      handler(augmentDef, eff, ctx);
      return;
    }

    ctx.addLog(`[라운드 증강] ${augmentDef.name} 선택`, 'augment');
  }

  /* ========================================================================
     5. 탑 영구 증강 패시브 훅 (전투 4개 시점 통합 관리)
     ------------------------------------------------------------------------
     1) onBattleStart     : 매 층 전투 시작 시
     2) onAfterPlayerShot : 플레이어 포격 직후 (연쇄 유폭 · 탄착 분석 · 격침 추가 턴)
     3) onBeforePlayerHit : 적 AI 포격 피격 직전 (회피 기동 · 아군 방어막 차단)
     4) onRoundComplete   : 매 라운드(기본 5교전) 완료 시 (자동 보급형 스킬)
     ======================================================================== */

  function onBattleStart(ownedTowerAugments, ctx) {
    const passives = computePassiveSummary(ownedTowerAugments);

    if (passives.startShield > 0) {
      ctx.addPlayerShield(passives.startShield);
      ctx.addLog(`[영구 증강] 전투 시작 방어막 +${passives.startShield} 적용`, 'augment');
    }

    if (passives.startReveal > 0) {
      const cells = ctx.revealEnemyShipCells(passives.startReveal);
      if (cells.length > 0) {
        const list = cells.map((c) => ctx.formatCoord(c.row, c.col)).join(', ');
        ctx.addLog(`[영구 증강] 선제 정찰 드론이 적 좌표(${list})를 탐지했습니다!`, 'augment');
      }
    }

    Object.entries(passives.startSkills).forEach(([skillId, charges]) => {
      if (charges > 0) {
        ctx.addSkillCharge(skillId, charges);
        const skillDef = getSkillDefinition(skillId);
        if (skillDef) {
          ctx.addLog(`[영구 증강] 개전 보급: [${skillDef.shortName}] +${charges}`, 'augment');
        }
      }
    });
  }

  function onAfterPlayerShot(ownedTowerAugments, shotResult, ctx) {
    const passives = computePassiveSummary(ownedTowerAugments);
    const hitCoords = (shotResult && shotResult.hitCoords) || [];
    let anyShipSunk = Boolean(shotResult && shotResult.anyShipSunk);

    // 1) 연쇄 유폭 탄두: 명중 시 확률적으로 인접 미공격 칸 1곳 자동 추가 포격
    if (
      passives.chainHitChance > 0 &&
      hitCoords.length > 0 &&
      !ctx.isEnemyFleetDefeated()
    ) {
      if (Math.random() < passives.chainHitChance) {
        const origin = hitCoords[Math.floor(Math.random() * hitCoords.length)];
        const neighbors = [
          { row: origin.row - 1, col: origin.col },
          { row: origin.row + 1, col: origin.col },
          { row: origin.row, col: origin.col - 1 },
          { row: origin.row, col: origin.col + 1 }
        ].filter((n) => ctx.isEnemyCellUnshot(n.row, n.col));

        if (neighbors.length > 0) {
          const bonus = neighbors[Math.floor(Math.random() * neighbors.length)];
          ctx.addLog(
            `[영구 증강] 연쇄 유폭 발동! ${ctx.formatCoord(bonus.row, bonus.col)} 자동 추가 타격!`,
            'augment'
          );
          const chainOutcome = ctx.firePlayerShot(bonus.row, bonus.col);
          if (chainOutcome === 'sunk') {
            anyShipSunk = true;
          }
        }
      }
    }

    // 2) 탄착 분석 컴퓨터: 누적 N회 명중마다 숨겨진 적 함선 자동 정찰
    if (
      passives.hitStreakThreshold > 0 &&
      hitCoords.length > 0 &&
      !ctx.isEnemyFleetDefeated()
    ) {
      let streak = ctx.getHitStreakCounter() + hitCoords.length;
      while (streak >= passives.hitStreakThreshold) {
        streak -= passives.hitStreakThreshold;
        const found = ctx.revealEnemyShipCells(passives.hitStreakReveal);
        if (found.length > 0) {
          const txt = found.map((c) => ctx.formatCoord(c.row, c.col)).join(', ');
          ctx.addLog(`[영구 증강] 탄착 분석 완료 → 적 좌표(${txt}) 추가 탐지!`, 'augment');
        }
      }
      ctx.setHitStreakCounter(streak);
    }

    // 3) 격침 추진 오버클럭: 함선 침몰 시 추가 공격 턴 획득
    if (anyShipSunk && passives.extraTurnOnSunk > 0 && !ctx.isEnemyFleetDefeated()) {
      ctx.addExtraPlayerTurns(passives.extraTurnOnSunk);
      ctx.addLog(
        `[영구 증강] 격침 추진 발동! 추가 공격 기회 +${passives.extraTurnOnSunk} 획득!`,
        'augment'
      );
    }
  }

  function onBeforePlayerHit(ownedTowerAugments, shot, modeTag, ctx) {
    if (!ctx.hasPlayerShipAt(shot.row, shot.col)) {
      return false;
    }

    const passives = computePassiveSummary(ownedTowerAugments);
    const coordText = ctx.formatCoord(shot.row, shot.col);

    // 1) 회피 기동 엔진 판정
    if (passives.evasionChance > 0 && Math.random() < passives.evasionChance) {
      ctx.notifyAiBlocked(shot.row, shot.col);
      ctx.triggerShieldFlash('player', shot.row, shot.col);
      ctx.addLog(
        `[영구 증강] 회피 기동 성공! 적 AI [${modeTag}]의 ${coordText} 포격을 회피했습니다!`,
        'augment'
      );
      return true;
    }

    // 2) 아군 방어막 흡수 판정
    if (ctx.getPlayerShield() > 0) {
      const remainingShield = ctx.consumePlayerShield();
      ctx.notifyAiBlocked(shot.row, shot.col);
      ctx.triggerShieldFlash('player', shot.row, shot.col);
      ctx.addLog(
        `[방어막] 적 AI [${modeTag}]의 ${coordText} 명중탄을 차단했습니다! (남은 방어막: ${remainingShield})`,
        'augment'
      );
      return true;
    }

    return false;
  }

  function onRoundComplete(ownedTowerAugments, ctx) {
    const passives = computePassiveSummary(ownedTowerAugments);

    Object.entries(passives.roundSkills).forEach(([skillId, charges]) => {
      if (charges > 0) {
        ctx.addSkillCharge(skillId, charges);
        const skillDef = getSkillDefinition(skillId);
        if (skillDef) {
          ctx.addLog(
            `[영구 증강] 라운드 보급선: [${skillDef.shortName}] +${charges} 자동 보급!`,
            'augment'
          );
        }
      }
    });
  }

  global.AugmentEngine = {
    getEnabledPool,
    rollDraftChoices,
    computePassiveSummary,
    getSkillTargetCells,
    getSkillDefinition,

    /* 통합 핸들러 & 전투 훅 */
    skillHandlers,
    roundEffectHandlers,
    executeSkill,
    applyRoundAugment,
    onBattleStart,
    onAfterPlayerShot,
    onBeforePlayerHit,
    onRoundComplete
  };
})(window);
