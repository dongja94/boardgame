import { useEffect, useState } from 'react';
import { Opponents, TurnBanner, cx } from './common.jsx';
import './stacktoe.css';

const SIZE_LABEL = { 1: '소', 2: '중', 3: '대' };

function Egg({ size, color, small }) {
  return <span className={cx('stoe-egg', `s${size}`, `c${color}`, small && 'mini')} />;
}

export default function StackToeBoard({ view, meId, act }) {
  const [sel, setSel] = useState(null); // { kind:'hand', size } | { kind:'cell', from }
  const colorOf = (pid) => view.players.findIndex((p) => p.id === pid);
  const me = view.players.find((p) => p.id === meId);
  const opp = me ? view.players.find((p) => p.id !== meId) : view.players[1];
  const bottom = me || view.players[0];
  const myTurn = !view.over && view.currentPlayerId === meId;
  const lm = view.lastMove;

  useEffect(() => setSel(null), [view.moves, view.currentPlayerId]);

  const targets = new Set(
    !sel
      ? []
      : view.myMoves
          .filter((m) => (sel.kind === 'hand' ? m.type === 'place' && m.size === sel.size : m.type === 'move' && m.from === sel.from))
          .map((m) => m.to),
  );
  const movable = new Set(view.myMoves.filter((m) => m.type === 'move').map((m) => m.from));

  const tapCell = async (i) => {
    if (!myTurn) return;
    if (sel && targets.has(i)) {
      const a = sel.kind === 'hand' ? { type: 'place', size: sel.size, to: i } : { type: 'move', from: sel.from, to: i };
      setSel(null);
      await act(a);
      return;
    }
    if (movable.has(i)) setSel(sel?.kind === 'cell' && sel.from === i ? null : { kind: 'cell', from: i });
    else setSel(null);
  };

  const hand = (p, mine) => (
    <div className={cx('stoe-hand', mine && 'mine')}>
      <span className="stoe-hand-name">{mine ? '내 알' : `${p.name}님의 알`}</span>
      <div className="stoe-hand-eggs">
        {[3, 2, 1].map((size) => {
          const n = p.hand[size];
          const active = mine && sel?.kind === 'hand' && sel.size === size;
          const can = mine && myTurn && n > 0;
          return (
            <button
              key={size}
              className={cx('stoe-hand-slot', active && 'selected', can && 'can')}
              disabled={!can}
              onClick={() => setSel(active ? null : { kind: 'hand', size })}
              aria-label={`${SIZE_LABEL[size]} 알 ${n}개`}
            >
              <Egg size={size} color={colorOf(p.id)} />
              <span className="stoe-count">
                {SIZE_LABEL[size]} ×{n}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );

  const resign = () => {
    if (confirm('기권할까요? 상대가 승리합니다.')) act({ type: 'resign' });
  };

  return (
    <div className="board stacktoe-board">
      <Opponents
        players={view.players}
        currentPlayerId={view.currentPlayerId}
        meId={meId}
        render={(p) => (
          <div className="opp-info">
            <Egg size={2} color={colorOf(p.id)} small /> 손에 {p.hand[1] + p.hand[2] + p.hand[3]}개
          </div>
        )}
      />
      <TurnBanner
        view={view}
        meId={meId}
        extra={
          myTurn
            ? sel
              ? '놓을 칸을 고르세요'
              : '손의 알이나 판 위 내 알을 고르세요'
            : `${view.moves}/${view.maxMoves}수`
        }
      />
      {opp && hand(opp, false)}
      <div className="stoe-grid">
        {view.cells.map((stack, i) => {
          const t = stack[stack.length - 1];
          const under = stack.slice(0, -1);
          const isTarget = targets.has(i);
          const isSel = sel?.kind === 'cell' && sel.from === i;
          const isLastTo = lm && lm.to === i;
          const isLastFrom = lm && lm.type === 'move' && lm.from === i;
          return (
            <button
              key={i}
              className={cx(
                'stoe-cell',
                isTarget && 'target',
                isSel && 'selected',
                myTurn && !sel && movable.has(i) && 'movable',
                isLastTo && 'last',
                isLastFrom && 'last-from',
              )}
              disabled={!myTurn}
              onClick={() => tapCell(i)}
              aria-label={`${i + 1}번 칸`}
            >
              {t && <Egg size={t.size} color={colorOf(t.owner)} />}
              {under.length > 0 && (
                <span className="stoe-under">
                  {under.map((u, k) => (
                    <Egg key={k} size={u.size} color={colorOf(u.owner)} small />
                  ))}
                </span>
              )}
            </button>
          );
        })}
      </div>
      {bottom && hand(bottom, !!me)}
      <div className="stoe-foot">
        <span className="muted small">
          {lm
            ? `마지막 수: ${view.players.find((p) => p.id === lm.pid)?.name} · ${lm.type === 'move' ? `${lm.from + 1}→${lm.to + 1}번 칸 이동` : `${lm.to + 1}번 칸에 놓음`}`
            : '큰 알은 작은 알을 덮을 수 있어요'}
        </span>
        {me && !view.over && (
          <button className="btn ghost xs" onClick={resign}>
            🏳️ 기권
          </button>
        )}
      </div>
    </div>
  );
}
