import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import TopBar from '../components/TopBar.jsx';
import Modal from '../components/Modal.jsx';
import RulesModal from '../components/RulesModal.jsx';
import AuthModal from '../components/AuthModal.jsx';
import { useAuth, useGames } from '../lib/context.jsx';
import { BOARDS } from '../games/GameView.jsx';
import { api, getClientId } from '../lib/api.js';

const CATEGORIES = [
  ['all', '전체'],
  ['board', '♟️ 보드·전략'],
  ['card', '🃏 카드·타일'],
  ['party', '🎉 파티'],
];

export default function Home() {
  const { games: allGames, error } = useGames();
  // 이 클라이언트(특히 설치된 앱)가 화면을 가진 게임만 보여준다
  const games = allGames?.filter((g) => BOARDS[g.id]);
  const { user, stats } = useAuth();
  const [selected, setSelected] = useState(null);
  const [rules, setRules] = useState(null);
  const [code, setCode] = useState('');
  const [cat, setCat] = useState('all');
  const navigate = useNavigate();

  function joinByCode(e) {
    e.preventDefault();
    const m = /([A-Za-z0-9]{6})\/?$/.exec(code.trim());
    if (m) navigate(`/room/${m[1].toUpperCase()}`);
  }

  const statOf = (id) => stats.find((s) => s.gameId === id);

  return (
    <div className="page">
      <TopBar />
      <main className="home">
        <section className="hero">
          <h1>친구들과 함께하는 보드게임</h1>
          <p>게임을 고르고 방을 만든 뒤 링크를 보내면 바로 함께 플레이할 수 있어요. 채팅과 음성통화도 됩니다.</p>
          <form className="join-code" onSubmit={joinByCode}>
            <input
              placeholder="방 코드 또는 초대 링크 붙여넣기"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              aria-label="방 코드"
            />
            <button className="btn">입장</button>
          </form>
        </section>

        <h2 className="section-title">게임 선택</h2>
        <div className="cat-tabs" role="tablist">
          {CATEGORIES.map(([id, label]) => {
            const n = id === 'all' ? games?.length : games?.filter((g) => g.category === id).length;
            if (id !== 'all' && !n) return null;
            return (
              <button key={id} role="tab" aria-selected={cat === id} className={`cat-tab${cat === id ? ' on' : ''}`} onClick={() => setCat(id)}>
                {label}
                {n ? <span className="cat-n">{n}</span> : null}
              </button>
            );
          })}
        </div>
        {error && <div className="form-error">게임 목록을 불러오지 못했습니다: {error}</div>}
        {!games && !error && <div className="muted">불러오는 중…</div>}
        <div className="game-grid">
          {games?.filter((g) => cat === 'all' || g.category === cat).map((g) => {
            const st = user && statOf(g.id);
            return (
              <div key={g.id} className="game-card">
                <div className="game-emoji">{g.emoji}</div>
                <h3>{g.name}</h3>
                <p className="muted">{g.description}</p>
                <div className="game-meta">
                  <span>👥 {g.minPlayers === g.maxPlayers ? g.minPlayers : `${g.minPlayers}~${g.maxPlayers}`}명</span>
                  {st && (
                    <span>
                      🏆 {st.won}승 / {st.played}판
                    </span>
                  )}
                </div>
                <div className="game-actions">
                  <button className="btn ghost sm" onClick={() => setRules(g)}>
                    규칙
                  </button>
                  <button className="btn primary" onClick={() => setSelected(g)}>
                    방 만들기
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </main>
      {selected && <CreateRoomModal game={selected} onClose={() => setSelected(null)} />}
      {rules && <RulesModal game={rules} onClose={() => setRules(null)} />}
    </div>
  );
}

function CreateRoomModal({ game, onClose }) {
  const { user, token, guestName, setGuestName } = useAuth();
  const navigate = useNavigate();
  const [name, setName] = useState(guestName);
  const [title, setTitle] = useState('');
  const [maxPlayers, setMaxPlayers] = useState(game.defaultMaxPlayers);
  const [options, setOptions] = useState(() => Object.fromEntries(game.options.map((o) => [o.key, o.default])));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [showAuth, setShowAuth] = useState(false);

  const counts = [];
  for (let n = Math.max(game.minPlayers, 1); n <= game.maxPlayers; n++) counts.push(n);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const body = { gameId: game.id, name: title, maxPlayers, options };
      if (!user) {
        if (!name.trim()) throw new Error('게임에서 사용할 이름을 입력하세요');
        setGuestName(name);
        body.guestName = name.trim();
        body.clientId = getClientId();
      }
      const r = await api('/api/rooms', { method: 'POST', body, token });
      navigate(`/room/${r.roomId}`);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <Modal title={`${game.emoji} ${game.name} 방 만들기`} onClose={onClose}>
      <form className="form" onSubmit={submit}>
        {user ? (
          <div className="info-box">
            👤 <b>{user.nickname}</b> (회원)으로 방을 만듭니다.
          </div>
        ) : (
          <>
            <label>
              내 이름 (게스트)
              <input value={name} onChange={(e) => setName(e.target.value)} maxLength={16} placeholder="예: 철수" autoFocus />
            </label>
            <div className="muted small">
              또는{' '}
              <button type="button" className="link" onClick={() => setShowAuth(true)}>
                로그인 / 회원가입
              </button>
              하고 전적을 남기세요.
            </div>
          </>
        )}
        <label>
          방 이름 (선택)
          <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={40} placeholder={`${user?.nickname || name || '나'}님의 ${game.name}`} />
        </label>
        <label>
          최대 인원
          <select value={maxPlayers} onChange={(e) => setMaxPlayers(Number(e.target.value))}>
            {counts.map((n) => (
              <option key={n} value={n}>
                {n}명
              </option>
            ))}
          </select>
        </label>
        {game.options.map((o) => (
          <label key={o.key}>
            {o.label}
            <select
              value={String(options[o.key])}
              onChange={(e) => {
                const c = o.choices.find((x) => String(x.value) === e.target.value);
                setOptions((prev) => ({ ...prev, [o.key]: c.value }));
              }}
            >
              {o.choices.map((c) => (
                <option key={String(c.value)} value={String(c.value)}>
                  {c.label}
                </option>
              ))}
            </select>
          </label>
        ))}
        {error && <div className="form-error">{error}</div>}
        <button className="btn primary" disabled={busy}>
          {busy ? '만드는 중…' : '방 만들기'}
        </button>
      </form>
      {showAuth && <AuthModal onClose={() => setShowAuth(false)} />}
    </Modal>
  );
}
