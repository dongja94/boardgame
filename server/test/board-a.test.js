import { test } from 'node:test';
import assert from 'node:assert/strict';
import gomoku, { findWin } from '../src/games/gomoku.js';
import connect4, { findLine, ROWS, COLS } from '../src/games/connect4.js';
import reversi, { flipsFor, legalMoves as rvMoves, initialBoard as rvInit } from '../src/games/reversi.js';
import checkers, { legalMoves as ckMoves } from '../src/games/checkers.js';

const players = [
  { id: 'a', name: 'A' },
  { id: 'b', name: 'B' },
];
const P = (s, i) => s.players[i].id; // seat 0 = 선(흑/빨강)

for (const g of [gomoku, connect4, reversi, checkers]) {
  test(`${g.id}: 모듈 메타와 공통 처리`, () => {
    assert.equal(g.category, 'board');
    assert.equal(g.minPlayers, 2);
    assert.equal(g.maxPlayers, 2);
    assert.equal(g.defaultMaxPlayers, 2);
    assert.ok(g.rules.length >= 4);
    const s = g.setup(players, {});
    assert.deepEqual(new Set(s.players.map((p) => p.id)), new Set(['a', 'b']));
    assert.notEqual(s.players[0].color, s.players[1].color);
    // 관전자·서버 예약(null)·알 수 없는 동작 거부
    assert.ok(g.action(s, 'zzz', { type: 'resign' }).error);
    assert.ok(g.action(s, null, { type: 'resign' }).error);
    assert.ok(g.action(s, P(s, 0), { type: 'nope' }).error);
    assert.ok(g.action(s, P(s, 0), null).error);
    const v = g.view(s, P(s, 1));
    assert.equal(v.currentPlayerId, P(s, 0));
    assert.equal(v.mySeat, 1);
    assert.equal(v.myColor, s.players[1].color);
    assert.equal(g.view(s, 'spectator').mySeat, null);
    // 기권
    assert.equal(g.action(s, P(s, 1), { type: 'resign' }).error, undefined);
    assert.deepEqual(s.over.winners, [P(s, 0)]);
    assert.ok(g.action(s, P(s, 0), { type: 'resign' }).error);
    assert.equal(g.view(s, P(s, 0)).currentPlayerId, null);
  });
}

// ── 오목 ──
function gomokuMoves(s, list) {
  for (const [r, c] of list) {
    const res = gomoku.action(s, P(s, s.turn), { type: 'place', r, c });
    assert.equal(res.error, undefined, `place ${r},${c}`);
  }
}

test('gomoku: 차례·입력 검증', () => {
  const s = gomoku.setup(players, {});
  assert.equal(s.rule, 'exact');
  assert.ok(gomoku.action(s, P(s, 1), { type: 'place', r: 7, c: 7 }).error);
  assert.ok(gomoku.action(s, P(s, 0), { type: 'place', r: 15, c: 0 }).error);
  assert.ok(gomoku.action(s, P(s, 0), { type: 'place', r: '7', c: 7 }).error);
  assert.ok(gomoku.action(s, P(s, 0), { type: 'place', r: 1.5, c: 7 }).error);
  gomokuMoves(s, [[7, 7]]);
  assert.ok(gomoku.action(s, P(s, 1), { type: 'place', r: 7, c: 7 }).error);
  assert.deepEqual(s.lastMove, { r: 7, c: 7, index: 7 * 15 + 7, by: 0, n: 1 });
  assert.equal(s.turn, 1);
});

test('gomoku: 가로 5목 승리', () => {
  const s = gomoku.setup(players, {});
  gomokuMoves(s, [[0, 0], [5, 0], [0, 1], [5, 1], [0, 2], [5, 2], [0, 3], [5, 3]]);
  assert.equal(s.over, null);
  gomokuMoves(s, [[0, 4]]);
  assert.deepEqual(s.over.winners, [P(s, 0)]);
  assert.deepEqual(s.winLine, [0, 1, 2, 3, 4]);
  assert.ok(gomoku.action(s, P(s, 1), { type: 'place', r: 9, c: 9 }).error);
});

test('gomoku: 대각선 승리 (백)', () => {
  const s = gomoku.setup(players, {});
  gomokuMoves(s, [[0, 14], [4, 4], [1, 14], [5, 3], [2, 14], [6, 2], [3, 13], [7, 1], [5, 14], [8, 0]]);
  assert.deepEqual(s.over.winners, [P(s, 1)]);
});

