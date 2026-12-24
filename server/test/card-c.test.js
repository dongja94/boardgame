import { test } from 'node:test';
import assert from 'node:assert/strict';
import gems, { makeCards, makePatrons, payment, points } from '../src/games/gems.js';
import codebreak, { tileOrder, insertSorted } from '../src/games/codebreak.js';
import royal, { deckComposition, ROLES } from '../src/games/royalletter.js';

const players = (n) => Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `P${i}` }));
const toks = (o = {}) => ({ r: 0, b: 0, g: 0, w: 0, k: 0, y: 0, ...o });
const sum = (t) => Object.values(t).reduce((a, b) => a + b, 0);

/* ───────── 보석 상인 ───────── */

test('gems: 카드/후원자 구성과 초기 토큰', () => {
  const cards = makeCards();
  assert.equal(cards.filter((c) => c.tier === 1).length, 40);
  assert.equal(cards.filter((c) => c.tier === 2).length, 30);
  assert.equal(cards.filter((c) => c.tier === 3).length, 20);
  assert.equal(new Set(cards.map((c) => c.id)).size, 90);
  const avg = (t) => cards.filter((c) => c.tier === t).reduce((a, c) => a + sum(c.cost), 0) / cards.filter((c) => c.tier === t).length;
  assert.ok(avg(1) < avg(2) && avg(2) < avg(3));
  assert.equal(makePatrons().length, 10);
  for (const [n, per] of [[2, 4], [3, 5], [4, 7]]) {
    const s = gems.setup(players(n));
    assert.equal(s.bank.r, per);
    assert.equal(s.bank.y, 5);
    assert.equal(s.patrons.length, n + 1);
    for (const t of [1, 2, 3]) assert.equal(s.market[t].filter(Boolean).length, 4);
  }
});

test('gems: 할인과 황금 계산', () => {
  const p = { tokens: toks({ r: 1, b: 2, y: 2 }), cards: [{ color: 'r', points: 0 }, { color: 'r', points: 0 }], patrons: [] };
  // 루비 3 (할인 2 → 1), 사파이어 3 (보유 2 + 황금 1), 에메랄드 1 (황금 1)
  const card = { cost: { r: 3, b: 3, g: 1 } };
  assert.deepEqual(payment(p, card), toks({ r: 1, b: 2, y: 2 }));
  assert.equal(payment(p, { cost: { g: 3 } }), null);
  assert.deepEqual(payment(p, { cost: { r: 2 } }), toks()); // 완전 할인 → 무료

  const s = gems.setup(players(2));
  const me = s.players[0];
  const target = s.market[1][0];
  target.cost = { r: 3, b: 3, g: 1 };
  target.points = 1;
  me.tokens = toks({ r: 1, b: 2, y: 2 });
  me.cards = [{ id: 'x1', color: 'r', points: 0, cost: {} }, { id: 'x2', color: 'r', points: 0, cost: {} }];
  const bankBefore = { ...s.bank };
  assert.equal(gems.action(s, 'p0', { type: 'buy', cardId: target.id }).error, undefined);
  assert.deepEqual(me.tokens, toks());
  assert.equal(s.bank.y, bankBefore.y + 2);
  assert.equal(s.bank.b, bankBefore.b + 2);
  assert.equal(me.cards.length, 3);
  assert.equal(points(me), 1);
  assert.equal(s.market[1].filter(Boolean).length, 4); // 보충
  assert.equal(s.turn, 1);
});

test('gems: 토큰 가져오기 규칙과 차례', () => {
  const s = gems.setup(players(2)); // 색당 4개
  assert.ok(gems.action(s, 'p1', { type: 'take3', colors: ['r', 'b', 'g'] }).error);
  assert.ok(gems.action(s, 'p0', { type: 'take3', colors: ['r', 'r', 'g'] }).error);
  assert.ok(gems.action(s, 'p0', { type: 'take3', colors: ['r', 'b'] }).error);
  assert.ok(gems.action(s, 'p0', { type: 'take3', colors: ['r', 'b', 'y'] }).error);
  assert.equal(gems.action(s, 'p0', { type: 'take3', colors: ['r', 'b', 'g'] }).error, undefined);
  assert.equal(s.bank.r, 3);
  assert.ok(gems.action(s, 'p1', { type: 'take2', color: 'r' }).error); // 3개 남음
  assert.equal(gems.action(s, 'p1', { type: 'take2', color: 'w' }).error, undefined);
  assert.equal(s.players[1].tokens.w, 2);
});

