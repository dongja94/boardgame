import { useEffect, useMemo, useState } from 'react';
import { Opponents, TurnBanner, cx } from './common.jsx';
import { toast } from '../components/Toast.jsx';

const COLOR_ORDER = { red: 0, blue: 1, orange: 2, black: 3, joker: 4 };

function Tile({ tile, selected, fresh, onClick, small }) {
  return (
    <button
      type="button"
      className={cx('tile', `t-${tile.color}`, selected && 'selected', fresh && 'fresh', small && 'small')}
      onClick={onClick}
      disabled={!onClick}
    >
      {tile.joker ? '☺' : tile.n}
    </button>
  );
}

export default function RummyBoard({ view, meId, act }) {
  const tiles = view.tiles;
  const myTurn = view.currentPlayerId === meId;
  const [selected, setSelected] = useState([]);
  const [sortMode, setSortMode] = useState('color');

  // 차례가 바뀌거나 판이 바뀌면 선택 해제
  useEffect(() => setSelected([]), [view.currentPlayerId]);

  const committed = useMemo(() => new Set(view.board.flat()), [view.board]);
  const lastPlay = useMemo(() => new Set(view.lastPlay || []), [view.lastPlay]);
  const working = view.working;

  const rack = useMemo(() => {
    const r = [...(view.myRack || [])];
    const t = (id) => tiles[id];
    if (sortMode === 'color') r.sort((a, b) => COLOR_ORDER[t(a).color] - COLOR_ORDER[t(b).color] || t(a).n - t(b).n);
    else r.sort((a, b) => t(a).n - t(b).n || COLOR_ORDER[t(a).color] - COLOR_ORDER[t(b).color]);
    return r;
  }, [view.myRack, sortMode, tiles]);

  const toggle = (id) => {
    if (!myTurn) return;
    setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  };

  async function move(target) {
    if (!selected.length) return toast('먼저 타일을 선택하세요');
    const sel = new Set(selected);
    if (target === 'rack' && selected.some((id) => committed.has(id))) {
      return toast('원래 바닥에 있던 타일은 랙으로 가져올 수 없습니다', 'error');
    }
    const groups = working.map((g, i) => ({ key: i, ids: g.filter((id) => !sel.has(id)) }));
    if (target === 'new') groups.push({ key: 'new', ids: [...selected] });
    else if (target !== 'rack') groups.find((g) => g.key === target).ids.push(...selected);
    const board = groups.map((g) => g.ids).filter((g) => g.length);
    if (await act({ type: 'update', board })) setSelected([]);
  }

  const rackPlayed = (view.myRackAll?.length || 0) - (view.myRack?.length || 0);

  return (
    <div className="board rummy-board">
      <Opponents
        players={view.players}
        currentPlayerId={view.currentPlayerId}
        meId={meId}
        render={(p) => (
          <div className="opp-info">
            🀫 {p.rackCount}개 {!p.melded && <span className="tag">첫 등록 전</span>}
          </div>
        )}
      />
      <TurnBanner view={view} meId={meId} extra={`남은 타일 ${view.poolCount}개`} />

      <div className="rummy-table">
        {working.length === 0 && <div className="muted center table-empty">바닥이 비어 있습니다</div>}
        {working.map((g, i) => {
          const info = view.workingInfo[i];
          return (
            <div key={i} className={cx('tile-group', !info.valid && 'invalid')}>
              <div className="tile-row">
                {g.map((id) => (
                  <Tile
                    key={id}
                    tile={tiles[id]}
                    selected={selected.includes(id)}
                    fresh={(myTurn ? !committed.has(id) : false) || lastPlay.has(id)}
                    onClick={myTurn ? () => toggle(id) : undefined}
                  />
                ))}
              </div>
              {myTurn && selected.length > 0 && (
                <button className="group-drop" onClick={() => move(i)}>
                  ＋ 여기에 놓기
                </button>
              )}
            </div>
          );
        })}
        {myTurn && selected.length > 0 && (
          <button className="tile-group new-group" onClick={() => move('new')}>
            ＋ 새 조합 만들기
          </button>
        )}
      </div>

      {view.myRack && (
        <div className="rack-area">
          <div className="rack-head">
            <span>
              내 타일 {view.myRack.length}개 {!view.myMelded && <span className="tag">첫 등록: {view.initial}점 이상</span>}
            </span>
            <div className="row gap-sm">
              <button className="btn ghost xs" onClick={() => setSortMode('color')} disabled={sortMode === 'color'}>
                색상순
              </button>
              <button className="btn ghost xs" onClick={() => setSortMode('number')} disabled={sortMode === 'number'}>
                숫자순
              </button>
            </div>
          </div>
          <div className="rack" onClick={(e) => e.target === e.currentTarget && myTurn && selected.length && move('rack')}>
            {rack.map((id) => (
              <Tile key={id} tile={tiles[id]} selected={selected.includes(id)} onClick={myTurn ? () => toggle(id) : undefined} />
            ))}
          </div>
          {myTurn && (
            <div className="rummy-actions">
              <button className="btn ghost" disabled={!selected.length} onClick={() => move('rack')}>
                ↩ 랙으로
              </button>
              <button className="btn ghost" onClick={() => act({ type: 'reset' }).then(() => setSelected([]))}>
                되돌리기
              </button>
              <button className="btn" onClick={() => act({ type: 'draw' })}>
                {view.poolCount ? '타일 가져오기' : '패스'}
              </button>
              <button className="btn primary" disabled={rackPlayed === 0} onClick={() => act({ type: 'end' })}>
                ✔ 턴 종료 ({rackPlayed}개 냄)
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
