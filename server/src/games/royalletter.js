import { shuffle, addLog } from './util.js';

/** 왕실 밀서 — 궁정 인물 카드를 한 장씩 내며 상대를 탈락시키고 밀서를 전하는 추리·블러핑 게임 */

export const ROLES = {
  1: { name: '검열관', emoji: '🔍', count: 5, extra: 1, target: 'other', text: '다른 사람 한 명을 지목해 숫자(2~8)를 말합니다. 맞히면 그 사람은 탈락.' },
  2: { name: '우편배달부', emoji: '📮', count: 2, extra: 1, target: 'other', text: '다른 사람 한 명의 손패를 몰래 봅니다.' },
  3: { name: '결투 대리인', emoji: '⚔️', count: 2, extra: 1, target: 'other', text: '다른 사람과 몰래 손패를 비교해 숫자가 낮은 쪽이 탈락합니다. (같으면 무효)' },
  4: { name: '봉인관', emoji: '🛡️', count: 2, extra: 1, target: null, text: '내 다음 차례까지 다른 카드 효과의 대상이 되지 않습니다.' },
  5: { name: '서기관', emoji: '🪶', count: 2, extra: 0, target: 'any', text: '아무나(나 포함) 한 명이 손패를 버리고 새로 1장 뽑게 합니다.' },
  6: { name: '외교관', emoji: '🤝', count: 1, extra: 0, target: 'other', text: '다른 사람과 손패를 맞바꿉니다.' },
  7: { name: '시종장', emoji: '🔔', count: 1, extra: 0, target: null, text: '효과 없음. 서기관(5)이나 외교관(6)과 함께 들고 있으면 반드시 이 카드를 내야 합니다.' },
  8: { name: '여왕의 밀서', emoji: '💌', count: 1, extra: 0, target: null, text: '이 카드를 내거나 버리게 되면 즉시 탈락합니다.' },
};

const VALUES = [1, 2, 3, 4, 5, 6, 7, 8];
const ROUND_PAUSE = 5000;
const SEAL_TARGET = { 2: 6, 3: 5, 4: 4, 5: 3, 6: 3 };

export function deckComposition(n) {
  const out = {};
  for (const v of VALUES) out[v] = ROLES[v].count + (n >= 5 ? ROLES[v].extra : 0);
  return out;
}

const roleLabel = (v) => `${ROLES[v].name}(${v})`;
const alive = (s) => s.players.filter((p) => !p.out);

function sealTarget(n, length) {
  const base = SEAL_TARGET[n] || 3;
  return length === 'short' ? Math.max(2, base - 2) : base;
}

function eliminate(s, p, why) {
  p.out = true;
  p.protected = false;
  for (const c of p.hand) p.discards.push(c);
  p.hand = [];
  addLog(s, `💀 ${p.name}님 탈락${why ? ` — ${why}` : ''}`);
}

function drawCard(s) {
  if (s.deck.length) return s.deck.pop();
  if (s.burned) {
    const c = s.burned;
    s.burned = null;
    return c;
  }
  return null;
}

function startRound(s) {
  s.round++;
  const comp = deckComposition(s.players.length);
  const raw = [];
  for (const v of VALUES) for (let i = 0; i < comp[v]; i++) raw.push(v);
  const deck = shuffle(raw).map((v, i) => ({ id: s.round * 100 + i, v }));
  s.burned = deck.pop();
  s.faceUp = s.players.length === 2 ? deck.splice(deck.length - 3, 3) : [];
  for (const p of s.players) {
    p.hand = [deck.pop()];
    p.discards = [];
    p.out = false;
    p.protected = false;
    p.notice = null;
  }
  s.deck = deck;
  s.phase = 'play';
  s.roundResult = null;
  s.deadline = null;
  s.turn = s.starter;
  addLog(s, `📜 ${s.round}라운드 시작!`);
  beginTurn(s);
}

function beginTurn(s) {
  const p = s.players[s.turn];
  p.protected = false;
  const c = drawCard(s);
  if (c) p.hand.push(c);
}

