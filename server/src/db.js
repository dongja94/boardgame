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
