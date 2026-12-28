// 실행 중인 서버에 대한 종단 간 점검: node test/smoke.e2e.mjs [http://localhost:3000]
import { io } from 'socket.io-client';
import assert from 'node:assert/strict';

const BASE = process.argv[2] || 'http://localhost:3000';
const post = (p, body, token) =>
  fetch(BASE + p, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body),
  }).then(async (r) => ({ status: r.status, ...(await r.json()) }));

const connect = (auth) =>
  new Promise((res, rej) => {
    const s = io(BASE, { auth, transports: ['websocket'] });
    s.on('connect', () => res(s));
    s.on('connect_error', rej);
  });
const ack = (s, ev, p) => new Promise((res) => s.emit(ev, p, res));
const next = (s, ev) => new Promise((res) => s.once(ev, res));

// 1) 회원가입 / 로그인 (Begent 계정(SSO)이 켜진 서버는 로컬 가입이 막혀 있으므로 게스트 방장으로 진행)
const uname = `tester${Date.now() % 100000}`;
const reg = await post('/api/auth/register', { username: uname, password: 'secret12', nickname: '호스트' });
const ssoMode = reg.status === 410;
let hostAuth;
let roomBody;
if (ssoMode) {
  console.log('ℹ SSO 모드: 로컬 가입 차단 확인, 게스트 방장으로 진행');
  const cfg = await fetch(BASE + '/api/auth/config').then((r) => r.json());
  assert.equal(cfg.sso, true);
  hostAuth = { guestName: '호스트', clientId: 'host-client-0001' };
  roomBody = { guestName: '호스트', clientId: 'host-client-0001' };
} else {
  assert.ok(reg.token, 'register');
  const login = await post('/api/auth/login', { username: uname, password: 'secret12' });
  assert.ok(login.token, 'login');
  hostAuth = { token: login.token };
  roomBody = {};
  var hostToken = login.token;
}
const bad = await post('/api/auth/login', { username: uname, password: 'nope' });
assert.equal(bad.status, 401);

// 2) 방 만들기 → 게스트가 코드로 입장
const { roomId } = await post('/api/rooms', { gameId: 'memory', maxPlayers: 2, options: { pairs: 8 }, ...roomBody }, hostToken);
assert.match(roomId, /^[A-Z0-9]{6}$/);
const host = await connect(hostAuth);
const guest = await connect({ guestName: '게스트', clientId: 'guest-client-0001' });
const j1 = await ack(host, 'room:join', { roomId });
assert.ok(j1.ok, JSON.stringify(j1));
const j2 = await ack(guest, 'room:join', { roomId: roomId.toLowerCase() });
assert.ok(j2.ok);
assert.equal(j2.room.hostId, j1.me.id);

// 3) 인원 제한
const third = await connect({ guestName: '셋째', clientId: 'guest-client-0002' });
const j3 = await ack(third, 'room:join', { roomId });
assert.match(j3.error, /가득/);
third.disconnect();

// 4) 채팅
const chatP = next(host, 'chat:message');
assert.ok((await ack(guest, 'chat:send', { text: '안녕하세요' })).ok);
assert.equal((await chatP).text, '안녕하세요');

// 5) 게스트는 시작 불가, 방장은 시작
assert.match((await ack(guest, 'room:start')).error, /방장/);
const stateP = next(guest, 'game:state');
assert.ok((await ack(host, 'room:start')).ok);
const view = await stateP;
assert.equal(view.cards.length, 16);
assert.ok(view.cards.every((c) => c.symbol === null), '카드는 숨겨져 있어야 함');

// 6) 차례가 아닌 사람의 동작 거부, 차례인 사람의 동작 반영
const notTurn = view.currentPlayerId === j1.me.id ? guest : host;
const turn = notTurn === host ? guest : host;
assert.match((await ack(notTurn, 'game:action', { type: 'flip', index: 0 })).error, /차례/);
const s2 = next(notTurn, 'game:state');
assert.ok((await ack(turn, 'game:action', { type: 'flip', index: 0 })).ok);
assert.ok((await s2).cards[0].symbol, '뒤집힌 카드는 모두에게 보임');

// 7) 음성 시그널링 중계
const vj1 = await ack(host, 'voice:join');
assert.deepEqual(vj1.peers, []);
const vj2 = await ack(guest, 'voice:join');
assert.equal(vj2.peers.length, 1);
const sigP = next(host, 'voice:signal');
guest.emit('voice:signal', { to: vj2.peers[0].socketId, data: { sdp: { type: 'offer', sdp: 'x' } } });
const sig = await sigP;
assert.equal(sig.from, guest.id);

// 8) 다른 게임 생성 가능 여부
for (const gameId of ['rummy', 'fruitbell', 'onecard', 'poker', 'hula']) {
  const r = await post('/api/rooms', { gameId, guestName: '테스트', clientId: 'guest-client-0003' });
  assert.ok(r.roomId, gameId);
}

// 9) 나가기 → 게임 중단, 대기실 복귀
const upd = next(host, 'room:update');
await ack(guest, 'room:leave');
const room = await upd;
assert.equal(room.status, 'lobby');
assert.equal(room.players.length, 1);

host.disconnect();
guest.disconnect();
console.log('✅ smoke test passed');
process.exit(0);
