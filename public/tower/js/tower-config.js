/* ==========================================================================
   BATTLE SPACE - SF 우주 전함 배틀쉽 전구(섹터)별 구성 파일
   --------------------------------------------------------------------------
   - 1전구 ~ 5전구(BOSS) + 6전구 이상 무한 심우주 전선 지원
   ========================================================================== */

window.TOWER_CONFIG = {
  floors: [
    {
      floor: 1,
      enemyName: '외곽 정찰 구축전단',
      title: '1전구 · 소행성대 초계선',
      aiDifficulty: 'random',
      aiLabel: '무작위 탐색',
      enemyStartShield: 0,
      isBoss: false,
      description: '소행성대 외곽의 정찰 우주 전함단입니다. 기본 6척 편대와 SF 증강을 익혀보세요.'
    },
    {
      floor: 2,
      enemyName: '성운 경비 순양함대',
      title: '2전구 · 청색 성운 회랑',
      aiDifficulty: 'hunt-target',
      aiLabel: '탐색 & 추적',
      enemyStartShield: 0,
      isBoss: false,
      description: '함체 피격 신호를 포착하면 인접 좌표를 집중 추격하는 경비 순양함대입니다.'
    },
    {
      floor: 3,
      enemyName: '궤도 강습 전함단',
      title: '3전구 · 펄서 폭풍 전선',
      aiDifficulty: 'hunt-target',
      aiLabel: '탐색 & 추적',
      enemyStartShield: 1,
      isBoss: false,
      description: '함대 에너지 방어막 1회를 전개하고 출격하는 정예 강습 우주 전함단입니다.'
    },
    {
      floor: 4,
      enemyName: '중력 전함 사령부',
      title: '4전구 · 강철 궤도 요새',
      aiDifficulty: 'probability',
      aiLabel: '확률 밀도 사격통제',
      enemyStartShield: 1,
      isBoss: false,
      description: '생존 우주 전함 규격을 확률 히트맵으로 연산해 정밀 포격합니다.'
    },
    {
      floor: 5,
      enemyName: '제국 초거대 우주전함 기함단',
      title: '5전구 · BOSS 블랙홀 결전역',
      aiDifficulty: 'probability',
      aiLabel: '확률 밀도 사격통제',
      enemyStartShield: 2,
      isBoss: true,
      description: '은하 전선 최종 보스 함대입니다. 방어막 2회와 고정밀 확률 사격통제 AI를 운용합니다.'
    }
  ],

  /* 5전구 클리어 후 무한 심우주 전선(6전구+) 자동 생성 */
  createEndlessFloor(floorNumber) {
    const extraShield = Math.min(4, 2 + Math.floor((floorNumber - 5) / 2));
    return {
      floor: floorNumber,
      enemyName: `심우주 원정전함단 Mk.${floorNumber - 4}`,
      title: `${floorNumber}전구 · 무한 심우주 전선`,
      aiDifficulty: 'probability',
      aiLabel: '확률 밀도 사격통제',
      enemyStartShield: extraShield,
      isBoss: floorNumber % 5 === 0,
      description: `무한 심우주 원정 구역입니다. 적 함대 방어막 ${extraShield}회 보유.`
    };
  }
};
