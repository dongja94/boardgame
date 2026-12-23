import { useState } from 'react';
import Modal from '../components/Modal.jsx';
import { Opponents, PlayingCard, SUIT, SUIT_NAME, TurnBanner, cx } from './common.jsx';

const SUIT_ORDER = { S: 0, H: 1, D: 2, C: 3, JK: 4 };

export default function OneCardBoard({ view, meId, act }) {
  const myTurn = view.currentPlayerId === meId;
  const [pick7, setPick7] = useState(null);
  const playable = new Set(view.playable);
  const hand = [...(view.myHand || [])].sort((a, b) => SUIT_ORDER[a.suit] - SUIT_ORDER[b.suit] || a.rank - b.rank);

  function play(card) {
    if (!myTurn || !playable.has(card.id)) return;
    if (!card.joker && card.rank === 7) setPick7(card);
    else act({ type: 'play', cardId: card.id });
  }

  const pending = view.players.find((p) => p.id === view.pendingOne);
  const suitChanged = view.top.joker ? '아무 카드' : view.suit && view.suit !== view.top.suit ? `${SUIT[view.suit]} ${SUIT_NAME[view.suit]}` : null;

  return (
    <div className="board onecard-board">
      <Opponents
        players={view.players}
        currentPlayerId={view.currentPlayerId}
        meId={meId}
        render={(p) => (
          <div className="opp-info">
            {p.out ? '💥 파산' : `🂠 ${p.handCount}장`}
            {p.handCount === 1 && !p.out && <span className="tag warn">1장!</span>}
          </div>
        )}
      />
      <TurnBanner view={view} meId={meId} extra={view.dir === 1 ? '방향 ⟳' : '방향 ⟲'} />

      <div className="card-table">
        <div className="deck-stack" onClick={() => myTurn && act({ type: 'draw' })}>
          <PlayingCard back size="lg" onClick={myTurn ? () => {} : undefined} />
          <span className="muted small">덱 {view.deckCount}장</span>
        </div>
        <div className="discard-stack">
          <PlayingCard card={view.top} size="lg" />
          {suitChanged && <span className="suit-indicator">현재: {suitChanged}</span>}
        </div>
        {view.attack > 0 && <div className="attack-badge">💢 공격 {view.attack}장 누적</div>}
      </div>

      {pending && (
        <div className="onecard-call">
          <button className="btn warn lg" onClick={() => act({ type: 'callOne' })}>
            ☝️ 원카드!
          </button>
          <span className="small muted">{pending.id === meId ? '먼저 누르세요!' : `${pending.name}님이 1장 남았어요. 먼저 누르면 1장 먹입니다!`}</span>
        </div>
      )}

      {view.myHand && (
        <div className="hand-area">
          {myTurn && (
            <div className="hand-actions">
              <button className="btn" onClick={() => act({ type: 'draw' })}>
                {view.attack > 0 ? `💢 ${view.attack}장 받기` : '카드 1장 받기'}
              </button>
              {playable.size === 0 && <span className="muted small">낼 수 있는 카드가 없어요</span>}
            </div>
          )}
          <div className="hand">
            {hand.map((c) => (
              <PlayingCard
                key={c.id}
                card={c}
                playable={myTurn && playable.has(c.id)}
                dim={myTurn && !playable.has(c.id)}
                onClick={myTurn && playable.has(c.id) ? () => play(c) : undefined}
              />
            ))}
          </div>
        </div>
      )}

      {pick7 && (
        <Modal title="바꿀 무늬를 고르세요" onClose={() => setPick7(null)}>
          <div className="suit-picker">
            {['S', 'H', 'D', 'C'].map((s) => (
              <button
                key={s}
                className={cx('suit-btn', (s === 'H' || s === 'D') && 'red')}
                onClick={() => {
                  act({ type: 'play', cardId: pick7.id, suit: s });
                  setPick7(null);
                }}
              >
                {SUIT[s]}
                <small>{SUIT_NAME[s]}</small>
              </button>
            ))}
          </div>
        </Modal>
      )}
    </div>
  );
}
