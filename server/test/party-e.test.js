import { test } from 'node:test';
import assert from 'node:assert/strict';
import drawrelay, { sheetFor, kindOf, validImage, MAX_IMAGE, TIMEOUT_TEXT } from '../src/games/drawrelay.js';
import bluffbloom, { FLOWER as F, THORN as T } from '../src/games/bluffbloom.js';

const players = (n) => Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `P${i}` }));
const IMG = (tag = 'AAAA') => `data:image/webp;base64,${tag}`;
const ok = (r) => assert.equal(r.error, undefined, r.error);

// ───────── 그림 릴레이 ─────────

test('drawrelay: 시트 회전과 단계 종류', () => {
  assert.equal(kindOf(0), 'text');
  assert.equal(kindOf(1), 'draw');
  // 4명: 단계 k 에서 플레이어 i 는 시트 (i-k) mod 4
  assert.equal(sheetFor(4, 0, 0), 0);
  assert.equal(sheetFor(4, 0, 1), 3);
  assert.equal(sheetFor(4, 1, 1), 0);
  assert.equal(sheetFor(4, 3, 3), 0);
  // 각 단계마다 모든 시트가 정확히 한 명에게, 그리고 자기 시트는 마지막 단계까지 다시 오지 않음
  for (const n of [3, 4, 7, 10]) {
    for (let k = 0; k < n; k++) {
      const got = new Set(Array.from({ length: n }, (_, i) => sheetFor(n, i, k)));
      assert.equal(got.size, n);
    }
    for (let i = 0; i < n; i++) {
      const seen = new Set(Array.from({ length: n }, (_, k) => sheetFor(n, i, k)));
      assert.equal(seen.size, n, '한 바퀴 동안 같은 시트를 두 번 받지 않음');
    }
  }
});

test('drawrelay: 제출과 다음 사람이 받는 항목, view 숨김', () => {
  const g = drawrelay;
  const s = g.setup(players(3), {});
  assert.equal(s.totalSteps, 3);
  assert.equal(s.drawSec, 90);
  ok(g.action(s, 'p0', { type: 'submit', step: 0, text: '  고양이가   피아노를 친다 ' }));
  assert.equal(s.sheets[0].entries[0].content, '고양이가 피아노를 친다');
  assert.ok(g.action(s, 'p0', { type: 'submit', step: 0, text: '또' }).error, '중복 제출 거부');
  assert.ok(g.action(s, 'p1', { type: 'submit', step: 0, text: '   ' }).error, '빈 문장 거부');
  assert.ok(g.action(s, 'p1', { type: 'submit', step: 0, image: IMG() }).error, '글 단계에 그림 거부');
  assert.ok(g.action(s, 'zz', { type: 'submit', step: 0, text: 'x' }).error, '참가자 아님');

  // 다른 사람의 문장은 view 에 없음
  const v0 = g.view(s, 'p1');
  assert.equal(JSON.stringify(v0).includes('고양이'), false);
  assert.equal(v0.players[0].submitted, true);
  assert.equal(v0.sheets, undefined);

  ok(g.action(s, 'p1', { type: 'submit', step: 0, text: '문장B' }));
  const r = g.action(s, 'p2', { type: 'submit', step: 0, text: '문장C' });
  ok(r);
  assert.equal(s.step, 1);
  assert.ok(r.after && r.after.action.type === 'timeout' && r.after.action.step === 1);
  assert.ok(r.after.ms >= 90_000);

  // 단계 1: p1 은 p0 의 시트(문장) 를 받아 그림
  const v1 = g.view(s, 'p1');
  assert.equal(v1.kind, 'draw');
  assert.deepEqual(v1.task.prev, { kind: 'text', content: '고양이가 피아노를 친다' });
  assert.equal(JSON.stringify(v1).includes('문장B'), false);
  assert.equal(JSON.stringify(v1).includes('문장C'), false);
  assert.equal(g.view(s, 'p2').task.prev.content, '문장B');
  assert.equal(g.view(s, 'p0').task.prev.content, '문장C');

  // 지난 단계 제출 거부 / dataURL 검증
  assert.ok(g.action(s, 'p1', { type: 'submit', step: 0, image: IMG() }).error);
  assert.ok(g.action(s, 'p1', { type: 'submit', step: 1, image: 'data:image/gif;base64,AAAA' }).error);
  assert.ok(g.action(s, 'p1', { type: 'submit', step: 1, image: 'javascript:alert(1)' }).error);
  assert.ok(g.action(s, 'p1', { type: 'submit', step: 1, text: '글' }).error);
  ok(g.action(s, 'p1', { type: 'submit', step: 1, image: IMG('P1IMG') }));

  // 그림 받는 사람(단계 2, p2) 은 p1 의 그림만 봄
  ok(g.action(s, 'p0', { type: 'submit', step: 1, image: IMG('P0IMG') }));
  ok(g.action(s, 'p2', { type: 'submit', step: 1, image: IMG('P2IMG') }));
  assert.equal(s.step, 2);
  const v2 = g.view(s, 'p2');
  assert.equal(v2.kind, 'text');
  assert.deepEqual(v2.task.prev, { kind: 'draw', content: IMG('P1IMG') });
  assert.equal(JSON.stringify(v2).includes('고양이'), false, '원래 문장은 숨김');
});

