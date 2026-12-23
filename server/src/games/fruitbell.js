import { shuffle, addLog } from './util.js';

export const FRUITS = {
  strawberry: { emoji: '🍓', name: '딸기' },
  banana: { emoji: '🍌', name: '바나나' },
  grape: { emoji: '🍇', name: '포도' },
  lemon: { emoji: '🍋', name: '레몬' },
};
// 과일마다 14장: 1개×5, 2개×3, 3개×3, 4개×2, 5개×1 → 총 56장
const COUNTS = [1, 1, 1, 1, 1, 2, 2, 2, 3, 3, 3, 4, 4, 5];

function visibleTotals(s) {
  const totals = {};
  for (const q of s.players) {
    const top = q.faceUp[q.faceUp.length - 1];
    if (top) totals[top.fruit] = (totals[top.fruit] || 0) + top.count;
  }
  return totals;
}

function cardTotal(p) {
  return p.pile.length + p.faceUp.length;
}

function advanceTurn(s) {
  const n = s.players.length;
  for (let k = 1; k <= n; k++) {
    const i = (s.turn + k) % n;
    if (!s.players[i].out && s.players[i].pile.length) {
      s.turn = i;
      return;
    }
  }
}

function updateOuts(s) {
  for (const q of s.players) {
    if (!q.out && cardTotal(q) === 0) {
      q.out = true;
      addLog(s, `${q.name}님이 카드를 모두 잃어 탈락했습니다.`);
    }
  }
}

function checkEnd(s) {
  const alive = s.players.filter((q) => !q.out);
  if (alive.length <= 1) {
    s.over = {
      winners: alive.map((q) => q.id),
      message: alive.length ? `${alive[0].name}님 우승!` : '무승부',
      results: rank(s),
    };
    return;
  }
  const canFlip = alive.some((q) => q.pile.length > 0);
  const hasFive = Object.values(visibleTotals(s)).some((v) => v === 5);
  if (!canFlip && !hasFive) {
    const results = rank(s);
    const max = results[0].points;
    const winners = results.filter((r) => r.points === max);
    s.over = {
      winners: winners.map((w) => w.id),
      message: `더 뒤집을 카드가 없습니다. ${winners.map((w) => w.name).join(', ')}님 우승! (${max}장)`,
      results,
    };
  }
}

function rank(s) {
  return [...s.players]
    .map((q) => ({ id: q.id, name: q.name, points: cardTotal(q) }))
    .sort((a, b) => b.points - a.points);
}

export default {
  id: 'fruitbell',
  name: '과일 종치기',
  emoji: '🔔',
  description: '펼쳐진 카드 속 같은 과일이 정확히 5개가 되면 누구보다 빨리 종을 치는 순발력 게임 (할리갈리 방식)',
  rules: [
    '카드를 모두 똑같이 나눠 가지고, 차례대로 자기 카드 더미에서 한 장씩 앞면으로 뒤집습니다.',
    '각자 맨 위에 보이는 카드들 중 같은 과일의 개수 합이 정확히 5개가 되면 종을 칩니다.',
    '가장 먼저 맞게 친 사람이 펼쳐진 카드를 모두 가져가고 다음 차례를 시작합니다.',
    '틀리게 치면 다른 모든 사람에게 카드를 한 장씩 나눠 줍니다.',
    '카드를 모두 잃으면 탈락, 마지막까지 남은 사람이 승리합니다.',
    '단축키: 스페이스바 = 종 치기, Enter = 카드 뒤집기',
  ],
  minPlayers: 2,
  maxPlayers: 6,
  defaultMaxPlayers: 4,
  options: [],

  setup(players) {
    const deck = [];
    let id = 0;
    for (const fruit of Object.keys(FRUITS)) for (const count of COUNTS) deck.push({ id: id++, fruit, count });
    const shuffled = shuffle(deck);
    const per = Math.floor(shuffled.length / players.length);
    return {
      players: players.map((p, i) => ({
        id: p.id,
        name: p.name,
        pile: shuffled.slice(i * per, (i + 1) * per),
        faceUp: [],
        out: false,
      })),
      turn: 0,
      ringLockUntil: 0,
      event: null,
      eventSeq: 0,
      over: null,
      log: [],
    };
  },

  action(s, pid, a) {
    if (s.over) return { error: '게임이 끝났습니다' };
    const idx = s.players.findIndex((q) => q.id === pid);
    const p = s.players[idx];
    if (!p) return { error: '참가자가 아닙니다' };

    if (a.type === 'flip') {
      if (s.turn !== idx) return { error: '당신의 차례가 아닙니다' };
      if (!p.pile.length) return { error: '뒤집을 카드가 없습니다' };
      p.faceUp.push(p.pile.shift());
      advanceTurn(s);
      checkEnd(s);
      return {};
    }

    if (a.type === 'ring') {
      if (p.out) return { error: '탈락한 플레이어는 종을 칠 수 없습니다' };
      const now = Date.now();
      if (now < s.ringLockUntil) return { error: '한 발 늦었어요!' };
      const totals = visibleTotals(s);
      const hit = Object.entries(totals).find(([, v]) => v === 5);
      s.eventSeq++;
      if (hit) {
        const won = [];
        for (const q of s.players) {
          won.push(...q.faceUp);
          q.faceUp = [];
        }
        p.pile.push(...shuffle(won));
        s.turn = idx;
        s.ringLockUntil = now + 1200;
        s.event = { seq: s.eventSeq, type: 'success', playerId: pid, name: p.name, fruit: hit[0], count: won.length };
        addLog(s, `🔔 ${p.name}님 성공! ${FRUITS[hit[0]].emoji} 5개 — 카드 ${won.length}장 획득`);
      } else {
        let paid = 0;
        for (const q of s.players) {
          if (q === p || q.out) continue;
          const c = p.pile.length ? p.pile.shift() : p.faceUp.length ? p.faceUp.shift() : null;
          if (!c) break;
          q.pile.push(c);
          paid++;
        }
        s.ringLockUntil = now + 300;
        s.event = { seq: s.eventSeq, type: 'fail', playerId: pid, name: p.name, count: paid };
        addLog(s, `❌ ${p.name}님이 잘못 쳤습니다. 카드 ${paid}장을 나눠줍니다.`);
      }
      updateOuts(s);
      const cur = s.players[s.turn];
      if (cur.out || !cur.pile.length) advanceTurn(s);
      checkEnd(s);
      return {};
    }
    return { error: '알 수 없는 동작입니다' };
  },

  view(s) {
    return {
      players: s.players.map((q) => ({
        id: q.id,
        name: q.name,
        out: q.out,
        pileCount: q.pile.length,
        faceUpCount: q.faceUp.length,
        top: q.faceUp[q.faceUp.length - 1] || null,
      })),
      turn: s.turn,
      currentPlayerId: s.players[s.turn]?.id,
      event: s.event,
      over: s.over,
      log: s.log,
    };
  },
};
