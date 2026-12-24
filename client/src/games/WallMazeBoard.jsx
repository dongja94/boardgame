import { useEffect, useRef, useState } from 'react';
import { Opponents, TurnBanner, cx } from './common.jsx';
import './wallmaze.css';

const N = 9;
const U = 100 / N; // 칸 하나의 % 크기
const SIDE = ['아래', '위', '왼쪽', '오른쪽'];
const GOAL_TEXT = (g) => (g.row === 0 ? '위쪽 끝' : g.row === 8 ? '아래쪽 끝' : g.col === 8 ? '오른쪽 끝' : '왼쪽 끝');
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

function wallStyle(w) {
  if (w.o === 'h') return { left: `${w.c * U}%`, top: `${(w.r + 1) * U}%`, width: `${2 * U}%` };
  return { left: `${(w.c + 1) * U}%`, top: `${w.r * U}%`, height: `${2 * U}%` };
}

export default function WallMazeBoard({ view, meId, act }) {
  const [mode, setMode] = useState('move');
  const [preview, setPreview] = useState(null); // {o,r,c}
  const boardRef = useRef(null);
  const me = view.players.find((p) => p.id === meId);
  const myTurn = !view.over && view.currentPlayerId === meId;
  const colorOf = (pid) => view.players.findIndex((p) => p.id === pid);
  const lm = view.lastMove;
  const legalWalls = new Set(view.myWalls);
  const canWall = myTurn && view.myWalls.length > 0;

  useEffect(() => {
    setPreview(null);
    setMode('move');
  }, [view.moves, view.currentPlayerId]);

  const moveSet = new Set(view.myMoves.map(([r, c]) => r * N + c));
  const pawnAt = new Map(view.players.filter((p) => p.pos).map((p) => [p.pos[0] * N + p.pos[1], p]));

  const onBoardTap = (e) => {
    if (mode !== 'wall' || !canWall) return;
    const rect = boardRef.current.getBoundingClientRect();
    const fx = ((e.clientX - rect.left) / rect.width) * N;
    const fy = ((e.clientY - rect.top) / rect.height) * N;
    const r = clamp(Math.round(fy) - 1, 0, N - 2);
    const c = clamp(Math.round(fx) - 1, 0, N - 2);
    if (preview && preview.r === r && preview.c === c) {
      setPreview({ ...preview, o: preview.o === 'h' ? 'v' : 'h' });
      return;
    }
    // 가로 홈(행 경계)에 더 가까우면 가로, 세로 홈에 더 가까우면 세로
    const dy = Math.abs(fy - Math.round(fy));
    const dx = Math.abs(fx - Math.round(fx));
    setPreview({ r, c, o: dy <= dx ? 'h' : 'v' });
  };

  const previewOk = preview && legalWalls.has(`${preview.o}:${preview.r}:${preview.c}`);

  const confirmWall = async () => {
    if (!previewOk) return;
    const w = preview;
    if (await act({ type: 'wall', o: w.o, r: w.r, c: w.c })) setPreview(null);
  };

  const resign = () => {
    if (confirm('기권할까요?')) act({ type: 'resign' });
  };

  const goalEdges = view.players.filter((p) => !p.out);

  return (
    <div className="board wallmaze-board">
      <Opponents
        players={view.players}
        currentPlayerId={view.currentPlayerId}
        meId={meId}
        render={(p) => (
          <div className="opp-info">
            <span className={cx('wm-dot', `wc${colorOf(p.id)}`)} /> {p.out ? '기권' : `🧱 ${p.wallsLeft}`}
          </div>
        )}
      />
      <TurnBanner
        view={view}
        meId={meId}
        extra={me && !me.out ? `목표: ${GOAL_TEXT(me.goal)}` : null}
      />

      <div className="wm-wrap">
        <div ref={boardRef} className={cx('wm-board', mode === 'wall' && canWall && 'wall-mode')}>
          {goalEdges.map((p) => (
            <div
              key={p.id}
              className={cx('wm-goal', `wc${colorOf(p.id)}`, p.goal.row === 0 && 'top', p.goal.row === 8 && 'bottom', p.goal.col === 0 && 'left', p.goal.col === 8 && 'right')}
            />
          ))}
          {Array.from({ length: N * N }, (_, i) => {
            const r = Math.floor(i / N);
            const c = i % N;
            const pawn = pawnAt.get(i);
            const can = myTurn && mode === 'move' && moveSet.has(i);
            const lastTo = lm?.type === 'move' && lm.to[0] === r && lm.to[1] === c;
            const lastFrom = lm?.type === 'move' && lm.from[0] === r && lm.from[1] === c;
            return (
              <button
                key={i}
                className={cx('wm-cell', can && 'can', lastTo && 'last', lastFrom && 'last-from')}
                style={{ left: `${c * U}%`, top: `${r * U}%`, width: `${U}%`, height: `${U}%` }}
                disabled={!can}
                onClick={() => act({ type: 'move', r, c })}
                aria-label={`${r + 1}행 ${c + 1}열`}
              >
                <span className="wm-cell-in">
                  {pawn && <span className={cx('wm-pawn', `wc${colorOf(pawn.id)}`, pawn.id === view.currentPlayerId && 'turn', pawn.id === meId && 'me')} />}
                  {can && !pawn && <span className="wm-hint" />}
                </span>
              </button>
            );
          })}
          {view.walls.map((w, k) => {
            const last = lm?.type === 'wall' && lm.wall.o === w.o && lm.wall.r === w.r && lm.wall.c === w.c;
            return <div key={k} className={cx('wm-wall', w.o, `wc${colorOf(w.pid)}`, last && 'last')} style={wallStyle(w)} />;
          })}
          {mode === 'wall' && preview && (
            <div className={cx('wm-wall', 'preview', preview.o, previewOk ? 'ok' : 'bad')} style={wallStyle(preview)} />
          )}
          {mode === 'wall' && canWall && (
            <>
              {Array.from({ length: (N - 1) * (N - 1) }, (_, i) => {
                const r = Math.floor(i / (N - 1));
                const c = i % (N - 1);
                return <span key={i} className={cx('wm-node', preview && preview.r === r && preview.c === c && 'sel')} style={{ left: `${(c + 1) * U}%`, top: `${(r + 1) * U}%` }} />;
              })}
              <div className="wm-tap" onClick={onBoardTap} />
            </>
          )}
        </div>
      </div>

      {me && !me.out && !view.over && (
        <div className="wm-controls">
          <div className="wm-modes">
            <button className={cx('btn sm', mode === 'move' && 'primary')} onClick={() => { setMode('move'); setPreview(null); }} disabled={!myTurn}>
              🚶 이동
            </button>
            <button className={cx('btn sm', mode === 'wall' && 'primary')} onClick={() => setMode('wall')} disabled={!canWall}>
              🧱 벽 ({view.myWallsLeft})
            </button>
          </div>
          {mode === 'wall' && canWall && (
            <div className="wm-wallbar">
              {!preview ? (
                <span className="small">벽을 놓을 홈(칸 사이 교차점)을 탭하세요</span>
              ) : (
                <>
                  <div className="wm-orient">
                    <button className={cx('btn xs', preview.o === 'h' && 'primary')} onClick={() => setPreview({ ...preview, o: 'h' })}>
                      ━ 가로
                    </button>
                    <button className={cx('btn xs', preview.o === 'v' && 'primary')} onClick={() => setPreview({ ...preview, o: 'v' })}>
                      ┃ 세로
                    </button>
                  </div>
                  <button className="btn sm primary" disabled={!previewOk} onClick={confirmWall}>
                    {previewOk ? '✔ 확정' : '놓을 수 없음'}
                  </button>
                  <button className="btn sm ghost" onClick={() => setPreview(null)}>
                    취소
                  </button>
                </>
              )}
            </div>
          )}
          {mode === 'wall' && preview && !previewOk && (
            <div className="small wm-warn">겹치거나 교차하는 자리, 또는 누군가의 길을 완전히 막는 자리입니다.</div>
          )}
        </div>
      )}
      <div className="wm-foot">
        <span className="muted small">
          {lm
            ? `마지막 수: ${view.players.find((p) => p.id === lm.pid)?.name} · ${lm.type === 'wall' ? `${lm.wall.o === 'h' ? '가로' : '세로'} 벽` : '이동'}`
            : me
              ? `${SIDE[me.seat]}에서 출발해 반대편으로!`
              : ''}
        </span>
        {me && !me.out && !view.over && (
          <button className="btn ghost xs" onClick={resign}>
            🏳️ 기권
          </button>
        )}
      </div>
    </div>
  );
}
