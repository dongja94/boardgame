import { shuffle, addLog } from './util.js';

/** 레벨 클리어 보상 (우리 고유 구성) */
export const REWARDS = { 3: 'star', 4: 'life', 6: 'star', 7: 'life', 9: 'star', 10: 'life' };
const MAX_LIVES = 5;
const MAX_STARS = 3;

export const targetLevel = (n) => (n <= 2 ? 12 : n === 3 ? 10 : 8);
export const startLives = (n) => (n <= 2 ? 2 : n === 3 ? 3 : 4);

const isAway = (s, id) => (s.away || []).includes(id);
const present = (s) => s.players.filter((p) => !isAway(s, p.id));

function deal(s) {
  const deck = shuffle(Array.from({ length: 100 }, (_, i) => i + 1));
  for (const p of s.players) {
    // 이탈 중인 사람은 이번 레벨 카드를 받지 않는다
    p.hand = isAway(s, p.id) ? [] : deck.splice(0, s.level).sort((a, b) => a - b);
    p.ready = false;
  }
  s.starVotes = [];
  s.pile = [];
  s.burned = [];
  s.lastPlay = null;
  s.phase = 'ready';
}

/** 준비 단계에 복귀한 사람에게 아직 쓰이지 않은 숫자로 이번 레벨 카드를 준다 */
function dealLate(s, p) {
  const used = new Set([...(s.burned || []), ...s.players.flatMap((x) => x.hand)]);
  const deck = shuffle(Array.from({ length: 100 }, (_, i) => i + 1).filter((v) => !used.has(v)));
  p.hand = deck.slice(0, s.level).sort((a, b) => a - b);
}

function finish(s, success) {
  s.phase = 'over';
  const reached = success ? s.level : s.level - 1;
  s.over = {
    winners: success ? s.players.map((p) => p.id) : [],
    message: success
      ? `🎉 레벨 ${s.target}까지 모두 클리어! 완벽한 텔레파시!`
      : `생명이 모두 사라졌습니다. 레벨 ${reached}까지 클리어했어요.`,
    results: s.players.map((p) => ({ id: p.id, name: p.name, points: reached })),
  };
  addLog(s, s.over.message);
}

function checkClear(s) {
  if (s.players.some((p) => p.hand.length)) return;
  addLog(s, `레벨 ${s.level} 클리어!`);
  if (s.level >= s.target) return finish(s, true);
  const r = REWARDS[s.level];
  if (r === 'life' && s.lives < MAX_LIVES) {
    s.lives++;
    addLog(s, '보상: 생명 +1 ❤️');
  } else if (r === 'star' && s.stars < MAX_STARS) {
    s.stars++;
    addLog(s, '보상: 동시 버리기 +1 ⭐');
  }
  s.level++;
  deal(s);
}

function allReady(s) {
  const ps = present(s);
  return ps.length > 0 && ps.every((p) => p.ready);
}

function allStarVoted(s) {
  const ps = present(s);
  return ps.length > 0 && ps.every((p) => s.starVotes.includes(p.id));
}

function startPlay(s) {
  s.phase = 'play';
  addLog(s, `레벨 ${s.level} 시작! 집중하세요.`);
}

function doStar(s) {
  s.stars--;
  s.starVotes = [];
  const discarded = [];
  for (const p of s.players) {
    if (p.hand.length) discarded.push({ id: p.id, values: [p.hand.shift()] });
  }
  s.lastEvent = { type: 'star', discarded };
  addLog(
    s,
    `⭐ 동시 버리기: ${discarded.map((d) => `${s.players.find((p) => p.id === d.id).name} ${d.values[0]}`).join(', ')}`,
  );
  checkClear(s);
}

/**
 * 이탈자 정리: 이탈하지 않은 사람이 1명 이상 있을 때만, 이탈자의 손패를 공개 버림 처리(생명 감소 없음)하고
 * 준비/동시 버리기/레벨 클리어 판정을 이탈자 없이 다시 한다.
 * 모두 이탈했으면 마지막 사람의 손패는 그대로 두고 멈춘다 (누군가 복귀하면 계속).
 */
function settle(s) {
  if (s.over || !present(s).length) return;
  const discarded = [];
  for (const p of s.players) {
    if (isAway(s, p.id) && p.hand.length) {
      discarded.push({ id: p.id, values: p.hand });
      s.burned = [...(s.burned || []), ...p.hand];
      p.hand = [];
    }
  }
  s.starVotes = s.starVotes.filter((id) => !isAway(s, id));
  if (discarded.length) {
    if (s.phase === 'play') s.lastEvent = { type: 'away', discarded };
    addLog(
      s,
      `💤 자리 비움 — 손패 공개 후 버림 (생명 감소 없음): ${discarded
        .map((d) => `${s.players.find((p) => p.id === d.id).name} ${d.values.join(',')}`)
        .join(' / ')}`,
    );
  }
  if (s.phase === 'ready') {
    if (allReady(s)) startPlay(s);
    return;
  }
  if (s.phase === 'play') {
    if (s.stars > 0 && s.starVotes.length && allStarVoted(s)) doStar(s);
    else checkClear(s);
  }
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
    p.ready = false;
    if (!s.over) addLog(s, `💤 ${p.name}님이 잠시 자리를 비웠습니다`);
  } else {
    s.away = s.away.filter((id) => id !== p.id);
    if (!s.over) {
      if (s.phase === 'ready' && !p.hand.length) {
        dealLate(s, p);
        addLog(s, `🙋 ${p.name}님이 복귀했습니다 (이번 레벨 카드를 받았습니다)`);
      } else {
        addLog(s, `🙋 ${p.name}님이 복귀했습니다${p.hand.length ? '' : ' (다음 레벨부터 카드를 받습니다)'}`);
      }
    }
  }
  settle(s);
  return {};
}

