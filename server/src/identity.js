import { verifyToken } from './auth.js';

export function sanitizeName(n) {
  return String(n ?? '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 16);
}

/**
 * 로그인 토큰이 있으면 회원으로, 없으면 (이름 + 기기 고유 clientId) 로 게스트 신원을 만든다.
 * 반환: { id, name, isGuest, userId? } 또는 null
 */
export function resolveIdentity({ token, guestName, clientId } = {}) {
  if (token) {
    const u = verifyToken(token);
    if (u) return { id: `u:${u.id}`, name: u.nickname, isGuest: false, userId: u.id };
  }
  const name = sanitizeName(guestName);
  if (!name) return null;
  if (typeof clientId !== 'string' || !/^[A-Za-z0-9-]{8,64}$/.test(clientId)) return null;
  return { id: `g:${clientId}`, name, isGuest: true };
}
