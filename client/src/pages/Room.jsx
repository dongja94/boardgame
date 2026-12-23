import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { api, emitAck } from '../lib/api.js';
import { useAuth, useGames, useSocket } from '../lib/context.jsx';
import { useVoice } from '../lib/useVoice.js';
import { toast } from '../components/Toast.jsx';
import AuthModal from '../components/AuthModal.jsx';
import RulesModal from '../components/RulesModal.jsx';
import Lobby, { shareInvite } from '../components/Lobby.jsx';
import { ChatPanel, PlayerList, VoicePanel } from '../components/SidePanel.jsx';
import GameView from '../games/GameView.jsx';

export default function Room() {
  const roomId = useParams().roomId.toUpperCase();
  const { identified } = useAuth();
  const [summary, setSummary] = useState(undefined);

  useEffect(() => {
    api(`/api/rooms/${roomId}`)
      .then(setSummary)
      .catch(() => setSummary(null));
  }, [roomId]);

  if (summary === null) {
    return (
      <div className="center-screen">
        <div className="card narrow">
          <h2>😢 방을 찾을 수 없어요</h2>
          <p className="muted">방이 없어졌거나 링크가 잘못되었습니다.</p>
          <a className="btn primary" href="/">
            처음으로
          </a>
        </div>
      </div>
    );
  }
  if (!identified) return <JoinForm summary={summary} />;
  return <RoomInner roomId={roomId} />;
}

function JoinForm({ summary }) {
  const { setGuestName, guestName } = useAuth();
  const [name, setName] = useState(guestName);
  const [showAuth, setShowAuth] = useState(false);
  return (
    <div className="center-screen">
      <div className="card narrow">
        {summary ? (
          <>
            <div className="join-emoji">{summary.gameEmoji}</div>
            <h2>{summary.name}</h2>
            <p className="muted">
              {summary.gameName} · {summary.playerCount}/{summary.maxPlayers}명 {summary.status === 'playing' && '· 게임 중 (관전으로 입장)'}
            </p>
          </>
        ) : (
          <p className="muted">방 정보를 불러오는 중…</p>
        )}
        <form
          className="form"
          onSubmit={(e) => {
            e.preventDefault();
            if (name.trim()) setGuestName(name);
          }}
        >
          <label>
            게임에서 사용할 이름
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={16} autoFocus placeholder="예: 영희" />
          </label>
          <button className="btn primary" disabled={!name.trim()}>
            게스트로 참여하기
          </button>
        </form>
        <div className="divider">또는</div>
        <button className="btn ghost" onClick={() => setShowAuth(true)}>
          로그인 / 회원가입 후 참여
        </button>
      </div>
      {showAuth && <AuthModal onClose={() => setShowAuth(false)} />}
    </div>
  );
}

function RoomInner({ roomId }) {
  const navigate = useNavigate();
  const { socket, connected } = useSocket();
  const { games } = useGames();
  const voice = useVoice(socket);
  const [room, setRoom] = useState(null);
  const [view, setView] = useState(null);
  const [chat, setChat] = useState([]);
  const [meId, setMeId] = useState(null);
  const [joinError, setJoinError] = useState('');
  const [panel, setPanel] = useState(false);
  const [unread, setUnread] = useState(0);
  const [rules, setRules] = useState(false);
  const panelRef = useRef(panel);
  panelRef.current = panel;

  useEffect(() => {
    if (!socket) return;
    const join = () =>
      emitAck(socket, 'room:join', { roomId })
        .then((r) => {
          setRoom(r.room);
          setChat(r.chat);
          setMeId(r.me.id);
          setJoinError('');
        })
        .catch((e) => setJoinError(e.message));
    const onUpdate = (r) => setRoom(r);
    const onState = (v) => setView(v);
    const onChat = (m) => {
      setChat((c) => [...c.slice(-199), m]);
      if (!m.system && !panelRef.current) setUnread((u) => u + 1);
    };
    const onKicked = ({ reason }) => {
      if (reason === 'kicked') toast('방장이 방에서 내보냈습니다', 'error');
      navigate('/');
    };
    socket.on('connect', join);
    socket.on('room:update', onUpdate);
    socket.on('game:state', onState);
    socket.on('chat:message', onChat);
    socket.on('room:kicked', onKicked);
    if (socket.connected) join();
    return () => {
      socket.off('connect', join);
      socket.off('room:update', onUpdate);
      socket.off('game:state', onState);
      socket.off('chat:message', onChat);
      socket.off('room:kicked', onKicked);
      if (socket.connected) socket.emit('room:detach');
    };
  }, [socket, roomId, navigate]);

  const act = useCallback(
    (action) =>
      emitAck(socket, 'game:action', action).then(
        () => true,
        (e) => {
          toast(e.message, 'error');
          return false;
        }
      ),
    [socket]
  );

  const leave = async () => {
    if (room?.status === 'playing' && view && !view.over && room.players.some((p) => p.id === meId)) {
      if (!confirm('게임 중에 나가면 게임이 중단됩니다. 나갈까요?')) return;
    }
    voice.leave();
    try {
      await emitAck(socket, 'room:leave');
    } catch {
      /* 무시 */
    }
    navigate('/');
  };

  const game = games?.find((g) => g.id === room?.gameId);

  if (joinError) {
    return (
      <div className="center-screen">
        <div className="card narrow">
          <h2>입장할 수 없어요</h2>
          <p className="muted">{joinError}</p>
          <a className="btn primary" href="/">
            처음으로
          </a>
        </div>
      </div>
    );
  }
  if (!room) {
    return <div className="center-screen muted">{connected ? '방에 들어가는 중…' : '서버에 연결하는 중…'}</div>;
  }

  return (
    <div className="room-page">
      <header className="room-header">
        <button className="btn ghost sm" onClick={leave}>
          ←<span className="btn-label"> 나가기</span>
        </button>
        <div className="room-title">
          <span className="room-title-main">
            {room.gameEmoji} {room.name}
          </span>
          <span className="muted small">
            {room.gameName} · 코드 {room.id}
            {!connected && <span className="tag warn">재연결 중</span>}
          </span>
        </div>
        <div className="room-header-actions">
          <button className="btn ghost sm" onClick={() => setRules(true)}>
            📖<span className="btn-label"> 규칙</span>
          </button>
          <button className="btn ghost sm" onClick={() => shareInvite(room)}>
            🔗<span className="btn-label"> 초대</span>
          </button>
          <button
            className="btn ghost sm mobile-only"
            onClick={() => {
              setPanel(true);
              setUnread(0);
            }}
          >
            💬{unread > 0 && <span className="badge">{unread}</span>}
            {voice.joined && '🎙️'}
          </button>
        </div>
      </header>
      <div className="room-body">
        <main className="room-main">
          {room.status === 'playing' && view ? (
            <GameView room={room} view={view} meId={meId} act={act} socket={socket} />
          ) : (
            <Lobby room={room} game={game} meId={meId} socket={socket} />
          )}
        </main>
        {panel && <div className="side-backdrop mobile-only" onClick={() => setPanel(false)} />}
        <aside className={`room-side ${panel ? 'open' : ''}`}>
          <button className="btn ghost sm mobile-only close-side" onClick={() => setPanel(false)}>
            닫기 ✕
          </button>
          <VoicePanel room={room} voice={voice} socket={socket} />
          <PlayerList room={room} meId={meId} socket={socket} />
          <ChatPanel chat={chat} socket={socket} meId={meId} />
        </aside>
      </div>
      {rules && <RulesModal game={game} onClose={() => setRules(false)} />}
    </div>
  );
}
