import { shuffle, addLog } from './util.js';

/** 단어 카드 풀 (한국어 일반 명사) */
const RAW_WORDS = `
하늘 구름 바람 태양 별빛 달빛 무지개 번개 천둥 안개 이슬 서리 눈송이 소나기 태풍 바다 파도 모래 섬 호수
강물 폭포 계곡 동굴 화산 사막 초원 숲속 나무 꽃잎 열매 씨앗 뿌리 가지 잎사귀 단풍 낙엽 새싹 잔디 바위
자갈 진흙 얼음 불꽃 연기 그림자 호랑이 사자 코끼리 기린 원숭이 토끼 거북이 고양이 강아지 여우 늑대 곰 판다 펭귄
고래 상어 문어 오징어 해파리 돌고래 독수리 부엉이 참새 비둘기 까치 오리 거위 닭 병아리 공룡 나비 벌 개미 거미
모기 매미 잠자리 달팽이 개구리 뱀 악어 하마 낙타 얼룩말 사슴 다람쥐 고슴도치 박쥐 사과 바나나 포도 딸기 수박 참외
복숭아 귤 레몬 감자 고구마 당근 양파 마늘 버섯 옥수수 호박 오이 배추 김치 라면 국수 만두 떡볶이 김밥 비빔밥
불고기 피자 빵 케이크 과자 사탕 초콜릿 우유 치즈 계란 두부 커피 주스 꿀 소금 설탕 간장 식초 연필 지우개
공책 가위 풀 자 책상 의자 침대 베개 이불 거울 시계 안경 우산 가방 지갑 열쇠 자물쇠 전화기 컴퓨터 냉장고
세탁기 청소기 선풍기 전구 촛불 성냥 망치 못 톱 사다리 밧줄 바구니 상자 봉투 편지 우표 엽서 사진 액자 달력
지도 나침반 망원경 현미경 돋보기 모자 장갑 목도리 양말 신발 운동화 구두 치마 바지 셔츠 넥타이 단추 지퍼 주머니 허리띠
반지 목걸이 귀걸이 왕관 가면 학교 병원 은행 공원 시장 식당 도서관 박물관 극장 공항 기차역 항구 경찰서 소방서 우체국
놀이터 수영장 운동장 동물원 미용실 빵집 꽃집 약국 호텔 감옥 궁전 성벽 다리 터널 등대 탑 농장 공장 광산 의사
간호사 경찰 소방관 요리사 화가 가수 배우 작가 기자 판사 군인 선생님 농부 어부 목수 광부 우주인 해적 마법사 기사
왕자 공주 탐정 도둑 광대 자동차 버스 기차 지하철 택시 비행기 배 요트 잠수함 자전거 오토바이 트럭 구급차 로켓 우주선
마차 썰매 머리 눈썹 코 입술 이빨 혀 귀 목 어깨 팔 손가락 손톱 무릎 발목 심장 뼈 피 꿈
사랑 행운 비밀 약속 전쟁 평화 시간 미래 과거 역사 음악 노래 춤 그림 영화 소설 동화 게임 퍼즐 경주
축제 생일 선물 파티 결혼 여행 휴가 방학 숙제 시험 축구 야구 농구 배구 탁구 테니스 골프 수영 스키 권투
씨름 체스 바둑 장기 주사위 카드 풍선 연 팽이 인형 로봇 블록 지구 우주 행성 혜성 위성 은하수 외계인 자석
전기 배터리 엔진 바퀴 톱니 레이저 용 유령 요정 거인 괴물 마녀 천사 악마 보물 지팡이 수정 황금 진주 칼
방패 화살 활 대포 폭탄 피아노 기타 북 나팔 종 호루라기 깃발 국기 동전 지폐 왕국 지붕 창문 현관 계단
굴뚝 벽돌 기둥 울타리 마당 정원 우물 소문 그림책 신문 잡지 광고 사전 칠판 분필 물감 붓 도장 반창고 붕대
주사 알약 체온계 냄비 국자 젓가락 숟가락 포크 접시 컵 병 주전자 도마 낚시 그물 텐트 모닥불 손전등 배낭 왕
여왕 기차표 영수증 거품 비누 수건 치약 칫솔 빗자루 걸레 쓰레기 화분 물병 도시락 소풍 운동 박수 웃음 눈물 하품
기침 재채기 그네 미끄럼틀 시소 모래성 눈사람 썰물 밀물 해변 산꼭대기 언덕 절벽 골짜기 들판 논밭 과수원 목장 울음 별자리
그물망 주판 계산기 저울 온도계 공기 구슬 딱지 줄넘기 방석 담요 커튼 카펫 소파 식탁 옷장 서랍 선반
`;

