import { test } from 'node:test';
import assert from 'node:assert/strict';
import wordspy, { WORDS } from '../src/games/wordspy.js';
import liar, { CATEGORIES, wordsOf } from '../src/games/liar.js';
import telepathy from '../src/games/telepathy.js';

const players = (n) => Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `P${i}` }));
const ok = (r) => assert.equal(r.error, undefined, r.error);

// ── 단어 첩보 ──
function startedSpy(n = 4) {
  const s = wordspy.setup(players(n), {});
  ok(wordspy.action(s, s.players[0].id, { type: 'start' }));
  const by = (team, role) => s.players.find((p) => p.team === team && p.role === role);
  return { s, by };
}

test('wordspy: 단어 풀과 카드 구성', () => {
  assert.ok(WORDS.length >= 400);
  assert.equal(new Set(WORDS).size, WORDS.length);
  const s = wordspy.setup(players(6), {});
  const cnt = (c) => s.cards.filter((x) => x.color === c).length;
  assert.equal(s.cards.length, 25);
  assert.equal(cnt(s.first), 9);
  assert.equal(cnt(s.first === 'red' ? 'blue' : 'red'), 8);
  assert.equal(cnt('neutral'), 7);
  assert.equal(cnt('trap'), 1);
  assert.equal(s.players.filter((p) => p.role === 'chief').length, 2);
});

test('wordspy: 팀 구성 단계', () => {
  const s = wordspy.setup(players(4), {});
  assert.equal(s.phase, 'setup');
  assert.ok(wordspy.action(s, 'p0', { type: 'clue', word: 'x', count: 1 }).error);
  // 빨강 팀 전원을 지휘관으로 바꿔도 지휘관은 1명만
  const reds = s.players.filter((p) => p.team === 'red');
  for (const p of reds) ok(wordspy.action(s, p.id, { type: 'pick', team: 'red', role: 'chief' }));
  assert.equal(s.players.filter((p) => p.team === 'red' && p.role === 'chief').length, 1);
  // 한 팀에 3명 몰면 시작 불가
  const blueAgent = s.players.find((p) => p.team === 'blue' && p.role === 'agent');
  ok(wordspy.action(s, blueAgent.id, { type: 'pick', team: 'red', role: 'agent' }));
  assert.ok(wordspy.action(s, 'p0', { type: 'start' }).error);
  assert.equal(wordspy.view(s, 'p0').canStart, false);
  ok(wordspy.action(s, blueAgent.id, { type: 'pick', team: 'blue', role: 'agent' }));
  ok(wordspy.action(s, 'p0', { type: 'start' }));
  assert.equal(s.phase, 'clue');
});

test('wordspy: 정답 색은 지휘관과 공개 카드에만', () => {
  const { s, by } = startedSpy(4);
  const agent = by('red', 'agent');
  const chief = by('red', 'chief');
  const va = wordspy.view(s, agent.id);
  assert.ok(va.cards.every((c) => c.color === null));
  assert.ok(wordspy.view(s, 'spectator').cards.every((c) => c.color === null));
  assert.ok(wordspy.view(s, chief.id).cards.every((c) => c.color));
  // 카드 하나 공개
  const t = s.turnTeam;
  ok(wordspy.action(s, by(t, 'chief').id, { type: 'clue', word: '힌트', count: 2 }));
  const idx = s.cards.findIndex((c) => c.color === 'neutral');
  ok(wordspy.action(s, by(t, 'agent').id, { type: 'guess', index: idx }));
  const v2 = wordspy.view(s, by(t, 'agent').id);
  assert.equal(v2.cards[idx].color, 'neutral');
  assert.equal(v2.cards.filter((c) => c.color).length, 1);
});

