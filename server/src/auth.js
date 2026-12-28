import express from 'express';
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import {
  createUser, getUserById, getUserByUsername, getStats,
  getUserBySsoSub, linkSsoSub, createSsoUser, deleteUser,
} from './db.js';
import * as sso from './sso.js';

const SECRET = process.env.JWT_SECRET || 'dev-only-secret-change-me';
if (!process.env.JWT_SECRET) {
  console.warn('[auth] JWT_SECRET 환경변수가 없어 개발용 비밀키를 사용합니다. 배포 시 반드시 설정하세요.');
}
if (!sso.ssoEnabled) {
  console.warn('[auth] SSO_CLIENT_ID 가 없어 Begent 계정(SSO) 로그인이 꺼져 있습니다. 로컬 아이디/비밀번호 로그인을 씁니다.');
}

/** 안드로이드 앱이 SSO 에서 받는 콜백 주소 (SSO 에 등록한 값과 같아야 함) */
const APP_REDIRECTS = (process.env.SSO_APP_REDIRECTS || 'com.boardgameparty.app:/oauth/callback')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

export function publicUser(u) {
  return { id: u.id, username: u.username, nickname: u.nickname, sso: !!u.sso_sub };
}

export function signToken(user) {
  return jwt.sign({ uid: user.id }, SECRET, { expiresIn: '30d' });
}

export function verifyToken(token) {
  try {
    const payload = jwt.verify(String(token), SECRET);
    if (!payload.uid) return null;
    return getUserById(payload.uid) || null;
  } catch {
    return null;
  }
}

export function userFromRequest(req) {
  const h = req.headers.authorization || '';
  const m = /^Bearer (.+)$/.exec(h);
  return m ? verifyToken(m[1]) : null;
}

