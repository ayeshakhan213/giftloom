# Verification record

Implementation checked locally on 26 December 2026, against the supplied repository base commit `b510d201f6dc7d7e3399b22895de1fae7dcacd93`.

| Check | Observed result |
| --- | --- |
| API unit tests | 4 passed |
| MySQL authentication/migration integration tests | 15 passed on actual MySQL Community Server 8.4.8 |
| Frontend authentication tests | 5 passed |
| Frontend lint | Passed without warnings after splitting shared auth hooks/constants |
| React production build | Passed |
| API runtime dependency audit | 0 reported vulnerabilities (`npm audit --omit=dev`) at verification time |
| Migration lifecycle | First up, second up without changes, and rollback exercised in integration tests |
| Existing public URL | `https://giftloom.vercel.app/` returned 200; `/auth` returned 404 during inspection |
| Remote GitHub publish | Pending authenticated repository write access |
| New hosted deployment / three-role staging smoke | Not executed; hosted MySQL and deployment access are required |
| Docker image / Compose | Files included; Docker engine unavailable in the implementation environment, not container-executed |

The integration suite verifies customer registration, rejected public role assignment, CSRF/origin protection, cookie/session rotation, session restoration on a fresh Express instance, admin vendor provisioning, mandatory initial password change, business scoping, foreign-key ownership, role/membership removal on existing sessions, password/session revocation, account suspension, logout, rate limiting, secure production-cookie flags and safe API errors.

The frontend suite verifies customer registration payloads, privileged sign-in behaviour, protected-route redirects, customer denial on the admin route and initial-password confirmation.

No production account credentials or real customer records were used. Random temporary passwords and test-only accounts were used with a loopback-only temporary MySQL instance. A root test connection was used only for that isolated test instance; it is not a recommended runtime configuration.

This record distinguishes working local implementation from the still-pending live staging outcome. Run `npm run smoke:staging` after the project owner deploys this branch with its database and real staging configuration.
