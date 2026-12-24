import { shuffle, addLog } from './util.js';

/** 보석 상인 — 보석 토큰을 모아 카드를 사고, 카드 할인으로 더 비싼 카드를 사는 엔진 빌딩 게임 */

export const COLORS = ['r', 'b', 'g', 'w', 'k'];
export const GOLD = 'y';
export const COLOR_NAME = { r: '루비', b: '사파이어', g: '에메랄드', w: '진주', k: '흑요석', y: '황금' };
const WIN_POINTS = 15;
const MAX_TOKENS = 10;
const MAX_RESERVE = 3;
const MARKET_SIZE = 4;

// 비용 패턴: 인덱스 0 = 카드 자신의 색, 1~4 = 색 순서상 다음 색들. p = 점수
const PATTERNS = {
  1: [
    { c: [0, 1, 1, 1, 1], p: 0 },
    { c: [0, 1, 2, 1, 1], p: 0 },
    { c: [0, 2, 1, 0, 0], p: 0 },
    { c: [0, 0, 2, 0, 2], p: 0 },
    { c: [1, 0, 0, 1, 3], p: 0 },
    { c: [0, 0, 0, 3, 0], p: 0 },
    { c: [0, 2, 0, 1, 2], p: 0 },
    { c: [0, 0, 4, 0, 0], p: 1 },
  ],
  2: [
    { c: [0, 2, 2, 3, 0], p: 1 },
    { c: [2, 3, 0, 0, 3], p: 1 },
    { c: [0, 0, 4, 2, 1], p: 2 },
    { c: [0, 5, 0, 0, 0], p: 2 },
    { c: [0, 0, 3, 0, 5], p: 2 },
    { c: [6, 0, 0, 0, 0], p: 3 },
  ],
  3: [
    { c: [0, 3, 3, 5, 3], p: 3 },
    { c: [0, 0, 7, 0, 0], p: 4 },
    { c: [3, 6, 0, 0, 3], p: 4 },
    { c: [3, 0, 0, 0, 7], p: 5 },
  ],
};

/** 단계1 40장, 단계2 30장, 단계3 20장 */
export function makeCards() {
  const cards = [];
  for (const tier of [1, 2, 3]) {
    COLORS.forEach((color, ci) => {
      PATTERNS[tier].forEach((pat, pi) => {
        const cost = {};
        for (let k = 0; k < 5; k++) {
          // 패턴마다 회전 간격을 달리해 색 조합이 겹치지 않게
          const off = k === 0 ? 0 : ((k - 1 + pi) % 4) + 1;
          const col = COLORS[(ci + off) % 5];
          if (pat.c[k]) cost[col] = (cost[col] || 0) + pat.c[k];
        }
        cards.push({ id: `t${tier}-${color}${pi}`, tier, color, points: pat.p, cost });
      });
    });
  }
  return cards;
}

const PATRON_NAMES = ['항구의 선주', '은빛 탑의 학자', '사막의 대상단장', '북부의 영주', '왕실 금고지기', '떠돌이 연금술사', '등대지기 노부인', '빙하 수도원장', '붉은 깃발 함장', '꽃시장 조합장'];

export function makePatrons() {
  const out = [];
  for (let i = 0; i < 5; i++) {
    out.push({ id: `pt${i}`, name: PATRON_NAMES[i], points: 3, req: { [COLORS[i]]: 4, [COLORS[(i + 1) % 5]]: 4 } });
  }
  for (let i = 0; i < 5; i++) {
    out.push({ id: `pt${i + 5}`, name: PATRON_NAMES[i + 5], points: 3, req: { [COLORS[i]]: 3, [COLORS[(i + 2) % 5]]: 3, [COLORS[(i + 4) % 5]]: 3 } });
  }
  return out;
}

const emptyTokens = () => ({ r: 0, b: 0, g: 0, w: 0, k: 0, y: 0 });
const tokenTotal = (t) => Object.values(t).reduce((a, b) => a + b, 0);

