/* ==========================================================================
   BATTLESHIP - 게임 기본 설정 & 이미지 에셋 경로 설정 파일
   --------------------------------------------------------------------------
   [이미지 교체 방법]
   1) 가장 간단한 방법:
      assets/ 폴더 안의 .png 파일을 같은 이름의 새 이미지로 덮어쓰기
   2) 파일명이나 확장자(.jpg 등)를 바꾸고 싶을 때:
      아래 ASSETS_CONFIG 객체의 경로 문자열만 수정 후 브라우저 새로고침
   ========================================================================== */

window.GAME_CONFIG = {
  boardSize: 10,
  rowLabels: ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J'],
  aiDelayMs: 520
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
    shield: 'assets/marker_shield.png'
  },

  augmentIcons: {
    strike: 'assets/aug_strike.png',
    radar: 'assets/aug_radar.png',
    shield: 'assets/aug_shield.png',
    utility: 'assets/aug_utility.png'
  },

  /*
   * 함선 정의 목록 (클래식 배틀쉽 5척 규격)
   * - image: 가로 방향(오른쪽을 향하는) PNG 또는 JPG 경로
   * - verticalImage: 세로 전용 이미지가 따로 있다면 경로 입력,
   *                  null이면 가로 이미지를 자동으로 90도 회전해 표시
   */
  ships: [
    {
      id: 'carrier',
      name: '항공모함 (Carrier)',
      shortName: '항공모함',
      size: 5,
      image: 'assets/ship_carrier.png',
      verticalImage: null
    },
    {
      id: 'battleship',
      name: '전함 (Battleship)',
      shortName: '전함',
      size: 4,
      image: 'assets/ship_battleship.png',
      verticalImage: null
    },
    {
      id: 'cruiser',
      name: '순양함 (Cruiser)',
      shortName: '순양함',
      size: 3,
      image: 'assets/ship_cruiser.png',
      verticalImage: null
    },
    {
      id: 'submarine',
      name: '잠수함 (Submarine)',
      shortName: '잠수함',
      size: 3,
      image: 'assets/ship_submarine.png',
      verticalImage: null
    },
    {
      id: 'destroyer',
      name: '구축함 (Destroyer)',
      shortName: '구축함',
      size: 2,
      image: 'assets/ship_destroyer.png',
      verticalImage: null
    }
  ]
};
