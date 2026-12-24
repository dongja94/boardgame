import { useEffect, useState } from 'react';
import Modal from '../components/Modal.jsx';
import { Opponents, TurnBanner, cx } from './common.jsx';
import './royalletter.css';

function useSecondsLeft(deadline) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!deadline) return undefined;
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, [deadline]);
  return deadline ? Math.max(0, Math.ceil((deadline - now) / 1000)) : null;
}

function RoleCard({ card, roles, size, onClick, selected, disabled }) {
  const r = roles[card.v];
  return (
    <button type="button" className={cx('rl-card', `v${card.v}`, size, selected && 'sel', onClick && 'clickable')} onClick={onClick} disabled={disabled || !onClick}>
      <span className="rl-num">{card.v}</span>
      <span className="rl-emoji">{r.emoji}</span>
      <span className="rl-name">{r.name}</span>
      {size !== 'sm' && <span className="rl-text">{r.text}</span>}
    </button>
  );
}

export default function RoyalLetterBoard({ view, meId, act }) {
  const { roles } = view;
  const myTurn = view.currentPlayerId === meId && view.phase === 'play' && !view.over;
  const [sel, setSel] = useState(null); // { card, targetId }
  const secs = useSecondsLeft(view.phase === 'roundEnd' ? view.deadline : null);
  const nameOf = (id) => view.players.find((p) => p.id === id)?.name || '';

  function candidatesFor(card) {
    const role = roles[card.v];
    if (!role.target) return [];
    return view.players.filter((p) => !p.out && !p.protected && (role.target === 'any' || p.id !== meId));
  }

  function tapCard(card) {
    if (!myTurn) return;
    if (view.mustPlay7 && card.v !== 7) return;
    const role = roles[card.v];
    if (!role.target && card.v !== 8) {
      act({ type: 'play', cardId: card.id });
      return;
    }
    setSel({ card, targetId: null });
  }

  async function play(extra) {
    const s = sel;
    setSel(null);
    await act({ type: 'play', cardId: s.card.id, targetId: s.targetId ?? undefined, ...extra });
  }

  const cands = sel ? candidatesFor(sel.card) : [];
  const n = view.notice;

  return (
    <div className="board royalletter-board">
      <Opponents
        players={view.players}
        currentPlayerId={view.currentPlayerId}
        meId={meId}
        render={(p) => (
          <div className="rl-opp">
            <div>
              {'🔏'.repeat(p.seals) || <span className="muted">인장 0</span>}
              {p.protected && ' 🛡️'}
              {p.out && ' 💀'}
            </div>
            <div className="rl-discards">
              {p.discards.map((c) => (
                <span key={c.id} className={cx('rl-chip', `v${c.v}`, view.last?.pid === p.id && c === p.discards.at(-1) && 'last')}>
                  {c.v}
                </span>
              ))}
            </div>
          </div>
        )}
      />
      <TurnBanner view={view} meId={meId} extra={`${view.round}라운드 · 덱 ${view.deckCount}장 · 목표 🔏${view.target}`} />

      {view.phase === 'roundEnd' && view.roundResult && (
        <div className="rl-roundend">
          <b>🏅 {view.roundResult.winners.map(nameOf).join(', ')}님 라운드 승리!</b>
          <div className="rl-reveal">
            {view.roundResult.hands.map((h) => (
              <div key={h.id} className="rl-reveal-item">
                <span className="small">{nameOf(h.id)}</span>
                {h.card && <RoleCard card={h.card} roles={roles} size="sm" />}
              </div>
            ))}
          </div>
          {secs != null && <span className="muted small">{secs}초 뒤 다음 라운드</span>}
        </div>
      )}

      {n && (
        <div className="rl-notice">
          {n.type === 'peek' && (
            <>
              🔎 {n.targetName}님의 손패: <RoleCard card={n.card} roles={roles} size="sm" />
            </>
          )}
          {n.type === 'duel' && (
            <>
              ⚔️ 결투 — 나 <RoleCard card={n.mine} roles={roles} size="sm" /> vs {n.targetName} <RoleCard card={n.theirs} roles={roles} size="sm" />
            </>
          )}
          {n.type === 'swap' && (
            <>
              🤝 {n.targetName}님과 손패를 바꿨습니다. 받은 카드: <RoleCard card={n.card} roles={roles} size="sm" />
            </>
          )}
        </div>
      )}

      {view.faceUp?.length > 0 && (
        <div className="rl-faceup small muted">
          제외된 공개 카드:{' '}
          {view.faceUp.map((c) => (
            <span key={c.id} className={cx('rl-chip', `v${c.v}`)}>
              {c.v}
            </span>
          ))}
        </div>
      )}

      <details className="rl-table">
        <summary>📋 카드별 남은 장수 (버린 카드 제외)</summary>
        <table>
          <tbody>
            {Object.keys(view.composition).map((v) => (
              <tr key={v}>
                <td>
                  <span className={cx('rl-chip', `v${v}`)}>{v}</span>
                </td>
                <td>
                  {roles[v].emoji} {roles[v].name}
                </td>
                <td className="num">
                  {view.remaining[v]}/{view.composition[v]}
                </td>
                <td className="muted small">{roles[v].text}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>

      {view.myHand && (
        <div className="hand-area">
          {myTurn && <div className="rl-hint">{view.mustPlay7 ? '🔔 시종장을 반드시 내야 합니다' : '낼 카드를 고르세요'}</div>}
          <div className="rl-hand">
            {view.myHand.map((c) => (
              <RoleCard key={c.id} card={c} roles={roles} onClick={myTurn ? () => tapCard(c) : undefined} disabled={myTurn && view.mustPlay7 && c.v !== 7} />
            ))}
            {!view.myHand.length && <span className="muted">이번 라운드에서 탈락했습니다</span>}
          </div>
        </div>
      )}

      {sel && (
        <Modal title={`${roles[sel.card.v].emoji} ${roles[sel.card.v].name} 사용`} onClose={() => setSel(null)}>
          <p className="small muted">{roles[sel.card.v].text}</p>
          {!roles[sel.card.v].target ? (
            <>
              <p>⚠️ 이 카드를 내면 즉시 탈락합니다. 정말 낼까요?</p>
              <button className="btn danger" onClick={() => play({})}>
                내고 탈락하기
              </button>
            </>
          ) : cands.length === 0 ? (
            <>
              <p>대상으로 고를 수 있는 사람이 없습니다 (모두 보호 중). 효과 없이 냅니다.</p>
              <button className="btn primary" onClick={() => play({})}>
                그냥 내기
              </button>
            </>
          ) : (
            <>
              <div className="rl-pick-label">대상</div>
              <div className="rl-targets">
                {cands.map((p) => (
                  <button key={p.id} className={cx('btn', sel.targetId === p.id && 'primary')} onClick={() => setSel({ ...sel, targetId: p.id })}>
                    {p.id === meId ? '나 자신' : p.name}
                  </button>
                ))}
              </div>
              {sel.card.v === 1 ? (
                <>
                  <div className="rl-pick-label">숫자 추측</div>
                  <div className="rl-guess">
                    {[2, 3, 4, 5, 6, 7, 8].map((g) => (
                      <button key={g} className="btn" disabled={!sel.targetId} onClick={() => play({ guess: g })}>
                        <b>{g}</b>
                        <small>{roles[g].name}</small>
                      </button>
                    ))}
                  </div>
                </>
              ) : (
                <button className="btn primary" disabled={!sel.targetId} onClick={() => play({})}>
                  내기
                </button>
              )}
            </>
          )}
        </Modal>
      )}
    </div>
  );
}
