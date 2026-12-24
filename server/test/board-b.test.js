import { test } from 'node:test';
import assert from 'node:assert/strict';
import ut from '../src/games/ultimatettt.js';
import st, { lineOwners, canCover, legalMoves, MAX_MOVES } from '../src/games/stacktoe.js';
import wm, { pawnMoves, wallConflicts, wallError, legalWalls } from '../src/games/wallmaze.js';

const players = (n) => Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `P${i}` }));
const ok = (r) => assert.equal(r.error, undefined, r.error);

// ───────── 얼티밋 틱택토 ─────────

test('ultimatettt: 첫 수는 자유, 이후 상대가 둔 칸 위치의 판으로 지정', () => {
  const s = ut.setup(players(2));
  assert.equal(ut.view(s, 'p0').allowed.length, 9);
  assert.ok(ut.action(s, 'p1', { type: 'place', board: 0, cell: 0 }).error, '차례 아님');
  ok(ut.action(s, 'p0', { type: 'place', board: 4, cell: 2 }));
  assert.deepEqual(ut.view(s, 'p1').allowed, [2]);
  assert.match(ut.action(s, 'p1', { type: 'place', board: 3, cell: 0 }).error, /판/);
  ok(ut.action(s, 'p1', { type: 'place', board: 2, cell: 4 }));
  assert.deepEqual(ut.view(s, 'p0').allowed, [4]);
  assert.match(ut.action(s, 'p0', { type: 'place', board: 4, cell: 2 }).error, /이미/);
  assert.deepEqual(s.lastMove, { board: 2, cell: 4, pid: 'p1' });
});

test('ultimatettt: 잘못된 입력 거부', () => {
  const s = ut.setup(players(2));
  for (const a of [{ type: 'place', board: 9, cell: 0 }, { type: 'place', board: '1', cell: 0 }, { type: 'place', board: 0, cell: -1 }, { type: 'x' }, null]) {
    assert.ok(ut.action(s, 'p0', a).error);
  }
  assert.ok(ut.action(s, 'zz', { type: 'place', board: 0, cell: 0 }).error);
});

test('ultimatettt: 끝난 판으로 보내지면 자유 선택, 작은 판 승리', () => {
  const s = ut.setup(players(2));
  // 판 0 을 p0 가 차지하도록 셀 배치
  s.cells[0] = s.cells[1] = 'p0';
  s.forced = 0;
  ok(ut.action(s, 'p0', { type: 'place', board: 0, cell: 2 }));
  assert.equal(s.small[0], 'p0');
  // p1 은 판 2 로 보내짐 → 판 2 에서 0번 칸에 두면 p0 가 끝난 판 0 으로 보내짐
  ok(ut.action(s, 'p1', { type: 'place', board: 2, cell: 0 }));
  const v = ut.view(s, 'p0');
  assert.equal(v.free, true);
  assert.equal(v.allowed.length, 8);
  assert.ok(!v.allowed.includes(0));
  assert.ok(ut.action(s, 'p0', { type: 'place', board: 0, cell: 5 }).error, '끝난 판에는 못 둠');
  ok(ut.action(s, 'p0', { type: 'place', board: 7, cell: 1 }));
});

test('ultimatettt: 무승부 판도 끝난 판으로 취급', () => {
  const s = ut.setup(players(2));
  // 판 5: 줄 없이 8칸 채움 → 마지막 칸으로 무승부
  const fill = ['p0', 'p1', 'p0', 'p0', 'p1', 'p1', 'p1', 'p0', null];
  fill.forEach((v, i) => (s.cells[45 + i] = v));
  s.forced = 5;
  ok(ut.action(s, 'p0', { type: 'place', board: 5, cell: 8 }));
  assert.equal(s.small[5], 'draw');
});