test('gomoku: 정확히 5 규칙 — 6목은 승리 아님, 자유룰은 승리', () => {
  const b = Array(225).fill(null);
  for (const c of [0, 1, 2, 4, 5]) b[c] = 0;
  b[3] = 0; // 0~5 6목
  assert.equal(findWin(b, 15, 0, 3, 'exact'), null);
  assert.deepEqual(findWin(b, 15, 0, 3, 'free'), [0, 1, 2, 3, 4, 5]);
  b[5] = null;
  assert.deepEqual(findWin(b, 15, 0, 3, 'exact'), [0, 1, 2, 3, 4]);

  for (const rule of ['exact', 'free']) {
    const s = gomoku.setup(players, { rule });
    // 흑: 0,1,2 / 0,4 / 0,5 를 깔고 0,3 으로 6목 완성
    gomokuMoves(s, [[0, 0], [9, 0], [0, 1], [9, 1], [0, 2], [9, 3], [0, 4], [10, 5], [0, 5], [11, 7], [0, 3]]);
    if (rule === 'exact') {
      assert.equal(s.over, null);
      assert.ok(s.log.some((l) => l.includes('장목')));
    } else {
      assert.deepEqual(s.over.winners, [P(s, 0)]);
    }
  }
});

test('gomoku: 판이 다 차면 무승부', () => {
  const s = gomoku.setup(players, {});
  // 승리가 없도록 미리 채워 두고 마지막 한 칸만 남김
  for (let i = 0; i < 225; i++) {
    const r = Math.floor(i / 15);
    const c = i % 15;
    s.board[i] = (Math.floor(c / 2) + r) % 2; // 2칸씩 줄무늬, 행마다 이동
  }
  s.board[224] = null;
  s.moveCount = 224;
  s.turn = 0;
  gomokuMoves(s, [[14, 14]]);
  assert.ok(s.over);
  assert.deepEqual(s.over.winners, []);
});

// ── 사목 ──
function drops(s, cols) {
  for (const col of cols) assert.equal(connect4.action(s, P(s, s.turn), { type: 'drop', col }).error, undefined, `col ${col}`);
}

test('connect4: 중력·가득 찬 열·입력 검증', () => {
  const s = connect4.setup(players);
  assert.ok(connect4.action(s, P(s, 0), { type: 'drop', col: 7 }).error);
  assert.ok(connect4.action(s, P(s, 0), { type: 'drop', col: '3' }).error);
  assert.ok(connect4.action(s, P(s, 1), { type: 'drop', col: 3 }).error);
  drops(s, [3]);
  assert.equal(s.board[5 * COLS + 3], 0);
  assert.deepEqual([s.lastMove.r, s.lastMove.c], [5, 3]);
  drops(s, [3, 3, 3, 3, 3]);
  assert.equal(s.board[3], 1);
  assert.ok(connect4.action(s, P(s, s.turn), { type: 'drop', col: 3 }).error);
  assert.equal(connect4.view(s, 'a').fullCols[3], true);
});

test('connect4: 세로/가로 승리', () => {
  let s = connect4.setup(players);
  drops(s, [0, 1, 0, 1, 0, 1, 0]);
  assert.deepEqual(s.over.winners, [P(s, 0)]);
  s = connect4.setup(players);
  drops(s, [0, 0, 1, 1, 2, 2]);
  assert.equal(s.over, null);
  drops(s, [3]);
  assert.deepEqual(s.over.winners, [P(s, 0)]);
  assert.deepEqual(s.winLine, [35, 36, 37, 38]);
});

test('connect4: 대각선 승리 판정', () => {
  const b = Array(ROWS * COLS).fill(null);
  // ↗ 대각선: (5,0) (4,1) (3,2) (2,3)
  for (const [r, c] of [[5, 0], [4, 1], [3, 2], [2, 3]]) b[r * COLS + c] = 1;
  assert.deepEqual(findLine(b, 3, 2), [2 * COLS + 3, 3 * COLS + 2, 4 * COLS + 1, 5 * COLS + 0]);
  b[2 * COLS + 3] = 0;
  assert.equal(findLine(b, 3, 2), null);
  // ↘ 대각선 실제 진행
  const s = connect4.setup(players);
  // 빨강이 (2,0)(3,1)(4,2)(5,3) 을 잇도록
  drops(s, [3, 2, 2, 1, 1, 0, 1, 0, 0, 6]);
  assert.equal(s.over, null);
  drops(s, [0]);
  assert.deepEqual(s.over.winners, [P(s, 0)]);
  assert.equal(s.winLine.length, 4);
});

