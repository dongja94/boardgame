import { test } from 'node:test';
import assert from 'node:assert/strict';
import rummy, { TILES } from '../src/games/rummy.js';
import onecard from '../src/games/onecard.js';
import hula from '../src/games/hula.js';
import poker from '../src/games/poker.js';

const players = (n) => Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `P${i}` }));
const away = (g, s, pid, v = true) => g.action(s, null, { type: 'away', pid, away: v });
const cur = (s) => s.players[s.turn]?.id;

// ───────── 공통 ─────────
for (const g of [rummy, onecard, hula, poker]) {
  test(`${g.id}: awaySupport, 잘못된 pid, 같은 상태, view.away`, () => {
    assert.equal(g.awaySupport, true);
    const s = g.setup(players(3), {});
    assert.deepEqual(s.away, []);
    assert.ok(away(g, s, 'nobody').error);
    assert.deepEqual(away(g, s, 'p2'), {});
    assert.deepEqual(s.away, ['p2']);
    assert.deepEqual(away(g, s, 'p2'), {}); // 이미 이탈
    assert.deepEqual(s.away, ['p2']);
    assert.deepEqual(g.view(s, 'p0').away, ['p2']);
    assert.deepEqual(away(g, s, 'p2', false), {});
    assert.deepEqual(g.view(s, 'p0').away, []);
  });
}

// ───────── 타일 러미 ─────────
test('rummy: 이탈자 차례 건너뛰기 · 복귀 후 다시 차례', () => {
  const s = rummy.setup(players(3), { initial: 30 });
  away(rummy, s, 'p1');
  const r1 = s.players[1].rack.length;
  assert.equal(rummy.action(s, 'p0', { type: 'draw' }).error, undefined);
  assert.equal(cur(s), 'p2'); // p1 건너뜀
  assert.equal(s.players[1].rack.length, r1); // 드로우 없음
  away(rummy, s, 'p1', false);
  assert.equal(cur(s), 'p2'); // 진행 중인 차례는 그대로
  rummy.action(s, 'p2', { type: 'draw' });
  assert.equal(cur(s), 'p0');
  rummy.action(s, 'p0', { type: 'draw' });
  assert.equal(cur(s), 'p1');
});

test('rummy: 차례 중 이탈 시 임시 배치를 되돌리고 넘김', () => {
  const s = rummy.setup(players(3), { initial: 0 });
  const t = (color, n) => TILES.find((x) => x.color === color && x.n === n).id;
  s.players[0].rack = [t('red', 1), t('red', 2), t('red', 3), t('blue', 9)];
  rummy.action(s, 'p0', { type: 'update', board: [[t('red', 1), t('red', 2), t('red', 3)]] });
  assert.equal(s.working.length, 1);
  away(rummy, s, 'p0');
  assert.equal(cur(s), 'p1');
  assert.deepEqual(s.working, []);
  assert.deepEqual(s.board, []);
  assert.equal(s.players[0].rack.length, 4);
});

test('rummy: 전원 이탈 시 멈춤, 복귀하면 그 사람부터', () => {
  const s = rummy.setup(players(3), {});
  away(rummy, s, 'p1');
  away(rummy, s, 'p2');
  away(rummy, s, 'p0'); // 현재 차례가 마지막 남은 사람
  assert.equal(s.away.length, 3);
  assert.ok(s.turn >= 0 && s.turn < 3);
  away(rummy, s, 'p2', false);
  assert.equal(cur(s), 'p2');
  assert.equal(rummy.action(s, 'p2', { type: 'draw' }).error, undefined);
  assert.equal(cur(s), 'p2'); // 다른 사람 모두 이탈 → 다시 p2
});

// ───────── 원카드 ─────────
const card = (id, suit, rank) => ({ id, suit, rank });

function onecardState(n) {
  const s = onecard.setup(players(n));
  s.discard = [card(900, 'H', 5)];
  s.suit = 'H';
  s.players.forEach((p, i) => {
    p.hand = [card(1000 + i * 10, 'H', 9), card(1001 + i * 10, 'S', 4), card(1002 + i * 10, 'C', 8), card(1003 + i * 10, 'D', 3)];
  });
  return s;
}

test('onecard: 이탈자 차례 건너뛰기 · 복귀', () => {
  const s = onecardState(3);
  away(onecard, s, 'p1');
  assert.equal(onecard.action(s, 'p0', { type: 'play', cardId: 1000 }).error, undefined);
  assert.equal(cur(s), 'p2');
  assert.equal(s.players[1].hand.length, 4);
  away(onecard, s, 'p1', false);
  onecard.action(s, 'p2', { type: 'draw' });
  assert.equal(cur(s), 'p0');
  onecard.action(s, 'p0', { type: 'draw' });
  assert.equal(cur(s), 'p1');
});

