import crypto from 'node:crypto';
import { shuffle, addLog } from './util.js';

/** 카테고리별 단어. 각 줄의 두 단어는 '비슷한 단어' 모드의 짝이다. */
const PAIRS = {
  음식: [
    ['짜장면', '짬뽕'], ['김밥', '주먹밥'], ['떡볶이', '순대'], ['피자', '햄버거'], ['라면', '우동'], ['비빔밥', '볶음밥'],
    ['삼겹살', '갈비'], ['냉면', '막국수'], ['만두', '찐빵'], ['초밥', '회'], ['치킨', '돈가스'], ['김치찌개', '된장찌개'],
  ],
  동물: [
    ['호랑이', '사자'], ['강아지', '고양이'], ['토끼', '햄스터'], ['코끼리', '하마'], ['기린', '얼룩말'], ['펭귄', '북극곰'],
    ['돌고래', '고래'], ['독수리', '매'], ['여우', '늑대'], ['거북이', '자라'], ['원숭이', '고릴라'], ['참새', '비둘기'],
  ],
  장소: [
    ['학교', '학원'], ['병원', '약국'], ['도서관', '서점'], ['영화관', '공연장'], ['놀이공원', '동물원'], ['공항', '기차역'],
    ['해수욕장', '수영장'], ['편의점', '마트'], ['카페', '빵집'], ['찜질방', '목욕탕'], ['캠핑장', '산장'], ['노래방', 'PC방'],
  ],
  직업: [
    ['의사', '간호사'], ['경찰', '소방관'], ['요리사', '제빵사'], ['선생님', '교수'], ['가수', '배우'], ['화가', '조각가'],
    ['기자', '아나운서'], ['변호사', '판사'], ['파일럿', '승무원'], ['농부', '어부'], ['미용사', '네일아티스트'], ['택배기사', '우체부'],
  ],
  스포츠: [
    ['축구', '풋살'], ['야구', '소프트볼'], ['농구', '배구'], ['탁구', '배드민턴'], ['테니스', '스쿼시'], ['수영', '다이빙'],
    ['스키', '스노보드'], ['권투', '태권도'], ['골프', '당구'], ['마라톤', '경보'], ['양궁', '사격'], ['씨름', '레슬링'],
  ],
  물건: [
    ['연필', '볼펜'], ['우산', '양산'], ['안경', '선글라스'], ['시계', '알람시계'], ['가방', '지갑'], ['베개', '쿠션'],
    ['냉장고', '김치냉장고'], ['선풍기', '에어컨'], ['칫솔', '치약'], ['가위', '칼'], ['거울', '창문'], ['컵', '머그잔'],
  ],
  '영화 장르': [
    ['공포', '스릴러'], ['코미디', '시트콤'], ['로맨스', '멜로'], ['액션', '무협'], ['애니메이션', '인형극'], ['SF', '판타지'],
    ['다큐멘터리', '뉴스'], ['뮤지컬', '음악영화'], ['범죄', '추리'], ['전쟁', '역사'], ['서부극', '모험'], ['재난', '좀비'],
  ],
  교통수단: [
    ['버스', '지하철'], ['택시', '자가용'], ['기차', '고속철도'], ['비행기', '헬리콥터'], ['배', '요트'], ['자전거', '킥보드'],
    ['오토바이', '스쿠터'], ['트럭', '덤프트럭'], ['구급차', '소방차'], ['케이블카', '곤돌라'], ['잠수함', '보트'], ['로켓', '우주선'],
  ],
  과일: [
    ['사과', '배'], ['딸기', '체리'], ['수박', '참외'], ['귤', '오렌지'], ['포도', '블루베리'], ['복숭아', '자두'],
    ['바나나', '망고'], ['레몬', '라임'], ['감', '홍시'], ['키위', '파인애플'], ['멜론', '파파야'], ['석류', '무화과'],
  ],
};

export const CATEGORIES = Object.keys(PAIRS);
export const wordsOf = (cat) => PAIRS[cat].flat();

const MAX_DESC = 40;
const DESC_MS = 30000;
const VOTE_MS = 45000;
const GUESS_MS = 40000;
const REVEAL_MS = 15000;
const norm = (w) => String(w).replace(/\s+/g, '').toLowerCase();

function pick(arr) {
  return arr[crypto.randomInt(arr.length)];
}

