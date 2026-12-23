import { shuffle, addLog, makeDeck, cardLabel } from './util.js';

const cardValue = (c) => c.rank; // A=1 … K=13
const handSum = (h) => h.reduce((a, c) => a + cardValue(c), 0);

function isSet(cards) {
  return (
    cards.length >= 3 &&
    cards.length <= 4 &&
    cards.every((c) => c.rank === cards[0].rank) &&
    new Set(cards.map((c) => c.suit)).size === cards.length
  );
}

function consecutive(cards, aceHigh) {
  if (!cards.every((c) => c.suit === cards[0].suit)) return false;
  const vals = cards.map((c) => (aceHigh && c.rank === 1 ? 14 : c.rank)).sort((a, b) => a - b);
  for (let i = 1; i < vals.length; i++) if (vals[i] !== vals[i - 1] + 1) return false;
  return true;
}

const isRun = (cards) => cards.length >= 3 && (consecutive(cards, false) || consecutive(cards, true));

/** 등록 가능한 조합: 세트(같은 숫자 3~4장), 런(같은 무늬 연속 3장+), 또는 7을 포함한 1~2장 */
export function validGroup(cards) {
  if (isSet(cards) || isRun(cards)) return true;
  if (!cards.some((c) => c.rank === 7)) return false;
  if (cards.length === 1) return true;
  if (cards.length === 2) {
    return cards[0].rank === cards[1].rank || consecutive(cards, false) || consecutive(cards, true);
  }
  return false;
}

function sortGroup(cards) {
  if (cards.every((c) => c.rank === cards[0].rank)) return [...cards].sort((a, b) => a.suit.localeCompare(b.suit));
  const aceHigh = cards.some((c) => c.rank === 13) && !cards.some((c) => c.rank === 2);
  return [...cards].sort((a, b) => (aceHigh && a.rank === 1 ? 14 : a.rank) - (aceHigh && b.rank === 1 ? 14 : b.rank));
}

function takeFromHand(p, ids) {
  if (!Array.isArray(ids) || !ids.length) return null;
  if (new Set(ids).size !== ids.length) return null;
  const cards = ids.map((id) => p.hand.find((c) => c.id === id));
  if (cards.some((c) => !c)) return null;
  return cards;
}

function removeFromHand(p, cards) {
  const ids = new Set(cards.map((c) => c.id));
  p.hand = p.hand.filter((c) => !ids.has(c.id));
}

function win(s, p) {
  const hula = !p.registeredBefore;
  const mult = hula ? 2 : 1;
  const results = s.players.map((q) => ({
    id: q.id,
    name: q.name,
    points: q === p ? 0 : -handSum(q.hand) * mult,
  }));
  results.find((r) => r.id === p.id).points = -results.reduce((a, r) => a + r.points, 0);
  results.sort((a, b) => b.points - a.points);
  s.over = {
    winners: [p.id],
    message: hula ? `🎉 훌라! ${p.name}님이 한 번에 모두 내려놓았습니다! (점수 2배)` : `${p.name}님이 카드를 모두 내려놓아 승리했습니다!`,
    results,
  };
}

function endByPoints(s) {
  const results = s.players.map((q) => ({ id: q.id, name: q.name, points: -handSum(q.hand) }));
  const max = Math.max(...results.map((r) => r.points));
  const winners = results.filter((r) => r.points === max);
  results.sort((a, b) => b.points - a.points);
  s.over = {
    winners: winners.map((w) => w.id),
    message: `카드가 모두 떨어졌습니다. 남은 카드 점수가 가장 낮은 ${winners.map((w) => w.name).join(', ')}님 승리!`,
    results,
  };
}

function endTurn(s, p) {
  if (p.meldedThisTurn) p.registeredBefore = true;
  p.meldedThisTurn = false;
  s.turn = (s.turn + 1) % s.players.length;
  s.phase = 'draw';
}

