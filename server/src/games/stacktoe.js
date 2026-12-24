import { addLog } from './util.js';
import { LINES } from './ultimatettt.js';

export const MAX_MOVES = 50;
export const SIZE_NAME = { 1: '작은 알', 2: '중간 알', 3: '큰 알' };

const isInt = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
const top = (stack) => (stack.length ? stack[stack.length - 1] : null);

/** 맨 위 기준으로 줄을 완성한 플레이어 id 집합 */
export function lineOwners(cells) {
  const tops = cells.map((st) => top(st)?.owner ?? null);
  const set = new Set();
  for (const [a, b, c] of LINES) {
    if (tops[a] && tops[a] === tops[b] && tops[a] === tops[c]) set.add(tops[a]);
  }
  return set;
}

/** size 크기의 알을 놓을 수 있는 칸인지 (빈 칸이거나 맨 위가 더 작은 알) */
export function canCover(stack, size) {
  const t = top(stack);
  return !t || t.size < size;
}

/** 해당 플레이어가 둘 수 있는 모든 수 */
export function legalMoves(s, pid) {
  const p = s.players.find((x) => x.id === pid);
  if (!p) return [];
  const out = [];
  for (const size of [1, 2, 3]) {
    if (p.hand[size] <= 0) continue;
    for (let to = 0; to < 9; to++) if (canCover(s.cells[to], size)) out.push({ type: 'place', size, to });
  }
  for (let from = 0; from < 9; from++) {
    const t = top(s.cells[from]);
    if (!t || t.owner !== pid) continue;
    for (let to = 0; to < 9; to++) if (to !== from && canCover(s.cells[to], t.size)) out.push({ type: 'move', from, to });
  }
  return out;
}

export default {
  id: 'stacktoe',
  name: '겹치기 틱택토',
  emoji: '🥚',
  description: '크기가 다른 알로 상대 알을 덮어 가며 한 줄을 만드는 틱택토',
  category: 'board',
  rules: [
    '각자 큰 알·중간 알·작은 알을 2개씩, 모두 6개 가지고 3×3 판에서 겨룹니다.',
    '내 차례에는 손에 있는 알을 빈 칸에 놓거나, 판 위에 보이는 내 알을 다른 칸으로 옮깁니다.',
    '더 큰 알은 더 작은 알(누구 것이든) 위에 덮어 놓을 수 있습니다. 같은 크기나 더 큰 알 위에는 놓을 수 없습니다.',
    '각 칸은 맨 위에 보이는 알의 주인이 차지합니다. 맨 위 기준으로 3개를 한 줄로 이으면 승리!',
    '알을 옮기면 밑에 있던 알이 드러납니다. 옮긴 뒤 양쪽 모두 줄이 생기면 옮긴 사람이 지고, 옮긴 사람만 줄이 생기면 이깁니다.',
    '같은 칸으로 되돌려 놓을 수는 없습니다. 두 사람 합쳐 50수가 지나도록 승부가 나지 않으면 무승부입니다.',
  ],
  minPlayers: 2,
  maxPlayers: 2,
  defaultMaxPlayers: 2,
  options: [],

  setup(players) {
    return {
      players: players.slice(0, 2).map((p) => ({ id: p.id, name: p.name, hand: { 1: 2, 2: 2, 3: 2 } })),
      cells: Array.from({ length: 9 }, () => []), // 각 칸: 아래→위 [{owner,size}]
      turn: 0,
      moves: 0,
      lastMove: null,
      over: null,
      log: [],
    };
  },

  action(s, pid, a) {
    if (!a || typeof a !== 'object') return { error: '잘못된 동작입니다' };
    if (s.over) return { error: '게임이 끝났습니다' };
    const meIdx = s.players.findIndex((p) => p.id === pid);
    if (meIdx < 0) return { error: '참가자가 아닙니다' };
    const me = s.players[meIdx];
    const other = s.players[1 - meIdx];

    if (a.type === 'resign') {
      addLog(s, `${me.name}님이 기권했습니다.`);
      s.over = { winners: [other.id], message: `${me.name}님 기권 — ${other.name}님 승리!` };
      return {};
    }
    if (a.type !== 'place' && a.type !== 'move') return { error: '알 수 없는 동작입니다' };
    if (meIdx !== s.turn) return { error: '당신의 차례가 아닙니다' };
    if (!isInt(a.to, 0, 8)) return { error: '잘못된 위치입니다' };

    let piece;
    if (a.type === 'place') {
      if (!isInt(a.size, 1, 3)) return { error: '잘못된 알 크기입니다' };
      if (me.hand[a.size] <= 0) return { error: '그 크기의 알이 남아 있지 않습니다' };
      if (!canCover(s.cells[a.to], a.size)) return { error: '더 작은 알 위에만 덮을 수 있습니다' };
      me.hand[a.size]--;
      piece = { owner: pid, size: a.size };
      s.cells[a.to].push(piece);
      s.lastMove = { type: 'place', to: a.to, pid, size: a.size };
      addLog(s, `${me.name}님이 ${SIZE_NAME[a.size]}을 ${a.to + 1}번 칸에 놓았습니다.`);
    } else {
      if (!isInt(a.from, 0, 8)) return { error: '잘못된 위치입니다' };
      if (a.from === a.to) return { error: '같은 칸으로는 옮길 수 없습니다' };
      const t = top(s.cells[a.from]);
      if (!t || t.owner !== pid) return { error: '맨 위에 보이는 내 알만 옮길 수 있습니다' };
      if (!canCover(s.cells[a.to], t.size)) return { error: '더 작은 알 위에만 덮을 수 있습니다' };
      piece = s.cells[a.from].pop();
      s.cells[a.to].push(piece);
      s.lastMove = { type: 'move', from: a.from, to: a.to, pid, size: piece.size };
      addLog(s, `${me.name}님이 ${SIZE_NAME[piece.size]}을 ${a.from + 1}번 → ${a.to + 1}번 칸으로 옮겼습니다.`);
    }
    s.moves++;

    const owners = lineOwners(s.cells);
    if (owners.has(other.id)) {
      s.over = {
        winners: [other.id],
        message: owners.has(pid)
          ? `양쪽 모두 줄이 생겨 옮긴 ${me.name}님이 졌습니다. ${other.name}님 승리!`
          : `밑에 있던 알이 드러나 ${other.name}님의 줄이 완성! ${other.name}님 승리!`,
      };
      return {};
    }
    if (owners.has(pid)) {
      s.over = { winners: [pid], message: `${me.name}님이 한 줄을 완성해 승리!` };
      return {};
    }
    if (s.moves >= MAX_MOVES) {
      s.over = { winners: [], message: `${MAX_MOVES}수가 지나 무승부입니다.` };
      return {};
    }
    s.turn = 1 - s.turn;
    return {};
  },

  view(s, pid) {
    return {
      players: s.players.map((p) => ({ id: p.id, name: p.name, hand: { ...p.hand } })),
      // 스택은 모두 공개 정보(실물 게임에서도 무엇이 덮였는지 기억할 수 있음)
      cells: s.cells.map((st) => st.map((x) => ({ ...x }))),
      currentPlayerId: s.over ? null : s.players[s.turn].id,
      myMoves: !s.over && s.players[s.turn].id === pid ? legalMoves(s, pid) : [],
      moves: s.moves,
      maxMoves: MAX_MOVES,
      lastMove: s.lastMove,
      over: s.over,
      log: s.log,
    };
  },
};
