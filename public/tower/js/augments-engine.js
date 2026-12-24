/* ==========================================================================
   BATTLESHIP - 증강(Augment) 처리 엔진
   --------------------------------------------------------------------------
   - js/augments-data.js 에 정의된 카탈로그를 읽어 드래프트 추첨, 패시브 집계,
     액티브 스킬 범위 계산을 전담합니다.
   - 증강을 추가/수정/삭제할 때는 이 파일 대신 js/augments-data.js 만 편집하세요.
   ========================================================================== */

(function (global) {
  'use strict';

  function getConfig() {
    return global.AUGMENTS_CONFIG;
  }

  /* ------------------------------------------------------------------------
     활성화된(enabled !== false) 증강 목록 반환
     ------------------------------------------------------------------------ */
  function getEnabledPool(poolType) {
    const cfg = getConfig();
    const rawList = poolType === 'tower' ? cfg.towerAugments : cfg.roundAugments;
    return (rawList || []).filter((item) => item && item.enabled !== false);
  }

  /* ------------------------------------------------------------------------
     증강 드래프트(3지선다) 추첨
     - tower 풀의 경우 maxStacks 에 도달한 증강은 자동으로 후보에서 제외
     ------------------------------------------------------------------------ */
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

  /* ------------------------------------------------------------------------
     보유 중인 탑 영구 증강들의 패시브 합산 계산
     ------------------------------------------------------------------------ */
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

  /* ------------------------------------------------------------------------
     액티브 스킬별 타겟 좌표 목록 계산 (미리보기 & 실제 발사 공용)
     ------------------------------------------------------------------------ */
  function getSkillTargetCells(skillId, row, col, boardSize) {
    const raw = [];

    if (skillId === 'line_h') {
      raw.push({ row, col: col - 1 }, { row, col }, { row, col: col + 1 });
    } else if (skillId === 'line_v') {
      raw.push({ row: row - 1, col }, { row, col }, { row: row + 1, col });
    } else if (skillId === 'cross') {
      raw.push(
        { row, col },
        { row: row - 1, col },
        { row: row + 1, col },
        { row, col: col - 1 },
        { row, col: col + 1 }
      );
    } else if (skillId === 'sonar_3x3') {
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          raw.push({ row: row + dr, col: col + dc });
        }
      }
    } else {
      raw.push({ row, col });
    }

    return raw.filter(
      (pt) => pt.row >= 0 && pt.row < boardSize && pt.col >= 0 && pt.col < boardSize
    );
  }

  function getSkillDefinition(skillId) {
    const cfg = getConfig();
    return (cfg.skills && cfg.skills[skillId]) || null;
  }

  global.AugmentEngine = {
    getEnabledPool,
    rollDraftChoices,
    computePassiveSummary,
    getSkillTargetCells,
    getSkillDefinition
  };
})(window);
