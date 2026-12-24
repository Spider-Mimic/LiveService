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

  function getEnabledPool(poolType) {
    const cfg = getConfig();
    const rawList = poolType === 'tower' ? cfg.towerAugments : cfg.roundAugments;
    return (rawList || []).filter((item) => item && item.enabled !== false);
  }

  /*
   * 증강 드래프트(3지선다) 추첨
   * - maxStacks 가 정의된 영구 증강은 round / tower 어느 풀에서든 최대 중첩 도달 시 제외
   */
  function rollDraftChoices(poolType, ownedTowerAugments, countOverride) {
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
      neutronChargeTurns: 3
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
        case 'grant_unit':
          if (eff.templateId === 'probe_3x3' && eff.intervalTurns) {
            summary.probeIntervalTurns = eff.intervalTurns;
          } else if (eff.templateId === 'titan_5x2' && eff.intervalTurns) {
            summary.titanIntervalTurns = eff.intervalTurns;
          } else if (eff.templateId === 'neutron_accel_6x2' && eff.chargeTurns) {
            summary.neutronChargeTurns = eff.chargeTurns;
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

    /* 공격 / 아이템: 액티브 스킬 잔탄 충전 (방열판·군집 미사일·하이재킹·성경) */
    skill_charge(augmentDef, eff, ctx) {
      const charges = eff.charges || 1;
      ctx.addSkillCharge(eff.skillId, charges);
      ctx.addLog(
        `[${augmentDef.category}] ${augmentDef.name} 획득! 하단 스킬/아이템 바에 ${charges}회 충전되었습니다.`,
        'augment'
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

  function onBattleStart(ownedTowerAugments, ctx) {
    const passives = computePassiveSummary(ownedTowerAugments);

    if (passives.hasSarRadar) {
      ctx.unlockSarRadar(passives.sarCooldownTurns);
    }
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
  function onPlayerUnitHit(hitUnit, outcome, ctx) {
    if (!hitUnit) return;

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
    onBattleStart,
    onAfterPlayerShot,
    onEnemyAim,
    onPlayerUnitHit,
    onTurnEnd
  };
})(window);