export function bonuses(p) {
  const b = { r: 0, b: 0, g: 0, w: 0, k: 0 };
  for (const c of p.cards) b[c.color]++;
  return b;
}

export const points = (p) => p.cards.reduce((a, c) => a + c.points, 0) + p.patrons.reduce((a, t) => a + t.points, 0);

/** 지불 계산: { pay: {color:n, y:n} } 또는 null(살 수 없음) */
export function payment(p, card) {
  const bon = bonuses(p);
  const pay = emptyTokens();
  let short = 0;
  for (const col of COLORS) {
    const need = Math.max(0, (card.cost[col] || 0) - bon[col]);
    const use = Math.min(need, p.tokens[col]);
    pay[col] = use;
    short += need - use;
  }
  if (short > p.tokens.y) return null;
  pay.y = short;
  return pay;
}

function refillMarket(s, tier) {
  const m = s.market[tier];
  for (let i = 0; i < MARKET_SIZE; i++) {
    if (!m[i] && s.decks[tier].length) m[i] = s.decks[tier].pop();
  }
}

function results(s) {
  return [...s.players]
    .sort((a, b) => points(b) - points(a) || a.cards.length - b.cards.length)
    .map((p) => ({ id: p.id, name: p.name, points: `${points(p)}점 (카드 ${p.cards.length})` }));
}

function finishGame(s) {
  const best = Math.max(...s.players.map(points));
  let top = s.players.filter((p) => points(p) === best);
  const fewest = Math.min(...top.map((p) => p.cards.length));
  top = top.filter((p) => p.cards.length === fewest);
  s.over = {
    winners: top.map((p) => p.id),
    message: `${top.map((p) => p.name).join(', ')}님 승리! (${best}점)`,
    results: results(s),
  };
  addLog(s, `🏁 ${s.over.message}`);
}

function canAct(s, p) {
  if (COLORS.some((c) => s.bank[c] > 0)) return true;
  if (p.reserved.length < MAX_RESERVE && [1, 2, 3].some((t) => s.decks[t].length || s.market[t].some(Boolean))) return true;
  const all = [...p.reserved, ...[1, 2, 3].flatMap((t) => s.market[t].filter(Boolean))];
  return all.some((c) => payment(p, c));
}

function endTurn(s) {
  const p = s.players[s.turn];
  if (tokenTotal(p.tokens) > MAX_TOKENS) {
    s.phase = 'discard';
    return;
  }
  s.phase = 'play';
  // 후원자 방문 (조건을 만족하는 첫 후원자 1명)
  const bon = bonuses(p);
  const pi = s.patrons.findIndex((t) => Object.entries(t.req).every(([c, n]) => bon[c] >= n));
  if (pi >= 0) {
    const t = s.patrons.splice(pi, 1)[0];
    p.patrons.push(t);
    addLog(s, `🎩 ${t.name}이(가) ${p.name}님을 방문했습니다! (+${t.points}점)`);
  }
  if (!s.finalRound && points(p) >= WIN_POINTS) {
    s.finalRound = true;
    addLog(s, `🔔 ${p.name}님이 ${WIN_POINTS}점에 도달! 이번 라운드가 마지막입니다.`);
  }
  nextTurn(s);
}

const isAway = (s, id) => (s.away || []).includes(id);

