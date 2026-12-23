import { Opponents, TurnBanner, cx } from './common.jsx';

export default function MemoryBoard({ view, meId, act }) {
  const n = view.cards.length;
  const cols = n <= 16 ? 4 : n <= 24 ? 6 : n <= 36 ? 6 : 8;
  const myTurn = view.currentPlayerId === meId && view.phase === 'play';
  const colorOf = (pid) => view.players.findIndex((p) => p.id === pid) % 6;

  return (
    <div className="board memory-board">
      <Opponents
        players={view.players}
        currentPlayerId={view.currentPlayerId}
        meId={meId}
        render={(p) => <div className={`score-chip c${colorOf(p.id)}`}>{p.score}점</div>}
      />
      <TurnBanner view={view} meId={meId} />
      <div className="memory-grid" style={{ gridTemplateColumns: `repeat(${cols}, 1fr)` }}>
        {view.cards.map((c, i) => (
          <button
            key={c.id}
            className={cx('mcard', c.symbol && 'up', c.matchedBy && `matched c${colorOf(c.matchedBy)}`)}
            disabled={!myTurn || !!c.symbol}
            onClick={() => act({ type: 'flip', index: i })}
          >
            <span>{c.symbol || '?'}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
