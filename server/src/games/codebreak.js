import { shuffle, addLog } from './util.js';

/** 숫자 암호 — 상대의 숨겨진 숫자 타일을 추리해 모두 공개시키는 게임 */

const MAX_N = 11;

/** 정렬 규칙: 숫자 오름차순, 같은 숫자면 검정(b)이 왼쪽 */
export const tileOrder = (a, b) => a.n - b.n || (a.color === b.color ? 0 : a.color === 'b' ? -1 : 1);

export function insertSorted(hand, tile) {
  let i = 0;
  while (i < hand.length && tileOrder(hand[i], tile) <= 0) i++;
  hand.splice(i, 0, tile);
  return i;
}

const alive = (s) => s.players.filter((p) => !p.out);
const colorName = (c) => (c === 'b' ? '검정' : '흰색');

function results(s) {
  const order = [...s.players].sort((a, b) => (a.out ? a.outOrder : 999) - (b.out ? b.outOrder : 999)).reverse();
  return order.map((p, i) => ({ id: p.id, name: p.name, points: i === 0 ? '승리' : `${i + 1}위` }));
}

function checkOut(s, p) {
  if (!p.out && p.hand.every((t) => t.revealed)) {
    p.out = true;
    p.outOrder = ++s.outCount;
    addLog(s, `💀 ${p.name}님의 타일이 모두 공개되어 탈락했습니다.`);
    const rest = alive(s);
    if (rest.length === 1) {
      s.over = { winners: [rest[0].id], message: `${rest[0].name}님 승리! (마지막 생존자)`, results: results(s) };
      addLog(s, `🏁 ${s.over.message}`);
    }
    return true;
  }
  return false;
}

function startTurn(s) {
  s.drawn = null;
  s.phase = s.pile.length ? 'draw' : 'guess';
}

const isAway = (s, id) => (s.away || []).includes(id);

/** 다음 생존자에게 차례. 자리 비움 플레이어는 뽑기 없이 건너뛴다. 모두 자리 비움이면 다음 생존자 차례에서 멈춤. */
function advance(s) {
  const n = s.players.length;
  const from = s.turn;
  const skipped = [];
  let found = -1;
  for (let k = 1; k <= n; k++) {
    const i = (from + k) % n;
    const q = s.players[i];
    if (q.out) continue;
    if (isAway(s, q.id)) {
      if (i !== from && !skipped.includes(q.name)) skipped.push(q.name);
      continue;
    }
    found = i;
    break;
  }
  if (found < 0) {
    // 모두 자리 비움: 원래 규칙대로 다음 생존자에게 넘기고 복귀를 기다림
    for (let k = 1; k <= n; k++) {
      const i = (from + k) % n;
      if (!s.players[i].out) {
        found = i;
        break;
      }
    }
  } else if (skipped.length) addLog(s, `💤 ${skipped.join(', ')}님 자리 비움 — 건너뜁니다`);
  if (found >= 0) s.turn = found;
  startTurn(s);
}

function randomHidden(hand) {
  const hidden = hand.filter((t) => !t.revealed);
  return hidden.length ? shuffle(hidden)[0] : null;
}

/** 자기 차례 중에 자리 비움이 된 경우 진행 중인 단계를 마무리하고 넘긴다 */
function finishAwayTurn(s, me) {
  if (s.phase === 'penalty') {
    const tile = randomHidden(me.hand);
    if (tile) {
      tile.revealed = true;
      addLog(s, `💤 ${me.name}님 자리 비움 — 벌칙으로 타일 ${colorName(tile.color)} ${tile.n}이(가) 자동 공개되었습니다.`);
      checkOut(s, me);
    }
  } else {
    if (s.drawn) {
      insertSorted(me.hand, s.drawn);
      s.drawn = null;
    }
    addLog(s, `💤 ${me.name}님 자리 비움 — 차례를 건너뜁니다`);
  }
  if (!s.over) advance(s);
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
    if (s.players[s.turn].id === p.id && !p.out) finishAwayTurn(s, p);
    else addLog(s, `💤 ${p.name}님 자리 비움`);
    return {};
  }
  s.away = s.away.filter((id) => id !== p.id);
  addLog(s, `👋 ${p.name}님이 돌아왔습니다`);
  // 다른 자리 비움 플레이어 차례에서 멈춰 있었다면(아직 뽑기 전) 다시 진행
  const cur = s.players[s.turn];
  if (!s.over && isAway(s, cur.id) && !s.drawn && (s.phase === 'draw' || s.phase === 'guess')) advance(s);
  return {};
}

