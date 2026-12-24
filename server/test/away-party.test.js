import { test } from 'node:test';
import assert from 'node:assert/strict';
import wallmaze from '../src/games/wallmaze.js';
import wordspy from '../src/games/wordspy.js';
import liar, { AWAY_TEXT as LIAR_AWAY } from '../src/games/liar.js';
import telepathy from '../src/games/telepathy.js';
import drawrelay, { AWAY_TEXT as DRAW_AWAY } from '../src/games/drawrelay.js';
import bluffbloom, { FLOWER, THORN } from '../src/games/bluffbloom.js';

const players = (n) => Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `P${i}` }));
const away = (g, s, pid, v = true) => g.action(s, null, { type: 'away', pid, away: v });
const ok = (r) => {
  assert.ok(r && !r.error, r?.error);
  return r;
};
const IMG = 'data:image/png;base64,AAAA';

// ───────────── 벽 미로 ─────────────
test('wallmaze: awaySupport, view.away, 잘못된 pid, 같은 상태는 변화 없음', () => {
  const s = wallmaze.setup(players(2));
  assert.equal(wallmaze.awaySupport, true);
  assert.deepEqual(s.away, []);
  assert.ok(away(wallmaze, s, 'zz').error);
  ok(away(wallmaze, s, 'p1'));
  assert.deepEqual(wallmaze.view(s, 'p0').away, ['p1']);
  const logLen = s.log.length;
  assert.deepEqual(away(wallmaze, s, 'p1'), {});
  assert.equal(s.log.length, logLen);
});

test('wallmaze: 3인 — 이탈자 차례 건너뜀, 자기 차례에 이탈하면 즉시 넘어감, 복귀 후 다시 차례', () => {
  const g = wallmaze;
  const s = g.setup(players(3));
  ok(away(g, s, 'p1'));
  ok(g.action(s, 'p0', { type: 'move', r: 7, c: 4 }));
  assert.equal(s.players[s.turn].id, 'p2');
  assert.ok(s.log.some((l) => l.includes('P1') && l.includes('건너뜁니다')));
  // p2 차례에 p2 이탈 → p0 차례
  ok(away(g, s, 'p2'));
  assert.equal(s.players[s.turn].id, 'p0');
  // 2명이 이탈 → p0 연속
  ok(g.action(s, 'p0', { type: 'move', r: 6, c: 4 }));
  assert.equal(s.players[s.turn].id, 'p0');
  // p1 복귀 → 다음 차례에 p1
  ok(away(g, s, 'p1', false));
  assert.equal(s.players[s.turn].id, 'p0');
  ok(g.action(s, 'p0', { type: 'move', r: 5, c: 4 }));
  assert.equal(s.players[s.turn].id, 'p1');
});

test('wallmaze: 2인 — 상대 이탈 시 연속으로 두고, 전원 이탈해도 루프 없음, 복귀자부터 재개', () => {
  const g = wallmaze;
  const s = g.setup(players(2));
  ok(away(g, s, 'p1'));
  ok(g.action(s, 'p0', { type: 'move', r: 7, c: 4 }));
  assert.equal(s.turn, 0);
  ok(away(g, s, 'p0'));
  assert.ok(s.turn === 0 || s.turn === 1);
  ok(away(g, s, 'p1', false));
  assert.equal(s.players[s.turn].id, 'p1');
  ok(g.action(s, 'p1', { type: 'move', r: 1, c: 4 }));
  assert.equal(s.players[s.turn].id, 'p1'); // p0 은 여전히 이탈
});

// ───────────── 단어 첩보 ─────────────
function spy() {
  const s = wordspy.setup(players(6));
  const roles = [
    ['red', 'chief'], ['red', 'agent'], ['red', 'agent'],
    ['blue', 'chief'], ['blue', 'agent'], ['blue', 'agent'],
  ];
  s.players.forEach((p) => {
    const i = Number(p.id.slice(1));
    [p.team, p.role] = roles[i];
  });
  s.turnTeam = 'red';
  return s;
}
const P = (s, id) => s.players.find((p) => p.id === id);