function endRound(s) {
  const rest = alive(s);
  let winners;
  if (rest.length === 1) {
    winners = rest;
    addLog(s, `🏅 ${rest[0].name}님이 마지막 생존자로 라운드 승리!`);
  } else {
    const best = Math.max(...rest.map((p) => p.hand[0]?.v ?? 0));
    winners = rest.filter((p) => (p.hand[0]?.v ?? 0) === best);
    if (winners.length > 1) {
      const sum = (p) => p.discards.reduce((a, c) => a + c.v, 0);
      const bs = Math.max(...winners.map(sum));
      winners = winners.filter((p) => sum(p) === bs);
    }
    addLog(s, `🏅 덱 소진! 가장 높은 카드 ${roleLabel(best)} — ${winners.map((p) => p.name).join(', ')}님 라운드 승리!`);
  }
  for (const w of winners) w.seals++;
  s.roundResult = {
    winners: winners.map((p) => p.id),
    hands: rest.map((p) => ({ id: p.id, card: p.hand[0] || null })),
  };
  s.starter = s.players.indexOf(winners[0]);
  const champs = s.players.filter((p) => p.seals >= s.target);
  if (champs.length) {
    s.phase = 'over';
    s.over = {
      winners: champs.map((p) => p.id),
      message: `${champs.map((p) => p.name).join(', ')}님이 인장 ${s.target}개를 모아 승리!`,
      results: [...s.players].sort((a, b) => b.seals - a.seals).map((p) => ({ id: p.id, name: p.name, points: `인장 ${p.seals}` })),
    };
    addLog(s, `🏁 ${s.over.message}`);
    return {};
  }
  s.phase = 'roundEnd';
  s.deadline = Date.now() + ROUND_PAUSE;
  return { after: { ms: ROUND_PAUSE, action: { type: 'nextRound', round: s.round } } };
}

function advanceOrEnd(s) {
  if (alive(s).length <= 1 || !s.deck.length) return endRound(s);
  const n = s.players.length;
  for (let g = 0; g < n; g++) {
    s.turn = (s.turn + 1) % n;
    if (!s.players[s.turn].out) break;
  }
  beginTurn(s);
  return {};
}

export function mustPlaySeven(hand) {
  const vs = hand.map((c) => c.v);
  return vs.includes(7) && (vs.includes(5) || vs.includes(6));
}

/** 카드 내기 (검증 포함). auto 면 로그에 '(자동)' 표시 */
function playCard(s, pid, a, auto) {
  if (s.phase !== 'play') return { error: '라운드가 진행 중이 아닙니다' };
  const me = s.players[s.turn];
  if (!me || me.id !== pid) return { error: '당신의 차례가 아닙니다' };
  const ci = me.hand.findIndex((c) => c.id === a.cardId);
  if (ci < 0) return { error: '손에 없는 카드입니다' };
  const card = me.hand[ci];
  const v = card.v;
  if (v !== 7 && mustPlaySeven(me.hand)) return { error: `${roleLabel(7)}을 내야 합니다` };

  const role = ROLES[v];
  let target = null;
  if (role.target) {
    const candidates = s.players.filter((p) => !p.out && !p.protected && (role.target === 'any' || p.id !== pid));
    // 대상이 모두 보호 중이면 효과 없이 냄
    if (candidates.length) {
      target = candidates.find((p) => p.id === a.targetId);
      if (!target) return { error: '효과를 받을 대상을 고르세요' };
    }
    if (v === 1 && target && !(Number.isInteger(a.guess) && a.guess >= 2 && a.guess <= 8)) return { error: '2~8 중 숫자를 고르세요' };
  }

  // 검증 끝 — 상태 변경
  for (const p of s.players) if (p.id === pid) p.notice = null;
  me.hand.splice(ci, 1);
  me.discards.push(card);
  s.last = { pid, v, target: target?.id ?? null };
  const head = `${me.name}${auto ? ' (자동)' : ''}: ${role.emoji} ${roleLabel(v)}`;

  if (role.target && !target) {
    addLog(s, `${head} — 대상이 없어 효과 없음`);
  } else if (v === 1) {
    const hit = target.hand[0]?.v === a.guess;
    s.last.guess = a.guess;
    addLog(s, `${head} → ${target.name}님에게 "${roleLabel(a.guess)}?" ${hit ? '정답!' : '아님'}`);
    if (hit) eliminate(s, target, `${roleLabel(a.guess)}을(를) 들켰습니다`);
  } else if (v === 2) {
    me.notice = { type: 'peek', target: target.id, targetName: target.name, card: target.hand[0] };
    addLog(s, `${head} → ${target.name}님의 손패를 몰래 봤습니다`);
  } else if (v === 3) {
    const mine = me.hand[0];
    const theirs = target.hand[0];
    me.notice = { type: 'duel', target: target.id, targetName: target.name, mine, theirs };
    target.notice = { type: 'duel', target: me.id, targetName: me.name, mine: theirs, theirs: mine };
    addLog(s, `${head} → ${target.name}님과 결투!`);
    if (mine.v > theirs.v) eliminate(s, target, '결투에서 졌습니다');
    else if (mine.v < theirs.v) eliminate(s, me, '결투에서 졌습니다');
    else addLog(s, '무승부 — 아무도 탈락하지 않았습니다');
  } else if (v === 4) {
    me.protected = true;
    addLog(s, `${head} — 다음 차례까지 보호`);
  } else if (v === 5) {
    const old = target.hand.shift();
    target.discards.push(old);
    addLog(s, `${head} → ${target.name}님이 ${roleLabel(old.v)}을(를) 버렸습니다`);
    if (old.v === 8) eliminate(s, target, '밀서를 버렸습니다');
    else {
      const c = drawCard(s);
      if (c) target.hand.push(c);
    }
  } else if (v === 6) {
    [me.hand, target.hand] = [target.hand, me.hand];
    addLog(s, `${head} → ${target.name}님과 손패를 맞바꿨습니다`);
    target.notice = { type: 'swap', target: me.id, targetName: me.name, card: target.hand[0] };
  } else if (v === 7) {
    addLog(s, head);
  } else if (v === 8) {
    addLog(s, head);
    eliminate(s, me, '밀서를 내버렸습니다');
  }
  return advanceOrEnd(s);
}

