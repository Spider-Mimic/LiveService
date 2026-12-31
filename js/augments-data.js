/* ==========================================================================
   SPACE BATTLE TOWER - 핵심 증강(21종) & 액티브 스킬/아이템 카탈로그
   --------------------------------------------------------------------------
   카테고리:
   - 전장       : 양자광통신, 환호, 고양이 AI 바이러스
   - 추가 우주선 : 추가 증원, 탐사선 건조, 타이탄 건조
   - 추가 구조물 : 에너지 벡터 해석기, 중성자 선형 가속기, 타키온 충전기 (이동 불가 / 구조물만 남으면 패배)
   - 정보       : SAR 레이더, 감마선 레이더, 광스펙트럼 분석기
   - 공격       : 소모형 방열판, 군집 미사일, 하이재킹 신호
   - 아이템     : 성경, 중력 조작장치, 성배, 가시관, 십자가, O-F 순간 추진기
   ========================================================================== */

(function (global) {
  'use strict';

  const ICONS = global.ASSETS_CONFIG.augmentIcons;

  const CORE_AUGMENTS = {
    /* ==================== 전장 ==================== */
    quantum_comm: {
      id: 'aug_quantum_comm',
      enabled: true,
      category: '전장',
      rarity: 'epic',
      maxStacks: 1,
      persistent: true,
      name: '양자광통신',
      icon: ICONS.battlefield,
      description: '통신 범위를 늘려 교전 범위를 늘립니다. 자신의 타일이 11×11로 증가합니다.',
      effect: {
        type: 'expand_player_board',
        boardSize: 11
      }
    },

    cheer: {
      id: 'aug_cheer',
      enabled: true,
      category: '전장',
      rarity: 'epic',
      maxStacks: 1,
      persistent: true,
      name: '환호',
      icon: ICONS.battlefield,
      description: '적의 우주선을 파괴할 시 추가 공격 기회를 +1 얻습니다.',
      effect: {
        type: 'passive_extra_turn_on_sunk',
        amount: 1
      }
    },

    cat_ai_virus: {
      id: 'aug_cat_ai_virus',
      enabled: true,
      category: '전장',
      rarity: 'rare',
      maxStacks: 1,
      persistent: true,
      name: '고양이 AI 바이러스',
      icon: ICONS.battlefield,
      description: '적의 턴을 10% 확률로 스킵합니다.',
      effect: {
        type: 'passive_enemy_turn_skip',
        chance: 0.10
      }
    },

    /* ==================== 추가 우주선 ==================== */
    reinforcement: {
      id: 'aug_reinforcement',
      enabled: true,
      category: '추가 우주선',
      rarity: 'common',
      maxStacks: 3,
      persistent: true,
      name: '추가 증원',
      icon: ICONS.ship,
      description: '2×1 증원 구축함을 1척 추가로 받습니다.',
      effect: {
        type: 'grant_unit',
        templateId: 'reinforcement_2x1',
        count: 1
      }
    },

    probe_ship: {
      id: 'aug_probe_ship',
      enabled: true,
      category: '추가 우주선',
      rarity: 'rare',
      maxStacks: 1,
      persistent: true,
      name: '탐사선 건조',
      icon: ICONS.ship,
      description: '3×3 탐사선을 1척 받습니다. 생존해 있는 동안 5턴마다 랜덤한 적 타일 1개를 공개합니다.',
      effect: {
        type: 'grant_unit',
        templateId: 'probe_3x3',
        count: 1,
        intervalTurns: 5
      }
    },

    titan_ship: {
      id: 'aug_titan_ship',
      enabled: true,
      category: '추가 우주선',
      rarity: 'epic',
      maxStacks: 1,
      persistent: true,
      name: '타이탄 건조',
      icon: ICONS.ship,
      description: '5×2 타이탄급 기함을 1척 받습니다. 생존해 있는 동안 3턴마다 추가 공격 기회를 +1 얻습니다.',
      effect: {
        type: 'grant_unit',
        templateId: 'titan_5x2',
        count: 1,
        intervalTurns: 3
      }
    },

    /* ==================== 추가 구조물 ==================== */
    energy_vector: {
      id: 'aug_energy_vector',
      enabled: true,
      category: '추가 구조물',
      rarity: 'rare',
      maxStacks: 2,
      persistent: true,
      name: '에너지 벡터 해석기',
      icon: ICONS.structure,
      description: '이동 불가 1×1 에너지 벡터 해석기 5개를 받습니다. 피격 시 적의 랜덤한 타일 1개를 공개합니다.',
      effect: {
        type: 'grant_unit',
        templateId: 'energy_vector_1x1',
        count: 5
      }
    },

    neutron_accel: {
      id: 'aug_neutron_accel',
      enabled: true,
      category: '추가 구조물',
      rarity: 'epic',
      maxStacks: 1,
      persistent: true,
      name: '중성자 선형 가속기',
      icon: ICONS.structure,
      description: '이동 불가 6×2 구조물 1개를 받습니다. 전투 시작 후 3턴 이상 생존 시 상대 1줄 전체를 공격하는 [중성자 레이저]를 발사할 수 있습니다.',
      effect: {
        type: 'grant_unit',
        templateId: 'neutron_accel_6x2',
        count: 1,
        chargeTurns: 3
      }
    },

    tachyon_charger: {
      id: 'aug_tachyon_charger',
      enabled: true,
      category: '추가 구조물',
      rarity: 'epic',
      maxStacks: 1,
      persistent: true,
      name: '타키온 충전기',
      icon: ICONS.structure,
      description: '이동 불가 2×2 타키온 충전기 구조물을 3개 받습니다. 모든 타키온 충전기가 파괴되면 적의 랜덤한 20칸을 공격하는 [타키온 랜스]를 발사할 수 있습니다.',
      effect: {
        type: 'grant_unit',
        templateId: 'tachyon_charger_2x2',
        count: 3
      }
    },

    /* ==================== 정보 ==================== */
    sar_radar: {
      id: 'aug_sar_radar',
      enabled: true,
      category: '정보',
      rarity: 'rare',
      maxStacks: 1,
      persistent: true,
      name: 'SAR 레이더',
      icon: ICONS.intel,
      description: '턴 소모 없음 · 10턴마다 1회. 3×3 범위를 스캔해 내부 생존 우주선 척수만 알려줍니다. (위치 비공개)',
      effect: {
        type: 'unlock_sar_radar',
        cooldownTurns: 10
      }
    },

    gamma_radar: {
      id: 'aug_gamma_radar',
      enabled: true,
      category: '정보',
      rarity: 'common',
      name: '감마선 레이더',
      icon: ICONS.intel,
      description: '턴 소모 없음 · 일회용. 원하는 수직 방향(세로 한 줄)에 레이더를 사용해 내부에 우주선이 몇 척 있는지 알려줍니다.',
      effect: {
        type: 'skill_charge',
        skillId: 'gamma_radar',
        charges: 1
      }
    },

    optical_spectrum: {
      id: 'aug_optical_spectrum',
      enabled: true,
      category: '정보',
      rarity: 'common',
      name: '광스펙트럼 분석기',
      icon: ICONS.intel,
      description: '턴 소모 없음 · 일회용. 적의 랜덤한 3개의 타일을 공개합니다.',
      effect: {
        type: 'skill_charge',
        skillId: 'optical_spectrum',
        charges: 1
      }
    },

    /* ==================== 공격 ==================== */
    heatsink: {
      id: 'aug_heatsink',
      enabled: true,
      category: '공격',
      rarity: 'common',
      name: '소모형 방열판',
      icon: ICONS.attack,
      description: '총 3번 사용 가능. 사용 시 즉시 추가 공격 기회 +1을 얻습니다. (턴 소모 없음)',
      effect: {
        type: 'skill_charge',
        skillId: 'heatsink',
        charges: 3
      }
    },

    cluster_missile: {
      id: 'aug_cluster_missile',
      enabled: true,
      category: '공격',
      rarity: 'rare',
      name: '군집 미사일',
      icon: ICONS.attack,
      description: '턴 소모 없음 · 일회용. 사용 시 적의 랜덤한 미공격 타일 5개를 즉시 타격합니다.',
      effect: {
        type: 'skill_charge',
        skillId: 'cluster_missile',
        charges: 1
      }
    },

    hijack_signal: {
      id: 'aug_hijack_signal',
      enabled: true,
      category: '공격',
      rarity: 'epic',
      name: '하이재킹 신호',
      icon: ICONS.attack,
      description: '총 3번 사용 가능 · 공격 강화. 공격 성공 시 맞춘 적 우주 전함/구조물을 아군 랜덤 타일에 배치합니다.',
      effect: {
        type: 'skill_charge',
        skillId: 'hijack_signal',
        charges: 3
      }
    },

    /* ==================== 아이템 ==================== */
    bible: {
      id: 'aug_bible',
      enabled: true,
      category: '아이템',
      rarity: 'rare',
      name: '성경',
      icon: ICONS.item,
      description: '8번 사용 가능. 적의 식수를 포도주로 바꿔 다음 적 공격이 선택한 칸에서 1칸 오차를 일으킵니다.',
      effect: {
        type: 'skill_charge',
        skillId: 'bible',
        charges: 8
      }
    },

    gravity_manipulator: {
      id: 'aug_gravity_manipulator',
      enabled: true,
      category: '아이템',
      rarity: 'rare',
      name: '중력 조작장치',
      icon: ICONS.item,
      description: '총 5번 사용 가능. 사용한 후 다음 턴의 적의 남은 타이머를 10초로 고정합니다.',
      effect: {
        type: 'skill_charge',
        skillId: 'gravity_manipulator',
        charges: 5
      }
    },

    holy_grail: {
      id: 'aug_holy_grail',
      enabled: true,
      category: '아이템',
      rarity: 'epic',
      maxStacks: 1,
      persistent: true,
      name: '성배',
      icon: ICONS.item,
      description: '게임 시작 전 2×2 크기의 성배를 배치할 수 있습니다. 게임 시작 후 성배 반대편 칸에 적의 구조물이나 배가 있었다면 자신의 랜덤한 칸에 가져옵니다.',
      effect: {
        type: 'grant_unit',
        templateId: 'holy_grail_2x2',
        count: 1
      }
    },

    crown_of_thorns: {
      id: 'aug_crown_of_thorns',
      enabled: true,
      category: '아이템',
      rarity: 'rare',
      maxStacks: 2,
      persistent: true,
      name: '가시관',
      icon: ICONS.item,
      description: '아군 우주선이 한 척 파괴될 때마다 적의 랜덤한 타일을 2개 공격합니다.',
      effect: {
        type: 'passive_thorns_on_ship_sunk',
        shots: 2
      }
    },

    holy_cross: {
      id: 'aug_holy_cross',
      enabled: true,
      category: '아이템',
      rarity: 'epic',
      maxStacks: 2,
      persistent: true,
      name: '십자가',
      icon: ICONS.item,
      description: '적이 공격을 성공했을 때 20% 확률로 그 공격을 막아줍니다.',
      effect: {
        type: 'passive_block_hit',
        chance: 0.20
      }
    },

    of_thruster: {
      id: 'aug_of_thruster',
      enabled: true,
      category: '아이템',
      rarity: 'epic',
      maxStacks: 1,
      persistent: true,
      name: 'O-F 순간 추진기',
      icon: ICONS.item,
      description: '게임 동안 단 한 번, 적이 내 우주선을 맞췄을 때 우주선이 랜덤한 타일로 이동하여 회피합니다.',
      effect: {
        type: 'passive_of_thruster',
        uses: 1
      }
    }
  };

  global.AUGMENTS_CONFIG = {
    /* 나와 적이 각각 5번씩 공격(교전)하면 라운드 증강 선택 */
    exchangesPerRound: 5,

    /* 증강 선택 시 보여줄 카드 개수 */
    draftChoiceCount: 3,

    /* 방열판(3회)·하이재킹(3회)·성경(8회) 등 소모형 잔탄을 다음 섹터로 이월 */
    keepRoundChargesAcrossFloors: true,

    /* ----------------------------------------------------------------------
       액티브 스킬 / 아이템 정의 목록
       - instantActivate: true면 스킬 바 클릭 즉시 발동 (보드 타겟 불필요)
       - consumesTurn   : false면 사용 후에도 플레이어 턴 유지
       ---------------------------------------------------------------------- */
    skills: {
      neutron_laser: {
        id: 'neutron_laser',
        name: '중성자 레이저 (줄 전체)',
        shortName: '중성자 레이저',
        icon: ICONS.structure,
        consumesTurn: true,
        instantActivate: false,
        description: '중성자 선형 가속기 3턴 생존 시 충전! 적 보드 가로(또는 R키로 세로) 한 줄 전체를 공격합니다.'
      },
      sar_radar: {
        id: 'sar_radar',
        name: 'SAR 레이더 (3×3 척수 탐지)',
        shortName: 'SAR 레이더',
        icon: ICONS.intel,
        consumesTurn: false,
        instantActivate: false,
        description: '턴 소모 없음 · 10턴 쿨타임. 3×3 범위 내 생존 적 우주선의 척수만 알려줍니다. (위치 비공개)'
      },
      heatsink: {
        id: 'heatsink',
        name: '소모형 방열판 (추가 공격)',
        shortName: '방열판',
        icon: ICONS.attack,
        consumesTurn: false,
        instantActivate: true,
        description: '즉시 발동(턴 소모 없음). 이번 턴에 한 번 더 공격할 수 있습니다.'
      },
      cluster_missile: {
        id: 'cluster_missile',
        name: '군집 미사일 (랜덤 5타격)',
        shortName: '군집 미사일',
        icon: ICONS.attack,
        consumesTurn: false,
        instantActivate: true,
        description: '즉시 발동(턴 소모 없음 · 일회용). 적의 랜덤한 미공격 타일 5곳을 즉시 타격합니다.'
      },
      hijack_signal: {
        id: 'hijack_signal',
        name: '하이재킹 신호 (공격 강화)',
        shortName: '하이재킹',
        icon: ICONS.attack,
        consumesTurn: true,
        instantActivate: false,
        description: '다음 포격을 강화합니다. 공격 성공 시 적 우주선/구조물을 아군 랜덤 타일에 복제 배치합니다.'
      },
      bible: {
        id: 'bible',
        name: '성경 (적 조준 1칸 오차)',
        shortName: '성경',
        icon: ICONS.item,
        consumesTurn: false,
        instantActivate: true,
        description: '즉시 활성화(턴 소모 없음). 적의 다음 공격이 선택한 칸에서 1칸 오차를 일으킵니다.'
      },
      gravity_manipulator: {
        id: 'gravity_manipulator',
        name: '중력 조작장치 (적 턴 10초 고정)',
        shortName: '중력 조작',
        icon: ICONS.item,
        consumesTurn: false,
        instantActivate: true,
        description: '턴 소모 없음 · 총 5회. 다음 턴의 적 제한시간 타이머를 10초로 고정합니다.'
      },
      gamma_radar: {
        id: 'gamma_radar',
        name: '감마선 레이더 (수직 1줄 척수 탐지)',
        shortName: '감마선 레이더',
        icon: ICONS.intel,
        consumesTurn: false,
        instantActivate: false,
        description: '턴 소모 없음 · 일회용. 원하는 수직(세로) 한 줄에 존재하는 생존 적 우주선 척수를 알려줍니다.'
      },
      optical_spectrum: {
        id: 'optical_spectrum',
        name: '광스펙트럼 분석기 (랜덤 3칸 공개)',
        shortName: '광스펙트럼',
        icon: ICONS.intel,
        consumesTurn: false,
        instantActivate: true,
        description: '턴 소모 없음 · 일회용. 적의 랜덤한 3개 타일을 즉시 공개합니다.'
      },
      tachyon_lance: {
        id: 'tachyon_lance',
        name: '타키온 랜스 (랜덤 20칸 타격)',
        shortName: '타키온 랜스',
        icon: ICONS.attack,
        consumesTurn: true,
        instantActivate: true,
        description: '모든 타키온 충전기 파괴 시 개방! 적의 랜덤한 20칸을 일제 타격합니다.'
      }
    },

    /* [A] 라운드 증강 풀 (5교전마다 3지선다) — 핵심 증강 21종 전체 출현 (최대 중첩 도달 시 자동 제외) */
    roundAugments: [
      CORE_AUGMENTS.quantum_comm,
      CORE_AUGMENTS.cheer,
      CORE_AUGMENTS.cat_ai_virus,
      CORE_AUGMENTS.reinforcement,
      CORE_AUGMENTS.probe_ship,
      CORE_AUGMENTS.titan_ship,
      CORE_AUGMENTS.energy_vector,
      CORE_AUGMENTS.neutron_accel,
      CORE_AUGMENTS.tachyon_charger,
      CORE_AUGMENTS.sar_radar,
      CORE_AUGMENTS.gamma_radar,
      CORE_AUGMENTS.optical_spectrum,
      CORE_AUGMENTS.heatsink,
      CORE_AUGMENTS.cluster_missile,
      CORE_AUGMENTS.hijack_signal,
      CORE_AUGMENTS.bible,
      CORE_AUGMENTS.gravity_manipulator,
      CORE_AUGMENTS.holy_grail,
      CORE_AUGMENTS.crown_of_thorns,
      CORE_AUGMENTS.holy_cross,
      CORE_AUGMENTS.of_thruster
    ],

    /* [B] 섹터(탑) 클리어 영구 증강 풀 — 영구/전장/우주선/구조물/아이템 위주 */
    towerAugments: [
      CORE_AUGMENTS.quantum_comm,
      CORE_AUGMENTS.cheer,
      CORE_AUGMENTS.cat_ai_virus,
      CORE_AUGMENTS.reinforcement,
      CORE_AUGMENTS.probe_ship,
      CORE_AUGMENTS.titan_ship,
      CORE_AUGMENTS.energy_vector,
      CORE_AUGMENTS.neutron_accel,
      CORE_AUGMENTS.tachyon_charger,
      CORE_AUGMENTS.sar_radar,
      CORE_AUGMENTS.holy_grail,
      CORE_AUGMENTS.crown_of_thorns,
      CORE_AUGMENTS.holy_cross,
      CORE_AUGMENTS.of_thruster
    ]
  };
})(window);
