import { useEffect, useState } from 'react';
import { api, resetCsrf } from '../lib/api';
import { AuthContext } from './auth-state';
export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(false);
  const [connectionError, setConnectionError] = useState('');
  useEffect(() => {
    let active = true;
    api('/auth/me').then(data => { if (active) setUser(data.user); })
      .catch(error => { if (active && error.status !== 401) setConnectionError('Cannot connect to the API. Please try again shortly.'); })
      .finally(() => { if (active) setReady(true); });
    return () => { active = false; };
  }, []);
  async function signIn(input) { const data = await api('/auth/login', { method: 'POST', body: input }); setUser(data.user); setConnectionError(''); return data.user; }
  async function register(input) { const data = await api('/auth/register', { method: 'POST', body: input }); setUser(data.user); setConnectionError(''); return data.user; }
  async function signOut(all = false) {
    await api(all ? '/auth/logout-all' : '/auth/logout', { method: 'POST' });
    setUser(null); resetCsrf();
  }
  async function changePassword(input) { const data = await api('/auth/change-password', { method: 'POST', body: input }); setUser(data.user); return data.user; }
  return <AuthContext.Provider value={{ user, ready, connectionError, signIn, register, signOut, changePassword }}>{children}</AuthContext.Provider>;
}
