import { useEffect, useState } from 'react';
import { Opponents, PlayingCard, TurnBanner } from './common.jsx';
import { toast } from '../components/Toast.jsx';

const SUIT_ORDER = { S: 0, H: 1, D: 2, C: 3 };

export default function HulaBoard({ view, meId, act }) {
  const myTurn = view.currentPlayerId === meId;
  const canPlay = myTurn && view.phase === 'play';
  const [selected, setSelected] = useState([]);
  const [sortMode, setSortMode] = useState('suit');

  useEffect(() => {
    const ids = new Set((view.myHand || []).map((c) => c.id));
    setSelected((s) => s.filter((id) => ids.has(id)));
  }, [view.myHand]);

  const hand = [...(view.myHand || [])].sort((a, b) =>
    sortMode === 'suit' ? SUIT_ORDER[a.suit] - SUIT_ORDER[b.suit] || a.rank - b.rank : a.rank - b.rank || SUIT_ORDER[a.suit] - SUIT_ORDER[b.suit]
  );
  const toggle = (id) => setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  const nameOf = (id) => view.players.find((p) => p.id === id)?.name;

  async function run(action) {
    if (await act(action)) setSelected([]);
  }

  return (
    <div className="board hula-board">
      <Opponents
        players={view.players}
        currentPlayerId={view.currentPlayerId}
        meId={meId}
        render={(p) => (
          <div className="opp-info">
            🂠 {p.handCount}장 {p.registered && <span className="tag">등록함</span>}
          </div>
        )}
      />
      <TurnBanner
        view={view}
        meId={meId}
        extra={myTurn ? (view.phase === 'draw' ? '덱이나 버린 카드에서 1장 가져오세요' : '등록/붙이기 후 1장 버리세요') : null}
      />

      <div className="card-table">
        <div className="deck-stack">
          <PlayingCard back size="lg" onClick={myTurn && view.phase === 'draw' ? () => run({ type: 'draw', from: 'deck' }) : undefined} />
          <span className="muted small">덱 {view.deckCount}장</span>
        </div>
        <div className="discard-stack">
          {view.discardTop ? (
            <PlayingCard
              card={view.discardTop}
              size="lg"
              playable={myTurn && view.phase === 'draw'}
              onClick={myTurn && view.phase === 'draw' ? () => run({ type: 'draw', from: 'discard' }) : undefined}
            />
          ) : (
            <div className="pcard slot lg" />
          )}
          <span className="muted small">버린 카드 {view.discardCount}장</span>
        </div>
      </div>

      {view.canThank && (
        <div className="thank-box">
          <span className="small">버려진 카드와 조합할 내 카드를 고른 뒤 →</span>
          <button className="btn warn" disabled={selected.length < 2} onClick={() => run({ type: 'thank', cardIds: selected })}>
            🙏 땡큐!
          </button>
        </div>
      )}

      <div className="melds">
        {view.melds.length === 0 && <span className="muted small">등록된 조합이 없습니다</span>}
        {view.melds.map((m) => (
          <div key={m.id} className="meld">
            <div className="meld-owner muted small">{nameOf(m.owner)}</div>
            <div className="meld-cards">
              {m.cards.map((c) => (
                <PlayingCard key={c.id} card={c} size="sm" />
              ))}
            </div>
            {canPlay && selected.length > 0 && (
              <button className="group-drop" onClick={() => run({ type: 'attach', meldId: m.id, cardIds: selected })}>
                ＋ 붙이기
              </button>
            )}
          </div>
        ))}
      </div>

      {view.myHand && (
        <div className="hand-area">
          <div className="hand-actions">
            <span className="muted small">내 카드 {view.myHand.length}장 · 선택 {selected.length}장</span>
            <button className="btn ghost xs" onClick={() => setSortMode(sortMode === 'suit' ? 'rank' : 'suit')}>
              {sortMode === 'suit' ? '숫자순 정렬' : '무늬순 정렬'}
            </button>
          </div>
          <div className="hand">
            {hand.map((c) => (
              <PlayingCard key={c.id} card={c} selected={selected.includes(c.id)} onClick={() => toggle(c.id)} />
            ))}
          </div>
          {canPlay && (
            <div className="hand-actions">
              <button className="btn" disabled={!selected.length} onClick={() => run({ type: 'meld', cardIds: selected })}>
                등록하기
              </button>
              <button
                className="btn primary"
                onClick={() => (selected.length === 1 ? run({ type: 'discard', cardId: selected[0] }) : toast('버릴 카드 1장을 선택하세요'))}
              >
                1장 버리기
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
