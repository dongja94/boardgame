import { useEffect, useState } from 'react';
import { PlayingCard, cx } from './common.jsx';

const STREET = { preflop: '프리플랍', flop: '플랍', turn: '턴', river: '리버', showdown: '쇼다운', done: '판 종료' };

export default function PokerBoard({ view, meId, act }) {
  const me = view.players.find((p) => p.id === meId);
  const myTurn = view.currentPlayerId === meId;
  const info = view.me;
  const [raiseTo, setRaiseTo] = useState(0);

  useEffect(() => {
    if (info) setRaiseTo(info.minRaiseTo);
  }, [info?.minRaiseTo, view.currentPlayerId]); // eslint-disable-line react-hooks/exhaustive-deps

  const winners = new Set(view.results?.pots.flatMap((p) => p.winners) || []);
  const bestIds = new Set(Object.values(view.results?.hands || {}).flatMap((h) => h.best));
  const others = view.players.filter((p) => p.id !== meId);
  const awaySet = new Set(view.away || []);

  const seat = (p) => (
    <div
      key={p.id}
      className={cx('poker-seat', p.id === view.currentPlayerId && 'turn', p.folded && 'folded', p.out && 'out', winners.has(p.id) && 'winner')}
    >
      <div className="poker-seat-top">
        <span className="poker-name">
          {p.isDealer && <span className="dealer-btn">D</span>}
          {p.name}
          {p.id === meId && ' (나)'}
          {awaySet.has(p.id) && ' 💤'}
        </span>
        <span className="chips">💰 {p.chips}</span>
      </div>
      <div className="poker-cards">
        {p.out ? (
          <span className="muted small">탈락</span>
        ) : p.hand ? (
          p.hand.map((c) => <PlayingCard key={c.id} card={c} size="sm" highlight={bestIds.has(c.id)} />)
        ) : (
          Array.from({ length: p.cardCount }, (_, i) => <PlayingCard key={i} back size="sm" />)
        )}
      </div>
      <div className="poker-seat-bottom">
        {p.bet > 0 && <span className="bet">베팅 {p.bet}</span>}
        {p.lastAction && <span className="last-action">{p.lastAction}</span>}
        {view.results?.hands[p.id] && <span className="hand-name">{view.results.hands[p.id].name}</span>}
      </div>
    </div>
  );

  return (
    <div className="board poker-board">
      <div className="poker-seats">{others.map(seat)}</div>

      <div className="poker-table">
        <div className="poker-street">
          #{view.handNo} · {STREET[view.street]} · 블라인드 {view.sb}/{view.bb}
        </div>
        <div className="community">
          {Array.from({ length: 5 }, (_, i) =>
            view.community[i] ? (
              <PlayingCard key={i} card={view.community[i]} highlight={bestIds.has(view.community[i].id)} />
            ) : (
              <div key={i} className="pcard slot md" />
            )
          )}
        </div>
        <div className="pot">팟 💰 {view.pot}</div>
        {view.waiting && !view.over && (
          <div className="muted small">💤 자리 비움 인원이 많아 대기 중 — 2명 이상 참여하면 다음 판이 시작됩니다</div>
        )}
        {view.results && (
          <div className="poker-results">
            {view.results.pots.map((pot, i) => (
              <div key={i}>
                🏆 {pot.winners.map((id) => view.players.find((p) => p.id === id)?.name).join(', ')} +{pot.amount}
                {pot.handName && ` (${pot.handName})`}
              </div>
            ))}
            {!view.over && !view.waiting && (
              <button className="btn sm" onClick={() => act({ type: 'nextHand' })}>
                다음 판 바로 시작
              </button>
            )}
          </div>
        )}
      </div>

      {me && (
        <div className="poker-me">
          {seat(me)}
          {myTurn && info && (
            <div className="poker-actions">
              <button className="btn danger" onClick={() => act({ type: 'fold' })}>
                폴드
              </button>
              {info.toCall > 0 ? (
                <button className="btn" onClick={() => act({ type: 'call' })}>
                  콜 {Math.min(info.toCall, me.chips)}
                </button>
              ) : (
                <button className="btn" onClick={() => act({ type: 'check' })}>
                  체크
                </button>
              )}
              {info.maxTo > info.minRaiseTo && (
                <div className="raise-box">
                  <input
                    type="range"
                    min={info.minRaiseTo}
                    max={info.maxTo}
                    step={view.bb >= 10 ? 5 : 1}
                    value={raiseTo}
                    onChange={(e) => setRaiseTo(Number(e.target.value))}
                  />
                  <input
                    type="number"
                    className="raise-num"
                    min={info.minRaiseTo}
                    max={info.maxTo}
                    value={raiseTo}
                    onChange={(e) => setRaiseTo(Number(e.target.value))}
                  />
                  <button className="btn primary" onClick={() => act({ type: 'raise', amount: raiseTo })}>
                    {view.currentBet === 0 ? '벳' : '레이즈'} {raiseTo}
                  </button>
                </div>
              )}
              <button className="btn warn" onClick={() => confirm(`${me.chips}칩 올인할까요?`) && act({ type: 'allin' })}>
                올인
              </button>
            </div>
          )}
          {!myTurn && view.street !== 'done' && !me.out && (
            <div className="muted center small">
              {view.players.find((p) => p.id === view.currentPlayerId)?.name}님이 고민 중…
            </div>
          )}
        </div>
      )}
    </div>
  );
}
