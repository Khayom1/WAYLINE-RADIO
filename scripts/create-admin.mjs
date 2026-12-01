import { createInterface } from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';
import { hashPassword } from '../apps/api/src/password.js';
import { readHiddenInput } from './secret-prompt.mjs';
import { Pool } from 'pg';

if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required.');

const hasNonInteractiveCredentials = Boolean(process.env.ADMIN_EMAIL && process.env.ADMIN_PASSWORD);
const rl = hasNonInteractiveCredentials ? null : createInterface({ input, output });
const ask = async (key, question, fallback = '') => {
  if (process.env[key] !== undefined) return process.env[key];
  if (!rl) {
    if (fallback !== '') return fallback;
    throw new Error(key + ' is required in non-interactive mode.');
  }
  const answer = await rl.question(question);
  return answer === '' ? fallback : answer;
};
const db = new Pool({
  connectionString: process.env.DATABASE_URL,
  connectionTimeoutMillis: 5000,
  idleTimeoutMillis: 30000,
  statement_timeout: 30000,
  ssl: process.env.PGSSLMODE === 'require' ? { rejectUnauthorized: true } : undefined
});
let client;

try {
  const email = (await ask('ADMIN_EMAIL', 'Admin email: ')).trim().toLowerCase();
  const role = (await ask('ADMIN_ROLE', 'Role [platform_admin/company_admin] (default platform_admin): ', 'platform_admin')).trim() || 'platform_admin';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Invalid email.');
  if (!['platform_admin', 'company_admin'].includes(role)) throw new Error('Invalid role.');

  let companyId = null;
  if (role === 'company_admin') {
    const slug = (await ask('ADMIN_COMPANY_SLUG', 'Company slug (e.g. cnu): ')).trim();
    const company = await db.query('SELECT id FROM companies WHERE slug=$1 AND is_active=true', [slug]);
    if (!company.rowCount) throw new Error('Company not found. Create it first or use platform_admin.');
    companyId = company.rows[0].id;
  }

  let password;
  if (process.env.ADMIN_PASSWORD !== undefined) password = process.env.ADMIN_PASSWORD;
  else {
    rl?.close();
    password = await readHiddenInput(input, output, 'Admin password (minimum 12 characters): ');
  }
  if (password.length < 12) throw new Error('Password must contain at least 12 characters.');

  const hash = hashPassword(password);
  client = await db.connect();
  await client.query('BEGIN');
  const result = await client.query(
    'INSERT INTO users(email,password_hash,role) VALUES($1,$2,$3) RETURNING id,email,role',
    [email, hash, role]
  );
  if (companyId) {
    await client.query(
      'INSERT INTO company_memberships(user_id,company_id,role) VALUES($1,$2,$3)',
      [result.rows[0].id, companyId, 'company_admin']
    );
  }
  await client.query('COMMIT');
  console.log('Created administrator:', result.rows[0]);
} catch (error) {
  if (client) await client.query('ROLLBACK').catch(() => {});
  console.error(error.message);
  process.exitCode = 1;
} finally {
  client?.release();
  await db.end();
  rl?.close();
}
