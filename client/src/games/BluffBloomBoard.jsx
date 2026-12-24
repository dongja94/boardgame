import { useEffect, useState } from 'react';
import { Opponents, TurnBanner, cx } from './common.jsx';
import './bluffbloom.css';

const ICON = { F: '🌸', T: '🌵' };

function useLeft(deadline) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!deadline) return;
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, [deadline]);
  return deadline ? Math.max(0, Math.ceil((deadline - now) / 1000)) : null;
}

function Pile({ p, isMe, myStack, canFlip, onFlip, isBidder }) {
  // 아래 → 위 순서로 그리기. 위에서부터 flipped 장이 공개됨
  const items = [];
  for (let i = 0; i < p.stackCount; i++) {
    const fromTop = p.stackCount - 1 - i;
    const open = fromTop < p.flipped ? p.revealed[fromTop] : null;
    const mine = isMe && myStack ? myStack[i] : null;
    items.push(
      <div key={i} className={cx('bluffbloom-disc', open && 'open', open === 'T' && 'thorn')} style={{ bottom: i * 7 }}>
        {open ? ICON[open] : mine ? <span className="bluffbloom-peek">{ICON[mine]}</span> : ''}
      </div>,
    );
  }
  const Tag = canFlip ? 'button' : 'div';
  return (
    <Tag className={cx('bluffbloom-pile', canFlip && 'flippable', isMe && 'me', p.out && 'out', isBidder && 'bidder')} onClick={canFlip ? onFlip : undefined}>
      <div className="bluffbloom-pile-name">
        {p.name}
        {isMe && ' (나)'}
      </div>
      <div className="bluffbloom-stack" style={{ height: 44 + Math.max(0, p.stackCount - 1) * 7 }}>
        {p.stackCount === 0 && <div className="bluffbloom-empty">{p.out ? '탈락' : p.sitOut ? '💤 쉼' : '—'}</div>}
        {items}
      </div>
      <div className="bluffbloom-pile-info">
        {p.stackCount}장{p.flipped > 0 && ` · ${p.flipped}장 공개`}
      </div>
      {canFlip && <div className="bluffbloom-tap">👆 뒤집기</div>}
    </Tag>
  );
}

