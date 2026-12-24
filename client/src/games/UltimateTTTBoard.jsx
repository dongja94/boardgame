import { Opponents, TurnBanner, cx } from './common.jsx';
import './ultimatettt.css';

const MARK_CLASS = { X: 'x', O: 'o' };

export default function UltimateTTTBoard({ view, meId, act }) {
  const markOf = (pid) => view.players.find((p) => p.id === pid)?.mark;
  const isPlayer = view.players.some((p) => p.id === meId);
  const myTurn = !view.over && view.currentPlayerId === meId;
  const allowed = new Set(view.allowed);
  const lm = view.lastMove;

  const resign = () => {
    if (confirm('기권할까요? 상대가 승리합니다.')) act({ type: 'resign' });
  };

  return (
    <div className="board ultimatettt-board">
      <Opponents
        players={view.players}
        currentPlayerId={view.currentPlayerId}
        meId={meId}
        render={(p) => (
          <div className="opp-info">
            <span className={cx('uttt-mark', MARK_CLASS[p.mark])}>{p.mark === 'X' ? '✕' : '◯'}</span> 차지 {p.boardsWon}판
          </div>
        )}
      />
      <TurnBanner
        view={view}
        meId={meId}
        extra={view.over ? null : view.free ? '아무 판에나 둘 수 있어요' : `${view.allowed[0] + 1}번 판에 두어야 해요`}
      />
      <div className="uttt-big">
        {Array.from({ length: 9 }, (_, b) => {
          const res = view.small[b];
          const playable = !view.over && allowed.has(b);
          return (
            <div
              key={b}
              className={cx('uttt-small', playable && 'playable', playable && myTurn && 'mine', res && 'done')}
            >
              {Array.from({ length: 9 }, (_, c) => {
                const v = view.cells[b * 9 + c];
                const m = v ? markOf(v) : null;
                const last = lm && lm.board === b && lm.cell === c;
                const can = myTurn && playable && !v;
                return (
                  <button
                    key={c}
                    className={cx('uttt-cell', m && MARK_CLASS[m], last && 'last', can && 'can')}
                    disabled={!can}
                    onClick={() => act({ type: 'place', board: b, cell: c })}
                    aria-label={`${b + 1}번 판 ${c + 1}번 칸`}
                  >
                    {m === 'X' ? '✕' : m === 'O' ? '◯' : ''}
                  </button>
                );
              })}
              {res && (
                <div className={cx('uttt-owner', res === 'draw' ? 'draw' : MARK_CLASS[markOf(res)])}>
                  {res === 'draw' ? '무' : markOf(res) === 'X' ? '✕' : '◯'}
                </div>
              )}
            </div>
          );
        })}
      </div>
      <div className="uttt-foot">
        <span className="muted small">
          {lm ? `마지막 수: ${view.players.find((p) => p.id === lm.pid)?.name} · ${lm.board + 1}번 판 ${lm.cell + 1}번 칸` : '첫 수는 아무 곳에나 둘 수 있어요'}
        </span>
        {isPlayer && !view.over && (
          <button className="btn ghost xs" onClick={resign}>
            🏳️ 기권
          </button>
        )}
      </div>
    </div>
  );
}
