import { shuffle, addLog } from './util.js';

const N = 8;
const COLOR_NAME = { black: '흑', white: '백' };
const coord = (i) => `${'ABCDEFGH'[i % N]}${N - Math.floor(i / N)}`;
const inside = (r, c) => r >= 0 && r < N && c >= 0 && c < N;
/** 흑(0)은 아래쪽(행 5~7)에서 위로, 백(1)은 위쪽(행 0~2)에서 아래로 */
const forward = (seat) => (seat === 0 ? -1 : 1);
const lastRow = (seat) => (seat === 0 ? 0 : N - 1);

export function initialBoard() {
  const b = Array(N * N).fill(null);
  for (let r = 0; r < N; r++) {
    for (let c = 0; c < N; c++) {
      if ((r + c) % 2 !== 1) continue;
      if (r <= 2) b[r * N + c] = { s: 1, k: false };
      else if (r >= 5) b[r * N + c] = { s: 0, k: false };
    }
  }
  return b;
}

function pieceMoves(board, i, jumpsOnly) {
  const p = board[i];
  if (!p) return { steps: [], jumps: [] };
  const r = Math.floor(i / N);
  const c = i % N;
  const drs = p.k ? [-1, 1] : [forward(p.s)];
  const steps = [];
  const jumps = [];
  for (const dr of drs) {
    for (const dc of [-1, 1]) {
      const r1 = r + dr;
      const c1 = c + dc;
      if (!inside(r1, c1)) continue;
      const mid = board[r1 * N + c1];
      if (!mid) {
        if (!jumpsOnly) steps.push({ from: i, to: r1 * N + c1, capture: null });
        continue;
      }
      if (mid.s === p.s) continue;
      const r2 = r + 2 * dr;
      const c2 = c + 2 * dc;
      if (inside(r2, c2) && !board[r2 * N + c2]) jumps.push({ from: i, to: r2 * N + c2, capture: r1 * N + c1 });
    }
  }
  return { steps, jumps };
}

/** 현재 둘 수 있는 수 목록. chain 이 있으면 그 말의 점프만, 점프가 하나라도 있으면 점프만(강제). */
export function legalMoves(board, seat, chain = null) {
  if (chain !== null && chain !== undefined) return pieceMoves(board, chain, true).jumps;
  const steps = [];
  const jumps = [];
  for (let i = 0; i < N * N; i++) {
    if (board[i]?.s !== seat) continue;
    const m = pieceMoves(board, i, false);
    steps.push(...m.steps);
    jumps.push(...m.jumps);
  }
  return jumps.length ? jumps : steps;
}

export function countPieces(board) {
  const n = [0, 0];
  for (const p of board) if (p) n[p.s]++;
  return n;
}

function results(s) {
  const n = countPieces(s.board);
  return s.players.map((p, i) => ({ id: p.id, name: p.name, points: n[i] })).sort((a, b) => b.points - a.points);
}

