import { shuffle, addLog } from './util.js';

const SIZE = 15;
const DIRS = [
  [0, 1],
  [1, 0],
  [1, 1],
  [1, -1],
];
const COLOR_NAME = { black: '흑', white: '백' };

/** (r,c) 에 놓인 돌 기준으로 방향별 연속 줄을 구한다. [{len, cells}] */
export function linesThrough(board, size, r, c) {
  const who = board[r * size + c];
  const out = [];
  for (const [dr, dc] of DIRS) {
    const cells = [[r, c]];
    for (const sgn of [1, -1]) {
      let y = r + dr * sgn;
      let x = c + dc * sgn;
      while (y >= 0 && y < size && x >= 0 && x < size && board[y * size + x] === who) {
        cells.push([y, x]);
        y += dr * sgn;
        x += dc * sgn;
      }
    }
    out.push({ len: cells.length, cells: cells.map(([y, x]) => y * size + x).sort((a, b) => a - b) });
  }
  return out;
}

/** 승리 줄(인덱스 배열) 또는 null */
export function findWin(board, size, r, c, rule) {
  for (const l of linesThrough(board, size, r, c)) {
    if (rule === 'free' ? l.len >= 5 : l.len === 5) return l.cells;
  }
  return null;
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
  id: 'gomoku',
  name: '오목',
  emoji: '⚫',
  description: '15x15 판에 번갈아 돌을 놓아 먼저 다섯 개를 잇는 전통 대결',
  category: 'board',
  rules: [
    '흑과 백이 번갈아 15x15 판의 교차점에 돌을 하나씩 놓습니다. 흑이 먼저 둡니다.',
    '가로·세로·대각선으로 돌 다섯 개를 연속으로 이으면 승리합니다.',
    "'정확히 5' 규칙에서는 여섯 개 이상 이어진 줄(장목)은 승리로 인정되지 않습니다.",
    "'자유룰'에서는 여섯 개 이상 이어도 승리입니다.",
    '판이 모두 차면 무승부입니다. 언제든 기권할 수 있으며, 기권하면 상대가 승리합니다.',
    '실수 방지를 위해 칸을 한 번 누르면 미리보기, 같은 칸을 다시 누르면 착수됩니다.',
  ],
  minPlayers: 2,
  maxPlayers: 2,
  defaultMaxPlayers: 2,
  options: [
    {
      key: 'rule',
      label: '규칙',
      choices: [
        { value: 'exact', label: '정확히 5 (장목 무효)' },
        { value: 'free', label: '자유룰 (장목도 승리)' },
      ],
      default: 'exact',
    },
  ],

  setup(players, options = {}) {
    const order = shuffle(players.slice(0, 2));
    return {
      size: SIZE,
      rule: options.rule === 'free' ? 'free' : 'exact',
      players: order.map((p, i) => ({ id: p.id, name: p.name, color: i === 0 ? 'black' : 'white' })),
      board: Array(SIZE * SIZE).fill(null),
      turn: 0,
      moveCount: 0,
      lastMove: null,
      winLine: null,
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
      endGame(s, other, `${s.players[other].name}님 승리! (상대 기권)`);
      return {};
    }
    if (a.type !== 'place') return { error: '알 수 없는 동작입니다' };
    if (seat !== s.turn) return { error: '당신의 차례가 아닙니다' };
    const r = a.r;
    const c = a.c;
    if (!Number.isInteger(r) || !Number.isInteger(c) || r < 0 || c < 0 || r >= s.size || c >= s.size) {
      return { error: '판 밖입니다' };
    }
    const idx = r * s.size + c;
    if (s.board[idx] !== null) return { error: '이미 돌이 있는 자리입니다' };

    s.board[idx] = seat;
    s.moveCount++;
    s.lastMove = { r, c, index: idx, by: seat, n: s.moveCount };
    const me = s.players[seat];
    const win = findWin(s.board, s.size, r, c, s.rule);
    if (win) {
      s.winLine = win;
      addLog(s, `${me.name}님(${COLOR_NAME[me.color]})이 오목을 완성했습니다!`);
      endGame(s, seat, `${me.name}님 승리! (${COLOR_NAME[me.color]} 오목)`);
      return {};
    }
    if (s.rule === 'exact' && linesThrough(s.board, s.size, r, c).some((l) => l.len > 5)) {
      addLog(s, `${me.name}님의 장목(6목 이상)은 승리로 인정되지 않습니다.`);
    }
    if (s.moveCount >= s.size * s.size) {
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
    };
  },
};
