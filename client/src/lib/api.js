import { io } from 'socket.io-client';

export const SERVER_URL = (import.meta.env.VITE_SERVER_URL || '').replace(/\/$/, '');
const isNativeApp = typeof window !== 'undefined' && !!window.Capacitor?.isNativePlatform?.();
export const PUBLIC_URL = (
  import.meta.env.VITE_PUBLIC_URL ||
  (isNativeApp ? SERVER_URL : '') ||
  window.location.origin
).replace(/\/$/, '');

export function inviteUrl(roomId) {
  return `${PUBLIC_URL}/room/${roomId}`;
}

export function getClientId() {
  let id = localStorage.getItem('bg_client_id');
  if (!id) {
    id = (crypto.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`).replace(/[^A-Za-z0-9-]/g, '');
    localStorage.setItem('bg_client_id', id);
  }
  return id;
}

export async function api(path, { method = 'GET', body, token } = {}) {
  const headers = {};
  if (body) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;
  let res;
  try {
    res = await fetch(`${SERVER_URL}${path}`, { method, headers, body: body ? JSON.stringify(body) : undefined });
  } catch {
    throw new Error('서버에 연결할 수 없습니다');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `오류가 발생했습니다 (${res.status})`);
  return data;
}

export function createSocket(auth) {
  return io(SERVER_URL || undefined, { auth: { ...auth, clientId: getClientId() } });
}

export function emitAck(socket, event, payload, timeout = 8000) {
  return new Promise((resolve, reject) => {
    if (!socket || !socket.connected) return reject(new Error('서버에 연결되지 않았습니다'));
    socket.timeout(timeout).emit(event, payload, (err, res) => {
      if (err) return reject(new Error('서버 응답이 없습니다'));
      if (res?.error) return reject(new Error(res.error));
      resolve(res);
    });
  });
}

let gamesCache = null;
export function fetchGames() {
  if (!gamesCache) gamesCache = api('/api/games').catch((e) => { gamesCache = null; throw e; });
  return gamesCache;
}