export default {
  id: 'telepathy',
  name: '숫자 텔레파시',
  emoji: '🔮',
  description: '말없이 눈치만으로 모두의 숫자 카드를 작은 순서대로 내는 협동 게임',
  category: 'party',
  rules: [
    '1~100 숫자 카드를 레벨만큼 나눠 받습니다 (레벨 3이면 각자 3장). 자기 카드만 보입니다.',
    '정해진 순서 없이, 누구든 자기 가장 작은 카드를 냅니다. 모두의 카드가 작은 순서대로 나가야 합니다.',
    '숫자를 말하거나 힌트를 주면 안 됩니다. 오직 타이밍과 눈치로!',
    '더 작은 카드를 가진 사람이 있는데 내면 실수: 생명 1개를 잃고, 그보다 작은 카드는 모두 공개되어 버려집니다.',
    '⭐ 동시 버리기: 모두가 동의하면 각자 가장 작은 카드 1장씩을 공개하고 버립니다.',
    '각 레벨은 모두가 준비를 눌러야 시작합니다. 일부 레벨을 클리어하면 생명이나 ⭐을 얻습니다.',
    '목표 레벨(2인 12, 3인 10, 4인 이상 8)까지 클리어하면 모두 승리, 생명이 0이 되면 패배합니다.',
  ],
  minPlayers: 2,
  maxPlayers: 8,
  defaultMaxPlayers: 4,
  options: [],
  awaySupport: true,

  setup(players) {
    const n = players.length;
    const s = {
      players: players.map((p) => ({ id: p.id, name: p.name, hand: [], ready: false })),
      level: 1,
      target: targetLevel(n),
      lives: startLives(n),
      stars: 1,
      starVotes: [],
      pile: [],
      lastPlay: null,
      lastEvent: null,
      phase: 'ready',
      away: [],
      over: null,
      log: [],
    };
    deal(s);
    addLog(s, `목표: 레벨 ${s.target} · 생명 ${s.lives} · ⭐ ${s.stars}`);
    return s;
  },

  action(s, pid, a) {
    if (pid === null && a?.type === 'away') return setAway(s, a);
    if (s.over) return { error: '게임이 끝났습니다' };
    const me = s.players.find((p) => p.id === pid);
    if (!me) return { error: '참가자가 아닙니다' };
    const type = a?.type;

    if (type === 'ready') {
      if (s.phase !== 'ready') return { error: '이미 진행 중입니다' };
      me.ready = a.value !== false;
      if (allReady(s)) startPlay(s);
      return {};
    }

    if (s.phase !== 'play') return { error: '모두 준비해야 시작합니다' };

    if (type === 'play') {
      if (!me.hand.length) return { error: '낼 카드가 없습니다' };
      // 중복 터치 방지: 클라이언트가 보낸 숫자가 현재 최소 카드와 다르면 무시
      if (a.value != null && Number(a.value) !== me.hand[0]) return { error: '이미 낸 카드입니다' };
      const value = me.hand.shift();
      s.pile.push({ value, by: pid });
      s.lastPlay = { value, by: pid };
      s.starVotes = [];
      const discarded = [];
      for (const p of s.players) {
        const low = p.hand.filter((v) => v < value);
        if (low.length) {
          p.hand = p.hand.filter((v) => v >= value);
          discarded.push({ id: p.id, values: low });
        }
      }
      if (discarded.length) {
        s.lives--;
        s.lastEvent = { type: 'mistake', by: pid, value, discarded };
        addLog(
          s,
          `❌ ${me.name}님이 ${value}을(를) 냈지만 더 작은 카드가 있었습니다: ${discarded
            .map((d) => `${s.players.find((p) => p.id === d.id).name} ${d.values.join(',')}`)
            .join(' / ')} (생명 -1)`,
        );
        if (s.lives <= 0) {
          finish(s, false);
          return {};
        }
      } else {
        s.lastEvent = { type: 'play', by: pid, value };
        addLog(s, `${me.name}: ${value}`);
      }
      checkClear(s);
      return {};
    }

    if (type === 'star') {
      const want = a.value !== false;
      if (want) {
        if (s.stars <= 0) return { error: '동시 버리기 토큰이 없습니다' };
        if (!s.starVotes.includes(pid)) s.starVotes.push(pid);
      } else {
        s.starVotes = s.starVotes.filter((id) => id !== pid);
        return {};
      }
      if (allStarVoted(s)) doStar(s);
      return {};
    }
    return { error: '알 수 없는 동작입니다' };
  },

  view(s, pid) {
    const me = s.players.find((p) => p.id === pid);
    return {
      players: s.players.map((p) => ({ id: p.id, name: p.name, count: p.hand.length, ready: p.ready })),
      myHand: me ? me.hand : null,
      level: s.level,
      target: s.target,
      lives: s.lives,
      stars: s.stars,
      starVotes: s.starVotes,
      pile: s.pile,
      lastPlay: s.lastPlay,
      lastEvent: s.lastEvent,
      phase: s.phase,
      rewards: REWARDS,
      currentPlayerId: null,
      away: s.away || [],
      over: s.over,
      log: s.log,
    };
  },
};
