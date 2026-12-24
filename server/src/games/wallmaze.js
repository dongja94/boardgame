import { addLog } from './util.js';

export const N = 9;
const DIRS = [[-1, 0], [1, 0], [0, -1], [0, 1]];
// 시작 위치와 목표 변 (seat 순서: 아래, 위, 왼쪽, 오른쪽)
const SEATS = [
  { start: [8, 4], goal: { row: 0 }, side: '아래' },
  { start: [0, 4], goal: { row: 8 }, side: '위' },
  { start: [4, 0], goal: { col: 8 }, side: '왼쪽' },
  { start: [4, 8], goal: { col: 0 }, side: '오른쪽' },
];
// 4인일 때 차례가 시계 방향으로 돌도록: 아래 → 왼쪽 → 위 → 오른쪽
const SEAT_ORDER = { 2: [0, 1], 3: [0, 2, 1], 4: [0, 2, 1, 3] };

const isInt = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
const inB = (r, c) => r >= 0 && r < N && c >= 0 && c < N;
export const wallKey = (w) => `${w.o}:${w.r}:${w.c}`;

/** 벽 목록으로 막힌 칸 사이 경계 집합을 만든다 */
function edgeSet(walls) {
  const set = new Set();
  const add = (r1, c1, r2, c2) => {
    set.add(`${r1},${c1}|${r2},${c2}`);
    set.add(`${r2},${c2}|${r1},${c1}`);
  };
  for (const w of walls) {
    if (w.o === 'h') {
      // 행 r 과 r+1 사이, 열 c, c+1
      add(w.r, w.c, w.r + 1, w.c);
      add(w.r, w.c + 1, w.r + 1, w.c + 1);
    } else {
      // 열 c 와 c+1 사이, 행 r, r+1
      add(w.r, w.c, w.r, w.c + 1);
      add(w.r + 1, w.c, w.r + 1, w.c + 1);
    }
  }
  return set;
}
const blocked = (edges, r1, c1, r2, c2) => edges.has(`${r1},${c1}|${r2},${c2}`);

const atGoal = (goal, r, c) => (goal.row !== undefined ? r === goal.row : c === goal.col);

/** 말을 무시하고 목표 변까지 길이 있는지 BFS 로 확인 */
export function hasPath(edges, from, goal) {
  const seen = new Set([from[0] * N + from[1]]);
  const q = [from];
  while (q.length) {
    const [r, c] = q.shift();
    if (atGoal(goal, r, c)) return true;
    for (const [dr, dc] of DIRS) {
      const nr = r + dr;
      const nc = c + dc;
      if (!inB(nr, nc) || seen.has(nr * N + nc) || blocked(edges, r, c, nr, nc)) continue;
      seen.add(nr * N + nc);
      q.push([nr, nc]);
    }
  }
  return false;
}

/** 벽이 기존 벽과 겹치거나 교차하는지 */
export function wallConflicts(walls, w) {
  return walls.some((x) => {
    if (x.r === w.r && x.c === w.c) return true; // 같은 홈: 겹침(같은 방향) 또는 교차(다른 방향)
    if (x.o !== w.o) return false;
    if (w.o === 'h') return x.r === w.r && Math.abs(x.c - w.c) === 1;
    return x.c === w.c && Math.abs(x.r - w.r) === 1;
  });
}

const active = (s) => s.players.filter((p) => !p.out);

/** 벽을 놓을 수 있는지 검사. 가능하면 null, 아니면 에러 문장 */
export function wallError(s, w) {
  if (!w || (w.o !== 'h' && w.o !== 'v') || !isInt(w.r, 0, N - 2) || !isInt(w.c, 0, N - 2)) return '잘못된 벽 위치입니다';
  if (wallConflicts(s.walls, w)) return '다른 벽과 겹치거나 교차합니다';
  const edges = edgeSet([...s.walls, w]);
  for (const p of active(s)) {
    if (!hasPath(edges, p.pos, p.goal)) return `${p.name}님의 길을 완전히 막을 수 없습니다`;
  }
  return null;
}