test('onecard: 공격이 이탈자에게 오면 이탈자가 먹고 넘어감', () => {
  const s = onecardState(3);
  s.players[0].hand.push(card(2000, 'H', 2));
  away(onecard, s, 'p1');
  assert.equal(onecard.action(s, 'p0', { type: 'play', cardId: 2000 }).error, undefined);
  assert.equal(s.players[1].hand.length, 6); // +2
  assert.equal(s.attack, 0);
  assert.equal(cur(s), 'p2');
  assert.equal(s.players[2].hand.length, 4);
});

test('onecard: 공격 받은 차례에 이탈하면 공격을 받고 넘김', () => {
  const s = onecardState(3);
  s.players[0].hand.push(card(2000, 'H', 2));
  onecard.action(s, 'p0', { type: 'play', cardId: 2000 });
  assert.equal(cur(s), 'p1');
  away(onecard, s, 'p1');
  assert.equal(s.players[1].hand.length, 6);
  assert.equal(s.attack, 0);
  assert.equal(cur(s), 'p2');
});

test('onecard: J 건너뛰기·Q 방향전환이 이탈자와 충돌 없음', () => {
  const s = onecardState(4);
  s.players[0].hand.push(card(3000, 'H', 11), card(3001, 'H', 12));
  away(onecard, s, 'p1');
  // J: 다음 '참여자'(p2)를 건너뛰고 p3
  onecard.action(s, 'p0', { type: 'play', cardId: 3000 });
  assert.equal(cur(s), 'p3');
  onecard.action(s, 'p3', { type: 'draw' });
  assert.equal(cur(s), 'p0');
  // Q: 방향 반대 → p3 (p1 은 반대편이라 무관)
  onecard.action(s, 'p0', { type: 'play', cardId: 3001 });
  assert.equal(cur(s), 'p3');
  onecard.action(s, 'p3', { type: 'draw' });
  assert.equal(cur(s), 'p2');
  onecard.action(s, 'p2', { type: 'draw' });
  assert.equal(cur(s), 'p0'); // p1 건너뜀
});

test('onecard: 전원 이탈 시 멈춤, 복귀 시 재개', () => {
  const s = onecardState(3);
  away(onecard, s, 'p1');
  away(onecard, s, 'p2');
  away(onecard, s, 'p0');
  assert.equal(s.away.length, 3);
  away(onecard, s, 'p1', false);
  assert.equal(cur(s), 'p1');
  assert.equal(onecard.action(s, 'p1', { type: 'draw' }).error, undefined);
  assert.equal(cur(s), 'p1');
});

// ───────── 훌라 ─────────
test('hula: 이탈자 차례 건너뛰기 · 복귀', () => {
  const s = hula.setup(players(3));
  away(hula, s, 'p1');
  hula.action(s, 'p0', { type: 'draw', from: 'deck' });
  const c = s.players[0].hand[0];
  assert.equal(hula.action(s, 'p0', { type: 'discard', cardId: c.id }).error, undefined);
  assert.equal(cur(s), 'p2');
  assert.equal(s.players[1].hand.length, 7);
  assert.equal(hula.view(s, 'p1').canThank, false); // 이탈자는 땡큐 기회 제외
  away(hula, s, 'p1', false);
  hula.action(s, 'p2', { type: 'draw', from: 'deck' });
  hula.action(s, 'p2', { type: 'discard', cardId: s.players[2].hand[0].id });
  hula.action(s, 'p0', { type: 'draw', from: 'deck' });
  hula.action(s, 'p0', { type: 'discard', cardId: s.players[0].hand[0].id });
  assert.equal(cur(s), 'p1');
});

test('hula: 차례 중 이탈 (뽑기 전 / 뽑은 후)', () => {
  const s = hula.setup(players(3));
  away(hula, s, 'p0');
  assert.equal(cur(s), 'p1');
  assert.equal(s.phase, 'draw');
  assert.equal(s.players[0].hand.length, 7);
  hula.action(s, 'p1', { type: 'draw', from: 'deck' });
  const drawn = s.players[1].hand[s.players[1].hand.length - 1];
  away(hula, s, 'p1');
  assert.equal(s.players[1].hand.length, 7);
  assert.equal(s.discard[s.discard.length - 1].id, drawn.id); // 가져온 카드를 대신 버림
  assert.equal(s.lastDiscardBy, 'p1');
  assert.equal(cur(s), 'p2');
  assert.equal(s.phase, 'draw');
});

