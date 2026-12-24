import { useEffect, useRef, useState } from 'react';
import { Opponents, TurnBanner, cx } from './common.jsx';
import './citytycoon.css';

const N = 32;
const DIE = ['', '⚀', '⚁', '⚂', '⚃', '⚄', '⚅'];
const LEVEL_ICON = ['', '🏠', '🏘️', '🏢', '🏨'];
const SPECIAL_ICON = { start: '🏁', island: '🏝️', festival: '🎉', airport: '✈️', chance: '🍀', tax: '🧾', park: '🌳' };
const SPECIAL_DESC = {
  start: (k) => `지나가거나 도착하면 월급 ${k.salary}만을 받습니다.`,
  island: (k) => `도착하면 갇힙니다. 더블이 나오거나 3턴이 지나면 탈출합니다. 보석금 ${k.bail}만이나 무료 탈출권으로 바로 나올 수 있습니다.`,
  festival: () => '도착하면 내 도시 하나를 골라 축제를 엽니다. 그 도시 통행료가 2배가 됩니다 (다음 축제 전까지).',
  airport: (k) => `도착하면 다음 차례에 ${k.airportFee}만을 내고 원하는 칸으로 날아갈 수 있습니다.`,
  chance: () => '행운 카드를 한 장 뽑습니다.',
  tax: () => '세금을 냅니다. 모인 세금은 시민 공원 기금에 쌓입니다.',
  park: () => '도착하면 쌓인 시민 공원 기금을 모두 받습니다.',
};
const CARD_ICON = {
  moveTo: '🧭', step: '👣', island: '🏝️', gain: '💰', collect: '🎂', perCity: '📈', pay: '🚓',
  repair: '🔧', audit: '💼', escape: '🗝️', shield: '🛡️', halfFund: '🎁',
};

/** 칸 번호 → 9x9 격자 좌표 (0 = 오른쪽 아래, 왼쪽 → 위 → 오른쪽 → 아래) */
function gridPos(i) {
  if (i <= 8) return { r: 8, c: 8 - i };
  if (i <= 16) return { r: 8 - (i - 8), c: 0 };
  if (i <= 24) return { r: 0, c: i - 16 };
  return { r: i - 24, c: 8 };
}
const isCorner = (i) => i % 8 === 0;
const money = (n) => `${n.toLocaleString('ko-KR')}만`;

function useAnimatedPositions(view) {
  const target = () => Object.fromEntries(view.players.map((p) => [p.id, p.pos]));
  const [shown, setShown] = useState(target);
  const lastN = useRef(view.lastMove?.n ?? null);
  useEffect(() => {
    const tgt = target();
    const lm = view.lastMove;
    if (!lm || lm.n === lastN.current || !lm.segs?.length) {
      lastN.current = lm?.n ?? null;
      setShown(tgt);
      return undefined;
    }
    lastN.current = lm.n;
    const frames = [];
    for (const seg of lm.segs) {
      if (seg.kind === 'walk' && seg.steps) {
        const dir = Math.sign(seg.steps);
        for (let k = 1; k <= Math.abs(seg.steps); k++) frames.push((((seg.from + dir * k) % N) + N) % N);
      } else frames.push(seg.to);
    }
    if (frames.length > 40) frames.splice(0, frames.length - 40);
    setShown({ ...tgt, [lm.pid]: lm.segs[0].from });
    let k = 0;
    let timer;
    const step = () => {
      if (k >= frames.length) return;
      const pos = frames[k++];
      setShown((cur) => ({ ...cur, [lm.pid]: pos }));
      timer = setTimeout(step, 160);
    };
    timer = setTimeout(step, 550);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view.lastMove?.n, view.players.map((p) => `${p.id}:${p.pos}`).join(',')]);
  return shown;
}

function useDiceRoll(lastRoll) {
  const [face, setFace] = useState(null);
  const seen = useRef(lastRoll?.n ?? null);
  useEffect(() => {
    if (!lastRoll || lastRoll.n === seen.current) return undefined;
    seen.current = lastRoll.n;
    const iv = setInterval(() => setFace([1 + Math.floor(Math.random() * 6), 1 + Math.floor(Math.random() * 6)]), 70);
    const t = setTimeout(() => {
      clearInterval(iv);
      setFace(null);
    }, 520);
    return () => {
      clearInterval(iv);
      clearTimeout(t);
      setFace(null);
    };
  }, [lastRoll?.n]);
  return face;
}

