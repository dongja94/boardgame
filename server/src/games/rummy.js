import { shuffle, addLog } from './util.js';

const COLORS = ['red', 'blue', 'orange', 'black'];

function buildTiles() {
  const t = [];
  let id = 0;
  for (let copy = 0; copy < 2; copy++) {
    for (const color of COLORS) for (let n = 1; n <= 13; n++) t.push({ id: id++, color, n });
  }
  t.push({ id: id++, joker: true, color: 'joker', n: 0 });
  t.push({ id: id++, joker: true, color: 'joker', n: 0 });
  return t;
}
export const TILES = buildTiles(); // 106개

/** 묶음(같은 숫자/다른 색) 또는 줄(같은 색/연속 숫자) 판정. 조커는 빈 자리를 채운다. */
export function analyzeGroup(ids) {
  const ts = ids.map((id) => TILES[id]);
  const len = ts.length;
  if (len < 3) return { valid: false };
  const normals = ts.filter((t) => !t.joker);
  const jokers = ts.filter((t) => t.joker);
  if (!normals.length) return { valid: false };
  let best = null;

  if (
    len <= 4 &&
    normals.every((t) => t.n === normals[0].n) &&
    new Set(normals.map((t) => t.color)).size === normals.length
  ) {
    const ordered = [...normals]
      .sort((a, b) => COLORS.indexOf(a.color) - COLORS.indexOf(b.color))
      .concat(jokers)
      .map((t) => t.id);
    best = { valid: true, type: 'set', value: normals[0].n * len, ordered };
  }

  const nums = normals.map((t) => t.n);
  if (len <= 13 && normals.every((t) => t.color === normals[0].color) && new Set(nums).size === nums.length) {
    const min = Math.min(...nums);
    const max = Math.max(...nums);
    if (max - min + 1 <= len) {
      const start = Math.min(min, 14 - len);
      const byN = new Map(normals.map((t) => [t.n, t.id]));
      const js = jokers.map((t) => t.id);
      const ordered = [];
      let value = 0;
      for (let v = start; v < start + len; v++) {
        value += v;
        ordered.push(byN.has(v) ? byN.get(v) : js.shift());
      }
      if (!best || value > best.value) best = { valid: true, type: 'run', value, ordered };
    }
  }
  return best || { valid: false };
}

const tileValue = (id) => (TILES[id].joker ? 30 : TILES[id].n);
const rackSum = (rack) => rack.reduce((a, id) => a + tileValue(id), 0);
const keyOf = (g) => [...g].sort((a, b) => a - b).join(',');
const looseSort = (g) => [...g].sort((a, b) => (TILES[a].n || 99) - (TILES[b].n || 99) || a - b);

/** 판 위 배치가 타일 수량상 올바른지 확인 (바닥 타일은 유지, 추가 타일은 내 랙에서만) */
function checkBoard(s, p, board) {
  if (!Array.isArray(board) || board.length > 60) return { error: '잘못된 배치입니다' };
  const flat = [];
  for (const g of board) {
    if (!Array.isArray(g)) return { error: '잘못된 배치입니다' };
    for (const id of g) {
      if (!Number.isInteger(id) || id < 0 || id >= TILES.length) return { error: '잘못된 타일입니다' };
      flat.push(id);
    }
  }
  const flatSet = new Set(flat);
  if (flatSet.size !== flat.length) return { error: '중복된 타일이 있습니다' };
  const boardStart = new Set(s.board.flat());
  for (const id of boardStart) if (!flatSet.has(id)) return { error: '바닥에 있던 타일은 가져올 수 없습니다' };
  const rackSet = new Set(p.rack);
  for (const id of flat) if (!boardStart.has(id) && !rackSet.has(id)) return { error: '내 타일이 아닙니다' };
  return {
    board: board.filter((g) => g.length).map((g) => [...g]),
    played: flat.filter((id) => rackSet.has(id)),
  };
}

const isAway = (s, id) => !!s.away?.includes(id);

/** from 다음 자리부터 이탈하지 않은 첫 플레이어 index. 모두 이탈이면 -1 */
function nextActive(s, from) {
  const n = s.players.length;
  for (let k = 1; k <= n; k++) {
    const i = (from + k) % n;
    if (!isAway(s, s.players[i].id)) return i;
  }
  return -1;
}