test('wordspy: 힌트 검증과 턴 전환', () => {
  const { s, by } = startedSpy(4);
  const t = s.turnTeam;
  const o = t === 'red' ? 'blue' : 'red';
  assert.ok(wordspy.action(s, by(t, 'agent').id, { type: 'clue', word: '바다', count: 1 }).error);
  assert.ok(wordspy.action(s, by(o, 'chief').id, { type: 'clue', word: '바다', count: 1 }).error);
  assert.ok(wordspy.action(s, by(t, 'chief').id, { type: 'clue', word: s.cards[3].word, count: 1 }).error);
  assert.ok(wordspy.action(s, by(t, 'chief').id, { type: 'clue', word: '가'.repeat(16), count: 1 }).error);
  assert.ok(wordspy.action(s, by(t, 'chief').id, { type: 'clue', word: '좋은힌트', count: 11 }).error);
  ok(wordspy.action(s, by(t, 'chief').id, { type: 'clue', word: '좋은힌트', count: 1 }));
  assert.equal(s.phase, 'guess');
  assert.equal(wordspy.view(s, 'p0').currentPlayerId, by(t, 'agent').id);
  // 상대 요원은 못 고름
  assert.ok(wordspy.action(s, by(o, 'agent').id, { type: 'guess', index: 0 }).error);
  // 우리 팀 카드 2장(숫자+1)까지 → 자동 턴 종료
  const mine = s.cards.map((c, i) => (c.color === t ? i : -1)).filter((i) => i >= 0);
  ok(wordspy.action(s, by(t, 'agent').id, { type: 'guess', index: mine[0] }));
  assert.equal(s.turnTeam, t);
  assert.ok(wordspy.action(s, by(t, 'agent').id, { type: 'guess', index: mine[0] }).error); // 이미 공개
  ok(wordspy.action(s, by(t, 'agent').id, { type: 'guess', index: mine[1] }));
  assert.equal(s.turnTeam, o);
  assert.equal(s.phase, 'clue');
  // 상대 팀: 다른 색 고르면 턴 종료
  ok(wordspy.action(s, by(o, 'chief').id, { type: 'clue', word: '무엇', count: 10 }));
  const neutral = s.cards.findIndex((c) => c.color === 'neutral');
  ok(wordspy.action(s, by(o, 'agent').id, { type: 'guess', index: neutral }));
  assert.equal(s.turnTeam, t);
  // 턴 종료 버튼
  ok(wordspy.action(s, by(t, 'chief').id, { type: 'clue', word: '하나', count: 0 }));
  ok(wordspy.action(s, by(t, 'agent').id, { type: 'endTurn' }));
  assert.equal(s.turnTeam, o);
  assert.equal(s.clues.length, 3);
});

test('wordspy: 함정이면 즉시 패배, 다 찾으면 승리', () => {
  {
    const { s, by } = startedSpy(4);
    const t = s.turnTeam;
    ok(wordspy.action(s, by(t, 'chief').id, { type: 'clue', word: '위험', count: 1 }));
    ok(wordspy.action(s, by(t, 'agent').id, { type: 'guess', index: s.cards.findIndex((c) => c.color === 'trap') }));
    assert.ok(s.over);
    assert.ok(s.over.winners.every((id) => s.players.find((p) => p.id === id).team !== t));
    assert.ok(wordspy.view(s, by(t, 'agent').id).cards.every((c) => c.color));
  }
  {
    const { s, by } = startedSpy(5);
    const t = s.turnTeam;
    ok(wordspy.action(s, by(t, 'chief').id, { type: 'clue', word: '전부', count: 10 }));
    const mine = s.cards.map((c, i) => (c.color === t ? i : -1)).filter((i) => i >= 0);
    for (const i of mine) ok(wordspy.action(s, by(t, 'agent').id, { type: 'guess', index: i }));
    assert.ok(s.over);
    assert.equal(s.over.winners.length, s.players.filter((p) => p.team === t).length);
  }
});

// ── 라이어 게임 ──
test('liar: 단어 데이터', () => {
  assert.ok(CATEGORIES.length >= 8);
  for (const c of CATEGORIES) {
    const w = wordsOf(c);
    assert.ok(w.length >= 20, c);
    assert.equal(new Set(w).size, w.length, c);
  }
});

