import { useEffect, useRef, useState } from 'react';
import { emitAck } from '../lib/api.js';
import { toast } from './Toast.jsx';

function RemoteAudio({ stream }) {
  const ref = useRef(null);
  useEffect(() => {
    if (ref.current && ref.current.srcObject !== stream) {
      ref.current.srcObject = stream;
      ref.current.play?.().catch(() => {});
    }
  }, [stream]);
  return <audio ref={ref} autoPlay playsInline />;
}

export function VoicePanel({ room, voice, socket }) {
  const [busy, setBusy] = useState(false);
  const inCall = room.voice || [];

  async function toggle() {
    if (voice.joined) return voice.leave();
    setBusy(true);
    try {
      await voice.join();
      toast('음성 통화에 참여했습니다', 'success');
    } catch (e) {
      toast(e.name === 'NotAllowedError' ? '마이크 권한이 거부되었습니다' : e.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="panel voice-panel">
      <div className="panel-head">
        <h4>🎙️ 음성 통화</h4>
        <span className="muted small">{inCall.length}명 참여 중</span>
      </div>
      <div className="voice-list">
        {inCall.length === 0 && <span className="muted small">아직 아무도 없어요</span>}
        {inCall.map((v) => {
          const isMe = v.socketId === socket?.id;
          const talking = isMe ? voice.speaking.me && !voice.muted : voice.speaking[v.socketId];
          return (
            <span key={v.socketId} className={`voice-chip ${talking ? 'talking' : ''}`}>
              {v.muted ? '🔇' : '🎤'} {v.name}
              {isMe && ' (나)'}
            </span>
          );
        })}
      </div>
      <div className="voice-actions">
        <button className={`btn sm ${voice.joined ? 'danger' : 'primary'}`} onClick={toggle} disabled={busy}>
          {voice.joined ? '통화 나가기' : busy ? '연결 중…' : '통화 참여'}
        </button>
        {voice.joined && (
          <button className="btn sm ghost" onClick={voice.toggleMute}>
            {voice.muted ? '🔇 음소거 해제' : '🎤 음소거'}
          </button>
        )}
      </div>
      {Object.entries(voice.streams).map(([id, s]) => (
        <RemoteAudio key={id} stream={s} />
      ))}
    </section>
  );
}

export function PlayerList({ room, meId, socket }) {
  const isHost = room.hostId === meId;
  async function kick(p) {
    if (!confirm(`${p.name}님을 내보낼까요?`)) return;
    try {
      await emitAck(socket, 'room:kick', { playerId: p.id });
    } catch (e) {
      toast(e.message, 'error');
    }
  }
  return (
    <section className="panel">
      <div className="panel-head">
        <h4>👥 참가자</h4>
        <span className="muted small">
          {room.players.length}/{room.maxPlayers}
        </span>
      </div>
      <ul className="player-list">
        {room.players.map((p) => (
          <li key={p.id} className={p.connected ? '' : 'offline'}>
            <span>
              {room.hostId === p.id && '👑 '}
              {p.name}
              {p.id === meId && <span className="muted"> (나)</span>}
              {p.isGuest && <span className="tag">게스트</span>}
              {p.away && <span className="tag">💤 자리 비움</span>}
              {!p.connected && <span className="tag warn">연결 끊김</span>}
            </span>
            {isHost && p.id !== meId && room.status === 'lobby' && (
              <button className="icon-btn" title="내보내기" onClick={() => kick(p)}>
                ✕
              </button>
            )}
          </li>
        ))}
        {room.spectators.map((p) => (
          <li key={p.id} className="spectator">
            👀 {p.name} <span className="tag">관전</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function ChatPanel({ chat, socket, meId }) {
  const [text, setText] = useState('');
  const listRef = useRef(null);
  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [chat]);

  async function send(e) {
    e.preventDefault();
    const t = text.trim();
    if (!t) return;
    setText('');
    try {
      await emitAck(socket, 'chat:send', { text: t });
    } catch (err) {
      toast(err.message, 'error');
      setText(t);
    }
  }

  return (
    <section className="panel chat-panel">
      <div className="panel-head">
        <h4>💬 채팅</h4>
      </div>
      <div className="chat-list" ref={listRef}>
        {chat.map((m) =>
          m.system ? (
            <div key={m.id} className="chat-system">
              {m.text}
            </div>
          ) : (
            <div key={m.id} className={`chat-msg ${m.playerId === meId ? 'mine' : ''}`}>
              <span className="chat-name">{m.name}</span>
              <span className="chat-text">{m.text}</span>
            </div>
          )
        )}
      </div>
      <form className="chat-form" onSubmit={send}>
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder="메시지 입력…" maxLength={300} />
        <button className="btn primary sm">전송</button>
      </form>
    </section>
  );
}
