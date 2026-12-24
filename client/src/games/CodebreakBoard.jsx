import { useState } from 'react';
import Modal from '../components/Modal.jsx';
import { TurnBanner, cx } from './common.jsx';
import './codebreak.css';

function Tile({ t, mine, onClick, selected, last, lastOk }) {
  const showNum = t.n != null;
  return (
    <button
      type="button"
      className={cx('cb-tile', t.color === 'b' ? 'black' : 'white', t.revealed && 'open', mine && !t.revealed && 'secret', selected && 'sel', last && (lastOk ? 'hit' : 'miss'), onClick && 'clickable')}
      onClick={onClick}
      disabled={!onClick}
    >
      {showNum ? t.n : '?'}
      {mine && t.revealed && <i>공개</i>}
    </button>
  );
}

export default function CodebreakBoard({ view, meId, act }) {
  const [pick, setPick] = useState(null); // { targetId, tileId, index }
  const myTurn = view.currentPlayerId === meId && !view.over;
  const canGuess = myTurn && (view.phase === 'guess' || view.phase === 'continue');
  const penalty = myTurn && view.phase === 'penalty';
  const me = view.players.find((p) => p.id === meId);
  const others = view.players.filter((p) => p.id !== meId);
  const lg = view.lastGuess;
  const nameOf = (id) => view.players.find((p) => p.id === id)?.name || '';

  let hint = '';
  if (myTurn) {
    if (view.phase === 'draw') hint = '더미에서 타일을 1장 뽑으세요';
    else if (view.phase === 'guess') hint = '상대의 숨겨진 타일을 탭해 숫자를 맞혀 보세요';
    else if (view.phase === 'continue') hint = '정답! 계속 추리하거나 멈추세요';
    else if (penalty) hint = '틀렸어요. 내 숨긴 타일 하나를 골라 공개하세요';
  }

  async function guess(n) {
    const p = pick;
    setPick(null);
    await act({ type: 'guess', targetId: p.targetId, tileId: p.tileId, n });
  }

  return (
    <div className="board codebreak-board">
      <TurnBanner view={view} meId={meId} extra={`더미 ${view.pileCount}장`} />

      {lg && (
        <div className={cx('cb-last', lg.correct ? 'ok' : 'bad')}>
          {nameOf(lg.by)} → {nameOf(lg.target)}: “{lg.n}?” {lg.correct ? '🎯 정답' : '❌ 틀림'}
        </div>
      )}

      <div className="cb-opps">
        {others.map((p) => (
          <div key={p.id} className={cx('cb-player', p.id === view.currentPlayerId && 'turn', p.out && 'out')}>
            <div className="cb-pname">
              {p.id === view.currentPlayerId && '▶ '}
              {p.name}
              {view.away?.includes(p.id) && ' 💤'}
              <span className="muted small"> {p.out ? '💀 탈락' : `숨김 ${p.hiddenCount}`}</span>
              {p.id === view.currentPlayerId && view.hasDrawn && <span className="tag">뽑은 타일 1</span>}
            </div>
            <div className="cb-tiles">
              {p.hand.map((t, i) => (
                <Tile
                  key={t.id}
                  t={t}
                  selected={pick?.tileId === t.id}
                  last={lg && lg.tileId === t.id}
                  lastOk={lg?.correct}
                  onClick={canGuess && !p.out && !t.revealed ? () => setPick({ targetId: p.id, tileId: t.id, index: i, name: p.name, color: t.color }) : undefined}
                />
              ))}
            </div>
          </div>
        ))}
      </div>

      {hint && <div className="cb-hint">{hint}</div>}

      {me && (
        <div className="hand-area cb-me">
          <div className="cb-pname">
            나 {me.out && <span className="muted">💀 탈락</span>}
            <span className="muted small"> 숨김 {me.hiddenCount}</span>
          </div>
          <div className="cb-tiles">
            {me.hand.map((t) => (
              <Tile key={t.id} t={t} mine last={lg && lg.tileId === t.id} lastOk={lg?.correct} onClick={penalty && !t.revealed ? () => act({ type: 'reveal', tileId: t.id }) : undefined} />
            ))}
          </div>
          <div className="hand-actions">
            {view.drawn && (
              <span className="cb-drawn">
                뽑은 타일 <Tile t={view.drawn} mine />
              </span>
            )}
            {myTurn && view.phase === 'draw' && (
              <button className="btn primary" onClick={() => act({ type: 'draw' })}>
                🀫 타일 뽑기
              </button>
            )}
            {myTurn && view.phase === 'continue' && (
              <button className="btn warn" onClick={() => act({ type: 'stop' })}>
                ✋ 멈추기
              </button>
            )}
          </div>
        </div>
      )}

      {pick && (
        <Modal title={`${pick.name}님의 ${pick.index + 1}번째 ${pick.color === 'b' ? '검정' : '흰색'} 타일`} onClose={() => setPick(null)}>
          <div className="cb-numpad">
            {Array.from({ length: 12 }, (_, n) => (
              <button key={n} className={cx('cb-num', pick.color === 'b' ? 'black' : 'white')} onClick={() => guess(n)}>
                {n}
              </button>
            ))}
          </div>
        </Modal>
      )}
    </div>
  );
}
