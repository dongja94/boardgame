import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import ct, {
  CELLS,
  CARDS,
  SALARY,
  BAIL,
  AIRPORT_FEE,
  ISLAND,
  START_MONEY,
  _rigDice,
  _clearDice,
  baseToll,
  buildCost,
  cityValue,
  sellValue,
  takeoverPrice,
  tollOf,
  assetsOf,
} from '../src/games/citytycoon.js';

const mk = (n, opts = {}) => {
  const s = ct.setup(
    Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `P${i}` })),
    opts,
  );
  return s;
};
const P = (s, i) => s.players[i];
const ok = (res) => assert.equal(res.error, undefined, res.error);
const act = (s, i, a) => ct.action(s, P(s, i).id, a);
const roll = (s, i, d1, d2) => {
  _rigDice(d1, d2);
  ok(act(s, i, { type: 'roll' }));
};

afterEach(() => _clearDice());

test('citytycoon: 메타·판 구성·셋업', () => {
  assert.equal(ct.id, 'citytycoon');
  assert.equal(ct.category, 'board');
  assert.equal(ct.awaySupport, true);
  assert.equal(ct.minPlayers, 2);
  assert.equal(ct.maxPlayers, 6);
  assert.ok(ct.rules.length >= 4 && ct.rules.length <= 8);
  assert.equal(CELLS.length, 32);
  const count = (t) => CELLS.filter((c) => c.type === t).length;
  assert.equal(count('city'), 22);
  assert.equal(count('chance'), 3);
  assert.equal(count('tax'), 2);
  assert.equal(count('park'), 1);
  assert.deepEqual([0, 8, 16, 24].map((i) => CELLS[i].type), ['start', 'island', 'festival', 'airport']);
  assert.equal(new Set(CELLS.filter((c) => c.type === 'city').map((c) => c.group)).size, 8);
  assert.ok(CARDS.length >= 16);
  const s = mk(4);
  assert.equal(s.players.length, 4);
  assert.ok(s.players.every((p) => p.cash === START_MONEY.normal && p.pos === 0));
  assert.equal(s.roundLimit, 20);
  assert.deepEqual(s.away, []);
  const r = mk(2, { money: 'rich', rounds: 0 });
  assert.equal(r.players[0].cash, START_MONEY.rich);
  assert.equal(r.roundLimit, 0);
  const v = ct.view(s, 'p1');
  assert.equal(v.currentPlayerId, P(s, 0).id);
  assert.equal(v.deck, undefined, '카드 더미 순서는 숨김');
  assert.equal(typeof v.deckCount, 'number');
  assert.deepEqual(v.away, []);
  assert.equal(v.cells.length, 32);
});

test('citytycoon: 입력·차례 검증', () => {
  const s = mk(2);
  assert.ok(act(s, 1, { type: 'roll' }).error);
  assert.ok(ct.action(s, 'zz', { type: 'roll' }).error);
  assert.ok(ct.action(s, null, { type: 'roll' }).error);
  assert.ok(act(s, 0, null).error);
  assert.ok(act(s, 0, { type: 'nope' }).error);
  assert.ok(act(s, 0, { type: 'endTurn' }).error);
  assert.ok(act(s, 0, { type: 'buy' }).error);
  assert.ok(act(s, 0, { type: 'bail' }).error);
  assert.ok(act(s, 0, { type: 'fly', to: 3 }).error);
  assert.ok(act(s, 0, { type: 'sell', cell: 1 }).error);
  roll(s, 0, 1, 2);
  assert.ok(act(s, 0, { type: 'roll' }).error, '이미 굴림');
  assert.ok(act(s, 0, { type: 'festival', cell: 3 }).error);
  assert.ok(act(s, 0, { type: 'build', level: 1 }).error, '내 도시가 아님');
});

test('citytycoon: 이동과 월급', () => {
  const s = mk(2);
  const p = P(s, 0);
  p.pos = 30;
  roll(s, 0, 1, 2);
  assert.equal(p.pos, 1);
  assert.equal(p.cash, START_MONEY.normal + SALARY);
  assert.deepEqual(s.lastMove.segs, [{ from: 30, steps: 3, to: 1, kind: 'walk' }]);
  assert.equal(s.lastRoll.d1 + s.lastRoll.d2, 3);
  assert.ok(ct.view(s, p.id).opts.buy);
});

