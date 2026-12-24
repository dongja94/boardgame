import { useEffect, useState } from 'react';
import { cx } from './common.jsx';
import './liar.css';

function useSecondsLeft(deadline) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!deadline) return undefined;
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, [deadline]);
  return deadline ? Math.max(0, Math.ceil((deadline - now) / 1000)) : null;
}

const PHASE = { reveal: '제시어 확인', describe: '설명 차례', discuss: '토론', vote: '투표', guess: '라이어의 마지막 기회', over: '게임 종료' };

export default function LiarBoard({ view, meId, act }) {
  const left = useSecondsLeft(view.deadline);
  const [text, setText] = useState('');
  const isPlayer = view.players.some((p) => p.id === meId);
  const nameOf = (id) => view.players.find((p) => p.id === id)?.name ?? '?';
  const myTurn = view.currentPlayerId === meId;

  useEffect(() => setText(''), [view.phase, view.descIdx]);

  async function submit(e) {
    e.preventDefault();
    const type = view.phase === 'guess' ? 'guess' : 'describe';
    if (await act({ type, text })) setText('');
  }

  const secret = (() => {
    if (!isPlayer) return <div className="liar-word muted">관전 중</div>;
    if (view.iAmLiar === true && !view.myWord)
      return (
        <>
          <div className="liar-word liar-is">🤥 당신은 라이어!</div>
          <div className="small muted">제시어를 모릅니다. 들키지 말고 눈치껏 맞혀 보세요.</div>
        </>
      );
    return (
      <>
        <div className="small muted">제시어</div>
        <div className="liar-word">{view.myWord}</div>
        {view.mode === 'similar' && !view.over && <div className="small muted">누군가는 비슷한 다른 단어를 받았어요. 나일 수도…?</div>}
      </>
    );
  })();

  return (
    <div className="board liar-board">
      <div className="liar-top">
        <div className="liar-phase">
          {PHASE[view.phase]}
          {left != null && !view.over && <span className={cx('liar-timer', left <= 10 && 'urgent')}>⏱ {left}초</span>}
        </div>
        <div className="liar-secret">
          <div className="liar-cat">카테고리 · <b>{view.category}</b></div>
          {secret}
        </div>
      </div>

      {view.phase === 'reveal' && (
        <div className="liar-panel center">
          <p className="muted small">제시어를 확인했으면 눌러 주세요. 모두 확인하면 설명을 시작합니다.</p>
          {isPlayer && (
            <button className="btn primary lg" disabled={view.confirmed.includes(meId)} onClick={() => act({ type: 'confirm' })}>
              {view.confirmed.includes(meId) ? '확인 완료' : '확인했어요'}
            </button>
          )}
          <div className="small muted">
            {view.confirmed.length}/{view.players.length}명 확인
          </div>
        </div>
      )}

      {view.phase === 'describe' && (
        <div className={cx('turn-banner', myTurn && 'mine')}>
          {myTurn ? '🟢 내 차례! 제시어를 한 줄로 설명하세요' : `${nameOf(view.currentPlayerId)}님이 설명 중…`}
        </div>
      )}

      {view.phase !== 'reveal' && (
        <div className="liar-descs">
          {view.order.map((id, i) => {
            const d = view.descriptions[id];
            const current = view.phase === 'describe' && i === view.descIdx;
            return (
              <div key={id} className={cx('liar-desc', current && 'current', id === meId && 'me', view.liarId === id && 'liar')}>
                <span className="liar-desc-name">
                  {i + 1}. {nameOf(id)}
                  {view.liarId === id && ' 🤥'}
                </span>
                <span className="liar-desc-text">
                  {d ? (d.text ?? (d.spoken ? '🗣️ 말로 설명' : '⌛ 시간 초과')) : current ? '…' : ''}
                </span>
              </div>
            );
          })}
        </div>
      )}

      {view.phase === 'describe' && myTurn && (
        <div className="liar-panel">
          <form className="liar-input" onSubmit={submit}>
            <input value={text} maxLength={40} placeholder="한 줄 설명 (최대 40자)" onChange={(e) => setText(e.target.value)} autoFocus />
            <button className="btn primary" disabled={!text.trim()}>
              제출
            </button>
          </form>
          <button className="btn ghost sm" onClick={() => act({ type: 'describe', spoken: true })}>
            🗣️ 말로 했어요
          </button>
        </div>
      )}

      {view.phase === 'discuss' && (
        <div className="liar-panel center">
          <p className="small muted">채팅·음성으로 자유롭게 토론하세요. 누가 라이어일까요?</p>
          {isPlayer && (
            <button className="btn warn" onClick={() => act({ type: 'voteNow' })}>
              🗳️ 바로 투표하기
            </button>
          )}
        </div>
      )}

      {view.phase === 'vote' && (
        <div className="liar-panel">
          <div className="center small muted">
            라이어로 의심되는 사람을 고르세요 · {view.voted.length}/{view.players.length}명 투표
          </div>
          <div className="liar-vote-grid">
            {view.players.map((p) => (
              <button
                key={p.id}
                className={cx('liar-vote-btn', view.myVote === p.id && 'chosen', view.voted.includes(p.id) && 'done')}
                disabled={!isPlayer || p.id === meId}
                onClick={() => act({ type: 'vote', target: p.id })}
              >
                <span>{p.name}</span>
                {view.voted.includes(p.id) && <span className="small">✔ 투표함</span>}
              </button>
            ))}
          </div>
        </div>
      )}

      {view.tally && (
        <div className="liar-panel">
          <div className="small muted">투표 결과</div>
          <div className="liar-tally">
            {view.players
              .map((p) => ({ p, n: view.tally[p.id] || 0 }))
              .sort((a, b) => b.n - a.n)
              .map(({ p, n }) => (
                <div key={p.id} className={cx('liar-tally-row', view.accused === p.id && 'top')}>
                  <span>
                    {p.name}
                    {view.liarId === p.id && ' 🤥'}
                  </span>
                  <span className="liar-bar" style={{ width: `${(n / view.players.length) * 100}%` }} />
                  <b>{n}</b>
                </div>
              ))}
          </div>
          {view.votes && (
            <div className="small muted liar-who">
              {Object.entries(view.votes).map(([from, to]) => (
                <span key={from}>
                  {nameOf(from)}→{nameOf(to)}
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      {view.phase === 'guess' && (
        <div className="liar-panel center">
          {meId === view.liarId ? (
            <>
              <div className="turn-banner mine">🟢 들켰어요! 제시어를 맞히면 역전승</div>
              <form className="liar-input" onSubmit={submit}>
                <input value={text} maxLength={20} placeholder="제시어는?" onChange={(e) => setText(e.target.value)} autoFocus />
                <button className="btn primary" disabled={!text.trim()}>
                  정답!
                </button>
              </form>
            </>
          ) : (
            <div className="turn-banner">{nameOf(view.liarId)}님(라이어)이 제시어를 추리 중…</div>
          )}
        </div>
      )}

      {view.over && (
        <div className="liar-panel center">
          <div>
            제시어: <b>{view.word}</b>
            {view.liarWord && (
              <>
                {' '}
                · 라이어의 단어: <b>{view.liarWord}</b>
              </>
            )}
          </div>
          {view.guessText && <div className="small muted">라이어의 답: "{view.guessText}"</div>}
        </div>
      )}
    </div>
  );
}