export default {
  id: 'hula',
  name: '훌라',
  emoji: '🎴',
  description: '카드를 뽑고 버리며 같은 숫자·연속 숫자 조합을 등록해 손패를 비우는 한국식 러미 게임',
  rules: [
    '각자 7장을 받습니다. 차례가 되면 덱 또는 버린 카드 더미 맨 위에서 1장을 가져옵니다.',
    '같은 숫자 3~4장(세트) 또는 같은 무늬 연속 3장 이상(런)을 바닥에 등록할 수 있습니다. 7은 한 장만으로도 등록됩니다.',
    '이미 등록된 조합(남의 것 포함)에 카드를 붙일 수 있습니다.',
    '마지막으로 카드 1장을 버리면 차례가 끝납니다.',
    '땡큐: 다른 사람이 버린 카드로 바로 조합을 완성할 수 있으면, 다음 사람이 카드를 뽑기 전에 [땡큐!]로 가져와 등록하고 내 차례로 만들 수 있습니다.',
    '손패를 모두 비우면 승리! 그 전까지 한 번도 등록하지 않고 한 번에 다 내려놓으면 "훌라"로 점수 2배.',
    '덱이 떨어지면 남은 카드 숫자 합(A=1, J=11, Q=12, K=13)이 가장 낮은 사람이 승리합니다.',
  ],
  minPlayers: 2,
  maxPlayers: 5,
  defaultMaxPlayers: 4,
  options: [],

  setup(players) {
    const deck = shuffle(makeDeck());
    const ps = players.map((p) => ({
      id: p.id,
      name: p.name,
      hand: deck.splice(0, 7),
      registeredBefore: false,
      meldedThisTurn: false,
    }));
    return {
      players: ps,
      deck,
      discard: [deck.pop()],
      melds: [],
      meldSeq: 0,
      turn: 0,
      phase: 'draw',
      lastDiscardBy: null,
      over: null,
      log: [],
    };
  },

  action(s, pid, a) {
    if (s.over) return { error: '게임이 끝났습니다' };
    const me = s.players.find((p) => p.id === pid);
    if (!me) return { error: '참가자가 아닙니다' };

    if (a.type === 'thank') {
      if (s.phase !== 'draw' || !s.lastDiscardBy || s.lastDiscardBy === pid) return { error: '지금은 땡큐를 할 수 없습니다' };
      const discardTop = s.discard[s.discard.length - 1];
      const cards = takeFromHand(me, a.cardIds);
      if (!cards || !discardTop) return { error: '카드를 선택하세요' };
      const group = [...cards, discardTop];
      if (group.length < 3 || !(isSet(group) || isRun(group))) return { error: '버려진 카드와 함께 세트나 런이 되어야 합니다' };
      s.discard.pop();
      removeFromHand(me, cards);
      s.melds.push({ id: ++s.meldSeq, owner: pid, cards: sortGroup(group) });
      s.turn = s.players.indexOf(me);
      s.phase = 'play';
      s.lastDiscardBy = null;
      me.meldedThisTurn = true;
      addLog(s, `🙏 땡큐! ${me.name}님이 ${cardLabel(discardTop)}을(를) 가져가 등록했습니다.`);
      if (!me.hand.length) win(s, me);
      return {};
    }

    const p = s.players[s.turn];
    if (p.id !== pid) return { error: '당신의 차례가 아닙니다' };

    switch (a.type) {
      case 'draw': {
        if (s.phase !== 'draw') return { error: '이미 카드를 가져왔습니다' };
        if (a.from === 'discard') {
          if (!s.discard.length) return { error: '버린 카드가 없습니다' };
          const c = s.discard.pop();
          p.hand.push(c);
          addLog(s, `${p.name}님이 버린 카드 ${cardLabel(c)}을(를) 가져왔습니다.`);
        } else {
          if (!s.deck.length) {
            endByPoints(s);
            return {};
          }
          p.hand.push(s.deck.pop());
          addLog(s, `${p.name}님이 덱에서 카드를 가져왔습니다.`);
        }
        s.phase = 'play';
        s.lastDiscardBy = null;
        return {};
      }
      case 'meld': {
        if (s.phase !== 'play') return { error: '먼저 카드를 가져오세요' };
        const cards = takeFromHand(p, a.cardIds);
        if (!cards || !validGroup(cards)) return { error: '세트·런 또는 7만 등록할 수 있습니다' };
        removeFromHand(p, cards);
        s.melds.push({ id: ++s.meldSeq, owner: pid, cards: sortGroup(cards) });
        p.meldedThisTurn = true;
        addLog(s, `${p.name}님이 ${cards.map(cardLabel).join(' ')} 등록`);
        if (!p.hand.length) win(s, p);
        return {};
      }
      case 'attach': {
        if (s.phase !== 'play') return { error: '먼저 카드를 가져오세요' };
        const meld = s.melds.find((m) => m.id === a.meldId);
        const cards = takeFromHand(p, a.cardIds);
        if (!meld || !cards) return { error: '붙일 카드와 조합을 선택하세요' };
        const merged = [...meld.cards, ...cards];
        if (!validGroup(merged)) return { error: '이 조합에는 붙일 수 없습니다' };
        removeFromHand(p, cards);
        meld.cards = sortGroup(merged);
        p.meldedThisTurn = true;
        addLog(s, `${p.name}님이 ${cards.map(cardLabel).join(' ')}을(를) 붙였습니다.`);
        if (!p.hand.length) win(s, p);
        return {};
      }
      case 'discard': {
        if (s.phase !== 'play') return { error: '먼저 카드를 가져오세요' };
        const cards = takeFromHand(p, [a.cardId]);
        if (!cards) return { error: '버릴 카드를 선택하세요' };
        removeFromHand(p, cards);
        s.discard.push(cards[0]);
        s.lastDiscardBy = pid;
        addLog(s, `${p.name}님이 ${cardLabel(cards[0])}을(를) 버렸습니다.`);
        if (!p.hand.length) {
          win(s, p);
          return {};
        }
        endTurn(s, p);
        return {};
      }
      default:
        return { error: '알 수 없는 동작입니다' };
    }
  },

  view(s, pid) {
    const me = s.players.find((p) => p.id === pid);
    return {
      players: s.players.map((p) => ({ id: p.id, name: p.name, handCount: p.hand.length, registered: p.registeredBefore })),
      myHand: me ? me.hand : null,
      melds: s.melds,
      discardTop: s.discard[s.discard.length - 1] || null,
      discardCount: s.discard.length,
      deckCount: s.deck.length,
      turn: s.turn,
      currentPlayerId: s.players[s.turn]?.id,
      phase: s.phase,
      canThank: !!(me && s.phase === 'draw' && s.lastDiscardBy && s.lastDiscardBy !== pid && s.discard.length),
      lastDiscardBy: s.lastDiscardBy,
      over: s.over,
      log: s.log,
    };
  },
};