const isAway = (s, id) => (s.away || []).includes(id);
const pick = (arr) => shuffle(arr)[0];
// 자동으로 낼 때의 선호 순서: 남에게 영향이 적고 자신에게 위험이 적은 카드부터. 8(밀서)은 절대 먼저 내지 않음
const AUTO_PRIORITY = [4, 7, 2, 1, 5, 3, 6, 8];

/** 자리 비움 플레이어 차례의 자동 동작 */
function autoAction(s, me) {
  let card;
  if (mustPlaySeven(me.hand)) card = me.hand.find((c) => c.v === 7);
  else {
    const sorted = [...me.hand].sort((x, y) => AUTO_PRIORITY.indexOf(x.v) - AUTO_PRIORITY.indexOf(y.v));
    card = sorted[0];
  }
  const role = ROLES[card.v];
  const a = { type: 'play', cardId: card.id };
  if (role.target) {
    const cands = s.players.filter((p) => !p.out && !p.protected && (role.target === 'any' || p.id !== me.id));
    const others = cands.filter((p) => p.id !== me.id);
    const pool = others.length ? others : cands;
    if (pool.length) a.targetId = pick(pool).id;
    if (card.v === 1) a.guess = pick([2, 3, 4, 5, 6, 7, 8]);
  }
  return a;
}

/** 차례가 자리 비움 플레이어에게 있으면 자동으로 카드를 낸다 (참가 중인 사람이 한 명이라도 있을 때만). */
function settle(s, r) {
  for (let guard = 0; guard < 500; guard++) {
    if (s.over || s.phase !== 'play') break;
    const me = s.players[s.turn];
    if (!me || me.out || !isAway(s, me.id)) break;
    if (!s.players.some((p) => !isAway(s, p.id))) break; // 전원 자리 비움: 멈춤
    const res = playCard(s, me.id, autoAction(s, me), true);
    if (res.error) break; // 안전장치 (일어나지 않아야 함)
    r = res;
  }
  return r;
}