test('citytycoon: 구매·건설 단계·호텔 조건', () => {
  const s = mk(2);
  const p = P(s, 0);
  roll(s, 0, 1, 2); // 3 방콕
  assert.equal(p.pos, 3);
  ok(act(s, 0, { type: 'buy' }));
  assert.equal(s.cities[3].owner, p.id);
  assert.equal(p.cash, START_MONEY.normal - 60);
  assert.ok(act(s, 0, { type: 'buy' }).error, '두 번 살 수 없음');
  const v = ct.view(s, p.id);
  assert.deepEqual(v.opts.build.map((b) => b.level), [1, 2, 3]);
  assert.ok(act(s, 0, { type: 'build', level: 4 }).error, '처음 방문에 호텔 불가');
  ok(act(s, 0, { type: 'build', level: 2 }));
  assert.equal(s.cities[3].level, 2);
  assert.equal(p.cash, START_MONEY.normal - 60 - buildCost(3, 1) - buildCost(3, 2));
  ok(act(s, 0, { type: 'build', level: 3 }));
  assert.ok(act(s, 0, { type: 'build', level: 4 }).error);
  ok(act(s, 0, { type: 'endTurn' }));
  assert.equal(s.turn, 1);
  // 재방문 → 호텔 가능
  roll(s, 1, 1, 2);
  ok(act(s, 1, { type: 'endTurn' }));
  p.pos = 0;
  roll(s, 0, 1, 2);
  assert.deepEqual(ct.view(s, p.id).opts.build.map((b) => b.level), [4]);
  ok(act(s, 0, { type: 'build', level: 4 }));
  assert.equal(s.cities[3].level, 4);
  assert.equal(cityValue(3, 4), 60 + 30 + 30 + 60 + 60);
});

test('citytycoon: 통행료 — 기본·독점·축제 배수, 면제권', () => {
  const s = mk(2);
  const [a, b] = s.players;
  s.cities[3] = { owner: a.id, level: 2 };
  s.turn = 1;
  roll(s, 1, 1, 2);
  const t = baseToll(3, 2);
  assert.equal(b.cash, START_MONEY.normal - t);
  assert.equal(a.cash, START_MONEY.normal + t);
  ok(act(s, 1, { type: 'endTurn' }));
  // 독점: 하노이+방콕
  s.cities[1] = { owner: a.id, level: 0 };
  assert.equal(tollOf(s, 3), t * 2);
  s.festival = 3;
  assert.equal(tollOf(s, 3), t * 4);
  assert.equal(tollOf(s, 1), baseToll(1, 0) * 2);
  // 면제권
  b.tollShields = 1;
  b.pos = 0;
  s.turn = 1;
  s.phase = 'roll';
  const before = b.cash;
  roll(s, 1, 1, 2);
  assert.equal(b.cash, before);
  assert.equal(b.tollShields, 0);
});

test('citytycoon: 인수 (호텔 불가)', () => {
  const s = mk(2);
  const [a, b] = s.players;
  s.cities[5] = { owner: a.id, level: 1 }; // 두바이
  s.turn = 1;
  b.pos = 1;
  roll(s, 1, 1, 3);
  const toll = baseToll(5, 1);
  const price = takeoverPrice(5, 1);
  assert.equal(price, Math.round((cityValue(5, 1) * 1.5) / 5) * 5);
  assert.equal(ct.view(s, b.id).opts.takeover.price, price);
  ok(act(s, 1, { type: 'takeover' }));
  assert.equal(s.cities[5].owner, b.id);
  assert.equal(s.cities[5].level, 1);
  assert.equal(a.cash, START_MONEY.normal + toll + price);
  assert.equal(b.cash, START_MONEY.normal - toll - price);
  assert.ok(ct.view(s, b.id).opts.build.length > 0, '인수 후 건설 가능');
  ok(act(s, 1, { type: 'endTurn' }));
  // 호텔은 인수 불가
  s.cities[7] = { owner: b.id, level: 4 };
  a.pos = 4;
  roll(s, 0, 1, 2);
  assert.equal(ct.view(s, a.id).opts.takeover, null);
  assert.ok(act(s, 0, { type: 'takeover' }).error);
});

test('citytycoon: 매각해도 모자라면 즉시 파산, 재산은 채권자에게', () => {
  const s = mk(3);
  const [a, b] = s.players;
  s.cities[31] = { owner: a.id, level: 3 }; // 서울 빌딩
  s.cities[1] = { owner: b.id, level: 0 };
  s.cities[4] = { owner: b.id, level: 2 };
  b.cash = 10;
  b.pos = 28;
  s.turn = 1;
  roll(s, 1, 1, 2);
  const give = 10 + sellValue(1, 0) + sellValue(4, 2);
  assert.ok(give < baseToll(31, 3));
  assert.equal(b.bankrupt, true);
  assert.equal(a.cash, START_MONEY.normal + give);
  assert.equal(s.cities[1].owner, null);
  assert.equal(s.cities[4].owner, null);
  assert.equal(s.turn, 2);
  assert.equal(s.over, null);
});

