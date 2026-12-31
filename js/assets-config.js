/* ==========================================================================
   BATTLE SPACE - SF 우주 전함 배틀쉽 기본 설정 & 이미지 에셋 경로 설정 파일
   --------------------------------------------------------------------------
   [이미지 교체 방법 — 기존 assets/ 방식 100% 유지]
   1) 가장 간단한 방법:
      assets/ 폴더 안의 .png 파일을 같은 이름의 새 이미지로 덮어쓰고 새로고침(F5)
   2) 파일명이나 확장자(.jpg 등)를 바꾸거나 특수 전함/구조물 전용 이미지를 따로 쓰고 싶을 때:
      아래 ASSETS_CONFIG 객체의 경로 문자열만 수정 후 브라우저 새로고침
   ========================================================================== */

window.GAME_CONFIG = {
  boardSize: 10,
  maxBoardSize: 11,
  rowLabels: ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K'],
  aiDelayMs: 480
};

window.ASSETS_CONFIG = {
  ui: {
    emblem: 'assets/ui_emblem.png'
  },

  board: {
    waterTile: 'assets/board_water.png'
  },

  markers: {
    hit: 'assets/marker_hit.png',
    miss: 'assets/marker_miss.png',
    sunk: 'assets/marker_sunk.png',
    radar: 'assets/marker_radar.png',
    shield: 'assets/marker_shield.png',
    scannedEmpty: 'assets/marker_miss.png'
  },

  augmentIcons: {
    battlefield: 'assets/aug_utility.png',
    ship: 'assets/aug_strike.png',
    structure: 'assets/aug_shield.png',
    intel: 'assets/aug_radar.png',
    attack: 'assets/aug_strike.png',
    item: 'assets/aug_utility.png'
  },

  /*
   * 기본 SF 우주 전함 편대 (6척: 4×1×1, 3×1×2, 2×1×3)
   * - image: 가로 방향(오른쪽을 향하는) PNG/JPG 경로 (기존 삼각형 도형 assets 유지)
   * - verticalImage: 세로 전용 이미지가 따로 있다면 경로 입력,
   *                  null이면 가로 이미지를 자동으로 90도 회전해 표시
   */
  ships: [
    {
      id: 'battleship_4x1',
      name: '우주 전함 (4×1)',
      shortName: '우주 전함',
      kind: 'ship',
      unitType: 'base_ship',
      immovable: false,
      width: 4,
      height: 1,
      size: 4,
      image: 'assets/ship_battleship.png',
      verticalImage: null
    },
    {
      id: 'cruiser_a_3x1',
      name: '성간 순양함 α (3×1)',
      shortName: '순양함 α',
      kind: 'ship',
      unitType: 'base_ship',
      immovable: false,
      width: 3,
      height: 1,
      size: 3,
      image: 'assets/ship_cruiser.png',
      verticalImage: null
    },
    {
      id: 'cruiser_b_3x1',
      name: '성간 순양함 β (3×1)',
      shortName: '순양함 β',
      kind: 'ship',
      unitType: 'base_ship',
      immovable: false,
      width: 3,
      height: 1,
      size: 3,
      image: 'assets/ship_submarine.png',
      verticalImage: null
    },
    {
      id: 'destroyer_1_2x1',
      name: '궤도 구축함 1 (2×1)',
      shortName: '구축함 1',
      kind: 'ship',
      unitType: 'base_ship',
      immovable: false,
      width: 2,
      height: 1,
      size: 2,
      image: 'assets/ship_destroyer.png',
      verticalImage: null
    },
    {
      id: 'destroyer_2_2x1',
      name: '궤도 구축함 2 (2×1)',
      shortName: '구축함 2',
      kind: 'ship',
      unitType: 'base_ship',
      immovable: false,
      width: 2,
      height: 1,
      size: 2,
      image: 'assets/ship_destroyer.png',
      verticalImage: null
    },
    {
      id: 'destroyer_3_2x1',
      name: '궤도 구축함 3 (2×1)',
      shortName: '구축함 3',
      kind: 'ship',
      unitType: 'base_ship',
      immovable: false,
      width: 2,
      height: 1,
      size: 2,
      image: 'assets/ship_destroyer.png',
      verticalImage: null
    }
  ],

  /*
   * 증강으로 추가되는 특수 우주 전함 & 이동 불가 구조물 템플릿
   * - 기본값은 기존 assets/*.png 삼각형 에셋을 재사용하며,
   *   추후 전용 이미지(예: assets/ship_titan.png 등)를 만들면 경로만 교체하면 됩니다.
   */
  specialUnits: {
    reinforcement_2x1: {
      templateId: 'reinforcement_2x1',
      name: '증원 구축함 (2×1)',
      shortName: '증원 구축함',
      kind: 'ship',
      unitType: 'reinforcement',
      immovable: false,
      width: 2,
      height: 1,
      size: 2,
      image: 'assets/ship_destroyer.png',
      verticalImage: null
    },
    probe_3x3: {
      templateId: 'probe_3x3',
      name: '심우주 탐사선 (3×3)',
      shortName: '탐사선',
      kind: 'ship',
      unitType: 'probe',
      immovable: false,
      width: 3,
      height: 3,
      size: 9,
      image: 'assets/ship_cruiser.png',
      verticalImage: null
    },
    titan_5x2: {
      templateId: 'titan_5x2',
      name: '타이탄급 기함 (5×2)',
      shortName: '타이탄',
      kind: 'ship',
      unitType: 'titan',
      immovable: false,
      width: 5,
      height: 2,
      size: 10,
      image: 'assets/ship_carrier.png',
      verticalImage: null
    },
    energy_vector_1x1: {
      templateId: 'energy_vector_1x1',
      name: '에너지 벡터 해석기 (1×1)',
      shortName: '벡터 해석기',
      kind: 'structure',
      unitType: 'energy_vector',
      immovable: true,
      width: 1,
      height: 1,
      size: 1,
      image: 'assets/aug_shield.png',
      verticalImage: null
    },
    neutron_accel_6x2: {
      templateId: 'neutron_accel_6x2',
      name: '중성자 선형 가속기 (6×2)',
      shortName: '중성자 가속기',
      kind: 'structure',
      unitType: 'neutron_accel',
      immovable: true,
      width: 6,
      height: 2,
      size: 12,
      image: 'assets/ship_carrier.png',
      verticalImage: null
    },
    tachyon_charger_2x2: {
      templateId: 'tachyon_charger_2x2',
      name: '타키온 충전기 (2×2)',
      shortName: '타키온 충전기',
      kind: 'structure',
      unitType: 'tachyon_charger',
      immovable: true,
      width: 2,
      height: 2,
      size: 4,
      image: 'assets/aug_shield.png',
      verticalImage: null
    },
    holy_grail_2x2: {
      templateId: 'holy_grail_2x2',
      name: '성배 (2×2)',
      shortName: '성배',
      kind: 'structure',
      unitType: 'holy_grail',
      immovable: false,
      setupMovable: true,
      width: 2,
      height: 2,
      size: 4,
      image: 'assets/aug_utility.png',
      verticalImage: null
    }
  }
};
