# Verification record

Implementation checked locally on 26 December 2026, against the supplied repository base commit `b510d201f6dc7d7e3399b22895de1fae7dcacd93`.

| Check | Observed result |
| --- | --- |
| API unit tests | 5 passed |
| MySQL authentication/migration integration tests | 15 passed on actual MySQL Community Server 8.4.8 |
| Frontend authentication tests | 5 passed |
| Frontend lint | Passed without warnings after splitting shared auth hooks/constants |
| React production build | Passed |
| API runtime dependency audit | 0 reported vulnerabilities (`npm audit --omit=dev`) at verification time |
| Migration lifecycle | First up, second up without changes, and rollback exercised in integration tests |
| Existing public URL | `https://giftloom.vercel.app/` returned 200; `/auth` returned 404 during inspection |
| Remote GitHub publish | Published branch `feat/express-mysql-auth`; pull request #1 |
| Hosted deployment / three-role staging smoke | Railway staging deployed; customer, vendor and admin sign-in, session, access-boundary and logout checks passed |
| Docker image / Compose | Image built and run successfully on Railway; local Compose not executed |

The integration suite verifies customer registration, rejected public role assignment, CSRF/origin protection, cookie/session rotation, session restoration on a fresh Express instance, admin vendor provisioning, mandatory initial password change, business scoping, foreign-key ownership, role/membership removal on existing sessions, password/session revocation, account suspension, logout, rate limiting, secure production-cookie flags and safe API errors.

The frontend suite verifies customer registration payloads, privileged sign-in behaviour, protected-route redirects, customer denial on the admin route and initial-password confirmation.

No production account credentials or real customer records were used. Random temporary passwords and test-only accounts were used with a loopback-only temporary MySQL instance. A root test connection was used only for that isolated test instance; it is not a recommended runtime configuration.

Live staging: https://giftloom-staging-production.up.railway.app/auth. Live role checks passed on 26 December 2026. Total automated unit/integration/frontend checks: 25. GitHub Actions CI passed after configuring a trusted localhost certificate for its disposable MySQL service.

The previous Vercel preview integration reports a failure and its owner team is not accessible from the connected account. The submitted staging is the separately verified Railway deployment. Its account uses free trial credits and may stop at trial/credit limits; no paid subscription was started. See `docs/STAGING.md`.
