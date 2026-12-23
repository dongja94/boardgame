# 🎲 보드게임 파티

게임을 골라 방을 만들고, 초대 링크를 보내 친구들과 함께 하는 웹 보드게임입니다.
PC·모바일 브라우저와 안드로이드 앱(Capacitor)을 지원합니다.

## 기능

- **방 만들기 / 초대 링크**: 게임 선택 → 방 만들기 → `http://주소/room/방코드` 링크 공유 → 바로 입장
- **회원 / 게스트**: 회원가입·로그인(전적 저장) 또는 이름만 입력하고 게스트로 참여
- **인원 제한**: 방장이 최대 인원 지정 (대기실에서 변경 가능). 게임 중 들어오면 관전자로 입장
- **채팅 · 음성통화**: 같은 방 사람끼리 텍스트 채팅, WebRTC 음성통화 (음소거, 말하는 사람 표시)
- **방장 기능**: 게임 옵션 설정, 시작·중단·다시하기, 참가자 내보내기. 방장이 나가면 자동 위임
- **재접속**: 새로고침하거나 잠깐 끊겨도 같은 자리로 복귀

### 게임 (6종)

| 게임 | 인원 | 설명 |
|---|---|---|
| 🀄 타일 러미 | 2~4 | 루미큐브 방식. 묶음/줄 만들기, 조커, 첫 등록 30점, 바닥 재배치 |
| 🧠 기억력 카드 | 1~6 | 같은 그림 짝 찾기 (8~24쌍) |
| 🔔 과일 종치기 | 2~6 | 할리갈리 방식. 같은 과일 5개가 보이면 종 치기 (스페이스바) |
| 🃏 원카드 | 2~6 | 공격(2·A·♠A·조커), J·Q·K·7 특수 카드, 원카드 외치기, 20장 파산 |
| ♠️ 텍사스 홀덤 | 2~8 | 블라인드, 레이즈, 올인, 사이드팟, 쇼다운 패 판정 |
| 🎴 훌라 | 2~5 | 세트·런·7 등록, 붙이기, 땡큐, 훌라(2배) |

모든 게임 판정은 서버에서 합니다. 다른 사람의 패는 서버가 보내지 않으므로 화면 조작으로 볼 수 없습니다.

## 로컬 실행

필요: **Node.js 22.13 이상** (내장 SQLite 사용, 24 권장)

```bash
npm install
npm run dev
```

- 웹: http://localhost:5173 (개발 서버, 서버로 자동 프록시)
- API/소켓 서버: http://localhost:3000

### 배포 방식으로 한 포트에서 실행

```bash
npm run build     # client/dist 생성
npm start         # http://localhost:3000 에서 웹+서버 같이 제공
```

### 같은 와이파이의 휴대폰으로 테스트

`npm start` 시 콘솔에 `http://192.168.x.x:3000` 주소가 표시됩니다. 휴대폰 브라우저로 접속하면 됩니다.
(개발 모드에서는 `http://192.168.x.x:5173`)