export const WORDS = [...new Set(RAW_WORDS.split(/\s+/).filter(Boolean))];

const TEAM_NAME = { red: '빨강', blue: '파랑' };
const other = (t) => (t === 'red' ? 'blue' : 'red');
const norm = (w) => String(w).replace(/\s+/g, '').toLowerCase();
const UNLIMITED = 10;

function teamOk(s, team) {
  const ps = s.players.filter((p) => p.team === team);
  return ps.filter((p) => p.role === 'chief').length === 1 && ps.some((p) => p.role === 'agent');
}

function finish(s, team, why) {
  s.phase = 'over';
  const winners = s.players.filter((p) => p.team === team);
  s.over = {
    winners: winners.map((p) => p.id),
    message: `${TEAM_NAME[team]} 팀 승리! ${why}`,
    results: [...winners, ...s.players.filter((p) => p.team !== team)].map((p) => ({
      id: p.id,
      name: `${p.name} (${TEAM_NAME[p.team]})`,
      points: p.team === team ? 1 : 0,
    })),
  };
  addLog(s, s.over.message);
}

function endTurn(s, msg) {
  if (msg) addLog(s, msg);
  s.turnTeam = other(s.turnTeam);
  s.phase = 'clue';
  s.clue = null;
  s.guessesLeft = 0;
}

const isAway = (s, id) => (s.away || []).includes(id);
const present = (s, team) => s.players.filter((p) => p.team === team && !isAway(s, p.id));

/**
 * 이탈자 때문에 게임이 멈추지 않도록 현재 차례를 정리한다.
 * - 힌트 단계: 지휘관이 이탈했으면 같은 팀의 이탈하지 않은 사람이 지휘관을 이어받고, 아무도 없으면 턴 종료
 * - 추측 단계: 이탈하지 않은 요원이 없으면 턴 종료
 * 모두 이탈했으면 아무것도 하지 않는다 (무한 루프 방지).
 */
function settle(s) {
  if (s.over || (s.phase !== 'clue' && s.phase !== 'guess')) return;
  if (!s.players.some((p) => !isAway(s, p.id))) return;
  for (let guard = 0; guard < 4; guard++) {
    const team = s.turnTeam;
    if (s.phase === 'clue') {
      const chief = s.players.find((p) => p.team === team && p.role === 'chief');
      if (chief && !isAway(s, chief.id)) return;
      const heir = present(s, team)[0];
      if (heir) {
        if (chief) chief.role = 'agent';
        heir.role = 'chief';
        addLog(s, `💤 ${TEAM_NAME[team]} 지휘관 자리 비움 — ${heir.name}님이 지휘관을 이어받습니다 (정답 카드가 보입니다)`);
        return;
      }
      endTurn(s, `💤 ${TEAM_NAME[team]} 팀 전원 자리 비움 — 턴을 넘깁니다.`);
    } else {
      if (present(s, team).some((p) => p.role === 'agent')) return;
      endTurn(s, `💤 ${TEAM_NAME[team]} 팀 요원이 모두 자리 비움 — 턴을 넘깁니다.`);
    }
  }
}

/** 서버 동작: 잠시 이탈 / 복귀 */
function setAway(s, a) {
  s.away = s.away || [];
  const p = s.players.find((x) => x.id === a.pid);
  if (!p) return { error: '참가자가 아닙니다' };
  const away = a.away !== false;
  if (away === isAway(s, p.id)) return {};
  if (away) {
    s.away.push(p.id);
    if (s.over) return {};
    addLog(s, `💤 ${p.name}님이 잠시 자리를 비웠습니다`);
  } else {
    s.away = s.away.filter((id) => id !== p.id);
    if (s.over) return {};
    addLog(s, `🙋 ${p.name}님이 복귀했습니다`);
  }
  settle(s);
  return {};
}

