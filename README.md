# Giftloom

Express 5 API, MySQL 8.4 migrations and working customer, vendor and administrator authentication integrated with the existing React frontend.

## Live staging

Open **https://giftloom-staging-production.up.railway.app/auth**. The API and private MySQL database run in the same Railway project. Customer, vendor and admin sign-in, role boundaries, sessions and logout have passed live smoke tests. Demo credentials are shared privately and are not in this repository.

This is a zero-cost staging deployment using the account's trial credits. The dashboard shows a 30-day/$5 trial; hosting is subject to its available credits and plan limits. No paid subscription was started. See `docs/STAGING.md` for deployment and maintenance details.

## What works in this release

- Customer registration and sign-in. Public registration cannot assign vendor/admin roles.
- Customer, business and admin sign-in screens and protected workspaces.
- Admin-created business/admin accounts; business accounts are assigned to Wallpost.pk, Waxnwick or Abeha’s flower business.
- Mandatory initial password change for newly provisioned staff.
- Password change, sign-out and sign-out of all sessions.
- MySQL-backed sessions and rate limits, CSRF checks, origin checks, bcrypt password hashes and server-side role/business checks.
- Admin account list, staff creation and account suspension/restoration. Suspending an account revokes its sessions.
- Three numbered migrations: all 38 business-domain tables from the ERD, plus three authentication infrastructure tables. Knex adds its own two migration tracking tables.
- MySQL foreign keys, composite ownership constraints, selected same-row checks, indexes and generated unique keys for active discount/shipment records.
- Automated API, database and frontend authentication tests; GitHub Actions CI; Vercel and Docker deployment files.

The AI assistant, catalog editing, checkout/payment processing and production management are separate feature tasks. Their existing frontend shells are preserved. Migrating those tables does not mean all business workflows have been implemented.

## Start locally with Docker

Install Node.js 24 and Docker Desktop. Open a terminal in this project folder.

1. Copy `.env.example` to `.env`. On Windows PowerShell use `Copy-Item .env.example .env`; on macOS/Linux use `cp .env.example .env`.
2. Generate **three different values**, one at a time:

   ```sh
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```

   Put them in `MYSQL_PASSWORD`, `MYSQL_ROOT_PASSWORD` and `SESSION_SECRET`. Keep `NODE_ENV=development` and `APP_ORIGIN=http://localhost:3000` for local use. Never commit the real `.env`.
3. Start the application and private database:

   ```sh
   docker compose up --build -d
   ```

4. Open `http://localhost:3000/auth`. Create a customer account from the Customer tab.
5. For the first administrator, open the API container terminal:

   ```sh
   docker compose exec api sh
   ```

   Set `BOOTSTRAP_ADMIN_NAME`, `BOOTSTRAP_ADMIN_EMAIL` and `BOOTSTRAP_ADMIN_PASSWORD` in that shell, using your own details and a password of at least 12 characters. Then run:

   ```sh
   npm run bootstrap:admin
   ```

   Do not place real credentials in Git, screenshots or chat. The command will not overwrite an existing administrator or reset an existing password. Exit the shell after use.
6. Sign in from the Admin tab. Create each owner’s business account, select her business and share the initial password privately. The owner changes it before the Business workspace opens.

Stopping containers preserves data in the named MySQL volume. Do not run `docker compose down -v` unless you intentionally want to delete the local database.

## Develop without Docker

Use an existing **MySQL 8.4** database. Create a dedicated `giftloom` database and an application database user. Then:

```sh
npm run install:all
```

Copy `server/.env.example` to `server/.env`; set the actual database URL and a random session secret. Database URL passwords must be URI-encoded. For a hosted database use verified TLS (`DB_SSL=true`, with the provider CA if required).

```sh
npm run migrate
npm run dev:api
```

In another terminal:

```sh
npm run dev:client
```

Open `http://localhost:5173/auth`. Vite proxies `/api` to Express on port 3000, so browser authentication remains same-origin. To run a built app, run `npm run build` and `npm start` from the root; Express serves the frontend and API together.

## Run checks

```sh
npm test --prefix server
npm test --prefix client
npm run lint --prefix client
npm run build
```

For integration tests, create a **separate disposable MySQL database named `giftloom_test_*`**. Set `TEST_DATABASE_URL` privately in `server/.env` or your terminal, then:

```sh
npm run test:integration
```

The integration suite migrates this test database, creates temporary test accounts and **rolls back all its migrations afterwards**. It rejects an application database name. Do not point it at a database containing data you need.

## Deploy and verify staging

See [the staging guide](docs/STAGING.md). Deployment needs the project owner’s GitHub/Vercel permissions and an actual hosted MySQL database. No shared default accounts or production secrets are included.

Local test completion and live staging verification are different milestones. Only run the provided staging smoke test after configuring and deploying the actual staging environment.

## Implementation references

- [API routes and security boundaries](docs/API.md)
- [MySQL schema and migration notes](docs/DATABASE.md)
- [Verification record](docs/VERIFICATION.md)