function go(s, phase, ms) {
  s.phase = phase;
  s.step++;
  s.deadline = ms ? Date.now() + ms : null;
  return ms ? { after: { ms, action: { type: 'timeout', step: s.step } } } : {};
}

function nameOf(s, id) {
  return s.players.find((p) => p.id === id)?.name ?? '?';
}

function finish(s, liarWins, why) {
  s.phase = 'over';
  s.deadline = null;
  const winners = s.players.filter((p) => (p.id === s.liarId) === liarWins);
  const losers = s.players.filter((p) => !winners.includes(p));
  s.over = {
    winners: winners.map((p) => p.id),
    message: `${liarWins ? '라이어' : '시민'} 승리! ${why} (라이어: ${nameOf(s, s.liarId)}, 제시어: ${s.word})`,
    results: [...winners, ...losers].map((p) => ({ id: p.id, name: p.name, points: winners.includes(p) ? 1 : 0 })),
  };
  addLog(s, s.over.message);
  return {};
}

const isAway = (s, id) => (s.away || []).includes(id);
const present = (s) => s.players.filter((p) => !isAway(s, p.id));
export const AWAY_TEXT = '(자리 비움)';

/** 현재 설명 차례가 이탈자면 '(자리 비움)'으로 처리하고 다음 사람으로 넘긴다 */
function skipAwayDescribers(s) {
  const names = [];
  while (s.descIdx < s.order.length && isAway(s, s.order[s.descIdx])) {
    const id = s.order[s.descIdx];
    s.descriptions[id] = { text: AWAY_TEXT, away: true };
    names.push(nameOf(s, id));
    s.descIdx++;
  }
  if (names.length) addLog(s, `💤 ${names.join(', ')}님 자리 비움 — 설명 차례를 건너뜁니다`);
}

function describeOrDiscuss(s) {
  skipAwayDescribers(s);
  if (s.descIdx >= s.order.length) {
    addLog(s, `토론 시간! (${s.discussSec}초)`);
    return go(s, 'discuss', s.discussSec * 1000);
  }
  return go(s, 'describe', DESC_MS);
}

function startDescribe(s) {
  s.descIdx = 0;
  addLog(s, '설명 차례입니다. 순서대로 제시어를 한 줄로 설명하세요.');
  return describeOrDiscuss(s);
}

function nextDescriber(s) {
  s.descIdx++;
  return describeOrDiscuss(s);
}

function allConfirmed(s) {
  const ps = present(s);
  return ps.length > 0 && ps.every((p) => s.confirmed.includes(p.id));
}

function allVoted(s) {
  const ps = present(s);
  return ps.length > 0 && ps.every((p) => s.votes[p.id]);
}

/** 서버 동작: 잠시 이탈 / 복귀 */
function setAway(s, a) {
  s.away = s.away || [];
  const p = s.players.find((x) => x.id === a.pid);
  if (!p) return { error: '참가자가 아닙니다' };
  const away = a.away !== false;
  if (away === isAway(s, p.id)) return {};
  if (!away) {
    s.away = s.away.filter((id) => id !== p.id);
    if (!s.over) addLog(s, `🙋 ${p.name}님이 복귀했습니다`);
    return {};
  }
  s.away.push(p.id);
  if (s.over) return {};
  if (s.phase === 'describe' && s.order[s.descIdx] === p.id) {
    // skipAwayDescribers 가 로그를 남긴다
    return describeOrDiscuss(s);
  }
  addLog(s, `💤 ${p.name}님이 잠시 자리를 비웠습니다`);
  if (s.phase === 'reveal' && allConfirmed(s)) return startDescribe(s);
  if (s.phase === 'vote' && allVoted(s)) return tally(s);
  if (s.phase === 'guess' && p.id === s.liarId) return finish(s, false, '라이어가 자리를 비워 제시어를 맞히지 못했습니다.');
  return {};
}