test('drawrelay: dataURL 검증', () => {
  assert.equal(validImage(IMG('iVBORw0KGgo=')), true);
  assert.equal(validImage('data:image/jpeg;base64,/9j/4AAQ'), true);
  assert.equal(validImage('data:image/png;base64,iVBO'), true);
  assert.equal(validImage('data:image/svg+xml;base64,PHN2Zz4='), false);
  assert.equal(validImage('data:image/png;base64,<script>'), false);
  assert.equal(validImage(123), false);
  assert.equal(validImage(IMG('A'.repeat(MAX_IMAGE))), false, '200KB 초과');
});

test('drawrelay: 타이머 진행과 미제출 처리', () => {
  const g = drawrelay;
  const s = g.setup(players(3), { drawSec: 60 });
  assert.equal(s.drawSec, 60);
  const arm = g.action(s, 'p0', { type: 'arm' });
  assert.equal(arm.after.action.type, 'timeout');
  assert.deepEqual(g.action(s, 'p1', { type: 'arm' }), {}, '두 번째 arm 은 무시');
  ok(g.action(s, 'p0', { type: 'submit', step: 0, text: '하나' }));
  assert.ok(g.action(s, 'p0', { type: 'timeout', step: 0 }).error, '플레이어가 타이머 동작 불가');
  assert.ok(g.action(s, null, { type: 'timeout', step: 5 }).error, '지난 예약 무시');
  const r = g.action(s, null, { type: 'timeout', step: 0 });
  ok(r);
  assert.equal(s.step, 1);
  assert.equal(s.sheets[1].entries[0].content, TIMEOUT_TEXT);
  assert.equal(s.sheets[2].entries[0].timeout, true);
  assert.equal(r.after.ms >= 60_000 && r.after.ms < 90_000, true);
  // 늦게 도착한 step0 타이머
  assert.ok(g.action(s, null, { type: 'timeout', step: 0 }).error);
  // 그림 단계 미제출 → 빈 그림(null)
  ok(g.action(s, null, { type: 'timeout', step: 1 }));
  assert.equal(s.sheets[0].entries[1].content, null);
  assert.equal(s.sheets[0].entries[1].kind, 'draw');
  ok(g.action(s, null, { type: 'timeout', step: 2 }));
  assert.equal(s.phase, 'reveal');
  assert.ok(s.sheets.every((sh) => sh.entries.length === 3));
});

