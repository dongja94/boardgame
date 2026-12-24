import { shuffle, addLog, makeDeck, optionChoices } from './util.js';

const HAND_NAMES = ['하이카드', '원페어', '투페어', '트리플', '스트레이트', '플러시', '풀하우스', '포카드', '스트레이트 플러시'];
const rv = (r) => (r === 1 ? 14 : r);

export function eval5(cards) {
  const vals = cards.map((c) => rv(c.rank)).sort((a, b) => b - a);
  const flush = cards.every((c) => c.suit === cards[0].suit);
  let straightHigh = 0;
  if (new Set(vals).size === 5) {
    if (vals[0] - vals[4] === 4) straightHigh = vals[0];
    else if (vals.join() === '14,5,4,3,2') straightHigh = 5;
  }
  const counts = new Map();
  for (const v of vals) counts.set(v, (counts.get(v) || 0) + 1);
  const groups = [...counts].map(([v, c]) => ({ v, c })).sort((a, b) => b.c - a.c || b.v - a.v);
  const g = groups.map((x) => x.v);
  if (straightHigh && flush) return [8, straightHigh];
  if (groups[0].c === 4) return [7, ...g];
  if (groups[0].c === 3 && groups[1].c === 2) return [6, ...g];
  if (flush) return [5, ...vals];
  if (straightHigh) return [4, straightHigh];
  if (groups[0].c === 3) return [3, ...g];
  if (groups[0].c === 2 && groups[1].c === 2) return [2, ...g];
  if (groups[0].c === 2) return [1, ...g];
  return [0, ...vals];
}

export function cmpScore(a, b) {
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const d = (a[i] ?? 0) - (b[i] ?? 0);
    if (d) return d;
  }
  return 0;
}

export function bestHand(cards) {
  let best = null;
  let bestCards = null;
  const n = cards.length;
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const five = cards.filter((_, k) => k !== i && k !== j);
      if (five.length !== 5) continue;
      const sc = eval5(five);
      if (!best || cmpScore(sc, best) > 0) {
        best = sc;
        bestCards = five;
      }
    }
  }
  if (n === 5) {
    best = eval5(cards);
    bestCards = cards;
  }
  const name = best[0] === 8 && best[1] === 14 ? '로열 스트레이트 플러시' : HAND_NAMES[best[0]];
  return { score: best, cards: bestCards, name };
}

const canAct = (p) => !p.out && !p.folded && !p.allIn;
const isAway = (s, id) => !!s.away?.includes(id);
const inHand = (p) => !p.out && !p.folded;

function nextIdx(s, from, pred) {
  const n = s.players.length;
  for (let k = 1; k <= n; k++) {
    const i = (((from + k) % n) + n) % n;
    if (pred(s.players[i], i)) return i;
  }
  return -1;
}

function put(p, amt) {
  const a = Math.max(0, Math.min(amt, p.chips));
  p.chips -= a;
  p.bet += a;
  p.total += a;
  if (p.chips === 0) p.allIn = true;
  return a;
}

function startHand(s) {
  for (const p of s.players) if (p.chips <= 0) p.out = true;
  const alive = s.players.filter((p) => !p.out);
  if (alive.length < 2) {
    s.street = 'done';
    s.over = {
      winners: alive.map((p) => p.id),
      message: alive.length ? `${alive[0].name}님이 모든 칩을 차지했습니다!` : '게임 종료',
      results: [...s.players].map((p) => ({ id: p.id, name: p.name, points: p.chips })).sort((a, b) => b.points - a.points),
    };
    return {};
  }
  // 자리 비움 중인 사람은 이번 판에 앉아서 쉼 (카드·블라인드 없음). 참여자가 2명 미만이면 복귀를 기다린다.
  const seated = (p) => !p.out && !isAway(s, p.id);
  const players = alive.filter(seated);
  if (players.length < 2) {
    s.street = 'done';
    s.turn = -1;
    s.toAct = [];
    if (!s.waiting) addLog(s, '💤 자리 비움 인원이 많아 다음 판을 시작할 수 없습니다 — 복귀를 기다립니다');
    s.waiting = true;
    return {};
  }
  s.waiting = false;
  s.handNo++;
  s.deck = shuffle(makeDeck());
  s.community = [];
  s.results = null;
  s.street = 'preflop';
  for (const p of s.players) {
    p.hand = [];
    p.bet = 0;
    p.total = 0;
    p.folded = !seated(p);
    p.allIn = false;
    p.lastAction = p.out || seated(p) ? '' : '💤 쉬는 중';
  }
  s.dealer = nextIdx(s, s.dealer, seated);
  for (let r = 0; r < 2; r++) for (const p of players) p.hand.push(s.deck.pop());
  const heads = players.length === 2;
  const sbI = heads ? s.dealer : nextIdx(s, s.dealer, seated);
  const bbI = nextIdx(s, sbI, seated);
  put(s.players[sbI], s.sb);
  s.players[sbI].lastAction = 'SB';
  put(s.players[bbI], s.bb);
  s.players[bbI].lastAction = 'BB';
  s.currentBet = s.bb;
  s.minRaise = s.bb;
  s.toAct = s.players.filter(canAct).map((p) => p.id);
  addLog(s, `── ${s.handNo}번째 판 시작 (딜러: ${s.players[s.dealer].name}) ──`);
  return progress(s, bbI);
}

