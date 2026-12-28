import express from 'express';
import http from 'node:http';
import os from 'node:os';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Server } from 'socket.io';
import { authRouter, ssoWebRouter, userFromRequest } from './auth.js';
import { gameList } from './games/index.js';
import { setupSockets, createRoom, getRoomSummary, resolveRestIdentity } from './rooms.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '0.0.0.0';

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', true); // 컨테이너 포트는 127.0.0.1 에만 열려 nginx 만 접근 → X-Forwarded-* 신뢰
// Begent 계정(SSO) 브라우저 흐름과 웹훅 (웹훅은 원문 body 가 필요해서 JSON 파서보다 먼저)
app.use('/auth/sso', ssoWebRouter);
app.use(express.json({ limit: '100kb' }));

// 안드로이드 앱(Capacitor) 등 다른 출처에서 API 호출 허용
app.use('/api', (req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', process.env.CORS_ORIGIN || '*');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
});

app.use('/api/auth', authRouter);
app.get('/api/games', (req, res) => res.json(gameList()));

app.post('/api/rooms', (req, res) => {
  const identity = resolveRestIdentity(userFromRequest(req), req.body);
  if (!identity) return res.status(400).json({ error: '로그인하거나 게임에서 사용할 이름을 입력하세요.' });
  const { gameId, name, maxPlayers, options } = req.body || {};
  const r = createRoom({ identity, gameId, name, maxPlayers, options });
  if (r.error) return res.status(400).json({ error: r.error });
  res.json({ roomId: r.room.id });
});

app.get('/api/rooms/:id', (req, res) => {
  const s = getRoomSummary(req.params.id);
  if (!s) return res.status(404).json({ error: '방을 찾을 수 없습니다.' });
  res.json(s);
});

app.get('/api/health', (req, res) => res.json({ ok: true }));

// 빌드된 웹 클라이언트 제공 (npm run build 후)
const clientDist = path.join(__dirname, '..', '..', 'client', 'dist');
if (fs.existsSync(clientDist)) {
  app.use(express.static(clientDist));
  app.get(/^\/(?!api\/|socket\.io\/|auth\/sso\/).*/, (req, res) => res.sendFile(path.join(clientDist, 'index.html')));
}

const server = http.createServer(app);
const io = new Server(server, { cors: { origin: true, credentials: true }, maxHttpBufferSize: 2e6 });
setupSockets(io);

server.listen(PORT, HOST, () => {
  console.log(`\n🎲 보드게임 서버 실행 중: http://localhost:${PORT}`);
  for (const list of Object.values(os.networkInterfaces())) {
    for (const ni of list || []) {
      if (ni.family === 'IPv4' && !ni.internal) console.log(`   같은 와이파이의 다른 기기: http://${ni.address}:${PORT}`);
    }
  }
  if (!fs.existsSync(clientDist)) console.log('   (개발 모드: 웹 화면은 http://localhost:5173 에서 열립니다)');
});