test('citytycoon: 매각 후 상환 / 즉시 파산', () => {
  const s = mk(3);
  const [a, b, c] = s.players;
  s.cities[13] = { owner: a.id, level: 2 }; // 리마 별장2 → 통행료 140
  s.cities[1] = { owner: b.id, level: 0 };
  s.cities[31] = { owner: b.id, level: 2 };
  b.cash = 30;
  b.pos = 10;
  s.turn = 1;
  roll(s, 1, 1, 2);
  const toll = baseToll(13, 2);
  assert.equal(s.phase, 'debt');
  ok(act(s, 1, { type: 'sell', cell: 1 })); // +25 → 55 < 140
  assert.equal(s.phase, 'debt');
  assert.equal(s.cities[1].owner, null);
  ok(act(s, 1, { type: 'sell', cell: 31 }));
  assert.equal(s.phase, 'act');
  assert.equal(b.cash, 30 + sellValue(1, 0) + sellValue(31, 2) - toll);
  assert.equal(a.cash, START_MONEY.normal + toll);
  assert.ok(ct.view(s, b.id).opts.takeover, '갚은 뒤 인수 가능');
  ok(act(s, 1, { type: 'endTurn' }));

  // 즉시 파산: 매각해도 부족
  c.cash = 5;
  c.pos = 10;
  s.cities[13].level = 4;
  s.festival = 13;
  s.turn = 2;
  s.phase = 'roll';
  roll(s, 2, 1, 2);
  assert.equal(c.bankrupt, true);
  assert.equal(s.turn, 0, '파산자 차례는 넘어감');
  assert.equal(s.phase, 'roll');
  assert.equal(a.cash, START_MONEY.normal + toll + 5);
  // 선언 파산
  s.cities[13].level = 0;
  s.festival = null;
  s.cities[1] = { owner: b.id, level: 0 };
  b.cash = 10;
  b.pos = 10;
  s.turn = 1;
  roll(s, 1, 1, 2);
  assert.equal(s.phase, 'debt');
  ok(act(s, 1, { type: 'bankrupt' }));
  assert.equal(b.bankrupt, true);
  assert.deepEqual(s.over.winners, [a.id]);
});

test('citytycoon: 마지막 생존자 승리와 파산 시 도시 반환', () => {
  const s = mk(2);
  const [a, b] = s.players;
  s.cities[3] = { owner: a.id, level: 4 };
  s.cities[1] = { owner: a.id, level: 0 };
  s.cities[5] = { owner: b.id, level: 1 };
  s.festival = 5;
  b.cash = 0;
  s.turn = 1;
  roll(s, 1, 1, 2);
  assert.equal(b.bankrupt, true);
  assert.equal(s.cities[5].owner, null);
  assert.equal(s.festival, null);
  assert.deepEqual(s.over.winners, [a.id]);
  assert.equal(s.over.results[0].id, a.id);
  assert.equal(s.over.results[1].points, '파산');
  assert.ok(act(s, 0, { type: 'roll' }).error);
});