test('ultimatettt: 큰 판 3연속 승리', () => {
  const s = ut.setup(players(2));
  s.small[0] = s.small[1] = 'p0';
  s.cells[18] = s.cells[19] = 'p0';
  s.forced = 2;
  ok(ut.action(s, 'p0', { type: 'place', board: 2, cell: 2 }));
  assert.deepEqual(s.over.winners, ['p0']);
  assert.ok(ut.action(s, 'p1', { type: 'place', board: 3, cell: 0 }).error);
});

test('ultimatettt: 둘 곳이 없으면 차지한 판 수로 승부', () => {
  const s = ut.setup(players(2));
  // 판 0..7 결정, 판 8 에 한 칸만 남음
  s.small = ['p0', 'p1', 'p0', 'p1', 'p0', 'p1', 'p1', 'p0', null];
  const fill = ['p0', 'p1', 'p0', 'p0', 'p1', 'p1', 'p1', 'p0', null];
  fill.forEach((v, i) => (s.cells[72 + i] = v));
  s.forced = 8;
  s.turn = 1;
  ok(ut.action(s, 'p1', { type: 'place', board: 8, cell: 8 }));
  assert.equal(s.small[8], 'draw');
  assert.ok(s.over);
  assert.deepEqual(s.over.winners, []); // 4:4
  // 승부가 나는 경우: p1 이 마지막 판을 차지해 5:4
  const s2 = ut.setup(players(2));
  s2.small = ['p0', 'p1', 'p0', 'p0', 'p1', 'p1', 'p1', 'p0', null];
  s2.cells[72] = s2.cells[73] = 'p1';
  s2.forced = 8;
  s2.turn = 1;
  ok(ut.action(s2, 'p1', { type: 'place', board: 8, cell: 2 }));
  assert.equal(s2.small[8], 'p1');
  assert.deepEqual(s2.over.winners, ['p1']);
  assert.match(s2.over.message, /5:4/);
});

test('ultimatettt: 기권과 전체 시뮬레이션', () => {
  const s = ut.setup(players(2));
  ok(ut.action(s, 'p1', { type: 'resign' }));
  assert.deepEqual(s.over.winners, ['p0']);
  // 무작위 진행이 항상 끝나는지
  for (let g = 0; g < 30; g++) {
    const t = ut.setup(players(2));
    let guard = 0;
    while (!t.over && guard++ < 100) {
      const v = ut.view(t, t.players[t.turn].id);
      const b = v.allowed[Math.floor(Math.random() * v.allowed.length)];
      const cells = [...Array(9).keys()].filter((c) => t.cells[b * 9 + c] === null);
      ok(ut.action(t, v.currentPlayerId, { type: 'place', board: b, cell: cells[Math.floor(Math.random() * cells.length)] }));
    }
    assert.ok(t.over, '게임이 끝나야 함');
  }
});

// ───────── 겹치기 틱택토 ─────────

const piece = (owner, size) => ({ owner, size });

test('stacktoe: 덮기 크기 규칙', () => {
  assert.equal(canCover([], 1), true);
  assert.equal(canCover([piece('p0', 1)], 2), true);
  assert.equal(canCover([piece('p0', 2)], 2), false);
  assert.equal(canCover([piece('p1', 3)], 3), false);
  const s = st.setup(players(2));
  ok(st.action(s, 'p0', { type: 'place', size: 2, to: 4 }));
  assert.match(st.action(s, 'p1', { type: 'place', size: 2, to: 4 }).error, /작은/);
  assert.match(st.action(s, 'p1', { type: 'place', size: 1, to: 4 }).error, /작은/);
  ok(st.action(s, 'p1', { type: 'place', size: 3, to: 4 })); // 상대 말 덮기
  assert.equal(s.cells[4].length, 2);
  assert.equal(s.cells[4][1].owner, 'p1');
  // 내 말 위에도 덮을 수 있음
  ok(st.action(s, 'p0', { type: 'place', size: 1, to: 0 }));
  ok(st.action(s, 'p1', { type: 'place', size: 1, to: 8 }));
  ok(st.action(s, 'p0', { type: 'place', size: 3, to: 0 }));
  assert.equal(s.cells[0].length, 2);
  assert.equal(s.players[0].hand[3], 1);
});

