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

const AUTO_FLIP_MS = 1500;
const isAway = (s, id) => (s.away || []).includes(id);

/**
 * 다음 차례: 자리 비움이 아닌, 뒤집을 카드가 있는 사람을 우선.
 * 그런 사람이 없으면 뒤집을 카드가 있는 자리 비움 플레이어(자동 뒤집기 대상).
 */
function advanceTurn(s) {
  const n = s.players.length;
  for (const skipAway of [true, false]) {
    for (let k = 1; k <= n; k++) {
      const i = (s.turn + k) % n;
      const q = s.players[i];
      if (!q.out && q.pile.length && !(skipAway && isAway(s, q.id))) {
        s.turn = i;
        return;
      }
    }
  }
}

/**
 * 차례가 자리 비움 플레이어에게 있는데 그 사람만 뒤집을 카드가 있으면(다른 참가자들이 종을 칠 수 있도록)
 * 잠시 뒤 자동으로 한 장 뒤집는다. 모두 자리 비움이면 멈춘다.
 */
function schedule(s) {
  if (s.over) return {};
  const cur = s.players[s.turn];
  if (!cur || cur.out || !cur.pile.length || !isAway(s, cur.id)) return {};
  if (!s.players.some((q) => !q.out && !isAway(s, q.id))) return {};
  s.autoSeq = (s.autoSeq || 0) + 1;
  return { after: { ms: AUTO_FLIP_MS, action: { type: 'autoFlip', seq: s.autoSeq } } };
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
    const myTurn = s.players[s.turn].id === p.id;
    addLog(s, `💤 ${p.name}님 자리 비움${myTurn ? ' — 차례를 건너뜁니다' : ''}`);
    if (!myTurn) return {};
    advanceTurn(s);
    return schedule(s);
  }
  s.away = s.away.filter((id) => id !== p.id);
  addLog(s, `👋 ${p.name}님이 돌아왔습니다`);
  if (s.over) return {};
  const cur = s.players[s.turn];
  // 차례가 자리 비움 플레이어에게 멈춰 있었다면(전원 이탈/자동 뒤집기 대기) 다시 계산
  if (isAway(s, cur.id)) {
    advanceTurn(s);
    return schedule(s);
  }
  return {};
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
  category: 'party',
  description: '펼쳐진 카드 속 같은 과일이 정확히 5개가 되면 누구보다 빨리 종을 치는 순발력 게임',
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
  awaySupport: true,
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
      away: [],
      autoSeq: 0,
      event: null,
      eventSeq: 0,
      over: null,
      log: [],
    };
  },

  action(s, pid, a) {
    if (pid === null && a?.type === 'away') return handleAway(s, a);
    if (s.over) return { error: '게임이 끝났습니다' };
    if (pid === null) {
      if (a?.type !== 'autoFlip' || a.seq !== s.autoSeq) return { error: '무시된 예약 동작' };
      const cur = s.players[s.turn];
      if (!cur || cur.out || !cur.pile.length || !isAway(s, cur.id)) return { error: '무시된 예약 동작' };
      if (!s.players.some((q) => !q.out && !isAway(s, q.id))) return { error: '무시된 예약 동작' };
      cur.faceUp.push(cur.pile.shift());
      addLog(s, `💤 ${cur.name}님 카드 자동 뒤집기`);
      advanceTurn(s);
      checkEnd(s);
      return schedule(s);
    }
    const idx = s.players.findIndex((q) => q.id === pid);
    const p = s.players[idx];
    if (!p) return { error: '참가자가 아닙니다' };

    if (a.type === 'flip') {
      if (s.turn !== idx) return { error: '당신의 차례가 아닙니다' };
      if (!p.pile.length) return { error: '뒤집을 카드가 없습니다' };
      p.faceUp.push(p.pile.shift());
      advanceTurn(s);
      checkEnd(s);
      return schedule(s);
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
      if (cur.out || !cur.pile.length || isAway(s, cur.id)) advanceTurn(s);
      checkEnd(s);
      return schedule(s);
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
      away: s.away || [],
      event: s.event,
      over: s.over,
      log: s.log,
    };
  },
};