test('citytycoon: 휴양섬 — 실패·더블 탈출·3턴 탈출·보석금·탈출권', () => {
  const s = mk(2);
  const [a] = s.players;
  s.deck = Array(20).fill('lottery');
  a.pos = 4;
  roll(s, 0, 1, 3);
  assert.equal(a.pos, ISLAND);
  assert.equal(a.island, 3);
  ok(act(s, 0, { type: 'endTurn' }));
  roll(s, 1, 1, 2);
  ok(act(s, 1, { type: 'endTurn' }));
  roll(s, 0, 1, 2); // 실패
  assert.equal(a.pos, ISLAND);
  assert.equal(a.island, 2);
  ok(act(s, 0, { type: 'endTurn' }));
  roll(s, 1, 1, 2);
  ok(act(s, 1, { type: 'endTurn' }));
  roll(s, 0, 2, 2); // 더블 탈출, 추가 굴림 없음
  assert.equal(a.island, 0);
  assert.equal(a.pos, 12);
  ok(act(s, 0, { type: 'endTurn' }));
  assert.equal(s.turn, 1);
  // 3턴째 실패해도 이동
  a.pos = ISLAND;
  a.island = 1;
  roll(s, 1, 1, 2);
  ok(act(s, 1, { type: 'endTurn' }));
  roll(s, 0, 1, 2);
  assert.equal(a.island, 0);
  assert.equal(a.pos, 11);
  ok(act(s, 0, { type: 'endTurn' }));
  // 보석금
  roll(s, 1, 1, 2);
  ok(act(s, 1, { type: 'endTurn' }));
  a.pos = ISLAND;
  a.island = 3;
  const cash = a.cash;
  ok(act(s, 0, { type: 'bail' }));
  assert.equal(a.cash, cash - BAIL);
  assert.equal(s.phase, 'roll');
  roll(s, 0, 1, 2);
  assert.equal(a.pos, 11);
  ok(act(s, 0, { type: 'endTurn' }));
  // 탈출권
  roll(s, 1, 1, 2);
  ok(act(s, 1, { type: 'endTurn' }));
  a.pos = ISLAND;
  a.island = 2;
  assert.ok(act(s, 0, { type: 'ticket' }).error);
  a.escapeTickets = 1;
  ok(act(s, 0, { type: 'ticket' }));
  assert.equal(a.island, 0);
  assert.equal(a.escapeTickets, 0);
});

test('citytycoon: 더블 한 번 더, 3연속 더블은 휴양섬', () => {
  const s = mk(2);
  const [a] = s.players;
  s.deck = ['lottery'];
  roll(s, 0, 1, 1); // 2 행운
  ok(act(s, 0, { type: 'endTurn' }));
  assert.equal(s.turn, 0);
  assert.equal(s.phase, 'roll');
  s.ctx.doubles = 2;
  a.pos = 0;
  roll(s, 0, 3, 3);
  assert.equal(a.pos, ISLAND);
  assert.equal(a.island, 3);
  ok(act(s, 0, { type: 'endTurn' }));
  assert.equal(s.turn, 1);
});

test('citytycoon: 행운 카드', () => {
  const s = mk(2);
  const [a, b] = s.players;
  const drawAt = (card) => {
    s.deck = [card];
    a.pos = 31;
    s.turn = 0;
    s.phase = 'roll';
    s.ctx.doubles = 0;
    roll(s, 0, 1, 2); // 31 → 2 (출발 통과)
  };
  let cash = a.cash;
  drawAt('tailwind');
  assert.equal(a.pos, 0);
  assert.equal(a.cash, cash + SALARY * 2);
  assert.equal(s.lastCard.id, 'tailwind');
  ok(act(s, 0, { type: 'endTurn' }));

  cash = a.cash;
  drawAt('lost');
  assert.equal(a.pos, 31);
  assert.equal(a.cash, cash + SALARY);
  ok(act(s, 0, { type: 'endTurn' }));

  cash = a.cash;
  drawAt('speeding');
  assert.equal(a.cash, cash + SALARY - 50);
  assert.equal(s.fund, 50);
  ok(act(s, 0, { type: 'endTurn' }));

  drawAt('vacation');
  assert.equal(a.pos, ISLAND);
  assert.equal(a.island, 3);
  ok(act(s, 0, { type: 'endTurn' }));
  a.island = 0;

  cash = b.cash;
  drawAt('birthday');
  assert.equal(b.cash, cash - 20);
  ok(act(s, 0, { type: 'endTurn' }));

  drawAt('shield');
  assert.equal(a.tollShields, 1);
  ok(act(s, 0, { type: 'endTurn' }));
  drawAt('escape');
  assert.equal(a.escapeTickets, 1);
  ok(act(s, 0, { type: 'endTurn' }));

  s.cities[1] = { owner: a.id, level: 3 };
  cash = a.cash;
  drawAt('repair');
  assert.equal(a.cash, cash + SALARY - 75);
  ok(act(s, 0, { type: 'endTurn' }));

  // 시민 공원 이동 → 기금 수령
  s.fund = 120;
  cash = a.cash;
  drawAt('stroll');
  assert.equal(a.pos, 21);
  assert.equal(a.cash, cash + SALARY + 120);
  assert.equal(s.fund, 0);
  ok(act(s, 0, { type: 'endTurn' }));

  // 축제 이동 → 축제 지정
  drawAt('invite');
  assert.equal(a.pos, 16);
  assert.deepEqual(ct.view(s, a.id).opts.festival, [1]);
  assert.ok(act(s, 0, { type: 'festival', cell: 3 }).error);
  ok(act(s, 0, { type: 'festival', cell: 1 }));
  assert.equal(s.festival, 1);
  ok(act(s, 0, { type: 'endTurn' }));

  // 모든 카드가 오류 없이 처리
  for (const c of CARDS) {
    drawAt(c.id);
    if (s.phase === 'debt') ok(act(s, 0, { type: 'bankrupt' }));
    if (s.over) break;
    if (s.phase === 'act') ok(act(s, 0, { type: 'endTurn' }));
    a.island = 0;
  }
});