test('stacktoe: 손에 없는 알, 남의 알 이동, 같은 칸 이동 거부', () => {
  const s = st.setup(players(2));
  s.players[0].hand[1] = 0;
  assert.match(st.action(s, 'p0', { type: 'place', size: 1, to: 0 }).error, /남아/);
  ok(st.action(s, 'p0', { type: 'place', size: 2, to: 0 }));
  ok(st.action(s, 'p1', { type: 'place', size: 3, to: 1 }));
  assert.match(st.action(s, 'p0', { type: 'move', from: 1, to: 2 }).error, /내 알/);
  assert.match(st.action(s, 'p0', { type: 'move', from: 0, to: 0 }).error, /같은/);
  assert.match(st.action(s, 'p0', { type: 'move', from: 0, to: 1 }).error, /작은/);
  assert.ok(st.action(s, 'p0', { type: 'place', size: 4, to: 3 }).error);
  assert.ok(st.action(s, 'p0', { type: 'place', size: 1, to: 9 }).error);
  assert.ok(st.action(s, 'p1', { type: 'place', size: 1, to: 3 }).error, '차례 아님');
  ok(st.action(s, 'p0', { type: 'move', from: 0, to: 2 }));
  assert.equal(s.cells[0].length, 0);
  assert.deepEqual(s.lastMove, { type: 'move', from: 0, to: 2, pid: 'p0', size: 2 });
});

test('stacktoe: 맨 위 기준 줄 판정과 덮어서 막기', () => {
  const s = st.setup(players(2));
  s.cells[0] = [piece('p0', 1)];
  s.cells[1] = [piece('p0', 1)];
  // p1 이 2번 칸 대신 1번 칸을 덮으면 p0 줄 무산
  s.turn = 1;
  ok(st.action(s, 'p1', { type: 'place', size: 2, to: 1 }));
  assert.equal(lineOwners(s.cells).size, 0);
  ok(st.action(s, 'p0', { type: 'place', size: 3, to: 2 }));
  assert.equal(s.over, null);
});

test('stacktoe: 들어 올려 드러난 상대 줄 → 상대 승', () => {
  const s = st.setup(players(2));
  s.cells[0] = [piece('p1', 1)];
  s.cells[1] = [piece('p1', 1)];
  s.cells[2] = [piece('p1', 1), piece('p0', 3)]; // p0 의 큰 알이 p1 줄을 막고 있음
  ok(st.action(s, 'p0', { type: 'move', from: 2, to: 5 }));
  assert.deepEqual(s.over.winners, ['p1']);
});

test('stacktoe: 이동 후 양쪽 다 줄이면 옮긴 사람 패배, 옮긴 사람만 줄이면 승리', () => {
  const s = st.setup(players(2));
  // p1 줄: 0,1,2 (2번 칸은 p0 큰 알이 덮음). p0: 3,4 + 2번 칸 알을 5로 옮기면 3,4,5 완성
  s.cells[0] = [piece('p1', 1)];
  s.cells[1] = [piece('p1', 1)];
  s.cells[2] = [piece('p1', 1), piece('p0', 3)];
  s.cells[3] = [piece('p0', 2)];
  s.cells[4] = [piece('p0', 2)];
  ok(st.action(s, 'p0', { type: 'move', from: 2, to: 5 }));
  assert.deepEqual(s.over.winners, ['p1']);
  assert.match(s.over.message, /양쪽/);

  const s2 = st.setup(players(2));
  s2.cells[2] = [piece('p1', 1), piece('p0', 3)];
  s2.cells[3] = [piece('p0', 2)];
  s2.cells[4] = [piece('p0', 2)];
  ok(st.action(s2, 'p0', { type: 'move', from: 2, to: 5 }));
  assert.deepEqual(s2.over.winners, ['p0']);
});