/** 해당 플레이어의 말이 이동할 수 있는 칸 [[r,c]...] */
export function pawnMoves(s, pid) {
  const me = s.players.find((p) => p.id === pid);
  if (!me || me.out) return [];
  const edges = edgeSet(s.walls);
  const occ = new Set(active(s).filter((p) => p.id !== pid).map((p) => p.pos[0] * N + p.pos[1]));
  const free = (r, c) => inB(r, c) && !occ.has(r * N + c);
  const out = new Map();
  const [r, c] = me.pos;
  for (const [dr, dc] of DIRS) {
    const r1 = r + dr;
    const c1 = c + dc;
    if (!inB(r1, c1) || blocked(edges, r, c, r1, c1)) continue;
    if (!occ.has(r1 * N + c1)) {
      out.set(r1 * N + c1, [r1, c1]);
      continue;
    }
    // 인접한 말 뛰어넘기
    const r2 = r1 + dr;
    const c2 = c1 + dc;
    if (inB(r2, c2) && !blocked(edges, r1, c1, r2, c2) && free(r2, c2)) {
      out.set(r2 * N + c2, [r2, c2]);
      continue;
    }
    // 뒤가 막혔으면 대각선 옆으로
    const sides = dr === 0 ? [[-1, 0], [1, 0]] : [[0, -1], [0, 1]];
    for (const [sr, sc] of sides) {
      const r3 = r1 + sr;
      const c3 = c1 + sc;
      if (free(r3, c3) && !blocked(edges, r1, c1, r3, c3)) out.set(r3 * N + c3, [r3, c3]);
    }
  }
  return [...out.values()];
}

/** 놓을 수 있는 모든 벽의 키 목록 */
export function legalWalls(s) {
  const out = [];
  for (const o of ['h', 'v']) {
    for (let r = 0; r < N - 1; r++) {
      for (let c = 0; c < N - 1; c++) {
        if (!wallError(s, { o, r, c })) out.push(`${o}:${r}:${c}`);
      }
    }
  }
  return out;
}

const isAway = (s, id) => (s.away || []).includes(id);

/** from 다음 사람부터 기권하지 않은 플레이어 중 다음 차례를 찾는다. 이탈자는 건너뛰며, 모두 이탈했으면 이탈자라도 다음 사람 */
function nextTurn(s, from = s.turn) {
  const n = s.players.length;
  let fallback = -1;
  for (let i = 1; i <= n; i++) {
    const t = (from + i) % n;
    const p = s.players[t];
    if (p.out) continue;
    if (!isAway(s, p.id)) {
      logSkipped(s, from, t);
      s.turn = t;
      return;
    }
    if (fallback < 0) fallback = t;
  }
  if (fallback >= 0) s.turn = fallback;
}

/** from 과 to 사이에서 건너뛴 이탈자를 로그로 남긴다 */
function logSkipped(s, from, to) {
  const n = s.players.length;
  const names = [];
  for (let t = (from + 1) % n; t !== to; t = (t + 1) % n) {
    const p = s.players[t];
    if (!p.out && isAway(s, p.id)) names.push(p.name);
    if (names.length > n) break;
  }
  if (names.length) addLog(s, `💤 ${names.join(', ')}님 자리 비움 — 차례를 건너뜁니다`);
}

/** 서버 동작: 잠시 이탈 / 복귀 */
function setAway(s, a) {
  s.away = s.away || [];
  const idx = s.players.findIndex((p) => p.id === a.pid);
  if (idx < 0) return { error: '참가자가 아닙니다' };
  const p = s.players[idx];
  const away = a.away !== false;
  if (away === isAway(s, p.id)) return {};
  if (away) {
    s.away.push(p.id);
    if (s.over || p.out) return {};
    if (s.turn === idx) {
      addLog(s, `💤 ${p.name}님 자리 비움 — 차례를 건너뜁니다`);
      const before = s.turn;
      // 이탈자 로그는 위에서 남겼으므로 자기 자신은 제외하고 이동
      nextTurn(s, before);
    } else {
      addLog(s, `💤 ${p.name}님이 잠시 자리를 비웠습니다`);
    }
  } else {
    s.away = s.away.filter((id) => id !== p.id);
    if (s.over) return {};
    addLog(s, `🙋 ${p.name}님이 복귀했습니다`);
    // 모두 이탈해 이탈자 차례에서 멈춰 있었다면 복귀자부터 다시 진행
    const curP = s.players[s.turn];
    if (!p.out && (curP.out || isAway(s, curP.id))) s.turn = idx;
  }
  return {};
}

