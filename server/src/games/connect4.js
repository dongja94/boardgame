import { shuffle, addLog } from './util.js';

export const ROWS = 6;
export const COLS = 7;
const DIRS = [
  [0, 1],
  [1, 0],
  [1, 1],
  [1, -1],
];
const COLOR_NAME = { red: '빨강', yellow: '노랑' };

/** board: ROWS*COLS (행 0 = 맨 위). (r,c) 기준 4개 이상 연속이면 그 칸들 반환 */
export function findLine(board, r, c) {
  const who = board[r * COLS + c];
  if (who === null || who === undefined) return null;
  for (const [dr, dc] of DIRS) {
    const cells = [r * COLS + c];
    for (const sgn of [1, -1]) {
      let y = r + dr * sgn;
      let x = c + dc * sgn;
      while (y >= 0 && y < ROWS && x >= 0 && x < COLS && board[y * COLS + x] === who) {
        cells.push(y * COLS + x);
        y += dr * sgn;
        x += dc * sgn;
      }
    }
    if (cells.length >= 4) return cells.sort((a, b) => a - b);
  }
  return null;
}

/** 열에 떨어질 행 (가득 찼으면 -1) */
export function dropRow(board, col) {
  for (let r = ROWS - 1; r >= 0; r--) if (board[r * COLS + col] === null) return r;
  return -1;
}

function endGame(s, winnerIdx, message) {
  s.over = {
    winners: winnerIdx === null ? [] : [s.players[winnerIdx].id],
    message,
    results:
      winnerIdx === null
        ? s.players.map((p) => ({ id: p.id, name: p.name, points: 0 }))
        : [s.players[winnerIdx], s.players[1 - winnerIdx]].map((p, i) => ({ id: p.id, name: p.name, points: i === 0 ? 1 : 0 })),
  };
}

export default {
  id: 'connect4',
  name: '사목 떨어뜨리기',
  emoji: '🔴',
  description: '세워진 7열 판에 원판을 떨어뜨려 먼저 네 개를 잇는 게임',
  category: 'board',
  rules: [
    '7열 6행의 세워진 판에 두 사람이 번갈아 원판을 넣습니다. 빨강이 먼저 둡니다.',
    '열을 고르면 원판이 그 열의 가장 아래 빈칸까지 떨어집니다.',
    '가로·세로·대각선으로 같은 색 네 개를 먼저 이으면 승리합니다.',
    '판이 가득 찰 때까지 아무도 잇지 못하면 무승부입니다.',
    '언제든 기권할 수 있으며, 기권하면 상대가 승리합니다.',
  ],
  minPlayers: 2,
  maxPlayers: 2,
  defaultMaxPlayers: 2,
  options: [],

  setup(players) {
    const order = shuffle(players.slice(0, 2));
    return {
      rows: ROWS,
      cols: COLS,
      players: order.map((p, i) => ({ id: p.id, name: p.name, color: i === 0 ? 'red' : 'yellow' })),
      board: Array(ROWS * COLS).fill(null),
      turn: 0,
      moveCount: 0,
      lastMove: null,
      winLine: null,
      over: null,
      log: [`${order[0].name}님이 빨강(선), ${order[1].name}님이 노랑입니다.`],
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
      endGame(s, other, `${s.players[other].name}님 승리! (상대 기권)`);
      return {};
    }
    if (a.type !== 'drop') return { error: '알 수 없는 동작입니다' };
    if (seat !== s.turn) return { error: '당신의 차례가 아닙니다' };
    const col = a.col;
    if (!Number.isInteger(col) || col < 0 || col >= COLS) return { error: '잘못된 열입니다' };
    const r = dropRow(s.board, col);
    if (r < 0) return { error: '그 열은 가득 찼습니다' };

    const idx = r * COLS + col;
    s.board[idx] = seat;
    s.moveCount++;
    s.lastMove = { r, c: col, index: idx, by: seat, n: s.moveCount };
    const me = s.players[seat];
    const line = findLine(s.board, r, col);
    if (line) {
      s.winLine = line;
      addLog(s, `${me.name}님(${COLOR_NAME[me.color]})이 네 개를 이었습니다!`);
      endGame(s, seat, `${me.name}님 승리! (${COLOR_NAME[me.color]} 사목)`);
      return {};
    }
    if (s.moveCount >= ROWS * COLS) {
      addLog(s, '판이 가득 찼습니다.');
      endGame(s, null, '무승부! 판이 가득 찼습니다.');
      return {};
    }
    s.turn = 1 - s.turn;
    return {};
  },

  view(s, pid) {
    const seat = s.players.findIndex((p) => p.id === pid);
    return {
      ...s,
      currentPlayerId: s.over ? null : s.players[s.turn].id,
      mySeat: seat >= 0 ? seat : null,
      myColor: seat >= 0 ? s.players[seat].color : null,
      fullCols: Array.from({ length: COLS }, (_, c) => s.board[c] !== null),
    };
  },
};
