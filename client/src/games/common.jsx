import { createContext, useContext, useEffect, useRef, useState } from 'react';

/** 자리 비움 중인 플레이어 id 집합 (GameView 가 방 정보로 채움) */
export const AwayContext = createContext(new Set());
export const useAway = () => useContext(AwayContext);

export const SUIT = { S: '♠', H: '♥', D: '♦', C: '♣' };
export const SUIT_NAME = { S: '스페이드', H: '하트', D: '다이아', C: '클로버' };
export const RANK = (r) => ({ 1: 'A', 11: 'J', 12: 'Q', 13: 'K' })[r] || String(r);
export const cx = (...a) => a.filter(Boolean).join(' ');

export function PlayingCard({ card, back, size = 'md', selected, playable, dim, onClick, highlight }) {
  const clickable = !!onClick;
  if (back || !card) {
    return <div className={cx('pcard', 'back', size, clickable && 'clickable')} onClick={onClick} />;
  }
  if (card.joker) {
    return (
      <div
        className={cx('pcard', 'joker', card.joker, size, selected && 'selected', playable && 'playable', dim && 'dim', highlight && 'highlight', clickable && 'clickable')}
        onClick={onClick}
      >
        <span className="jk-label">JOKER</span>
        <span className="jk-icon">🃏</span>
      </div>
    );
  }
  const red = card.suit === 'H' || card.suit === 'D';
  return (
    <div
      className={cx('pcard', red ? 'red' : 'black', size, selected && 'selected', playable && 'playable', dim && 'dim', highlight && 'highlight', clickable && 'clickable')}
      onClick={onClick}
    >
      <span className="corner">
        {RANK(card.rank)}
        <br />
        {SUIT[card.suit]}
      </span>
      <span className="center">{SUIT[card.suit]}</span>
    </div>
  );
}

/** 상대 플레이어 표시줄 */
export function Opponents({ players, currentPlayerId, meId, render }) {
  const away = useAway();
  return (
    <div className="opponents">
      {players.map((p) => (
        <div key={p.id} className={cx('opp', p.id === currentPlayerId && 'turn', p.id === meId && 'me', p.out && 'out', away.has(p.id) && 'away')}>
          <div className="opp-name">
            {away.has(p.id) && '💤 '}
            {p.id === currentPlayerId && '▶ '}
            {p.name}
            {p.id === meId && ' (나)'}
          </div>
          {render?.(p)}
        </div>
      ))}
    </div>
  );
}

export function TurnBanner({ view, meId, extra }) {
  if (view.over) return null;
  const cur = view.players.find((p) => p.id === view.currentPlayerId);
  const mine = view.currentPlayerId === meId;
  return (
    <div className={cx('turn-banner', mine && 'mine')}>
      {mine ? '🟢 내 차례입니다!' : cur ? `${cur.name}님의 차례` : ''}
      {extra && <span className="turn-extra"> · {extra}</span>}
    </div>
  );
}

export function GameLog({ log }) {
  const ref = useRef(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (ref.current) ref.current.scrollTop = ref.current.scrollHeight;
  }, [log, open]);
  if (!log?.length) return null;
  return (
    <div className={cx('game-log', open && 'open')}>
      <button className="game-log-toggle" onClick={() => setOpen(!open)}>
        📜 {log[log.length - 1]} <span className="muted">{open ? '▲' : '▼'}</span>
      </button>
      {open && (
        <div className="game-log-list" ref={ref}>
          {log.map((l, i) => (
            <div key={i}>{l}</div>
          ))}
        </div>
      )}
    </div>
  );
}