const game = {
  id: 'wordspy',
  name: '단어 첩보',
  emoji: '🕵️',
  description: '지휘관의 한 단어 힌트로 우리 팀 비밀 단어를 찾아내는 팀 대항 연상 게임',
  category: 'party',
  rules: [
    '빨강·파랑 두 팀으로 나뉘고, 팀마다 지휘관 1명과 요원들이 있습니다.',
    '5×5 단어 카드 중 각 팀의 비밀 단어(선 팀 9장, 후 팀 8장)는 지휘관만 알고 있습니다.',
    '지휘관은 차례에 힌트 단어 1개와 숫자를 줍니다. 숫자는 관련된 카드 수입니다.',
    '요원들은 카드를 골라 공개합니다. 우리 팀 카드면 계속(최대 숫자+1장), 아니면 턴이 끝납니다.',
    '중립 카드는 턴 종료, 함정 카드를 고르면 그 팀은 즉시 패배합니다.',
    '자기 팀 카드를 모두 먼저 찾은 팀이 승리합니다. 대화는 채팅·음성으로 하되 지휘관은 힌트 외의 말을 하지 마세요.',
  ],
  minPlayers: 4,
  maxPlayers: 12,
  defaultMaxPlayers: 8,
  options: [],
  awaySupport: true,

  setup(players) {
    const order = shuffle(players);
    const first = Math.random() < 0.5 ? 'red' : 'blue';
    const ps = order.map((p, i) => ({ id: p.id, name: p.name, team: i % 2 === 0 ? first : other(first), role: 'agent' }));
    for (const t of ['red', 'blue']) {
      const c = ps.find((p) => p.team === t);
      if (c) c.role = 'chief';
    }
    const words = shuffle(WORDS).slice(0, 25);
    const colors = shuffle([
      ...Array(9).fill(first),
      ...Array(8).fill(other(first)),
      ...Array(7).fill('neutral'),
      'trap',
    ]);
    return {
      players: ps,
      cards: words.map((word, i) => ({ word, color: colors[i], revealed: false, by: null })),
      first,
      turnTeam: first,
      phase: 'setup',
      clue: null,
      guessesLeft: 0,
      clues: [],
      lastReveal: null,
      away: [],
      over: null,
      log: [`${TEAM_NAME[first]} 팀이 먼저 시작합니다 (9장).`],
    };
  },

  action(s, pid, a) {
    if (pid === null && a?.type === 'away') return setAway(s, a);
    const res = game.play(s, pid, a);
    if (!res.error) settle(s);
    return res;
  },

  play(s, pid, a) {
    if (s.over) return { error: '게임이 끝났습니다' };
    const me = s.players.find((p) => p.id === pid);
    if (!me) return { error: '참가자가 아닙니다' };
    const type = a?.type;

    if (s.phase === 'setup') {
      if (type === 'pick') {
        const team = a.team;
        const role = a.role;
        if (!['red', 'blue'].includes(team) || !['chief', 'agent'].includes(role)) return { error: '잘못된 선택입니다' };
        if (role === 'chief') {
          const cur = s.players.find((p) => p.team === team && p.role === 'chief' && p.id !== pid);
          if (cur) cur.role = 'agent';
        }
        me.team = team;
        me.role = role;
        return {};
      }
      if (type === 'start') {
        if (!teamOk(s, 'red') || !teamOk(s, 'blue')) return { error: '각 팀에 지휘관 1명과 요원 1명 이상이 필요합니다' };
        s.phase = 'clue';
        addLog(s, '게임 시작! 지휘관이 힌트를 줄 차례입니다.');
        return {};
      }
      return { error: '팀 구성 중입니다' };
    }

    if (type === 'clue') {
      if (s.phase !== 'clue') return { error: '지금은 힌트를 줄 수 없습니다' };
      if (me.team !== s.turnTeam || me.role !== 'chief') return { error: '우리 팀 지휘관만 힌트를 줄 수 있습니다' };
      if (typeof a.word !== 'string') return { error: '힌트를 입력하세요' };
      const word = a.word.trim().replace(/\s+/g, ' ');
      if (word.length < 1 || word.length > 15) return { error: '힌트는 1~15자로 입력하세요' };
      const n = norm(word);
      if (s.cards.some((c) => !c.revealed && norm(c.word) === n)) return { error: '판 위의 단어는 힌트로 쓸 수 없습니다' };
      const count = Number(a.count);
      if (!Number.isInteger(count) || count < 0 || count > UNLIMITED) return { error: '숫자는 0~9 또는 무제한입니다' };
      s.clue = { team: me.team, word, count };
      s.clues.push({ team: me.team, word, count, picks: [] });
      s.guessesLeft = count === UNLIMITED ? 99 : count + 1;
      s.phase = 'guess';
      addLog(s, `${TEAM_NAME[me.team]} 지휘관: "${word}" ${count === UNLIMITED ? '무제한' : count}`);
      return {};
    }

    if (type === 'guess' || type === 'endTurn') {
      if (s.phase !== 'guess') return { error: '지금은 카드를 고를 수 없습니다' };
      if (me.team !== s.turnTeam || me.role !== 'agent') return { error: '우리 팀 요원만 카드를 고를 수 있습니다' };
      if (type === 'endTurn') {
        endTurn(s, `${me.name}님이 ${TEAM_NAME[me.team]} 팀 턴을 마쳤습니다.`);
        return {};
      }
      const idx = Number(a.index);
      const card = Number.isInteger(idx) ? s.cards[idx] : null;
      if (!card || card.revealed) return { error: '고를 수 없는 카드입니다' };
      card.revealed = true;
      card.by = pid;
      s.lastReveal = idx;
      s.clues[s.clues.length - 1]?.picks.push({ word: card.word, color: card.color });
      const team = me.team;
      const label = card.color === 'trap' ? '함정' : card.color === 'neutral' ? '중립' : TEAM_NAME[card.color];
      addLog(s, `${me.name}님이 "${card.word}" 공개 → ${label}`);
      if (card.color === 'trap') {
        finish(s, other(team), `(${TEAM_NAME[team]} 팀이 함정을 골랐습니다)`);
        return {};
      }
      for (const t of [team, other(team)]) {
        if (s.cards.filter((c) => c.color === t).every((c) => c.revealed)) {
          finish(s, t, '(모든 카드를 찾았습니다)');
          return {};
        }
      }
      if (card.color !== team) {
        endTurn(s, `${TEAM_NAME[team]} 팀 턴 종료.`);
        return {};
      }
      s.guessesLeft--;
      if (s.guessesLeft <= 0) endTurn(s, '고를 수 있는 장수를 모두 썼습니다.');
      return {};
    }
    return { error: '알 수 없는 동작입니다' };
  },

  view(s, pid) {
    const me = s.players.find((p) => p.id === pid);
    const seeAll = !!s.over || (me?.role === 'chief' && s.phase !== 'setup');
    const remaining = (t) => s.cards.filter((c) => c.color === t && !c.revealed).length;
    const role = s.phase === 'clue' ? 'chief' : 'agent';
    const cands = s.players.filter((p) => p.team === s.turnTeam && p.role === role);
    const cur = cands.find((p) => !isAway(s, p.id)) || cands[0];
    return {
      players: s.players,
      phase: s.phase,
      first: s.first,
      turnTeam: s.turnTeam,
      clue: s.clue,
      guessesLeft: s.guessesLeft,
      clues: s.clues,
      lastReveal: s.lastReveal,
      remaining: { red: remaining('red'), blue: remaining('blue') },
      myTeam: me?.team ?? null,
      myRole: me?.role ?? null,
      currentPlayerId: s.phase === 'clue' || s.phase === 'guess' ? cur?.id : null,
      cards: s.cards.map((c) => ({
        word: c.word,
        revealed: c.revealed,
        by: c.by,
        color: c.revealed || seeAll ? c.color : null,
      })),
      canStart: s.phase === 'setup' && teamOk(s, 'red') && teamOk(s, 'blue'),
      away: s.away || [],
      over: s.over,
      log: s.log,
    };
  },
};

export default game;