test('drawrelay: 공개 단계 진행과 종료', () => {
  const g = drawrelay;
  const s = g.setup(players(3), {});
  for (let k = 0; k < 3; k++) {
    for (let i = 0; i < 3; i++) {
      const a = kindOf(k) === 'text' ? { type: 'submit', step: k, text: `글${k}-${i}` } : { type: 'submit', step: k, image: IMG(`IMG${k}${i}`) };
      ok(g.action(s, `p${i}`, a));
    }
  }
  assert.equal(s.phase, 'reveal');
  let v = g.view(s, 'p0');
  assert.equal(v.sheets.length, 1, '현재 공개 중인 시트만');
  assert.equal(v.sheets[0].entries.length, 1);
  assert.equal(JSON.stringify(v).includes('글0-1'), false, '다음 시트는 아직 숨김');
  assert.ok(g.action(s, 'p1', { type: 'submit', step: 2, text: 'x' }).error);
  ok(g.action(s, 'p1', { type: 'next', sheet: 0, count: 1 }));
  assert.ok(g.action(s, 'p2', { type: 'next', sheet: 0, count: 1 }).error, '중복 클릭 무시');
  ok(g.action(s, 'p2', { type: 'next', sheet: 0, count: 2, whole: true }));
  assert.equal(g.view(s, 'p0').sheets[0].entries.length, 3);
  ok(g.action(s, 'p0', { type: 'next' }));
  v = g.view(s, 'p0');
  assert.equal(v.sheets.length, 2);
  assert.equal(v.sheets[1].entries.length, 1);
  let guard = 0;
  while (!s.over && guard++ < 20) ok(g.action(s, 'p0', { type: 'next' }));
  assert.deepEqual(s.over.winners, ['p0', 'p1', 'p2']);
  assert.equal(s.over.message, '모든 시트 공개 완료');
  assert.equal(g.view(s, 'p1').sheets.length, 3);
});

// ───────── 꽃과 가시 ─────────

function bb(n = 3) {
  const s = bluffbloom.setup(players(n), {});
  // 테스트를 위해 선을 p0 로 고정
  s.turn = 0;
  return s;
}
const act = (s, pid, a) => bluffbloom.action(s, pid, a);

test('bluffbloom: 동시 배치와 view 숨김', () => {
  const s = bb(3);
  assert.equal(s.phase, 'place');
  ok(act(s, 'p1', { type: 'place', kind: T }));
  assert.ok(act(s, 'p1', { type: 'place', kind: F }).error, '배치 단계에는 1장만');
  assert.ok(act(s, 'p1', { type: 'bid', n: 1 }).error);
  const v0 = bluffbloom.view(s, 'p0');
  const p1 = v0.players.find((p) => p.id === 'p1');
  assert.equal(p1.stackCount, 1);
  assert.equal(p1.handCount, 3);
  assert.deepEqual(p1.revealed, []);
  assert.equal(p1.stack, undefined);
  assert.equal(p1.hand, undefined);
  assert.deepEqual(v0.me.hand, { F: 3, T: 1 });
  assert.deepEqual(bluffbloom.view(s, 'p1').me, { hand: { F: 3, T: 0 }, stack: [T] });
  assert.equal(JSON.stringify(v0.players).includes('"T"'), false, '남의 가시 위치가 새지 않음');
  ok(act(s, 'p0', { type: 'place', kind: F }));
  ok(act(s, 'p2', { type: 'place', kind: F }));
  assert.equal(s.phase, 'play');
  assert.equal(bluffbloom.view(s, 'p2').currentPlayerId, 'p0');
});

test('bluffbloom: 입찰 규칙', () => {
  const s = bb(3);
  for (const p of ['p0', 'p1', 'p2']) ok(act(s, p, { type: 'place', kind: F }));
  assert.ok(act(s, 'p1', { type: 'place', kind: F }).error, '차례 아님');
  ok(act(s, 'p0', { type: 'place', kind: F })); // 총 4장
  assert.equal(s.turn, 1);
  assert.ok(act(s, 'p1', { type: 'bid', n: 5 }).error, '놓인 장수 초과');
  assert.ok(act(s, 'p1', { type: 'bid', n: 0 }).error);
  assert.ok(act(s, 'p1', { type: 'pass' }).error, '경매 전 포기 불가');
  ok(act(s, 'p1', { type: 'bid', n: 2 }));
  assert.equal(s.phase, 'bid');
  assert.equal(s.turn, 2);
  assert.ok(act(s, 'p2', { type: 'place', kind: F }).error, '경매 중 배치 불가');
  assert.ok(act(s, 'p2', { type: 'bid', n: 2 }).error, '같은 숫자 불가');
  ok(act(s, 'p2', { type: 'bid', n: 3 }));
  assert.equal(s.turn, 0);
  ok(act(s, 'p0', { type: 'pass' }));
  assert.equal(s.turn, 1);
  ok(act(s, 'p1', { type: 'pass' }));
  // p2 만 남음 → 뒤집기. p2 자기 더미 1장(꽃) 자동 공개
  assert.equal(s.phase, 'flip');
  assert.equal(s.turn, 2);
  assert.deepEqual(s.flips, [{ pid: 'p2', kind: F }]);
  assert.ok(act(s, 'p0', { type: 'flip', target: 'p1' }).error, '도전자만');
  assert.ok(act(s, 'p2', { type: 'flip', target: 'p2' }).error, '자기 더미는 이미 뒤집음');
  ok(act(s, 'p2', { type: 'flip', target: 'p0' }));
  const r = act(s, 'p2', { type: 'flip', target: 'p0' });
  ok(r);
  assert.equal(s.phase, 'result');
  assert.equal(s.players[2].wins, 1);
  assert.equal(r.after.action.type, 'nextRound');
  // 타이머로 다음 라운드
  assert.ok(act(s, null, { type: 'nextRound', round: 99 }).error);
  ok(act(s, null, { type: 'nextRound', round: s.round }));
  assert.equal(s.phase, 'place');
  assert.equal(s.turn, 2, '성공한 도전자가 선');
  assert.ok(s.players.every((p) => p.hand.length === 4 && p.stack.length === 0), '받침 회수');
});