function liarToVote(s) {
  for (const p of s.players) ok(liar.action(s, p.id, { type: 'confirm' }));
  assert.equal(s.phase, 'describe');
  for (const id of [...s.order]) ok(liar.action(s, id, { type: 'describe', text: '설명입니다' }));
  assert.equal(s.phase, 'discuss');
  const r = liar.action(s, s.players[0].id, { type: 'voteNow' });
  ok(r);
  assert.equal(s.phase, 'vote');
}

test('liar: 제시어 숨김', () => {
  const s = liar.setup(players(4), { mode: 'blind' });
  const vl = liar.view(s, s.liarId);
  assert.equal(vl.myWord, null);
  assert.equal(vl.iAmLiar, true);
  assert.equal(vl.liarId, null);
  assert.ok(!JSON.stringify(vl).includes(s.word));
  const citizen = s.players.find((p) => p.id !== s.liarId).id;
  const vc = liar.view(s, citizen);
  assert.equal(vc.myWord, s.word);
  assert.equal(vc.iAmLiar, false);
  assert.ok(!JSON.stringify(liar.view(s, 'spectator')).includes(s.word));

  const s2 = liar.setup(players(4), { mode: 'similar' });
  const vl2 = liar.view(s2, s2.liarId);
  assert.equal(vl2.myWord, s2.liarWord);
  assert.notEqual(s2.liarWord, s2.word);
  assert.equal(vl2.iAmLiar, null);
  assert.ok(!JSON.stringify(vl2).includes(`"${s2.word}"`));
  assert.equal(liar.view(s2, s2.players.find((p) => p.id !== s2.liarId).id).iAmLiar, null);
});

test('liar: 설명 차례·입력 검증·타이머 진행', () => {
  const s = liar.setup(players(3), { discuss: 60 });
  assert.ok(liar.action(s, 'p0', { type: 'describe', text: 'x' }).error);
  const r0 = liar.action(s, 'p0', { type: 'confirm' });
  assert.equal(r0.after.action.type, 'timeout');
  // 공개 단계 타임아웃 → 설명
  const r1 = liar.action(s, null, r0.after.action);
  ok(r1);
  assert.equal(s.phase, 'describe');
  const [a, b, c] = s.order;
  assert.ok(liar.action(s, b, { type: 'describe', text: 'x' }).error);
  assert.ok(liar.action(s, a, { type: 'describe', text: 'x'.repeat(41) }).error);
  assert.ok(liar.action(s, a, { type: 'describe', text: '   ' }).error);
  // 지난 예약은 무시
  assert.ok(liar.action(s, null, r0.after.action).error);
  const r2 = liar.action(s, a, { type: 'describe', spoken: true });
  ok(r2);
  assert.equal(s.descriptions[a].spoken, true);
  // b 시간 초과
  const r3 = liar.action(s, null, r2.after.action);
  ok(r3);
  assert.equal(s.descriptions[b].skipped, true);
  assert.equal(s.order[s.descIdx], c);
  const r4 = liar.action(s, c, { type: 'describe', text: '마지막' });
  assert.equal(s.phase, 'discuss');
  assert.equal(r4.after.ms, 60000);
  const r5 = liar.action(s, null, r4.after.action);
  assert.equal(s.phase, 'vote');
  // 투표 시간 종료 시 집계 (아무도 안 함 → 라이어 승)
  liar.action(s, null, r5.after.action);
  assert.ok(s.over);
  assert.deepEqual(s.over.winners, [s.liarId]);
});