test('gems: 토큰 10개 초과 반납', () => {
  const s = gems.setup(players(3));
  const me = s.players[0];
  me.tokens = toks({ r: 3, b: 3, g: 3 }); // 9개
  s.bank.r -= 3; s.bank.b -= 3; s.bank.g -= 3;
  gems.action(s, 'p0', { type: 'take3', colors: ['w', 'k', 'r'] }); // 12개
  assert.equal(s.phase, 'discard');
  assert.equal(s.turn, 0);
  assert.equal(gems.view(s, 'p0').excess, 2);
  assert.ok(gems.action(s, 'p0', { type: 'take2', color: 'w' }).error);
  assert.ok(gems.action(s, 'p0', { type: 'discard', tokens: { r: 1 } }).error);
  assert.ok(gems.action(s, 'p0', { type: 'discard', tokens: { w: 3 } }).error);
  assert.equal(gems.action(s, 'p0', { type: 'discard', tokens: { r: 1, g: 1 } }).error, undefined);
  assert.equal(sum(me.tokens), 10);
  assert.equal(s.phase, 'play');
  assert.equal(s.turn, 1);
});

test('gems: 예약과 비공개 정보 숨김', () => {
  const s = gems.setup(players(2));
  const pub = s.market[2][1];
  assert.equal(gems.action(s, 'p0', { type: 'reserve', cardId: pub.id }).error, undefined);
  assert.equal(s.players[0].tokens.y, 1);
  assert.equal(gems.action(s, 'p1', { type: 'reserve', tier: 3 }).error, undefined);
  const v0 = gems.view(s, 'p0');
  assert.equal(v0.players[1].reserved[0].hidden, true);
  assert.equal(v0.players[1].reserved[0].cost, undefined);
  assert.equal(v0.players[0].reserved[0].id, pub.id);
  assert.equal(gems.view(s, 'p1').players[0].reserved[0].id, pub.id); // 공개 예약은 보임
  assert.ok(gems.view(s, 'p1').players[1].reserved[0].cost);
  assert.equal(v0.decks, undefined);
  assert.equal(typeof v0.deckCounts[1], 'number');
  assert.ok(!JSON.stringify(v0).includes(s.decks[1][0].id));
  // 예약 3장 제한
  s.players[0].reserved.push({ id: 'a' }, { id: 'b' });
  assert.match(gems.action(s, 'p0', { type: 'reserve', tier: 1 }).error, /최대/);
});

test('gems: 후원자 방문과 15점 마지막 라운드', () => {
  const s = gems.setup(players(2));
  const pt = s.patrons[0];
  const me = s.players[0];
  me.cards = [];
  let k = 0;
  for (const [c, n] of Object.entries(pt.req)) for (let i = 0; i < n; i++) me.cards.push({ id: `f${k++}`, color: c, points: 0, cost: {} });
  me.cards.push({ id: 'big', color: 'r', points: 12, cost: {} });
  gems.action(s, 'p0', { type: 'take3', colors: ['r', 'b', 'g'] });
  assert.equal(me.patrons.length, 1);
  assert.equal(s.patrons.length, 2);
  assert.equal(points(me), 15);
  assert.equal(s.finalRound, true);
  assert.equal(s.over, null); // 라운드 끝까지
  gems.action(s, 'p1', { type: 'take3', colors: ['w', 'k', 'r'] });
  assert.ok(s.over);
  assert.deepEqual(s.over.winners, ['p0']);
});