test('wordspy: setup 단계 이탈은 기록만, 시작 시 지휘관이 이탈 중이면 승계', () => {
  const s = spy();
  ok(away(wordspy, s, 'p0'));
  assert.equal(s.phase, 'setup');
  assert.equal(P(s, 'p0').role, 'chief');
  ok(wordspy.action(s, 'p1', { type: 'start' }));
  assert.equal(P(s, 'p0').role, 'agent');
  const heir = s.players.find((p) => p.team === 'red' && p.role === 'chief');
  assert.ok(['p1', 'p2'].includes(heir.id));
  assert.ok(s.log.some((l) => l.includes('이어받')));
  assert.deepEqual(wordspy.view(s, heir.id).away, ['p0']);
  // 승계자는 정답 색이 보인다
  assert.ok(wordspy.view(s, heir.id).cards.every((c) => c.color));
});

test('wordspy: 지휘관 이탈 → 승계, 요원 전원 이탈 → 턴 자동 종료, 복귀자는 요원', () => {
  const g = wordspy;
  const s = spy();
  ok(g.action(s, 'p0', { type: 'start' }));
  ok(away(g, s, 'p0'));
  const heir = s.players.find((p) => p.team === 'red' && p.role === 'chief');
  assert.notEqual(heir.id, 'p0');
  ok(g.action(s, heir.id, { type: 'clue', word: '테스트힌트', count: 1 }));
  assert.equal(s.phase, 'guess');
  const agent = s.players.find((p) => p.team === 'red' && p.role === 'agent' && p.id !== 'p0');
  assert.equal(g.view(s, 'p3').currentPlayerId, agent.id);
  ok(away(g, s, agent.id));
  assert.equal(s.phase, 'clue');
  assert.equal(s.turnTeam, 'blue');
  ok(away(g, s, 'p0', false));
  assert.equal(P(s, 'p0').role, 'agent');
});

test('wordspy: 팀 전원 이탈이면 힌트 없이 턴 넘김, 전원 이탈 시 루프 없음', () => {
  const g = wordspy;
  const s = spy();
  ok(g.action(s, 'p0', { type: 'start' }));
  for (const id of ['p0', 'p1', 'p2']) ok(away(g, s, id));
  assert.equal(s.turnTeam, 'blue');
  assert.equal(s.phase, 'clue');
  for (const id of ['p3', 'p4', 'p5']) ok(away(g, s, id));
  assert.ok(['red', 'blue'].includes(s.turnTeam));
  ok(away(g, s, 'p4', false));
  assert.equal(s.turnTeam, 'blue');
  assert.equal(P(s, 'p4').role, 'chief');
});

// ───────────── 라이어 게임 ─────────────
function liarGame() {
  const s = liar.setup(players(4), {});
  s.order = ['p0', 'p1', 'p2', 'p3'];
  s.liarId = 'p3';
  ok(liar.action(s, null, { type: 'arm' }));
  return s;
}

test('liar: 확인 단계는 이탈자 제외, 설명 차례 이탈자는 (자리 비움)으로 건너뜀', () => {
  const g = liar;
  const s = liarGame();
  ok(away(g, s, 'p1'));
  ok(g.action(s, 'p0', { type: 'confirm' }));
  ok(g.action(s, 'p2', { type: 'confirm' }));
  const r = ok(g.action(s, 'p3', { type: 'confirm' }));
  assert.equal(s.phase, 'describe');
  assert.ok(r.after);
  assert.equal(s.order[s.descIdx], 'p0');
  ok(g.action(s, 'p0', { type: 'describe', text: '설명' }));
  assert.equal(s.order[s.descIdx], 'p2');
  assert.equal(s.descriptions.p1.text, LIAR_AWAY);
  // 자기 차례에 이탈하면 즉시 다음 사람 (새 타이머)
  const step = s.step;
  const r2 = ok(away(g, s, 'p2'));
  assert.equal(s.order[s.descIdx], 'p3');
  assert.ok(r2.after && r2.after.action.step === s.step && s.step > step);
  // 이전 타이머는 무시됨
  assert.ok(g.action(s, null, { type: 'timeout', step }).error);
  assert.deepEqual(g.view(s, 'p0').away, ['p1', 'p2']);
});