export default function BluffBloomBoard({ view, meId, act }) {
  const me = view.players.find((p) => p.id === meId);
  const myTurn = view.currentPlayerId === meId && me && !me.out;
  const hand = view.me?.hand || { F: 0, T: 0 };
  const handCount = hand.F + hand.T;
  const total = view.totalPlaced;
  const bid = view.bid;
  const left = useLeft(view.deadline);
  const nameOf = (id) => view.players.find((p) => p.id === id)?.name || '?';
  const flipsNeeded = bid ? bid.high - view.flips.length : 0;

  const canPlace =
    me && !me.out && !me.sitOut && handCount > 0 && ((view.phase === 'place' && !me.placed) || (view.phase === 'play' && myTurn));
  const minBid = view.phase === 'bid' && bid ? bid.high + 1 : 1;
  const canBid = myTurn && (view.phase === 'play' || view.phase === 'bid');
  const nums = [];
  for (let n = minBid; n <= total; n++) nums.push(n);

  let status;
  if (view.over) status = view.over.message;
  else if (view.phase === 'place') {
    const waiting = view.players.filter((p) => !p.out && !p.sitOut && !p.placed).length;
    status =
      me && me.sitOut
        ? '💤 이번 라운드는 쉬는 중입니다 (다음 라운드부터 참여)'
        : me && !me.out && !me.placed
          ? '받침 1장을 골라 엎어 놓으세요'
          : `다른 사람이 놓기를 기다리는 중… (${waiting}명)`;
  } else if (view.phase === 'wait') status = '💤 참여할 수 있는 사람이 2명 이상 될 때까지 기다리는 중…';
  else if (view.phase === 'play') status = myTurn ? (handCount ? '받침을 더 놓거나 숫자를 불러 도전하세요' : '손에 받침이 없어요. 숫자를 불러 도전해야 합니다') : '';
  else if (view.phase === 'bid') status = `최고 입찰: ${nameOf(bid.bidder)} ${bid.high}장${bid.passed.length ? ` · 포기: ${bid.passed.map(nameOf).join(', ')}` : ''}`;
  else if (view.phase === 'flip')
    status = myTurn ? `다른 사람의 더미를 탭해서 뒤집으세요 (앞으로 ${flipsNeeded}장)` : `${nameOf(bid.bidder)}님이 뒤집는 중… (앞으로 ${flipsNeeded}장)`;
  else if (view.phase === 'result' && view.lastResult) {
    const r = view.lastResult;
    status = r.success
      ? `🌸 ${nameOf(r.challenger)}님 도전 성공! (${r.n}장)`
      : `🌵 ${nameOf(r.challenger)}님 실패 — ${r.thornOwner === r.challenger ? '자기' : `${nameOf(r.thornOwner)}님의`} 가시! 받침 1장을 잃었습니다`;
  }

  return (
    <div className="board bluffbloom-board">
      <Opponents
        players={view.players}
        currentPlayerId={view.currentPlayerId}
        meId={meId}
        render={(p) => (
          <div className="opp-info">
            {p.out ? '💀 탈락' : `받침 ${p.coasters}장`}
            {p.sitOut && !p.out && ' · 쉼'} · {'🏅'.repeat(p.wins)}
            {p.wins === 0 && <span className="muted">성공 0</span>}
          </div>
        )}
      />
      {view.currentPlayerId ? (
        <TurnBanner view={view} meId={meId} extra={`${view.round}라운드`} />
      ) : (
        <div className="turn-banner">{view.round}라운드{left !== null && view.phase === 'result' ? ` · ${left}초 후 다음 라운드` : ''}</div>
      )}

      <div className={cx('bluffbloom-status', view.phase === 'result' && (view.lastResult?.success ? 'win' : 'lose'))}>
        {status}
        {view.phase !== 'place' && !view.over && <span className="muted small"> · 놓인 받침 {total}장</span>}
      </div>

      <div className="bluffbloom-table">
        {view.players.map((p) => (
          <Pile
            key={p.id}
            p={p}
            isMe={p.id === meId}
            myStack={view.me?.stack}
            isBidder={bid?.bidder === p.id && (view.phase === 'bid' || view.phase === 'flip')}
            canFlip={view.phase === 'flip' && myTurn && p.id !== meId && p.flipped < p.stackCount}
            onFlip={() => act({ type: 'flip', target: p.id })}
          />
        ))}
      </div>

      {view.flips.length > 0 && (
        <div className="bluffbloom-flips">
          뒤집은 받침:{' '}
          {view.flips.map((f, i) => (
            <span key={i} className={cx('bluffbloom-flip', f.kind === 'T' && 'thorn')} title={nameOf(f.pid)}>
              {ICON[f.kind]}
              <small>{nameOf(f.pid)}</small>
            </span>
          ))}
        </div>
      )}

      {canBid && nums.length > 0 && (
        <div className="bluffbloom-controls">
          <div className="bluffbloom-label">{view.phase === 'play' ? '🎯 도전 시작: 몇 장을 뒤집을까요?' : '⬆️ 더 높은 숫자를 부르거나 포기하세요'}</div>
          <div className="bluffbloom-nums">
            {nums.map((n) => (
              <button key={n} className="btn sm bluffbloom-num" onClick={() => act({ type: 'bid', n })}>
                {n}
              </button>
            ))}
            {view.phase === 'bid' && (
              <button className="btn sm danger" onClick={() => act({ type: 'pass' })}>
                포기
              </button>
            )}
          </div>
        </div>
      )}
      {canBid && view.phase === 'bid' && nums.length === 0 && (
        <div className="bluffbloom-controls">
          <button className="btn danger" onClick={() => act({ type: 'pass' })}>
            포기
          </button>
        </div>
      )}

      {me && view.me && !me.out && (
        <div className="bluffbloom-hand">
          <div className="bluffbloom-label">내 손 받침 {handCount}장 {canPlace && '— 탭해서 엎어 놓기'}</div>
          <div className="bluffbloom-hand-row">
            {['F', 'T'].map((k) => (
              <button
                key={k}
                className={cx('bluffbloom-coaster', k === 'T' && 'thorn', canPlace && hand[k] > 0 && 'ready')}
                disabled={!canPlace || hand[k] === 0}
                onClick={() => act({ type: 'place', kind: k })}
              >
                <span className="bluffbloom-coaster-icon">{ICON[k]}</span>
                <span>
                  {k === 'F' ? '꽃' : '가시'} × {hand[k]}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