test('gems: 동점이면 카드 적은 쪽 승리', () => {
  const s = gems.setup(players(2));
  s.players[0].cards = [{ id: 'a', color: 'r', points: 15, cost: {} }, { id: 'b', color: 'r', points: 0, cost: {} }];
  s.players[1].cards = [{ id: 'c', color: 'b', points: 15, cost: {} }];
  gems.action(s, 'p0', { type: 'take3', colors: ['w', 'k', 'g'] });
  gems.action(s, 'p1', { type: 'take3', colors: ['w', 'k', 'g'] });
  assert.deepEqual(s.over.winners, ['p1']);
});

test('gems: 무작위 시뮬레이션이 끝까지 진행된다', () => {
  for (let run = 0; run < 5; run++) {
    const s = gems.setup(players(3));
    let guard = 0;
    while (!s.over && guard++ < 2000) {
      const p = s.players[s.turn];
      if (s.phase === 'discard') {
        let ex = sum(p.tokens) - 10;
        const give = {};
        for (const c of ['r', 'b', 'g', 'w', 'k', 'y']) {
          const n = Math.min(ex, p.tokens[c]);
          if (n) give[c] = n;
          ex -= n;
        }
        assert.equal(gems.action(s, p.id, { type: 'discard', tokens: give }).error, undefined);
        continue;
      }
      const all = [...p.reserved, ...[3, 2, 1].flatMap((t) => s.market[t].filter(Boolean))];
      const buy = all.find((c) => payment(p, c));
      if (buy) { assert.equal(gems.action(s, p.id, { type: 'buy', cardId: buy.id }).error, undefined); continue; }
      const cols = ['r', 'b', 'g', 'w', 'k'].filter((c) => s.bank[c] > 0).slice(0, 3);
      if (cols.length && !gems.action(s, p.id, { type: 'take3', colors: cols }).error) continue;
      const r = gems.action(s, p.id, { type: 'reserve', tier: 1 });
      if (r.error) assert.equal(gems.action(s, p.id, { type: 'reserve', cardId: s.market[1].find(Boolean)?.id }).error, undefined);
    }
    assert.ok(s.over, 'game should end');
    const total = (c) => s.bank[c] + s.players.reduce((a, p) => a + p.tokens[c], 0);
    assert.equal(total('r'), 5);
    assert.equal(total('y'), 5);
  }
});

/* ───────── 숫자 암호 ───────── */

const T = (id, color, n, revealed = false) => ({ id, color, n, revealed });

test('codebreak: 정렬 규칙 (숫자 오름차순, 같은 숫자는 검정 왼쪽)', () => {
  const hand = [];
  for (const t of [T(1, 'w', 5), T(2, 'b', 5), T(3, 'w', 0), T(4, 'b', 11), T(5, 'b', 3)]) insertSorted(hand, t);
  assert.deepEqual(hand.map((t) => `${t.color}${t.n}`), ['w0', 'b3', 'b5', 'w5', 'b11']);
  assert.ok(tileOrder(T(0, 'b', 4), T(0, 'w', 4)) < 0);
  const s = codebreak.setup(players(3));
  for (const p of s.players) {
    assert.equal(p.hand.length, 4);
    for (let i = 1; i < p.hand.length; i++) assert.ok(tileOrder(p.hand[i - 1], p.hand[i]) < 0);
  }
  assert.equal(codebreak.setup(players(4)).players[0].hand.length, 3);
});

function cbState() {
  const s = codebreak.setup(players(2));
  s.players[0].hand = [T(0, 'b', 1), T(1, 'w', 4), T(2, 'b', 9)];
  s.players[1].hand = [T(3, 'w', 2), T(4, 'b', 6)];
  s.pile = [T(5, 'w', 7), T(6, 'b', 3)];
  s.turn = 0;
  s.phase = 'draw';
  return s;
}

