import { shuffle, addLog, makeDeck, cardLabel, SUIT_NAME } from './util.js';

const SUITS = ['S', 'H', 'D', 'C'];
const BANKRUPT = 20;

export function attackPower(c) {
  if (c.joker) return c.joker === 'color' ? 7 : 5;
  if (c.rank === 1) return c.suit === 'S' ? 5 : 3;
  if (c.rank === 2) return 2;
  return 0;
}

const isSpecial = (c) => c.joker || [1, 2, 7, 11, 12, 13].includes(c.rank);
const top = (s) => s.discard[s.discard.length - 1];
const alive = (s) => s.players.filter((p) => !p.out);

export function canPlay(s, c) {
  const t = top(s);
  if (s.attack > 0) {
    const pw = attackPower(c);
    if (!pw || pw < s.attackPower) return false;
    if (c.joker || t.joker) return true;
    return c.suit === s.suit || c.rank === t.rank;
  }
  if (c.joker || t.joker || !s.suit) return true;
  return c.suit === s.suit || c.rank === t.rank;
}

function refill(s) {
  if (s.deck.length) return;
  const t = s.discard.pop();
  s.deck = shuffle(s.discard);
  s.discard = [t];
}

function drawCards(s, p, n) {
  let got = 0;
  for (let i = 0; i < n; i++) {
    refill(s);
    if (!s.deck.length) break;
    p.hand.push(s.deck.pop());
    got++;
  }
  return got;
}

const isAway = (s, id) => !!s.away?.includes(id);

/** 이탈자가 차례에 걸렸을 때: 쌓인 공격이 있으면 대신 받고(먹고) 넘어간다. 게임이 끝나면 true */
function awayPenalty(s, p) {
  if (s.attack <= 0) return false;
  const got = drawCards(s, p, s.attack);
  addLog(s, `💤 ${p.name}님 자리 비움 — 공격 ${got}장을 받고 차례를 건너뜁니다`);
  s.attack = 0;
  s.attackPower = 0;
  checkBankrupt(s, p);
  return !!s.over;
}

/** 진행 방향으로 steps 명(탈락자·이탈자 제외)만큼 넘긴다. 모두 이탈이면 제자리. */
function advance(s, steps = 1) {
  const n = s.players.length;
  for (let k = 0; k < steps; k++) {
    let i = s.turn;
    let found = false;
    const skipped = [];
    for (let guard = 0; guard < n; guard++) {
      i = (((i + s.dir) % n) + n) % n;
      const q = s.players[i];
      if (q.out) continue;
      if (isAway(s, q.id)) {
        if (s.attack > 0) {
          if (awayPenalty(s, q)) return;
        } else skipped.push(q.name);
        continue;
      }
      found = true;
      break;
    }
    if (skipped.length) addLog(s, `💤 ${skipped.join(', ')}님 자리 비움 — 차례를 건너뜁니다`);
    if (!found) return; // 모두 이탈: 멈춤 (누군가 복귀하면 계속)
    s.turn = i;
  }
}

function checkBankrupt(s, p) {
  if (p.hand.length >= BANKRUPT) {
    p.out = true;
    s.deck = shuffle([...s.deck, ...p.hand]);
    p.hand = [];
    addLog(s, `💥 ${p.name}님이 카드 ${BANKRUPT}장 이상으로 파산했습니다!`);
    const rest = alive(s);
    if (rest.length === 1) {
      s.over = {
        winners: [rest[0].id],
        message: `${rest[0].name}님 우승! (마지막 생존자)`,
        results: results(s),
      };
    }
    return true;
  }
  return false;
}

function results(s) {
  return s.players
    .map((p) => ({ id: p.id, name: p.name, points: p.out ? -99 : -p.hand.length }))
    .sort((a, b) => b.points - a.points)
    .map((r) => ({ ...r, points: r.points === -99 ? '파산' : `${-r.points}장` }));
}