test('bluffbloom: 최대치 입찰 시 즉시 뒤집기, 자기 더미 우선 + 자기 가시', () => {
  const s = bb(3);
  ok(act(s, 'p0', { type: 'place', kind: F }));
  ok(act(s, 'p1', { type: 'place', kind: F }));
  ok(act(s, 'p2', { type: 'place', kind: F }));
  ok(act(s, 'p0', { type: 'place', kind: T })); // p0 더미: [F, T(위)]
  ok(act(s, 'p1', { type: 'bid', n: 4 })); // 총 4장 → 즉시 뒤집기
  assert.equal(s.phase, 'flip');
  // p1 은 자기 더미(꽃 1) 자동 공개 후 남의 더미 선택
  assert.deepEqual(s.flips, [{ pid: 'p1', kind: F }]);
  // p0 의 맨 위는 가시 → 실패
  ok(act(s, 'p1', { type: 'flip', target: 'p0' }));
  assert.equal(s.phase, 'result');
  assert.equal(s.players[1].hand.length, 3, '받침 1장 잃음');
  assert.equal(s.players[1].stack.length, 0);
  assert.equal(s.lastResult.thornOwner, 'p0');
  ok(act(s, null, { type: 'nextRound', round: s.round }));
  assert.equal(s.turn, 0, '가시 주인이 다음 선');

  // 자기 가시: 자기 더미를 먼저 뒤집다가 실패
  const s2 = bb(3);
  ok(act(s2, 'p0', { type: 'place', kind: T }));
  ok(act(s2, 'p1', { type: 'place', kind: F }));
  ok(act(s2, 'p2', { type: 'place', kind: F }));
  ok(act(s2, 'p0', { type: 'place', kind: F })); // p0 더미 [T, F(위)]
  assert.ok(act(s2, 'p1', { type: 'pass' }).error);
  ok(act(s2, 'p1', { type: 'bid', n: 1 }));
  ok(act(s2, 'p2', { type: 'pass' }));
  ok(act(s2, 'p0', { type: 'bid', n: 2 }));
  ok(act(s2, 'p1', { type: 'pass' }));
  assert.ok(act(s2, 'p2', { type: 'pass' }).error);
  // p2 는 이미 포기 → p0 만 남아 뒤집기: F(위) 다음 T → 자기 가시로 실패 (남의 더미 고를 기회 없음)
  assert.equal(s2.phase, 'result');
  assert.deepEqual(s2.flips, [{ pid: 'p0', kind: F }, { pid: 'p0', kind: T }]);
  assert.equal(s2.lastResult.success, false);
  assert.equal(s2.players[0].hand.length, 3);
});

test('bluffbloom: 자기 더미만으로 성공 (남의 더미 고르기 전)', () => {
  const s = bb(3);
  for (const p of ['p0', 'p1', 'p2']) ok(act(s, p, { type: 'place', kind: F }));
  ok(act(s, 'p0', { type: 'place', kind: F }));
  ok(act(s, 'p1', { type: 'place', kind: T }));
  ok(act(s, 'p2', { type: 'place', kind: F }));
  ok(act(s, 'p0', { type: 'bid', n: 2 }));
  ok(act(s, 'p1', { type: 'pass' }));
  ok(act(s, 'p2', { type: 'pass' }));
  assert.equal(s.phase, 'result');
  assert.equal(s.players[0].wins, 1);
  assert.equal(s.players[1].flipped, 0, '남의 더미는 뒤집지 않음');
});

