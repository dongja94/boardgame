import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../lib/context.jsx';
import AuthModal from './AuthModal.jsx';

export default function TopBar() {
  const { user, guestName, setGuestName, logout } = useAuth();
  const renameGuest = () => {
    const n = prompt('게임에서 사용할 이름', guestName);
    if (n && n.trim()) setGuestName(n);
  };
  const [auth, setAuth] = useState(null);
  return (
    <header className="topbar">
      <Link to="/" className="brand">
        <span className="brand-logo">🎲</span> 보드게임 파티
      </Link>
      <div className="topbar-right">
        {user ? (
          <>
            <span className="who">👤 {user.nickname}</span>
            <button className="btn ghost sm" onClick={logout}>
              로그아웃
            </button>
          </>
        ) : (
          <>
            {guestName && (
              <button className="btn ghost sm guest-name" onClick={renameGuest} title="이름 바꾸기">
                {guestName} ✎
              </button>
            )}
            <button className="btn ghost sm" onClick={() => setAuth('login')}>
              로그인
            </button>
            <button className="btn primary sm" onClick={() => setAuth('register')}>
              회원가입
            </button>
          </>
        )}
      </div>
      {auth && <AuthModal initialTab={auth} onClose={() => setAuth(null)} />}
    </header>
  );
}
