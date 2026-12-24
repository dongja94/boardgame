import { addLog } from './util.js';

export const LINES = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8],
  [0, 3, 6], [1, 4, 7], [2, 5, 8],
  [0, 4, 8], [2, 4, 6],
];
const MARKS = ['X', 'O'];

/** 9칸 배열에서 3개 연속인 값(null/'draw' 제외)을 찾는다 */
export function lineWinner(arr) {
  for (const [a, b, c] of LINES) {
    const v = arr[a];
    if (v && v !== 'draw' && v === arr[b] && v === arr[c]) return v;
  }
  return null;
}

const isInt = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;

/** 지금 둘 수 있는 작은 판 목록 */
export function allowedBoards(s) {
  if (s.over) return [];
  if (s.forced !== null && s.small[s.forced] === null) return [s.forced];
  const out = [];
  for (let b = 0; b < 9; b++) if (s.small[b] === null) out.push(b);
  return out;
}

function finishByCount(s) {
  const counts = s.players.map((p) => s.small.filter((v) => v === p.id).length);
  const results = s.players
    .map((p, i) => ({ id: p.id, name: p.name, points: counts[i] }))
    .sort((a, b) => b.points - a.points);
  if (counts[0] === counts[1]) {
    s.over = { winners: [], message: `더 둘 곳이 없습니다. 차지한 판 ${counts[0]}:${counts[1]} 무승부!`, results };
  } else {
    const w = counts[0] > counts[1] ? s.players[0] : s.players[1];
    s.over = { winners: [w.id], message: `더 둘 곳이 없습니다. 차지한 판 수로 ${w.name}님 승리! (${Math.max(...counts)}:${Math.min(...counts)})`, results };
  }
}

export default {
  id: 'ultimatettt',
  name: '얼티밋 틱택토',
  emoji: '#️⃣',
  description: '작은 틱택토 9판이 모인 큰 판에서 겨루는 두뇌 대결',
  category: 'board',
  rules: [
    '3×3 작은 판 9개가 모여 큰 판 하나를 이룹니다. 두 사람이 X와 O로 번갈아 둡니다.',
    '상대가 작은 판의 어느 칸에 두었는지가, 내가 다음에 둘 큰 판의 위치를 정합니다. (예: 오른쪽 위 칸 → 오른쪽 위 판)',
    '보내진 판이 이미 끝났다면(승리 또는 무승부) 아무 판에나 둘 수 있습니다.',
    '작은 판에서 3개를 연속으로 놓으면 그 판을 차지합니다.',
    '차지한 작은 판이 큰 판에서 3개 연속이 되면 승리합니다.',
    '더 둘 곳이 없으면 차지한 작은 판이 많은 사람이 이기고, 같으면 무승부입니다.',
  ],
  minPlayers: 2,
  maxPlayers: 2,
  defaultMaxPlayers: 2,
  options: [],

  setup(players) {
    return {
      players: players.slice(0, 2).map((p, i) => ({ id: p.id, name: p.name, mark: MARKS[i] })),
      cells: Array(81).fill(null), // board*9 + cell → pid
      small: Array(9).fill(null), // null | pid | 'draw'
      forced: null,
      turn: 0,
      lastMove: null,
      moves: 0,
      over: null,
      log: [],
    };
  },

  action(s, pid, a) {
    if (!a || typeof a !== 'object') return { error: '잘못된 동작입니다' };
    if (s.over) return { error: '게임이 끝났습니다' };
    const meIdx = s.players.findIndex((p) => p.id === pid);
    if (meIdx < 0) return { error: '참가자가 아닙니다' };

    if (a.type === 'resign') {
      const other = s.players[1 - meIdx];
      addLog(s, `${s.players[meIdx].name}님이 기권했습니다.`);
      s.over = { winners: [other.id], message: `${s.players[meIdx].name}님 기권 — ${other.name}님 승리!` };
      return {};
    }
    if (a.type !== 'place') return { error: '알 수 없는 동작입니다' };
    if (meIdx !== s.turn) return { error: '당신의 차례가 아닙니다' };
    const b = a.board;
    const c = a.cell;
    if (!isInt(b, 0, 8) || !isInt(c, 0, 8)) return { error: '잘못된 위치입니다' };
    if (!allowedBoards(s).includes(b)) return { error: '그 판에는 둘 수 없습니다' };
    if (s.cells[b * 9 + c] !== null) return { error: '이미 놓인 칸입니다' };

    const me = s.players[meIdx];
    s.cells[b * 9 + c] = pid;
    s.lastMove = { board: b, cell: c, pid };
    s.moves++;
    const sub = s.cells.slice(b * 9, b * 9 + 9);
    if (lineWinner(sub) === pid) {
      s.small[b] = pid;
      addLog(s, `${me.name}님이 ${b + 1}번 판을 차지했습니다!`);
    } else if (sub.every((v) => v !== null)) {
      s.small[b] = 'draw';
      addLog(s, `${b + 1}번 판은 무승부로 끝났습니다.`);
    }
    if (lineWinner(s.small) === pid) {
      s.over = {
        winners: [pid],
        message: `${me.name}님이 큰 판에서 3개를 이어 승리!`,
        results: s.players
          .map((p) => ({ id: p.id, name: p.name, points: s.small.filter((v) => v === p.id).length }))
          .sort((x, y) => (x.id === pid ? -1 : y.id === pid ? 1 : 0)),
      };
      return {};
    }
    s.forced = c;
    s.turn = 1 - s.turn;
    if (allowedBoards(s).length === 0) finishByCount(s);
    return {};
  },

  view(s) {
    return {
      players: s.players.map((p) => ({ ...p, boardsWon: s.small.filter((v) => v === p.id).length })),
      cells: s.cells,
      small: s.small,
      allowed: allowedBoards(s),
      free: s.forced === null || s.small[s.forced] !== null,
      currentPlayerId: s.over ? null : s.players[s.turn].id,
      lastMove: s.lastMove,
      moves: s.moves,
      over: s.over,
      log: s.log,
    };
  },
};