/** 다음 차례로 넘김. 자리 비움 플레이어는 (아무 행동 없이) 건너뛴다. 마지막 라운드 판정은 좌석 0 을 지날 때. */
function nextTurn(s) {
  const n = s.players.length;
  const skippedAway = [];
  for (let guard = 0; guard <= n; guard++) {
    s.turn = (s.turn + 1) % n;
    if (s.turn === 0 && s.finalRound) return finishGame(s);
    const q = s.players[s.turn];
    if (isAway(s, q.id)) {
      if (!skippedAway.includes(q.name)) skippedAway.push(q.name);
      continue;
    }
    if (skippedAway.length) addLog(s, `💤 ${skippedAway.join(', ')}님 자리 비움 — 건너뜁니다`);
    if (canAct(s, q)) return;
    addLog(s, `${q.name}님은 할 수 있는 행동이 없어 건너뜁니다.`);
  }
  // 자리 비움이 아닌 사람 중 행동할 수 있는 사람이 없음: 자리 비움 중 행동 가능한 사람이 있으면 복귀를 기다리며 멈춤
  for (let k = 1; k <= n; k++) {
    const i = (s.turn + k) % n;
    const q = s.players[i];
    if (isAway(s, q.id) && canAct(s, q)) {
      s.turn = i;
      return;
    }
  }
  finishGame(s);
}

/** 초과 토큰 자동 반납: 가장 많이 가진 일반 보석부터(동수면 색 순서) 1개씩, 일반 보석이 없으면 황금 */
function autoDiscard(s, p) {
  const give = emptyTokens();
  let excess = tokenTotal(p.tokens) - MAX_TOKENS;
  while (excess > 0) {
    let col = null;
    for (const c of COLORS) if (p.tokens[c] > 0 && (col === null || p.tokens[c] > p.tokens[col])) col = c;
    if (col === null) col = GOLD;
    p.tokens[col]--;
    s.bank[col]++;
    give[col]++;
    excess--;
  }
  return give;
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
    if (s.players[s.turn].id !== p.id) {
      addLog(s, `💤 ${p.name}님 자리 비움`);
      return {};
    }
    if (s.phase === 'discard') {
      const give = autoDiscard(s, p);
      addLog(s, `💤 ${p.name}님 자리 비움 — 초과 토큰 자동 반납: ${fmtTokens(give)}`);
      endTurn(s);
      return {};
    }
    addLog(s, `💤 ${p.name}님 자리 비움 — 차례를 건너뜁니다`);
    nextTurn(s);
    return {};
  }
  s.away = s.away.filter((id) => id !== p.id);
  addLog(s, `👋 ${p.name}님이 돌아왔습니다`);
  // 전원 자리 비움 등으로 다른 자리 비움 플레이어 차례에 멈춰 있었다면 다시 진행
  if (!s.over && isAway(s, s.players[s.turn].id)) nextTurn(s);
  return {};
}

function findCard(s, p, cardId) {
  for (const t of [1, 2, 3]) {
    const i = s.market[t].findIndex((c) => c && c.id === cardId);
    if (i >= 0) return { card: s.market[t][i], where: 'market', tier: t, index: i };
  }
  const ri = p.reserved.findIndex((c) => c.id === cardId);
  if (ri >= 0) return { card: p.reserved[ri], where: 'reserved', index: ri };
  return null;
}

const fmtTokens = (t) =>
  [...COLORS, GOLD]
    .filter((c) => t[c])
    .map((c) => `${COLOR_NAME[c]}${t[c] > 1 ? '×' + t[c] : ''}`)
    .join(', ');