test('stacktoe: 50수 무승부, 합법 수 목록, 기권', () => {
  const s = st.setup(players(2));
  s.cells[0] = [piece('p0', 3)];
  s.cells[8] = [piece('p1', 3)];
  s.players[0].hand = { 1: 0, 2: 0, 3: 0 };
  s.players[1].hand = { 1: 0, 2: 0, 3: 0 };
  const seq = [[0, 1], [8, 7], [1, 0], [7, 8]];
  let i = 0;
  while (!s.over) {
    const [from, to] = seq[i % 4];
    ok(st.action(s, s.players[s.turn].id, { type: 'move', from, to }));
    i++;
  }
  assert.equal(i, MAX_MOVES);
  assert.deepEqual(s.over.winners, []);

  const t = st.setup(players(2));
  assert.equal(legalMoves(t, 'p0').length, 27);
  assert.equal(st.view(t, 'p0').myMoves.length, 27);
  assert.equal(st.view(t, 'p1').myMoves.length, 0);
  ok(st.action(t, 'p0', { type: 'resign' }));
  assert.deepEqual(t.over.winners, ['p1']);
});

test('stacktoe: 무작위 시뮬레이션은 항상 끝난다', () => {
  for (let g = 0; g < 50; g++) {
    const s = st.setup(players(2));
    let guard = 0;
    while (!s.over && guard++ < 60) {
      const pid = s.players[s.turn].id;
      const ms = legalMoves(s, pid);
      assert.ok(ms.length > 0);
      ok(st.action(s, pid, ms[Math.floor(Math.random() * ms.length)]));
    }
    assert.ok(s.over);
    const total = s.cells.reduce((a, c) => a + c.length, 0) + s.players.reduce((a, p) => a + p.hand[1] + p.hand[2] + p.hand[3], 0);
    assert.equal(total, 12);
  }
});

// ───────── 벽 미로 ─────────

const sortCells = (a) => a.map(([r, c]) => `${r},${c}`).sort();

test('wallmaze: 시작 배치와 벽 개수', () => {
  const s2 = wm.setup(players(2));
  assert.deepEqual(s2.players.map((p) => p.pos), [[8, 4], [0, 4]]);
  assert.deepEqual(s2.players.map((p) => p.wallsLeft), [10, 10]);
  const s4 = wm.setup(players(4));
  assert.deepEqual(s4.players.map((p) => p.wallsLeft), [5, 5, 5, 5]);
  assert.equal(new Set(s4.players.map((p) => p.seat)).size, 4);
  const s3 = wm.setup(players(3));
  assert.deepEqual(s3.players.map((p) => p.wallsLeft), [5, 5, 5]);
  const v = wm.view(s2, 'p0');
  assert.deepEqual(sortCells(v.myMoves), sortCells([[7, 4], [8, 3], [8, 5]]));
  assert.equal(v.myWalls.length, 128);
  assert.equal(wm.view(s2, 'p1').myMoves.length, 0);
});

test('wallmaze: 이동과 차례, 벽에 막힘', () => {
  const s = wm.setup(players(2));
  assert.ok(wm.action(s, 'p1', { type: 'move', r: 1, c: 4 }).error);
  assert.ok(wm.action(s, 'p0', { type: 'move', r: 6, c: 4 }).error, '2칸 이동 불가');
  ok(wm.action(s, 'p0', { type: 'wall', o: 'h', r: 7, c: 4 })); // p0 바로 위를 막음 (열 4,5)
  assert.equal(s.players[0].wallsLeft, 9);
  ok(wm.action(s, 'p1', { type: 'move', r: 1, c: 4 }));
  assert.ok(wm.action(s, 'p0', { type: 'move', r: 7, c: 4 }).error, '벽에 막힘');
  assert.deepEqual(sortCells(pawnMoves(s, 'p0')), sortCells([[8, 3], [8, 5]]));
});

