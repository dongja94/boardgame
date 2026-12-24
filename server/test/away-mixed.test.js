import { test } from 'node:test';
import assert from 'node:assert/strict';
import memory from '../src/games/memory.js';
import fruitbell from '../src/games/fruitbell.js';
import gems from '../src/games/gems.js';
import codebreak from '../src/games/codebreak.js';
import royal from '../src/games/royalletter.js';

const players = (n) => Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `P${i}` }));
const away = (g, s, pid, v = true) => g.action(s, null, { type: 'away', pid, away: v });
const toks = (o = {}) => ({ r: 0, b: 0, g: 0, w: 0, k: 0, y: 0, ...o });
const sum = (t) => Object.values(t).reduce((a, b) => a + b, 0);

test('공통: awaySupport, 잘못된 pid, 같은 상태 반복', () => {
  for (const g of [memory, fruitbell, gems, codebreak, royal]) {
    assert.equal(g.awaySupport, true, g.id);
    const s = g.setup(players(3), {});
    assert.deepEqual(s.away, []);
    assert.ok(away(g, s, 'nobody').error, g.id);
    assert.ok(g.action(s, 'p1', { type: 'away', pid: 'p1', away: true }).error, `${g.id}: 클라이언트가 직접 보내면 거부`);
    assert.deepEqual(away(g, s, 'p2', false), {});
    away(g, s, 'p2');
    assert.deepEqual(g.view(s, 'p0').away, ['p2']);
    assert.deepEqual(away(g, s, 'p2'), {});
    assert.deepEqual(s.away, ['p2']);
  }
});

/* ───────── 기억력 카드 ───────── */

function mismatch(s) {
  const k = s.cards.findIndex((x) => !x.matchedBy);
  const m = s.cards.findIndex((x) => !x.matchedBy && x.symbol !== s.cards[k].symbol);
  return [k, m];
}

test('memory: 이탈자 건너뛰기, 차례 중 이탈, 복귀', () => {
  const s = memory.setup(players(3), { pairs: 8 });
  away(memory, s, 'p1');
  let [k, m] = mismatch(s);
  memory.action(s, 'p0', { type: 'flip', index: k });
  const r = memory.action(s, 'p0', { type: 'flip', index: m });
  memory.action(s, null, r.after.action);
  assert.equal(s.turn, 2, 'p1 건너뜀');
  // p2 가 한 장 뒤집은 상태에서 이탈 → 즉시 p0
  [k] = mismatch(s);
  memory.action(s, 'p2', { type: 'flip', index: k });
  away(memory, s, 'p2');
  assert.equal(s.turn, 0);
  assert.deepEqual(s.flipped, []);
  // 복귀 후 다시 차례
  away(memory, s, 'p1', false);
  assert.equal(s.turn, 0, '진행 중인 차례는 그대로');
  [k, m] = mismatch(s);
  memory.action(s, 'p0', { type: 'flip', index: k });
  const r2 = memory.action(s, 'p0', { type: 'flip', index: m });
  memory.action(s, null, r2.after.action);
  assert.equal(s.turn, 1);
  assert.deepEqual(memory.view(s, 'p0').away, ['p2']);
});

test('memory: 1인/전원 이탈 시 멈춤, 복귀하면 재개', () => {
  const s = memory.setup(players(1), { pairs: 8 });
  away(memory, s, 'p0');
  assert.equal(s.turn, 0);
  away(memory, s, 'p0', false);
  assert.ok(!memory.action(s, 'p0', { type: 'flip', index: 0 }).error);

  const t = memory.setup(players(2), { pairs: 8 });
  away(memory, t, 'p1');
  away(memory, t, 'p0');
  assert.equal(t.turn, 0);
  away(memory, t, 'p1', false);
  assert.equal(t.turn, 1, '멈춰 있던 이탈자 차례 → 복귀자에게');
});

/* ───────── 과일 종치기 ───────── */

