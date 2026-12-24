import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getGame } from '../src/games/index.js';
import { analyzeGroup, TILES } from '../src/games/rummy.js';
import { eval5, cmpScore, bestHand } from '../src/games/poker.js';
import { validGroup } from '../src/games/hula.js';

const players = (n) => Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `P${i}` }));
const tile = (color, n, copy = 0) => TILES.find((t) => t.color === color && t.n === n && t.id >= copy * 52 && t.id < (copy + 1) * 52).id;
const JOKER = 104;
const c = (suit, rank) => ({ id: `${suit}${rank}`, suit, rank });

/** 지정 타일을 그 플레이어 랙으로 주고, 다른 랙·더미에 같은 타일이 있으면 남는 타일로 바꿔 중복을 없앤다 */
function giveRack(s, idx, ids) {
  const taken = new Set(ids);
  const spare = [...s.pool.filter((id) => !taken.has(id)), ...s.players[idx].rack.filter((id) => !taken.has(id))];
  s.players.forEach((p, i) => {
    if (i !== idx) p.rack = p.rack.map((id) => (taken.has(id) ? spare.pop() : id));
  });
  const used = new Set(s.players.flatMap((p, i) => (i === idx ? [] : p.rack)));
  s.pool = s.pool.filter((id) => !taken.has(id) && !used.has(id));
  s.players[idx].rack = [...ids];
}

test('rummy: 묶음/줄 판정과 조커', () => {
  assert.equal(analyzeGroup([tile('red', 5), tile('blue', 5), tile('black', 5)]).valid, true);
  assert.equal(analyzeGroup([tile('red', 5), tile('red', 5, 1), tile('black', 5)]).valid, false);
  assert.equal(analyzeGroup([tile('red', 3), tile('red', 4), tile('red', 5)]).value, 12);
  const r = analyzeGroup([tile('red', 3), JOKER, tile('red', 5)]);
  assert.equal(r.valid, true);
  assert.deepEqual(r.ordered, [tile('red', 3), JOKER, tile('red', 5)]);
  assert.equal(analyzeGroup([tile('red', 12), tile('red', 13), JOKER]).value, 36); // 11-12-13
  assert.equal(analyzeGroup([tile('red', 3), tile('red', 4)]).valid, false);
});

test('rummy: 첫 등록 30점 규칙과 진행', () => {
  const g = getGame('rummy');
  const s = g.setup(players(2), { initial: 30 });
  giveRack(s, 0, [tile('red', 10), tile('blue', 10), tile('black', 10), tile('red', 1), tile('red', 2), tile('red', 3)]);
  assert.ok(g.action(s, 'p1', { type: 'draw' }).error);
  assert.equal(g.action(s, 'p0', { type: 'update', board: [[tile('red', 1), tile('red', 2), tile('red', 3)]] }).error, undefined);
  assert.match(g.action(s, 'p0', { type: 'end' }).error, /30점/);
  g.action(s, 'p0', { type: 'update', board: [[tile('red', 10), tile('blue', 10), tile('black', 10)]] });
  assert.equal(g.action(s, 'p0', { type: 'end' }).error, undefined);
  assert.equal(s.turn, 1);
  assert.equal(s.players[0].rack.length, 3);
  // 다른 사람의 타일 / 바닥 타일 빼오기 금지
  assert.ok(g.action(s, 'p1', { type: 'update', board: [] }).error);
  const v = g.view(s, 'p0');
  assert.equal(v.myRack.length, 3);
  assert.equal(v.players[1].rackCount, 14);
});

test('poker: 패 비교', () => {
  const royal = eval5([c('S', 1), c('S', 13), c('S', 12), c('S', 11), c('S', 10)]);
  const wheel = eval5([c('S', 1), c('H', 2), c('S', 3), c('D', 4), c('S', 5)]);
  const quads = eval5([c('S', 9), c('H', 9), c('D', 9), c('C', 9), c('S', 2)]);
  const fh = eval5([c('S', 9), c('H', 9), c('D', 9), c('C', 2), c('S', 2)]);
  assert.equal(wheel[0], 4);
  assert.equal(wheel[1], 5);
  assert.ok(cmpScore(royal, quads) > 0);
  assert.ok(cmpScore(quads, fh) > 0);
  assert.equal(bestHand([c('S', 1), c('S', 13), c('S', 12), c('S', 11), c('S', 10), c('H', 2), c('D', 3)]).name, '로열 스트레이트 플러시');
});

test('poker: 한 판 진행 후 칩 총합 보존', () => {
  const g = getGame('poker');
  const s = g.setup(players(3), { chips: 1000, blinds: '10/20' });
  const total = () => s.players.reduce((a, p) => a + p.chips + p.total, 0);
  assert.equal(total(), 3000);
  let guard = 0;
  while (s.street !== 'done' && guard++ < 50) {
    const p = s.players[s.turn];
    const toCall = s.currentBet - p.bet;
    const r = g.action(s, p.id, { type: toCall > 0 ? 'call' : 'check' });
    assert.equal(r.error, undefined);
  }
  assert.equal(s.street, 'done');
  assert.equal(s.community.length, 5);
  assert.equal(s.players.reduce((a, p) => a + p.chips, 0), 3000);
  assert.equal(g.action(s, null, { type: 'nextHand' }).error, undefined);
  assert.equal(s.handNo, 2);
});