test('wallmaze: 벽 겹침·교차 금지', () => {
  const walls = [{ o: 'h', r: 3, c: 3 }];
  assert.equal(wallConflicts(walls, { o: 'h', r: 3, c: 3 }), true); // 같은 자리
  assert.equal(wallConflicts(walls, { o: 'v', r: 3, c: 3 }), true); // 십자 교차
  assert.equal(wallConflicts(walls, { o: 'h', r: 3, c: 4 }), true); // 반 겹침
  assert.equal(wallConflicts(walls, { o: 'h', r: 3, c: 2 }), true);
  assert.equal(wallConflicts(walls, { o: 'h', r: 3, c: 5 }), false); // 이어 붙이기 OK
  assert.equal(wallConflicts(walls, { o: 'v', r: 3, c: 4 }), false); // T자 OK
  assert.equal(wallConflicts(walls, { o: 'v', r: 2, c: 3 }), false);
  const vw = [{ o: 'v', r: 3, c: 3 }];
  assert.equal(wallConflicts(vw, { o: 'v', r: 4, c: 3 }), true);
  assert.equal(wallConflicts(vw, { o: 'v', r: 2, c: 3 }), true);
  assert.equal(wallConflicts(vw, { o: 'v', r: 5, c: 3 }), false);
  const s = wm.setup(players(2));
  ok(wm.action(s, 'p0', { type: 'wall', o: 'h', r: 3, c: 3 }));
  assert.match(wm.action(s, 'p1', { type: 'wall', o: 'v', r: 3, c: 3 }).error, /교차/);
  assert.ok(wm.action(s, 'p1', { type: 'wall', o: 'h', r: 8, c: 0 }).error, '범위 밖');
  assert.ok(wm.action(s, 'p1', { type: 'wall', o: 'x', r: 0, c: 0 }).error);
  assert.ok(!wm.view(s, 'p1').myWalls.includes('v:3:3'));
});

test('wallmaze: BFS 로 완전 차단 금지', () => {
  const t = wm.setup(players(2));
  t.players[0].pos = [8, 0];
  // 가로벽(6행 아래, 0~1열)이 있는 상태에서 세로벽(1|2열, 7~8행)을 더하면 (7..8, 0..1) 상자에 갇힘
  t.walls = [{ o: 'h', r: 6, c: 0 }];
  assert.match(wallError(t, { o: 'v', r: 7, c: 1 }), /P0님의 길/);
  t.turn = 1;
  assert.ok(wm.action(t, 'p1', { type: 'wall', o: 'v', r: 7, c: 1 }).error);
  assert.ok(!legalWalls(t).includes('v:7:1'));
  // 다른 사람(p1)의 길도 보호
  const u = wm.setup(players(2));
  u.players[1].pos = [0, 8];
  u.walls = [{ o: 'v', r: 0, c: 7 }];
  assert.match(wallError(u, { o: 'h', r: 1, c: 7 }), /P1님의 길/);
});