export default {
  id: 'checkers',
  name: '체커',
  emoji: '🟤',
  description: '대각선으로 전진하며 상대 말을 뛰어넘어 잡는 고전 전략 게임',
  category: 'board',
  rules: [
    '8x8 판의 어두운 칸만 사용하며, 각자 12개의 말로 시작합니다. 흑이 먼저 둡니다.',
    '말은 대각선 앞쪽 빈칸으로 한 칸 이동합니다.',
    '대각선으로 붙은 상대 말 너머가 비어 있으면 뛰어넘어 잡습니다. 잡을 수 있으면 반드시 잡아야 합니다.',
    '잡은 뒤 같은 말로 또 잡을 수 있으면 계속 뛰어야 하며, 더 뛸 수 없으면 차례가 끝납니다.',
    '상대 쪽 끝줄에 도착하면 킹이 되어 뒤로도 움직일 수 있습니다 (킹이 되면 그 차례는 끝).',
    '상대 말을 모두 잡거나, 상대가 움직일 수 없게 만들면 승리합니다.',
    "'무잡기 무승부' 옵션이 켜져 있으면 각자 40수(총 80수) 동안 잡기가 없을 때 무승부입니다.",
    '언제든 기권할 수 있으며, 기권하면 상대가 승리합니다.',
  ],
  minPlayers: 2,
  maxPlayers: 2,
  defaultMaxPlayers: 2,
  options: [
    {
      key: 'drawRule',
      label: '무잡기 무승부',
      choices: [
        { value: 40, label: '각자 40수 무잡기 시 무승부' },
        { value: 0, label: '사용 안 함' },
      ],
      default: 40,
    },
  ],

  setup(players, options = {}) {
    const order = shuffle(players.slice(0, 2));
    const dr = Number(options.drawRule);
    return {
      size: N,
      drawLimit: dr === 0 ? 0 : 40,
      players: order.map((p, i) => ({ id: p.id, name: p.name, color: i === 0 ? 'black' : 'white' })),
      board: initialBoard(),
      turn: 0,
      chain: null,
      quietTurns: 0,
      turnCount: 0,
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
    if (a.type !== 'move') return { error: '알 수 없는 동작입니다' };
    if (seat !== s.turn) return { error: '당신의 차례가 아닙니다' };
    const { from, to } = a;
    if (!Number.isInteger(from) || !Number.isInteger(to) || from < 0 || to < 0 || from >= N * N || to >= N * N) {
      return { error: '잘못된 칸입니다' };
    }
    const legal = legalMoves(s.board, seat, s.chain);
    const mv = legal.find((m) => m.from === from && m.to === to);
    if (!mv) {
      if (s.chain !== null) return { error: '연속 점프 중입니다. 같은 말로 계속 잡아야 합니다' };
      if (legal.some((m) => m.capture !== null)) return { error: '잡을 수 있는 말이 있으면 반드시 잡아야 합니다' };
      return { error: '그곳으로 움직일 수 없습니다' };
    }

    const me = s.players[seat];
    if (s.chain === null) s.lastMove = { by: seat, path: [from], captured: [] };
    const piece = s.board[from];
    s.board[from] = null;
    s.board[to] = piece;
    s.lastMove.path.push(to);
    if (mv.capture !== null) {
      s.board[mv.capture] = null;
      s.lastMove.captured.push(mv.capture);
    }
    let promoted = false;
    if (!piece.k && Math.floor(to / N) === lastRow(seat)) {
      piece.k = true;
      promoted = true;
    }

    if (mv.capture !== null && !promoted && pieceMoves(s.board, to, true).jumps.length) {
      s.chain = to;
      return {};
    }

    // 차례 종료
    const lm = s.lastMove;
    const caps = lm.captured.length;
    addLog(
      s,
      `${me.name}님(${COLOR_NAME[me.color]}) ${lm.path.map(coord).join(caps ? '×' : '→')}` +
        (caps ? ` — ${caps}개 잡음` : '') +
        (promoted ? ' 👑 킹!' : ''),
    );
    s.chain = null;
    s.turnCount++;
    s.quietTurns = caps ? 0 : s.quietTurns + 1;
    const other = 1 - seat;
    s.turn = other;

    const n = countPieces(s.board);
    if (n[other] === 0) {
      s.over = { winners: [me.id], message: `${me.name}님 승리! (상대 말을 모두 잡음)`, results: results(s) };
      return {};
    }
    if (!legalMoves(s.board, other).length) {
      addLog(s, `${s.players[other].name}님은 움직일 수 있는 말이 없습니다.`);
      s.over = { winners: [me.id], message: `${me.name}님 승리! (상대가 움직일 수 없음)`, results: results(s) };
      return {};
    }
    if (s.drawLimit && s.quietTurns >= s.drawLimit * 2) {
      addLog(s, `각자 ${s.drawLimit}수 동안 잡기가 없었습니다.`);
      s.over = { winners: [], message: `무승부! (각자 ${s.drawLimit}수 동안 잡기 없음)`, results: results(s) };
    }
    return {};
  },

  view(s, pid) {
    const seat = s.players.findIndex((p) => p.id === pid);
    const n = countPieces(s.board);
    const myTurn = !s.over && seat === s.turn;
    return {
      ...s,
      players: s.players.map((p, i) => ({ ...p, pieces: n[i] })),
      currentPlayerId: s.over ? null : s.players[s.turn].id,
      mySeat: seat >= 0 ? seat : null,
      myColor: seat >= 0 ? s.players[seat].color : null,
      legalMoves: myTurn ? legalMoves(s.board, seat, s.chain) : [],
      mustCapture: !s.over && legalMoves(s.board, s.turn, s.chain).some((m) => m.capture !== null),
    };
  },
};
