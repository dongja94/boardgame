import { Opponents, TurnBanner, cx } from './common.jsx';
import './connect4.css';

const COLOR_LABEL = { red: '빨강 🔴', yellow: '노랑 🟡' };

export default function Connect4Board({ view, meId, act }) {
  const { rows, cols } = view;
  const myTurn = !view.over && view.mySeat !== null && view.currentPlayerId === meId;
  const isPlayer = view.mySeat !== null && view.mySeat !== undefined;
  const winSet = new Set(view.winLine || []);
  const last = view.lastMove;

  const resign = () => {
    if (confirm('정말 기권할까요? 상대가 승리합니다.')) act({ type: 'resign' });
  };

  return (
    <div className="board connect4-board">
      <Opponents
        players={view.players}
        currentPlayerId={view.currentPlayerId}
        meId={meId}
        render={(p) => <div className="opp-info">{COLOR_LABEL[p.color]}</div>}
      />
      <TurnBanner view={view} meId={meId} extra={myTurn ? '원판을 넣을 열을 누르세요' : null} />
      <div className="connect4-wrap">
        <div className={cx('connect4-frame', myTurn && 'active', myTurn && `me-${view.myColor}`)}>
          {Array.from({ length: cols }, (_, c) => {
            const disabled = !myTurn || view.fullCols[c];
            return (
              <button
                key={c}
                className={cx('connect4-col', !disabled && 'open', last?.c === c && 'last-col')}
                disabled={disabled}
                onClick={() => act({ type: 'drop', col: c })}
                aria-label={`${c + 1}열`}
              >
                <span className="connect4-arrow">▼</span>
                {Array.from({ length: rows }, (_, r) => {
                  const i = r * cols + c;
                  const v = view.board[i];
                  const isLast = last?.index === i;
                  return (
                    <span key={r} className="connect4-hole">
                      {v !== null && (
                        <span
                          key={isLast ? `n${last.n}` : 'd'}
                          className={cx('connect4-disc', view.players[v].color, isLast && 'last', winSet.has(i) && 'win')}
                          style={isLast ? { '--r': r } : undefined}
                        />
                      )}
                    </span>
                  );
                })}
              </button>
            );
          })}
        </div>
      </div>
      {isPlayer && !view.over && (
        <div className="connect4-actions">
          <button className="btn ghost xs" onClick={resign}>
            🏳️ 기권
          </button>
        </div>
      )}
    </div>
  );
}
