import express from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { createUser, getUserById, getUserByUsername, getStats } from './db.js';

const SECRET = process.env.JWT_SECRET || 'dev-only-secret-change-me';
if (!process.env.JWT_SECRET) {
  console.warn('[auth] JWT_SECRET 환경변수가 없어 개발용 비밀키를 사용합니다. 배포 시 반드시 설정하세요.');
}

export function publicUser(u) {
  return { id: u.id, username: u.username, nickname: u.nickname };
}

export function signToken(user) {
  return jwt.sign({ uid: user.id }, SECRET, { expiresIn: '30d' });
}

export function verifyToken(token) {
  try {
    const payload = jwt.verify(String(token), SECRET);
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

export const authRouter = express.Router();

authRouter.post('/register', (req, res) => {
  const username = String(req.body?.username ?? '').trim();
  const password = String(req.body?.password ?? '');
  const nickname = String(req.body?.nickname ?? '').replace(/[\u0000-\u001f<>]/g, '').trim();
  if (!/^[A-Za-z0-9_]{3,20}$/.test(username)) {
    return res.status(400).json({ error: '아이디는 영문/숫자/밑줄 3~20자로 입력하세요.' });
  }
  if (password.length < 6 || password.length > 100) {
    return res.status(400).json({ error: '비밀번호는 6자 이상이어야 합니다.' });
  }
  if (nickname.length < 1 || nickname.length > 16) {
    return res.status(400).json({ error: '닉네임은 1~16자로 입력하세요.' });
  }
  if (getUserByUsername(username)) {
    return res.status(409).json({ error: '이미 사용 중인 아이디입니다.' });
  }
  const user = createUser(username, bcrypt.hashSync(password, 10), nickname);
  res.json({ token: signToken(user), user: publicUser(user) });
});

authRouter.post('/login', (req, res) => {
  const username = String(req.body?.username ?? '').trim();
  const password = String(req.body?.password ?? '');
  const user = getUserByUsername(username);
  if (!user || !bcrypt.compareSync(password, user.password_hash)) {
    return res.status(401).json({ error: '아이디 또는 비밀번호가 올바르지 않습니다.' });
  }
  res.json({ token: signToken(user), user: publicUser(user) });
});

authRouter.get('/me', (req, res) => {
  const user = userFromRequest(req);
  if (!user) return res.status(401).json({ error: '로그인이 필요합니다.' });
  res.json({ user: publicUser(user), stats: getStats(user.id) });
});
