const { randomUUID } = require('node:crypto');

const createTable = (db, name, fn) => db.schema.createTable(name, t => { t.engine('InnoDB'); t.charset('utf8mb4'); t.collate('utf8mb4_unicode_ci'); fn(t); });

exports.config = { transaction: false }; // MySQL DDL implicitly commits.
exports.up = async function (db) {
  await createTable(db, 'users', t => {
    t.engine('InnoDB'); t.charset('utf8mb4'); t.collate('utf8mb4_unicode_ci');
    t.uuid('id').primary(); t.string('full_name', 100).notNullable();
    t.string('email', 254).notNullable().unique(); t.string('phone', 32).nullable();
    t.string('password_hash', 255).notNullable();
    t.enu('account_status', ['active', 'suspended', 'anonymized']).notNullable().defaultTo('active');
    t.integer('auth_version').unsigned().notNullable().defaultTo(1);
    t.boolean('must_change_password').notNullable().defaultTo(false);
    t.dateTime('deleted_at', { precision: 3 }).nullable();
    t.dateTime('created_at', { precision: 3 }).notNullable().defaultTo(db.fn.now(3));
    t.dateTime('updated_at', { precision: 3 }).notNullable().defaultTo(db.fn.now(3));
  });
  await createTable(db, 'roles', t => {
    t.uuid('id').primary(); t.string('code', 32).notNullable().unique(); t.string('description').notNullable();
    t.dateTime('created_at', { precision: 3 }).notNullable().defaultTo(db.fn.now(3));
    t.dateTime('updated_at', { precision: 3 }).notNullable().defaultTo(db.fn.now(3));
  });
  await createTable(db, 'user_roles', t => {
    t.uuid('user_id').notNullable().references('id').inTable('users').onDelete('RESTRICT');
    t.uuid('role_id').notNullable().references('id').inTable('roles').onDelete('RESTRICT');
    t.uuid('granted_by').nullable().references('id').inTable('users').onDelete('RESTRICT');
    t.dateTime('granted_at', { precision: 3 }).notNullable().defaultTo(db.fn.now(3));
    t.primary(['user_id', 'role_id']);
  });
  await createTable(db, 'businesses', t => {
    t.uuid('id').primary(); t.string('name', 100).notNullable().unique(); t.string('business_type', 40).notNullable();
    t.boolean('active').notNullable().defaultTo(true);
    t.dateTime('created_at', { precision: 3 }).notNullable().defaultTo(db.fn.now(3));
    t.dateTime('updated_at', { precision: 3 }).notNullable().defaultTo(db.fn.now(3));
  });
  await createTable(db, 'business_members', t => {
    t.uuid('business_id').notNullable().references('id').inTable('businesses').onDelete('RESTRICT');
    t.uuid('user_id').notNullable().references('id').inTable('users').onDelete('RESTRICT');
    t.enu('member_role', ['owner', 'staff']).notNullable(); t.boolean('active').notNullable().defaultTo(true);
    t.dateTime('created_at', { precision: 3 }).notNullable().defaultTo(db.fn.now(3));
    t.dateTime('updated_at', { precision: 3 }).notNullable().defaultTo(db.fn.now(3));
    t.primary(['business_id', 'user_id']); t.index(['user_id', 'active']);
  });
  await createTable(db, 'auth_sessions', t => {
    t.string('sid', 128).primary();
    t.uuid('user_id').nullable().references('id').inTable('users').onDelete('RESTRICT');
    t.json('data').notNullable(); t.dateTime('expires_at', { precision: 3 }).notNullable().index();
    t.dateTime('updated_at', { precision: 3 }).notNullable().defaultTo(db.fn.now(3));
    t.index('user_id');
  });
  await createTable(db, 'auth_events', t => {
    t.uuid('id').primary(); t.uuid('user_id').nullable().references('id').inTable('users').onDelete('RESTRICT');
    t.uuid('actor_id').nullable().references('id').inTable('users').onDelete('RESTRICT');
    t.string('event', 64).notNullable();
    t.dateTime('created_at', { precision: 3 }).notNullable().defaultTo(db.fn.now(3));
    t.index(['user_id', 'created_at']);
  });
  await createTable(db, 'auth_rate_limits', t => {
    t.string('bucket', 64).primary(); t.integer('hits').unsigned().notNullable();
    t.dateTime('expires_at', { precision: 3 }).notNullable().index();
  });
  await db('roles').insert([
    { id: randomUUID(), code: 'customer', description: 'Own recipient profiles and gift orders' },
    { id: randomUUID(), code: 'vendor', description: 'Assigned business catalog and fulfilment' },
    { id: randomUUID(), code: 'admin', description: 'Giftloom operations administration' },
  ]);
  await db('businesses').insert([
    { id: randomUUID(), name: 'Wallpost.pk', business_type: 'prints_and_frames' },
    { id: randomUUID(), name: 'Waxnwick', business_type: 'candles' },
    { id: randomUUID(), name: "Abeha’s flower business", business_type: 'flowers' },
  ]);
};
exports.down = async function (db) {
  for (const table of ['auth_rate_limits', 'auth_events', 'auth_sessions', 'business_members', 'businesses', 'user_roles', 'roles', 'users']) {
    await db.schema.dropTable(table);
  }
};
