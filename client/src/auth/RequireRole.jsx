import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from './auth-state';

export default function RequireRole({ role, children }) {
  const { user, ready, connectionError } = useAuth();
  const location = useLocation();
  if (!ready) return <div className="portal-page" role="status">Checking your session…</div>;
  if (connectionError && !user) return <div className="portal-page"><div className="portal-card"><h1>Connection unavailable</h1><p>{connectionError}</p><button className="auth-primary" onClick={() => window.location.reload()}>Try again</button></div></div>;
  if (!user) return <Navigate to="/auth" state={{ from: location.pathname, portal: role }} replace />;
  if (!user.roles.includes(role) || (role === 'vendor' && !user.businesses.length)) return <div className="portal-page"><div className="portal-card"><h1>Access not available</h1><p>Your account does not have access to this portal. Contact the Giftloom administrator if your business assignment is missing.</p></div></div>;
  if (user.mustChangePassword) return <Navigate to="/account/security" replace />;
  return children;
}