test('liar: 투표 집계와 라이어 정답 처리', () => {
  // 라이어 지목 → 정답 맞힘
  const s = liar.setup(players(4), {});
  liarToVote(s);
  const others = s.players.filter((p) => p.id !== s.liarId);
  assert.ok(liar.action(s, s.liarId, { type: 'vote', target: s.liarId }).error);
  for (const p of others) ok(liar.action(s, p.id, { type: 'vote', target: s.liarId }));
  assert.equal(s.phase, 'vote');
  // 집계 전에는 투표 내용 숨김
  const vBefore = liar.view(s, others[0].id);
  assert.equal(vBefore.votes, null);
  assert.equal(vBefore.voted.length, 3);
  ok(liar.action(s, s.liarId, { type: 'vote', target: others[0].id }));
  assert.equal(s.phase, 'guess');
  assert.equal(s.tally[s.liarId], 3);
  assert.equal(liar.view(s, others[0].id).liarId, s.liarId);
  assert.ok(liar.view(s, others[0].id).votes);
  assert.ok(liar.action(s, others[0].id, { type: 'guess', text: s.word }).error);
  ok(liar.action(s, s.liarId, { type: 'guess', text: ` ${s.word.split('').join(' ')} ` }));
  assert.deepEqual(s.over.winners, [s.liarId]);
  assert.equal(s.over.results[0].id, s.liarId);
  assert.equal(s.over.results[0].points, 1);

  // 라이어 지목 → 오답 → 시민 승
  const s2 = liar.setup(players(4), {});
  liarToVote(s2);
  for (const p of s2.players) {
    ok(liar.action(s2, p.id, { type: 'vote', target: p.id === s2.liarId ? s2.players.find((q) => q.id !== p.id).id : s2.liarId }));
  }
  ok(liar.action(s2, s2.liarId, { type: 'guess', text: '틀린단어없음' }));
  assert.equal(s2.over.winners.length, 3);
  assert.ok(!s2.over.winners.includes(s2.liarId));

  // 동점 → 라이어 승
  const s3 = liar.setup(players(4), {});
  liarToVote(s3);
  const ids = s3.players.map((p) => p.id);
  ok(liar.action(s3, ids[0], { type: 'vote', target: ids[1] }));
  ok(liar.action(s3, ids[1], { type: 'vote', target: ids[0] }));
  ok(liar.action(s3, ids[2], { type: 'vote', target: ids[0] }));
  ok(liar.action(s3, ids[3], { type: 'vote', target: ids[1] }));
  assert.deepEqual(s3.over.winners, [s3.liarId]);

  // 엉뚱한 사람 지목 → 라이어 승
  const s4 = liar.setup(players(3), {});
  liarToVote(s4);
  const innocent = s4.players.find((p) => p.id !== s4.liarId).id;
  for (const p of s4.players) {
    const target = p.id === innocent ? s4.players.find((q) => q.id !== innocent).id : innocent;
    ok(liar.action(s4, p.id, { type: 'vote', target }));
  }
  if (s4.accused === innocent) assert.deepEqual(s4.over.winners, [s4.liarId]);
});

test('liar: 제시어 맞히기 시간 초과 → 시민 승', () => {
  const s = liar.setup(players(3), {});
  liarToVote(s);
  let r;
  for (const p of s.players) {
    r = liar.action(s, p.id, { type: 'vote', target: p.id === s.liarId ? s.players.find((q) => q.id !== p.id).id : s.liarId });
  }
  assert.equal(s.phase, 'guess');
  ok(liar.action(s, null, r.after.action));
  assert.ok(!s.over.winners.includes(s.liarId));
});

// ── 숫자 텔레파시 ──
function readyAll(s) {
  for (const p of s.players) ok(telepathy.action(s, p.id, { type: 'ready' }));
}

test('telepathy: 설정과 준비', () => {
  const s = telepathy.setup(players(3), {});
  assert.equal(s.target, 10);
  assert.equal(s.lives, 3);
  assert.equal(s.players[0].hand.length, 1);
  assert.ok(telepathy.action(s, 'p0', { type: 'play' }).error);
  ok(telepathy.action(s, 'p0', { type: 'ready' }));
  assert.equal(s.phase, 'ready');
  readyAll(s);
  assert.equal(s.phase, 'play');
  const v = telepathy.view(s, 'p0');
  assert.deepEqual(v.myHand, s.players[0].hand);
  assert.equal(v.players[1].hand, undefined);
  assert.equal(v.players[1].count, 1);
  assert.equal(telepathy.setup(players(2)).target, 12);
  assert.equal(telepathy.setup(players(6)).lives, 4);
});