test('connect4: 가득 차면 무승부', () => {
  const s = connect4.setup(players);
  // 열 패턴으로 4목 없이 채우기
  const order = [0, 1, 0, 1, 0, 1, 1, 0, 1, 0, 1, 0, 2, 3, 2, 3, 2, 3, 3, 2, 3, 2, 3, 2, 4, 5, 4, 5, 4, 5, 5, 4, 5, 4, 5, 4, 6, 6, 6, 6, 6, 6];
  drops(s, order);
  assert.ok(s.over);
  assert.deepEqual(s.over.winners, []);
});

// ── 리버시 ──
test('reversi: 시작 배치·합법수·뒤집기', () => {
  const s = reversi.setup(players);
  const v = reversi.view(s, P(s, 0));
  assert.deepEqual(v.counts, [2, 2]);
  assert.deepEqual([...v.legalMoves].sort((a, b) => a - b), [19, 26, 37, 44]);
  assert.ok(reversi.action(s, P(s, 0), { type: 'place', r: 0, c: 0 }).error);
  assert.ok(reversi.action(s, P(s, 0), { type: 'place', r: 3, c: 3 }).error);
  assert.ok(reversi.action(s, P(s, 1), { type: 'place', r: 2, c: 3 }).error);
  assert.equal(reversi.action(s, P(s, 0), { type: 'place', r: 2, c: 3 }).error, undefined);
  assert.equal(s.board[3 * 8 + 3], 0);
  assert.deepEqual(s.lastMove.flipped, [27]);
  assert.deepEqual(reversi.view(s, 'a').counts, [4, 1]);
  assert.equal(s.turn, 1);
});

test('reversi: 여러 방향 동시 뒤집기', () => {
  const b = Array(64).fill(null);
  // 가운데 (3,3) 에 흑이 두면 오른쪽·아래·대각선 모두 뒤집힘
  for (const i of [3 * 8 + 4, 4 * 8 + 3, 4 * 8 + 4]) b[i] = 1;
  for (const i of [3 * 8 + 5, 5 * 8 + 3, 5 * 8 + 5]) b[i] = 0;
  assert.deepEqual(flipsFor(b, 3 * 8 + 3, 0).sort((a, c) => a - c), [28, 35, 36]);
  assert.deepEqual(flipsFor(b, 3 * 8 + 3, 1), []);
  assert.deepEqual(rvMoves(rvInit(), 1).sort((a, c) => a - c), [20, 29, 34, 43]);
});

test('reversi: 자동 패스와 종료·돌 개수', () => {
  const s = reversi.setup(players);
  // 흑이 A1 에 두면 백 B1 을 뒤집음. 그 후 백이 둘 곳 없음 → 패스, 흑도 없음 → 종료
  s.board = Array(64).fill(null);
  s.board[1] = 1; // B1 백
  s.board[2] = 0; // C1 흑
  s.board[63] = 1; // H8 백 (아무와도 안 엮임)
  s.board[62] = 1;
  s.board[61] = 0;
  s.turn = 0;
  // 흑 A1: B1 뒤집기. 백: H8/G8 쪽에서 F8 흑을 끼울 자리 E8? (백 E8 → F8 사이 흑 하나, G8 백) 가능
  assert.equal(reversi.action(s, P(s, 0), { type: 'place', r: 0, c: 0 }).error, undefined);
  assert.equal(s.turn, 1);
  assert.equal(s.over, null);
  // 백 E8 → F8 뒤집힘. 이제 흑: 남은 흑돌은 A1~C1 (줄 끝) → 백 돌 끼울 곳 없음 → 패스
  assert.equal(reversi.action(s, P(s, 1), { type: 'place', r: 7, c: 4 }).error, undefined);
  assert.ok(s.over, '둘 다 둘 곳이 없으면 종료');
  const counts = s.over.results.map((r) => r.points);
  assert.deepEqual(counts, [4, 3]);
  assert.deepEqual(s.over.winners, [P(s, 1)]);
  assert.ok(s.log.some((l) => l.includes('게임이 끝')));
});

