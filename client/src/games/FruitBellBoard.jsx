import { useEffect, useRef, useState } from 'react';
import { TurnBanner, cx } from './common.jsx';

const FRUITS = {
  strawberry: '🍓',
  banana: '🍌',
  grape: '🍇',
  lemon: '🍋',
};

function FruitCard({ card }) {
  if (!card) return <div className="fcard empty">비어 있음</div>;
  return (
    <div className={`fcard f-${card.fruit} n${card.count}`}>
      {Array.from({ length: card.count }, (_, i) => (
        <span key={i}>{FRUITS[card.fruit]}</span>
      ))}
    </div>
  );
}

export default function FruitBellBoard({ view, meId, act }) {
  const me = view.players.find((p) => p.id === meId);
  const myTurn = view.currentPlayerId === meId && me?.pileCount > 0;
  const [flash, setFlash] = useState(null);
  const lastSeq = useRef(view.event?.seq);

  useEffect(() => {
    const ev = view.event;
    if (!ev || ev.seq === lastSeq.current) return;
    lastSeq.current = ev.seq;
    setFlash(ev);
    const t = setTimeout(() => setFlash(null), 1600);
    return () => clearTimeout(t);
  }, [view.event]);

  const ring = () => me && !me.out && act({ type: 'ring' });
  const flip = () => myTurn && act({ type: 'flip' });

  const ringRef = useRef(ring);
  const flipRef = useRef(flip);
  ringRef.current = ring;
  flipRef.current = flip;
  useEffect(() => {
    const onKey = (e) => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.repeat) return;
      if (e.code === 'Space') {
        e.preventDefault();
        ringRef.current();
      } else if (e.code === 'Enter') {
        e.preventDefault();
        flipRef.current();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div className="board fruit-board">
      <TurnBanner view={view} meId={meId} />
      <div className="fruit-table">
        {view.players.map((p) => (
          <div key={p.id} className={cx('fruit-seat', p.id === view.currentPlayerId && 'turn', p.out && 'out', p.id === meId && 'me')}>
            <div className="fruit-seat-name">
              {p.name}
              {p.id === meId && ' (나)'}
              {view.away?.includes(p.id) && ' 💤'}
            </div>
            <div className="fruit-seat-cards">
              <div className="pile" title="남은 카드">
                <span>{p.pileCount}</span>
              </div>
              <FruitCard card={p.top} />
            </div>
            {p.out && <div className="out-label">탈락</div>}
          </div>
        ))}
      </div>
      <div className="bell-area">
        <button className={cx('bell', flash && flash.type)} onClick={ring} disabled={!me || me.out}>
          🔔
        </button>
        <div className="bell-help muted small">종 치기: 버튼 또는 스페이스바</div>
        {flash && (
          <div className={cx('bell-flash', flash.type)}>
            {flash.type === 'success'
              ? `${flash.name}님 성공! +${flash.count}장`
              : `${flash.name}님 실수! 카드 ${flash.count}장 나눠주기`}
          </div>
        )}
      </div>
      {me && (
        <div className="my-actions">
          <button className="btn primary lg" disabled={!myTurn} onClick={flip}>
            카드 뒤집기 (Enter)
          </button>
          <span className="muted">내 카드: {me.pileCount}장</span>
        </div>
      )}
    </div>
  );
}
