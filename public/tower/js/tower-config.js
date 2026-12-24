/* ==========================================================================
   BATTLESHIP - 탑 등반 로그라이크 층별 구성 파일
   --------------------------------------------------------------------------
   [수정 방법]
   - floors 배열에 층을 추가/수정/삭제하면 탑 구조에 즉시 반영됩니다.
   - 5층(마지막 정의 층) 클리어 이후에는 무한 등반(6층+)으로 이어서 도전할 수 있습니다.
   ========================================================================== */

window.TOWER_CONFIG = {
  floors: [
    {
      floor: 1,
      enemyName: '정찰 초계함대',
      title: '1층 · 외곽 해역',
      aiDifficulty: 'random',
      aiLabel: '무작위 탐색',
      enemyStartShield: 0,
      isBoss: false,
      description: '초반 정찰 부대입니다. 기본 포격과 첫 라운드 증강을 익혀보세요.'
    },
    {
      floor: 2,
      enemyName: '연안 경비함대',
      title: '2층 · 안개 해협',
      aiDifficulty: 'hunt-target',
      aiLabel: '탐색 & 추적',
      enemyStartShield: 0,
      isBoss: false,
      description: '명중 시 주변 칸을 집중 추적하는 경비 함대입니다.'
    },
    {
      floor: 3,
      enemyName: '강습 구축전단',
      title: '3층 · 폭풍 전선',
      aiDifficulty: 'hunt-target',
      aiLabel: '탐색 & 추적',
      enemyStartShield: 1,
      isBoss: false,
      description: '전투 시작 시 방어막 1회를 보유한 정예 강습 함대입니다.'
    },
    {
      floor: 4,
      enemyName: '철갑 전함 사령부',
      title: '4층 · 강철 요새 해역',
      aiDifficulty: 'probability',
      aiLabel: '확률 밀도 계산',
      enemyStartShield: 1,
      isBoss: false,
      description: '매 턴 확률 히트맵으로 아군 함선 위치를 계산해 포격합니다.'
    },
    {
      floor: 5,
      enemyName: '심해 제독 기함',
      title: '5층 · BOSS 결전 해역',
      aiDifficulty: 'probability',
      aiLabel: '확률 밀도 계산',
      enemyStartShield: 2,
      isBoss: true,
      description: '탑 최상층 보스입니다. 방어막 2회와 고정밀 확률 알고리즘을 사용합니다.'
    }
  ],

  /* 5층 클리어 후 무한 등반(6층+) 진행 시 자동 생성되는 적 정보 */
  createEndlessFloor(floorNumber) {
    const extraShield = Math.min(4, 2 + Math.floor((floorNumber - 5) / 2));
    return {
      floor: floorNumber,
      enemyName: `심연 함대 Mk.${floorNumber - 4}`,
      title: `${floorNumber}층 · 무한 심해`,
      aiDifficulty: 'probability',
      aiLabel: '확률 밀도 계산',
      enemyStartShield: extraShield,
      isBoss: floorNumber % 5 === 0,
      description: `무한 등반 구역입니다. 적 방어막 ${extraShield}회 보유.`
    };
  }
};