test('reversi: 상대 돌을 모두 뒤집으면 종료', () => {
  const s = reversi.setup(players);
  s.board = Array(64).fill(null);
  s.board[0] = 0; // A1 흑
  s.board[1] = 1; // B1 백
  s.board[24] = 0; // A4 흑
  s.board[32] = 1; // A5 백
  s.board[40] = 1; // A6 백
  s.board[48] = 0; // A7 흑
  s.turn = 0;
  assert.equal(reversi.action(s, P(s, 0), { type: 'place', r: 0, c: 2 }).error, undefined); // C1: B1 뒤집기
  assert.equal(s.turn, 1);
  assert.equal(reversi.action(s, P(s, 1), { type: 'place', r: 2, c: 0 }).error, undefined); // A3: A4 뒤집기
  assert.equal(s.turn, 0);
  assert.equal(reversi.action(s, P(s, 0), { type: 'place', r: 1, c: 0 }).error, undefined); // A2: A3~A6 뒤집기
  assert.deepEqual([...s.lastMove.flipped].sort((x, y) => x - y), [16, 24, 32, 40]);
  assert.ok(s.over);
  assert.deepEqual(s.over.winners, [P(s, 0)]);
  assert.deepEqual(s.over.results.map((r) => r.points), [9, 0]);
});

test('reversi: 패스 로그 (상대 패스 후 내가 계속)', () => {
  const s = reversi.setup(players);
  s.board = Array(64).fill(null);
  // 흑 A1, 백 B1, (C1 빈칸) / 흑 A3, 백 B3, (C3 빈칸)
  s.board[0] = 0;
  s.board[1] = 1;
  s.board[16] = 0;
  s.board[17] = 1;
  s.turn = 0;
  // 흑 C1 → 백은 B3 하나뿐인데 흑 돌을 끼울 수 없음 → 패스, 흑은 C3 가능 → 흑 계속
  assert.equal(reversi.action(s, P(s, 0), { type: 'place', r: 0, c: 2 }).error, undefined);
  assert.equal(s.turn, 0);
  assert.ok(s.log.some((l) => l.includes('패스')));
  assert.equal(reversi.view(s, P(s, 0)).currentPlayerId, P(s, 0));
});

// ── 체커 ──
const sq = (r, c) => r * 8 + c;
function emptyCheckers(opts = {}) {
  const s = checkers.setup(players, opts);
  s.board = Array(64).fill(null);
  return s;
}

test('checkers: 시작 배치와 첫 수', () => {
  const s = checkers.setup(players, {});
  assert.equal(s.board.filter((p) => p?.s === 0).length, 12);
  assert.equal(s.board.filter((p) => p?.s === 1).length, 12);
  assert.ok(s.board.every((p, i) => !p || (Math.floor(i / 8) + (i % 8)) % 2 === 1));
  const moves = ckMoves(s.board, 0);
  assert.equal(moves.length, 7);
  assert.ok(moves.every((m) => m.capture === null));
  const v0 = checkers.view(s, P(s, 0));
  assert.equal(v0.legalMoves.length, 7);
  assert.equal(checkers.view(s, P(s, 1)).legalMoves.length, 0);
  // 뒤로/옆으로 이동 불가
  assert.ok(checkers.action(s, P(s, 0), { type: 'move', from: sq(5, 0), to: sq(6, 1) }).error);
  assert.ok(checkers.action(s, P(s, 0), { type: 'move', from: sq(5, 0), to: sq(5, 2) }).error);
  assert.ok(checkers.action(s, P(s, 0), { type: 'move', from: 'x', to: 3 }).error);
  assert.equal(checkers.action(s, P(s, 0), { type: 'move', from: sq(5, 0), to: sq(4, 1) }).error, undefined);
  assert.equal(s.turn, 1);
  assert.deepEqual(s.lastMove.path, [sq(5, 0), sq(4, 1)]);
});

test('checkers: 강제 점프', () => {
  const s = emptyCheckers();
  s.board[sq(5, 2)] = { s: 0, k: false };
  s.board[sq(5, 6)] = { s: 0, k: false };
  s.board[sq(4, 3)] = { s: 1, k: false };
  s.board[sq(0, 1)] = { s: 1, k: false };
  const legal = ckMoves(s.board, 0);
  assert.deepEqual(legal, [{ from: sq(5, 2), to: sq(3, 4), capture: sq(4, 3) }]);
  const err = checkers.action(s, P(s, 0), { type: 'move', from: sq(5, 6), to: sq(4, 7) }).error;
  assert.match(err, /반드시/);
  assert.equal(checkers.view(s, P(s, 0)).mustCapture, true);
  assert.equal(checkers.action(s, P(s, 0), { type: 'move', from: sq(5, 2), to: sq(3, 4) }).error, undefined);
  assert.equal(s.board[sq(4, 3)], null);
  assert.equal(s.turn, 1);
  assert.deepEqual(s.lastMove.captured, [sq(4, 3)]);
});

