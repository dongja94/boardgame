import { useEffect, useState } from 'react';
import { Opponents, TurnBanner, cx } from './common.jsx';
import './gomoku.css';

const COLOR_LABEL = { black: '흑 ⚫', white: '백 ⚪' };
const STARS = new Set([3 * 15 + 3, 3 * 15 + 11, 7 * 15 + 7, 11 * 15 + 3, 11 * 15 + 11]);

export default function GomokuBoard({ view, meId, act }) {
  const size = view.size;
  const [pending, setPending] = useState(null);
  const myTurn = !view.over && view.mySeat !== null && view.currentPlayerId === meId;
  const isPlayer = view.mySeat !== null && view.mySeat !== undefined;
  const winSet = new Set(view.winLine || []);
  const last = view.lastMove?.index;

  useEffect(() => {
    setPending(null);
  }, [view.moveCount, myTurn]);

  const tap = async (i) => {
    if (!myTurn || view.board[i] !== null) return;
    if (pending !== i) {
      setPending(i);
      return;
    }
    const ok = await act({ type: 'place', r: Math.floor(i / size), c: i % size });
    if (ok) setPending(null);
  };

  const resign = () => {
    if (confirm('정말 기권할까요? 상대가 승리합니다.')) act({ type: 'resign' });
  };

  return (
    <div className="board gomoku-board">
      <Opponents
        players={view.players}
        currentPlayerId={view.currentPlayerId}
        meId={meId}
        render={(p) => <div className="opp-info">{COLOR_LABEL[p.color]}</div>}
      />
      <TurnBanner
        view={view}
        meId={meId}
        extra={
          view.rule === 'free' ? '자유룰' : '정확히 5목'
        }
      />
      <div className="gomoku-wrap">
        <div className="gomoku-grid" style={{ gridTemplateColumns: `repeat(${size}, 1fr)` }}>
          {view.board.map((v, i) => {
            const r = Math.floor(i / size);
            const c = i % size;
            const color = v !== null ? view.players[v].color : null;
            return (
              <button
                key={i}
                className={cx(
                  'gomoku-cell',
                  r === 0 && 'top',
                  r === size - 1 && 'bottom',
                  c === 0 && 'left',
                  c === size - 1 && 'right',
                  myTurn && v === null && 'open',
                )}
                onClick={() => tap(i)}
                aria-label={`${r + 1}행 ${c + 1}열`}
              >
                {STARS.has(i) && v === null && <span className="gomoku-star" />}
                {color && (
                  <span className={cx('gomoku-stone', color, i === last && 'last', winSet.has(i) && 'win')} />
                )}
                {pending === i && v === null && <span className={cx('gomoku-stone', 'ghost', view.myColor)} />}
              </button>
            );
          })}
        </div>
      </div>
      <div className="gomoku-actions">
        {myTurn && (
          <span className="gomoku-hint">
            {pending === null ? '놓을 자리를 누르세요' : '같은 자리를 한 번 더 누르면 착수'}
          </span>
        )}
        {myTurn && pending !== null && (
          <button
            className="btn primary sm"
            onClick={() => act({ type: 'place', r: Math.floor(pending / size), c: pending % size })}
          >
            여기에 두기
          </button>
        )}
        {isPlayer && !view.over && (
          <button className="btn ghost xs" onClick={resign}>
            🏳️ 기권
          </button>
        )}
      </div>
    </div>
  );
}