/** 판 진행 중 차례가 자리 비운 사람에게 오면 자동 처리: 낼 칩이 없으면 체크, 있으면 폴드 */
function autoAct(s, p) {
  const toCall = s.currentBet - p.bet;
  if (toCall > 0) {
    p.folded = true;
    p.lastAction = '폴드';
  } else p.lastAction = '체크';
  s.toAct = s.toAct.filter((id) => id !== p.id);
  addLog(s, `💤 ${p.name}: ${p.lastAction} (자리 비움)`);
}

function progress(s, fromIdx) {
  let r = progressRaw(s, fromIdx);
  // 매 단계 최대 n번 자동 처리 → 4단계 × n 이내에 끝남
  for (let guard = 0; guard < s.players.length * 6 + 6; guard++) {
    if (s.over || s.street === 'done') return r;
    const p = s.players[s.turn];
    if (!p || !isAway(s, p.id)) return r;
    autoAct(s, p);
    r = progressRaw(s, s.turn);
  }
  return r;
}

function progressRaw(s, fromIdx) {
  const live = s.players.filter(inHand);
  if (live.length === 1) return awardUncontested(s, live[0]);
  const actors = s.players.filter(canAct);
  if (actors.length === 0) s.toAct = [];
  if (actors.length === 1 && actors[0].bet >= s.currentBet) s.toAct = [];
  if (s.toAct.length === 0) return endRound(s);
  s.turn = nextIdx(s, fromIdx, (p) => s.toAct.includes(p.id));
  return {};
}

function endRound(s) {
  for (;;) {
    for (const p of s.players) p.bet = 0;
    s.currentBet = 0;
    s.minRaise = s.bb;
    if (s.street === 'river') return showdown(s);
    if (s.street === 'preflop') {
      s.community.push(s.deck.pop(), s.deck.pop(), s.deck.pop());
      s.street = 'flop';
    } else if (s.street === 'flop') {
      s.community.push(s.deck.pop());
      s.street = 'turn';
    } else {
      s.community.push(s.deck.pop());
      s.street = 'river';
    }
    const actors = s.players.filter(canAct);
    if (actors.length >= 2) {
      for (const p of actors) p.lastAction = '';
      s.toAct = actors.map((p) => p.id);
      s.turn = nextIdx(s, s.dealer, (p) => s.toAct.includes(p.id));
      return {};
    }
  }
}

function buildPots(s) {
  const contrib = s.players.filter((p) => p.total > 0);
  const levels = [...new Set(contrib.map((p) => p.total))].sort((a, b) => a - b);
  let prev = 0;
  const pots = [];
  for (const lvl of levels) {
    let amount = 0;
    for (const p of contrib) amount += Math.min(p.total, lvl) - Math.min(p.total, prev);
    prev = lvl;
    if (!amount) continue;
    let eligible = contrib.filter((p) => p.total >= lvl && inHand(p)).map((p) => p.id);
    const last = pots[pots.length - 1];
    if (!eligible.length) {
      if (last) {
        last.amount += amount;
        continue;
      }
      eligible = s.players.filter(inHand).map((p) => p.id);
    }
    if (last && last.eligible.join() === eligible.join()) last.amount += amount;
    else pots.push({ amount, eligible });
  }
  return pots;
}

function seatOrder(s, ids) {
  const n = s.players.length;
  const pos = (id) => {
    const i = s.players.findIndex((p) => p.id === id);
    return (i - s.dealer - 1 + n * 2) % n;
  };
  return [...ids].sort((a, b) => pos(a) - pos(b));
}