function CellDetail({ view, cell, onClose, canFly, onFly }) {
  const owner = cell.owner ? view.players.find((p) => p.id === cell.owner) : null;
  const group = cell.type === 'city' ? view.groups[cell.group] : null;
  return (
    <div className="ct-modal-backdrop" onClick={onClose}>
      <div className="ct-modal" onClick={(e) => e.stopPropagation()}>
        <div className="ct-modal-head" style={{ '--gc': group?.color || '#64748b' }}>
          <span className="ct-modal-title">
            {cell.type === 'city' ? '' : `${SPECIAL_ICON[cell.type]} `}
            {cell.name}
          </span>
          {group && <span className="ct-modal-group">{group.name}</span>}
        </div>
        {cell.type === 'city' ? (
          <>
            <div className="ct-modal-row">
              <span>땅값</span>
              <b>{money(cell.price)}</b>
            </div>
            <div className="ct-modal-row">
              <span>소유자</span>
              <b>
                {owner ? (
                  <>
                    <span className="ct-dot" style={{ background: owner.color }} /> {owner.name}
                  </>
                ) : (
                  '없음'
                )}
              </b>
            </div>
            {owner && (
              <div className="ct-modal-row">
                <span>현재 통행료</span>
                <b className="ct-gold">
                  {money(cell.toll)}
                  {cell.fullSet && ' (독점 ×2)'}
                  {view.festival === cell.index && ' (축제 ×2)'}
                </b>
              </div>
            )}
            <table className="ct-table">
              <thead>
                <tr>
                  <th>단계</th>
                  <th>건설비</th>
                  <th>통행료</th>
                </tr>
              </thead>
              <tbody>
                {view.levelNames.map((nm, l) => (
                  <tr key={l} className={cx(owner && cell.level === l && 'cur')}>
                    <td>
                      {LEVEL_ICON[l]} {nm}
                    </td>
                    <td>{l ? money(cell.buildCosts[l]) : money(cell.price)}</td>
                    <td>{money(cell.tolls[l])}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="ct-modal-note">
              독점(같은 지역 모두 소유) 시 통행료 2배 · 인수가 {cell.takeover ? money(cell.takeover) : '불가 (호텔)'} · 매각가 {money(Math.floor(cell.value / 10) * 5)}
            </p>
          </>
        ) : (
          <p className="ct-modal-note">
            {SPECIAL_DESC[cell.type]?.(view.consts)}
            {cell.type === 'tax' && (cell.tax === 'flat' ? ` (${money(cell.amount)})` : ' (총자산의 10%, 최소 50만)')}
            {cell.type === 'park' && ` 현재 기금: ${money(view.fund)}`}
          </p>
        )}
        <div className="ct-modal-actions">
          {canFly && (
            <button className="btn primary" onClick={onFly}>
              ✈️ 여기로 날아가기 ({money(view.consts.airportFee)})
            </button>
          )}
          <button className="btn ghost" onClick={onClose}>
            닫기
          </button>
        </div>
      </div>
    </div>
  );
}

function ActionPanel({ view, me, act, myTurn }) {
  const o = view.opts;
  const cur = view.players.find((p) => p.id === view.currentPlayerId);
  if (view.over || !cur) return null;
  const landed = view.ctx.landed != null ? view.cells[view.ctx.landed] : null;

  if (!myTurn) {
    let msg = `${cur.name}님이 주사위를 굴릴 차례입니다.`;
    if (view.phase === 'act') msg = `${cur.name}님이 ${landed?.name ?? ''}에서 행동을 고르는 중…`;
    if (view.phase === 'debt') msg = `${cur.name}님이 ${money(view.debt?.amount || 0)}을 갚기 위해 도시를 매각하는 중…`;
    return <div className="ct-panel muted">{msg}</div>;
  }

  if (view.phase === 'roll') {
    return (
      <div className="ct-panel">
        {me.island > 0 && <div className="ct-panel-msg">🏝️ 휴양섬에서 쉬는 중 (최대 {me.island}턴) — 더블이 나오면 탈출!</div>}
        {o.fly && <div className="ct-panel-msg">✈️ 판에서 칸을 눌러 비행할 곳을 고르거나, 그냥 주사위를 굴리세요.</div>}
        {view.ctx.doubles > 0 && <div className="ct-panel-msg">🎲 더블! 한 번 더 굴립니다 ({view.ctx.doubles}연속)</div>}
        <div className="ct-btns">
          <button className="btn primary lg" onClick={() => act({ type: 'roll' })}>
            🎲 주사위 굴리기
          </button>
          {me.island > 0 && (
            <button className="btn warn" disabled={!o.bail} onClick={() => act({ type: 'bail' })}>
              💰 보석금 {money(view.consts.bail)}
            </button>
          )}
          {o.ticket && (
            <button className="btn" onClick={() => act({ type: 'ticket' })}>
              🗝️ 무료 탈출권
            </button>
          )}
        </div>
      </div>
    );
  }

  if (view.phase === 'debt') {
    const need = view.debt.amount;
    return (
      <div className="ct-panel debt">
        <div className="ct-panel-msg">
          💸 <b>{money(need)}</b>을 내야 합니다 (현금 {money(me.cash)}). 팔 도시를 고르세요 — 반값에 은행에 매각됩니다.
        </div>
        <div className="ct-btns wrap">
          {o.sell.map((x) => {
            const c = view.cells[x.cell];
            return (
              <button key={x.cell} className="btn sm" onClick={() => act({ type: 'sell', cell: x.cell })}>
                <span className="ct-band-chip" style={{ background: view.groups[c.group].color }} />
                {c.name} {LEVEL_ICON[c.level]} +{money(x.value)}
              </button>
            );
          })}
        </div>
        <div className="ct-btns">
          <button
            className="btn danger sm"
            onClick={() => {
              if (confirm('정말 파산을 선언할까요? 모든 도시를 잃고 게임에서 빠집니다.')) act({ type: 'bankrupt' });
            }}
          >
            💥 파산 선언
          </button>
        </div>
      </div>
    );
  }

  // act
  return (
    <div className="ct-panel">
      {landed && (
        <div className="ct-panel-msg">
          📍 {landed.type === 'city' ? '' : SPECIAL_ICON[landed.type]} <b>{landed.name}</b>
          {landed.type === 'city' && !landed.owner && ` · 땅값 ${money(landed.price)}`}
          {landed.type === 'city' && landed.owner === me.id && ` · 내 도시 (${view.levelNames[landed.level]})`}
        </div>
      )}
      <div className="ct-btns wrap">
        {o.buy && (
          <button className="btn primary" disabled={!o.buy.can} onClick={() => act({ type: 'buy' })}>
            🏷️ 구매 {money(o.buy.price)}
          </button>
        )}
        {o.build.map((b) => (
          <button key={b.level} className="btn" disabled={!b.can} onClick={() => act({ type: 'build', level: b.level })}>
            {LEVEL_ICON[b.level]} {view.levelNames[b.level]}까지 {money(b.cost)}
          </button>
        ))}
        {o.takeover && (
          <button
            className="btn warn"
            disabled={!o.takeover.can}
            onClick={() => {
              if (confirm(`${money(o.takeover.price)}에 이 도시를 인수할까요?`)) act({ type: 'takeover' });
            }}
          >
            🤝 인수 {money(o.takeover.price)}
          </button>
        )}
      </div>
      {o.festival.length > 0 && (
        <>
          <div className="ct-panel-msg">🎊 축제를 열 도시를 고르세요 (통행료 2배)</div>
          <div className="ct-btns wrap">
            {o.festival.map((i) => (
              <button key={i} className={cx('btn sm', view.festival === i && 'primary')} onClick={() => act({ type: 'festival', cell: i })}>
                🎉 {view.cells[i].name}
              </button>
            ))}
          </div>
        </>
      )}
      <div className="ct-btns">
        <button className="btn primary" onClick={() => act({ type: 'endTurn' })}>
          {view.ctx.again ? '🎲 한 번 더 굴리러 가기' : '✅ 턴 종료'}
        </button>
      </div>
    </div>
  );
}

export default function CityTycoonBoard({ view, meId, act }) {
  const [detail, setDetail] = useState(null);
  const shown = useAnimatedPositions(view);
  const rollingFace = useDiceRoll(view.lastRoll);
  const me = view.players.find((p) => p.id === meId);
  const myTurn = !!me && !view.over && view.currentPlayerId === meId;
  const colorOf = Object.fromEntries(view.players.map((p) => [p.id, p.color]));
  const away = new Set(view.away || []);
  const roller = view.lastRoll ? view.players.find((p) => p.id === view.lastRoll.pid) : null;
  const cardBy = view.lastCard ? view.players.find((p) => p.id === view.lastCard.pid) : null;
  const dice = rollingFace || (view.lastRoll ? [view.lastRoll.d1, view.lastRoll.d2] : null);
  const detailCell = detail != null ? view.cells[detail] : null;
  const canFly = myTurn && view.phase === 'roll' && view.opts.fly && detail != null && detail !== 24;

  const tokensAt = {};
  for (const p of view.players) {
    if (p.bankrupt) continue;
    const pos = shown[p.id] ?? p.pos;
    (tokensAt[pos] ||= []).push(p);
  }

  let extra = null;
  if (myTurn) {
    extra = { roll: '주사위를 굴리세요', act: '행동을 고르고 턴을 끝내세요', debt: '도시를 매각해 빚을 갚으세요' }[view.phase];
  }

  return (
    <div className="board citytycoon-board">
      <Opponents
        players={view.players}
        currentPlayerId={view.currentPlayerId}
        meId={meId}
        render={(p) => (
          <div className="opp-info ct-opp">
            <span className="ct-dot" style={{ background: p.color }} />
            {p.bankrupt ? (
              <span>파산</span>
            ) : (
              <>
                <span>💵{money(p.cash)}</span>
                <span className="muted">총 {money(p.assets)}</span>
                {p.island > 0 && <span title="휴양섬">🏝️</span>}
                {p.airport && <span title="공항">✈️</span>}
                {p.escapeTickets > 0 && <span title="무료 탈출권">🗝️{p.escapeTickets > 1 ? p.escapeTickets : ''}</span>}
                {p.tollShields > 0 && <span title="통행료 면제권">🛡️{p.tollShields > 1 ? p.tollShields : ''}</span>}
              </>
            )}
          </div>
        )}
      />
      <TurnBanner view={view} meId={meId} extra={extra} />

      <div className="ct-wrap">
        <div className="ct-grid">
          {view.cells.map((cell, i) => {
            const { r, c } = gridPos(i);
            const city = cell.type === 'city';
            const ownerColor = city && cell.owner ? colorOf[cell.owner] : null;
            const flyable = myTurn && view.phase === 'roll' && view.opts.fly && i !== 24;
            return (
              <button
                key={i}
                type="button"
                className={cx(
                  'ct-cell',
                  `ct-t-${cell.type}`,
                  isCorner(i) && 'corner',
                  ownerColor && 'owned',
                  view.ctx.landed === i && !view.over && 'landed',
                  flyable && 'flyable',
                )}
                style={{
                  gridRow: r + 1,
                  gridColumn: c + 1,
                  '--gc': city ? view.groups[cell.group].color : undefined,
                  '--oc': ownerColor || undefined,
                }}
                onClick={() => setDetail(i)}
                aria-label={cell.name}
              >
                {city && <span className="ct-band" />}
                {!city && <span className="ct-icon">{SPECIAL_ICON[cell.type]}</span>}
                <span className="ct-name">{cell.short}</span>
                {city && cell.owner && <span className="ct-lv">{LEVEL_ICON[cell.level] || '🚩'}</span>}
                {view.festival === i && <span className="ct-fest">🎉</span>}
                {tokensAt[i] && (
                  <span className="ct-tokens">
                    {tokensAt[i].map((p) => (
                      <span
                        key={p.id}
                        className={cx('ct-token', p.id === view.currentPlayerId && 'cur', p.id === meId && 'me', away.has(p.id) && 'away')}
                        style={{ background: p.color }}
                        title={p.name}
                      />
                    ))}
                  </span>
                )}
              </button>
            );
          })}

          <div className="ct-center">
            <div className="ct-center-top">
              <span>
                라운드 {view.round}
                {view.roundLimit ? `/${view.roundLimit}` : ''}
              </span>
              <span>🌳 기금 {money(view.fund)}</span>
            </div>
            <div className={cx('ct-dice', rollingFace && 'rolling')}>
              {dice ? (
                <>
                  <span className="ct-die">{DIE[dice[0]]}</span>
                  <span className="ct-die">{DIE[dice[1]]}</span>
                </>
              ) : (
                <span className="ct-die idle">🎲</span>
              )}
            </div>
            {roller && !rollingFace && (
              <div className="ct-roll-info">
                <span className="ct-dot" style={{ background: roller.color }} /> {roller.name}: {view.lastRoll.d1 + view.lastRoll.d2}
                {view.lastRoll.d1 === view.lastRoll.d2 && ' 더블!'}
              </div>
            )}
            {view.lastCard && (
              <div className="ct-card" key={view.lastCard.n}>
                <div className="ct-card-head">
                  🍀 행운 카드{cardBy ? ` · ${cardBy.name}` : ''}
                </div>
                <div className="ct-card-text">
                  {CARD_ICON[view.lastCard.kind]} {view.lastCard.text}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {me && <ActionPanel view={view} me={me} act={act} myTurn={myTurn} />}

      {detailCell && (
        <CellDetail
          view={view}
          cell={detailCell}
          onClose={() => setDetail(null)}
          canFly={canFly}
          onFly={async () => {
            const to = detail;
            setDetail(null);
            await act({ type: 'fly', to });
          }}
        />
      )}
    </div>
  );
}
