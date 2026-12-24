import crypto from 'node:crypto';
import { addLog } from './util.js';

export const FLOWER = 'F';
export const THORN = 'T';
const RESULT_MS = 3500;
const WINS_NEEDED = 2;

const alive = (s) => s.players.filter((p) => !p.out);
const isAway = (s, id) => (s.away || []).includes(id);
/** 이번 라운드 참여자 (탈락하지 않았고, 라운드 시작 배치 때 쉬지 않은 사람) */
const inRound = (s, p) => !p.out && !(s.sitOut || []).includes(p.id);
const roundPlayers = (s) => s.players.filter((p) => inRound(s, p));
/** 차례를 받을 수 있는 사람: 라운드 참여 중이고 이탈하지 않은 사람 */
const canAct = (s, p) => inRound(s, p) && !isAway(s, p.id);
const totalPlaced = (s) => s.players.reduce((a, p) => a + p.stack.length, 0);
const cur = (s) => s.players[s.turn];

function nextAliveIndex(s, from, filter = () => true) {
  const n = s.players.length;
  for (let k = 1; k <= n; k++) {
    const i = (from + k) % n;
    const p = s.players[i];
    if (!p.out && filter(p)) return i;
  }
  return -1;
}

/** 다음 차례: 라운드 참여 중이고 이탈하지 않은 사람 중에서. 건너뛴 이탈자는 로그 */
function nextActIndex(s, from, filter = () => true) {
  const i = nextAliveIndex(s, from, (p) => canAct(s, p) && filter(p));
  const n = s.players.length;
  const skipped = [];
  if (i >= 0) {
    for (let k = (from + 1) % n; k !== i && skipped.length <= n; k = (k + 1) % n) {
      const p = s.players[k];
      if (inRound(s, p) && isAway(s, p.id) && filter(p)) skipped.push(p.name);
    }
  }
  if (skipped.length) addLog(s, `💤 ${skipped.join(', ')}님 자리 비움 — 차례를 건너뜁니다`);
  return i >= 0 ? i : from;
}

function startRound(s, starterIdx) {
  s.bid = null;
  s.flips = [];
  for (const p of s.players) {
    p.hand.push(...p.stack);
    p.stack = [];
    p.flipped = 0;
  }
  // 이탈 중인 사람은 이번 라운드를 쉰다
  s.sitOut = alive(s).filter((p) => isAway(s, p.id)).map((p) => p.id);
  s.nextStarter = starterIdx;
  if (roundPlayers(s).length < 2) {
    if (s.phase !== 'wait') addLog(s, '💤 자리 비움이 많아 참여할 수 있는 사람이 2명 미만입니다 — 누군가 복귀할 때까지 기다립니다');
    s.phase = 'wait';
    s.sitOut = [];
    return;
  }
  s.round++;
  s.phase = 'place';
  const sp = s.players[starterIdx];
  if (!sp || !canAct(s, sp)) starterIdx = nextAliveIndex(s, starterIdx, (p) => canAct(s, p));
  s.turn = starterIdx;
  addLog(s, `${s.round}라운드 시작 — 모두 받침 1장을 엎어 놓으세요${s.sitOut.length ? ` (💤 쉬는 사람: ${s.sitOut.map((id) => s.players.find((p) => p.id === id).name).join(', ')})` : ''}`);
}

/** 라운드 무효: 받침을 잃지 않고 새 라운드 */
function voidRound(s, why, starterIdx) {
  addLog(s, `💤 ${why} — 이번 라운드는 무효입니다 (받침을 잃지 않음)`);
  s.deadline = null;
  startRound(s, starterIdx);
  return {};
}

/** 입찰 중 이탈자는 자동 포기. 한 명만 남으면 뒤집기 시작 */
function settleBid(s, advanceFrom = null) {
  for (const p of roundPlayers(s)) {
    if (isAway(s, p.id) && !s.bid.passed.includes(p.id) && s.players[s.bid.bidder].id !== p.id) {
      s.bid.passed.push(p.id);
      addLog(s, `💤 ${p.name}님 자리 비움 — 자동 포기`);
    }
  }
  const left = roundPlayers(s).filter((p) => !s.bid.passed.includes(p.id));
  if (left.length === 1) return startFlip(s);
  if (advanceFrom !== null) {
    s.turn = nextActIndex(s, advanceFrom, (p) => !s.bid.passed.includes(p.id));
    return {};
  }
  const t = s.players[s.turn];
  if (!canAct(s, t) || s.bid.passed.includes(t.id)) {
    s.turn = nextAliveIndex(s, s.turn, (p) => canAct(s, p) && !s.bid.passed.includes(p.id));
  }
  return {};
}