test('citytycoon: 세금은 기금으로, 공항 비행', () => {
  const s = mk(2);
  const [a] = s.players;
  a.pos = 3;
  roll(s, 0, 1, 2); // 6 관광세
  assert.equal(s.fund, 80);
  assert.equal(a.cash, START_MONEY.normal - 80);
  ok(act(s, 0, { type: 'endTurn' }));
  roll(s, 1, 1, 2);
  ok(act(s, 1, { type: 'endTurn' }));
  a.pos = 20;
  roll(s, 0, 1, 3); // 24 공항
  assert.equal(a.airport, true);
  ok(act(s, 0, { type: 'endTurn' }));
  roll(s, 1, 1, 2);
  ok(act(s, 1, { type: 'endTurn' }));
  assert.ok(ct.view(s, a.id).opts.fly);
  assert.ok(act(s, 0, { type: 'fly', to: 24 }).error);
  assert.ok(act(s, 0, { type: 'fly', to: 40 }).error);
  const cash = a.cash;
  ok(act(s, 0, { type: 'fly', to: 3 }));
  assert.equal(a.pos, 3);
  assert.equal(a.cash, cash - AIRPORT_FEE + SALARY);
  assert.equal(a.airport, false);
  assert.ok(ct.view(s, a.id).opts.buy);
});

test('citytycoon: 라운드 제한 종료 — 총자산 순위', () => {
  const s = mk(3, { rounds: 20 });
  const [a, b, c] = s.players;
  s.round = 20;
  s.cities[31] = { owner: b.id, level: 2 };
  s.turn = 2;
  roll(s, 2, 1, 2);
  ok(act(s, 2, { type: 'endTurn' }));
  assert.ok(s.over);
  assert.deepEqual(s.over.winners, [b.id]);
  assert.equal(s.over.results[0].id, b.id);
  assert.match(s.over.results[0].points, new RegExp(String(assetsOf(s, b))));
  assert.equal(ct.view(s, a.id).currentPlayerId, null);
});

test('citytycoon: 잠시 이탈 — 자동 진행, 구매 안 함, 복귀', () => {
  const s = mk(3);
  const [a, b, c] = s.players;
  assert.ok(ct.action(s, null, { type: 'away', pid: 'zz', away: true }).error);
  // a 차례에 이탈 → 즉시 자동 진행
  _rigDice(1, 2);
  ok(ct.action(s, null, { type: 'away', pid: a.id, away: true }));
  assert.deepEqual(s.away, [a.id]);
  assert.equal(a.pos, 3);
  assert.equal(s.cities[3].owner, null, '자동 진행은 구매하지 않음');
  assert.equal(s.turn, 1);
  assert.equal(s.phase, 'roll');
  assert.deepEqual(ct.view(s, b.id).away, [a.id]);
  ok(ct.action(s, null, { type: 'away', pid: a.id, away: true })); // 같은 상태
  // b, c 진행 후 a 차례는 자동
  roll(s, 1, 1, 2);
  ok(act(s, 1, { type: 'endTurn' }));
  _rigDice(1, 2, 1, 3); // c, 그다음 a 자동
  ok(act(s, 2, { type: 'roll' }));
  ok(act(s, 2, { type: 'endTurn' }));
  assert.equal(a.pos, 7);
  assert.equal(s.turn, 1);
  // 이탈자가 남의 도시 도착 → 통행료 자동 지불, 부족하면 싼 것부터 매각
  s.cities[11] = { owner: b.id, level: 4 }; // 케이프타운 호텔
  s.cities[1] = { owner: a.id, level: 0 };
  s.cities[31] = { owner: a.id, level: 2 };
  a.cash = 310;
  roll(s, 1, 1, 2);
  ok(act(s, 1, { type: 'endTurn' }));
  _rigDice(1, 2, 1, 3);
  ok(act(s, 2, { type: 'roll' }));
  ok(act(s, 2, { type: 'endTurn' }));
  const toll = baseToll(11, 4);
  assert.equal(a.bankrupt, false);
  assert.equal(s.cities[1].owner, null, '싼 도시부터 매각');
  assert.equal(s.cities[31].owner, a.id, '필요한 만큼만 매각');
  assert.equal(a.cash, 310 + sellValue(1, 0) - toll);
  assert.equal(s.turn, 1);
  // 복귀
  ok(ct.action(s, null, { type: 'away', pid: a.id, away: false }));
  assert.deepEqual(s.away, []);
});

