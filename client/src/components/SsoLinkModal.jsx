import { useState } from 'react';
import Modal from './Modal.jsx';
import { useAuth } from '../lib/context.jsx';
import { toast } from './Toast.jsx';

/** 처음 Begent 계정으로 들어온 사람: 예전 보드게임 계정 연결 또는 새로 시작 */
export default function SsoLinkModal() {
  const { pendingLink } = useAuth();
  if (!pendingLink) return null;
  // 로그인할 때마다 새로 그려서 닉네임 기본값이 그 사람 이름으로 채워지게
  return <LinkDialog key={pendingLink.linkToken} />;
}

function LinkDialog() {
  const { pendingLink, linkSso, cancelLink } = useAuth();
  const [mode, setMode] = useState('choose');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [nickname, setNickname] = useState(() => (pendingLink?.profile?.name || '').slice(0, 16));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const who = pendingLink.profile?.name || pendingLink.profile?.username || '';

  async function submit(body, msg) {
    setBusy(true);
    setError('');
    try {
      const r = await linkSso(body);
      toast(msg(r), 'success');
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title="Begent 계정 연결" onClose={cancelLink}>
      <div className="form">
        <p>
          <b>{who}</b>님, 환영합니다! 보드게임 파티를 예전에 쓰셨나요?
        </p>
        {mode === 'choose' && (
          <>
            <button className="btn primary" onClick={() => setMode('new')}>
              ✨ 처음이에요 — 새로 시작하기
            </button>
            <button className="btn ghost" onClick={() => setMode('existing')}>
              🔗 예전 보드게임 계정 연결하기
            </button>
            <p className="muted small">예전 계정을 연결하면 그 계정의 닉네임과 게임 전적을 그대로 이어서 씁니다.</p>
          </>
        )}
        {mode === 'new' && (
          <form
            className="form"
            onSubmit={(e) => {
              e.preventDefault();
              submit({ mode: 'new', nickname }, (r) => `${r.user.nickname}님, 가입을 환영합니다!`);
            }}
          >
            <label>
              닉네임 (게임에서 보이는 이름)
              <input value={nickname} onChange={(e) => setNickname(e.target.value)} maxLength={16} required autoFocus />
            </label>
            {error && <div className="form-error">{error}</div>}
            <button className="btn primary" disabled={busy || !nickname.trim()}>
              {busy ? '처리 중…' : '시작하기'}
            </button>
            <button type="button" className="btn ghost sm" onClick={() => setMode('choose')}>
              ← 뒤로
            </button>
          </form>
        )}
        {mode === 'existing' && (
          <form
            className="form"
            onSubmit={(e) => {
              e.preventDefault();
              submit({ mode: 'existing', username, password }, (r) => `${r.user.nickname} 계정을 연결했습니다!`);
            }}
          >
            <p className="muted small">예전에 보드게임 파티에서 쓰던 아이디와 비밀번호를 한 번만 입력해 주세요.</p>
            <label>
              예전 아이디
              <input value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" required autoFocus />
            </label>
            <label>
              예전 비밀번호
              <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required />
            </label>
            {error && <div className="form-error">{error}</div>}
            <button className="btn primary" disabled={busy}>
              {busy ? '확인 중…' : '연결하기'}
            </button>
            <button type="button" className="btn ghost sm" onClick={() => setMode('choose')}>
              ← 뒤로
            </button>
          </form>
        )}
      </div>
    </Modal>
  );
}