/** 다음 차례로 (이탈자는 드로우 없이 건너뜀). 모두 이탈이면 그대로 멈춘다. */
function nextTurn(s) {
  const n = s.players.length;
  const skipped = [];
  for (let k = 1; k < n; k++) {
    const p = s.players[(s.turn + k) % n];
    if (!isAway(s, p.id)) break;
    skipped.push(p.name);
  }
  const i = nextActive(s, s.turn);
  if (i < 0) s.turn = (s.turn + 1) % n;
  else {
    if (skipped.length && i !== s.turn) addLog(s, `💤 ${skipped.join(', ')}님 자리 비움 — 차례를 건너뜁니다`);
    s.turn = i;
  }
  s.working = structuredClone(s.board);
}

function finish(s, winner) {
  const results = s.players.map((p) => ({ id: p.id, name: p.name, points: -rackSum(p.rack) }));
  if (winner) {
    const total = results.reduce((a, r) => a - r.points, 0);
    results.find((r) => r.id === winner.id).points = total;
    s.over = { winners: [winner.id], message: `${winner.name}님이 타일을 모두 내려놓아 승리했습니다!`, results };
  } else {
    const max = Math.max(...results.map((r) => r.points));
    const winners = results.filter((r) => r.points === max);
    s.over = {
      winners: winners.map((w) => w.id),
      message: `타일이 모두 떨어졌습니다. 남은 타일 점수가 가장 적은 ${winners.map((w) => w.name).join(', ')}님 승리!`,
      results,
    };
  }
  s.over.results.sort((a, b) => b.points - a.points);
}