test('wallmaze: 뛰어넘기와 대각선 이동', () => {
  const s = wm.setup(players(2));
  s.players[0].pos = [5, 4];
  s.players[1].pos = [4, 4];
  assert.deepEqual(sortCells(pawnMoves(s, 'p0')), sortCells([[3, 4], [6, 4], [5, 3], [5, 5]]));
  // 뒤가 벽으로 막히면 대각선
  s.walls = [{ o: 'h', r: 3, c: 4 }];
  assert.deepEqual(sortCells(pawnMoves(s, 'p0')), sortCells([[4, 3], [4, 5], [6, 4], [5, 3], [5, 5]]));
  // 대각선 한쪽이 벽이면 그쪽 불가
  s.walls = [{ o: 'h', r: 3, c: 4 }, { o: 'v', r: 3, c: 4 }];
  assert.deepEqual(sortCells(pawnMoves(s, 'p0')), sortCells([[4, 3], [6, 4], [5, 3], [5, 5]]));
  // 판 끝에서 뛰어넘기 → 대각선
  s.walls = [];
  s.players[0].pos = [1, 4];
  s.players[1].pos = [0, 4];
  assert.deepEqual(sortCells(pawnMoves(s, 'p0')), sortCells([[0, 3], [0, 5], [2, 4], [1, 3], [1, 5]]));
  // 사이에 벽이 있으면 뛰어넘기도 불가
  s.players[0].pos = [5, 4];
  s.players[1].pos = [4, 4];
  s.walls = [{ o: 'h', r: 4, c: 3 }];
  assert.deepEqual(sortCells(pawnMoves(s, 'p0')), sortCells([[6, 4], [5, 3], [5, 5]]));
  // 실제 action 으로 뛰어넘기
  s.walls = [];
  ok(wm.action(s, 'p0', { type: 'move', r: 3, c: 4 }));
  assert.deepEqual(s.players[0].pos, [3, 4]);
  assert.deepEqual(s.lastMove, { type: 'move', pid: 'p0', from: [5, 4], to: [3, 4] });
});

test('wallmaze: 4인 — 뒤에 다른 말이 있으면 대각선, 기권 처리', () => {
  const s = wm.setup(players(4));
  const [a, b, c] = s.players;
  a.pos = [5, 4];
  b.pos = [4, 4];
  c.pos = [3, 4];
  assert.deepEqual(sortCells(pawnMoves(s, a.id)), sortCells([[4, 3], [4, 5], [6, 4], [5, 3], [5, 5]]));
  // 기권: 차례 넘어가고 말 제거
  ok(wm.action(s, 'p0', { type: 'resign' }));
  assert.equal(s.turn, 1);
  assert.equal(wm.view(s, 'p1').players[0].pos, null);
  ok(wm.action(s, 'p2', { type: 'resign' }));
  assert.equal(s.over, null);
  ok(wm.action(s, 'p1', { type: 'resign' }));
  assert.deepEqual(s.over.winners, ['p3']);
});

test('wallmaze: 남은 벽 없음, 목표 도착 승리, 4인 가로 목표', () => {
  const s = wm.setup(players(2));
  s.players[0].wallsLeft = 0;
  assert.match(wm.action(s, 'p0', { type: 'wall', o: 'h', r: 0, c: 0 }).error, /남은 벽/);
  assert.deepEqual(wm.view(s, 'p0').myWalls, []);
  s.players[0].pos = [1, 0];
  ok(wm.action(s, 'p0', { type: 'move', r: 0, c: 0 }));
  assert.deepEqual(s.over.winners, ['p0']);

  const f = wm.setup(players(4));
  const left = f.players.find((p) => p.seat === 2);
  assert.deepEqual(left.goal, { col: 8 });
  left.pos = [2, 7];
  f.turn = f.players.indexOf(left);
  ok(wm.action(f, left.id, { type: 'move', r: 2, c: 8 }));
  assert.deepEqual(f.over.winners, [left.id]);
});

test('wallmaze: 무작위 시뮬레이션 — 벽을 다 써도 항상 길이 있다', () => {
  for (let g = 0; g < 8; g++) {
    const s = wm.setup(players(g % 2 ? 4 : 2));
    let guard = 0;
    while (!s.over && guard++ < 600) {
      const pid = s.players[s.turn].id;
      const v = wm.view(s, pid);
      if (v.myWalls.length && Math.random() < 0.5) {
        const [o, r, c] = v.myWalls[Math.floor(Math.random() * v.myWalls.length)].split(':');
        ok(wm.action(s, pid, { type: 'wall', o, r: +r, c: +c }));
      } else {
        assert.ok(v.myMoves.length > 0);
        const [r, c] = v.myMoves[Math.floor(Math.random() * v.myMoves.length)];
        ok(wm.action(s, pid, { type: 'move', r, c }));
      }
    }
    assert.ok(s.players.every((p) => p.wallsLeft >= 0));
  }
});