function showdown(s) {
  s.street = 'showdown';
  const live = s.players.filter(inHand);
  const evals = {};
  for (const p of live) evals[p.id] = bestHand([...p.hand, ...s.community]);
  const potResults = [];
  for (const pot of buildPots(s)) {
    let best = null;
    let winners = [];
    for (const id of pot.eligible) {
      const c = best ? cmpScore(evals[id].score, best) : 1;
      if (c > 0) {
        best = evals[id].score;
        winners = [id];
      } else if (c === 0) winners.push(id);
    }
    winners = seatOrder(s, winners);
    const share = Math.floor(pot.amount / winners.length);
    let rem = pot.amount - share * winners.length;
    for (const id of winners) {
      const p = s.players.find((q) => q.id === id);
      p.chips += share + (rem > 0 ? 1 : 0);
      if (rem > 0) rem--;
    }
    potResults.push({ amount: pot.amount, winners, handName: evals[winners[0]].name });
  }
  s.results = {
    showdown: true,
    pots: potResults,
    hands: Object.fromEntries(
      live.map((p) => [p.id, { cards: p.hand, name: evals[p.id].name, best: evals[p.id].cards.map((c) => c.id) }])
    ),
  };
  for (const r of potResults) {
    const names = r.winners.map((id) => s.players.find((p) => p.id === id).name).join(', ');
    addLog(s, `🏆 ${names}님이 ${r.handName}(으)로 ${r.amount}칩 획득`);
  }
  return finishHand(s);
}

function awardUncontested(s, w) {
  const amount = s.players.reduce((a, p) => a + p.total, 0);
  w.chips += amount;
  s.results = { showdown: false, pots: [{ amount, winners: [w.id], handName: null }], hands: {} };
  addLog(s, `🏆 ${w.name}님이 ${amount}칩 획득 (모두 폴드)`);
  return finishHand(s);
}

function finishHand(s) {
  s.street = 'done';
  s.turn = -1;
  s.toAct = [];
  const alive = s.players.filter((p) => p.chips > 0);
  if (alive.length < 2) {
    s.over = {
      winners: alive.map((p) => p.id),
      message: alive.length ? `${alive[0].name}님이 모든 칩을 차지했습니다!` : '게임 종료',
      results: [...s.players].map((p) => ({ id: p.id, name: p.name, points: p.chips })).sort((a, b) => b.points - a.points),
    };
    return {};
  }
  return { after: { ms: 8000, action: { type: 'nextHand' } } };
}

