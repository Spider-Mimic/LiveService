/* ==========================================================================
   SPACE BATTLE TOWER - 증강(Augment) 통합 처리 엔진
   --------------------------------------------------------------------------
   모든 핵심 증강(전장 · 추가 우주선 · 추가 구조물 · 정보 · 공격 · 아이템)의
   추첨, 액티브 스킬/아이템 실행, 즉시 효과 적용, 턴별/전투 훅을 한곳에서 관리합니다.
   ========================================================================== */

(function (global) {
  'use strict';

  function getConfig() {
    return global.AUGMENTS_CONFIG;
  }

  /* ========================================================================
     1. 증강 풀 조회 & 3지선다 드래프트 추첨
     ======================================================================== */

  /*
   * poolType:
   * - 'turn' 또는 'round'      -> AUGMENTS_CONFIG.turnAugments (전투 중 턴 증강)
   * - 'next_round' 또는 'tower' -> AUGMENTS_CONFIG.nextRoundAugments (다음 라운드 증강)
   */
  function getEnabledPool(poolType) {
    const cfg = getConfig();
    const isNextRound = poolType === 'tower' || poolType === 'next_round';
    const rawList = isNextRound
      ? cfg.nextRoundAugments || cfg.towerAugments
      : cfg.turnAugments || cfg.roundAugments;
    return (rawList || []).filter((item) => item && item.enabled !== false);
  }

  /* 디버그용: debugTurnAugments / debugNextRoundAugments 에 적힌 증강 id(최대 3개)를 증강 객체로 변환 */
  function resolveDebugAugmentList(poolType) {
    const cfg = getConfig();
    const isNextRound = poolType === 'tower' || poolType === 'next_round';
    const rawIds = isNextRound ? cfg.debugNextRoundAugments : cfg.debugTurnAugments;

    if (!Array.isArray(rawIds) || rawIds.length === 0) {
      return [];
    }

    const catalog =
      Array.isArray(cfg.allAugments) && cfg.allAugments.length > 0
        ? cfg.allAugments
        : [
            ...(cfg.nextRoundAugments || cfg.towerAugments || []),
            ...(cfg.turnAugments || cfg.roundAugments || [])
          ];

    const seenIds = new Set();
    const matched = [];

    for (const entry of rawIds) {
      if (matched.length >= 3) break;
      const targetId = String(entry || '').trim();
      if (!targetId) continue;

      const found = catalog.find((a) => a && a.id === targetId);
      if (found && !seenIds.has(found.id)) {
        seenIds.add(found.id);
        matched.push(found);
      }
    }

    return matched;
  }

  /*
   * 증강 드래프트(3지선다) 추첨
   * - debugTurnAugments / debugNextRoundAugments 에 이름이 적혀 있으면 해당 증강만 100% 출현 (최대 3개)
   * - 비어 있으면 일반 랜덤 추첨 (maxStacks 도달 시 제외)
   */
  function rollDraftChoices(poolType, ownedTowerAugments, countOverride) {
    const debugList = resolveDebugAugmentList(poolType);
    if (debugList.length > 0) {
      return debugList;
    }

    const cfg = getConfig();
    const count = countOverride || cfg.draftChoiceCount || 3;
    const enabledList = getEnabledPool(poolType);

    const stackMap = new Map();
    if (Array.isArray(ownedTowerAugments)) {
      ownedTowerAugments.forEach((entry) => {
        stackMap.set(entry.id, entry.stacks);
      });
    }

    const eligible = enabledList.filter((aug) => {
      if (!aug.maxStacks) return true;
      const currentStacks = stackMap.get(aug.id) || 0;
      return currentStacks < aug.maxStacks;
    });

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
     2. 보유 영구 증강 패시브 합산 계산
     ======================================================================== */

  function computePassiveSummary(ownedTowerAugments) {
    const summary = {
      playerBoardSize: 10,
      extraTurnOnSunk: 0,
      hasSarRadar: false,
      sarCooldownTurns: 10,
      probeIntervalTurns: 5,
      titanIntervalTurns: 3,
      neutronChargeTurns: 3,
      enemyTurnSkipChance: 0,
      thornsShotsOnSunk: 0,
      crossBlockChance: 0,
      hasOfThruster: false,
      hasHolyGrail: false,
      hasTachyonCharger: false,
      hasSun: false,
      sunIntervalTurns: 5,
      sunExtraTurns: 1,
      hasMoon: false,
      moonIntervalTurns: 6,
      moonRevealCount: 1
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
        case 'expand_player_board':
          summary.playerBoardSize = Math.max(summary.playerBoardSize, eff.boardSize || 11);
          break;
        case 'passive_extra_turn_on_sunk':
          summary.extraTurnOnSunk += (eff.amount || 1) * stacks;
          break;
        case 'unlock_sar_radar':
          summary.hasSarRadar = true;
          summary.sarCooldownTurns = eff.cooldownTurns || 10;
          break;
        case 'passive_enemy_turn_skip':
          summary.enemyTurnSkipChance = Math.min(
            0.5,
            summary.enemyTurnSkipChance + (eff.chance || 0.10) * stacks
          );
          break;
        case 'passive_thorns_on_ship_sunk':
          summary.thornsShotsOnSunk += (eff.shots || 2) * stacks;
          break;
        case 'passive_block_hit':
          summary.crossBlockChance = Math.min(
            0.6,
            summary.crossBlockChance + (eff.chance || 0.20) * stacks
          );
          break;
        case 'passive_of_thruster':
          summary.hasOfThruster = true;
          break;
        case 'passive_periodic_extra_turn':
          summary.hasSun = true;
          summary.sunIntervalTurns = eff.intervalTurns || 5;
          summary.sunExtraTurns = (eff.amount || 1) * stacks;
          break;
        case 'passive_periodic_reveal':
          summary.hasMoon = true;
          summary.moonIntervalTurns = eff.intervalTurns || 6;
          summary.moonRevealCount = (eff.count || 1) * stacks;
          break;
        case 'grant_unit':
          if (eff.templateId === 'probe_3x3' && eff.intervalTurns) {
            summary.probeIntervalTurns = eff.intervalTurns;
          } else if (eff.templateId === 'titan_5x2' && eff.intervalTurns) {
            summary.titanIntervalTurns = eff.intervalTurns;
          } else if (eff.templateId === 'neutron_accel_6x2' && eff.chargeTurns) {
            summary.neutronChargeTurns = eff.chargeTurns;
          } else if (eff.templateId === 'holy_grail_2x2') {
            summary.hasHolyGrail = true;
          } else if (eff.templateId === 'tachyon_charger_2x2') {
            summary.hasTachyonCharger = true;
          }
          break;
        default:
          break;
      }
    }

    return summary;
  }

  /* ========================================================================
     3. 액티브 스킬 / 아이템 핸들러 (범위 계산 + 실제 실행 통합)
     ======================================================================== */

  function getSkillDefinition(skillId) {
    const cfg = getConfig();
    return (cfg.skills && cfg.skills[skillId]) || null;
  }

  /* 기본 1칸 포격 실행 헬퍼 */
  function executeNormalShot(row, col, ctx) {
    if (!ctx.isEnemyCellUnshot(row, col)) {
      return {
        executed: false,
        consumesTurn: false,
        sunkEnemyShipsCount: 0
      };
    }

    const res = ctx.firePlayerShot(row, col);
    const sunkShip = res && res.outcome === 'sunk' && res.unit && res.unit.kind !== 'structure';

    return {
      executed: true,
      consumesTurn: true,
      sunkEnemyShipsCount: sunkShip ? 1 : 0
    };
  }

  const skillHandlers = {
    /* 1) 중성자 레이저: 적 보드 한 줄 전체 공격 (가로 / R키로 세로 전환) */
    neutron_laser: {
      getTargetCells(row, col, boardSize, options) {
        const axis = (options && options.laserAxis) || 'horizontal';
        const cells = [];
        if (axis === 'vertical') {
          for (let r = 0; r < boardSize; r++) {
            cells.push({ row: r, col });
          }
        } else {
          for (let c = 0; c < boardSize; c++) {
            cells.push({ row, col: c });
          }
        }
        return cells;
      },
      execute(row, col, ctx) {
        if (!ctx.hasAlivePlayerUnitType('neutron_accel')) {
          ctx.addLog('[중성자 레이저] 중성자 선형 가속기가 파괴되어 발사할 수 없습니다!', 'system');
          ctx.clearSelectedSkill();
          return { executed: false, consumesTurn: false, sunkEnemyShipsCount: 0 };
        }

        const targets = getSkillTargetCells('neutron_laser', row, col, ctx.enemyBoardSize, {
          laserAxis: ctx.getLaserAxis()
        });
        const validTargets = targets.filter((pt) => ctx.isEnemyCellUnshot(pt.row, pt.col));

        if (validTargets.length === 0) {
          return { executed: false, consumesTurn: false, sunkEnemyShipsCount: 0 };
        }

        ctx.consumeSkillCharge('neutron_laser');
        ctx.resetNeutronChargeCounter();
        ctx.clearSelectedSkill();

        const axisText = ctx.getLaserAxis() === 'vertical' ? `${col + 1}열 세로` : `${ctx.getRowLabel(row)}행 가로`;
        ctx.addLog(`[중성자 레이저] ${axisText} 한 줄 전체에 고에너지 광선 발사!`, 'augment');

        let sunkEnemyShipsCount = 0;
        for (const pt of validTargets) {
          const res = ctx.firePlayerShot(pt.row, pt.col);
          if (res && res.outcome === 'sunk' && res.unit && res.unit.kind !== 'structure') {
            sunkEnemyShipsCount += 1;
          }
        }

        return {
          executed: true,
          consumesTurn: true,
          sunkEnemyShipsCount
        };
      }
    },

    /* 2) SAR 레이더: 턴 소모 없음 · 10턴 쿨타임 · 3×3 내 생존 적 우주선 척수만 표시 */
    sar_radar: {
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
        const area = getSkillTargetCells('sar_radar', row, col, ctx.enemyBoardSize);
        const shipCount = ctx.countAliveEnemyShipsInArea(area);

        ctx.consumeSkillCharge('sar_radar');
        ctx.startSarCooldown();
        ctx.clearSelectedSkill();
        ctx.recordSarScan(row, col, shipCount);

        ctx.addLog(
          `[SAR 레이더] ${ctx.formatCoord(row, col)} 중심 3×3 스캔 완료 → 생존 우주선 ${shipCount}척 감지! (위치 비공개 · 턴 유지)`,
          'augment'
        );

        return {
          executed: true,
          consumesTurn: false,
          sunkEnemyShipsCount: 0
        };
      }
    },

    /* 3) 하이재킹 신호: 공격 강화 · 성공 시 적 배/구조물을 아군 랜덤 타일에 복제 배치 */
    hijack_signal: {
      getTargetCells(row, col) {
        return [{ row, col }];
      },
      execute(row, col, ctx) {
        if (!ctx.isEnemyCellUnshot(row, col)) {
          return { executed: false, consumesTurn: false, sunkEnemyShipsCount: 0 };
        }

        ctx.consumeSkillCharge('hijack_signal');
        ctx.clearSelectedSkill();
        ctx.addLog(`[하이재킹 신호] ${ctx.formatCoord(row, col)} 강화 해킹 포격 발사!`, 'augment');

        const res = ctx.firePlayerShot(row, col);
        const sunkShip = res && res.outcome === 'sunk' && res.unit && res.unit.kind !== 'structure';

        if (res && (res.outcome === 'hit' || res.outcome === 'sunk') && res.unit) {
          const placed = ctx.deployHijackedUnitToPlayer(res.unit);
          if (placed) {
            const typeLabel = placed.kind === 'structure' ? '구조물(이동 불가)' : '우주선';
            ctx.addLog(
              `[하이재킹 성공!] 적 ${res.unit.shortName}(${res.unit.width}×${res.unit.height})을(를) 탈취해 아군 ${ctx.formatCoord(placed.row, placed.col)}에 ${typeLabel} 배치 완료!`,
              'sunk'
            );
          } else {
            ctx.addLog(
              `[하이재킹 신호] 적 ${res.unit.shortName} 타격 성공! 그러나 아군 보드에 빈 공간이 부족해 배치하지 못했습니다.`,
              'system'
            );
          }
        } else {
          ctx.addLog('[하이재킹 신호] 목표에 명중하지 않아 탈취에 실패했습니다.', 'system');
        }

        return {
          executed: true,
          consumesTurn: true,
          sunkEnemyShipsCount: sunkShip ? 1 : 0
        };
      }
    },

    /* 4) 소모형 방열판: 즉시 사용 · 턴 소모 없음 · 추가 공격 기회 +1 */
    heatsink: {
      getTargetCells(row, col) {
        return [{ row, col }];
      },
      executeInstant(ctx) {
        if (ctx.getSkillCharges('heatsink') <= 0) {
          return { executed: false, consumesTurn: false, sunkEnemyShipsCount: 0 };
        }
        ctx.consumeSkillCharge('heatsink');
        ctx.addExtraPlayerTurns(1);
        const left = ctx.getSkillCharges('heatsink');
        ctx.addLog(
          `[소모형 방열판] 과열 해제! 이번 턴 추가 공격 기회 +1 획득 (남은 사용: ${left}회)`,
          'augment'
        );
        return { executed: true, consumesTurn: false, sunkEnemyShipsCount: 0 };
      }
    },

    /* 5) 군집 미사일: 즉시 사용 · 턴 소모 없음 · 일회용 · 적 랜덤 타일 5개 타격 */
    cluster_missile: {
      getTargetCells(row, col) {
        return [{ row, col }];
      },
      executeInstant(ctx) {
        if (ctx.getSkillCharges('cluster_missile') <= 0) {
          return { executed: false, consumesTurn: false, sunkEnemyShipsCount: 0 };
        }
        const targets = ctx.pickRandomUnshotEnemyCells(5);
        if (targets.length === 0) {
          return { executed: false, consumesTurn: false, sunkEnemyShipsCount: 0 };
        }

        ctx.consumeSkillCharge('cluster_missile');
        const coordsText = targets.map((pt) => ctx.formatCoord(pt.row, pt.col)).join(', ');
        ctx.addLog(
          `[군집 미사일] 일회용 산탄 발사! 적 랜덤 ${targets.length}칸(${coordsText}) 동시 타격! (턴 유지)`,
          'augment'
        );

        let sunkEnemyShipsCount = 0;
        for (const pt of targets) {
          const res = ctx.firePlayerShot(pt.row, pt.col);
          if (res && res.outcome === 'sunk' && res.unit && res.unit.kind !== 'structure') {
            sunkEnemyShipsCount += 1;
          }
        }

        return {
          executed: true,
          consumesTurn: false,
          sunkEnemyShipsCount
        };
      }
    },

    /* 6) 성경: 즉시 토글 활성화 · 적 다음 공격에 1칸 오차 예약 */
    bible: {
      getTargetCells(row, col) {
        return [{ row, col }];
      },
      executeInstant(ctx) {
        if (ctx.getSkillCharges('bible') <= 0) {
          return { executed: false, consumesTurn: false, sunkEnemyShipsCount: 0 };
        }
        const armed = ctx.toggleBibleArmed();
        if (armed) {
          ctx.addLog(
            `[아이템: 성경] 활성화! 적의 식수를 포도주로 바꿔 다음 적 공격에 1칸 오차를 일으킵니다. (남은 횟수: ${ctx.getSkillCharges('bible')}회)`,
            'augment'
          );
        } else {
          ctx.addLog('[아이템: 성경] 다음 적 공격 오차 예약을 해제했습니다.', 'system');
        }
        return { executed: true, consumesTurn: false, sunkEnemyShipsCount: 0 };
      }
    },

    /* 7) 중력 조작장치: 총 5회 · 다음 적 턴 제한시간 10초 고정 */
    gravity_manipulator: {
      getTargetCells(row, col) {
        return [{ row, col }];
      },
      executeInstant(ctx) {
        if (ctx.getSkillCharges('gravity_manipulator') <= 0) {
          return { executed: false, consumesTurn: false, sunkEnemyShipsCount: 0 };
        }
        if (ctx.isGravityArmed()) {
          ctx.addLog('[중력 조작장치] 이미 다음 적 턴 제한시간 10초 고정이 예약되어 있습니다.', 'system');
          return { executed: false, consumesTurn: false, sunkEnemyShipsCount: 0 };
        }
        ctx.consumeSkillCharge('gravity_manipulator');
        ctx.armGravityTimer(10);
        const left = ctx.getSkillCharges('gravity_manipulator');
        ctx.addLog(
          `[중력 조작장치] 중력 왜곡 개시! 다음 턴 적의 남은 제한시간이 10초로 고정됩니다. (남은 사용: ${left}회)`,
          'augment'
        );
        return { executed: true, consumesTurn: false, sunkEnemyShipsCount: 0 };
      }
    },

    /* 8) 감마선 레이더: 턴 소모 없음 · 일회용 · 수직 한 줄 내 생존 우주선 척수 탐지 */
    gamma_radar: {
      getTargetCells(row, col, boardSize) {
        const cells = [];
        for (let r = 0; r < boardSize; r++) {
          cells.push({ row: r, col });
        }
        return cells;
      },
      execute(row, col, ctx) {
        const colCells = getSkillTargetCells('gamma_radar', row, col, ctx.enemyBoardSize);
        const shipCount = ctx.countAliveEnemyShipsInArea(colCells);

        ctx.consumeSkillCharge('gamma_radar');
        ctx.clearSelectedSkill();
        ctx.recordGammaScan(col, shipCount);

        ctx.addLog(
          `[감마선 레이더] ${col + 1}열 수직 방향 스캔 완료 → 내부 생존 우주선 ${shipCount}척 감지! (턴 유지)`,
          'augment'
        );

        return {
          executed: true,
          consumesTurn: false,
          sunkEnemyShipsCount: 0
        };
      }
    },

    /* 9) 광스펙트럼 분석기: 턴 소모 없음 · 일회용 · 적 랜덤 3칸 공개 */
    optical_spectrum: {
      getTargetCells(row, col) {
        return [{ row, col }];
      },
      executeInstant(ctx) {
        if (ctx.getSkillCharges('optical_spectrum') <= 0) {
          return { executed: false, consumesTurn: false, sunkEnemyShipsCount: 0 };
        }
        const revealedList = [];
        for (let i = 0; i < 3; i++) {
          const tile = ctx.revealRandomEnemyTile();
          if (tile) revealedList.push(tile);
        }
        if (revealedList.length === 0) {
          ctx.addLog('[광스펙트럼 분석기] 공개할 수 있는 미확인 적 타일이 없습니다.', 'system');
          return { executed: false, consumesTurn: false, sunkEnemyShipsCount: 0 };
        }

        ctx.consumeSkillCharge('optical_spectrum');
        const detailText = revealedList
          .map((t) => `${ctx.formatCoord(t.row, t.col)}(${t.hasUnit ? '기체!' : '빈 공간'})`)
          .join(', ');
        ctx.addLog(
          `[광스펙트럼 분석기] 일회용 분광 스캔 완료 → 적 랜덤 ${revealedList.length}칸 공개: ${detailText} (턴 유지)`,
          'augment'
        );

        return { executed: true, consumesTurn: false, sunkEnemyShipsCount: 0 };
      }
    },

    /* 10) 타키온 랜스: 모든 타키온 충전기 파괴 시 개방 · 적 랜덤 20칸 일제 공격 */
    tachyon_lance: {
      getTargetCells(row, col) {
        return [{ row, col }];
      },
      executeInstant(ctx) {
        if (ctx.getSkillCharges('tachyon_lance') <= 0) {
          return { executed: false, consumesTurn: false, sunkEnemyShipsCount: 0 };
        }
        const targets = ctx.pickRandomUnshotEnemyCells(20);
        if (targets.length === 0) {
          return { executed: false, consumesTurn: false, sunkEnemyShipsCount: 0 };
        }

        ctx.consumeSkillCharge('tachyon_lance');
        ctx.addLog(
          `[타키온 랜스] 초광속 타키온 광선 발사! 적의 랜덤한 ${targets.length}칸을 일제 타격합니다!`,
          'sunk'
        );

        let sunkEnemyShipsCount = 0;
        for (const pt of targets) {
          const res = ctx.firePlayerShot(pt.row, pt.col);
          if (res && res.outcome === 'sunk' && res.unit && res.unit.kind !== 'structure') {
            sunkEnemyShipsCount += 1;
          }
        }

        return {
          executed: true,
          consumesTurn: true,
          sunkEnemyShipsCount
        };
      }
    },

    /* 11) 초공간 도약(Hyperspace Jump): 1회 · 남은 아군 함선 전체를 랜덤 위치로 순간이동 */
    hyperspace_jump: {
      getTargetCells(row, col) {
        return [{ row, col }];
      },
      executeInstant(ctx) {
        if (ctx.getSkillCharges('hyperspace_jump') <= 0) {
          return { executed: false, consumesTurn: false, sunkEnemyShipsCount: 0 };
        }
        const movedCount = ctx.hyperspaceJumpAllPlayerShips();
        if (movedCount <= 0) {
          ctx.addLog('[초공간 도약] 도약할 수 있는 생존 함선이 없습니다.', 'system');
          return { executed: false, consumesTurn: false, sunkEnemyShipsCount: 0 };
        }
        ctx.consumeSkillCharge('hyperspace_jump');
        ctx.addLog(
          `[초공간 도약] 남은 아군 우주선 ${movedCount}척이 랜덤한 위치로 일제 도약했습니다! (턴 유지)`,
          'sunk'
        );
        return { executed: true, consumesTurn: false, sunkEnemyShipsCount: 0 };
      }
    },

    /* 12) 궤도 절단 포격: 무작위 가로 일직선 세로 3칸을 아군·적군 구분 없이 전부 삭제 */
    orbital_cleave: {
      getTargetCells(row, col) {
        return [{ row, col }];
      },
      executeInstant(ctx) {
        if (ctx.getSkillCharges('orbital_cleave') <= 0) {
          return { executed: false, consumesTurn: false, sunkEnemyShipsCount: 0 };
        }
        ctx.consumeSkillCharge('orbital_cleave');
        const result = ctx.executeOrbitalCleaveBand(3);
        const startLabel = ctx.getRowLabel(result.startRow);
        const endLabel = ctx.getRowLabel(result.startRow + result.rowCount - 1);
        ctx.addLog(
          `[궤도 절단 포격] 무작위 가로 3줄(${startLabel}~${endLabel}행 전체) 초토화 발사! 아군·적군 구분 없이 구역 전체를 삭제했습니다!`,
          'sunk'
        );
        return {
          executed: true,
          consumesTurn: true,
          sunkEnemyShipsCount: result.sunkEnemyShipsCount || 0
        };
      }
    }
  };

  function getSkillTargetCells(skillId, row, col, boardSize, options) {
    const handler = skillId && skillHandlers[skillId];
    const raw =
      handler && typeof handler.getTargetCells === 'function'
        ? handler.getTargetCells(row, col, boardSize, options)
        : [{ row, col }];

    return raw.filter(
      (pt) => pt.row >= 0 && pt.row < boardSize && pt.col >= 0 && pt.col < boardSize
    );
  }

  /* 보드 클릭형 액티브 스킬(또는 일반 1칸 포격) 실행 */
  function executeSkill(skillId, row, col, ctx) {
    const handler = skillId && skillHandlers[skillId];
    if (handler && typeof handler.execute === 'function') {
      return handler.execute(row, col, ctx);
    }
    return executeNormalShot(row, col, ctx);
  }

  /* 즉시 발동형 스킬/아이템(방열판 · 군집 미사일 · 성경) 실행 */
  function executeInstantSkill(skillId, ctx) {
    const handler = skillId && skillHandlers[skillId];
    if (handler && typeof handler.executeInstant === 'function') {
      return handler.executeInstant(ctx);
    }
    return { executed: false, consumesTurn: false, sunkEnemyShipsCount: 0 };
  }

  /* ========================================================================
     4. 증강 선택 시 즉시 효과 적용 (라운드 & 영구 증강 공용)
     ======================================================================== */

  const augmentEffectHandlers = {
    /* 전장: 양자광통신 (아군 보드 11×11 확장) */
    expand_player_board(augmentDef, eff, ctx) {
      const targetSize = eff.boardSize || 11;
      ctx.expandPlayerBoard(targetSize);
      ctx.addLog(
        `[전장 증강] ${augmentDef.name} 적용! 아군 보드가 ${targetSize}×${targetSize}로 확장되었습니다!`,
        'sunk'
      );
    },

    /* 전장: 환호 (영구 패시브 등록 안내) */
    passive_extra_turn_on_sunk(augmentDef, eff, ctx) {
      ctx.addLog(
        `[전장 증강] ${augmentDef.name} 활성화! 적 우주선을 파괴할 때마다 추가 공격 기회 +${eff.amount || 1}을 얻습니다.`,
        'sunk'
      );
    },

    /* 추가 우주선 / 추가 구조물 지급 (전투 중이면 즉시 배치 + 런 영구 등록) */
    grant_unit(augmentDef, eff, ctx) {
      const count = eff.count || 1;
      const deployedCount = ctx.grantBonusUnits(eff.templateId, count);
      if (eff.templateId === 'holy_grail_2x2') {
        ctx.addLog(
          `[아이템: 성배] 2×2 성배 획득! 게임 시작 전 원하는 위치에 배치하면 반대편 적 기체를 가져옵니다.`,
          'sunk'
        );
        if (ctx.isInBattle()) {
          triggerHolyGrailSteal(ctx);
        }
        return;
      }
      ctx.addLog(
        `[${augmentDef.category}] ${augmentDef.name} 획득! (${deployedCount}/${count}기 배치 완료)`,
        'sunk'
      );
    },

    /* 정보: SAR 레이더 해금 (즉시 1회 사용 가능 + 10턴 쿨타임) */
    unlock_sar_radar(augmentDef, eff, ctx) {
      ctx.unlockSarRadar(eff.cooldownTurns || 10);
      ctx.addLog(
        `[정보 증강] ${augmentDef.name} 가동! 하단 스킬 바에서 턴 소모 없이 3×3 우주선 척수를 탐지할 수 있습니다.`,
        'augment'
      );
    },

    /* 공격 / 아이템: 액티브 스킬 잔탄 충전 */
    skill_charge(augmentDef, eff, ctx) {
      const charges = eff.charges || 1;
      ctx.addSkillCharge(eff.skillId, charges);
      ctx.addLog(
        `[${augmentDef.category}] ${augmentDef.name} 획득! 하단 스킬/아이템 바에 ${charges}회 충전되었습니다.`,
        'augment'
      );
    },

    /* 전장: 고양이 AI 바이러스 (적 턴 10% 스킵) */
    passive_enemy_turn_skip(augmentDef, eff, ctx) {
      ctx.addLog(
        `[전장 증강] ${augmentDef.name} 감염 완료! 매 적 턴마다 ${Math.round((eff.chance || 0.10) * 100)}% 확률로 적 턴을 스킵합니다.`,
        'sunk'
      );
    },

    /* 아이템: 가시관 (아군 함선 파괴 시 적 랜덤 2칸 반격) */
    passive_thorns_on_ship_sunk(augmentDef, eff, ctx) {
      ctx.addLog(
        `[아이템: ${augmentDef.name}] 장착! 아군 우주선이 파괴될 때마다 적 랜덤 타일 ${eff.shots || 2}곳을 자동 반격합니다.`,
        'sunk'
      );
    },

    /* 아이템: 십자가 (적 명중 20% 확률 방어) */
    passive_block_hit(augmentDef, eff, ctx) {
      ctx.addLog(
        `[아이템: ${augmentDef.name}] 장착! 적이 공격을 성공했을 때 ${Math.round((eff.chance || 0.20) * 100)}% 확률로 공격을 막아줍니다.`,
        'sunk'
      );
    },

    /* 아이템: O-F 순간 추진기 (게임당 1회 우주선 피격 시 랜덤 이동 회피) */
    passive_of_thruster(augmentDef, eff, ctx) {
      ctx.addLog(
        `[아이템: ${augmentDef.name}] 장착! 게임 중 단 한 번, 아군 우주선 피격 시 랜덤 타일로 순간 이동해 회피합니다.`,
        'sunk'
      );
    },

    /* 전장: 해 (5턴마다 추가 공격 기회 +1) */
    passive_periodic_extra_turn(augmentDef, eff, ctx) {
      ctx.addLog(
        `[전장 증강: ${augmentDef.name}] 활성화! 매 ${eff.intervalTurns || 5}턴마다 추가 공격 기회 +${eff.amount || 1}을 얻습니다.`,
        'sunk'
      );
    },

    /* 전장: 달 (6턴마다 적 랜덤 타일 1개 공개) */
    passive_periodic_reveal(augmentDef, eff, ctx) {
      ctx.addLog(
        `[전장 증강: ${augmentDef.name}] 활성화! 매 ${eff.intervalTurns || 6}턴마다 적의 랜덤한 타일 ${eff.count || 1}개를 공개합니다.`,
        'sunk'
      );
    }
  };

  function applyAugmentEffect(augmentDef, ctx) {
    const eff = (augmentDef && augmentDef.effect) || {};
    const handler = augmentEffectHandlers[eff.type];
    if (typeof handler === 'function') {
      handler(augmentDef, eff, ctx);
      return;
    }
    ctx.addLog(`[증강] ${augmentDef.name} 적용`, 'augment');
  }

  /* ========================================================================
     5. 전투 시점별 패시브 / 유닛 / 아이템 훅
     ------------------------------------------------------------------------
     1) onBattleStart     : 전투 시작 시 SAR 레이더 초기 충전 등
     2) onAfterPlayerShot : 적 우주선 파괴 시 [환호] 추가 공격 기회 지급
     3) onEnemyAim        : [성경] 활성화 시 적 AI 조준 좌표에 1칸 오차 적용
     4) onPlayerUnitHit   : [에너지 벡터 해석기] 피격 시 적 랜덤 타일 1개 공개 /
                            [중성자 선형 가속기] 파괴 시 레이저 충전 해제
     5) onTurnEnd         : 매 턴 종료 시 생존 유닛 타이머(탐사선 5턴 · 타이탄 3턴 ·
                            중성자 가속기 3턴 · SAR 10턴 쿨타임) 갱신
     ======================================================================== */

  /* [아이템: 성배] 배치된 2×2 성배의 반대편 적 칸에 있던 적 우주선/구조물을 아군 랜덤 칸으로 소환 후 성배 제거 */
  function triggerHolyGrailSteal(ctx) {
    const grails = ctx.getPlayerUnitsByType('holy_grail');
    if (!grails || grails.length === 0) return;

    for (const grail of grails) {
      const grailCells = grail.cells.slice();
      const coordLabel = ctx.formatCoord(grail.row, grail.col);
      const enemyUnits = ctx.getEnemyUnitsAtCoords(grailCells);

      // 효과 발동 즉시 성배를 보드에서 제거 (사용 완료)
      ctx.consumeUnitFromBoard(grail.id);

      if (!enemyUnits || enemyUnits.length === 0) {
        ctx.addLog(
          `[아이템: 성배] ${coordLabel} (2×2) 반대편 적 보드에 적 기체가 없어 성배가 소멸했습니다.`,
          'system'
        );
        continue;
      }

      for (const enemyUnit of enemyUnits) {
        const placed = ctx.deployHijackedUnitToPlayer(enemyUnit);
        if (placed) {
          const kindLabel = placed.kind === 'structure' ? '구조물' : '우주선';
          ctx.addLog(
            `[아이템: 성배] ${coordLabel} 반대편에서 적 ${enemyUnit.shortName}(${enemyUnit.width}×${enemyUnit.height}) 포착! 아군 ${ctx.formatCoord(placed.row, placed.col)}에 ${kindLabel}(으)로 가져온 뒤 성배가 소멸했습니다!`,
            'sunk'
          );
        } else {
          ctx.addLog(
            `[아이템: 성배] 반대편에서 적 ${enemyUnit.shortName}을(를) 포착했으나 아군 보드 공간이 부족해 가져오지 못했습니다. (성배 소멸)`,
            'system'
          );
        }
      }
    }
  }

  /* 새 라운드(전구/매치) 시작 시 보유 중인 모든 스킬/아이템 증강 사용 횟수를 기본치로 초기화 */
  function resetSkillChargesForNewRound(ownedTowerAugments, ctx) {
    if (!Array.isArray(ownedTowerAugments)) return;

    for (const owned of ownedTowerAugments) {
      const def = owned.def;
      const stacks = owned.stacks || 1;
      if (!def || !def.effect) continue;

      const eff = def.effect;
      if (eff.type === 'skill_charge' && eff.skillId) {
        ctx.addSkillCharge(eff.skillId, (eff.charges || 1) * stacks);
      } else if (eff.type === 'unlock_sar_radar') {
        ctx.unlockSarRadar(eff.cooldownTurns || 10);
      }
    }
  }

  function onBattleStart(ownedTowerAugments, ctx) {
    const passives = computePassiveSummary(ownedTowerAugments);

    if (passives.hasSarRadar) {
      ctx.unlockSarRadar(passives.sarCooldownTurns);
    }

    // [아이템: 성배] 게임 시작 직후 배치된 성배 반대편 적 칸 확인
    triggerHolyGrailSteal(ctx);
  }

  /* [전장: 고양이 AI 바이러스] 적 턴 시작 시 10% 확률로 적 턴 스킵 */
  function shouldSkipEnemyTurn(ownedTowerAugments, ctx) {
    const passives = computePassiveSummary(ownedTowerAugments);
    if (passives.enemyTurnSkipChance <= 0) return false;

    if (Math.random() < passives.enemyTurnSkipChance) {
      ctx.addLog(
        `[고양이 AI 바이러스] 야옹! 바이러스가 적 시스템을 교란해 적의 이번 턴을 스킵했습니다! (${Math.round(passives.enemyTurnSkipChance * 100)}% 확률)`,
        'augment'
      );
      return true;
    }
    return false;
  }

  /* [아이템: 십자가 · O-F 순간 추진기] 적 공격이 아군 유닛에 명중하기 직전 방어/회피 판정 */
  function onBeforePlayerHit(ownedTowerAugments, shot, targetUnit, ctx) {
    if (!targetUnit) {
      return { blocked: false, reason: null, markAsMiss: false };
    }

    const passives = computePassiveSummary(ownedTowerAugments);
    const coordText = ctx.formatCoord(shot.row, shot.col);

    // 1) [십자가] 20% 확률로 적의 명중 공격을 막음 (우선 판정해 1회성 추진기 보존)
    if (passives.crossBlockChance > 0 && Math.random() < passives.crossBlockChance) {
      ctx.triggerPlayerShieldFlash(shot.row, shot.col);
      ctx.addLog(
        `[아이템: 십자가] 신성한 가호 발동! ${coordText} 아군 ${targetUnit.shortName} 피격을 막아냈습니다! (${Math.round(passives.crossBlockChance * 100)}% 확률)`,
        'augment'
      );
      return { blocked: true, reason: 'cross', markAsMiss: false };
    }

    // 2) [O-F 순간 추진기] 게임당 단 1회, 아군 우주선 피격 시 랜덤 타일로 이동하여 회피
    if (
      passives.hasOfThruster &&
      !ctx.isOfThrusterUsed() &&
      targetUnit.kind !== 'structure' &&
      !targetUnit.immovable
    ) {
      ctx.markOfThrusterUsed();
      const moved = ctx.relocatePlayerShipRandomly(targetUnit, shot);
      ctx.triggerPlayerShieldFlash(shot.row, shot.col);

      if (moved) {
        ctx.addLog(
          `[O-F 순간 추진기] 긴급 워프 회피 발동! ${targetUnit.shortName}이(가) ${coordText} 피격을 회피해 ${ctx.formatCoord(moved.row, moved.col)}로 순간 이동했습니다! (1회 소모)`,
          'sunk'
        );
        return { blocked: true, reason: 'of_thruster', markAsMiss: true };
      }

      ctx.addLog(
        `[O-F 순간 추진기] 긴급 회피 발동! 이동 공간이 부족해 제자리 회피로 ${coordText} 공격을 무효화했습니다! (1회 소모)`,
        'sunk'
      );
      return { blocked: true, reason: 'of_thruster', markAsMiss: false };
    }

    return { blocked: false, reason: null, markAsMiss: false };
  }

  function onAfterPlayerShot(ownedTowerAugments, shotResult, ctx) {
    const passives = computePassiveSummary(ownedTowerAugments);
    const sunkShips = (shotResult && shotResult.sunkEnemyShipsCount) || 0;

    // [전장: 환호] 적의 우주선을 파괴할 때마다 추가 공격 기회 +1
    if (sunkShips > 0 && passives.extraTurnOnSunk > 0 && !ctx.isEnemyFleetDefeated()) {
      const bonusTurns = sunkShips * passives.extraTurnOnSunk;
      ctx.addExtraPlayerTurns(bonusTurns);
      ctx.addLog(
        `[전장: 환호] 적 우주선 ${sunkShips}척 격파! 추가 공격 기회 +${bonusTurns} 획득!`,
        'augment'
      );
    }
  }

  /* [아이템: 성경] 적이 선택한 칸에서 1칸 오차 발생 */
  function onEnemyAim(shot, ctx) {
    if (!ctx.isBibleArmed() || ctx.getSkillCharges('bible') <= 0) {
      return shot;
    }

    ctx.consumeSkillCharge('bible');
    ctx.setBibleArmed(false);

    const cardinal = [
      { row: shot.row - 1, col: shot.col },
      { row: shot.row + 1, col: shot.col },
      { row: shot.row, col: shot.col - 1 },
      { row: shot.row, col: shot.col + 1 }
    ].filter((pt) => ctx.isPlayerCellUnshot(pt.row, pt.col));

    let candidates = cardinal;

    if (candidates.length === 0) {
      candidates = [
        { row: shot.row - 1, col: shot.col - 1 },
        { row: shot.row - 1, col: shot.col + 1 },
        { row: shot.row + 1, col: shot.col - 1 },
        { row: shot.row + 1, col: shot.col + 1 }
      ].filter((pt) => ctx.isPlayerCellUnshot(pt.row, pt.col));
    }

    if (candidates.length === 0) {
      ctx.addLog(
        `[아이템: 성경] 적의 식수를 포도주로 바꿨지만 주변 미피격 칸이 없어 ${ctx.formatCoord(shot.row, shot.col)}에 그대로 착탄했습니다.`,
        'augment'
      );
      return shot;
    }

    const deviated = candidates[Math.floor(Math.random() * candidates.length)];
    ctx.addLog(
      `[아이템: 성경] 적의 식수가 포도주로 변했습니다! 적 조준(${ctx.formatCoord(shot.row, shot.col)})이 1칸 빗나가 ${ctx.formatCoord(deviated.row, deviated.col)}에 착탄! (남은 성경: ${ctx.getSkillCharges('bible')}회)`,
      'augment'
    );
    return deviated;
  }

  /* 아군 유닛(구조물/우주선)이 적 공격에 피격되었을 때 */
  function onPlayerUnitHit(hitUnit, outcome, ownedTowerAugments, ctx) {
    let sunkEnemyShipsCount = 0;
    if (!hitUnit) return { sunkEnemyShipsCount };

    const passives = computePassiveSummary(ownedTowerAugments);

    // [에너지 벡터 해석기] 피격 시 적의 랜덤한 타일 1개를 공개
    if (hitUnit.unitType === 'energy_vector') {
      const revealed = ctx.revealRandomEnemyTile();
      if (revealed) {
        const detail = revealed.hasUnit ? '적 기체 포착!' : '빈 우주 공간 확인';
        ctx.addLog(
          `[에너지 벡터 해석기] 역추적 발동! 적 좌표 ${ctx.formatCoord(revealed.row, revealed.col)} 공개 (${detail})`,
          'augment'
        );
      }
    }

    // [중성자 선형 가속기] 파괴 시 중성자 레이저 발사 불가 처리
    if (hitUnit.unitType === 'neutron_accel' && outcome === 'sunk') {
      ctx.clearNeutronLaserCharge();
      ctx.addLog(
        '[중성자 선형 가속기] 구조물이 파괴되어 중성자 레이저가 비활성화되었습니다!',
        'hit'
      );
    }

    // [타키온 충전기] 모든 타키온 충전기가 파괴되면 타키온 랜스 발사 가능!
    if (hitUnit.unitType === 'tachyon_charger' && outcome === 'sunk') {
      if (!ctx.hasAlivePlayerUnitType('tachyon_charger') && !ctx.isTachyonLanceUnlocked()) {
        ctx.unlockTachyonLance();
        ctx.addLog(
          '[타키온 충전기] 모든 타키온 충전기가 파괴되었습니다! 임계 에너지 개방 → 하단 스킬 바에서 [타키온 랜스](적 랜덤 20칸 타격) 발사 가능!',
          'sunk'
        );
      }
    }

    // [아이템: 가시관] 아군 우주선이 한 척 파괴될 때마다 적의 랜덤한 타일 2개 공격
    if (
      outcome === 'sunk' &&
      hitUnit.kind !== 'structure' &&
      passives.thornsShotsOnSunk > 0 &&
      !ctx.isEnemyFleetDefeated()
    ) {
      const targets = ctx.pickRandomUnshotEnemyCells(passives.thornsShotsOnSunk);
      if (targets.length > 0) {
        const coords = targets.map((pt) => ctx.formatCoord(pt.row, pt.col)).join(', ');
        ctx.addLog(
          `[아이템: 가시관] 아군 ${hitUnit.shortName} 격침 반격! 적 랜덤 ${targets.length}칸(${coords})에 보복 포격!`,
          'augment'
        );
        for (const pt of targets) {
          const res = ctx.firePlayerShot(pt.row, pt.col);
          if (res && res.outcome === 'sunk' && res.unit && res.unit.kind !== 'structure') {
            sunkEnemyShipsCount += 1;
          }
        }
      }
    }

    return { sunkEnemyShipsCount };
  }

  /* 매 턴(나 1회 + 적 1회) 종료 시 생존 유닛/쿨타임 타이머 처리 */
  function onTurnEnd(ownedTowerAugments, ctx) {
    const passives = computePassiveSummary(ownedTowerAugments);

    // 1) [탐사선 건조] 3×3 탐사선 생존 중 5턴마다 랜덤 적 타일 1개 공개
    if (ctx.hasAlivePlayerUnitType('probe')) {
      const turns = ctx.incrementTimer('probe');
      if (turns % passives.probeIntervalTurns === 0) {
        const revealed = ctx.revealRandomEnemyTile();
        if (revealed) {
          const detail = revealed.hasUnit ? '적 기체 포착!' : '빈 우주 공간 확인';
          ctx.addLog(
            `[심우주 탐사선] 5턴 정기 스캔 → 적 좌표 ${ctx.formatCoord(revealed.row, revealed.col)} 공개 (${detail})`,
            'augment'
          );
        }
      }
    }

    // 2) [타이탄 건조] 5×2 타이탄 생존 중 3턴마다 추가 공격 기회 +1
    if (ctx.hasAlivePlayerUnitType('titan')) {
      const turns = ctx.incrementTimer('titan');
      if (turns % passives.titanIntervalTurns === 0) {
        ctx.addExtraPlayerTurns(1);
        ctx.addLog(
          '[타이탄 기함] 3턴 화력 집중 완료! 추가 공격 기회 +1 획득!',
          'augment'
        );
      }
    }

    // 3) [중성자 선형 가속기] 6×2 구조물 3턴 이상 생존 시 중성자 레이저 충전
    if (ctx.hasAlivePlayerUnitType('neutron_accel')) {
      if (ctx.getSkillCharges('neutron_laser') <= 0) {
        const turns = ctx.incrementTimer('neutron');
        if (turns >= passives.neutronChargeTurns) {
          ctx.setSkillCharges('neutron_laser', 1);
          ctx.addLog(
            '[중성자 선형 가속기] 3턴 생존 충전 완료! 하단 스킬 바에서 [중성자 레이저]를 발사할 수 있습니다!',
            'sunk'
          );
        }
      }
    } else {
      ctx.clearNeutronLaserCharge();
    }

    // 4) [SAR 레이더] 10턴 쿨타임 갱신
    if (passives.hasSarRadar && ctx.getSkillCharges('sar_radar') <= 0) {
      const remaining = ctx.tickSarCooldown();
      if (remaining === 0) {
        ctx.setSkillCharges('sar_radar', 1);
        ctx.addLog(
          '[SAR 레이더] 10턴 재충전 완료! 3×3 우주선 척수 스캔이 다시 가능합니다.',
          'augment'
        );
      }
    }

    // 5) [해] 5턴마다 공격 기회 +1
    if (passives.hasSun) {
      const turns = ctx.incrementTimer('sun');
      if (turns % passives.sunIntervalTurns === 0) {
        ctx.addExtraPlayerTurns(passives.sunExtraTurns);
        ctx.addLog(
          `[전장: 해] ${passives.sunIntervalTurns}턴 주기 태양 충전 완료! 추가 공격 기회 +${passives.sunExtraTurns} 획득!`,
          'augment'
        );
      }
    }

    // 6) [달] 6턴마다 적의 랜덤한 타일 1개 공개
    if (passives.hasMoon) {
      const turns = ctx.incrementTimer('moon');
      if (turns % passives.moonIntervalTurns === 0) {
        for (let i = 0; i < passives.moonRevealCount; i++) {
          const revealed = ctx.revealRandomEnemyTile();
          if (revealed) {
            const detail = revealed.hasUnit ? '적 기체 포착!' : '빈 우주 공간 확인';
            ctx.addLog(
              `[전장: 달] ${passives.moonIntervalTurns}턴 주기 월광 정찰 → 적 좌표 ${ctx.formatCoord(revealed.row, revealed.col)} 공개 (${detail})`,
              'augment'
            );
          }
        }
      }
    }
  }

  global.AugmentEngine = {
    getEnabledPool,
    rollDraftChoices,
    computePassiveSummary,
    getSkillTargetCells,
    getSkillDefinition,

    skillHandlers,
    augmentEffectHandlers,
    executeSkill,
    executeInstantSkill,
    applyAugmentEffect,
    resetSkillChargesForNewRound,
    onBattleStart,
    shouldSkipEnemyTurn,
    onBeforePlayerHit,
    onAfterPlayerShot,
    onEnemyAim,
    onPlayerUnitHit,
    onTurnEnd
  };
})(window);
