import { useState } from 'react';
import { Opponents, TurnBanner, cx } from './common.jsx';
import './gems.css';

const COLORS = ['r', 'b', 'g', 'w', 'k'];
const ALL = [...COLORS, 'y'];
const NAME = { r: '루비', b: '사파이어', g: '에메랄드', w: '진주', k: '흑요석', y: '황금' };

function payment(me, card) {
  if (!me || !card?.cost) return null;
  const pay = { r: 0, b: 0, g: 0, w: 0, k: 0, y: 0 };
  let short = 0;
  for (const c of COLORS) {
    const need = Math.max(0, (card.cost[c] || 0) - me.bonuses[c]);
    pay[c] = Math.min(need, me.tokens[c]);
    short += need - pay[c];
  }
  if (short > me.tokens.y) return null;
  pay.y = short;
  return pay;
}

function Gem({ c, n, size, onClick, selected, disabled, label }) {
  return (
    <button type="button" className={cx('gems-gem', `gems-c-${c}`, size, selected && 'sel')} onClick={onClick} disabled={disabled} aria-label={NAME[c]}>
      {n != null && <span>{n}</span>}
      {label && <small>{label}</small>}
    </button>
  );
}

function Card({ card, onClick, selected, affordable, last }) {
  if (!card) return <div className="gems-card empty" />;
  if (card.hidden) return <div className={cx('gems-card', 'hidden', `t${card.tier}`)}>단계 {card.tier}</div>;
  return (
    <button type="button" className={cx('gems-card', `gems-bg-${card.color}`, selected && 'sel', affordable && 'can', last && 'last')} onClick={onClick}>
      <div className="gems-card-top">
        <b>{card.points || ''}</b>
        <span className={cx('gems-dot', `gems-c-${card.color}`)} />
      </div>
      <div className="gems-cost">
        {COLORS.filter((c) => card.cost[c]).map((c) => (
          <span key={c} className={cx('gems-pip', `gems-c-${c}`)}>
            {card.cost[c]}
          </span>
        ))}
      </div>
    </button>
  );
}

function Patron({ t }) {
  return (
    <div className="gems-patron" title={t.name}>
      <div className="gems-patron-name">🎩 {t.points}</div>
      <div className="gems-cost">
        {Object.entries(t.req).map(([c, n]) => (
          <span key={c} className={cx('gems-pip', 'sq', `gems-c-${c}`)}>
            {n}
          </span>
        ))}
      </div>
    </div>
  );
}

