import { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { ShieldCheck, Store, Users, Package, ArrowRight } from 'lucide-react';
import { api } from '../lib/api';
import { preferredRole, portalPath, useAuth } from '../auth/auth-state';

function useWorkspace(path) {
  const [data, setData] = useState(null); const [error, setError] = useState('');
  useEffect(() => { let live = true; api(path).then(result => { if (live) setData(result); }).catch(e => { if (live) setError(e.message); }); return () => { live = false; }; }, [path]);
  return { data, error };
}
function Stat({ value, label, Icon }) { return <div className="portal-stat"><Icon size={22} /><strong>{value}</strong><span>{label}</span></div>; }
function Status({ error, data }) {
  if (error) return <p role="alert" className="auth-message error">{error}</p>;
  if (!data) return <p role="status">Loading your workspace…</p>;
  return null;
}
function Header({ label, title, children }) { return <header className="portal-heading"><p className="auth-eyebrow">{label}</p><h1>{title}</h1><p className="auth-muted">{children}</p></header>; }
export function CustomerPortal() {
  const { user } = useAuth(); const { data, error } = useWorkspace('/customer/workspace');
  return <section className="portal-page"><Header label="Customer workspace" title={`Hello, ${user.name.split(' ')[0]}`}>Your saved recipients and gift orders, together.</Header><Status data={data} error={error} />{data && <><div className="portal-stats"><Stat value={data.counts.recipients} label="Saved recipients" Icon={Users} /><Stat value={data.counts.orders} label="Gift orders" Icon={Package} /></div><div className="portal-card"><h2>Start with a thoughtful idea</h2><p>Explore the gift catalog or continue to the gift assistant.</p><div className="portal-actions"><Link to="/catalog" className="auth-primary">Browse catalog <ArrowRight size={17} /></Link><Link to="/ai-assistant" className="auth-secondary">Gift assistant</Link></div><p className="auth-help">The existing catalog, assistant and order pages remain project shells; this release enables account access.</p></div></>}<Link className="auth-back" to="/account/security">Password and session settings →</Link></section>;
}
export function VendorPortal() {
  const { data, error } = useWorkspace('/vendor/workspace');
  return <section className="portal-page"><Header label="Business workspace" title="Your businesses">Only businesses assigned to your account appear here.</Header><Status data={data} error={error} />{data && <div className="business-grid">{data.businesses.map(b => <article className="portal-card" key={b.id}><Store className="portal-icon" size={25} /><h2>{b.name}</h2><p className="auth-muted">{b.member_role === 'owner' ? 'Business owner' : 'Business staff'}</p><strong className="business-count">{b.assignedItems}</strong><p>Assigned basket items</p><p className="auth-help">Production and catalog editing screens will connect to this business scope in their next implementation task.</p></article>)}</div>}<Link className="auth-back" to="/account/security">Password and session settings →</Link></section>;
}
export function AdminPortal() {
  const { user } = useAuth(); const { data, error } = useWorkspace('/admin/overview');
  const [users, setUsers] = useState([]); const [message, setMessage] = useState(''); const [failure, setFailure] = useState('');
  const [role, setRole] = useState('vendor'); const [busy, setBusy] = useState(false); const [page, setPage] = useState(1); const [total, setTotal] = useState(0);
  async function loadUsers(p = page) { const result = await api(`/admin/users?page=${p}`); setUsers(result.users); setTotal(result.total); }
  useEffect(() => { let live = true; api(`/admin/users?page=${page}`).then(result => { if (live) { setUsers(result.users); setTotal(result.total); } }).catch(e => { if (live) setFailure(e.message); }); return () => { live = false; }; }, [page]);
  async function createAccount(event) {
    event.preventDefault(); const form = event.currentTarget; const values = new FormData(form); setBusy(true); setFailure(''); setMessage('');
    const input = { name: values.get('name'), email: values.get('email'), password: values.get('password'), role };
    if (role === 'vendor') input.businessId = values.get('businessId');
    try { const result = await api('/admin/users', { method: 'POST', body: input }); setMessage(result.message); form.reset(); await loadUsers(); }
    catch (e) { setFailure(e.message); } finally { setBusy(false); }
  }
  async function changeStatus(account) {
    setFailure(''); setBusy(true);
    try { await api(`/admin/users/${account.id}/status`, { method: 'PATCH', body: { status: account.status === 'active' ? 'suspended' : 'active' } }); await loadUsers(); }
    catch (e) { setFailure(e.message); } finally { setBusy(false); }
  }
  return <section className="portal-page"><Header label="Administration" title="Giftloom operations">Manage account access across your three businesses.</Header><Status data={data} error={error} />{data && <>
    <div className="portal-stats"><Stat value={total || data.counts.users} label="Accounts" Icon={Users} /><Stat value={data.counts.businesses} label="Active businesses" Icon={Store} /><Stat value={data.counts.orders} label="Orders" Icon={Package} /></div>
    <div className="portal-card"><h2>Create a staff account</h2><p className="auth-muted">Assign the role and, for a business account, its business. The initial password must be changed at first sign-in.</p>
      {failure && <p role="alert" className="auth-message error">{failure}</p>}{message && <p role="status" className="auth-message success">{message}</p>}
      <form onSubmit={createAccount} className="admin-account-form">
        <label>Full name<input name="name" required minLength={2} maxLength={100} disabled={busy} /></label>
        <label>Email address<input name="email" required type="email" autoComplete="off" maxLength={254} disabled={busy} /></label>
        <label>Initial password<input name="password" required type="password" autoComplete="new-password" minLength={12} disabled={busy} /></label>
        <label>Role<select value={role} onChange={e => setRole(e.target.value)} disabled={busy}><option value="vendor">Business owner</option><option value="admin">Administrator</option></select></label>
        {role === 'vendor' && <label>Business<select name="businessId" required disabled={busy}><option value="">Choose business</option>{data.businesses.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}</select></label>}
        <button type="submit" className="auth-primary" disabled={busy}>{busy ? 'Please wait…' : 'Create account'}</button>
      </form>
    </div>
    <div className="portal-card account-table"><h2>Account access</h2><div className="table-scroll"><table><thead><tr><th>Name / email</th><th>Role</th><th>Business</th><th>Status</th><th>Action</th></tr></thead><tbody>{users.map(account => <tr key={account.id}><td><strong>{account.name}</strong><span>{account.email}</span></td><td>{account.roles.join(', ')}</td><td>{account.businesses.map(b => b.name).join(', ') || '—'}</td><td><span className={`status-pill ${account.status}`}>{account.status}</span></td><td>{account.id === user.id ? 'Your account' : account.status === 'anonymized' ? 'Archived' : <button type="button" className="table-action" disabled={busy} onClick={() => changeStatus(account)}>{account.status === 'active' ? 'Suspend access' : 'Restore access'}</button>}</td></tr>)}</tbody></table></div><div className="portal-pagination"><button disabled={page === 1 || busy} onClick={() => setPage(page - 1)}>Previous</button><span>Page {page}</span><button disabled={page * 50 >= total || busy} onClick={() => setPage(page + 1)}>Next</button></div></div>
  </>}<Link className="auth-back" to="/account/security">Password and session settings →</Link></section>;
}
export function SecurityPage() {
  const { user, ready, changePassword, signOut } = useAuth(); const navigate = useNavigate();
  const [error, setError] = useState(''); const [message, setMessage] = useState(''); const [busy, setBusy] = useState(false);
  if (!ready) return <div className="portal-page" role="status">Checking your session…</div>;
  if (!user) return <Navigate to="/auth" replace />;
  async function submit(event) {
    event.preventDefault(); setBusy(true); setError(''); const form = event.currentTarget; const values = new FormData(form);
    if (values.get('newPassword') !== values.get('confirmPassword')) { setError('The new passwords do not match.'); setBusy(false); return; }
    try { const updated = await changePassword({ currentPassword: values.get('currentPassword'), newPassword: values.get('newPassword') }); setMessage('Password updated. Other sessions have been signed out.'); form.reset(); if (user.mustChangePassword) navigate(portalPath(preferredRole(updated)), { replace: true }); }
    catch (e) { setError(e.message); } finally { setBusy(false); }
  }
  async function endSessions() { setBusy(true); setError(''); try { await signOut(true); navigate('/auth', { replace: true }); } catch (e) { setError(e.message); } finally { setBusy(false); } }
  return <section className="portal-page security-page"><Header label="Account security" title={user.mustChangePassword ? 'Set your own password' : 'Password and sessions'}>{user.mustChangePassword ? 'Replace the initial staff password before entering your workspace.' : 'Update your password or sign out every active session.'}</Header><div className="portal-card"><ShieldCheck size={26} className="portal-icon" />{error && <p role="alert" className="auth-message error">{error}</p>}{message && <p role="status" className="auth-message success">{message}</p>}<form className="auth-form" onSubmit={submit}><label>Current password<input type="password" name="currentPassword" autoComplete="current-password" required disabled={busy} /></label><label>New password<input type="password" name="newPassword" autoComplete="new-password" minLength={12} required disabled={busy} /></label><label>Confirm new password<input type="password" name="confirmPassword" autoComplete="new-password" minLength={12} required disabled={busy} /></label><p className="auth-help">At least 12 characters, at most 72 UTF-8 bytes.</p><button className="auth-primary" disabled={busy}>Update password</button></form><button type="button" className="auth-secondary security-signout" disabled={busy} onClick={endSessions}>Sign out all sessions</button></div></section>;
}