export default {
  id: 'gems',
  name: '보석 상인',
  emoji: '💎',
  description: '보석을 모아 광산·공방 카드를 사고, 할인으로 더 큰 거래를 노리는 엔진 빌딩 게임',
  category: 'card',
  rules: [
    '차례마다 하나: 서로 다른 보석 3개 가져오기 / 같은 보석 2개 가져오기(그 보석이 4개 이상 남았을 때) / 카드 1장 예약 / 카드 1장 구매.',
    '예약: 공개된 카드나 덱 맨 위 카드를 손에 보관하고 황금(와일드) 1개를 받습니다. 예약은 최대 3장.',
    '구매: 가진 카드의 보석 색만큼 비용이 할인됩니다. 모자란 보석은 황금으로 대신 낼 수 있습니다.',
    `차례가 끝날 때 토큰이 ${MAX_TOKENS}개를 넘으면 ${MAX_TOKENS}개가 되도록 반납합니다.`,
    '후원자: 특정 색 카드 조합을 모으면 차례 끝에 자동으로 방문해 3점을 줍니다.',
    `누군가 ${WIN_POINTS}점에 도달하면 그 라운드를 끝까지 진행하고, 최고점이 승리합니다 (동점이면 카드가 적은 쪽).`,
  ],
  minPlayers: 2,
  maxPlayers: 4,
  defaultMaxPlayers: 4,
  awaySupport: true,
  options: [],

  setup(players) {
    const n = players.length;
    const per = n === 2 ? 4 : n === 3 ? 5 : 7;
    const bank = { r: per, b: per, g: per, w: per, k: per, y: 5 };
    const all = makeCards();
    const decks = { 1: [], 2: [], 3: [] };
    for (const t of [1, 2, 3]) decks[t] = shuffle(all.filter((c) => c.tier === t));
    const s = {
      players: players.map((p) => ({ id: p.id, name: p.name, tokens: emptyTokens(), cards: [], reserved: [], patrons: [] })),
      bank,
      decks,
      market: { 1: [], 2: [], 3: [] },
      patrons: shuffle(makePatrons()).slice(0, n + 1),
      turn: 0,
      phase: 'play',
      finalRound: false,
      away: [],
      last: null,
      over: null,
      log: [],
    };
    for (const t of [1, 2, 3]) {
      s.market[t] = [null, null, null, null];
      refillMarket(s, t);
    }
    addLog(s, '💎 보석 상인 게임 시작!');
    return s;
  },

  action(s, pid, a) {
    if (pid === null && a?.type === 'away') return handleAway(s, a);
    if (s.over) return { error: '게임이 끝났습니다' };
    if (!a || typeof a !== 'object') return { error: '잘못된 동작입니다' };
    const p = s.players[s.turn];
    if (!p || p.id !== pid) return { error: '당신의 차례가 아닙니다' };

    if (s.phase === 'discard') {
      if (a.type !== 'discard') return { error: '먼저 토큰을 반납하세요' };
      const excess = tokenTotal(p.tokens) - MAX_TOKENS;
      const give = emptyTokens();
      let sum = 0;
      for (const c of [...COLORS, GOLD]) {
        const v = a.tokens?.[c] ?? 0;
        if (!Number.isInteger(v) || v < 0 || v > p.tokens[c]) return { error: '잘못된 반납 수량입니다' };
        give[c] = v;
        sum += v;
      }
      if (sum !== excess) return { error: `정확히 ${excess}개를 반납해야 합니다` };
      for (const c of [...COLORS, GOLD]) {
        p.tokens[c] -= give[c];
        s.bank[c] += give[c];
      }
      addLog(s, `${p.name}님이 토큰을 반납했습니다: ${fmtTokens(give)}`);
      endTurn(s);
      return {};
    }

    if (a.type === 'take3') {
      const cols = Array.isArray(a.colors) ? a.colors : [];
      if (cols.length < 1 || cols.length > 3 || new Set(cols).size !== cols.length) return { error: '서로 다른 보석을 고르세요' };
      if (cols.some((c) => !COLORS.includes(c))) return { error: '잘못된 보석입니다' };
      if (cols.some((c) => s.bank[c] < 1)) return { error: '남아 있지 않은 보석입니다' };
      const avail = COLORS.filter((c) => s.bank[c] > 0).length;
      if (cols.length < Math.min(3, avail)) return { error: '서로 다른 보석 3개를 고르세요' };
      for (const c of cols) {
        s.bank[c]--;
        p.tokens[c]++;
      }
      s.last = { pid, type: 'take', colors: cols };
      addLog(s, `${p.name}: ${cols.map((c) => COLOR_NAME[c]).join(', ')} 가져옴`);
      endTurn(s);
      return {};
    }

    if (a.type === 'take2') {
      if (!COLORS.includes(a.color)) return { error: '잘못된 보석입니다' };
      if (s.bank[a.color] < 4) return { error: '4개 이상 남은 보석만 2개 가져올 수 있습니다' };
      s.bank[a.color] -= 2;
      p.tokens[a.color] += 2;
      s.last = { pid, type: 'take', colors: [a.color, a.color] };
      addLog(s, `${p.name}: ${COLOR_NAME[a.color]} 2개 가져옴`);
      endTurn(s);
      return {};
    }

    if (a.type === 'reserve') {
      if (p.reserved.length >= MAX_RESERVE) return { error: `예약은 최대 ${MAX_RESERVE}장입니다` };
      let card;
      if (a.cardId != null) {
        const f = findCard(s, p, a.cardId);
        if (!f || f.where !== 'market') return { error: '공개된 카드만 예약할 수 있습니다' };
        card = f.card;
        s.market[f.tier][f.index] = null;
        refillMarket(s, f.tier);
        p.reserved.push({ ...card, blind: false });
        addLog(s, `${p.name}님이 ${COLOR_NAME[card.color]} 카드(${card.points}점)를 예약했습니다.`);
      } else {
        const t = Number(a.tier);
        if (![1, 2, 3].includes(t)) return { error: '잘못된 단계입니다' };
        if (!s.decks[t].length) return { error: '덱이 비었습니다' };
        card = s.decks[t].pop();
        p.reserved.push({ ...card, blind: true });
        addLog(s, `${p.name}님이 단계 ${t} 덱 맨 위 카드를 몰래 예약했습니다.`);
      }
      if (s.bank.y > 0) {
        s.bank.y--;
        p.tokens.y++;
      }
      s.last = { pid, type: 'reserve', cardId: a.cardId ?? null };
      endTurn(s);
      return {};
    }

    if (a.type === 'buy') {
      const f = findCard(s, p, a.cardId);
      if (!f) return { error: '살 수 없는 카드입니다' };
      const pay = payment(p, f.card);
      if (!pay) return { error: '보석이 부족합니다' };
      for (const c of [...COLORS, GOLD]) {
        p.tokens[c] -= pay[c];
        s.bank[c] += pay[c];
      }
      const { blind, ...card } = f.card;
      if (f.where === 'market') {
        s.market[f.tier][f.index] = null;
        refillMarket(s, f.tier);
      } else p.reserved.splice(f.index, 1);
      p.cards.push(card);
      s.last = { pid, type: 'buy', cardId: card.id };
      addLog(s, `${p.name}님이 ${COLOR_NAME[card.color]} 카드(${card.points}점)를 샀습니다${tokenTotal(pay) ? ` — ${fmtTokens(pay)}` : ' (무료)'}.`);
      endTurn(s);
      return {};
    }

    return { error: '알 수 없는 동작입니다' };
  },

  view(s, pid) {
    const cur = s.players[s.turn];
    return {
      players: s.players.map((p) => ({
        id: p.id,
        name: p.name,
        tokens: p.tokens,
        tokenCount: tokenTotal(p.tokens),
        bonuses: bonuses(p),
        cardCount: p.cards.length,
        points: points(p),
        patrons: p.patrons,
        reserved: p.id === pid ? p.reserved : p.reserved.map((c) => (c.blind ? { hidden: true, tier: c.tier } : c)),
      })),
      bank: s.bank,
      market: s.market,
      deckCounts: { 1: s.decks[1].length, 2: s.decks[2].length, 3: s.decks[3].length },
      patrons: s.patrons,
      phase: s.phase,
      excess: s.phase === 'discard' ? tokenTotal(cur.tokens) - MAX_TOKENS : 0,
      finalRound: s.finalRound,
      away: s.away || [],
      last: s.last,
      turn: s.turn,
      currentPlayerId: cur?.id,
      winPoints: WIN_POINTS,
      maxTokens: MAX_TOKENS,
      maxReserve: MAX_RESERVE,
      over: s.over,
      log: s.log,
    };
  },
};
