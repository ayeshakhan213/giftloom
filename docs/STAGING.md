# Giftloom staging setup

## Current verification status

The repository lists `https://giftloom.vercel.app` as its homepage. During inspection, `/` returned HTTP 200 with the existing frontend, while `/auth` returned HTTP 404. This does not establish that a backend or database already exists.

This changeset has not been pushed or deployed through an authenticated owner account. Its authentication and migrations have been tested against a temporary real MySQL 8.4.8 instance. The live staging smoke test remains pending owner account/database access.

## Vercel: deploy frontend and API in one project

1. Push this feature branch or apply its patch to the repository, and review the CI results.
2. In the existing Vercel project, set the **Root Directory to the repository root**, not `client`. The root `vercel.json` builds the React frontend and deploys `api/index.mjs` as the Express function. Use Node.js 24 and the repository’s install/build/output settings.
3. Connect a dedicated hosted **MySQL 8.4** database. Vercel deployment alone does not create MySQL. Use the provider’s actual connection details; no database service or paid plan has been purchased by this changeset.
4. Add these private environment settings to the intended staging environment:

   | Variable | Value |
   | --- | --- |
   | `NODE_ENV` | `production` |
   | `DATABASE_URL` | Hosted MySQL URL, including URI-encoded password and database name |
   | `DB_SSL` | `true` for hosted MySQL |
   | `DB_SSL_CA_BASE64` | Provider CA encoded as base64, if its certificate needs it |
   | `SESSION_SECRET` | At least 32 random bytes; generate a separate staging secret |
   | `APP_ORIGIN` | Exact application origin, e.g. `https://giftloom.vercel.app` when deploying that domain |
   | `ALLOWED_ORIGINS` | Exact additional origins only; usually leave empty for one origin |
   | `TRUST_PROXY_HOPS` | `1` for a verified single ingress proxy; confirm the actual ingress chain |
   | `SESSION_HOURS` | `8`, unless the owners choose another value between 1 and 24 |

   Do not expose database URLs/passwords through `VITE_*` variables. Preview deployments need their own exact allowed origin and a separate staging database; do not silently allow every `*.vercel.app` host.
5. In an authorized terminal configured with the **same staging database URL**, run `npm run migrate`. Use a migration-capable database account. The API runtime account needs normal read/write permissions but does not need DDL permissions after migration.
6. Run `npm run bootstrap:admin` once with the owner’s real bootstrap name/email/password set privately. Remove bootstrap password settings afterwards. Never add a public `/make-admin` endpoint or seed a known password.
7. Deploy the branch. Verify `/auth` opens directly and on reload; `/api/health/ready` returns HTTP 200 JSON. A blank frontend, an HTML response from an API route or a 503 readiness response is a failed deployment, not a successful sign-in setup.
8. Sign in as admin, provision the three business owners and complete each initial password change. Register one disposable customer for staging verification.
9. Run the three-role smoke test below.

The API uses a database-backed session store, so it does not depend on one function instance’s memory. Regularly run `node server/scripts/cleanup.mjs` with staging environment settings to remove expired sessions/rate-limit buckets. The long-running Express server already schedules this cleanup; serverless hosting needs an external scheduled job or a manual maintenance schedule.

## Full-stack container alternative

The Dockerfile packages the frontend and Express API together. Docker Compose also starts private MySQL 8.4 storage and runs migrations before the API starts. This configuration was reviewed but the Docker engine was unavailable in the implementation environment, so the image/Compose path was not container-executed here.

For a public container staging deployment, use an HTTPS reverse proxy, set the exact HTTPS `APP_ORIGIN`, `NODE_ENV=production` and the actual trusted proxy hop count. Keep the database private and back up the persistent volume. Do not use the local-development HTTP configuration on a public hostname.

## Live smoke test

Set these variables privately in your terminal:

- `STAGING_URL`: exact deployed application origin.
- `SMOKE_CUSTOMER_EMAIL`, `SMOKE_CUSTOMER_PASSWORD`.
- `SMOKE_VENDOR_EMAIL`, `SMOKE_VENDOR_PASSWORD`.
- `SMOKE_ADMIN_EMAIL`, `SMOKE_ADMIN_PASSWORD`.

Use dedicated staging accounts, not customer production credentials. The vendor/admin accounts must have completed their initial password change; the vendor must belong to an active business. Then run:

```sh
npm run smoke:staging
```

The script checks frontend routing, API/database readiness, sign-in, session persistence within requests, permitted workspace access, denied cross-role access and logout for all three roles. It follows no redirects when sending credentials and never prints the passwords. A nonzero exit means staging has not passed.

## Release and rollback

- Back up the target database before the first migration or a schema change.
- MySQL DDL is not transactional. If a migration fails halfway, inspect its state and restore the backup or repair the disposable environment; do not blindly mark a failed migration as completed.
- Application rollback should redeploy the previous application version while retaining the database whenever compatible.
- `npm run migrate:rollback --prefix server` requires `ALLOW_DESTRUCTIVE_ROLLBACK=yes` and drops schema objects/data. Use it only for a disposable/test database or an explicitly approved restore plan.
- No database, deployment or owner credential has been invented or included in this repository.