test('fruitbell: 이탈자 건너뛰기, 차례 중 이탈, 복귀', () => {
  const s = fruitbell.setup(players(3));
  away(fruitbell, s, 'p1');
  fruitbell.action(s, 'p0', { type: 'flip' });
  assert.equal(s.turn, 2);
  away(fruitbell, s, 'p2');
  assert.equal(s.turn, 0, '차례 중 이탈 → 즉시 넘어감');
  away(fruitbell, s, 'p1', false);
  fruitbell.action(s, 'p0', { type: 'flip' });
  assert.equal(s.turn, 1);
  assert.deepEqual(fruitbell.view(s, 'p0').away, ['p2']);
});

test('fruitbell: 참가자에게 카드가 없으면 이탈자 카드를 자동으로 뒤집음, 전원 이탈이면 멈춤', () => {
  const s = fruitbell.setup(players(2));
  s.players[0].faceUp = s.players[0].pile.splice(0);
  s.players[0].faceUp = s.players[0].faceUp.map((c, i) => ({ ...c, fruit: 'grape', count: 1, id: 1000 + i }));
  s.players[1].pile = s.players[1].pile.map((c, i) => ({ ...c, fruit: 'banana', count: 1, id: 2000 + i }));
  s.turn = 1;
  const r = away(fruitbell, s, 'p1');
  assert.equal(s.turn, 1);
  assert.ok(r.after, '자동 뒤집기 예약');
  const before = s.players[1].pile.length;
  const r2 = fruitbell.action(s, null, r.after.action);
  assert.equal(s.players[1].pile.length, before - 1);
  assert.ok(r2.after);
  // 오래된 예약은 무시
  assert.ok(fruitbell.action(s, null, r.after.action).error);
  // 전원 이탈 → 예약 없음
  const r3 = away(fruitbell, s, 'p0');
  assert.deepEqual(r3, {});
  assert.ok(fruitbell.action(s, null, r2.after.action).error, '전원 이탈이면 자동 뒤집기 안 함');
  // 이탈자가 종을 치려면 방 관리가 먼저 복귀시킴 → 정상 동작
  away(fruitbell, s, 'p0', false);
  s.ringLockUntil = 0;
  assert.ok(!fruitbell.action(s, 'p0', { type: 'ring' }).error);
});

/* ───────── 보석 상인 ───────── */

test('gems: 이탈자 건너뛰기, 복귀', () => {
  const s = gems.setup(players(3));
  away(gems, s, 'p1');
  gems.action(s, 'p0', { type: 'take3', colors: ['r', 'b', 'g'] });
  assert.equal(s.turn, 2);
  away(gems, s, 'p1', false);
  gems.action(s, 'p2', { type: 'take3', colors: ['r', 'b', 'g'] });
  gems.action(s, 'p0', { type: 'take3', colors: ['w', 'k', 'g'] });
  assert.equal(s.turn, 1, '복귀 후 다시 차례');
  away(gems, s, 'p1');
  assert.equal(s.turn, 2, '차례 중 이탈 → 즉시 다음');
  assert.deepEqual(gems.view(s, 'p0').away, ['p1']);
});

test('gems: 반납 단계에서 이탈 → 많은 색부터 자동 반납', () => {
  const s = gems.setup(players(2));
  s.players[0].tokens = toks({ r: 4, b: 3, g: 2, y: 1 });
  gems.action(s, 'p0', { type: 'take3', colors: ['w', 'k', 'r'] });
  assert.equal(s.phase, 'discard');
  const bankR = s.bank.r;
  away(gems, s, 'p0');
  assert.equal(sum(s.players[0].tokens), 10);
  // r5 b3 g2 w1 k1 y1 → 초과 3: 루비, 루비(동수면 색 순서), 루비 → r2 b3
  assert.equal(s.players[0].tokens.r, 2);
  assert.equal(s.players[0].tokens.b, 3);
  assert.equal(s.players[0].tokens.y, 1, '황금은 유지');
  assert.equal(s.bank.r, bankR + 3);
  assert.equal(s.phase, 'play');
  assert.equal(s.turn, 1);
});

