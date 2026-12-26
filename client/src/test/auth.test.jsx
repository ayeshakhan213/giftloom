import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { AuthProvider } from '../auth/AuthContext';
import AuthPage from '../pages/AuthPage';
import RequireRole from '../auth/RequireRole';
import { SecurityPage } from '../pages/PortalPages';
import { resetCsrf } from '../lib/api';

let requests;
const customer = { id: 'customer', name: 'Customer', email: 'buyer@example.test', roles: ['customer'], businesses: [], mustChangePassword: false };
function reply(data, status = 200) { return { ok: status >= 200 && status < 300, status, json: async () => data }; }
function setup(path = '/auth') {
  return render(<MemoryRouter initialEntries={[path]}><AuthProvider><Routes>
    <Route path="/auth" element={<AuthPage />} />
    <Route path="/customer" element={<div>Customer workspace reached</div>} />
    <Route path="/admin" element={<RequireRole role="admin"><div>Private administration</div></RequireRole>} />
    <Route path="/account/security" element={<SecurityPage />} />
  </Routes></AuthProvider></MemoryRouter>);
}
beforeEach(() => {
  resetCsrf(); requests = [];
  vi.stubGlobal('fetch', vi.fn(async (url, options = {}) => {
    requests.push({ url, options, body: options.body ? JSON.parse(options.body) : undefined });
    if (url.endsWith('/me')) return reply({ error: { message: 'Please sign in.' } }, 401);
    if (url.endsWith('/csrf')) return reply({ csrfToken: 'token' });
    if (url.endsWith('/register')) return reply({ user: customer, csrfToken: 'rotated-token' }, 201);
    return reply({ error: { message: 'This account does not have access to the selected portal.' } }, 403);
  }));
});
describe('Giftloom account screens', () => {
  it('creates customer accounts without sending an assignable role', async () => {
    setup(); const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Create an account' }));
    await user.type(screen.getByLabelText('Full name'), 'Test Buyer');
    await user.type(screen.getByLabelText('Email address'), 'buyer@example.test');
    await user.type(screen.getByLabelText('Password', { exact: true }), 'a-long-test-password');
    await user.click(screen.getByRole('button', { name: 'Create account', exact: true }));
    expect(await screen.findByText('Customer workspace reached')).toBeInTheDocument();
    const registration = requests.find(r => r.url.endsWith('/register'));
    expect(Object.keys(registration.body).sort()).toEqual(['email', 'name', 'password']);
    expect(registration.options.credentials).toBe('include'); expect(registration.options.headers['X-CSRF-Token']).toBe('token');
  });
  it('makes privileged portals sign-in only and explains a denied login', async () => {
    setup(); const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Admin', exact: true }));
    expect(screen.queryByRole('button', { name: 'Create an account' })).not.toBeInTheDocument();
    await user.type(screen.getByLabelText('Email address'), 'buyer@example.test');
    await user.type(screen.getByLabelText('Password', { exact: true }), 'a-long-test-password');
    await user.click(screen.getByRole('button', { name: 'Sign in', exact: true }));
    expect(await screen.findByRole('alert')).toHaveTextContent('does not have access');
    expect(requests.find(r => r.url.endsWith('/login')).body.portal).toBe('admin');
  });
  it('redirects unauthenticated administration requests to the admin sign-in tab', async () => {
    setup('/admin');
    const adminTab = await screen.findByRole('button', { name: 'Admin', exact: true });
    expect(adminTab).toHaveAttribute('aria-pressed', 'true');
    expect(screen.queryByText('Private administration')).not.toBeInTheDocument();
  });
  it('denies an authenticated customer access to the admin page', async () => {
    fetch.mockImplementation(async url => url.endsWith('/me') ? reply({ user: customer }) : reply({ csrfToken: 'token' }));
    setup('/admin'); expect(await screen.findByText('Access not available')).toBeInTheDocument();
    expect(screen.queryByText('Private administration')).not.toBeInTheDocument();
  });
  it('requires matching passwords before submitting an initial password change', async () => {
    fetch.mockImplementation(async url => url.endsWith('/me') ? reply({ user: { ...customer, mustChangePassword: true } }) : reply({ csrfToken: 'token' }));
    setup('/account/security'); const user = userEvent.setup(); await screen.findByText('Set your own password');
    await user.type(screen.getByLabelText('Current password'), 'old-test-password');
    await user.type(screen.getByLabelText('New password', { exact: true }), 'first-new-password');
    await user.type(screen.getByLabelText('Confirm new password'), 'different-password');
    await user.click(screen.getByRole('button', { name: 'Update password' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('do not match');
    expect(fetch.mock.calls.some(([url]) => url.endsWith('/change-password'))).toBe(false);
  });
});