test('bluffbloom: 2회 성공 승리', () => {
  const s = bb(3);
  s.players[0].wins = 1;
  for (const p of ['p0', 'p1', 'p2']) ok(act(s, p, { type: 'place', kind: F }));
  ok(act(s, 'p0', { type: 'bid', n: 3 }));
  ok(act(s, 'p0', { type: 'flip', target: 'p1' }));
  ok(act(s, 'p0', { type: 'flip', target: 'p2' }));
  assert.deepEqual(s.over.winners, ['p0']);
  assert.match(s.over.message, /P0님 승리/);
  assert.equal(s.over.results[0].id, 'p0');
  assert.ok(act(s, 'p1', { type: 'place', kind: F }).error);
});

test('bluffbloom: 받침을 모두 잃으면 탈락, 마지막 생존자 승리', () => {
  const s = bb(3);
  // p1 은 받침 1장(꽃)만 남은 상태
  s.players[1].hand = [F];
  ok(act(s, 'p0', { type: 'place', kind: T }));
  ok(act(s, 'p1', { type: 'place', kind: F }));
  ok(act(s, 'p2', { type: 'place', kind: F }));
  assert.ok(act(s, 'p0', { type: 'pass' }).error);
  assert.ok(act(s, 'p0', { type: 'place', kind: T }).error, '손에 없는 받침');
  ok(act(s, 'p0', { type: 'place', kind: F }));
  // p1 손이 비었으므로 배치 불가, 도전만
  assert.ok(act(s, 'p1', { type: 'place', kind: F }).error);
  ok(act(s, 'p1', { type: 'bid', n: 2 }));
  ok(act(s, 'p2', { type: 'pass' }));
  ok(act(s, 'p0', { type: 'pass' }));
  // p1 자기 꽃 1장 자동 공개 → p2 의 꽃을 뒤집어 성공
  ok(act(s, 'p1', { type: 'flip', target: 'p2' }));
  assert.equal(s.players[1].wins, 1);
  ok(act(s, null, { type: 'nextRound', round: s.round }));

  // 다음 라운드: p1 이 가시를 뒤집어 탈락
  ok(act(s, 'p0', { type: 'place', kind: T }));
  ok(act(s, 'p1', { type: 'place', kind: F }));
  ok(act(s, 'p2', { type: 'place', kind: F }));
  assert.equal(s.turn, 1);
  ok(act(s, 'p1', { type: 'bid', n: 2 }));
  ok(act(s, 'p2', { type: 'pass' }));
  ok(act(s, 'p0', { type: 'pass' }));
  ok(act(s, 'p1', { type: 'flip', target: 'p0' }));
  assert.equal(s.players[1].out, true);
  assert.equal(bluffbloom.view(s, 'p0').players[1].out, true);
  assert.equal(s.over, null);
  ok(act(s, null, { type: 'nextRound', round: s.round }));
  assert.equal(s.turn, 0, '가시 주인 선');
  assert.ok(act(s, 'p1', { type: 'place', kind: F }).error, '탈락자 행동 불가');

  // p2 가 가시를 4번 뒤집으면 탈락 → p0 생존 승리
  for (let k = 0; k < 4 && !s.over; k++) {
    if (s.phase === 'result') ok(act(s, null, { type: 'nextRound', round: s.round }));
    s.players[0].hand = [T]; // p0 가 가시만 놓도록 강제
    s.players[0].hand.push(...s.players[0].stack);
    ok(act(s, 'p0', { type: 'place', kind: T }));
    ok(act(s, 'p2', { type: 'place', kind: s.players[2].hand.includes(F) ? F : T }));
    s.turn = 2;
    if (s.players[2].stack[0] === T) {
      ok(act(s, 'p2', { type: 'bid', n: 1 }));
      ok(act(s, 'p0', { type: 'pass' }));
    } else {
      ok(act(s, 'p2', { type: 'bid', n: 2 })); // 전체 장수 → 즉시 뒤집기
      ok(act(s, 'p2', { type: 'flip', target: 'p0' }));
    }
  }
  assert.ok(s.over);
  assert.deepEqual(s.over.winners, ['p0']);
  assert.match(s.over.message, /마지막 생존자/);
});