test('telepathy: 실수 처리와 레벨 진행', () => {
  const s = telepathy.setup(players(3), {});
  s.level = 2;
  s.players[0].hand = [10, 50];
  s.players[1].hand = [20, 30];
  s.players[2].hand = [5, 90];
  readyAll(s);
  // p1 이 20을 냄 → p0의 10, p2의 5가 버려짐
  ok(telepathy.action(s, 'p1', { type: 'play' }));
  assert.equal(s.lives, 2);
  assert.deepEqual(s.players[0].hand, [50]);
  assert.deepEqual(s.players[2].hand, [90]);
  assert.equal(s.lastEvent.type, 'mistake');
  assert.equal(s.lastEvent.discarded.length, 2);
  assert.ok(telepathy.action(s, 'p1', { type: 'play', value: 20 }).error); // 중복 터치
  ok(telepathy.action(s, 'p1', { type: 'play', value: 30 })); // 30
  ok(telepathy.action(s, 'p0', { type: 'play' })); // 50
  assert.equal(s.lives, 2);
  ok(telepathy.action(s, 'p2', { type: 'play' })); // 90 → 클리어
  assert.equal(s.level, 3);
  assert.equal(s.phase, 'ready');
  assert.ok(s.players.every((p) => p.hand.length === 3));
});

test('telepathy: 생명 0이면 패배, 목표 레벨 클리어면 전원 승리', () => {
  const s = telepathy.setup(players(2), {});
  s.lives = 1;
  s.level = 4;
  s.players[0].hand = [10];
  s.players[1].hand = [20];
  readyAll(s);
  ok(telepathy.action(s, 'p1', { type: 'play' }));
  assert.ok(s.over);
  assert.deepEqual(s.over.winners, []);
  assert.equal(s.over.results[0].points, 3);

  const w = telepathy.setup(players(2), {});
  w.level = w.target;
  w.players[0].hand = [10];
  w.players[1].hand = [20];
  readyAll(w);
  ok(telepathy.action(w, 'p0', { type: 'play' }));
  ok(telepathy.action(w, 'p1', { type: 'play' }));
  assert.deepEqual(w.over.winners, ['p0', 'p1']);
});

test('telepathy: 동시 버리기 투표', () => {
  const s = telepathy.setup(players(3), {});
  s.level = 2;
  s.players[0].hand = [10, 50];
  s.players[1].hand = [20, 30];
  s.players[2].hand = [5, 60];
  readyAll(s);
  ok(telepathy.action(s, 'p0', { type: 'star' }));
  ok(telepathy.action(s, 'p1', { type: 'star' }));
  ok(telepathy.action(s, 'p1', { type: 'star', value: false }));
  assert.equal(s.stars, 1);
  ok(telepathy.action(s, 'p1', { type: 'star' }));
  ok(telepathy.action(s, 'p2', { type: 'star' }));
  assert.equal(s.stars, 0);
  assert.deepEqual(s.players.map((p) => p.hand), [[50], [30], [60]]);
  assert.equal(s.lastEvent.type, 'star');
  assert.ok(telepathy.action(s, 'p0', { type: 'star' }).error);
  // 카드 낼 때 투표 초기화
  ok(telepathy.action(s, 'p1', { type: 'play' }));
  assert.deepEqual(s.starVotes, []);
});

test('telepathy: 정상 진행 시뮬레이션 (항상 최소 카드부터)', () => {
  const s = telepathy.setup(players(4), {});
  let guard = 0;
  while (!s.over && guard++ < 1000) {
    if (s.phase === 'ready') {
      readyAll(s);
      continue;
    }
    const holder = s.players.filter((p) => p.hand.length).sort((a, b) => a.hand[0] - b.hand[0])[0];
    ok(telepathy.action(s, holder.id, { type: 'play' }));
  }
  assert.deepEqual(s.over.winners.length, 4);
  assert.equal(s.lives, 5); // 4, 7 레벨 보상 (최대 5)
  assert.equal(s.stars, 3); // 1 + 3·6 레벨 보상
});