/**
 * 이탈 상태가 바뀐 뒤 게임이 이탈자 때문에 멈추지 않도록 정리한다.
 * 반환값: action 결과 ({} 또는 after)
 */
function settle(s) {
  if (s.over) return {};
  if (s.phase === 'wait') {
    if (alive(s).filter((p) => !isAway(s, p.id)).length >= 2) {
      addLog(s, '참여할 수 있는 사람이 2명 이상이 되어 게임을 재개합니다');
      startRound(s, s.nextStarter);
    }
    return {};
  }
  if (s.phase === 'result') return {}; // 다음 라운드 타이머가 처리
  const acting = roundPlayers(s).filter((p) => !isAway(s, p.id));
  if (s.phase === 'flip') {
    const ch = s.players[s.bid.bidder];
    if (isAway(s, ch.id)) return voidRound(s, `도전자 ${ch.name}님이 자리를 비웠습니다`, nextAliveIndex(s, s.bid.bidder, (p) => canAct(s, p)));
    return {};
  }
  if (acting.length < 2) return voidRound(s, '라운드에 참여 중인 사람이 1명 이하가 되었습니다', s.turn);
  if (s.phase === 'place') {
    if (roundPlayers(s).every((p) => p.stack.length)) {
      s.phase = 'play';
      if (!canAct(s, cur(s))) s.turn = nextAliveIndex(s, s.turn, (p) => canAct(s, p));
      addLog(s, `모두 받침을 놓았습니다. ${cur(s).name}님부터 시작합니다.`);
    } else if (!canAct(s, cur(s))) {
      s.turn = nextAliveIndex(s, s.turn, (p) => canAct(s, p));
    }
    return {};
  }
  if (s.phase === 'bid') {
    const bidder = s.players[s.bid.bidder];
    if (isAway(s, bidder.id)) {
      return voidRound(s, `최고 입찰자 ${bidder.name}님이 자리를 비워 입찰이 무효가 되었습니다`, nextAliveIndex(s, s.bid.bidder, (p) => canAct(s, p)));
    }
    return settleBid(s);
  }
  if (s.phase === 'play' && !canAct(s, cur(s))) {
    const from = s.turn;
    s.turn = nextAliveIndex(s, from, (p) => canAct(s, p));
    addLog(s, `💤 ${s.players[from].name}님 자리 비움 — 차례를 건너뜁니다`);
  }
  return {};
}

/** 서버 동작: 잠시 이탈 / 복귀 */
function setAway(s, a) {
  s.away = s.away || [];
  const p = s.players.find((x) => x.id === a.pid);
  if (!p) return { error: '참가자가 아닙니다' };
  const away = a.away !== false;
  if (away === isAway(s, p.id)) return {};
  if (away) {
    s.away.push(p.id);
    if (s.over) return {};
    addLog(s, `💤 ${p.name}님이 잠시 자리를 비웠습니다`);
    if (s.phase === 'place' && !p.out && inRound(s, p)) {
      // 동시 배치 단계: 놓은 받침을 회수하고 이번 라운드를 쉰다
      p.hand.push(...p.stack);
      p.stack = [];
      s.sitOut.push(p.id);
    }
  } else {
    s.away = s.away.filter((id) => id !== p.id);
    if (s.over) return {};
    addLog(s, `🙋 ${p.name}님이 복귀했습니다`);
    // 아직 동시 배치 단계면 이번 라운드에 바로 참여
    if (s.phase === 'place' && !p.out) s.sitOut = s.sitOut.filter((id) => id !== p.id);
  }
  return settle(s);
}

function finishChallenge(s, success, thornOwnerIdx) {
  const ch = s.players[s.bid.bidder];
  const chIdx = s.bid.bidder;
  s.phase = 'result';
  let starter = chIdx;
  if (success) {
    ch.wins++;
    s.lastResult = { success: true, challenger: ch.id, n: s.bid.high };
    addLog(s, `🌸 ${ch.name}님 도전 성공! (${ch.wins}/${WINS_NEEDED})`);
    if (ch.wins >= WINS_NEEDED) {
      endGame(s, ch, `${ch.name}님 승리! 도전 ${WINS_NEEDED}회 성공`);
      return {};
    }
  } else {
    const owner = s.players[thornOwnerIdx];
    // 모든 받침 회수 후 무작위 1장을 영구히 잃음
    ch.hand.push(...ch.stack);
    ch.stack = [];
    const lost = crypto.randomInt(ch.hand.length);
    ch.hand.splice(lost, 1);
    s.lastResult = { success: false, challenger: ch.id, n: s.bid.high, thornOwner: owner.id };
    addLog(s, `🌵 ${ch.name}님이 ${owner.id === ch.id ? '자기' : `${owner.name}님의`} 가시를 뒤집었습니다! 받침 1장을 잃습니다.`);
    if (!ch.hand.length) {
      ch.out = true;
      addLog(s, `💀 ${ch.name}님 탈락`);
    }
    if (thornOwnerIdx !== chIdx) starter = thornOwnerIdx;
    const left = alive(s);
    if (left.length === 1) {
      endGame(s, left[0], `${left[0].name}님 승리! 마지막 생존자`);
      return {};
    }
  }
  s.nextStarter = starter;
  s.deadline = Date.now() + RESULT_MS;
  return { after: { ms: RESULT_MS, action: { type: 'nextRound', round: s.round } } };
}