test('gems: 마지막 라운드는 이탈자를 건너뛰어도 좌석 0 에서 끝남, 전원 이탈 시 멈춤', () => {
  const s = gems.setup(players(3));
  away(gems, s, 'p2');
  s.players[1].cards = Array.from({ length: 3 }, (_, i) => ({ id: `x${i}`, tier: 3, color: 'r', points: 5, cost: {} }));
  gems.action(s, 'p0', { type: 'take3', colors: ['r', 'b', 'g'] });
  gems.action(s, 'p1', { type: 'take3', colors: ['r', 'b', 'g'] });
  assert.ok(s.over, 'p2 건너뛰고 라운드 종료');
  assert.deepEqual(s.over.winners, ['p1']);

  const t = gems.setup(players(2));
  away(gems, t, 'p1');
  away(gems, t, 'p0');
  assert.ok(!t.over, '전원 이탈이어도 끝나지 않음');
  away(gems, t, 'p1', false);
  assert.equal(t.turn, 1);
  assert.ok(!gems.action(t, 'p1', { type: 'take3', colors: ['r', 'b', 'g'] }).error);
});

/* ───────── 숫자 암호 ───────── */

test('codebreak: 이탈자 건너뛰기(뽑기 없음), 복귀', () => {
  const s = codebreak.setup(players(3));
  away(codebreak, s, 'p1');
  const pile = s.pile.length;
  codebreak.action(s, 'p0', { type: 'draw' });
  const tgt = s.players[2];
  const tile = tgt.hand.find((t) => !t.revealed);
  codebreak.action(s, 'p0', { type: 'guess', targetId: 'p2', tileId: tile.id, n: (tile.n + 1) % 12 });
  assert.equal(s.turn, 2);
  assert.equal(s.pile.length, pile - 1, '이탈자는 뽑지 않음');
  away(codebreak, s, 'p1', false);
  away(codebreak, s, 'p2');
  assert.equal(s.turn, 0);
  assert.equal(s.phase, 'draw');
  assert.deepEqual(codebreak.view(s, 'p0').away, ['p2']);
});

test('codebreak: 뽑은 뒤 이탈 → 비공개로 패에, 벌칙 단계 이탈 → 무작위 공개', () => {
  const s = codebreak.setup(players(2));
  codebreak.action(s, 'p0', { type: 'draw' });
  const drawn = s.drawn;
  away(codebreak, s, 'p0');
  const t = s.players[0].hand.find((x) => x.id === drawn.id);
  assert.ok(t && !t.revealed);
  assert.equal(s.turn, 1);
  away(codebreak, s, 'p0', false);

  const u = codebreak.setup(players(2));
  u.pile = [];
  u.phase = 'guess';
  const tile = u.players[1].hand[0];
  codebreak.action(u, 'p0', { type: 'guess', targetId: 'p1', tileId: tile.id, n: (tile.n + 1) % 12 });
  assert.equal(u.phase, 'penalty');
  const hidden = u.players[0].hand.filter((x) => !x.revealed).length;
  away(codebreak, u, 'p0');
  assert.equal(u.players[0].hand.filter((x) => !x.revealed).length, hidden - 1);
  assert.equal(u.turn, 1);
});

test('codebreak: 전원 이탈 시 멈춤, 복귀하면 재개', () => {
  const s = codebreak.setup(players(2));
  away(codebreak, s, 'p1');
  away(codebreak, s, 'p0');
  assert.equal(s.turn, 1);
  assert.equal(s.phase, 'draw');
  away(codebreak, s, 'p0', false);
  assert.equal(s.turn, 0);
  assert.ok(!codebreak.action(s, 'p0', { type: 'draw' }).error);
});

/* ───────── 왕실 밀서 ───────── */

const card = (v, id) => ({ id, v });