test('codebreak: 추리 성공 → 계속/멈춤, 뽑은 타일은 비공개로 삽입', () => {
  const s = cbState();
  assert.match(codebreak.action(s, 'p0', { type: 'guess', targetId: 'p1', tileId: 3, n: 2 }).error, /뽑/);
  assert.ok(codebreak.action(s, 'p1', { type: 'draw' }).error);
  codebreak.action(s, 'p0', { type: 'draw' });
  assert.equal(s.drawn.n, 3);
  // 뽑은 타일은 본인만
  assert.equal(codebreak.view(s, 'p0').drawn.n, 3);
  assert.equal(codebreak.view(s, 'p1').drawn, null);
  assert.ok(codebreak.action(s, 'p0', { type: 'guess', targetId: 'p1', tileId: 3, n: 12 }).error);
  assert.ok(codebreak.action(s, 'p0', { type: 'guess', targetId: 'p0', tileId: 0, n: 1 }).error);
  assert.equal(codebreak.action(s, 'p0', { type: 'guess', targetId: 'p1', tileId: 3, n: 2 }).error, undefined);
  assert.equal(s.players[1].hand[0].revealed, true);
  assert.equal(s.phase, 'continue');
  assert.ok(codebreak.action(s, 'p0', { type: 'guess', targetId: 'p1', tileId: 3, n: 2 }).error); // 이미 공개
  codebreak.action(s, 'p0', { type: 'stop' });
  assert.deepEqual(s.players[0].hand.map((t) => t.n), [1, 3, 4, 9]);
  assert.equal(s.players[0].hand[1].revealed, false);
  assert.equal(s.turn, 1);
  assert.equal(s.phase, 'draw');
});

test('codebreak: 추리 실패 → 뽑은 타일 공개, 더미 비면 내 타일 공개', () => {
  const s = cbState();
  codebreak.action(s, 'p0', { type: 'draw' });
  codebreak.action(s, 'p0', { type: 'guess', targetId: 'p1', tileId: 4, n: 5 });
  const t3 = s.players[0].hand.find((t) => t.n === 3);
  assert.equal(t3.revealed, true);
  assert.equal(s.turn, 1);
  // 더미 비우고 p1 차례
  s.pile = [];
  s.phase = 'guess';
  codebreak.action(s, 'p1', { type: 'guess', targetId: 'p0', tileId: 0, n: 8 });
  assert.equal(s.phase, 'penalty');
  assert.equal(s.turn, 1);
  assert.ok(codebreak.action(s, 'p1', { type: 'reveal', tileId: 0 }).error); // 남의 타일
  assert.equal(codebreak.action(s, 'p1', { type: 'reveal', tileId: 4 }).error, undefined);
  assert.equal(s.players[1].hand[1].revealed, true);
  assert.equal(s.turn, 0);
  assert.equal(s.phase, 'guess');
});

test('codebreak: 모두 공개되면 탈락, 마지막 1명 승리', () => {
  const s = cbState();
  codebreak.action(s, 'p0', { type: 'draw' });
  codebreak.action(s, 'p0', { type: 'guess', targetId: 'p1', tileId: 3, n: 2 });
  assert.equal(s.over, null);
  codebreak.action(s, 'p0', { type: 'guess', targetId: 'p1', tileId: 4, n: 6 });
  assert.equal(s.players[1].out, true);
  assert.deepEqual(s.over.winners, ['p0']);
});

test('codebreak: view 는 남의 비공개 숫자를 숨긴다', () => {
  const s = codebreak.setup(players(3));
  const v = codebreak.view(s, 'p0');
  for (const t of v.players[0].hand) assert.equal(typeof t.n, 'number');
  for (const t of v.players[1].hand) {
    assert.equal(t.n, undefined);
    assert.ok(t.color === 'b' || t.color === 'w');
  }
  assert.equal(v.pile, undefined);
  assert.equal(typeof v.pileCount, 'number');
  s.players[1].hand[0].revealed = true;
  assert.equal(typeof codebreak.view(s, 'p0').players[1].hand[0].n, 'number');
});