test('hula: 전원 이탈 시 멈춤, 복귀 시 재개', () => {
  const s = hula.setup(players(2));
  away(hula, s, 'p1');
  away(hula, s, 'p0');
  away(hula, s, 'p1', false);
  assert.equal(cur(s), 'p1');
  assert.equal(s.phase, 'draw');
  hula.action(s, 'p1', { type: 'draw', from: 'deck' });
  hula.action(s, 'p1', { type: 'discard', cardId: s.players[1].hand[0].id });
  assert.equal(cur(s), 'p1');
});

// ───────── 텍사스 홀덤 ─────────
const chips = (s) => s.players.reduce((a, p) => a + p.chips + (s.street === 'done' ? 0 : p.total), 0);

function playOut(s) {
  let guard = 0;
  while (s.street !== 'done' && guard++ < 100) {
    const p = s.players[s.turn];
    const r = poker.action(s, p.id, { type: s.currentBet - p.bet > 0 ? 'call' : 'check' });
    assert.equal(r.error, undefined);
  }
  assert.equal(s.street, 'done');
}

test('poker: 차례 중 이탈 → 자동 폴드, 칩 보존', () => {
  const s = poker.setup(players(3), { chips: 1000, blinds: '10/20' });
  const p = s.players[s.turn];
  away(poker, s, p.id);
  assert.equal(p.folded, true); // 콜해야 할 상황 → 폴드
  assert.notEqual(cur(s), p.id);
  playOut(s);
  assert.equal(chips(s), 3000);
});

test('poker: 낼 칩이 없으면 자동 체크', () => {
  const s = poker.setup(players(3), { chips: 1000, blinds: '10/20' });
  // 프리플랍 모두 콜 → 플랍
  while (s.street === 'preflop') {
    const p = s.players[s.turn];
    poker.action(s, p.id, { type: s.currentBet - p.bet > 0 ? 'call' : 'check' });
  }
  const p = s.players[s.turn];
  away(poker, s, p.id);
  assert.equal(p.folded, false);
  assert.equal(p.lastAction, '체크');
  assert.notEqual(cur(s), p.id);
  // 다음 사람이 벳하면 이탈자는 자동 폴드
  const q = s.players[s.turn];
  assert.equal(poker.action(s, q.id, { type: 'raise', amount: 40 }).error, undefined);
  playOut(s);
  assert.equal(p.folded, true);
  assert.equal(chips(s), 3000);
});

test('poker: 이탈자는 다음 판에 쉬고(블라인드·카드 없음), 복귀 후 참여', () => {
  const s = poker.setup(players(3), { chips: 1000, blinds: '10/20' });
  away(poker, s, 'p2');
  playOut(s);
  const before = s.players[2].chips;
  assert.equal(poker.action(s, null, { type: 'nextHand' }).error, undefined);
  const p2 = s.players[2];
  assert.equal(p2.hand.length, 0);
  assert.equal(p2.total, 0);
  assert.equal(p2.folded, true);
  assert.equal(p2.chips, before);
  assert.equal(poker.view(s, 'p0').players[2].hand, null);
  playOut(s);
  away(poker, s, 'p2', false);
  poker.action(s, null, { type: 'nextHand' });
  assert.equal(s.players[2].hand.length, 2);
  assert.equal(s.players[2].folded, false);
  assert.equal(chips(s), 3000);
});

test('poker: 참여자 2명 미만이면 대기, 복귀하면 즉시 새 판', () => {
  const s = poker.setup(players(2), { chips: 1000, blinds: '10/20' });
  away(poker, s, 'p0');
  away(poker, s, 'p1'); // 전원 이탈 — 판은 자동 처리로 끝남
  assert.equal(s.street, 'done');
  const hand = s.handNo;
  poker.action(s, null, { type: 'nextHand' });
  assert.equal(s.waiting, true);
  assert.equal(s.handNo, hand);
  assert.equal(poker.view(s, 'p0').waiting, true);
  away(poker, s, 'p0', false); // 아직 1명
  assert.equal(s.waiting, true);
  away(poker, s, 'p1', false);
  assert.equal(s.waiting, false);
  assert.equal(s.handNo, hand + 1);
  assert.notEqual(s.street, 'done');
  assert.equal(chips(s), 2000);
});

test('poker: 칩 0 탈락자와 이탈자 공존', () => {
  const s = poker.setup(players(4), { chips: 1000, blinds: '10/20' });
  playOut(s);
  const loser = s.players.find((p) => p.chips > 0);
  s.players[3].chips += s.players[0].chips; // p0 파산 처리 (칩은 p3 로 이동)
  s.players[0].chips = 0;
  away(poker, s, 'p1');
  poker.action(s, null, { type: 'nextHand' });
  assert.equal(s.players[0].out, true);
  assert.equal(s.players[1].out, false);
  assert.equal(s.players[1].hand.length, 0);
  assert.equal(s.over, null);
  assert.ok(loser);
  playOut(s);
  assert.equal(chips(s), 4000);
});