export default {
  id: 'wallmaze',
  name: '벽 미로',
  emoji: '🧱',
  description: '말을 움직이거나 벽을 세워 상대보다 먼저 반대편에 도착하는 길막기 게임',
  category: 'board',
  rules: [
    '9×9 판에서 각자 다른 변에서 출발해 반대편 변에 먼저 도착하면 승리합니다.',
    '내 차례에는 말을 상하좌우로 1칸 옮기거나, 벽 하나를 세웁니다.',
    '바로 옆에 다른 말이 있으면 뛰어넘을 수 있고, 그 뒤가 벽이나 판 끝으로 막혔으면 대각선 옆으로 갑니다.',
    '벽은 2칸 길이로, 칸 사이 홈에 가로 또는 세로로 놓습니다. 벽끼리 겹치거나 십자로 교차할 수 없습니다.',
    '누구라도 목표 변으로 가는 길이 완전히 막히게 벽을 놓을 수는 없습니다.',
    '벽은 2인일 때 각자 10개, 3~4인일 때 각자 5개입니다.',
  ],
  minPlayers: 2,
  maxPlayers: 4,
  defaultMaxPlayers: 2,
  options: [],
  awaySupport: true,

  setup(players) {
    const n = Math.min(Math.max(players.length, 2), 4);
    const order = SEAT_ORDER[n];
    const walls = n === 2 ? 10 : 5;
    return {
      players: players.slice(0, n).map((p, i) => {
        const seat = SEATS[order[i]];
        return { id: p.id, name: p.name, seat: order[i], pos: [...seat.start], goal: { ...seat.goal }, wallsLeft: walls, out: false };
      }),
      walls: [],
      turn: 0,
      lastMove: null,
      moves: 0,
      away: [],
      over: null,
      log: [],
    };
  },

  action(s, pid, a) {
    if (!a || typeof a !== 'object') return { error: '잘못된 동작입니다' };
    if (pid === null && a.type === 'away') return setAway(s, a);
    if (s.over) return { error: '게임이 끝났습니다' };
    const meIdx = s.players.findIndex((p) => p.id === pid);
    if (meIdx < 0) return { error: '참가자가 아닙니다' };
    const me = s.players[meIdx];
    if (me.out) return { error: '이미 기권했습니다' };

    if (a.type === 'resign') {
      me.out = true;
      addLog(s, `${me.name}님이 기권했습니다.`);
      const left = active(s);
      if (left.length === 1) {
        s.over = { winners: [left[0].id], message: `${me.name}님 기권 — ${left[0].name}님 승리!` };
      } else if (s.turn === meIdx) {
        nextTurn(s);
      }
      return {};
    }
    if (a.type !== 'move' && a.type !== 'wall') return { error: '알 수 없는 동작입니다' };
    if (meIdx !== s.turn) return { error: '당신의 차례가 아닙니다' };

    if (a.type === 'move') {
      const r = a.r;
      const c = a.c;
      if (!isInt(r, 0, N - 1) || !isInt(c, 0, N - 1)) return { error: '잘못된 위치입니다' };
      if (!pawnMoves(s, pid).some(([x, y]) => x === r && y === c)) return { error: '그 칸으로는 갈 수 없습니다' };
      const from = me.pos;
      me.pos = [r, c];
      s.lastMove = { type: 'move', pid, from, to: [r, c] };
      s.moves++;
      if (atGoal(me.goal, r, c)) {
        addLog(s, `${me.name}님이 반대편에 도착했습니다!`);
        s.over = { winners: [pid], message: `${me.name}님이 먼저 반대편에 도착해 승리!` };
        return {};
      }
    } else {
      if (me.wallsLeft <= 0) return { error: '남은 벽이 없습니다' };
      const w = { o: a.o, r: a.r, c: a.c };
      const err = wallError(s, w);
      if (err) return { error: err };
      s.walls.push({ ...w, pid });
      me.wallsLeft--;
      s.lastMove = { type: 'wall', pid, wall: w };
      s.moves++;
      addLog(s, `${me.name}님이 ${w.o === 'h' ? '가로' : '세로'} 벽을 세웠습니다. (남은 벽 ${me.wallsLeft}개)`);
    }
    nextTurn(s);
    return {};
  },

  view(s, pid) {
    const cur = s.over ? null : s.players[s.turn];
    const myTurn = cur && cur.id === pid;
    const me = s.players.find((p) => p.id === pid);
    return {
      players: s.players.map((p) => ({
        id: p.id, name: p.name, seat: p.seat, pos: p.out ? null : p.pos, goal: p.goal, wallsLeft: p.wallsLeft, out: p.out,
      })),
      walls: s.walls,
      currentPlayerId: cur ? cur.id : null,
      myMoves: myTurn ? pawnMoves(s, pid) : [],
      myWalls: myTurn && me.wallsLeft > 0 ? legalWalls(s) : [],
      myWallsLeft: me ? me.wallsLeft : 0,
      lastMove: s.lastMove,
      moves: s.moves,
      away: s.away || [],
      over: s.over,
      log: s.log,
    };
  },
};