const cleanNick = (s) => String(s ?? '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 16);

/** 로컬 아이디/비밀번호 확인. SSO 전용 계정('!sso')은 절대 통과하지 않는다 */
function checkLocalPassword(username, password) {
  const user = getUserByUsername(String(username ?? '').trim());
  if (!user || !user.password_hash || user.password_hash.startsWith('!')) return null;
  try {
    return bcrypt.compareSync(String(password ?? ''), user.password_hash) ? user : null;
  } catch {
    return null;
  }
}

const publicUrl = (req) => (process.env.PUBLIC_URL || `${req.protocol}://${req.get('host')}`).replace(/\/$/, '');

// ── SSO 로그인 결과 처리 ──────────────────────────────────────────

/** 웹 콜백 → SPA 로 넘기는 1회용 티켓 (2분) */
const tickets = new Map();
function makeTicket(claims) {
  const now = Date.now();
  for (const [k, v] of tickets) if (v.exp < now) tickets.delete(k);
  const t = crypto.randomBytes(24).toString('base64url');
  tickets.set(t, { claims, exp: now + 2 * 60_000 });
  return t;
}
function takeTicket(t) {
  const v = tickets.get(String(t || ''));
  tickets.delete(String(t || ''));
  return v && v.exp > Date.now() ? v.claims : null;
}

/** 처음 들어온 SSO 사용자의 정보를 담은 짧은 서명 토큰 (클라이언트가 보낸 sub 를 믿지 않기 위해) */
function signLink(claims) {
  return jwt.sign(
    { sso: { sub: claims.sub, name: claims.name || '', username: claims.preferred_username || '' } },
    SECRET,
    { expiresIn: '10m', audience: 'sso-link' }
  );
}
function readLink(token) {
  try {
    return jwt.verify(String(token || ''), SECRET, { audience: 'sso-link' }).sso;
  } catch {
    return null;
  }
}

/** sub 로 연결된 계정이 있으면 앱 JWT 발급, 없으면 계정 연결 화면용 정보 */
function ssoResult(claims) {
  const user = getUserBySsoSub(claims.sub);
  if (user) return { token: signToken(user), user: publicUser(user) };
  return {
    needLink: true,
    linkToken: signLink(claims),
    profile: { name: claims.name || claims.preferred_username || '', username: claims.preferred_username || '' },
  };
}

/** 계정 연결 시도 횟수 제한: IP 당 10분에 10회 */
const linkTries = new Map();
function tooManyTries(ip) {
  const now = Date.now();
  const t = linkTries.get(ip);
  if (!t || t.reset < now) {
    linkTries.set(ip, { n: 1, reset: now + 10 * 60_000 });
    return false;
  }
  t.n++;
  return t.n > 10;
}

// ── /api/auth ──────────────────────────────────────────────────

export const authRouter = express.Router();

authRouter.get('/config', (req, res) => {
  res.json({
    sso: sso.ssoEnabled,
    accountUrl: sso.ssoAccountUrl,
    signupUrl: sso.ssoSignupUrl,
    logoutUrl: sso.ssoEnabled ? sso.logoutUrl(`${publicUrl(req)}/`) : null,
    appRedirect: APP_REDIRECTS[0] || null,
    issuer: sso.ssoIssuer,
    clientId: sso.ssoEnabled ? process.env.SSO_CLIENT_ID : null,
  });
});

authRouter.post('/register', (req, res) => {
  if (sso.ssoEnabled) {
    return res.status(410).json({ error: '회원가입은 Begent 계정으로 합니다. "Begent 계정으로 로그인"을 눌러 주세요.' });
  }
  const username = String(req.body?.username ?? '').trim();
  const password = String(req.body?.password ?? '');
  const nickname = cleanNick(req.body?.nickname);
  if (!/^[A-Za-z0-9_]{3,20}$/.test(username)) {
    return res.status(400).json({ error: '아이디는 영문/숫자/밑줄 3~20자로 입력하세요.' });
  }
  if (password.length < 6 || password.length > 100) {
    return res.status(400).json({ error: '비밀번호는 6자 이상이어야 합니다.' });
  }
  if (nickname.length < 1) {
    return res.status(400).json({ error: '닉네임은 1~16자로 입력하세요.' });
  }
  if (getUserByUsername(username)) {
    return res.status(409).json({ error: '이미 사용 중인 아이디입니다.' });
  }
  const user = createUser(username, bcrypt.hashSync(password, 10), nickname);
  res.json({ token: signToken(user), user: publicUser(user) });
});

/** 로컬 로그인: 전환 기간 동안 아직 Begent 계정에 연결하지 않은 기존 계정(구버전 앱)만 허용 */
authRouter.post('/login', (req, res) => {
  const user = checkLocalPassword(req.body?.username, req.body?.password);
  if (!user) return res.status(401).json({ error: '아이디 또는 비밀번호가 올바르지 않습니다.' });
  if (sso.ssoEnabled && user.sso_sub) {
    return res.status(403).json({ error: 'Begent 계정에 연결된 계정입니다. "Begent 계정으로 로그인"을 이용하세요.' });
  }
  res.json({ token: signToken(user), user: publicUser(user) });
});

authRouter.get('/me', (req, res) => {
  const user = userFromRequest(req);
  if (!user) return res.status(401).json({ error: '로그인이 필요합니다.' });
  res.json({ user: publicUser(user), stats: getStats(user.id) });
});

/** 웹: 콜백에서 받은 1회용 티켓 → 앱 JWT (또는 계정 연결 필요) */
authRouter.post('/sso/session', (req, res) => {
  const claims = takeTicket(req.body?.ticket);
  if (!claims) return res.status(400).json({ error: '로그인 정보가 만료되었습니다. 다시 로그인해 주세요.' });
  res.json(ssoResult(claims));
});

/** 안드로이드 앱: 커스텀 스킴으로 받은 code 를 서버가 client_secret 으로 교환 */
authRouter.post('/sso/exchange', async (req, res) => {
  if (!sso.ssoEnabled) return res.status(503).json({ error: 'SSO 가 설정되지 않았습니다.' });
  const { code, code_verifier: codeVerifier, redirect_uri: redirectUri } = req.body || {};
  if (!APP_REDIRECTS.includes(redirectUri)) return res.status(400).json({ error: '허용되지 않은 redirect_uri' });
  if (typeof code !== 'string' || typeof codeVerifier !== 'string') return res.status(400).json({ error: '잘못된 요청' });
  try {
    const tokens = await sso.exchangeCode({ code, redirectUri, codeVerifier });
    const claims = await sso.verifyIdToken(tokens.id_token); // 앱은 PKCE 로 보호되므로 nonce 생략
    res.json(ssoResult(claims));
  } catch (e) {
    res.status(401).json({ error: e.message });
  }
});

/** 처음 SSO 로 들어온 사람: 기존 계정 연결(아이디·비밀번호 1회 확인) 또는 새로 시작 */
authRouter.post('/sso/link', (req, res) => {
  const info = readLink(req.body?.linkToken);
  if (!info?.sub) return res.status(400).json({ error: '연결 정보가 만료되었습니다. 다시 로그인해 주세요.' });
  const already = getUserBySsoSub(info.sub);
  if (already) return res.json({ token: signToken(already), user: publicUser(already) });

  if (req.body?.mode === 'existing') {
    if (tooManyTries(req.ip)) return res.status(429).json({ error: '시도가 너무 많습니다. 10분 뒤에 다시 해 주세요.' });
    const user = checkLocalPassword(req.body?.username, req.body?.password);
    if (!user) return res.status(401).json({ error: '아이디 또는 비밀번호가 올바르지 않습니다.' });
    if (user.sso_sub && user.sso_sub !== info.sub) {
      return res.status(409).json({ error: '이미 다른 Begent 계정에 연결된 계정입니다.' });
    }
    const linked = linkSsoSub(user.id, info.sub);
    return res.json({ token: signToken(linked), user: publicUser(linked), linked: true });
  }
  if (req.body?.mode === 'new') {
    const nickname = cleanNick(req.body?.nickname) || cleanNick(info.name) || cleanNick(info.username) || '플레이어';
    const user = createSsoUser({ sub: info.sub, username: info.username || 'user', nickname });
    return res.json({ token: signToken(user), user: publicUser(user) });
  }
  res.status(400).json({ error: '잘못된 요청' });
});

// ── /auth/sso (웹 브라우저 흐름 + 웹훅) ───────────────────────────

export const ssoWebRouter = express.Router();

function readCookie(req, name) {
  for (const part of String(req.headers.cookie || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === name) return decodeURIComponent(part.slice(i + 1).trim());
  }
  return '';
}

function txCookie(req, value, maxAge) {
  const secure = publicUrl(req).startsWith('https:') ? '; Secure' : '';
  return `sso_tx=${value}; HttpOnly; SameSite=Lax; Path=/auth/sso; Max-Age=${maxAge}${secure}`;
}

ssoWebRouter.get('/start', (req, res) => {
  if (!sso.ssoEnabled) return res.redirect('/');
  const { url, txCookie: tx } = sso.startLogin({
    redirectUri: `${publicUrl(req)}/auth/sso/callback`,
    returnTo: String(req.query.return || '/'),
  });
  res.setHeader('Set-Cookie', txCookie(req, tx, 600));
  res.redirect(url);
});

ssoWebRouter.get('/callback', async (req, res) => {
  res.setHeader('Set-Cookie', txCookie(req, '', 0));
  try {
    const { claims, returnTo } = await sso.finishLogin({
      query: req.query,
      txCookie: readCookie(req, 'sso_tx'),
      redirectUri: `${publicUrl(req)}/auth/sso/callback`,
    });
    const sep = returnTo.includes('?') ? '&' : '?';
    res.redirect(`${returnTo}${sep}sso_ticket=${makeTicket(claims)}`);
  } catch (e) {
    console.warn('[sso] 콜백 실패:', e.message);
    res.redirect(`/?sso_error=${encodeURIComponent(e.message)}`);
  }
});

/** SSO 가 보내는 알림: 탈퇴하면 이 앱 계정과 전적도 삭제 (로그인 토큰은 즉시 무효) */
ssoWebRouter.post('/webhook', express.text({ type: '*/*', limit: '64kb' }), (req, res) => {
  let ev;
  try {
    ev = sso.verifyWebhook(typeof req.body === 'string' ? req.body : '', req.get('x-sso-signature'));
  } catch {
    return res.status(401).end();
  }
  const user = ev?.data?.sub ? getUserBySsoSub(ev.data.sub) : null;
  if (user && ev.type === 'user.deleted') {
    deleteUser(user.id);
    console.log(`[sso] 탈퇴 처리: user ${user.id}`);
  }
  res.status(200).end();
});