export default {
  id: 'poker',
  name: '텍사스 홀덤',
  emoji: '♠️',
  category: 'card',
  description: '개인 카드 2장과 공용 카드 5장으로 최고의 패를 만들어 칩을 따는 포커',
  rules: [
    '각자 카드 2장을 받고, 바닥에 공용 카드 5장(플랍 3장 → 턴 1장 → 리버 1장)이 차례로 깔립니다.',
    '매 단계마다 체크 / 벳·레이즈 / 콜 / 폴드 / 올인 중 하나를 선택합니다.',
    '딜러 왼쪽 두 사람이 스몰·빅 블라인드를 강제로 냅니다.',
    '마지막까지 남은 사람들 중 7장 중 5장으로 가장 높은 패를 만든 사람이 팟을 가져갑니다.',
    '패 순위: 스트레이트 플러시 > 포카드 > 풀하우스 > 플러시 > 스트레이트 > 트리플 > 투페어 > 원페어 > 하이카드',
    '칩을 모두 잃으면 탈락, 마지막 한 명이 남으면 게임이 끝납니다.',
  ],
  awaySupport: true,
  minPlayers: 2,
  maxPlayers: 8,
  defaultMaxPlayers: 6,
  options: [
    { key: 'chips', label: '시작 칩', choices: optionChoices([500, 1000, 2000, 5000], (v) => `${v}칩`), default: 1000 },
    { key: 'blinds', label: '블라인드', choices: optionChoices(['5/10', '10/20', '25/50', '50/100']), default: '10/20' },
  ],

  setup(players, o) {
    const [sb, bb] = String(o.blinds || '10/20').split('/').map(Number);
    const s = {
      players: players.map((p) => ({
        id: p.id,
        name: p.name,
        chips: Number(o.chips) || 1000,
        hand: [],
        bet: 0,
        total: 0,
        folded: false,
        allIn: false,
        out: false,
        lastAction: '',
      })),
      sb,
      bb,
      dealer: -1,
      handNo: 0,
      deck: [],
      community: [],
      street: 'preflop',
      turn: -1,
      currentBet: 0,
      minRaise: bb,
      toAct: [],
      results: null,
      away: [],
      waiting: false,
      over: null,
      log: [],
    };
    startHand(s);
    return s;
  },

  action(s, pid, a) {
    if (s.over) return { error: '게임이 끝났습니다' };
    if (a.type === 'nextHand') {
      if (s.street !== 'done') return { error: '아직 판이 진행 중입니다' };
      return startHand(s);
    }
    if (pid === null && a?.type === 'away') {
      const q = s.players.find((x) => x.id === a.pid);
      if (!q) return { error: '참가자가 아닙니다' };
      s.away ||= [];
      const away = !!a.away;
      if (isAway(s, q.id) === away) return {};
      if (away) {
        s.away.push(q.id);
        addLog(s, `💤 ${q.name}님 자리 비움 — 다음 판부터 쉬고, 이번 판 차례는 자동 체크/폴드합니다`);
        // 지금 그 사람 차례라면 즉시 자동 처리
        if (s.street !== 'done' && s.players[s.turn]?.id === q.id) {
          autoAct(s, q);
          return progress(s, s.turn);
        }
        return {};
      }
      s.away = s.away.filter((id) => id !== q.id);
      addLog(s, `🙋 ${q.name}님 복귀 — 다음 판부터 참여합니다`);
      // 인원이 모자라 멈춰 있었다면 바로 새 판 시작
      if (s.street === 'done' && s.waiting) return startHand(s);
      return {};
    }
    if (s.street === 'done') return { error: '다음 판을 기다리는 중입니다' };
    const p = s.players[s.turn];
    if (!p || p.id !== pid) return { error: '당신의 차례가 아닙니다' };
    const toCall = s.currentBet - p.bet;

    const reopen = () => {
      s.toAct = s.players.filter((q) => canAct(q) && q.id !== p.id).map((q) => q.id);
    };
    const allIn = () => {
      const newBet = p.bet + p.chips;
      put(p, p.chips);
      if (newBet > s.currentBet) {
        const inc = newBet - s.currentBet;
        if (inc >= s.minRaise) s.minRaise = inc;
        s.currentBet = newBet;
        reopen();
      }
      p.lastAction = '올인';
    };

    switch (a.type) {
      case 'fold':
        p.folded = true;
        p.lastAction = '폴드';
        break;
      case 'check':
        if (toCall > 0) return { error: '콜 또는 폴드를 해야 합니다' };
        p.lastAction = '체크';
        break;
      case 'call':
        if (toCall <= 0) return { error: '체크할 수 있습니다' };
        put(p, toCall);
        p.lastAction = p.allIn ? '올인' : '콜';
        break;
      case 'raise': {
        const to = Math.floor(Number(a.amount));
        if (!Number.isFinite(to)) return { error: '금액이 올바르지 않습니다' };
        if (to >= p.bet + p.chips) {
          allIn();
          break;
        }
        const minTo = s.currentBet + s.minRaise;
        if (to < minTo) return { error: `최소 ${minTo}까지 올려야 합니다` };
        const wasBet = s.currentBet === 0;
        put(p, to - p.bet);
        s.minRaise = to - s.currentBet;
        s.currentBet = to;
        reopen();
        p.lastAction = `${wasBet ? '벳' : '레이즈'} ${to}`;
        break;
      }
      case 'allin':
        if (p.chips <= 0) return { error: '칩이 없습니다' };
        allIn();
        break;
      default:
        return { error: '알 수 없는 동작입니다' };
    }
    s.toAct = s.toAct.filter((id) => id !== p.id);
    addLog(s, `${p.name}: ${p.lastAction}`);
    return progress(s, s.turn);
  },

  view(s, pid) {
    const me = s.players.find((p) => p.id === pid);
    const reveal = (id) => id === pid || (s.results?.showdown && s.results.hands[id]);
    return {
      players: s.players.map((p, i) => ({
        id: p.id,
        name: p.name,
        chips: p.chips,
        bet: p.bet,
        total: p.total,
        folded: p.folded,
        allIn: p.allIn,
        out: p.out,
        lastAction: p.lastAction,
        isDealer: i === s.dealer,
        cardCount: p.hand.length,
        hand: reveal(p.id) ? p.hand : null,
      })),
      community: s.community,
      pot: s.players.reduce((a, p) => a + p.total, 0),
      street: s.street,
      currentPlayerId: s.players[s.turn]?.id ?? null,
      currentBet: s.currentBet,
      sb: s.sb,
      bb: s.bb,
      handNo: s.handNo,
      away: s.away || [],
      waiting: !!s.waiting,
      results: s.results,
      over: s.over,
      log: s.log,
      me: me
        ? {
            toCall: Math.max(0, s.currentBet - me.bet),
            minRaiseTo: Math.min(s.currentBet + s.minRaise, me.bet + me.chips),
            maxTo: me.bet + me.chips,
          }
        : null,
    };
  },
};