function handleAway(s, a) {
  const p = s.players.find((q) => q.id === a.pid);
  if (!p) return { error: '참가자가 아닙니다' };
  s.away ||= [];
  const want = !!a.away;
  if (isAway(s, p.id) === want) return {};
  if (want) {
    s.away.push(p.id);
    if (s.over) return {};
    const myTurn = s.phase === 'play' && s.players[s.turn].id === p.id;
    addLog(s, `💤 ${p.name}님 자리 비움${myTurn ? ' — 차례에 카드를 자동으로 냅니다' : ''}`);
    return settle(s, {});
  }
  s.away = s.away.filter((id) => id !== p.id);
  addLog(s, `👋 ${p.name}님이 돌아왔습니다`);
  // 전원 자리 비움으로 멈춰 있었다면 이제 진행
  return settle(s, {});
}

export default {
  id: 'royalletter',
  name: '왕실 밀서',
  emoji: '💌',
  description: '궁정 인물 카드 한 장으로 상대를 떠보고 탈락시키며 여왕의 밀서를 지키는 추리·블러핑 게임',
  category: 'card',
  rules: [
    '각자 카드 1장을 들고 시작합니다. 차례가 되면 1장을 뽑고, 2장 중 1장을 내서 그 효과를 사용합니다.',
    ...VALUES.map((v) => `${v} ${ROLES[v].name}: ${ROLES[v].text}`),
    '덱이 떨어지면 남은 사람 중 숫자가 가장 높은 사람이, 혹은 마지막 생존자가 라운드에 이겨 인장 1개를 받습니다.',
    '목표 인장 수(2인 6 · 3인 5 · 4인 4 · 5~6인 3)를 먼저 모으면 승리! 버린 카드는 모두 공개됩니다.',
  ],
  minPlayers: 2,
  maxPlayers: 6,
  defaultMaxPlayers: 4,
  awaySupport: true,
  options: [
    {
      key: 'length',
      label: '게임 길이',
      choices: [
        { value: 'normal', label: '보통' },
        { value: 'short', label: '짧게 (목표 인장 -2)' },
      ],
      default: 'normal',
    },
  ],

  setup(players, options = {}) {
    const s = {
      players: players.map((p) => ({ id: p.id, name: p.name, hand: [], discards: [], out: false, protected: false, seals: 0, notice: null })),
      target: sealTarget(players.length, options.length),
      round: 0,
      starter: 0,
      turn: 0,
      deck: [],
      burned: null,
      faceUp: [],
      phase: 'play',
      roundResult: null,
      deadline: null,
      last: null,
      away: [],
      over: null,
      log: [],
    };
    startRound(s);
    return s;
  },

  action(s, pid, a) {
    if (pid === null && a?.type === 'away') return handleAway(s, a);
    if (s.over) return { error: '게임이 끝났습니다' };
    if (!a || typeof a !== 'object') return { error: '잘못된 동작입니다' };

    if (pid === null) {
      if (a.type === 'nextRound' && s.phase === 'roundEnd' && a.round === s.round) {
        startRound(s);
        return settle(s, {});
      }
      return { error: '무시된 예약 동작' };
    }

    if (a.type !== 'play') return { error: '알 수 없는 동작입니다' };
    const r = playCard(s, pid, a, false);
    if (r.error) return r;
    return settle(s, r);
  },

  view(s, pid) {
    const me = s.players.find((p) => p.id === pid);
    const comp = deckComposition(s.players.length);
    const remaining = { ...comp };
    for (const p of s.players) for (const c of p.discards) remaining[c.v]--;
    for (const c of s.faceUp) remaining[c.v]--;
    const reveal = s.phase !== 'play';
    const cur = s.players[s.turn];
    return {
      players: s.players.map((p) => ({
        id: p.id,
        name: p.name,
        out: p.out,
        protected: p.protected,
        seals: p.seals,
        discards: p.discards,
        handCount: p.hand.length,
      })),
      myHand: me ? me.hand : null,
      mustPlay7: me && cur?.id === pid ? mustPlaySeven(me.hand) : false,
      notice: me?.notice || null,
      roles: ROLES,
      composition: comp,
      remaining,
      faceUp: s.faceUp,
      deckCount: s.deck.length,
      round: s.round,
      target: s.target,
      phase: s.phase,
      roundResult: reveal ? s.roundResult : null,
      deadline: s.deadline,
      last: s.last,
      away: s.away || [],
      turn: s.turn,
      currentPlayerId: s.phase === 'play' ? cur?.id : null,
      over: s.over,
      log: s.log,
    };
  },
};
