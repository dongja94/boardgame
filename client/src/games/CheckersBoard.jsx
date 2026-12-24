import { useEffect, useState } from 'react';
import { Opponents, TurnBanner, cx } from './common.jsx';
import './checkers.css';

const COLOR_LABEL = { black: '흑', white: '백' };

export default function CheckersBoard({ view, meId, act }) {
  const N = view.size;
  const myTurn = !view.over && view.mySeat !== null && view.currentPlayerId === meId;
  const isPlayer = view.mySeat !== null && view.mySeat !== undefined;
  const flip = view.myColor === 'white'; // 내 말이 아래쪽에 보이도록
  const moves = view.legalMoves || [];
  const [picked, setPicked] = useState(null);
  const selected = view.chain !== null && view.chain !== undefined ? view.chain : picked;
  const movable = new Set(moves.map((m) => m.from));
  const targets = new Map(moves.filter((m) => m.from === selected).map((m) => [m.to, m]));
  const path = new Set(view.lastMove?.path || []);
  const lastTo = view.lastMove?.path?.[view.lastMove.path.length - 1];
  const captured = new Set(view.lastMove?.captured || []);

  useEffect(() => {
    setPicked(null);
  }, [view.turnCount, view.chain, myTurn]);

  // 움직일 수 있는 말이 하나뿐이면 자동 선택
  useEffect(() => {
    if (myTurn && movable.size === 1 && picked === null) setPicked([...movable][0]);
  }, [myTurn, movable.size, picked]);

  const tap = async (i) => {
    if (!myTurn) return;
    if (targets.has(i)) {
      const ok = await act({ type: 'move', from: selected, to: i });
      if (ok) setPicked(null);
      return;
    }
    if (movable.has(i) && (view.chain === null || view.chain === undefined)) setPicked(i === picked ? null : i);
  };

  const resign = () => {
    if (confirm('정말 기권할까요? 상대가 승리합니다.')) act({ type: 'resign' });
  };

  let extra = null;
  if (myTurn) {
    if (view.chain !== null && view.chain !== undefined) extra = '연속 점프! 같은 말로 계속 잡으세요';
    else if (view.mustCapture) extra = '잡을 수 있는 말이 있습니다 (잡기 강제)';
    else extra = selected === null ? '움직일 말을 고르세요' : '갈 곳을 고르세요';
  }

  return (
    <div className="board checkers-board">
      <Opponents
        players={view.players}
        currentPlayerId={view.currentPlayerId}
        meId={meId}
        render={(p) => (
          <div className="checkers-info">
            <span className={cx('checkers-mini', p.color)} />
            {COLOR_LABEL[p.color]} · 말 {p.pieces}개
          </div>
        )}
      />
      <TurnBanner view={view} meId={meId} extra={extra} />
      <div className="checkers-wrap">
        <div className="checkers-grid">
          {Array.from({ length: N * N }, (_, d) => {
            const i = flip ? N * N - 1 - d : d;
            const r = Math.floor(i / N);
            const c = i % N;
            const dark = (r + c) % 2 === 1;
            const p = view.board[i];
            const isTarget = targets.has(i);
            const canPick = myTurn && movable.has(i);
            return (
              <button
                key={i}
                className={cx(
                  'checkers-cell',
                  dark ? 'dark' : 'light',
                  path.has(i) && 'trail',
                  i === selected && 'selected',
                  isTarget && 'target',
                  canPick && 'movable',
                )}
                disabled={!dark || (!isTarget && !canPick)}
                onClick={() => tap(i)}
                aria-label={`${'ABCDEFGH'[c]}${N - r}`}
              >
                {p && (
                  <span className={cx('checkers-piece', view.players[p.s].color, p.k && 'king', i === lastTo && 'last')}>
                    {p.k && '👑'}
                  </span>
                )}
                {!p && captured.has(i) && <span className="checkers-captured">✕</span>}
                {isTarget && <span className={cx('checkers-dot', targets.get(i).capture !== null && 'jump')} />}
              </button>
            );
          })}
        </div>
      </div>
      {isPlayer && !view.over && (
        <div className="checkers-actions">
          <button className="btn ghost xs" onClick={resign}>
            🏳️ 기권
          </button>
        </div>
      )}
    </div>
  );
}
