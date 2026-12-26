import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { readConfig } from '../src/config.mjs';
import { createDb } from '../src/db.mjs';
import { hashPassword, passwordSchema } from '../src/passwords.mjs';
import { recordAuthEvent } from '../src/security.mjs';

const db = createDb(readConfig());
try {
  const input = z.object({ email: z.string().trim().email().max(254).transform(v => v.toLowerCase()),
    name: z.string().trim().min(2).max(100), password: passwordSchema }).parse({
    email: process.env.BOOTSTRAP_ADMIN_EMAIL, name: process.env.BOOTSTRAP_ADMIN_NAME, password: process.env.BOOTSTRAP_ADMIN_PASSWORD,
  });
  const hash = await hashPassword(input.password);
  await db.transaction(async trx => {
    const role = await trx('roles').where({ code: 'admin' }).forUpdate().first();
    if (!role) throw new Error('Run migrations first.');
    const existing = await trx('user_roles').where({ role_id: role.id }).first();
    if (existing) throw new Error('An administrator already exists. Bootstrap will not create another or reset any password.');
    if (await trx('users').where({ email: input.email }).first()) throw new Error('This email already belongs to another account.');
    const id = randomUUID();
    await trx('users').insert({ id, full_name: input.name, email: input.email, password_hash: hash });
    for (const code of ['customer', 'admin']) {
      const assigned = await trx('roles').where({ code }).first();
      await trx('user_roles').insert({ user_id: id, role_id: assigned.id, granted_by: id });
    }
    await recordAuthEvent(trx, id, 'first_admin_bootstrapped', id);
  });
  console.log('First administrator created. Remove bootstrap password variables from hosting settings.');
} catch (error) {
  console.error(error instanceof z.ZodError ? 'Set a valid bootstrap name, email and password (12 characters minimum, 72 UTF-8 bytes maximum).' : error.code ? 'Admin bootstrap failed. Check database access and whether this email already exists.' : error.message);
  process.exitCode = 1;
} finally { await db.destroy(); }