test('royalletter: 이탈자 차례는 자동으로 내고 (자동) 로그, 8은 내지 않음', () => {
  for (let rep = 0; rep < 30; rep++) {
    const s = royal.setup(players(3));
    // 진짜 밀서(8)는 덱에서 치우고 p1 에게만 줌
    const no8 = (c) => (c && c.v === 8 ? { ...c, v: 4 } : c);
    s.deck = s.deck.map(no8);
    s.burned = no8(s.burned);
    s.players[2].hand = s.players[2].hand.map(no8);
    s.players[1].hand = [card(8, 9001)];
    away(royal, s, 'p1');
    const me = s.players[0];
    me.hand = [card(4, 9101), card(4, 9102)];
    royal.action(s, 'p0', { type: 'play', cardId: 9101 });
    if (s.phase !== 'play') continue;
    assert.ok(s.log.some((l) => (l.text ?? l).includes('P1 (자동)')), '자동 로그');
    assert.ok(!s.players[1].discards.some((c) => c.v === 8), '8은 내지 않음');
    if (!s.players[1].out && !s.players[2].out) assert.equal(s.turn, 2);
  }
});

test('royalletter: 시종장 강제 규칙 준수, 차례 중 이탈 시 즉시 자동', () => {
  const s = royal.setup(players(3));
  s.players[0].hand = [card(7, 9201), card(6, 9202)];
  away(royal, s, 'p0');
  assert.equal(s.players[0].discards.at(-1).v, 7);
  assert.equal(s.turn, 1);
  assert.deepEqual(royal.view(s, 'p1').away, ['p0']);
});

test('royalletter: 전원 이탈 시 멈춤, 복귀하면 재개, 라운드 타이머와 공존', () => {
  const s = royal.setup(players(2));
  away(royal, s, 'p1');
  const r = away(royal, s, 'p0');
  assert.equal(s.phase, 'play');
  assert.equal(s.turn, 0, '전원 이탈 → 멈춤');
  assert.deepEqual(r, {});
  away(royal, s, 'p0', false);
  // p0 는 직접 내고, p1 은 자동
  let guard = 0;
  let res = {};
  while (s.phase === 'play' && guard++ < 50) {
    assert.equal(s.turn, 0);
    const hand = s.players[0].hand;
    const c = hand.find((x) => x.v === 7) || hand.find((x) => x.v !== 8) || hand[0];
    res = royal.action(s, 'p0', { type: 'play', cardId: c.id, targetId: 'p1', guess: 2 });
    if (res.error) res = royal.action(s, 'p0', { type: 'play', cardId: c.id, targetId: 'p0' });
    if (res.error) res = royal.action(s, 'p0', { type: 'play', cardId: c.id });
    assert.ok(!res.error, res.error);
  }
  if (!s.over) {
    assert.equal(s.phase, 'roundEnd');
    assert.ok(res.after, '라운드 종료 타이머');
    // 라운드 사이에 이탈/복귀는 타이머를 바꾸지 않음
    assert.deepEqual(away(royal, s, 'p0'), {});
    assert.deepEqual(away(royal, s, 'p0', false), {});
    const round = s.round;
    royal.action(s, null, res.after.action);
    assert.equal(s.round, round + 1, '다음 라운드 시작 (자동 플레이로 바로 끝날 수도 있음)');
  }
});

test('royalletter: 한 명만 참가 중이면 나머지는 모두 자동 — 게임이 끝까지 진행', () => {
  const s = royal.setup(players(4), { length: 'short' });
  away(royal, s, 'p1');
  away(royal, s, 'p2');
  away(royal, s, 'p3');
  let guard = 0;
  while (!s.over && guard++ < 2000) {
    if (s.phase === 'roundEnd') {
      royal.action(s, null, { type: 'nextRound', round: s.round });
      continue;
    }
    assert.equal(s.players[s.turn].id, 'p0');
    const hand = s.players[0].hand;
    const c = hand.find((x) => x.v === 7) || [...hand].sort((a, b) => a.v - b.v)[0];
    const others = s.players.filter((p) => p.id !== 'p0' && !p.out && !p.protected);
    const res = royal.action(s, 'p0', { type: 'play', cardId: c.id, targetId: others[0]?.id ?? 'p0', guess: 3 });
    assert.ok(!res.error, res.error);
  }
  assert.ok(s.over);
});