test('citytycoon: 이탈 — 매각 단계 중 이탈, 더블 자동 처리, 전원 이탈 시 멈춤', () => {
  const s = mk(2);
  const [a, b] = s.players;
  s.cities[5] = { owner: b.id, level: 3 };
  s.cities[1] = { owner: a.id, level: 0 };
  s.cities[3] = { owner: a.id, level: 2 };
  s.cities[30] = { owner: a.id, level: 2 };
  a.cash = 100;
  a.pos = 1;
  roll(s, 0, 1, 3);
  assert.equal(s.phase, 'debt');
  ok(ct.action(s, null, { type: 'away', pid: a.id, away: true }));
  assert.equal(s.turn, 1, '이탈 즉시 매각·턴 종료');
  assert.equal(s.cities[30].owner, a.id, '비싼 도시는 남김');
  assert.equal(a.bankrupt, false);
  // 상대도 이탈 → 전원 이탈: 멈춤
  ok(ct.action(s, null, { type: 'away', pid: b.id, away: true }));
  assert.equal(s.turn, 1);
  assert.equal(s.phase, 'roll');
  // a 복귀 → b(이탈) 차례 자동 진행 후 a 차례
  _rigDice(2, 2, 1, 2); // b: 더블 후 한 번 더
  ok(ct.action(s, null, { type: 'away', pid: a.id, away: false }));
  assert.equal(s.turn, 0);
  assert.equal(s.phase, 'roll');
  assert.equal(b.pos, 0 + 4 + 3);
});

test('citytycoon: 무작위 시뮬레이션 — 끝까지 진행', () => {
  for (let g = 0; g < 40; g++) {
    const n = 2 + (g % 5);
    const s = mk(n, { rounds: g % 2 ? 20 : 30, money: g % 3 ? 'normal' : 'rich' });
    let steps = 0;
    while (!s.over && steps < 20000) {
      steps++;
      const p = s.players[s.turn];
      // 가끔 이탈/복귀
      if (Math.random() < 0.01) {
        const q = s.players[Math.floor(Math.random() * n)];
        ok(ct.action(s, null, { type: 'away', pid: q.id, away: !s.away.includes(q.id) }));
        continue;
      }
      if (s.away.length && s.away.length >= s.players.filter((x) => !x.bankrupt).length) {
        ok(ct.action(s, null, { type: 'away', pid: s.away[0], away: false }));
        continue;
      }
      const o = ct.view(s, p.id).opts;
      let a;
      if (s.phase === 'roll') {
        if (o.ticket) a = { type: 'ticket' };
        else if (o.bail && Math.random() < 0.3) a = { type: 'bail' };
        else if (o.fly && Math.random() < 0.5) a = { type: 'fly', to: [1, 3, 21, 31, 16][Math.floor(Math.random() * 5)] };
        else a = { type: 'roll' };
      } else if (s.phase === 'act') {
        const can = o.build.filter((x) => x.can);
        if (o.buy?.can && Math.random() < 0.8) a = { type: 'buy' };
        else if (o.takeover?.can && Math.random() < 0.3) a = { type: 'takeover' };
        else if (can.length && Math.random() < 0.6) a = { type: 'build', level: can[Math.floor(Math.random() * can.length)].level };
        else if (o.festival.length) a = { type: 'festival', cell: o.festival[0] };
        else a = { type: 'endTurn' };
      } else if (s.phase === 'debt') {
        a = Math.random() < 0.05 ? { type: 'bankrupt' } : { type: 'sell', cell: o.sell[0].cell };
      }
      ok(ct.action(s, p.id, a));
      for (const q of s.players) assert.ok(q.cash >= 0, `현금 음수: ${q.cash}`);
      assert.ok(s.fund >= 0);
    }
    assert.ok(s.over, `게임 ${g} 종료되지 않음`);
    assert.ok(s.over.winners.length >= 1);
    assert.equal(s.over.results.length, n);
    const v = ct.view(s, s.players[0].id);
    assert.equal(v.phase, 'over');
  }
});
