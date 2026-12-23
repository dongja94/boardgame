import { useState } from 'react';
import Modal from './Modal.jsx';
import { useAuth } from '../lib/context.jsx';
import { toast } from './Toast.jsx';

export default function AuthModal({ onClose, initialTab = 'login' }) {
  const { login, register } = useAuth();
  const [tab, setTab] = useState(initialTab);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [nickname, setNickname] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      if (tab === 'login') await login(username, password);
      else await register(username, password, nickname);
      toast(tab === 'login' ? '로그인했습니다' : '가입을 환영합니다!', 'success');
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title={tab === 'login' ? '로그인' : '회원가입'} onClose={onClose}>
      <div className="tabs">
        <button className={tab === 'login' ? 'active' : ''} onClick={() => setTab('login')}>
          로그인
        </button>
        <button className={tab === 'register' ? 'active' : ''} onClick={() => setTab('register')}>
          회원가입
        </button>
      </div>
      <form className="form" onSubmit={submit}>
        <label>
          아이디
          <input value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" required autoFocus />
        </label>
        <label>
          비밀번호
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete={tab === 'login' ? 'current-password' : 'new-password'}
            required
          />
        </label>
        {tab === 'register' && (
          <label>
            닉네임 (게임에서 보이는 이름)
            <input value={nickname} onChange={(e) => setNickname(e.target.value)} maxLength={16} required />
          </label>
        )}
        {error && <div className="form-error">{error}</div>}
        <button className="btn primary" disabled={busy}>
          {busy ? '처리 중…' : tab === 'login' ? '로그인' : '가입하기'}
        </button>
        <p className="muted small">회원은 게임 전적이 저장됩니다. 가입하지 않아도 이름만 넣고 참여할 수 있어요.</p>
      </form>
    </Modal>
  );
}