export default function GemsBoard({ view, meId, act }) {
  const me = view.players.find((p) => p.id === meId);
  const myTurn = view.currentPlayerId === meId && !view.over;
  const playing = myTurn && view.phase === 'play';
  const [picked, setPicked] = useState([]); // 토큰 선택
  const [selCard, setSelCard] = useState(null); // { card } | { tier }
  const [give, setGive] = useState({});

  const lastCard = view.last?.type === 'buy' || view.last?.type === 'reserve' ? view.last.cardId : null;

  function tapGem(c) {
    if (!playing || c === 'y') return;
    setSelCard(null);
    setPicked((cur) => {
      if (cur.length === 1 && cur[0] === c) return view.bank[c] >= 4 ? [c, c] : [];
      if (cur.length === 2 && cur[0] === cur[1]) return cur[0] === c ? [] : [c];
      if (cur.includes(c)) return cur.filter((x) => x !== c);
      if (view.bank[c] < 1 || cur.length >= 3) return cur;
      return [...cur, c];
    });
  }

  const availColors = COLORS.filter((c) => view.bank[c] > 0).length;
  const isPair = picked.length === 2 && picked[0] === picked[1];
  const canTake = playing && (isPair || (picked.length > 0 && new Set(picked).size === picked.length && picked.length >= Math.min(3, availColors)));

  async function take() {
    const ok = await act(isPair ? { type: 'take2', color: picked[0] } : { type: 'take3', colors: picked });
    if (ok) setPicked([]);
  }

  async function doCard(type) {
    const a = selCard.card ? { type, cardId: selCard.card.id } : { type: 'reserve', tier: selCard.tier };
    if (await act(a)) setSelCard(null);
  }

  const selectCard = (card) => {
    setPicked([]);
    setSelCard(selCard?.card?.id === card.id ? null : { card });
  };

  const pay = selCard?.card ? payment(me, selCard.card) : null;
  const isMine = selCard?.card && me?.reserved.some((c) => c.id === selCard.card.id);
  const reserveFull = me && me.reserved.length >= view.maxReserve;

  // 반납
  const giveSum = Object.values(give).reduce((a, b) => a + b, 0);
  const discarding = myTurn && view.phase === 'discard';

  return (
    <div className="board gems-board">
      <Opponents
        players={view.players}
        currentPlayerId={view.currentPlayerId}
        meId={meId}
        render={(p) => (
          <div className="gems-opp">
            <b>⭐{p.points}</b> · 🪙{p.tokenCount} · 🂠{p.cardCount}
            {p.reserved.length > 0 && ` · 📌${p.reserved.length}`}
            {p.id !== meId && (
              <div className="gems-opp-bon">
                {COLORS.map((c) => (
                  <span key={c} className={cx('gems-mini', `gems-c-${c}`)}>
                    {p.bonuses[c]}
                    {p.tokens[c] ? `+${p.tokens[c]}` : ''}
                  </span>
                ))}
                {p.tokens.y > 0 && <span className="gems-mini gems-c-y">{p.tokens.y}</span>}
              </div>
            )}
          </div>
        )}
      />
      <TurnBanner
        view={view}
        meId={meId}
        extra={view.finalRound ? '🔔 마지막 라운드' : `${view.winPoints}점 먼저`}
      />

      <div className="gems-patrons">
        {view.patrons.map((t) => (
          <Patron key={t.id} t={t} />
        ))}
      </div>

      <div className="gems-market">
        {[3, 2, 1].map((tier) => (
          <div key={tier} className="gems-row">
            <button
              type="button"
              className={cx('gems-card', 'deck', `t${tier}`, selCard?.tier === tier && 'sel')}
              disabled={!view.deckCounts[tier]}
              onClick={() => {
                setPicked([]);
                setSelCard(selCard?.tier === tier ? null : { tier });
              }}
            >
              <b>{'Ⅰ Ⅱ Ⅲ'.split(' ')[tier - 1]}</b>
              <small>{view.deckCounts[tier]}</small>
            </button>
            {view.market[tier].map((c, i) => (
              <Card key={c?.id || i} card={c} selected={selCard?.card?.id === c?.id} affordable={playing && !!payment(me, c)} last={c && c.id === lastCard} onClick={c ? () => selectCard(c) : undefined} />
            ))}
          </div>
        ))}
      </div>

      {selCard && (
        <div className="gems-actionbar">
          {selCard.card ? (
            <>
              <span className="small">
                {NAME[selCard.card.color]} 카드 {selCard.card.points ? `· ${selCard.card.points}점` : ''}
                {pay && (
                  <span className="muted">
                    {' '}
                    — 지불: {ALL.filter((c) => pay[c]).map((c) => `${NAME[c]}${pay[c]}`).join(' ') || '무료'}
                  </span>
                )}
              </span>
              <button className="btn primary sm" disabled={!playing || !pay} onClick={() => doCard('buy')}>
                구매
              </button>
              {!isMine && (
                <button className="btn sm" disabled={!playing || reserveFull} onClick={() => doCard('reserve')}>
                  예약 +황금
                </button>
              )}
            </>
          ) : (
            <>
              <span className="small">단계 {selCard.tier} 덱 맨 위 카드를 몰래 예약</span>
              <button className="btn sm" disabled={!playing || reserveFull} onClick={() => doCard('reserve')}>
                예약 +황금
              </button>
            </>
          )}
          <button className="btn ghost sm" onClick={() => setSelCard(null)}>
            ✕
          </button>
        </div>
      )}

      <div className="gems-bank">
        {ALL.map((c) => (
          <Gem
            key={c}
            c={c}
            n={view.bank[c]}
            selected={picked.includes(c)}
            label={picked.filter((x) => x === c).length > 1 ? '×2' : null}
            disabled={!playing || c === 'y' || (view.bank[c] < 1 && !picked.includes(c))}
            onClick={() => tapGem(c)}
          />
        ))}
        {playing && (
          <button className="btn primary sm" disabled={!canTake} onClick={take}>
            가져오기
          </button>
        )}
      </div>
      {playing && !selCard && (
        <div className="small muted gems-hint">보석을 탭해 서로 다른 3개(같은 보석은 두 번 탭해 2개)를 고르거나, 카드를 탭해 구매·예약하세요.</div>
      )}

      {me && (
        <div className="hand-area gems-me">
          <div className="gems-me-head">
            <b>나 ⭐{me.points}</b>
            <span className="muted small">
              토큰 {me.tokenCount}/{view.maxTokens}
            </span>
            {me.patrons.length > 0 && <span className="small">🎩×{me.patrons.length}</span>}
          </div>
          <div className="gems-mine">
            {ALL.map((c) => (
              <div key={c} className="gems-mine-col">
                <Gem c={c} n={me.tokens[c]} size="sm" disabled />
                {c !== 'y' && <span className={cx('gems-bonus', `gems-bg-${c}`)}>{me.bonuses[c]}</span>}
              </div>
            ))}
          </div>
          {me.reserved.length > 0 && (
            <div className="gems-reserved">
              <span className="small muted">예약</span>
              {me.reserved.map((c) => (
                <Card key={c.id} card={c} selected={selCard?.card?.id === c.id} affordable={playing && !!payment(me, c)} onClick={() => selectCard(c)} />
              ))}
            </div>
          )}
          {view.players
            .filter((p) => p.id !== meId && p.reserved.length)
            .map((p) => (
              <div key={p.id} className="gems-reserved other">
                <span className="small muted">{p.name} 예약</span>
                {p.reserved.map((c, i) => (
                  <Card key={c.id || `h${i}`} card={c} />
                ))}
              </div>
            ))}
        </div>
      )}

      {discarding && (
        <div className="gems-discard">
          <b>토큰이 {view.maxTokens}개를 넘었습니다. {view.excess}개를 반납하세요.</b>
          <div className="gems-discard-row">
            {ALL.filter((c) => me.tokens[c] > 0).map((c) => (
              <div key={c} className="gems-discard-col">
                <Gem c={c} n={me.tokens[c] - (give[c] || 0)} size="sm" disabled />
                <div>
                  <button className="btn xs" disabled={!give[c]} onClick={() => setGive({ ...give, [c]: (give[c] || 0) - 1 })}>
                    −
                  </button>
                  <span className="gems-give">{give[c] || 0}</span>
                  <button className="btn xs" disabled={(give[c] || 0) >= me.tokens[c] || giveSum >= view.excess} onClick={() => setGive({ ...give, [c]: (give[c] || 0) + 1 })}>
                    +
                  </button>
                </div>
              </div>
            ))}
          </div>
          <button
            className="btn warn"
            disabled={giveSum !== view.excess}
            onClick={async () => {
              if (await act({ type: 'discard', tokens: give })) setGive({});
            }}
          >
            {giveSum}/{view.excess}개 반납
          </button>
        </div>
      )}
    </div>
  );
}