test('liar: 투표는 이탈자 제외하고 완료, 라이어가 추리 단계에서 이탈하면 시민 승', () => {
  const g = liar;
  const s = liarGame();
  s.phase = 'vote';
  ok(away(g, s, 'p2'));
  ok(g.action(s, 'p0', { type: 'vote', target: 'p3' }));
  ok(g.action(s, 'p1', { type: 'vote', target: 'p3' }));
  assert.equal(s.phase, 'vote');
  const r = ok(g.action(s, 'p3', { type: 'vote', target: 'p0' }));
  assert.equal(s.phase, 'guess');
  assert.ok(r.after);
  ok(away(g, s, 'p3'));
  assert.ok(s.over);
  assert.deepEqual(s.over.winners.sort(), ['p0', 'p1', 'p2']);
});

test('liar: 투표 중 마지막 미투표자가 이탈하면 바로 집계, 전원 이탈 시 루프 없음', () => {
  const g = liar;
  const s = liarGame();
  s.phase = 'vote';
  ok(g.action(s, 'p0', { type: 'vote', target: 'p1' }));
  ok(g.action(s, 'p1', { type: 'vote', target: 'p0' }));
  ok(g.action(s, 'p3', { type: 'vote', target: 'p1' }));
  ok(away(g, s, 'p2'));
  assert.ok(s.over); // p1 지목 → 라이어 승

  const t = liarGame();
  for (const id of ['p0', 'p1', 'p2', 'p3']) ok(away(g, t, id));
  assert.equal(t.phase, 'reveal');
  ok(g.action(t, null, { type: 'timeout', step: t.step })); // 설명 단계 → 전원 건너뛰고 토론
  assert.equal(t.phase, 'discuss');
});

// ───────────── 숫자 텔레파시 ─────────────
test('telepathy: 준비 단계 이탈자 제외 + 손패 버림, 복귀하면 이번 레벨 카드 받음', () => {
  const g = telepathy;
  const s = g.setup(players(3));
  ok(away(g, s, 'p2'));
  assert.equal(s.players[2].hand.length, 0);
  ok(g.action(s, 'p0', { type: 'ready' }));
  ok(away(g, s, 'p2', false));
  assert.equal(s.players[2].hand.length, 1);
  const all = s.players.flatMap((p) => p.hand);
  assert.equal(new Set([...all, ...s.burned]).size, all.length + s.burned.length);
  ok(away(g, s, 'p2'));
  ok(g.action(s, 'p1', { type: 'ready' }));
  assert.equal(s.phase, 'play');
  assert.deepEqual(g.view(s, 'p0').away, ['p2']);
});

test('telepathy: 레벨 중 이탈 → 손패 공개 버림(생명 그대로), 남은 사람 손이 비면 클리어, 다음 레벨 카드 없음', () => {
  const g = telepathy;
  const s = g.setup(players(3));
  s.level = 2;
  s.players[0].hand = [10, 20];
  s.players[1].hand = [30, 40];
  s.players[2].hand = [5, 6];
  s.phase = 'play';
  const lives = s.lives;
  ok(away(g, s, 'p2'));
  assert.equal(s.lives, lives);
  assert.equal(s.lastEvent.type, 'away');
  assert.deepEqual(s.players[2].hand, []);
  for (const pid of ['p0', 'p0', 'p1', 'p1']) ok(g.action(s, pid, { type: 'play' }));
  assert.equal(s.level, 3);
  assert.equal(s.phase, 'ready');
  assert.equal(s.lives, lives);
  assert.equal(s.players[2].hand.length, 0);
  assert.equal(s.players[0].hand.length, 3);
  // 복귀(준비 단계) → 이번 레벨 카드 받음
  ok(away(g, s, 'p2', false));
  assert.equal(s.players[2].hand.length, 3);
});

test('telepathy: 동시 버리기 동의는 이탈자 제외, 플레이 중 복귀자는 다음 레벨부터, 전원 이탈 시 멈춤', () => {
  const g = telepathy;
  const s = g.setup(players(3));
  s.level = 2;
  s.players[0].hand = [10, 20];
  s.players[1].hand = [30, 40];
  s.players[2].hand = [50, 60];
  s.phase = 'play';
  ok(g.action(s, 'p0', { type: 'star' }));
  ok(g.action(s, 'p1', { type: 'star' }));
  const stars = s.stars;
  ok(away(g, s, 'p2'));
  assert.equal(s.stars, stars - 1);
  assert.deepEqual(s.players[0].hand, [20]);
  ok(away(g, s, 'p0'));
  assert.deepEqual(s.players[0].hand, []);
  ok(away(g, s, 'p1'));
  // 마지막 사람 손패는 남아 멈춰 있음
  assert.deepEqual(s.players[1].hand, [40]);
  assert.equal(s.level, 2);
  ok(away(g, s, 'p1', false));
  ok(g.action(s, 'p1', { type: 'play' }));
  assert.equal(s.level, 3);
  // 플레이 중 복귀자는 카드 없이 기다렸다가 다음 레벨부터 받음 (p0, p2 는 아직 이탈 → 카드 없음)
  assert.equal(s.players[1].hand.length, 3);
  assert.equal(s.players[0].hand.length, 0);
});

