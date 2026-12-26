let token;
let tokenRequest;

async function csrf() {
  if (token) return token;
  if (!tokenRequest) tokenRequest = fetch('/api/v1/auth/csrf', { credentials: 'include' })
    .then(async response => {
      if (!response.ok) throw new Error('Cannot connect to Giftloom. Please try again.');
      const data = await response.json(); token = data.csrfToken; return token;
    }).finally(() => { tokenRequest = null; });
  return tokenRequest;
}

export function resetCsrf() { token = undefined; }
export async function api(path, { method = 'GET', body, retryCsrf = true } = {}) {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (!['GET', 'HEAD'].includes(method)) headers['X-CSRF-Token'] = await csrf();
  const response = await fetch(`/api/v1${path}`, { method, credentials: 'include', headers,
    body: body !== undefined ? JSON.stringify(body) : undefined });
  if (response.status === 204) return null;
  const data = await response.json().catch(() => ({ error: { message: 'The API is unavailable. Please try again.' } }));
  if (!response.ok) {
    if (data.error?.code === 'CSRF_INVALID' && retryCsrf) {
      resetCsrf(); return api(path, { method, body, retryCsrf: false });
    }
    const error = new Error(data.error?.message || 'Request failed.');
    error.status = response.status; error.code = data.error?.code; throw error;
  }
  if (data.csrfToken) token = data.csrfToken;
  return data;
}
