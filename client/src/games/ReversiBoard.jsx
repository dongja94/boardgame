import { Opponents, TurnBanner, cx } from './common.jsx';
import './reversi.css';

export default function ReversiBoard({ view, meId, act }) {
  const n = view.size;
  const myTurn = !view.over && view.mySeat !== null && view.currentPlayerId === meId;
  const isPlayer = view.mySeat !== null && view.mySeat !== undefined;
  const legal = new Set(view.legalMoves || []);
  const last = view.lastMove;
  const flipped = new Set(last?.flipped || []);

  const resign = () => {
    if (confirm('정말 기권할까요? 상대가 승리합니다.')) act({ type: 'resign' });
  };

  return (
    <div className="board reversi-board">
      <Opponents
        players={view.players}
        currentPlayerId={view.currentPlayerId}
        meId={meId}
        render={(p) => (
          <div className="reversi-score">
            <span className={cx('reversi-mini', p.color)} />
            <b>{p.count}</b>
          </div>
        )}
      />
      <TurnBanner view={view} meId={meId} extra={myTurn ? `둘 수 있는 곳 ${legal.size}곳` : null} />
      <div className="reversi-wrap">
        <div className="reversi-grid">
          {view.board.map((v, i) => {
            const canPlace = myTurn && legal.has(i);
            return (
              <button
                key={i}
                className={cx('reversi-cell', canPlace && 'open', last?.index === i && 'last')}
                disabled={!canPlace}
                onClick={() => act({ type: 'place', r: Math.floor(i / n), c: i % n })}
                aria-label={`${'ABCDEFGH'[i % n]}${Math.floor(i / n) + 1}`}
              >
                {v !== null && (
                  <span
                    key={flipped.has(i) ? `f${last.n}` : 's'}
                    className={cx('reversi-disc', view.players[v].color, flipped.has(i) && 'flip', last?.index === i && 'placed')}
                  />
                )}
                {v === null && canPlace && <span className={cx('reversi-hint', view.myColor)} />}
              </button>
            );
          })}
        </div>
      </div>
      {isPlayer && !view.over && (
        <div className="reversi-actions">
          <button className="btn ghost xs" onClick={resign}>
            🏳️ 기권
          </button>
        </div>
      )}
    </div>
  );
}