test('poker: 올인과 사이드팟', () => {
  const g = getGame('poker');
  const s = g.setup(players(3), { chips: 1000, blinds: '10/20' });
  s.players[0].chips = 100; // 짧은 스택 → 사이드팟 발생
  const grand = s.players.reduce((a, p) => a + p.chips + p.total, 0);
  let guard = 0;
  while (s.street !== 'done' && guard++ < 50) {
    const p = s.players[s.turn];
    const r = g.action(s, p.id, { type: 'allin' }).error ? g.action(s, p.id, { type: 'call' }) : {};
    assert.equal(r.error, undefined);
  }
  assert.equal(s.street, 'done');
  assert.equal(s.players.reduce((a, p) => a + p.chips, 0), grand);
  assert.ok(s.results.pots.length >= 2, '메인팟 + 사이드팟');
});

test('memory: 짝 맞추기', () => {
  const g = getGame('memory');
  const s = g.setup(players(2), { pairs: 8 });
  const sym = s.cards[0].symbol;
  const j = s.cards.findIndex((x, i) => i > 0 && x.symbol === sym);
  g.action(s, 'p0', { type: 'flip', index: 0 });
  g.action(s, 'p0', { type: 'flip', index: j });
  assert.equal(s.players[0].score, 1);
  assert.equal(s.turn, 0);
  const k = s.cards.findIndex((x) => !x.matchedBy);
  const m = s.cards.findIndex((x) => !x.matchedBy && x.symbol !== s.cards[k].symbol);
  g.action(s, 'p0', { type: 'flip', index: k });
  const r = g.action(s, 'p0', { type: 'flip', index: m });
  assert.ok(r.after);
  assert.equal(g.view(s, 'p1').cards[m].symbol, s.cards[m].symbol);
  g.action(s, null, r.after.action);
  assert.equal(s.turn, 1);
});

test('fruitbell: 종 치기 성공/실패', () => {
  const g = getGame('fruitbell');
  const s = g.setup(players(2));
  s.players[0].faceUp = [{ id: 900, fruit: 'banana', count: 2 }];
  s.players[1].faceUp = [{ id: 901, fruit: 'banana', count: 3 }];
  const before = s.players[1].pile.length;
  g.action(s, 'p1', { type: 'ring' });
  assert.equal(s.players[1].pile.length, before + 2);
  assert.equal(s.event.type, 'success');
  s.ringLockUntil = 0;
  s.players[0].faceUp = [{ id: 902, fruit: 'grape', count: 1 }];
  const p0 = s.players[0].pile.length;
  g.action(s, 'p0', { type: 'ring' });
  assert.equal(s.event.type, 'fail');
  assert.equal(s.players[0].pile.length, p0 - 1);
});

test('onecard: 공격과 방어', () => {
  const g = getGame('onecard');
  const s = g.setup(players(2));
  s.discard = [c('H', 5)];
  s.suit = 'H';
  s.players[0].hand = [c('H', 2), c('S', 9), c('C', 4)];
  s.players[1].hand = [c('S', 3), c('H', 1), c('D', 8)];
  assert.ok(g.action(s, 'p0', { type: 'play', cardId: 'S9' }).error);
  g.action(s, 'p0', { type: 'play', cardId: 'H2' });
  assert.equal(s.attack, 2);
  assert.ok(g.action(s, 'p1', { type: 'play', cardId: 'S3' }).error);
  g.action(s, 'p1', { type: 'play', cardId: 'H1' });
  assert.equal(s.attack, 5);
  g.action(s, 'p0', { type: 'draw' });
  assert.equal(s.players[0].hand.length, 7);
  assert.equal(s.attack, 0);
});

test('hula: 조합 판정과 땡큐', () => {
  assert.equal(validGroup([c('S', 7)]), true);
  assert.equal(validGroup([c('S', 12), c('S', 13), c('S', 1)]), true);
  assert.equal(validGroup([c('S', 13), c('S', 1), c('S', 2)]), false);
  assert.equal(validGroup([c('S', 4), c('H', 4), c('D', 4)]), true);
  const g = getGame('hula');
  const s = g.setup(players(3));
  s.players[0].hand = [c('S', 9), c('H', 2), c('D', 6)];
  s.players[2].hand = [c('H', 9), c('D', 9), c('C', 3)];
  g.action(s, 'p0', { type: 'draw', from: 'deck' });
  g.action(s, 'p0', { type: 'discard', cardId: 'S9' });
  assert.equal(s.turn, 1);
  assert.equal(g.action(s, 'p2', { type: 'thank', cardIds: ['H9', 'D9'] }).error, undefined);
  assert.equal(s.turn, 2);
  assert.equal(s.phase, 'play');
  assert.equal(s.melds.length, 1);
});