test('telepathy: 플레이 중 복귀자는 이번 레벨 카드 없음', () => {
  const g = telepathy;
  const s = g.setup(players(3));
  s.level = 2;
  s.players[0].hand = [10, 20];
  s.players[1].hand = [30, 40];
  s.players[2].hand = [50, 60];
  s.phase = 'play';
  ok(away(g, s, 'p2'));
  ok(away(g, s, 'p2', false));
  assert.deepEqual(s.players[2].hand, []);
  assert.equal(s.phase, 'play');
});

// ───────────── 그림 릴레이 ─────────────
test('drawrelay: 이탈자 몫 자동 제출, 남은 사람 제출 시 다음 단계, 이후 단계도 자동 제출', () => {
  const g = drawrelay;
  const s = g.setup(players(3));
  ok(away(g, s, 'p2'));
  const sheetOf = (i, k) => s.sheets[(((i - k) % 3) + 3) % 3];
  assert.equal(sheetOf(2, 0).entries[0].content, DRAW_AWAY);
  ok(g.action(s, 'p0', { type: 'submit', text: '고양이' }));
  const r = ok(g.action(s, 'p1', { type: 'submit', text: '강아지' }));
  assert.equal(s.step, 1);
  assert.ok(r.after);
  assert.equal(sheetOf(2, 1).entries[1].away, true);
  assert.equal(sheetOf(2, 1).entries[1].content, null);
  // 복귀 → 다음 단계부터 직접
  ok(away(g, s, 'p2', false));
  ok(g.action(s, 'p0', { type: 'submit', image: IMG }));
  ok(g.action(s, 'p1', { type: 'submit', image: IMG }));
  assert.equal(s.step, 2);
  assert.equal(sheetOf(2, 2).entries[2], undefined);
  assert.deepEqual(g.view(s, 'p0').away, []);
});

test('drawrelay: 마지막 미제출자가 이탈하면 바로 다음 단계, 전원 이탈 시 타이머 대기', () => {
  const g = drawrelay;
  const s = g.setup(players(3));
  ok(g.action(s, 'p0', { type: 'submit', text: 'a' }));
  ok(g.action(s, 'p1', { type: 'submit', text: 'b' }));
  const r = ok(away(g, s, 'p2'));
  assert.equal(s.step, 1);
  assert.ok(r.after);
  assert.deepEqual(g.view(s, 'p0').away, ['p2']);

  const t = g.setup(players(3));
  for (const id of ['p0', 'p1', 'p2']) assert.deepEqual(away(g, t, id), {});
  assert.equal(t.step, 0);
  ok(g.action(t, null, { type: 'timeout', step: 0 }));
  assert.equal(t.step, 1); // 다음 단계도 전원 자동 제출되지만 진행은 타이머에 맡김
  assert.ok(t.sheets.every((sh) => sh.entries[1]?.away));
});

// ───────────── 꽃과 가시 ─────────────
function bloom(n = 4) {
  const s = bluffbloom.setup(players(n));
  s.turn = 0;
  return s;
}
const placeAll = (s, ids) => ids.forEach((id) => ok(bluffbloom.action(s, id, { type: 'place', kind: FLOWER })));

test('bluffbloom: 배치 단계 이탈자는 이번 라운드를 쉬고, 차례도 건너뜀', () => {
  const g = bluffbloom;
  const s = bloom();
  ok(g.action(s, 'p3', { type: 'place', kind: FLOWER }));
  ok(away(g, s, 'p3'));
  assert.equal(s.players[3].stack.length, 0);
  assert.equal(s.players[3].hand.length, 4);
  placeAll(s, ['p0', 'p1', 'p2']);
  assert.equal(s.phase, 'play');
  ok(away(g, s, 'p3', false)); // 이번 라운드는 계속 쉰다
  assert.ok(g.action(s, 'p3', { type: 'bid', n: 1 }).error);
  ok(g.action(s, 'p0', { type: 'place', kind: FLOWER }));
  ok(g.action(s, 'p1', { type: 'place', kind: FLOWER }));
  ok(g.action(s, 'p2', { type: 'place', kind: FLOWER }));
  assert.equal(s.turn, 0);
  assert.equal(g.view(s, 'p0').players[3].sitOut, true);
});