export default {
  id: 'onecard',
  name: '원카드',
  emoji: '🃏',
  category: 'card',
  description: '같은 무늬나 숫자를 내며 공격·방어 카드로 상대를 괴롭히고 먼저 손패를 비우는 게임',
  rules: [
    '맨 위 카드와 무늬 또는 숫자가 같은 카드를 한 장 냅니다. 낼 수 없으면 카드를 1장 받습니다.',
    '공격 카드: 2(+2장), A(+3장), ♠A(+5장), 흑백 조커(+5장), 컬러 조커(+7장). 공격은 누적됩니다.',
    '공격을 받으면 같거나 더 강한 공격 카드(무늬나 숫자가 맞아야 함, 조커는 언제나)로 막거나, 쌓인 장수만큼 받습니다.',
    'J: 다음 사람 건너뛰기 / Q: 방향 반대 / K: 한 번 더 / 7: 원하는 무늬로 바꾸기 / 조커 다음엔 아무 카드나 가능.',
    '카드가 1장 남으면 [원카드!]를 먼저 누르세요. 다른 사람이 먼저 누르면 1장을 받습니다.',
    `손패가 ${BANKRUPT}장 이상이 되면 파산(탈락). 가장 먼저 손패를 모두 내면 승리!`,
  ],
  awaySupport: true,
  minPlayers: 2,
  maxPlayers: 6,
  defaultMaxPlayers: 4,
  options: [],

  setup(players) {
    const deck = shuffle(makeDeck({ jokers: true }));
    const handSize = players.length <= 4 ? 7 : 5;
    const ps = players.map((p) => ({ id: p.id, name: p.name, hand: deck.splice(0, handSize), out: false }));
    const firstIdx = deck.findIndex((c) => !isSpecial(c));
    const first = deck.splice(firstIdx, 1)[0];
    return {
      players: ps,
      deck,
      discard: [first],
      suit: first.suit,
      turn: 0,
      dir: 1,
      attack: 0,
      attackPower: 0,
      pendingOne: null,
      away: [],
      over: null,
      log: [],
    };
  },

  action(s, pid, a) {
    if (s.over) return { error: '게임이 끝났습니다' };
    if (pid === null && a?.type === 'away') {
      const q = s.players.find((x) => x.id === a.pid);
      if (!q) return { error: '참가자가 아닙니다' };
      s.away ||= [];
      const away = !!a.away;
      if (isAway(s, q.id) === away) return {};
      if (away) {
        s.away.push(q.id);
        if (s.players[s.turn].id === q.id && !q.out) {
          // 내 차례에 이탈: 공격이 쌓여 있으면 받고, 아니면 드로우 없이 넘긴다
          if (s.attack > 0) {
            if (awayPenalty(s, q)) return {};
          } else addLog(s, `💤 ${q.name}님 자리 비움 — 차례를 건너뜁니다`);
          advance(s);
        } else addLog(s, `💤 ${q.name}님 자리 비움`);
      } else {
        s.away = s.away.filter((id) => id !== q.id);
        addLog(s, `🙋 ${q.name}님 복귀`);
        const cur = s.players[s.turn];
        // 모두 이탈해 멈춰 있었다면 (현재 차례가 이탈자/탈락자) 다시 진행
        if (cur.out || isAway(s, cur.id)) {
          if (!cur.out && s.attack > 0 && awayPenalty(s, cur)) return {};
          advance(s);
        }
      }
      return {};
    }
    const me = s.players.find((p) => p.id === pid);
    if (!me) return { error: '참가자가 아닙니다' };

    if (a.type === 'callOne') {
      if (!s.pendingOne) return { error: '원카드 상황이 아닙니다' };
      const target = s.players.find((p) => p.id === s.pendingOne);
      s.pendingOne = null;
      if (target.id === pid) {
        addLog(s, `☝️ ${me.name}: 원카드!`);
      } else {
        drawCards(s, target, 1);
        addLog(s, `⚡ ${me.name}님이 먼저 외쳤습니다! ${target.name}님이 1장을 받습니다.`);
        checkBankrupt(s, target);
      }
      return {};
    }

    const p = s.players[s.turn];
    if (p.id !== pid) return { error: '당신의 차례가 아닙니다' };

    if (a.type === 'draw') {
      const n = s.attack > 0 ? s.attack : 1;
      const got = drawCards(s, p, n);
      addLog(s, s.attack > 0 ? `💢 ${p.name}님이 공격을 받아 ${got}장을 먹었습니다.` : `${p.name}님이 카드를 1장 받았습니다.`);
      s.attack = 0;
      s.attackPower = 0;
      if (s.pendingOne === pid) s.pendingOne = null;
      checkBankrupt(s, p);
      if (!s.over) advance(s);
      return {};
    }

    if (a.type === 'play') {
      const ci = p.hand.findIndex((c) => c.id === a.cardId);
      if (ci < 0) return { error: '손에 없는 카드입니다' };
      const c = p.hand[ci];
      if (!canPlay(s, c)) return { error: s.attack > 0 ? '이 카드로는 공격을 막을 수 없습니다' : '낼 수 없는 카드입니다' };
      let suit = c.suit;
      if (c.joker) suit = null;
      else if (c.rank === 7) {
        if (!SUITS.includes(a.suit)) return { error: '바꿀 무늬를 선택하세요' };
        suit = a.suit;
      }
      p.hand.splice(ci, 1);
      s.discard.push(c);
      s.suit = suit;
      const pw = attackPower(c);
      if (pw) {
        s.attack += pw;
        s.attackPower = pw;
      }
      let msg = `${p.name}: ${cardLabel(c)}`;
      if (pw) msg += ` (공격 누적 ${s.attack}장)`;
      if (!c.joker && c.rank === 7) msg += ` → ${SUIT_NAME[suit]}(으)로 변경`;
      addLog(s, msg);

      if (p.hand.length === 0) {
        s.over = { winners: [p.id], message: `${p.name}님이 카드를 모두 내서 승리했습니다!`, results: results(s) };
        return {};
      }
      if (p.hand.length === 1) s.pendingOne = p.id;
      else if (s.pendingOne === p.id) s.pendingOne = null;

      if (c.joker || pw) advance(s);
      else if (c.rank === 11) {
        addLog(s, '⏭ 다음 사람을 건너뜁니다');
        advance(s, 2);
      } else if (c.rank === 12) {
        s.dir *= -1;
        addLog(s, '🔄 방향이 바뀌었습니다');
        if (alive(s).length > 2) advance(s);
      } else if (c.rank === 13) {
        addLog(s, `🔁 ${p.name}님이 한 번 더!`);
      } else advance(s);
      return {};
    }
    return { error: '알 수 없는 동작입니다' };
  },

  view(s, pid) {
    const me = s.players.find((p) => p.id === pid);
    const isTurn = s.players[s.turn]?.id === pid;
    return {
      players: s.players.map((p) => ({ id: p.id, name: p.name, handCount: p.hand.length, out: p.out })),
      myHand: me ? me.hand : null,
      playable: me && isTurn ? me.hand.filter((c) => canPlay(s, c)).map((c) => c.id) : [],
      top: top(s),
      suit: s.suit,
      deckCount: s.deck.length,
      turn: s.turn,
      currentPlayerId: s.players[s.turn]?.id,
      dir: s.dir,
      attack: s.attack,
      pendingOne: s.pendingOne,
      away: s.away || [],
      over: s.over,
      log: s.log,
    };
  },
};