function tally(s) {
  const counts = {};
  for (const t of Object.values(s.votes)) counts[t] = (counts[t] || 0) + 1;
  s.tally = counts;
  const max = Math.max(0, ...Object.values(counts));
  const top = Object.keys(counts).filter((k) => counts[k] === max);
  s.accused = top.length === 1 ? top[0] : null;
  addLog(s, `투표 결과: ${Object.entries(counts).map(([k, v]) => `${nameOf(s, k)} ${v}표`).join(', ') || '없음'}`);
  if (!s.accused) return finish(s, true, max === 0 ? '아무도 투표하지 않았습니다.' : '동점으로 라이어를 지목하지 못했습니다.');
  if (s.accused !== s.liarId) return finish(s, true, `${nameOf(s, s.accused)}님은 라이어가 아니었습니다.`);
  addLog(s, `${nameOf(s, s.liarId)}님이 라이어였습니다! 제시어를 맞히면 역전승합니다.`);
  if (isAway(s, s.liarId)) return finish(s, false, '라이어가 자리를 비워 제시어를 맞히지 못했습니다.');
  return go(s, 'guess', GUESS_MS);
}

export default {
  id: 'liar',
  startAction: { type: 'arm' },
  awaySupport: true,
  name: '라이어 게임',
  emoji: '🤥',
  description: '혼자만 제시어를 모르는 라이어를 대화로 찾아내는 추리 파티 게임',
  category: 'party',
  rules: [
    '모두에게 같은 카테고리와 제시어가 주어지지만, 라이어 한 명은 제시어를 모릅니다.',
    "'비슷한 단어' 모드에서는 라이어가 비슷한 다른 단어를 받고, 자신이 라이어인지 모릅니다.",
    '순서대로 제시어를 한 줄씩 설명합니다. 너무 자세하면 라이어가 눈치채요!',
    '토론(채팅·음성) 후 라이어로 의심되는 사람에게 투표합니다.',
    '최다 득표자가 라이어면 라이어에게 제시어를 맞힐 기회가 한 번 주어집니다. 맞히면 라이어 승리, 틀리면 시민 승리.',
    '최다 득표자가 라이어가 아니거나 동점이면 라이어가 승리합니다.',
  ],
  minPlayers: 3,
  maxPlayers: 10,
  defaultMaxPlayers: 8,
  options: [
    {
      key: 'mode',
      label: '모드',
      choices: [
        { value: 'blind', label: '라이어는 제시어 모름' },
        { value: 'similar', label: '라이어는 비슷한 단어 받음' },
      ],
      default: 'blind',
    },
    {
      key: 'discuss',
      label: '토론 시간',
      choices: [60, 120, 180].map((v) => ({ value: v, label: `${v}초` })),
      default: 120,
    },
  ],

  setup(players, options = {}) {
    const mode = options.mode === 'similar' ? 'similar' : 'blind';
    const discussSec = [60, 120, 180].includes(Number(options.discuss)) ? Number(options.discuss) : 120;
    const category = pick(CATEGORIES);
    const pair = shuffle(pick(PAIRS[category]));
    const liar = pick(players);
    const s = {
      players: players.map((p) => ({ id: p.id, name: p.name })),
      mode,
      discussSec,
      category,
      word: pair[0],
      liarWord: mode === 'similar' ? pair[1] : null,
      liarId: liar.id,
      order: shuffle(players.map((p) => p.id)),
      descIdx: 0,
      descriptions: {},
      confirmed: [],
      votes: {},
      tally: null,
      accused: null,
      guessText: null,
      phase: 'reveal',
      step: 0,
      away: [],
      deadline: null,
      over: null,
      log: [`카테고리는 '${category}'입니다. 자기 제시어를 확인하세요.`],
    };
    return s;
  },

  action(s, pid, a) {
    const type = a?.type;
    if (pid === null && type === 'away') return setAway(s, a);
    if (s.over) return { error: '게임이 끝났습니다' };

    if (pid === null) {
      // 게임 시작 직후 서버가 한 번 보냄 (startAction): 역할 확인 제한시간 시작
      if (type === 'arm') return s.phase === 'reveal' && s.step === 0 ? go(s, 'reveal', REVEAL_MS) : {};
      if (type !== 'timeout' || a.step !== s.step) return { error: '지난 예약' };
      if (s.phase === 'reveal') return startDescribe(s);
      if (s.phase === 'describe') {
        const id = s.order[s.descIdx];
        s.descriptions[id] = { text: null, skipped: true };
        addLog(s, `${nameOf(s, id)}님 시간 초과`);
        return nextDescriber(s);
      }
      if (s.phase === 'discuss') {
        addLog(s, '토론 종료! 투표하세요.');
        return go(s, 'vote', VOTE_MS);
      }
      if (s.phase === 'vote') return tally(s);
      if (s.phase === 'guess') return finish(s, false, '라이어가 시간 안에 제시어를 맞히지 못했습니다.');
      return { error: '지난 예약' };
    }

    const me = s.players.find((p) => p.id === pid);
    if (!me) return { error: '참가자가 아닙니다' };

    switch (type) {
      case 'confirm': {
        if (s.phase !== 'reveal') return { error: '지금은 할 수 없습니다' };
        if (!s.confirmed.includes(pid)) s.confirmed.push(pid);
        if (allConfirmed(s)) return startDescribe(s);
        // (setup 은 타이머를 걸 수 없으므로) 첫 확인 때 공개 단계 제한시간을 건다
        if (s.step === 0) return go(s, 'reveal', REVEAL_MS);
        return {};
      }
      case 'describe': {
        if (s.phase !== 'describe') return { error: '설명 차례가 아닙니다' };
        if (s.order[s.descIdx] !== pid) return { error: '당신의 차례가 아닙니다' };
        if (a.spoken) {
          s.descriptions[pid] = { text: null, spoken: true };
          addLog(s, `${me.name}님이 말로 설명했습니다.`);
        } else {
          if (typeof a.text !== 'string') return { error: '설명을 입력하세요' };
          const text = a.text.trim().replace(/\s+/g, ' ');
          if (!text) return { error: '설명을 입력하세요' };
          if (text.length > MAX_DESC) return { error: `설명은 ${MAX_DESC}자 이내로 입력하세요` };
          s.descriptions[pid] = { text };
          addLog(s, `${me.name}: ${text}`);
        }
        return nextDescriber(s);
      }
      case 'voteNow': {
        if (s.phase !== 'discuss') return { error: '토론 중이 아닙니다' };
        addLog(s, `${me.name}님이 바로 투표를 시작했습니다.`);
        return go(s, 'vote', VOTE_MS);
      }
      case 'vote': {
        if (s.phase !== 'vote') return { error: '투표 시간이 아닙니다' };
        const target = s.players.find((p) => p.id === a.target);
        if (!target) return { error: '잘못된 대상입니다' };
        if (target.id === pid) return { error: '자신에게는 투표할 수 없습니다' };
        s.votes[pid] = target.id;
        if (allVoted(s)) return tally(s);
        return {};
      }
      case 'guess': {
        if (s.phase !== 'guess') return { error: '지금은 맞힐 수 없습니다' };
        if (pid !== s.liarId) return { error: '라이어만 제시어를 맞힐 수 있습니다' };
        if (typeof a.text !== 'string' || !a.text.trim()) return { error: '단어를 입력하세요' };
        const text = a.text.trim().slice(0, 20);
        s.guessText = text;
        addLog(s, `라이어의 답: "${text}"`);
        if (norm(text) === norm(s.word)) return finish(s, true, '라이어가 제시어를 맞혔습니다!');
        return finish(s, false, '라이어가 제시어를 맞히지 못했습니다.');
      }
      default:
        return { error: '알 수 없는 동작입니다' };
    }
  },

  view(s, pid) {
    const isLiar = pid === s.liarId;
    const revealLiar = !!s.over || s.phase === 'guess';
    const counted = !!s.tally;
    let myWord = null;
    if (pid && s.players.some((p) => p.id === pid)) {
      if (!isLiar) myWord = s.word;
      else if (s.mode === 'similar') myWord = s.liarWord;
    }
    return {
      players: s.players,
      mode: s.mode,
      discussSec: s.discussSec,
      category: s.category,
      myWord,
      // 'blind' 모드는 라이어 본인에게 알려 준다. 'similar' 모드는 끝날 때까지 본인도 모른다.
      iAmLiar: s.mode === 'blind' || revealLiar ? isLiar : null,
      liarId: revealLiar ? s.liarId : null,
      word: s.over ? s.word : null,
      liarWord: s.over ? s.liarWord : null,
      order: s.order,
      descIdx: s.descIdx,
      descriptions: s.descriptions,
      confirmed: s.confirmed,
      voted: Object.keys(s.votes),
      myVote: pid ? s.votes[pid] ?? null : null,
      votes: counted ? s.votes : null,
      tally: s.tally,
      accused: s.accused,
      guessText: s.guessText,
      phase: s.phase,
      deadline: s.deadline,
      away: s.away || [],
      currentPlayerId:
        s.phase === 'describe' ? s.order[s.descIdx] : s.phase === 'guess' ? s.liarId : null,
      over: s.over,
      log: s.log,
    };
  },
};