export default {
  id: 'codebreak',
  name: '숫자 암호',
  emoji: '🔢',
  description: '상대의 숨겨진 숫자 타일을 추리해 맞히고, 내 암호는 끝까지 지키는 추리 게임',
  category: 'card',
  rules: [
    '검정·흰색 0~11 타일 24장. 시작할 때 2~3인은 4장, 4인은 3장씩 받습니다.',
    '내 타일은 숫자 오름차순(같은 숫자는 검정이 왼쪽)으로 자동 정렬됩니다. 남의 타일은 색만 보입니다.',
    '차례: 더미에서 1장 뽑은 뒤, 상대의 숨겨진 타일 하나를 골라 숫자를 맞혀 보세요.',
    '맞히면 그 타일이 공개되고, 계속 추리하거나 멈출 수 있습니다. 멈추면 뽑은 타일은 숨긴 채 내 패에 들어갑니다.',
    '틀리면 뽑은 타일을 공개한 채 내 패에 넣습니다. (더미가 비어 뽑지 못했다면 내 숨긴 타일 하나를 직접 공개)',
    '모든 타일이 공개되면 탈락! 마지막까지 남은 사람이 승리합니다.',
  ],
  minPlayers: 2,
  maxPlayers: 4,
  defaultMaxPlayers: 4,
  awaySupport: true,
  options: [],

  setup(players) {
    const raw = [];
    for (const color of ['b', 'w']) for (let n = 0; n <= MAX_N; n++) raw.push({ color, n });
    // id 는 섞은 뒤 부여해서 숫자를 유추할 수 없게 함
    const pile = shuffle(raw).map((t, i) => ({ id: i, color: t.color, n: t.n, revealed: false }));
    const handSize = players.length <= 3 ? 4 : 3;
    const ps = players.map((p) => {
      const hand = [];
      for (const t of pile.splice(0, handSize)) insertSorted(hand, t);
      return { id: p.id, name: p.name, hand, out: false, outOrder: 0 };
    });
    const s = { players: ps, pile, turn: 0, phase: 'draw', drawn: null, lastGuess: null, outCount: 0, away: [], over: null, log: [] };
    startTurn(s);
    addLog(s, '🔢 숫자 암호 시작!');
    return s;
  },

  action(s, pid, a) {
    if (pid === null && a?.type === 'away') return handleAway(s, a);
    if (s.over) return { error: '게임이 끝났습니다' };
    if (!a || typeof a !== 'object') return { error: '잘못된 동작입니다' };
    const me = s.players[s.turn];
    if (!me || me.id !== pid) return { error: '당신의 차례가 아닙니다' };

    if (a.type === 'draw') {
      if (s.phase !== 'draw') return { error: '지금은 뽑을 수 없습니다' };
      s.drawn = s.pile.pop();
      s.phase = 'guess';
      addLog(s, `${me.name}님이 타일을 1장 뽑았습니다.`);
      return {};
    }

    if (a.type === 'guess') {
      if (s.phase !== 'guess' && s.phase !== 'continue') return { error: s.phase === 'draw' ? '먼저 타일을 뽑으세요' : '지금은 추리할 수 없습니다' };
      const target = s.players.find((p) => p.id === a.targetId);
      if (!target || target.id === pid || target.out) return { error: '추리할 상대를 고르세요' };
      const tile = target.hand.find((t) => t.id === a.tileId);
      if (!tile || tile.revealed) return { error: '숨겨진 타일을 고르세요' };
      const n = a.n;
      if (!Number.isInteger(n) || n < 0 || n > MAX_N) return { error: '0~11 사이 숫자를 고르세요' };
      const idx = target.hand.indexOf(tile);
      if (tile.n === n) {
        tile.revealed = true;
        s.lastGuess = { by: pid, target: target.id, tileId: tile.id, n, correct: true };
        addLog(s, `🎯 ${me.name}: ${target.name}님의 ${idx + 1}번째 타일은 ${n}! 정답!`);
        checkOut(s, target);
        if (!s.over) s.phase = 'continue';
        return {};
      }
      s.lastGuess = { by: pid, target: target.id, tileId: tile.id, n, correct: false };
      addLog(s, `❌ ${me.name}: ${target.name}님의 ${idx + 1}번째 타일이 ${n}? 틀렸습니다.`);
      if (s.drawn) {
        const t = s.drawn;
        t.revealed = true;
        insertSorted(me.hand, t);
        s.drawn = null;
        addLog(s, `${me.name}님의 뽑은 타일 ${colorName(t.color)} ${t.n}이(가) 공개되었습니다.`);
        checkOut(s, me);
        if (!s.over) advance(s);
      } else {
        s.phase = 'penalty';
      }
      return {};
    }

    if (a.type === 'reveal') {
      if (s.phase !== 'penalty') return { error: '지금은 공개할 수 없습니다' };
      const tile = me.hand.find((t) => t.id === a.tileId);
      if (!tile || tile.revealed) return { error: '내 숨겨진 타일을 고르세요' };
      tile.revealed = true;
      addLog(s, `${me.name}님이 자기 타일 ${colorName(tile.color)} ${tile.n}을(를) 공개했습니다.`);
      checkOut(s, me);
      if (!s.over) advance(s);
      return {};
    }

    if (a.type === 'stop') {
      if (s.phase !== 'continue') return { error: '지금은 멈출 수 없습니다' };
      if (s.drawn) {
        insertSorted(me.hand, s.drawn);
        s.drawn = null;
      }
      addLog(s, `${me.name}님이 추리를 멈췄습니다.`);
      advance(s);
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
        out: p.out,
        hiddenCount: p.hand.filter((t) => !t.revealed).length,
        hand: p.hand.map((t) => (p.id === pid || t.revealed ? { id: t.id, color: t.color, n: t.n, revealed: t.revealed } : { id: t.id, color: t.color, revealed: false })),
      })),
      drawn: cur?.id === pid ? s.drawn : null,
      hasDrawn: !!s.drawn,
      pileCount: s.pile.length,
      phase: s.phase,
      lastGuess: s.lastGuess,
      away: s.away || [],
      turn: s.turn,
      currentPlayerId: cur?.id,
      over: s.over,
      log: s.log,
    };
  },
};
