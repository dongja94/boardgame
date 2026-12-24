import { cx } from './common.jsx';
import './telepathy.css';

const REWARD_LABEL = { life: '❤️', star: '⭐' };

export default function TelepathyBoard({ view, meId, act }) {
  const me = view.players.find((p) => p.id === meId);
  const nameOf = (id) => view.players.find((p) => p.id === id)?.name ?? '?';
  const hand = view.myHand || [];
  const playing = view.phase === 'play';
  const myStar = view.starVotes.includes(meId);
  const ev = view.lastEvent;
  const reward = view.rewards[view.level];

  let eventText = null;
  if (ev?.type === 'mistake')
    eventText = `❌ 실수! ${ev.discarded.map((d) => `${nameOf(d.id)}: ${d.values.join(', ')}`).join(' / ')} 버림`;
  else if (ev?.type === 'away')
    eventText = `💤 자리 비움: ${ev.discarded.map((d) => `${nameOf(d.id)}: ${d.values.join(', ')}`).join(' / ')} 버림`;
  else if (ev?.type === 'star') eventText = `⭐ 동시 버리기: ${ev.discarded.map((d) => `${nameOf(d.id)} ${d.values[0]}`).join(', ')}`;

  return (
    <div className="board telepathy-board">
      <div className="telepathy-status">
        <span className="telepathy-level">
          레벨 <b>{view.level}</b>/{view.target}
          {reward && <span className="small muted"> (클리어 보상 {REWARD_LABEL[reward]})</span>}
        </span>
        <span>
          <span className="telepathy-res">{'❤️'.repeat(Math.max(0, view.lives))}</span>
          <span className="telepathy-res">{'⭐'.repeat(view.stars)}</span>
        </span>
      </div>

      <div className="telepathy-players">
        {view.players.map((p) => (
          <div
            key={p.id}
            className={cx('telepathy-player', p.id === meId && 'me', view.lastPlay?.by === p.id && playing && 'last')}
          >
            <div className="telepathy-pname">
              {p.name}
              {p.id === meId && ' (나)'}
            </div>
            <div className="telepathy-pinfo">
              {view.phase === 'ready' ? (p.ready ? '✅ 준비' : '⏳') : `🂠 ${p.count}장`}
              {view.starVotes.includes(p.id) && ' ⭐'}
            </div>
          </div>
        ))}
      </div>

      <div className={cx('telepathy-center', ev?.type === 'mistake' && 'mistake')}>
        {view.phase === 'ready' ? (
          <div className="telepathy-ready-msg">
            <div className="telepathy-big-label">레벨 {view.level}</div>
            <div className="muted">각자 {view.level}장 · 모두 준비하면 시작</div>
          </div>
        ) : view.lastPlay ? (
          <>
            <div className="telepathy-last" key={view.pile.length}>
              {view.lastPlay.value}
            </div>
            <div className="small">{nameOf(view.lastPlay.by)}님이 냄</div>
          </>
        ) : (
          <div className="telepathy-ready-msg muted">숨을 고르고… 가장 작은 카드부터!</div>
        )}
        {eventText && <div className="telepathy-event small">{eventText}</div>}
        {playing && view.pile.length > 1 && (
          <div className="telepathy-pile small muted">{view.pile.map((c) => c.value).join(' · ')}</div>
        )}
      </div>

      {me && !view.over && (
        <div className="telepathy-me">
          <div className="telepathy-hand">
            {hand.length ? (
              hand.map((v, i) => (
                <span key={v} className={cx('telepathy-card', i === 0 && 'next')}>
                  {v}
                </span>
              ))
            ) : (
              <span className="muted small">{view.phase === 'ready' ? '' : '내 카드를 모두 냈어요'}</span>
            )}
          </div>

          {view.phase === 'ready' ? (
            <button
              className={cx('btn lg telepathy-main', me.ready ? '' : 'primary')}
              onClick={() => act({ type: 'ready', value: !me.ready })}
            >
              {me.ready ? '준비 취소' : '🙏 준비'}
            </button>
          ) : (
            <>
              <button className="btn primary lg telepathy-main" disabled={!hand.length} onClick={() => act({ type: 'play', value: hand[0] })}>
                {hand.length ? `${hand[0]} 내기` : '대기'}
              </button>
              <button
                className={cx('btn sm', myStar ? 'warn' : 'ghost')}
                disabled={view.stars <= 0 && !myStar}
                onClick={() => act({ type: 'star', value: !myStar })}
              >
                ⭐ 동시 버리기 {myStar ? '취소' : '제안'} ({view.starVotes.length}/{view.players.length})
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