test('codebreak: 시뮬레이션', () => {
  const s = codebreak.setup(players(4));
  let guard = 0;
  while (!s.over && guard++ < 500) {
    const me = s.players[s.turn];
    if (s.phase === 'draw') { codebreak.action(s, me.id, { type: 'draw' }); continue; }
    if (s.phase === 'penalty') { codebreak.action(s, me.id, { type: 'reveal', tileId: me.hand.find((t) => !t.revealed).id }); continue; }
    if (s.phase === 'continue' && Math.random() < 0.5) { codebreak.action(s, me.id, { type: 'stop' }); continue; }
    const opp = s.players.find((p) => p.id !== me.id && !p.out);
    const tile = opp.hand.find((t) => !t.revealed);
    const n = Math.random() < 0.4 ? tile.n : (tile.n + 1) % 12;
    assert.equal(codebreak.action(s, me.id, { type: 'guess', targetId: opp.id, tileId: tile.id, n }).error, undefined);
  }
  assert.ok(s.over);
  assert.equal(s.over.results.length, 4);
});

/* ───────── 왕실 밀서 ───────── */

let cid = 1000;
const C = (v) => ({ id: cid++, v });

function rlState(n = 3) {
  const s = royal.setup(players(n));
  s.turn = 0;
  for (const p of s.players) { p.hand = [C(2)]; p.discards = []; p.out = false; p.protected = false; p.notice = null; }
  s.deck = [C(1), C(1), C(1), C(1)];
  s.burned = C(4);
  s.faceUp = [];
  return s;
}

test('royalletter: 덱 구성과 역할 이름', () => {
  assert.equal(Object.values(deckComposition(4)).reduce((a, b) => a + b, 0), 16);
  assert.equal(Object.values(deckComposition(6)).reduce((a, b) => a + b, 0), 20);
  assert.equal(Object.keys(ROLES).length, 8);
  const s = royal.setup(players(2));
  assert.equal(s.faceUp.length, 3);
  assert.equal(s.players[0].hand.length, 2); // 첫 차례는 1장 뽑은 상태
  assert.equal(s.players[1].hand.length, 1);
  assert.equal(s.target, 6);
  assert.equal(royal.setup(players(6), { length: 'short' }).target, 2);
});

test('royalletter: 검열관(1) 숫자 맞히기', () => {
  const s = rlState();
  const me = s.players[0];
  me.hand = [C(1), C(5)];
  s.players[1].hand = [C(3)];
  assert.ok(royal.action(s, 'p0', { type: 'play', cardId: me.hand[0].id, targetId: 'p1', guess: 1 }).error);
  assert.ok(royal.action(s, 'p0', { type: 'play', cardId: me.hand[0].id, targetId: 'p0', guess: 3 }).error);
  assert.ok(royal.action(s, 'p1', { type: 'play', cardId: s.players[1].hand[0].id }).error);
  assert.equal(royal.action(s, 'p0', { type: 'play', cardId: me.hand[0].id, targetId: 'p1', guess: 3 }).error, undefined);
  assert.equal(s.players[1].out, true);
  assert.equal(s.players[1].discards.at(-1).v, 3);
  assert.equal(s.turn, 2); // 탈락자 건너뜀
  assert.equal(s.players[2].hand.length, 2);
});

test('royalletter: 우편배달부(2) 엿보기는 본인에게만', () => {
  const s = rlState();
  const me = s.players[0];
  me.hand = [C(2), C(5)];
  s.players[1].hand = [C(8)];
  royal.action(s, 'p0', { type: 'play', cardId: me.hand[0].id, targetId: 'p1' });
  assert.equal(royal.view(s, 'p0').notice.card.v, 8);
  assert.equal(royal.view(s, 'p1').notice, null);
  assert.equal(royal.view(s, 'p2').notice, null);
  assert.ok(!JSON.stringify(royal.view(s, 'p2')).includes('"notice":{'));
  // 다른 사람 손패는 어떤 view 에도 없음
  const v2 = royal.view(s, 'p2');
  assert.equal(v2.players[1].hand, undefined);
  assert.equal(v2.players[1].handCount, 2); // p1 차례: 1장 뽑음
  assert.equal(v2.deck, undefined);
  assert.equal(v2.burned, undefined);
});

