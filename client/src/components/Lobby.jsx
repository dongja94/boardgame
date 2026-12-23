import { Capacitor } from '@capacitor/core';
import { Share } from '@capacitor/share';
import { emitAck, inviteUrl } from '../lib/api.js';
import { toast } from './Toast.jsx';

export async function shareInvite(room) {
  const url = inviteUrl(room.id);
  if (Capacitor.isNativePlatform()) {
    try {
      await Share.share({ title: room.name, text: `${room.gameName} 같이 해요!`, url, dialogTitle: '초대 링크 보내기' });
      return;
    } catch {
      /* 취소 */
      return;
    }
  }
  if (navigator.share && /Android|iPhone|iPad/i.test(navigator.userAgent)) {
    try {
      await navigator.share({ title: room.name, text: `${room.gameName} 같이 해요!`, url });
      return;
    } catch {
      /* 취소 시 복사로 대체 */
    }
  }
  try {
    await navigator.clipboard.writeText(url);
    toast('초대 링크를 복사했습니다', 'success');
  } catch {
    prompt('아래 링크를 복사해서 보내세요', url);
  }
}

export default function Lobby({ room, game, meId, socket }) {
  const isHost = room.hostId === meId;
  const n = room.players.length;
  const canStart = n >= room.minPlayers && n <= room.gameMaxPlayers;
  const counts = [];
  for (let i = Math.max(room.minPlayers, 1); i <= room.gameMaxPlayers; i++) counts.push(i);

  async function call(ev, payload) {
    try {
      await emitAck(socket, ev, payload);
    } catch (e) {
      toast(e.message, 'error');
    }
  }

  return (
    <div className="lobby">
      <div className="lobby-card">
        <div className="lobby-game">
          <span className="lobby-emoji">{room.gameEmoji}</span>
          <div>
            <h2>{room.name}</h2>
            <div className="muted">
              {room.gameName} · {n}/{room.maxPlayers}명
            </div>
          </div>
        </div>

        <div className="invite-box">
          <div className="muted small">이 링크를 친구에게 보내면 바로 들어올 수 있어요</div>
          <div className="invite-row">
            <code>{inviteUrl(room.id)}</code>
            <button className="btn primary sm" onClick={() => shareInvite(room)}>
              링크 보내기
            </button>
          </div>
          <div className="muted small">
            방 코드: <b className="room-code">{room.id}</b>
          </div>
        </div>

        <div className="seats">
          {Array.from({ length: room.maxPlayers }, (_, i) => {
            const p = room.players[i];
            return (
              <div key={i} className={`seat ${p ? 'filled' : ''} ${p && !p.connected ? 'offline' : ''}`}>
                {p ? (
                  <>
                    <span className="seat-avatar">{p.name.slice(0, 1)}</span>
                    <span className="seat-name">
                      {room.hostId === p.id && '👑 '}
                      {p.name}
                    </span>
                  </>
                ) : (
                  <span className="muted">빈 자리</span>
                )}
              </div>
            );
          })}
        </div>

        {isHost ? (
          <div className="host-settings">
            <h4>방 설정</h4>
            <div className="settings-grid">
              <label>
                최대 인원
                <select value={room.maxPlayers} onChange={(e) => call('room:settings', { maxPlayers: Number(e.target.value) })}>
                  {counts.map((c) => (
                    <option key={c} value={c} disabled={c < n}>
                      {c}명
                    </option>
                  ))}
                </select>
              </label>
              {game?.options.map((o) => (
                <label key={o.key}>
                  {o.label}
                  <select
                    value={String(room.options[o.key])}
                    onChange={(e) => {
                      const c = o.choices.find((x) => String(x.value) === e.target.value);
                      call('room:settings', { options: { [o.key]: c.value } });
                    }}
                  >
                    {o.choices.map((c) => (
                      <option key={String(c.value)} value={String(c.value)}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
            </div>
            <button className="btn primary lg" disabled={!canStart} onClick={() => call('room:start')}>
              🎲 게임 시작
            </button>
            {!canStart && <div className="muted small center">최소 {room.minPlayers}명이 모여야 시작할 수 있어요</div>}
          </div>
        ) : (
          <div className="waiting">
            {game?.options.length > 0 && (
              <div className="muted small">
                {game.options
                  .map((o) => `${o.label}: ${o.choices.find((c) => String(c.value) === String(room.options[o.key]))?.label}`)
                  .join(' · ')}
              </div>
            )}
            <div className="pulse">방장이 게임을 시작하기를 기다리는 중…</div>
          </div>
        )}
      </div>
    </div>
  );
}
