import crypto from 'node:crypto';
import { getGame, normalizeOptions } from './games/index.js';
import { resolveIdentity } from './identity.js';
import { recordResult } from './db.js';

const rooms = new Map();
const ID_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const LOBBY_GRACE_MS = 20_000; // 대기실에서 연결이 끊긴 사람을 내보내기까지
const AUTO_AWAY_MS = 30_000; // 게임 중 연결이 끊긴 사람을 자동으로 자리 비움 처리하기까지
const EMPTY_ROOM_TTL_MS = 10 * 60_000; // 아무도 없는 방을 지우기까지
let io;

function newRoomId() {
  let id;
  do {
    id = Array.from(crypto.randomBytes(6), (b) => ID_CHARS[b % ID_CHARS.length]).join('');
  } while (rooms.has(id));
  return id;
}

const clean = (t, max) => String(t ?? '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, max);
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const members = (room) => [...room.players, ...room.spectators];
const findMember = (room, pid) => members(room).find((m) => m.id === pid);
const isPlayer = (room, pid) => room.players.some((p) => p.id === pid);

export function createRoom({ identity, gameId, name, maxPlayers, options }) {
  const game = getGame(gameId);
  if (!game) return { error: '존재하지 않는 게임입니다' };
  const room = {
    id: newRoomId(),
    gameId,
    name: clean(name, 40) || `${identity.name}님의 ${game.name}`,
    hostId: identity.id,
    maxPlayers: clamp(Number(maxPlayers) || game.defaultMaxPlayers, Math.max(game.minPlayers, 1), game.maxPlayers),
    options: normalizeOptions(game, options),
    status: 'lobby',
    players: [],
    spectators: [],
    chat: [],
    chatSeq: 0,
    game: null,
    timer: null,
    cleanupTimer: null,
    resultRecorded: false,
    voice: new Map(),
    createdAt: Date.now(),
  };
  rooms.set(room.id, room);
  scheduleCleanup(room);
  return { room };
}

function publicMember(m) {
  return { id: m.id, name: m.name, isGuest: m.isGuest, connected: m.sockets.size > 0, away: !!m.away };
}

function publicRoom(room) {
  const game = getGame(room.gameId);
  return {
    id: room.id,
    name: room.name,
    gameId: room.gameId,
    gameName: game.name,
    gameEmoji: game.emoji,
    hostId: room.hostId,
    maxPlayers: room.maxPlayers,
    minPlayers: game.minPlayers,
    gameMaxPlayers: game.maxPlayers,
    options: room.options,
    status: room.status,
    players: room.players.map(publicMember),
    spectators: room.spectators.map(publicMember),
    voice: [...room.voice].map(([socketId, v]) => ({ socketId, playerId: v.playerId, name: v.name, muted: v.muted })),
  };
}

export function getRoomSummary(id) {
  const room = rooms.get(String(id).toUpperCase());
  if (!room) return null;
  const game = getGame(room.gameId);
  return {
    id: room.id,
    name: room.name,
    gameId: room.gameId,
    gameName: game.name,
    gameEmoji: game.emoji,
    status: room.status,
    playerCount: room.players.length,
    maxPlayers: room.maxPlayers,
  };
}

function broadcast(room) {
  io.to(room.id).emit('room:update', publicRoom(room));
  const game = getGame(room.gameId);
  for (const m of members(room)) {
    if (!m.sockets.size) continue;
    let view = null;
    if (room.game) {
      try {
        view = game.view(room.game, m.id);
      } catch (e) {
        console.error('[view]', e);
      }
    }
    for (const sid of m.sockets) io.to(sid).emit('game:state', view);
  }
}

function pushChat(room, msg) {
  const m = { id: ++room.chatSeq, ts: Date.now(), ...msg };
  room.chat.push(m);
  if (room.chat.length > 100) room.chat.shift();
  io.to(room.id).emit('chat:message', m);
}
const systemChat = (room, text) => pushChat(room, { system: true, text });

function scheduleCleanup(room) {
  clearTimeout(room.cleanupTimer);
  room.cleanupTimer = setTimeout(() => {
    if (members(room).every((m) => m.sockets.size === 0)) {
      clearTimeout(room.timer);
      rooms.delete(room.id);
    }
  }, EMPTY_ROOM_TTL_MS);
}

function backToLobby(room, message) {
  clearTimeout(room.timer);
  room.timer = null;
  room.status = 'lobby';
  room.game = null;
  room.gameGen = (room.gameGen || 0) + 1;
  // 연결이 끊긴 플레이어 정리, 관전자를 빈자리로
  room.players = room.players.filter((p) => p.sockets.size > 0);
  while (room.spectators.length && room.players.length < room.maxPlayers) room.players.push(room.spectators.shift());
  if (!isPlayer(room, room.hostId) && room.players[0]) room.hostId = room.players[0].id;
  if (message) systemChat(room, message);
}

function removeMember(room, pid) {
  const m = findMember(room, pid);
  if (!m) return;
  const wasPlayer = isPlayer(room, pid);
  room.players = room.players.filter((p) => p.id !== pid);
  room.spectators = room.spectators.filter((p) => p.id !== pid);
  clearTimeout(m.removeTimer);
  for (const sid of m.sockets) room.voice.delete(sid);
  if (wasPlayer && room.status === 'playing' && room.game && !room.game.over) {
    backToLobby(room, `${m.name}님이 나가서 게임이 중단되었습니다.`);
  }
  if (room.hostId === pid) {
    const next = room.players.find((p) => p.sockets.size > 0) || room.players[0];
    if (next) {
      room.hostId = next.id;
      systemChat(room, `👑 ${next.name}님이 방장이 되었습니다.`);
    }
  }
  if (members(room).every((x) => x.sockets.size === 0)) scheduleCleanup(room);
}

function applyAction(room, pid, action) {
  const game = getGame(room.gameId);
  const draft = structuredClone(room.game);
  let res;
  try {
    res = game.action(draft, pid, action) || {};
  } catch (e) {
    console.error('[action]', e);
    return { error: '처리 중 오류가 발생했습니다' };
  }
  if (res.error) return res;
  room.game = draft;
  if (res.after) {
    clearTimeout(room.timer);
    const { ms, action: next } = res.after;
    const gen = room.gameGen;
    room.timer = setTimeout(() => {
      room.timer = null;
      if (!rooms.has(room.id) || !room.game || room.gameGen !== gen) return;
      if (!applyAction(room, null, next).error) broadcast(room);
    }, ms);
  }
  checkOver(room);
  return {};
}

/**
 * 잠시 이탈 / 복귀. 게임이 지원하면(awaySupport) 게임에 서버 동작으로 알려 차례를 건너뛰게 한다.
 * auto=true 는 연결이 끊겨 자동으로 이탈 처리된 경우 (다시 접속하면 자동 복귀).
 */
function setAway(room, m, away, { auto = false, quiet = false } = {}) {
  away = !!away;
  if (!!m.away === away) return;
  m.away = away;
  m.autoAway = away && auto;
  if (!quiet) {
    systemChat(
      room,
      away ? `💤 ${m.name}님이 ${auto ? '연결이 끊겨 ' : ''}자리를 비웠습니다.` : `🙋 ${m.name}님이 돌아왔습니다.`
    );
  }
  notifyGameAway(room, m);
}

function notifyGameAway(room, m) {
  const game = getGame(room.gameId);
  if (!game.awaySupport || room.status !== 'playing' || !room.game || room.game.over || !isPlayer(room, m.id)) return;
  const r = applyAction(room, null, { type: 'away', pid: m.id, away: !!m.away });
  if (r.error) console.warn('[away]', room.gameId, r.error);
}

function checkOver(room) {
  const over = room.game?.over;
  if (!over || room.resultRecorded) return;
  room.resultRecorded = true;
  const winners = new Set(over.winners || []);
  for (const p of room.players) {
    if (p.userId) {
      try {
        recordResult(p.userId, room.gameId, winners.has(p.id));
      } catch (e) {
        console.error('[stats]', e);
      }
    }
  }
  systemChat(room, `🏁 게임 종료 — ${over.message}`);
}

export function setupSockets(_io) {
  io = _io;

  io.use((socket, next) => {
    const me = resolveIdentity(socket.handshake.auth || {});
    if (!me) return next(new Error('NO_IDENTITY'));
    socket.data.me = me;
    next();
  });

  io.on('connection', (socket) => {
    const me = socket.data.me;
    const cbOf = (cb) => (typeof cb === 'function' ? cb : () => {});
    const curRoom = () => rooms.get(socket.data.roomId);

    function voiceLeave(room) {
      if (room?.voice.delete(socket.id)) {
        io.to(room.id).emit('voice:left', { socketId: socket.id });
        return true;
      }
      return false;
    }

    /** 이 소켓만 방에서 떼어낸다 (새로고침/페이지 이동). explicit=true 이면 방에서 완전히 나간다. */
    function detach(explicit) {
      const room = curRoom();
      if (!room) return;
      voiceLeave(room);
      socket.leave(room.id);
      socket.data.roomId = null;
      const m = findMember(room, me.id);
      if (m) {
        m.sockets.delete(socket.id);
        if (explicit) {
          for (const sid of m.sockets) {
            io.to(sid).emit('room:kicked', { reason: 'left' });
            io.sockets.sockets.get(sid)?.leave(room.id);
          }
          removeMember(room, me.id);
          systemChat(room, `${m.name}님이 나갔습니다.`);
        } else if (m.sockets.size === 0) {
          const spectator = !isPlayer(room, m.id);
          if (!spectator && room.status === 'playing' && room.game && !room.game.over && !m.away) {
            // 게임 중 연결이 끊기고 한동안 돌아오지 않으면 자동으로 자리 비움 처리 (차례 건너뛰기)
            clearTimeout(m.awayTimer);
            m.awayTimer = setTimeout(() => {
              if (m.sockets.size === 0 && rooms.has(room.id) && findMember(room, m.id) === m && room.status === 'playing') {
                setAway(room, m, true, { auto: true });
                broadcast(room);
              }
            }, AUTO_AWAY_MS);
          }
          if (room.status === 'lobby' || spectator || room.game?.over) {
            clearTimeout(m.removeTimer);
            m.removeTimer = setTimeout(() => {
              if (m.sockets.size === 0 && rooms.has(room.id) && findMember(room, m.id) === m) {
                removeMember(room, m.id);
                systemChat(room, `${m.name}님이 나갔습니다.`);
                broadcast(room);
              }
            }, LOBBY_GRACE_MS);
          }
          if (members(room).every((x) => x.sockets.size === 0)) scheduleCleanup(room);
        }
      }
      broadcast(room);
    }

    socket.on('room:join', (payload, cb) => {
      cb = cbOf(cb);
      const room = rooms.get(String(payload?.roomId || '').toUpperCase());
      if (!room) return cb({ error: '방을 찾을 수 없습니다. 링크를 확인하세요.' });
      if (socket.data.roomId && socket.data.roomId !== room.id) detach(false);

      let m = findMember(room, me.id);
      if (!m) {
        const asSpectator = room.status === 'playing';
        if (!asSpectator && room.players.length >= room.maxPlayers) return cb({ error: '방이 가득 찼습니다.' });
        m = { id: me.id, name: me.name, isGuest: me.isGuest, userId: me.userId || null, sockets: new Set(), removeTimer: null };
        (asSpectator ? room.spectators : room.players).push(m);
        systemChat(room, `${m.name}님이 ${asSpectator ? '관전자로 ' : ''}입장했습니다.`);
      } else {
        m.name = me.name;
      }
      clearTimeout(m.removeTimer);
      clearTimeout(m.awayTimer);
      clearTimeout(room.cleanupTimer);
      m.sockets.add(socket.id);
      if (m.away && m.autoAway) setAway(room, m, false);
      socket.join(room.id);
      socket.data.roomId = room.id;

      // 방을 만든 사람이 들어오지 않으면 다른 참가자에게 방장을 넘긴다
      if (!isPlayer(room, room.hostId) && isPlayer(room, m.id) && Date.now() - room.createdAt > 15_000) {
        room.hostId = m.id;
      }
      cb({ ok: true, me: { id: me.id, name: me.name, isGuest: me.isGuest }, room: publicRoom(room), chat: room.chat });
      broadcast(room);
    });

    socket.on('room:detach', (_, cb) => {
      detach(false);
      cbOf(cb)({ ok: true });
    });

    socket.on('room:leave', (_, cb) => {
      detach(true);
      cbOf(cb)({ ok: true });
    });

    function hostRoom(cb) {
      const room = curRoom();
      if (!room) {
        cb({ error: '방에 접속해 있지 않습니다' });
        return null;
      }
      if (room.hostId !== me.id) {
        cb({ error: '방장만 할 수 있습니다' });
        return null;
      }
      return room;
    }

    socket.on('room:settings', (p, cb) => {
      cb = cbOf(cb);
      const room = hostRoom(cb);
      if (!room) return;
      if (room.status !== 'lobby') return cb({ error: '게임 중에는 바꿀 수 없습니다' });
      const game = getGame(room.gameId);
      if (p?.maxPlayers !== undefined) {
        const mp = clamp(Number(p.maxPlayers) || room.maxPlayers, Math.max(game.minPlayers, 1), game.maxPlayers);
        if (mp < room.players.length) return cb({ error: `이미 ${room.players.length}명이 있습니다` });
        room.maxPlayers = mp;
      }
      if (p?.options) room.options = normalizeOptions(game, { ...room.options, ...p.options });
      if (p?.name) room.name = clean(p.name, 40) || room.name;
      cb({ ok: true });
      broadcast(room);
    });

    socket.on('room:start', (_, cb) => {
      cb = cbOf(cb);
      const room = hostRoom(cb);
      if (!room) return;
      if (room.status === 'playing' && room.game && !room.game.over) return cb({ error: '이미 게임 중입니다' });
      if (room.status === 'playing') backToLobby(room);
      const game = getGame(room.gameId);
      const n = room.players.length;
      if (n < game.minPlayers) return cb({ error: `최소 ${game.minPlayers}명이 필요합니다` });
      if (n > game.maxPlayers) return cb({ error: `최대 ${game.maxPlayers}명까지 가능합니다` });
      try {
        room.game = game.setup(room.players.map((p) => ({ id: p.id, name: p.name })), room.options);
      } catch (e) {
        console.error('[setup]', e);
        return cb({ error: '게임을 시작하지 못했습니다' });
      }
      room.status = 'playing';
      room.gameGen = (room.gameGen || 0) + 1;
      room.resultRecorded = false;
      // 시작하자마자 타이머가 필요한 게임은 startAction 을 서버 동작으로 한 번 실행한다
      if (game.startAction) applyAction(room, null, game.startAction);
      for (const p of room.players) if (p.away) notifyGameAway(room, p);
      systemChat(room, `🎲 ${game.name} 게임을 시작합니다!`);
      cb({ ok: true });
      broadcast(room);
    });

    socket.on('room:toLobby', (_, cb) => {
      cb = cbOf(cb);
      const room = hostRoom(cb);
      if (!room) return;
      if (room.status !== 'playing') return cb({ ok: true });
      backToLobby(room, room.game?.over ? null : '방장이 게임을 중단했습니다.');
      cb({ ok: true });
      broadcast(room);
    });

    socket.on('room:kick', (p, cb) => {
      cb = cbOf(cb);
      const room = hostRoom(cb);
      if (!room) return;
      const target = findMember(room, p?.playerId);
      if (!target || target.id === me.id) return cb({ error: '내보낼 수 없습니다' });
      for (const sid of target.sockets) {
        io.to(sid).emit('room:kicked', { reason: 'kicked' });
        const s = io.sockets.sockets.get(sid);
        if (s) {
          s.leave(room.id);
          s.data.roomId = null;
        }
        if (room.voice.delete(sid)) io.to(room.id).emit('voice:left', { socketId: sid });
      }
      removeMember(room, target.id);
      systemChat(room, `${target.name}님을 내보냈습니다.`);
      cb({ ok: true });
      broadcast(room);
    });

    socket.on('room:away', (p, cb) => {
      cb = cbOf(cb);
      const room = curRoom();
      const m = room && findMember(room, me.id);
      if (!m || !isPlayer(room, me.id)) return cb({ error: '참가자만 자리 비움을 할 수 있습니다' });
      setAway(room, m, !!p?.away);
      cb({ ok: true });
      broadcast(room);
    });

    socket.on('game:action', (action, cb) => {
      cb = cbOf(cb);
      const room = curRoom();
      if (!room || room.status !== 'playing' || !room.game) return cb({ error: '진행 중인 게임이 없습니다' });
      if (!isPlayer(room, me.id)) return cb({ error: '관전 중에는 할 수 없습니다' });
      if (!action || typeof action.type !== 'string') return cb({ error: '잘못된 요청입니다' });
      const m = findMember(room, me.id);
      if (m?.away) setAway(room, m, false);
      const r = applyAction(room, me.id, action);
      if (r.error) return cb(r);
      cb({ ok: true });
      broadcast(room);
    });

    socket.on('chat:send', (p, cb) => {
      cb = cbOf(cb);
      const room = curRoom();
      if (!room || !findMember(room, me.id)) return cb({ error: '방에 접속해 있지 않습니다' });
      const text = clean(p?.text, 300);
      if (!text) return cb({ error: '메시지를 입력하세요' });
      const now = Date.now();
      if (now - (socket.data.lastChat || 0) < 300) return cb({ error: '너무 빨리 보내고 있습니다' });
      socket.data.lastChat = now;
      pushChat(room, { playerId: me.id, name: me.name, text });
      cb({ ok: true });
    });

    // ── 음성 통화 (WebRTC 메시 연결용 시그널링) ──
    socket.on('voice:join', (_, cb) => {
      cb = cbOf(cb);
      const room = curRoom();
      if (!room || !findMember(room, me.id)) return cb({ error: '방에 접속해 있지 않습니다' });
      if (room.voice.size >= 8 && !room.voice.has(socket.id)) return cb({ error: '음성 통화는 최대 8명까지 가능합니다' });
      room.voice.set(socket.id, { playerId: me.id, name: me.name, muted: false });
      const peers = [...room.voice].filter(([sid]) => sid !== socket.id).map(([sid, v]) => ({ socketId: sid, ...v }));
      cb({ ok: true, peers });
      io.to(room.id).emit('room:update', publicRoom(room));
    });

    socket.on('voice:leave', (_, cb) => {
      const room = curRoom();
      if (voiceLeave(room)) io.to(room.id).emit('room:update', publicRoom(room));
      cbOf(cb)({ ok: true });
    });

    socket.on('voice:mute', (p) => {
      const room = curRoom();
      const v = room?.voice.get(socket.id);
      if (!v) return;
      v.muted = !!p?.muted;
      io.to(room.id).emit('room:update', publicRoom(room));
    });

    socket.on('voice:signal', (p) => {
      const room = curRoom();
      if (!room || !p || typeof p.to !== 'string') return;
      if (!room.voice.has(socket.id) || !room.voice.has(p.to)) return;
      io.to(p.to).emit('voice:signal', { from: socket.id, data: p.data });
    });

    socket.on('disconnect', () => detach(false));
  });
}

export function resolveRestIdentity(user, body) {
  if (user) return { id: `u:${user.id}`, name: user.nickname, isGuest: false, userId: user.id };
  return resolveIdentity({ guestName: body?.guestName, clientId: body?.clientId });
}