test('checkers: 연속 점프는 같은 말로 계속', () => {
  const s = emptyCheckers();
  s.board[sq(7, 0)] = { s: 0, k: false };
  s.board[sq(5, 4)] = { s: 0, k: false };
  s.board[sq(6, 1)] = { s: 1, k: false };
  s.board[sq(4, 3)] = { s: 1, k: false };
  s.board[sq(0, 7)] = { s: 1, k: false };
  // (7,0) → (5,2) 로 첫 점프 (다른 말 (5,4)도 (4,3)을 잡을 수 있음)
  assert.equal(ckMoves(s.board, 0).length, 2);
  assert.equal(checkers.action(s, P(s, 0), { type: 'move', from: sq(7, 0), to: sq(5, 2) }).error, undefined);
  assert.equal(s.chain, sq(5, 2));
  assert.equal(s.turn, 0, '연속 점프 중이면 차례 유지');
  // 다른 말로는 못 뜀
  assert.match(checkers.action(s, P(s, 0), { type: 'move', from: sq(5, 4), to: sq(3, 2) }).error, /연속 점프/);
  assert.ok(checkers.action(s, P(s, 1), { type: 'move', from: sq(0, 7), to: sq(1, 6) }).error);
  assert.deepEqual(checkers.view(s, P(s, 0)).legalMoves, [{ from: sq(5, 2), to: sq(3, 4), capture: sq(4, 3) }]);
  assert.equal(checkers.action(s, P(s, 0), { type: 'move', from: sq(5, 2), to: sq(3, 4) }).error, undefined);
  assert.equal(s.chain, null);
  assert.equal(s.turn, 1);
  assert.deepEqual(s.lastMove.path, [sq(7, 0), sq(5, 2), sq(3, 4)]);
  assert.deepEqual(s.lastMove.captured, [sq(6, 1), sq(4, 3)]);
  assert.equal(s.quietTurns, 0);
});

test('checkers: 킹 승격 (승격 시 차례 종료) 과 뒤로 이동', () => {
  const s = emptyCheckers();
  s.board[sq(1, 2)] = { s: 0, k: false };
  s.board[sq(6, 5)] = { s: 1, k: false };
  s.board[sq(7, 0)] = { s: 0, k: false };
  assert.equal(checkers.action(s, P(s, 0), { type: 'move', from: sq(1, 2), to: sq(0, 3) }).error, undefined);
  assert.equal(s.board[sq(0, 3)].k, true);
  assert.ok(s.log.some((l) => l.includes('킹')));
  assert.equal(s.turn, 1);
  assert.equal(checkers.action(s, P(s, 1), { type: 'move', from: sq(6, 5), to: sq(7, 6) }).error, undefined);
  assert.equal(s.board[sq(7, 6)].k, true);
  // 흑 킹은 뒤로(아래로) 이동 가능
  const kingMoves = ckMoves(s.board, 0).filter((m) => m.from === sq(0, 3));
  assert.deepEqual(kingMoves.map((m) => m.to).sort((a, b) => a - b), [sq(1, 2), sq(1, 4)]);
  assert.equal(checkers.action(s, P(s, 0), { type: 'move', from: sq(0, 3), to: sq(1, 4) }).error, undefined);
});

test('checkers: 승격하는 점프는 연속 점프를 끝낸다', () => {
  const s = emptyCheckers();
  s.board[sq(2, 1)] = { s: 0, k: false };
  s.board[sq(1, 2)] = { s: 1, k: false };
  s.board[sq(1, 4)] = { s: 1, k: false }; // 킹이 되면 (0,3)→(2,5) 점프 가능하지만 차례 끝
  s.board[sq(5, 0)] = { s: 1, k: false };
  assert.equal(checkers.action(s, P(s, 0), { type: 'move', from: sq(2, 1), to: sq(0, 3) }).error, undefined);
  assert.equal(s.chain, null);
  assert.equal(s.turn, 1);
});

