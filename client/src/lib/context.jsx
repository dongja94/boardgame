import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, createSocket, fetchGames } from './api.js';
import { getAuthConfig, handleAppUrl, isNative, takeTicketFromUrl } from './sso.js';
import { toast } from '../components/Toast.jsx';

const AuthCtx = createContext(null);
const SocketCtx = createContext(null);

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => localStorage.getItem('bg_token'));
  const [user, setUser] = useState(null);
  const [stats, setStats] = useState([]);
  const [guestName, setGuestNameState] = useState(() => localStorage.getItem('bg_guest') || '');
  const [loading, setLoading] = useState(!!token);
  const [authConfig, setAuthConfig] = useState(null);
  const [pendingLink, setPendingLink] = useState(null); // 처음 SSO 로 들어온 사람: 계정 연결/새로 시작 대기

  useEffect(() => {
    getAuthConfig().then(setAuthConfig).catch(() => {});
  }, []);

  useEffect(() => {
    if (!token) {
      setUser(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    api('/api/auth/me', { token })
      .then((r) => {
        setUser(r.user);
        setStats(r.stats || []);
      })
      .catch(() => {
        localStorage.removeItem('bg_token');
        setToken(null);
      })
      .finally(() => setLoading(false));
  }, [token]);

  const applyAuth = (r) => {
    localStorage.setItem('bg_token', r.token);
    setUser(r.user);
    setToken(r.token);
  };

  /** SSO 로그인 결과 처리: 바로 로그인되거나, 계정 연결 화면을 띄운다 */
  const completeSso = useCallback((r) => {
    if (!r) return;
    if (r.token) {
      applyAuth(r);
      setPendingLink(null);
      toast(`${r.user.nickname}님, 환영합니다!`, 'success');
    } else if (r.needLink) {
      setPendingLink(r);
    }
  }, []);

  // 웹: SSO 콜백에서 돌아오면 주소의 1회용 티켓을 앱 토큰으로 바꾼다
  useEffect(() => {
    if (isNative()) return;
    const t = takeTicketFromUrl();
    if (!t) return;
    if (t.error) {
      if (!/login_required|access_denied/.test(t.error)) toast(`로그인 실패: ${t.error}`, 'error');
      return;
    }
    api('/api/auth/sso/session', { method: 'POST', body: { ticket: t.ticket } })
      .then(completeSso)
      .catch((e) => toast(e.message, 'error'));
  }, [completeSso]);

  // 안드로이드 앱: 시스템 브라우저에서 커스텀 스킴으로 돌아오는 것을 받는다
  useEffect(() => {
    if (!isNative()) return;
    let handle;
    let cancelled = false;
    const onUrl = (url) => handleAppUrl(url).then(completeSso).catch((e) => toast(e.message, 'error'));
    import('@capacitor/app').then(async ({ App }) => {
      if (cancelled) return;
      handle = await App.addListener('appUrlOpen', (ev) => onUrl(ev.url));
      const launch = await App.getLaunchUrl().catch(() => null);
      if (launch?.url) onUrl(launch.url);
    });
    return () => {
      cancelled = true;
      handle?.remove();
    };
  }, [completeSso]);

  const linkSso = useCallback(async (body) => {
    const r = await api('/api/auth/sso/link', { method: 'POST', body: { ...body, linkToken: pendingLink?.linkToken } });
    applyAuth(r);
    setPendingLink(null);
    return r;
  }, [pendingLink]);

  const login = useCallback(async (username, password) => {
    applyAuth(await api('/api/auth/login', { method: 'POST', body: { username, password } }));
  }, []);

  const register = useCallback(async (username, password, nickname) => {
    applyAuth(await api('/api/auth/register', { method: 'POST', body: { username, password, nickname } }));
  }, []);

  const logout = useCallback(() => {
    const wasSso = !!user?.sso;
    localStorage.removeItem('bg_token');
    setToken(null);
    setUser(null);
    setStats([]);
    // 웹은 Begent 계정에서도 로그아웃 (앱은 이 기기의 로그인만 지운다)
    if (wasSso && !isNative() && authConfig?.logoutUrl) window.location.href = authConfig.logoutUrl;
  }, [user, authConfig]);

  const setGuestName = useCallback((n) => {
    const name = String(n || '').trim().slice(0, 16);
    localStorage.setItem('bg_guest', name);
    setGuestNameState(name);
  }, []);

  const value = useMemo(
    () => ({
      user,
      token: user ? token : null,
      stats,
      guestName,
      setGuestName,
      login,
      register,
      logout,
      loading,
      authConfig,
      ssoEnabled: !!authConfig?.sso,
      pendingLink,
      linkSso,
      cancelLink: () => setPendingLink(null),
      displayName: user ? user.nickname : guestName,
      identified: !!user || !!guestName,
    }),
    [user, token, stats, guestName, setGuestName, login, register, logout, loading, authConfig, pendingLink, linkSso]
  );
  return <AuthCtx.Provider value={value}>{children}</AuthCtx.Provider>;
}

export function SocketProvider({ children }) {
  const { token, guestName, loading } = useAuth();
  const [socket, setSocket] = useState(null);
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    if (loading || (!token && !guestName)) {
      setSocket(null);
      return;
    }
    const s = createSocket({ token, guestName });
    s.on('connect', () => setConnected(true));
    s.on('disconnect', () => setConnected(false));
    s.on('connect_error', (e) => {
      setConnected(false);
      console.warn('socket connect_error', e.message);
    });
    setSocket(s);
    return () => {
      s.removeAllListeners();
      s.disconnect();
      setConnected(false);
    };
  }, [token, guestName, loading]);

  return <SocketCtx.Provider value={{ socket, connected }}>{children}</SocketCtx.Provider>;
}

export const useAuth = () => useContext(AuthCtx);
export const useSocket = () => useContext(SocketCtx);

export function useGames() {
  const [games, setGames] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    fetchGames().then(setGames).catch((e) => setError(e.message));
  }, []);
  return { games, error };
}