test('royalletter: 결투 대리인(3) 낮은 쪽 탈락, 동점 무효', () => {
  let s = rlState();
  s.players[0].hand = [C(3), C(6)];
  s.players[1].hand = [C(4)];
  royal.action(s, 'p0', { type: 'play', cardId: s.players[0].hand[0].id, targetId: 'p1' });
  assert.equal(s.players[1].out, true);
  assert.equal(royal.view(s, 'p0').notice.theirs.v, 4);
  assert.equal(royal.view(s, 'p2').notice, null);

  s = rlState();
  s.players[0].hand = [C(3), C(2)];
  s.players[1].hand = [C(4)];
  royal.action(s, 'p0', { type: 'play', cardId: s.players[0].hand[0].id, targetId: 'p1' });
  assert.equal(s.players[0].out, true);
  assert.equal(s.players[1].out, false);

  s = rlState();
  s.players[0].hand = [C(3), C(4)];
  s.players[1].hand = [C(4)];
  royal.action(s, 'p0', { type: 'play', cardId: s.players[0].hand[0].id, targetId: 'p1' });
  assert.equal(s.players[0].out || s.players[1].out, false);
});

test('royalletter: 봉인관(4) 보호와 대상 없음 처리', () => {
  const s = royal.setup(players(2));
  s.turn = 0;
  s.deck = [C(1), C(1), C(1), C(1)];
  s.players[0].hand = [C(4), C(2)];
  s.players[1].hand = [C(1)];
  royal.action(s, 'p0', { type: 'play', cardId: s.players[0].hand[0].id });
  assert.equal(s.players[0].protected, true);
  // p1 이 검열관을 내려 해도 대상이 없음 → 효과 없이 낼 수 있음
  const c1 = s.players[1].hand.find((c) => c.v === 1);
  s.players[0].hand = [C(2)];
  assert.equal(royal.action(s, 'p1', { type: 'play', cardId: c1.id, targetId: 'p0', guess: 2 }).error, undefined);
  assert.equal(s.players[0].out, false);
  assert.equal(s.turn, 0);
  assert.equal(s.players[0].protected, false); // 내 차례가 오면 해제
});

test('royalletter: 서기관(5) 버리고 새로 뽑기, 밀서면 탈락', () => {
  let s = rlState();
  s.players[0].hand = [C(5), C(2)];
  s.players[1].hand = [C(3)];
  royal.action(s, 'p0', { type: 'play', cardId: s.players[0].hand[0].id, targetId: 'p1' });
  assert.equal(s.players[1].discards.at(-1).v, 3);
  assert.equal(s.players[1].hand.length, 2); // 새로 뽑고 + 자기 차례 뽑기
  s = rlState();
  s.players[0].hand = [C(5), C(2)];
  s.players[1].hand = [C(8)];
  royal.action(s, 'p0', { type: 'play', cardId: s.players[0].hand[0].id, targetId: 'p1' });
  assert.equal(s.players[1].out, true);
  // 자기 자신 대상 가능
  s = rlState();
  s.players[0].hand = [C(5), C(2)];
  royal.action(s, 'p0', { type: 'play', cardId: s.players[0].hand[0].id, targetId: 'p0' });
  assert.equal(s.players[0].discards.length, 2);
  assert.equal(s.players[0].hand[0].v, 1);
});

test('royalletter: 외교관(6) 교환, 시종장(7) 강제, 밀서(8) 탈락', () => {
  let s = rlState();
  const a = C(6), b = C(3), x = C(8);
  s.players[0].hand = [a, b];
  s.players[1].hand = [x];
  royal.action(s, 'p0', { type: 'play', cardId: a.id, targetId: 'p1' });
  assert.equal(s.players[0].hand[0].v, 8);
  assert.equal(s.players[1].hand[0].v, 3);
  assert.equal(royal.view(s, 'p1').notice.type, 'swap');

  s = rlState();
  s.players[0].hand = [C(7), C(5)];
  assert.match(royal.action(s, 'p0', { type: 'play', cardId: s.players[0].hand[1].id, targetId: 'p1' }).error, /시종장/);
  assert.equal(royal.view(s, 'p0').mustPlay7, true);
  assert.equal(royal.action(s, 'p0', { type: 'play', cardId: s.players[0].hand[0].id }).error, undefined);

  s = rlState();
  s.players[0].hand = [C(8), C(2)];
  royal.action(s, 'p0', { type: 'play', cardId: s.players[0].hand[0].id });
  assert.equal(s.players[0].out, true);
  assert.equal(s.players[0].discards.length, 2); // 남은 카드도 공개
});

