import { shuffle, addLog } from './util.js';

const N = 8;
const DIRS = [
  [-1, -1], [-1, 0], [-1, 1],
  [0, -1], [0, 1],
  [1, -1], [1, 0], [1, 1],
];
const COLOR_NAME = { black: '흑', white: '백' };
const COLS = 'ABCDEFGH';
const coord = (i) => `${COLS[i % N]}${Math.floor(i / N) + 1}`;

/** seat 이 idx 에 두면 뒤집히는 돌 목록 */
export function flipsFor(board, idx, seat) {
  if (board[idx] !== null) return [];
  const r0 = Math.floor(idx / N);
  const c0 = idx % N;
  const out = [];
  for (const [dr, dc] of DIRS) {
    const line = [];
    let r = r0 + dr;
    let c = c0 + dc;
    while (r >= 0 && r < N && c >= 0 && c < N && board[r * N + c] === 1 - seat) {
      line.push(r * N + c);
      r += dr;
      c += dc;
    }
    if (line.length && r >= 0 && r < N && c >= 0 && c < N && board[r * N + c] === seat) out.push(...line);
  }
  return out;
}

export function legalMoves(board, seat) {
  const out = [];
  for (let i = 0; i < N * N; i++) if (board[i] === null && flipsFor(board, i, seat).length) out.push(i);
  return out;
}

export function countStones(board) {
  const n = [0, 0];
  for (const v of board) if (v === 0 || v === 1) n[v]++;
  return n;
}

export function initialBoard() {
  const b = Array(N * N).fill(null);
  // 표준 배치: D4·E5 백, E4·D5 흑 (흑=0, 백=1)
  b[3 * N + 3] = 1;
  b[4 * N + 4] = 1;
  b[3 * N + 4] = 0;
  b[4 * N + 3] = 0;
  return b;
}

function results(s) {
  const n = countStones(s.board);
  return s.players.map((p, i) => ({ id: p.id, name: p.name, points: n[i] })).sort((a, b) => b.points - a.points);
}

function finishByCount(s) {
  const n = countStones(s.board);
  const [b, w] = s.players;
  if (n[0] === n[1]) {
    s.over = { winners: [], message: `무승부! (${n[0]} : ${n[1]})`, results: results(s) };
  } else {
    const wi = n[0] > n[1] ? 0 : 1;
    s.over = {
      winners: [s.players[wi].id],
      message: `${s.players[wi].name}님 승리! (${b.name} ${n[0]} : ${n[1]} ${w.name})`,
      results: results(s),
    };
  }
}

export default {
  id: 'reversi',
  name: '리버시',
  emoji: '⚪',
  description: '상대 돌을 사이에 끼워 뒤집으며 판을 내 색으로 물들이는 게임',
  category: 'board',
  rules: [
    '8x8 판 가운데 흑백 두 개씩 놓고 시작합니다. 흑이 먼저 둡니다.',
    '내 돌과 새로 놓는 돌 사이에 상대 돌이 일직선(가로·세로·대각선)으로 끼면 모두 내 색으로 뒤집힙니다.',
    '상대 돌을 하나 이상 뒤집을 수 있는 칸에만 둘 수 있습니다. 둘 수 있는 칸은 점으로 표시됩니다.',
    '둘 곳이 없으면 자동으로 차례가 넘어갑니다(패스).',
    '두 사람 모두 둘 곳이 없으면 게임이 끝나고, 돌이 더 많은 쪽이 승리합니다.',
    '언제든 기권할 수 있으며, 기권하면 상대가 승리합니다.',
  ],
  minPlayers: 2,
  maxPlayers: 2,
  defaultMaxPlayers: 2,
  options: [],

  setup(players) {
    const order = shuffle(players.slice(0, 2));
    return {
      size: N,
      players: order.map((p, i) => ({ id: p.id, name: p.name, color: i === 0 ? 'black' : 'white' })),
      board: initialBoard(),
      turn: 0,
      moveCount: 0,
      lastMove: null,
      over: null,
      log: [`${order[0].name}님이 흑(선), ${order[1].name}님이 백입니다.`],
    };
  },

  action(s, pid, a) {
    if (!a || typeof a !== 'object') return { error: '잘못된 동작입니다' };
    if (s.over) return { error: '게임이 끝났습니다' };
    const seat = s.players.findIndex((p) => p.id === pid);
    if (seat < 0) return { error: '플레이어가 아닙니다' };

    if (a.type === 'resign') {
      const other = 1 - seat;
      addLog(s, `🏳️ ${s.players[seat].name}님이 기권했습니다.`);
      s.over = { winners: [s.players[other].id], message: `${s.players[other].name}님 승리! (상대 기권)`, results: results(s) };
      return {};
    }
    if (a.type !== 'place') return { error: '알 수 없는 동작입니다' };
    if (seat !== s.turn) return { error: '당신의 차례가 아닙니다' };
    const { r, c } = a;
    if (!Number.isInteger(r) || !Number.isInteger(c) || r < 0 || c < 0 || r >= N || c >= N) return { error: '판 밖입니다' };
    const idx = r * N + c;
    if (s.board[idx] !== null) return { error: '이미 돌이 있는 자리입니다' };
    const flips = flipsFor(s.board, idx, seat);
    if (!flips.length) return { error: '상대 돌을 뒤집을 수 있는 칸에만 둘 수 있습니다' };

    s.board[idx] = seat;
    for (const f of flips) s.board[f] = seat;
    s.moveCount++;
    s.lastMove = { r, c, index: idx, by: seat, flipped: flips, n: s.moveCount };
    const me = s.players[seat];
    addLog(s, `${me.name}님(${COLOR_NAME[me.color]}) ${coord(idx)} — ${flips.length}개 뒤집기`);

    const other = 1 - seat;
    if (legalMoves(s.board, other).length) {
      s.turn = other;
    } else if (legalMoves(s.board, seat).length) {
      addLog(s, `${s.players[other].name}님은 둘 곳이 없어 패스합니다.`);
      s.turn = seat;
    } else {
      addLog(s, '두 사람 모두 둘 곳이 없어 게임이 끝났습니다.');
      finishByCount(s);
    }
    return {};
  },

  view(s, pid) {
    const seat = s.players.findIndex((p) => p.id === pid);
    const n = countStones(s.board);
    return {
      ...s,
      players: s.players.map((p, i) => ({ ...p, count: n[i] })),
      counts: n,
      currentPlayerId: s.over ? null : s.players[s.turn].id,
      mySeat: seat >= 0 ? seat : null,
      myColor: seat >= 0 ? s.players[seat].color : null,
      legalMoves: s.over ? [] : legalMoves(s.board, s.turn),
    };
  },
};
