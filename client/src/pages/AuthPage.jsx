import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Gift, ShieldCheck, Store, UserRound, ArrowRight, Eye, EyeOff } from 'lucide-react';
import { portalPath, useAuth } from '../auth/auth-state';

const portals = [ ['customer', 'Customer', UserRound], ['vendor', 'Business', Store], ['admin', 'Admin', ShieldCheck] ];
export default function AuthPage() {
  const { signIn, register, connectionError } = useAuth();
  const location = useLocation(); const navigate = useNavigate();
  const [portal, setPortal] = useState(location.state?.portal || 'customer');
  const [signup, setSignup] = useState(false); const [visible, setVisible] = useState(false);
  const [error, setError] = useState(''); const [busy, setBusy] = useState(false);
  async function submit(event) {
    event.preventDefault(); setError(''); setBusy(true);
    const form = new FormData(event.currentTarget);
    const input = { email: String(form.get('email')), password: String(form.get('password')) };
    try {
      const user = signup ? await register({ ...input, name: String(form.get('name')) }) : await signIn({ ...input, portal });
      navigate(user.mustChangePassword ? '/account/security' : portalPath(signup ? 'customer' : portal), { replace: true });
    } catch (failure) { setError(failure.message || 'Cannot connect. Please try again.'); }
    finally { setBusy(false); }
  }
  function choosePortal(value) { setPortal(value); setSignup(false); setError(''); }
  return <section className="auth-layout">
    <div className="auth-story">
      <div className="auth-brand-icon"><Gift size={30} /></div>
      <p className="auth-eyebrow">A thoughtful gift starts here</p>
      <h1>One account.<br />{' '}A more personal<br />{' '}<span>way to gift.</span></h1>
      <p className="auth-story-copy">Sign in to your Giftloom space. Customers manage gifts; our businesses prepare them; administrators keep every order on track.</p>
      <div className="auth-story-note"><ShieldCheck size={20} /><span>Your account determines your access. Each business sees its own workspace.</span></div>
    </div>
    <div className="auth-form-panel">
      <div className="auth-portal-tabs" role="group" aria-label="Choose a portal">{portals.map(([value, label, Icon]) => <button type="button" key={value} aria-pressed={portal === value} className={portal === value ? 'selected' : ''} disabled={busy} onClick={() => choosePortal(value)}><Icon size={17} />{label}</button>)}</div>
      <p className="auth-eyebrow">{portal === 'vendor' ? 'Business workspace' : `${portal} account`}</p>
      <h2>{signup ? 'Create your account' : 'Welcome back'}</h2>
      <p className="auth-muted">{signup ? 'Save recipient details and keep your gifts together.' : `Sign in to your ${portal === 'vendor' ? 'business' : portal} space.`}</p>
      {(error || connectionError) && <div className="auth-message error" role="alert">{error || connectionError}</div>}
      <form onSubmit={submit} className="auth-form">
        {signup && <label>Full name<input name="name" autoComplete="name" minLength={2} maxLength={100} required disabled={busy} /></label>}
        <label>Email address<input name="email" type="email" autoComplete="username" maxLength={254} required disabled={busy} placeholder="you@example.com" /></label>
        <label>Password<div className="password-field"><input name="password" type={visible ? 'text' : 'password'} autoComplete={signup ? 'new-password' : 'current-password'} minLength={signup ? 12 : 1} required disabled={busy} /><button type="button" onClick={() => setVisible(!visible)} aria-label={visible ? 'Hide password' : 'Show password'}>{visible ? <EyeOff size={18} /> : <Eye size={18} />}</button></div></label>
        {signup && <p className="auth-help">Use at least 12 characters, up to 72 UTF-8 bytes.</p>}
        <button className="auth-primary" type="submit" disabled={busy}>{busy ? 'Please wait…' : signup ? 'Create account' : 'Sign in'}{!busy && <ArrowRight size={17} />}</button>
      </form>
      {portal === 'customer' ? <p className="auth-switch">{signup ? 'Already have an account?' : 'New to Giftloom?'} <button type="button" disabled={busy} onClick={() => { setSignup(!signup); setError(''); }}>{signup ? 'Sign in' : 'Create an account'}</button></p> : <div className="auth-access-note"><ShieldCheck size={18} /><p>Business and admin accounts are created by Giftloom. Choosing this tab does not grant access.</p></div>}
      <p className="auth-help auth-recovery">Need help signing in? Contact the Giftloom administrator. Email recovery is not enabled yet.</p>
      <Link to="/catalog" className="auth-back">Continue browsing the catalog →</Link>
    </div>
  </section>;
}
