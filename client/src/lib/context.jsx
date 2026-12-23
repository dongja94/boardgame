import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, createSocket, fetchGames } from './api.js';

const AuthCtx = createContext(null);
const SocketCtx = createContext(null);

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => localStorage.getItem('bg_token'));
  const [user, setUser] = useState(null);
  const [stats, setStats] = useState([]);
  const [guestName, setGuestNameState] = useState(() => localStorage.getItem('bg_guest') || '');
  const [loading, setLoading] = useState(!!token);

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

  const login = useCallback(async (username, password) => {
    applyAuth(await api('/api/auth/login', { method: 'POST', body: { username, password } }));
  }, []);

  const register = useCallback(async (username, password, nickname) => {
    applyAuth(await api('/api/auth/register', { method: 'POST', body: { username, password, nickname } }));
  }, []);

  const logout = useCallback(() => {
    localStorage.removeItem('bg_token');
    setToken(null);
    setUser(null);
  }, []);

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
      displayName: user ? user.nickname : guestName,
      identified: !!user || !!guestName,
    }),
    [user, token, stats, guestName, setGuestName, login, register, logout, loading]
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