export default {
  id: 'rummy',
  name: '타일 러미',
  emoji: '🀄',
  category: 'card',
  description: '숫자 타일로 같은 숫자 묶음과 연속된 숫자 줄을 만들어 먼저 모두 내려놓는 게임',
  rules: [
    '빨강·파랑·주황·검정 1~13 타일 각 2벌과 조커 2개(총 106개), 각자 14개를 받고 시작합니다.',
    '묶음: 같은 숫자, 서로 다른 색 3~4개 / 줄: 같은 색, 연속된 숫자 3개 이상. 조커는 아무 타일이나 대신합니다.',
    '첫 등록은 내 타일만으로 합계 30점 이상을 내려놓아야 합니다 (옵션).',
    '첫 등록 이후에는 바닥의 조합을 자유롭게 쪼개고 합쳐 재배치할 수 있습니다. 단, 턴 종료 시 모든 조합이 올바라야 합니다.',
    '낼 타일이 없거나 내기 싫으면 타일을 1개 가져오고 차례를 넘깁니다.',
    '조작: 타일을 눌러 선택 → 조합의 [여기에 놓기] 또는 [새 조합] 버튼. 랙에서 낸 타일은 턴 중에 랙으로 되돌릴 수 있습니다.',
    '가장 먼저 타일을 모두 내려놓은 사람이 승리합니다.',
  ],
  awaySupport: true,
  minPlayers: 2,
  maxPlayers: 4,
  defaultMaxPlayers: 4,
  options: [
    {
      key: 'initial',
      label: '첫 등록 최소 점수',
      choices: [
        { value: 30, label: '30점 (기본)' },
        { value: 0, label: '제한 없음' },
      ],
      default: 30,
    },
  ],

  setup(players, options) {
    const pool = shuffle(TILES.map((t) => t.id));
    return {
      players: players.map((p) => ({ id: p.id, name: p.name, rack: pool.splice(0, 14), melded: false })),
      pool,
      away: [],
      board: [],
      working: [],
      turn: 0,
      passes: 0,
      initial: Number(options.initial) === 0 ? 0 : 30,
      lastPlay: [],
      over: null,
      log: [],
    };
  },

  action(s, pid, a) {
    if (s.over) return { error: '게임이 끝났습니다' };
    if (pid === null && a?.type === 'away') {
      const q = s.players.find((x) => x.id === a.pid);
      if (!q) return { error: '참가자가 아닙니다' };
      s.away ||= [];
      const away = !!a.away;
      if (isAway(s, q.id) === away) return {};
      if (away) {
        s.away.push(q.id);
        if (s.players[s.turn].id === q.id) {
          // 턴 중 바닥에 임시로 바꾼 내용은 되돌리고 드로우 없이 넘긴다
          addLog(s, `💤 ${q.name}님 자리 비움 — 차례를 건너뜁니다`);
          const before = s.turn;
          const i = nextActive(s, s.turn);
          if (i >= 0 && i !== before) s.turn = i;
          s.working = structuredClone(s.board);
        } else addLog(s, `💤 ${q.name}님 자리 비움`);
      } else {
        s.away = s.away.filter((id) => id !== q.id);
        addLog(s, `🙋 ${q.name}님 복귀`);
        // 모두 이탈해 멈춰 있었다면 다시 진행
        if (isAway(s, s.players[s.turn].id)) {
          s.turn = nextActive(s, s.turn);
          s.working = structuredClone(s.board);
        }
      }
      return {};
    }
    const p = s.players[s.turn];
    if (!p || p.id !== pid) return { error: '당신의 차례가 아닙니다' };

    switch (a.type) {
      case 'update': {
        const r = checkBoard(s, p, a.board);
        if (r.error) return r;
        s.working = r.board.map((g) => {
          const an = analyzeGroup(g);
          return an.valid ? an.ordered : looseSort(g);
        });
        return {};
      }
      case 'reset':
        s.working = structuredClone(s.board);
        return {};
      case 'draw': {
        s.working = structuredClone(s.board);
        if (s.pool.length) {
          p.rack.push(s.pool.pop());
          addLog(s, `${p.name}님이 타일을 1개 가져갔습니다.`);
        } else {
          s.passes++;
          addLog(s, `${p.name}님이 패스했습니다.`);
          if (s.passes >= s.players.length) {
            finish(s, null);
            return {};
          }
        }
        nextTurn(s);
        return {};
      }
      case 'end': {
        const r = checkBoard(s, p, s.working);
        if (r.error) return r;
        if (!r.played.length) return { error: '타일을 1개 이상 내려놓거나, [타일 가져오기]를 누르세요' };
        const infos = r.board.map(analyzeGroup);
        if (infos.some((i) => !i.valid)) return { error: '올바르지 않은 조합이 있습니다 (빨간 테두리)' };
        if (!p.melded) {
          const counts = new Map();
          for (const g of s.board) counts.set(keyOf(g), (counts.get(keyOf(g)) || 0) + 1);
          const rackSet = new Set(p.rack);
          let pts = 0;
          for (let i = 0; i < r.board.length; i++) {
            const g = r.board[i];
            const k = keyOf(g);
            if (g.every((id) => rackSet.has(id))) pts += infos[i].value;
            else if (counts.get(k) > 0) counts.set(k, counts.get(k) - 1);
            else return { error: '첫 등록 전에는 바닥의 조합을 바꿀 수 없습니다' };
          }
          if (pts < s.initial) {
            return { error: `첫 등록은 내 타일만으로 ${s.initial}점 이상이어야 합니다 (현재 ${pts}점)` };
          }
        }
        s.board = infos.map((i) => i.ordered);
        const playedSet = new Set(r.played);
        p.rack = p.rack.filter((id) => !playedSet.has(id));
        p.melded = true;
        s.passes = 0;
        s.lastPlay = r.played;
        addLog(s, `${p.name}님이 타일 ${r.played.length}개를 내려놓았습니다.`);
        if (!p.rack.length) {
          s.working = structuredClone(s.board);
          finish(s, p);
        } else nextTurn(s);
        return {};
      }
      default:
        return { error: '알 수 없는 동작입니다' };
    }
  },

  view(s, pid) {
    const me = s.players.find((p) => p.id === pid);
    const isTurn = s.players[s.turn]?.id === pid;
    const workingSet = new Set(s.working.flat());
    return {
      tiles: TILES,
      board: s.board,
      working: s.working,
      workingInfo: s.working.map((g) => {
        const an = analyzeGroup(g);
        return { valid: an.valid, value: an.value || 0 };
      }),
      players: s.players.map((p, i) => ({
        id: p.id,
        name: p.name,
        melded: p.melded,
        rackCount: i === s.turn ? p.rack.filter((id) => !workingSet.has(id)).length : p.rack.length,
      })),
      turn: s.turn,
      currentPlayerId: s.players[s.turn]?.id,
      poolCount: s.pool.length,
      myRack: me ? (isTurn ? me.rack.filter((id) => !workingSet.has(id)) : me.rack) : null,
      myRackAll: me ? me.rack : null,
      myMelded: me?.melded ?? false,
      initial: s.initial,
      lastPlay: s.lastPlay,
      away: s.away || [],
      over: s.over,
      log: s.log,
    };
  },
};