> ⚠️ **음성통화는 HTTPS 또는 localhost 에서만 동작합니다** (브라우저 마이크 보안 정책).
> LAN 주소(http://192.168…)로 접속한 휴대폰에서는 채팅·게임은 되지만 마이크가 막힙니다.
> 실제 배포 시 HTTPS 를 적용하면 해결됩니다.

## 테스트

```bash
npm test                                   # 게임 규칙 단위 테스트
node server/test/smoke.e2e.mjs http://localhost:3000   # 실행 중인 서버에 대한 종단 간 점검
```

## 안드로이드 앱

`client/android` 에 Capacitor 프로젝트가 생성되어 있습니다. 앱은 웹 화면을 내장하고, 게임 서버에 접속합니다.

1. `client/.env` 파일을 만들고 앱이 접속할 서버 주소를 지정합니다 (`client/.env.example` 참고)
   ```
   VITE_SERVER_URL=http://192.168.0.10:3000     # 로컬 테스트: PC의 LAN 주소
   ```
2. 웹 빌드 후 안드로이드 프로젝트에 복사
   ```bash
   cd client
   npm run android:sync
   ```
3. Android Studio 로 열어 실행/APK 빌드
   ```bash
   npm run android:open
   ```

- 마이크 권한(RECORD_AUDIO)은 매니페스트에 추가되어 있습니다.
- 앱 안의 초대 링크는 `VITE_PUBLIC_URL`(없으면 `VITE_SERVER_URL`) 주소로 만들어져, 받은 사람은 브라우저로 바로 들어올 수 있습니다.
- 로컬 http 서버 접속을 위해 cleartext 를 허용해 두었습니다. 배포 서버가 HTTPS 면 `capacitor.config.json` 의 `cleartext` 를 지워도 됩니다.

## 운영 서버 (https://board.begentgroup.com)

- 서버: `ssh guest` → `/opt/boardgame` 에서 Docker 컨테이너 `boardgame` 로 실행 (`127.0.0.1:8096`)
- nginx: `/etc/nginx/sites-available/board.begentgroup.com` (HTTPS + 웹소켓 프록시)
- 인증서: Let's Encrypt (certbot webroot, 자동 갱신)
- 비밀키: `/opt/boardgame/.env` 의 `JWT_SECRET` (서버에서 생성, 저장소에 없음)
- DB: Docker 볼륨 `boardgame_boardgame-data`

코드 수정 후 다시 배포 (Git Bash):

```bash
tar czf /tmp/bg.tgz --exclude=node_modules --exclude=client/dist --exclude=client/android --exclude=server/data --exclude=.env .
scp /tmp/bg.tgz guest:/tmp/bg.tgz
ssh guest 'cd /opt/boardgame && tar xzf /tmp/bg.tgz && rm /tmp/bg.tgz && docker compose up -d --build'
```

로그 보기: `ssh guest 'docker logs -f boardgame'`

> 재배포하면 서버가 재시작되어 진행 중인 방은 사라집니다 (회원·전적은 유지).

## 배포 시 설정 (환경변수)

| 변수 | 설명 |
|---|---|
| `PORT` | 서버 포트 (기본 3000) |
| `JWT_SECRET` | **반드시 설정.** 로그인 토큰 서명 키 |
| `DATA_DIR` | SQLite DB 저장 폴더 (기본 `server/data`) |
| `CORS_ORIGIN` | API 허용 출처 (기본 `*`) |

배포 시 참고:
- 방·게임 상태는 서버 메모리에 있으므로 서버 재시작 시 진행 중인 방은 사라집니다 (회원 정보·전적은 DB에 남음). 서버는 1대로 운영하세요.
- 음성통화는 STUN 만 사용합니다. 회사망·모바일 데이터 등 일부 네트워크에서 연결이 안 되면 TURN 서버(coturn 등)를 `client/src/lib/useVoice.js` 의 `ICE_SERVERS` 에 추가하세요.
- 음성통화는 참가자끼리 직접 연결(메시)이라 한 방에 8명까지로 제한했습니다.

## 구조

```
server/src
  index.js        Express + Socket.IO 서버, REST API, 빌드된 웹 제공
  auth.js         회원가입/로그인 (bcrypt + JWT)
  db.js           SQLite (회원, 게임별 전적)
  rooms.js        방 관리, 채팅, 음성 시그널링, 게임 진행
  games/*.js      게임 규칙 (setup / action / view)
client/src
  pages/          Home(게임 선택·방 만들기), Room(대기실·게임·채팅)
  games/*Board.jsx 게임별 화면
  lib/useVoice.js WebRTC 음성통화
client/android    안드로이드 앱 (Capacitor)
```

### 새 게임 추가하기

1. `server/src/games/새게임.js` 에 `{ id, name, emoji, description, rules, minPlayers, maxPlayers, defaultMaxPlayers, options, setup, action, view }` 작성
2. `server/src/games/index.js` 의 목록에 추가
3. `client/src/games/새게임Board.jsx` 작성 후 `GameView.jsx` 의 `BOARDS` 에 등록