test('checkers: 상대 말 전멸 / 움직일 수 없음 → 승리', () => {
  let s = emptyCheckers();
  s.board[sq(5, 2)] = { s: 0, k: false };
  s.board[sq(4, 3)] = { s: 1, k: false };
  checkers.action(s, P(s, 0), { type: 'move', from: sq(5, 2), to: sq(3, 4) });
  assert.deepEqual(s.over.winners, [P(s, 0)]);
  assert.match(s.over.message, /모두/);

  s = emptyCheckers();
  // 백 (0,1) 이 흑에게 막힘: (1,0) 흑, (1,2) 흑, (2,3) 흑 → 점프 자리도 막힘
  s.board[sq(0, 1)] = { s: 1, k: false };
  s.board[sq(1, 0)] = { s: 0, k: false };
  s.board[sq(1, 2)] = { s: 0, k: false };
  s.board[sq(2, 3)] = { s: 0, k: false };
  s.board[sq(6, 1)] = { s: 0, k: false };
  assert.equal(checkers.action(s, P(s, 0), { type: 'move', from: sq(6, 1), to: sq(5, 0) }).error, undefined);
  assert.deepEqual(s.over.winners, [P(s, 0)]);
  assert.match(s.over.message, /움직일 수 없음/);
});

test('checkers: 무잡기 무승부 옵션', () => {
  for (const [opt, expectOver] of [[40, true], [0, false]]) {
    const s = emptyCheckers({ drawRule: opt });
    s.board[sq(7, 0)] = { s: 0, k: true };
    s.board[sq(0, 7)] = { s: 1, k: true };
    for (let i = 0; i < 80; i++) {
      const seat = s.turn;
      const from = s.board.findIndex((p) => p?.s === seat);
      const r = Math.floor(from / 8);
      const to = seat === 0 ? (r === 7 ? sq(6, 1) : sq(7, 0)) : r === 0 ? sq(1, 6) : sq(0, 7);
      assert.equal(checkers.action(s, P(s, seat), { type: 'move', from, to }).error, undefined, `turn ${i}`);
    }
    assert.equal(!!s.over, expectOver);
    if (expectOver) assert.deepEqual(s.over.winners, []);
  }
});

test('checkers: 무작위 시뮬레이션이 정상 종료', () => {
  for (let game = 0; game < 20; game++) {
    const s = checkers.setup(players, {});
    let guard = 0;
    while (!s.over && guard++ < 2000) {
      const v = checkers.view(s, P(s, s.turn));
      assert.ok(v.legalMoves.length > 0);
      const m = v.legalMoves[Math.floor(Math.random() * v.legalMoves.length)];
      assert.equal(checkers.action(s, P(s, s.turn), { type: 'move', from: m.from, to: m.to }).error, undefined);
    }
    assert.ok(s.over);
    const n = s.board.filter(Boolean).length;
    assert.ok(n <= 24);
  }
});

test('reversi/gomoku/connect4: 무작위 시뮬레이션이 정상 종료', () => {
  for (let k = 0; k < 10; k++) {
    const s = reversi.setup(players);
    let guard = 0;
    while (!s.over && guard++ < 200) {
      const lm = reversi.view(s, 'a').legalMoves;
      const i = lm[Math.floor(Math.random() * lm.length)];
      assert.equal(reversi.action(s, P(s, s.turn), { type: 'place', r: Math.floor(i / 8), c: i % 8 }).error, undefined);
    }
    assert.ok(s.over);
    const tot = s.over.results.reduce((a, r) => a + r.points, 0);
    assert.ok(tot <= 64);

    const c4 = connect4.setup(players);
    guard = 0;
    while (!c4.over && guard++ < 100) {
      const open = [...Array(COLS).keys()].filter((c) => c4.board[c] === null);
      drops(c4, [open[Math.floor(Math.random() * open.length)]]);
    }
    assert.ok(c4.over);

    const g = gomoku.setup(players, { rule: 'free' });
    guard = 0;
    while (!g.over && guard++ < 300) {
      const empty = g.board.map((v, i) => (v === null ? i : -1)).filter((i) => i >= 0);
      const i = empty[Math.floor(Math.random() * empty.length)];
      gomokuMoves(g, [[Math.floor(i / 15), i % 15]]);
    }
    assert.ok(g.over);
  }
});
