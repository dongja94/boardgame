import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dataDir = process.env.DATA_DIR || path.join(__dirname, '..', 'data');
fs.mkdirSync(dataDir, { recursive: true });

export const db = new DatabaseSync(path.join(dataDir, 'boardgame.db'));

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL UNIQUE COLLATE NOCASE,
  password_hash TEXT NOT NULL,
  nickname TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS user_stats (
  user_id INTEGER NOT NULL,
  game_id TEXT NOT NULL,
  played INTEGER NOT NULL DEFAULT 0,
  won INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, game_id)
);
`);

// SSO(Begent 계정) 연결: users.sso_sub = OIDC sub
if (!db.prepare('PRAGMA table_info(users)').all().some((c) => c.name === 'sso_sub')) {
  db.exec('ALTER TABLE users ADD COLUMN sso_sub TEXT');
}
db.exec('CREATE UNIQUE INDEX IF NOT EXISTS users_sso_sub ON users(sso_sub) WHERE sso_sub IS NOT NULL');

/** SSO 로 만든 계정의 password_hash. 이 값으로는 로컬 로그인이 절대 되지 않는다 */
export const SSO_ONLY_HASH = '!sso';

export function getUserBySsoSub(sub) {
  return db.prepare('SELECT * FROM users WHERE sso_sub = ?').get(String(sub));
}

export function linkSsoSub(userId, sub) {
  db.prepare('UPDATE users SET sso_sub = ? WHERE id = ?').run(String(sub), userId);
  return getUserById(userId);
}

/** 겹치지 않는 아이디: base, base_2, base_3 … (영문·숫자·밑줄 3~20자) */
export function uniqueUsername(base) {
  let b = String(base || '').replace(/[^A-Za-z0-9_]/g, '').slice(0, 16);
  if (b.length < 3) b = `user${b}`;
  if (!getUserByUsername(b)) return b;
  for (let i = 2; i < 10000; i++) {
    const c = `${b}_${i}`;
    if (!getUserByUsername(c)) return c;
  }
  return `${b}_${Date.now().toString(36)}`;
}

export function createSsoUser({ sub, username, nickname }) {
  const r = db
    .prepare('INSERT INTO users (username, password_hash, nickname, sso_sub) VALUES (?, ?, ?, ?)')
    .run(uniqueUsername(username), SSO_ONLY_HASH, nickname, String(sub));
  return getUserById(Number(r.lastInsertRowid));
}

/** SSO 탈퇴 시: 사용자와 전적 삭제 (JWT 는 매번 DB 를 조회하므로 즉시 무효가 된다) */
export function deleteUser(userId) {
  db.prepare('DELETE FROM user_stats WHERE user_id = ?').run(userId);
  db.prepare('DELETE FROM users WHERE id = ?').run(userId);
}

export function createUser(username, passwordHash, nickname) {
  const r = db
    .prepare('INSERT INTO users (username, password_hash, nickname) VALUES (?, ?, ?)')
    .run(username, passwordHash, nickname);
  return getUserById(Number(r.lastInsertRowid));
}

export function getUserByUsername(username) {
  return db.prepare('SELECT * FROM users WHERE username = ?').get(username);
}

export function getUserById(id) {
  return db.prepare('SELECT * FROM users WHERE id = ?').get(id);
}

export function recordResult(userId, gameId, won) {
  db.prepare(
    `INSERT INTO user_stats (user_id, game_id, played, won) VALUES (?, ?, 1, ?)
     ON CONFLICT(user_id, game_id) DO UPDATE SET played = played + 1, won = won + excluded.won`
  ).run(userId, gameId, won ? 1 : 0);
}

export function getStats(userId) {
  return db.prepare('SELECT game_id AS gameId, played, won FROM user_stats WHERE user_id = ?').all(userId);
}
