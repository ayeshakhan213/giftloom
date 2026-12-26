# Giftloom staging setup

## Current verification status

The submitted authentication staging runs at **https://giftloom-staging-production.up.railway.app/auth**. Both the Express/React container and private MySQL service are deployed in the `giftloom-staging` Railway project. Migrations ran successfully and live authentication smoke tests passed for customer, vendor and admin on 26 December 2026.

Source branch: `feat/express-mysql-auth`. Pull request: https://github.com/ayeshakhan213/giftloom/pull/1. The project is published through the authorized collaborator account. No password or database URL is stored in Git.

## Active Railway staging

- Project ID: `68642cc9-2b8c-4e9b-b3ae-0f387a04598e`.
- API service: `giftloom-staging`; MySQL service: `MySQL`; provider environment label: `production` within this separate staging project.
- The root Dockerfile builds the React frontend and runs `server/scripts/start-hosted.mjs`. This applies migrations before starting Express. Optional first-admin bootstrap runs only when no administrator exists; it cannot reset an existing account. Bootstrap settings were cleared after first use.
- Database connection: reference `DATABASE_URL=${{MySQL.MYSQL_URL}}`. The database hostname is `mysql.railway.internal`; it has no public TCP proxy in this deployment.
- Private database transport uses Railway's encrypted WireGuard network. `DB_PRIVATE_RAILWAY_NETWORK=true` is accepted only with Railway runtime identifiers and a `*.railway.internal` database hostname. It permits mysql2's authentication-key exchange inside that encrypted network. Public database connections retain certificate and hostname verification with `DB_SSL=true`; no public key retrieval or certificate-verification bypass is enabled for public hosts.
- Set `NODE_ENV=production`, `PORT=3000`, the exact HTTPS `APP_ORIGIN`, `TRUST_PROXY_HOPS=1`, `SESSION_HOURS=8`, and a private random `SESSION_SECRET`.
- Healthcheck: `/api/health/ready`, 120-second timeout. One API replica; idle sleeping enabled. The container listens on both IPv6 and IPv4.
- Re-deploy from the repository root with the authorized Railway CLI: `railway up --service giftloom-staging --detach`. This deployment was uploaded from source; automatic GitHub deployment was not configured.
- Re-run the smoke script after deployments. Use the separately supplied private staging account credentials. Customer registration remains available publicly; vendor/admin roles require authenticated administrator provisioning.

### Zero-cost hosting limits

The live account dashboard showed a **30-day trial with $5 credits** when created on 26 December 2026. It may stop earlier when credits are consumed; 30 days from creation is 25 January 2027. No card was entered and no paid subscription was started. This is a working staging environment, not a promise of permanently free or uninterrupted hosting. Review the provider's plan and credit status before the defence. Official current plan details: https://docs.railway.com/pricing/free-plan.

Private networking reference: https://docs.railway.com/networking/private-networking.

## Existing Vercel integration

The original repository homepage is `https://giftloom.vercel.app`; it is not the submitted staging URL above. The pre-existing Vercel preview integration reports a failed deployment on the pull request. The signed-in Ayesha Noor Vercel account has no access to its `aks-projects-26f8ed14` owner team (the dashboard returned a not-found/access response), so those settings were not changed. GitHub Actions and the Railway authentication deployment are verified separately. If the owners later choose Vercel, use the alternative setup below with a database reachable over verified TLS; Railway internal hostnames are not reachable from Vercel.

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

The Dockerfile packages the frontend and Express API together and was built and run successfully on Railway. Docker Compose also starts private MySQL 8.4 storage and runs migrations before the API starts. The local Compose path was not executed because the local Docker engine was unavailable.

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

