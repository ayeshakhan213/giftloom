# MySQL schema and migrations

The owner explicitly selected MySQL for implementation. The earlier ERD draft proposed PostgreSQL and external authentication. This implementation keeps its business entities while choosing **MySQL 8.4 and local password authentication** for the current task.

## Migration order

1. `202612260001_identity_and_sessions.cjs`: users, roles, role assignments, three businesses, business memberships, sessions, authentication events and rate-limit buckets. Seeds roles/businesses only; no user passwords or demo administrators.
2. `202612260002_domain_tables.cjs`: remaining ERD tables, created before foreign-key wiring to support circular order/design/asset references.
3. `202612260003_relations_and_checks.cjs`: unique keys, foreign keys, composite ownership constraints, selected same-row checks and access indexes.

`schema-v1.json` is the frozen field inventory for migrations 2/3. Do not edit it after deploying these migrations: add a new numbered migration instead. The identity migration deliberately replaces external `auth_subject` with a password hash, authentication version and initial-password-change flag.

## Domain coverage

All 38 ERD tables are represented: users, roles, user_roles, businesses, business_members, recipients, products, product_variants, product_options, inventory_reservations, assets, gift_designs, design_versions, design_items, design_item_assets, chat_sessions, chat_messages, orders, order_items, order_approvals, change_requests, fulfillment_tasks, order_events, shipments, complaints, complaint_assets, campaigns, campaign_products, campaign_redemptions, contributions, contribution_entries, campaign_funding_allocations, campaign_expenses, payments, payment_events, refunds, audit_events and outbox_messages.

Three implementation tables are additional: `auth_sessions`, `auth_events` and `auth_rate_limits`. Knex owns `knex_migrations` and `knex_migrations_lock` for migration tracking. Business tables are empty until their actual features create records.

## MySQL adaptations

- UUIDs use CHAR(36), JSONB becomes JSON, and instants use DATETIME(3) with UTC database sessions/driver settings. Application display/scheduling can convert to Asia/Karachi.
- Currency/price columns remain exact DECIMAL values. Avoid floating-point arithmetic for money in future services.
- Tables use InnoDB and a consistent utf8mb4 collation, including both sides of foreign keys. Case-insensitive unique email/code keys prevent case-only duplicates; services normalize email on input.
- MySQL generated nullable unique columns implement the ERD’s active-order discount and open-shipment uniqueness rules. Nullable provider references use ordinary composite unique keys.
- Composite foreign keys tie recipients/designs/orders to their owners and financial allocations to their campaign. Simple foreign keys alone would not enforce those associations.
- Foreign keys use RESTRICT for retained business/financial history. Archive/anonymize through controlled services rather than cascading deletes.
- Inventory reservations store consumed/released quantities so partial receipts retain their outstanding quantity.

## What the database enforces vs future services

The implemented migrations enforce referential/ownership constraints and important same-row rules, such as positive payment/contribution amounts and either budget or product contribution shape. Authentication, role checks, account provisioning and session revocation are implemented services.

Cross-row business balances, campaign funding allocations, payment-provider settlement, stock consumption and production transitions must be implemented as transactional services in their corresponding feature tasks. The presence of their tables is not a claim that those services, every ERD enum/check or every operational workflow are finished. Do not expose raw table CRUD to public clients.

## Migration operations

```sh
npm run migrate
npm run migrate:status --prefix server
```

Back up non-disposable data before applying migrations. MySQL DDL commits implicitly; a partially failed DDL migration cannot be automatically made atomic by wrapping it in a Knex transaction. The rollback command is deliberately blocked unless `ALLOW_DESTRUCTIVE_ROLLBACK=yes` is explicitly set.

Database integration tests run on a separate disposable `giftloom_test_*` database. They exercise migration up, an idempotent second up, foreign-key ownership checks and full migration rollback.

Technical references: [Knex migrations](https://knexjs.org/guide/migrations.html), [Express session middleware](https://github.com/expressjs/session), [Vercel Node.js functions](https://vercel.com/docs/functions/runtimes/node-js).
