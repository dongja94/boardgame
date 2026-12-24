import { shuffle, addLog, optionChoices } from './util.js';

const SYMBOLS = [
  '🍎', '🍌', '🍇', '🍓', '🍒', '🍍', '🥝', '🍑', '🥥', '🍋', '🐶', '🐱', '🐼', '🦊', '🐸', '🐵',
  '🦁', '🐯', '🐨', '🐷', '🚗', '✈️', '🚀', '⚽', '🎸', '🎈', '🌈', '⭐', '🌙', '🔥', '🍩', '🍕',
];
const PAIR_OPTIONS = [8, 12, 18, 24];

const isAway = (s, id) => (s.away || []).includes(id);

/** from 다음부터 자리 비움이 아닌 첫 플레이어 인덱스. 모두 이탈이면 from 그대로(멈춤) */
function nextActive(s, from) {
  const n = s.players.length;
  for (let k = 1; k <= n; k++) {
    const i = (from + k) % n;
    if (!isAway(s, s.players[i].id)) return i;
  }
  return from;
}

export default {
  id: 'memory',
  name: '기억력 카드',
  emoji: '🧠',
  category: 'party',
  description: '뒤집힌 카드 두 장을 골라 같은 그림 짝을 찾는 기억력 게임',
  rules: [
    '차례가 되면 카드 두 장을 뒤집습니다.',
    '두 카드의 그림이 같으면 1점을 얻고 한 번 더 뒤집을 수 있습니다.',
    '그림이 다르면 잠시 후 다시 뒤집히고 다음 사람 차례가 됩니다.',
    '모든 짝을 찾으면 점수가 가장 높은 사람이 승리합니다.',
  ],
  awaySupport: true,
  minPlayers: 1,
  maxPlayers: 6,
  defaultMaxPlayers: 4,
  options: [
    { key: 'pairs', label: '카드 쌍 수', choices: optionChoices(PAIR_OPTIONS, (v) => `${v}쌍 (${v * 2}장)`), default: 12 },
  ],

  setup(players, options) {
    const pairs = PAIR_OPTIONS.includes(Number(options.pairs)) ? Number(options.pairs) : 12;
    const syms = shuffle(SYMBOLS).slice(0, pairs);
    const cards = shuffle([...syms, ...syms]).map((symbol, i) => ({ id: i, symbol, matchedBy: null }));
    return {
      players: players.map((p) => ({ id: p.id, name: p.name, score: 0 })),
      cards,
      flipped: [],
      turn: 0,
      phase: 'play',
      away: [],
      over: null,
      log: [],
    };
  },

  action(s, pid, a) {
    if (a.type === 'away') {
      if (pid !== null) return { error: '허용되지 않은 동작' };
      const p = s.players.find((q) => q.id === a.pid);
      if (!p) return { error: '참가자가 아닙니다' };
      s.away ||= [];
      const want = !!a.away;
      if (isAway(s, p.id) === want) return {};
      if (want) {
        s.away.push(p.id);
        if (s.over) return {};
        if (s.phase === 'play' && s.players[s.turn].id === p.id) {
          s.flipped = [];
          s.turn = nextActive(s, s.turn);
          addLog(s, `💤 ${p.name}님 자리 비움 — 차례를 건너뜁니다`);
        } else addLog(s, `💤 ${p.name}님 자리 비움`);
        return {};
      }
      s.away = s.away.filter((id) => id !== p.id);
      addLog(s, `👋 ${p.name}님이 돌아왔습니다`);
      // 모두 이탈해 멈춰 있던 경우: 다시 진행
      if (!s.over && s.phase === 'play' && isAway(s, s.players[s.turn].id)) {
        s.flipped = [];
        s.turn = nextActive(s, s.turn);
      }
      return {};
    }
    if (a.type === 'hide') {
      if (pid !== null || s.phase !== 'reveal') return { error: '허용되지 않은 동작' };
      s.flipped = [];
      s.phase = 'play';
      s.turn = nextActive(s, s.turn);
      return {};
    }
    if (a.type !== 'flip') return { error: '알 수 없는 동작입니다' };
    if (s.over) return { error: '게임이 끝났습니다' };
    if (s.phase !== 'play') return { error: '잠시 기다려 주세요' };
    const cur = s.players[s.turn];
    if (cur.id !== pid) return { error: '당신의 차례가 아닙니다' };
    const idx = Number(a.index);
    const card = s.cards[idx];
    if (!card || card.matchedBy || s.flipped.includes(idx)) return { error: '뒤집을 수 없는 카드입니다' };

    s.flipped.push(idx);
    if (s.flipped.length < 2) return {};

    const [x, y] = s.flipped.map((i) => s.cards[i]);
    if (x.symbol === y.symbol) {
      x.matchedBy = y.matchedBy = pid;
      cur.score++;
      s.flipped = [];
      addLog(s, `${cur.name}님이 ${x.symbol} 짝을 찾았습니다!`);
      if (s.cards.every((c) => c.matchedBy)) {
        const max = Math.max(...s.players.map((p) => p.score));
        const winners = s.players.filter((p) => p.score === max);
        s.over = {
          winners: winners.map((p) => p.id),
          message:
            winners.length > 1
              ? `${winners.map((p) => p.name).join(', ')}님 공동 우승! (${max}점)`
              : `${winners[0].name}님 우승! (${max}점)`,
          results: [...s.players].sort((a, b) => b.score - a.score).map((p) => ({ id: p.id, name: p.name, points: p.score })),
        };
      }
      return {};
    }
    s.phase = 'reveal';
    return { after: { ms: 1300, action: { type: 'hide' } } };
  },

  view(s) {
    return {
      ...s,
      currentPlayerId: s.players[s.turn]?.id,
      cards: s.cards.map((c, i) => ({
        id: c.id,
        matchedBy: c.matchedBy,
        symbol: c.matchedBy || s.flipped.includes(i) ? c.symbol : null,
      })),
    };
  },
};