test('bluffbloom: 라운드 중 자기 차례에 이탈 → 건너뜀, 입찰 중 이탈 → 자동 포기', () => {
  const g = bluffbloom;
  const s = bloom();
  placeAll(s, ['p0', 'p1', 'p2', 'p3']);
  ok(away(g, s, 'p0'));
  assert.equal(s.turn, 1);
  ok(g.action(s, 'p1', { type: 'bid', n: 1 }));
  // p0 은 자동 포기
  assert.ok(s.bid.passed.includes('p0'));
  assert.equal(s.turn, 2);
  ok(away(g, s, 'p2'));
  assert.ok(s.bid.passed.includes('p2'));
  assert.equal(s.turn, 3);
  ok(g.action(s, 'p3', { type: 'pass' }));
  // p1 혼자 → 뒤집기 (자기 꽃 1장 → 성공)
  assert.equal(s.phase, 'result');
  assert.equal(s.players[1].wins, 1);
  assert.deepEqual(g.view(s, 'p1').away.sort(), ['p0', 'p2']);
});

test('bluffbloom: 최고 입찰자 이탈 → 라운드 무효, 도전자 이탈 → 라운드 무효(받침 유지)', () => {
  const g = bluffbloom;
  const s = bloom();
  placeAll(s, ['p0', 'p1', 'p2', 'p3']);
  ok(g.action(s, 'p0', { type: 'bid', n: 2 }));
  const round = s.round;
  ok(away(g, s, 'p0'));
  assert.equal(s.round, round + 1);
  assert.equal(s.phase, 'place');
  assert.ok(s.sitOut.includes('p0'));
  assert.ok(s.players.every((p) => p.hand.length + p.stack.length === 4));

  // 도전자 이탈
  placeAll(s, ['p1', 'p2', 'p3']);
  s.players[2].stack = [THORN];
  s.players[2].hand = [FLOWER, FLOWER, FLOWER];
  const t = s.players[s.turn].id;
  ok(g.action(s, t, { type: 'bid', n: 3 }));
  assert.equal(s.phase, 'flip');
  const ch = s.players[s.turn];
  ok(away(g, s, ch.id));
  assert.equal(s.phase, 'place');
  assert.ok(s.players.every((p) => p.hand.length + p.stack.length === 4));
});

test('bluffbloom: 참여자가 1명 이하면 라운드 무효 후 대기, 복귀하면 재개, 전원 이탈 루프 없음', () => {
  const g = bluffbloom;
  const s = bloom(3);
  placeAll(s, ['p0', 'p1', 'p2']);
  ok(away(g, s, 'p1'));
  assert.equal(s.phase, 'play');
  ok(away(g, s, 'p2'));
  assert.equal(s.phase, 'wait');
  assert.equal(g.view(s, 'p0').currentPlayerId, null);
  ok(away(g, s, 'p0'));
  assert.equal(s.phase, 'wait');
  ok(away(g, s, 'p0', false));
  assert.equal(s.phase, 'wait');
  ok(away(g, s, 'p2', false));
  assert.equal(s.phase, 'place');
  assert.ok(s.sitOut.includes('p1'));
  placeAll(s, ['p0', 'p2']);
  assert.equal(s.phase, 'play');
});

test('bluffbloom: 결과 후 다음 라운드 시작 시 이탈자는 쉰다', () => {
  const g = bluffbloom;
  const s = bloom();
  placeAll(s, ['p0', 'p1', 'p2', 'p3']);
  ok(g.action(s, 'p0', { type: 'bid', n: 1 }));
  for (const id of ['p1', 'p2', 'p3']) ok(g.action(s, id, { type: 'pass' }));
  assert.equal(s.phase, 'result');
  ok(away(g, s, 'p3'));
  ok(g.action(s, null, { type: 'nextRound', round: s.round }));
  assert.equal(s.phase, 'place');
  assert.deepEqual(s.sitOut, ['p3']);
});