function endGame(s, winner, message) {
  s.phase = 'over';
  s.over = {
    winners: [winner.id],
    message,
    results: [...s.players]
      .sort((a, b) => (b.id === winner.id) - (a.id === winner.id) || b.wins - a.wins || a.out - b.out)
      .map((p) => ({ id: p.id, name: p.name, points: p.wins })),
  };
}

/** 뒤집기 한 장. 결과를 반환하면 도전 종료 */
function flipOne(s, targetIdx) {
  const t = s.players[targetIdx];
  const kind = t.stack[t.stack.length - 1 - t.flipped];
  t.flipped++;
  s.flips.push({ pid: t.id, kind });
  if (kind === THORN) return finishChallenge(s, false, targetIdx);
  if (s.flips.length >= s.bid.high) return finishChallenge(s, true);
  return null;
}

function startFlip(s) {
  s.phase = 'flip';
  s.turn = s.bid.bidder;
  const ch = cur(s);
  addLog(s, `${ch.name}님이 ${s.bid.high}장 뒤집기에 도전합니다. 먼저 자기 받침부터!`);
  while (ch.flipped < ch.stack.length) {
    const r = flipOne(s, s.turn);
    if (r) return r;
  }
  return {};
}

export default {
  id: 'bluffbloom',
  name: '꽃과 가시',
  emoji: '🌹',
  description: '꽃 사이에 가시를 숨겨라! 몇 장을 뒤집을 수 있을지 겨루는 블러핑 게임',
  category: 'party',
  rules: [
    '각자 받침 4장(꽃 3장, 가시 1장)을 가지고 시작합니다. 뒷면은 모두 같습니다.',
    '라운드가 시작되면 모두 동시에 받침 1장을 자기 앞에 엎어 놓습니다.',
    '차례에는 받침을 1장 더 엎어 놓거나, 꽃을 몇 장 뒤집을 수 있는지 숫자를 불러 도전을 시작합니다.',
    '도전이 시작되면 차례대로 더 높은 숫자를 부르거나 포기합니다. 한 명만 남으면 그 사람이 뒤집습니다.',
    '뒤집을 때는 먼저 자기 받침을 위에서부터 전부 뒤집고, 그다음 다른 사람 더미의 맨 위부터 골라 뒤집습니다.',
    '가시가 나오면 실패! 받침 1장을 무작위로 영영 잃고, 받침이 없으면 탈락합니다. 남의 가시였다면 그 사람이 다음 라운드를 시작합니다.',
    '꽃만 약속한 장수만큼 뒤집으면 성공. 2번 성공하거나 마지막까지 살아남으면 승리합니다.',
  ],
  minPlayers: 3,
  maxPlayers: 6,
  defaultMaxPlayers: 5,
  options: [],
  awaySupport: true,

  setup(players) {
    const s = {
      players: players.map((p) => ({
        id: p.id,
        name: p.name,
        hand: [FLOWER, FLOWER, FLOWER, THORN],
        stack: [],
        flipped: 0,
        wins: 0,
        out: false,
      })),
      round: 0,
      phase: 'place',
      turn: 0,
      bid: null,
      flips: [],
      lastResult: null,
      nextStarter: 0,
      away: [],
      sitOut: [],
      deadline: null,
      over: null,
      log: [],
    };
    startRound(s, crypto.randomInt(players.length));
    return s;
  },

  action(s, pid, a) {
    if (pid === null && a?.type === 'away') return setAway(s, a);
    if (s.over) return { error: '게임이 끝났습니다' };

    if (pid === null) {
      if (a.type !== 'nextRound' || s.phase !== 'result' || a.round !== s.round) return { error: '지난 예약' };
      s.deadline = null;
      startRound(s, s.nextStarter);
      return settle(s);
    }

    const idx = s.players.findIndex((p) => p.id === pid);
    const me = s.players[idx];
    if (!me) return { error: '참가자가 아닙니다' };
    if (me.out) return { error: '탈락했습니다' };

    if (a.type === 'place') {
      const kind = a.kind;
      if (kind !== FLOWER && kind !== THORN) return { error: '잘못된 받침입니다' };
      if (s.phase === 'place') {
        if (!inRound(s, me)) return { error: '이번 라운드는 쉬는 중입니다' };
        if (me.stack.length) return { error: '이미 받침을 놓았습니다' };
      } else if (s.phase === 'play') {
        if (s.turn !== idx) return { error: '당신의 차례가 아닙니다' };
      } else return { error: '지금은 받침을 놓을 수 없습니다' };
      const hi = me.hand.indexOf(kind);
      if (hi < 0) return { error: '그 받침이 손에 없습니다' };
      me.hand.splice(hi, 1);
      me.stack.push(kind);
      if (s.phase === 'place') {
        if (roundPlayers(s).every((p) => p.stack.length)) {
          s.phase = 'play';
          addLog(s, `모두 받침을 놓았습니다. ${cur(s).name}님부터 시작합니다.`);
        }
      } else {
        addLog(s, `${me.name}님이 받침을 1장 더 놓았습니다`);
        s.turn = nextActIndex(s, idx);
      }
      return {};
    }

    if (a.type === 'bid') {
      const n = Number(a.n);
      const total = totalPlaced(s);
      if (!Number.isInteger(n) || n < 1 || n > total) return { error: `1~${total} 사이의 숫자를 고르세요` };
      if (s.turn !== idx) return { error: '당신의 차례가 아닙니다' };
      if (s.phase === 'play') {
        s.bid = { high: n, bidder: idx, passed: [] };
        addLog(s, `${me.name}님이 도전 시작: ${n}장!`);
      } else if (s.phase === 'bid') {
        if (n <= s.bid.high) return { error: `${s.bid.high}보다 큰 숫자를 불러야 합니다` };
        s.bid.high = n;
        s.bid.bidder = idx;
        addLog(s, `${me.name}님이 ${n}장으로 올렸습니다`);
      } else return { error: '지금은 숫자를 부를 수 없습니다' };
      s.phase = 'bid';
      if (n === total) return startFlip(s);
      return settleBid(s, idx);
    }

    if (a.type === 'pass') {
      if (s.phase !== 'bid') return { error: '지금은 포기할 수 없습니다' };
      if (s.turn !== idx) return { error: '당신의 차례가 아닙니다' };
      if (s.bid.bidder === idx) return { error: '최고 입찰자는 포기할 수 없습니다' };
      s.bid.passed.push(pid);
      addLog(s, `${me.name}님 포기`);
      const active = roundPlayers(s).filter((p) => !s.bid.passed.includes(p.id));
      if (active.length === 1) return startFlip(s);
      return settleBid(s, idx);
    }

    if (a.type === 'flip') {
      if (s.phase !== 'flip') return { error: '지금은 뒤집을 수 없습니다' };
      if (s.turn !== idx) return { error: '도전자만 뒤집을 수 있습니다' };
      const ti = s.players.findIndex((p) => p.id === a.target);
      const t = s.players[ti];
      if (!t || ti === idx) return { error: '다른 사람의 더미를 고르세요' };
      if (t.flipped >= t.stack.length) return { error: '더 뒤집을 받침이 없습니다' };
      return flipOne(s, ti) || {};
    }

    return { error: '알 수 없는 동작입니다' };
  },

  view(s, pid) {
    const me = s.players.find((p) => p.id === pid);
    const reveal = (p) => p.stack.slice(p.stack.length - p.flipped).reverse(); // 위에서부터 공개된 것
    const showAll = !!s.over;
    return {
      phase: s.phase,
      round: s.round,
      currentPlayerId: s.phase === 'place' || s.phase === 'result' || s.phase === 'wait' || s.over ? null : s.players[s.turn]?.id,
      away: s.away || [],
      totalPlaced: totalPlaced(s),
      bid: s.bid && {
        high: s.bid.high,
        bidder: s.players[s.bid.bidder].id,
        passed: s.bid.passed,
      },
      flips: s.flips,
      lastResult: s.lastResult,
      deadline: s.deadline,
      winsNeeded: WINS_NEEDED,
      over: s.over,
      log: s.log,
      players: s.players.map((p) => ({
        id: p.id,
        name: p.name,
        wins: p.wins,
        out: p.out,
        coasters: p.hand.length + p.stack.length,
        handCount: p.hand.length,
        stackCount: p.stack.length,
        flipped: p.flipped,
        revealed: reveal(p),
        placed: p.stack.length > 0,
        sitOut: (s.sitOut || []).includes(p.id),
        ...(showAll ? { stack: p.stack } : {}),
      })),
      me: me && {
        hand: { F: me.hand.filter((k) => k === FLOWER).length, T: me.hand.filter((k) => k === THORN).length },
        stack: [...me.stack],
      },
    };
  },
};
