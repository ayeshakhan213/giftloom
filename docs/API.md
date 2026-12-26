# Authentication API

Base path: `/api/v1`. JSON requests use `Content-Type: application/json`. Send cookies with every request. Before a state-changing request, GET `/auth/csrf` and send the returned token in `X-CSRF-Token`. Registration, login and password change rotate the session/token; use the newly returned token afterwards.

| Method | Path | Access / behaviour |
| --- | --- | --- |
| GET | `/auth/csrf` | Anonymous or signed-in session; returns CSRF token |
| POST | `/auth/register` | Customer only; `{name,email,password}`; extra role fields rejected |
| POST | `/auth/login` | `{email,password,portal?}`; portal may be customer/vendor/admin and must already belong to the account |
| GET | `/auth/me` | Current active user, roles and assigned businesses; no hashes/version counters |
| POST | `/auth/logout` | Destroys current server session and clears the cookie |
| POST | `/auth/logout-all` | Authenticated; invalidates every session |
| POST | `/auth/change-password` | Authenticated; `{currentPassword,newPassword}`; revokes other sessions |
| GET | `/customer/workspace` | Customer role; counts only that buyer’s recipients/orders |
| GET | `/vendor/workspace` | Vendor role and active business membership; only assigned businesses/items |
| GET | `/admin/overview` | Administrator; account/order/business counts |
| GET | `/admin/users?page=1` | Administrator; paginated account list, 50 per page |
| GET | `/admin/businesses` | Administrator; active business IDs/names |
| POST | `/admin/users` | Administrator; `{name,email,password,role,businessId?}`; role vendor/admin; business required for vendor |
| PATCH | `/admin/users/:id/status` | Administrator; `{status:"active"}` or `{status:"suspended"}`; revokes sessions; cannot suspend self/last active admin |

Health endpoints are `/api/health/live` and `/api/health/ready` (outside `/v1`). Liveness does not prove MySQL is connected. Readiness requires database access and seeded roles.

## Security and behaviour

- Public sign-up assigns only the customer role. Staff roles are created through an authenticated admin or the one-time first-admin command.
- User-role and business-membership records are fetched on authenticated requests. Frontend tabs, local storage and client-provided roles are never authority.
- A newly provisioned staff member may sign in and change the initial password but cannot open a workspace until that change is complete.
- Passwords are bcrypt-hashed at cost 12. New passwords require at least 12 characters and at most 72 UTF-8 bytes to prevent bcrypt truncation.
- The session cookie is HttpOnly, SameSite=Lax and Secure in production. Production uses a `__Host-` cookie with no Domain attribute. Cookies are renewed for the configured idle duration; authenticated sessions also have a 24-hour absolute limit.
- Session identifiers rotate on successful authentication/password change. Password changes and suspension increment an authentication version; obsolete sessions are rejected even if an old row were replayed.
- Login, registration, password change and CSRF-token requests are limited using shared MySQL buckets. Default limits are 50 auth requests per IP and 10 login attempts per normalized email per 15-minute fixed window. Email/IP bucket identifiers are HMACed; the account identifier is not stored in plaintext in rate-limit rows.
- Privileged access requires both the role and any relevant business assignment. One vendor’s requested query parameter cannot select another business.
- Mutations require a session-bound CSRF token. Unexpected origins are rejected. Database queries are parameterized through Knex.
- Audit events contain account IDs/event types, not passwords or raw request bodies. Server errors return a generic message and a request ID.
- Email verification, email password recovery and MFA are not enabled in this authentication milestone. The interface does not pretend to send recovery emails. Add a real provider and reviewed flows before a public production launch.

## Example successful login response

The following is structural example data, not a real account or usable credential:

```json
{
  "user": {
    "id": "a-user-uuid",
    "name": "Business Owner",
    "email": "owner@example.test",
    "phone": null,
    "status": "active",
    "roles": ["customer", "vendor"],
    "businesses": [{"id":"a-business-uuid","name":"Wallpost.pk","member_role":"owner"}],
    "mustChangePassword": false
  },
  "csrfToken": "a-new-session-bound-token"
}
```

Errors have the shape `{ "error": { "code": "FORBIDDEN", "message": "...", "requestId": "..." } }`. Expected statuses include 400 validation, 401 sign-in/session expiry, 403 role/CSRF/origin denial, 409 duplicate account and 429 rate limiting.

