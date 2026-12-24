import { useEffect, useState } from 'react';
import { cx } from './common.jsx';
import './wordspy.css';

const TEAM = { red: '빨강', blue: '파랑' };
const ROLE = { chief: '지휘관', agent: '요원' };
const UNLIMITED = 10;

/** 글자 수에 따라 폰트 크기 단계 */
const sizeClass = (w) => (w.length <= 2 ? 'l2' : w.length === 3 ? 'l3' : w.length === 4 ? 'l4' : 'l5');

export default function WordSpyBoard({ view, meId, act }) {
  const me = view.players.find((p) => p.id === meId);
  const [sel, setSel] = useState(null);
  const [word, setWord] = useState('');
  const [count, setCount] = useState(1);

  const myTurnTeam = me && me.team === view.turnTeam;
  const canGuess = view.phase === 'guess' && myTurnTeam && me.role === 'agent';
  const canClue = view.phase === 'clue' && myTurnTeam && me.role === 'chief';

  useEffect(() => setSel(null), [view.turnTeam, view.phase, view.lastReveal]);

  if (view.phase === 'setup') return <Setup view={view} me={me} act={act} />;

  async function sendClue(e) {
    e.preventDefault();
    if (await act({ type: 'clue', word, count: Number(count) })) {
      setWord('');
      setCount(1);
    }
  }

  async function confirmGuess() {
    if (sel == null) return;
    if (await act({ type: 'guess', index: sel })) setSel(null);
  }

  const teamNames = (t) =>
    view.players
      .filter((p) => p.team === t)
      .map((p) => (
        <span key={p.id} className={cx('wordspy-member', p.id === meId && 'me')}>
          {p.role === 'chief' ? '🎖️' : ''}
          {p.name}
        </span>
      ));

  let status;
  if (view.over) status = null;
  else if (view.phase === 'clue')
    status = canClue ? '🟢 힌트를 주세요!' : `${TEAM[view.turnTeam]} 지휘관이 힌트를 고민 중…`;
  else
    status = canGuess
      ? `🟢 카드를 고르세요 (남은 선택 ${view.guessesLeft >= 99 ? '무제한' : view.guessesLeft}장)`
      : `${TEAM[view.turnTeam]} 팀 요원들이 카드를 고르는 중…`;

  return (
    <div className="board wordspy-board">
      <div className="wordspy-teams">
        {['red', 'blue'].map((t) => (
          <div key={t} className={cx('wordspy-team', t, view.turnTeam === t && !view.over && 'turn')}>
            <div className="wordspy-team-head">
              <b>{TEAM[t]}</b>
              <span className="wordspy-left">{view.remaining[t]}</span>
            </div>
            <div className="wordspy-members">{teamNames(t)}</div>
          </div>
        ))}
      </div>

      {me && (
        <div className="wordspy-me small">
          나: <b className={`wordspy-c-${me.team}`}>{TEAM[me.team]}</b> {ROLE[me.role]}
          {me.role === 'chief' && <span className="muted"> · 힌트 외의 말은 금지!</span>}
        </div>
      )}

      {status && <div className={cx('turn-banner', (canClue || canGuess) && 'mine')}>{status}</div>}

      {view.clue && view.phase === 'guess' && (
        <div className={cx('wordspy-clue', view.clue.team)}>
          <span className="wordspy-clue-word">{view.clue.word}</span>
          <span className="wordspy-clue-count">{view.clue.count === UNLIMITED ? '∞' : view.clue.count}</span>
        </div>
      )}

      <div className="wordspy-grid">
        {view.cards.map((c, i) => (
          <button
            key={i}
            className={cx(
              'wordspy-card',
              c.color && `col-${c.color}`,
              c.revealed && 'revealed',
              sel === i && 'sel',
              view.lastReveal === i && 'last',
            )}
            disabled={!canGuess || c.revealed}
            onClick={() => setSel(sel === i ? null : i)}
          >
            <span className={cx('wordspy-word', sizeClass(c.word))}>{c.word}</span>
          </button>
        ))}
      </div>

      {canGuess && (
        <div className="wordspy-actions">
          <button className="btn primary" disabled={sel == null} onClick={confirmGuess}>
            {sel == null ? '카드를 선택하세요' : `"${view.cards[sel].word}" 공개`}
          </button>
          <button className="btn" onClick={() => act({ type: 'endTurn' })}>
            턴 종료
          </button>
        </div>
      )}

      {canClue && (
        <form className="wordspy-clue-form" onSubmit={sendClue}>
          <input value={word} maxLength={15} placeholder="힌트 단어" onChange={(e) => setWord(e.target.value)} />
          <select value={count} onChange={(e) => setCount(e.target.value)}>
            {Array.from({ length: 10 }, (_, n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
            <option value={UNLIMITED}>∞</option>
          </select>
          <button className="btn primary" disabled={!word.trim()}>
            보내기
          </button>
        </form>
      )}

      {view.clues.length > 0 && (
        <div className="wordspy-history">
          <div className="muted small">힌트 기록</div>
          {[...view.clues].reverse().map((h, i) => (
            <div key={i} className="wordspy-hist-row">
              <span className={cx('wordspy-hist-clue', h.team)}>
                {h.word} {h.count === UNLIMITED ? '∞' : h.count}
              </span>
              <span className="wordspy-hist-picks">
                {h.picks.map((p, j) => (
                  <span key={j} className={`wordspy-pick col-${p.color}`}>
                    {p.word}
                  </span>
                ))}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function Setup({ view, me, act }) {
  return (
    <div className="board wordspy-board">
      <div className="turn-banner">팀과 역할을 정하세요. 각 팀에 지휘관 1명, 요원 1명 이상이 필요해요.</div>
      <div className="wordspy-setup">
        {['red', 'blue'].map((t) => (
          <div key={t} className={cx('wordspy-team', t)}>
            <div className="wordspy-team-head">
              <b>{TEAM[t]} 팀</b>
            </div>
            {['chief', 'agent'].map((r) => (
              <div key={r} className="wordspy-slot">
                <div className="muted small">{r === 'chief' ? '🎖️ 지휘관' : '🔎 요원'}</div>
                <div className="wordspy-members">
                  {view.players
                    .filter((p) => p.team === t && p.role === r)
                    .map((p) => (
                      <span key={p.id} className={cx('wordspy-member', p.id === me?.id && 'me')}>
                        {p.name}
                      </span>
                    ))}
                </div>
                {me && !(me.team === t && me.role === r) && (
                  <button className="btn xs" onClick={() => act({ type: 'pick', team: t, role: r })}>
                    여기로
                  </button>
                )}
              </div>
            ))}
          </div>
        ))}
      </div>
      {me && (
        <button className="btn primary lg" disabled={!view.canStart} onClick={() => act({ type: 'start' })}>
          시작하기
        </button>
      )}
    </div>
  );
}
