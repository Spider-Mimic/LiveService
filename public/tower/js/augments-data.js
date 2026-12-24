/* ==========================================================================
   BATTLESHIP - 증강(Augment) 데이터 카탈로그 (수정/추가/삭제 전용 파일)
   --------------------------------------------------------------------------
   [증강 편집 가이드]
   1) 증강 삭제하기:
      해당 항목 블록을 지우거나, enabled: false 로 바꾸면 게임에서 즉시 제외됩니다.
   2) 수치 수정하기:
      effect 안의 숫자(charges, amount, count, chance 등)만 바꾸면 즉시 반영됩니다.
   3) 새 증강 추가하기:
      roundAugments(라운드 증강) 또는 towerAugments(적 처치/층 클리어 영구 증강)
      배열에 같은 형식으로 객체를 추가하세요.
   4) 아이콘 바꾸기:
      icon 경로에 원하는 assets/*.png 또는 *.jpg 파일 경로를 지정하면 됩니다.
   ========================================================================== */

window.AUGMENTS_CONFIG = {
  /* 나와 적이 각각 몇 번씩 공격(교전)하면 라운드 증강을 1개 선택할지 설정 */
  exchangesPerRound: 5,

  /* 증강 선택 모달에 표시할 선택지 수 */
  draftChoiceCount: 3,

  /*
   * 라운드 증강으로 얻은 전술 스킬/방어막을 다음 층까지 유지할지 여부
   * - false (기본): 라운드 증강은 이번 층 전투 전용, 층 클리어 증강은 탑 전체 영구 유지
   * - true        : 라운드 증강으로 얻은 스킬 잔탄도 다음 층으로 이월
   */
  keepRoundChargesAcrossFloors: false,

  /* ------------------------------------------------------------------------
     전술 스킬(액티브 특수탄) 정의 목록
     ------------------------------------------------------------------------ */
  skills: {
    line_h: {
      id: 'line_h',
      name: '가로 3칸 일제사격',
      shortName: '가로 3칸',
      icon: 'assets/aug_strike.png',
      consumesTurn: true,
      description: '선택한 칸과 좌우 인접 3칸을 동시에 포격합니다.'
    },
    line_v: {
      id: 'line_v',
      name: '세로 3칸 일제사격',
      shortName: '세로 3칸',
      icon: 'assets/aug_strike.png',
      consumesTurn: true,
      description: '선택한 칸과 상하 인접 3칸을 동시에 포격합니다.'
    },
    cross: {
      id: 'cross',
      name: '십자 5칸 폭격',
      shortName: '십자 5칸',
      icon: 'assets/aug_strike.png',
      consumesTurn: true,
      description: '선택한 중심과 상하좌우 총 5칸을 동시 타격합니다.'
    },
    sonar_3x3: {
      id: 'sonar_3x3',
      name: '3×3 소나 탐지',
      shortName: '소나 탐지',
      icon: 'assets/aug_radar.png',
      consumesTurn: false,
      description: '3×3 구역의 적 함선 좌표를 탐지합니다. (공격 턴 소모 없음)'
    }
  },

  /* ========================================================================
     [A] 라운드 증강 목록 (전투 중 나와 적이 5번씩 선택할 때마다 1개 획득)
     ======================================================================== */
  roundAugments: [
    {
      id: 'round_line_h',
      enabled: true,
      category: '화력',
      rarity: 'common',
      name: '가로 일제사격 보급',
      icon: 'assets/aug_strike.png',
      description: '이번 전투에서 사용할 수 있는 [가로 3칸 일제사격] 1회를 충전합니다.',
      effect: {
        type: 'skill_charge',
        skillId: 'line_h',
        charges: 1
      }
    },
    {
      id: 'round_line_v',
      enabled: true,
      category: '화력',
      rarity: 'common',
      name: '세로 일제사격 보급',
      icon: 'assets/aug_strike.png',
      description: '이번 전투에서 사용할 수 있는 [세로 3칸 일제사격] 1회를 충전합니다.',
      effect: {
        type: 'skill_charge',
        skillId: 'line_v',
        charges: 1
      }
    },
    {
      id: 'round_cross_strike',
      enabled: true,
      category: '화력',
      rarity: 'rare',
      name: '십자 포화 지원',
      icon: 'assets/aug_strike.png',
      description: '중심과 상하좌우 5칸을 동시 타격하는 [십자 5칸 폭격] 1회를 충전합니다.',
      effect: {
        type: 'skill_charge',
        skillId: 'cross',
        charges: 1
      }
    },
    {
      id: 'round_sonar_scan',
      enabled: true,
      category: '정찰',
      rarity: 'common',
      name: '광역 소나 펄스',
      icon: 'assets/aug_radar.png',
      description: '턴 소모 없이 3×3 구역을 스캔하는 [3×3 소나 탐지] 1회를 충전합니다.',
      effect: {
        type: 'skill_charge',
        skillId: 'sonar_3x3',
        charges: 1
      }
    },
    {
      id: 'round_instant_recon',
      enabled: true,
      category: '정찰',
      rarity: 'rare',
      name: '긴급 위성 정찰',
      icon: 'assets/aug_radar.png',
      description: '즉시 숨겨진 적 함선 좌표 2칸을 레이더에 탐지 마커로 표시합니다.',
      effect: {
        type: 'instant_reveal',
        count: 2
      }
    },
    {
      id: 'round_aegis_shield',
      enabled: true,
      category: '방어',
      rarity: 'common',
      name: '긴급 에너지 방어막',
      icon: 'assets/aug_shield.png',
      description: '아군 방어막을 +1 충전하여 적의 다음 명중 공격 1회를 무효화합니다.',
      effect: {
        type: 'instant_shield',
        amount: 1
      }
    },
    {
      id: 'round_emergency_repair',
      enabled: true,
      category: '방어',
      rarity: 'common',
      name: '긴급 선체 수리',
      icon: 'assets/aug_shield.png',
      description: '침몰하지 않은 피격 칸 1곳을 즉시 복구합니다. (피격 칸이 없으면 방어막 +1)',
      effect: {
        type: 'instant_repair',
        amount: 1
      }
    },
    {
      id: 'round_double_volley',
      enabled: true,
      category: '전술',
      rarity: 'rare',
      name: '속사 장전 명령',
      icon: 'assets/aug_utility.png',
      description: '즉시 이번 턴에 연속으로 사격할 수 있는 추가 공격 기회 +1을 얻습니다.',
      effect: {
        type: 'instant_extra_turn',
        amount: 1
      }
    }
  ],

  /* ========================================================================
     [B] 탑 등반 영구 증강 목록 (적 1명을 처치할 때마다 1개 선택 · 등반 내내 유지)
     ======================================================================== */
  towerAugments: [
    {
      id: 'tower_start_shield',
      enabled: true,
      category: '방어 · 영구',
      rarity: 'common',
      maxStacks: 3,
      name: '강화 복합 장갑',
      icon: 'assets/aug_shield.png',
      description: '매 층 전투 시작 시 아군 방어막을 +1 보유한 상태로 출발합니다.',
      effect: {
        type: 'passive_start_shield',
        amount: 1
      }
    },
    {
      id: 'tower_opening_recon',
      enabled: true,
      category: '정찰 · 영구',
      rarity: 'common',
      maxStacks: 3,
      name: '선제 정찰 드론',
      icon: 'assets/aug_radar.png',
      description: '매 층 전투 시작 시 숨겨진 적 함선 좌표 1칸을 자동으로 탐지합니다.',
      effect: {
        type: 'passive_start_reveal',
        count: 1
      }
    },
    {
      id: 'tower_chain_explosion',
      enabled: true,
      category: '화력 · 영구',
      rarity: 'rare',
      maxStacks: 3,
      name: '연쇄 유폭 탄두',
      icon: 'assets/aug_strike.png',
      description: '포격 명중 시 30% 확률로 인접한 미공격 칸 1곳을 자동 추가 타격합니다.',
      effect: {
        type: 'passive_chain_hit',
        chance: 0.30
      }
    },
    {
      id: 'tower_sunk_frenzy',
      enabled: true,
      category: '전술 · 영구',
      rarity: 'epic',
      maxStacks: 1,
      name: '격침 추진 오버클럭',
      icon: 'assets/aug_utility.png',
      description: '적 함선을 침몰시킬 때마다 즉시 추가 공격 기회 +1을 얻습니다.',
      effect: {
        type: 'passive_extra_turn_on_sunk',
        amount: 1
      }
    },
    {
      id: 'tower_evasive_hull',
      enabled: true,
      category: '방어 · 영구',
      rarity: 'rare',
      maxStacks: 3,
      name: '회피 기동 엔진',
      icon: 'assets/aug_shield.png',
      description: '적의 명중 공격을 15% 확률로 회피해 빗나감 처리합니다. (최대 45%)',
      effect: {
        type: 'passive_evasion',
        chance: 0.15
      }
    },
    {
      id: 'tower_round_barrage',
      enabled: true,
      category: '화력 · 영구',
      rarity: 'rare',
      maxStacks: 2,
      name: '라운드 보급선',
      icon: 'assets/aug_strike.png',
      description: '매 라운드(5교전) 완료 시 [가로 3칸 일제사격] 1회를 자동 보급받습니다.',
      effect: {
        type: 'passive_round_skill',
        skillId: 'line_h',
        charges: 1
      }
    },
    {
      id: 'tower_combo_radar',
      enabled: true,
      category: '정찰 · 영구',
      rarity: 'rare',
      maxStacks: 2,
      name: '탄착 분석 컴퓨터',
      icon: 'assets/aug_radar.png',
      description: '적 함선을 누적 3회 명중할 때마다 숨겨진 적 함선 1칸을 자동 탐지합니다.',
      effect: {
        type: 'passive_hit_streak_reveal',
        hitsNeeded: 3,
        revealCount: 1
      }
    },
    {
      id: 'tower_start_cross',
      enabled: true,
      category: '화력 · 영구',
      rarity: 'epic',
      maxStacks: 2,
      name: '개전 십자포 탑재',
      icon: 'assets/aug_strike.png',
      description: '매 층 전투 시작 시 [십자 5칸 폭격] 1회를 기본 탑재합니다.',
      effect: {
        type: 'passive_start_skill',
        skillId: 'cross',
        charges: 1
      }
    }
  ]
};