test('royalletter: 덱 소진 시 최고 숫자 승리, 타이머로 다음 라운드', () => {
  const s = rlState();
  s.deck = [];
  s.players[0].hand = [C(4), C(2)];
  s.players[1].hand = [C(7)];
  s.players[2].hand = [C(3)];
  const r = royal.action(s, 'p0', { type: 'play', cardId: s.players[0].hand[0].id });
  assert.equal(s.phase, 'roundEnd');
  assert.deepEqual(s.roundResult.winners, ['p1']);
  assert.equal(s.players[1].seals, 1);
  assert.ok(r.after);
  assert.equal(r.after.action.round, s.round);
  assert.ok(royal.view(s, 'p0').deadline > Date.now());
  assert.equal(royal.view(s, 'p0').roundResult.hands.length, 3); // 라운드 끝엔 공개
  assert.ok(royal.action(s, 'p0', { type: 'play', cardId: 1 }).error);
  // 늦게 도착한 예약 무시
  assert.ok(royal.action(s, null, { type: 'nextRound', round: s.round - 1 }).error);
  const round = s.round;
  assert.equal(royal.action(s, null, { type: 'nextRound', round }).error, undefined);
  assert.equal(s.round, round + 1);
  assert.equal(s.phase, 'play');
  assert.equal(s.turn, 1); // 승자가 선
  assert.equal(s.players[1].hand.length, 2);
});

test('royalletter: 마지막 생존자 승리와 목표 인장 도달 시 종료', () => {
  const s = royal.setup(players(2));
  s.turn = 0;
  s.players[0].seals = 5;
  s.players[0].hand = [C(1), C(2)];
  s.players[1].hand = [C(6)];
  s.deck = [C(1), C(1)];
  const r = royal.action(s, 'p0', { type: 'play', cardId: s.players[0].hand[0].id, targetId: 'p1', guess: 6 });
  assert.equal(r.after, undefined);
  assert.equal(s.players[0].seals, 6);
  assert.deepEqual(s.over.winners, ['p0']);
});

test('royalletter: 남은 카드 표', () => {
  const s = rlState(4);
  s.players[1].discards = [C(1), C(8)];
  const v = royal.view(s, 'p0');
  assert.equal(v.remaining[1], 4);
  assert.equal(v.remaining[8], 0);
  assert.equal(v.composition[1], 5);
});

test('royalletter: 무작위 시뮬레이션', () => {
  for (let run = 0; run < 10; run++) {
    const n = 2 + (run % 5);
    const s = royal.setup(players(n));
    let guard = 0;
    while (!s.over && guard++ < 3000) {
      if (s.phase === 'roundEnd') {
        assert.equal(royal.action(s, null, { type: 'nextRound', round: s.round }).error, undefined);
        continue;
      }
      const me = s.players[s.turn];
      const card = me.hand.find((c) => c.v === 7 && royal.view(s, me.id).mustPlay7) || me.hand.find((c) => c.v !== 8) || me.hand[0];
      const others = s.players.filter((p) => !p.out && !p.protected && p.id !== me.id);
      const role = ROLES[card.v];
      let targetId;
      if (role.target === 'other') targetId = others[0]?.id;
      if (role.target === 'any') targetId = (others[0] || me).id;
      const r = royal.action(s, me.id, { type: 'play', cardId: card.id, targetId, guess: 2 + (guard % 7) });
      assert.equal(r.error, undefined, r.error);
    }
    assert.ok(s.over, `game with ${n} should end`);
  }
});
