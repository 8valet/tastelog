import { readFile, readdir } from 'node:fs/promises';
export const ownerId = '11111111-1111-4111-8111-111111111111';
export const strangerId = '22222222-2222-4222-8222-222222222222';
export const bootstrap = `create role anon; create role authenticated; create schema auth; create table auth.users(id uuid primary key); create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$; grant usage on schema auth to anon,authenticated; grant execute on function auth.uid() to anon,authenticated;`;
// Mirrors the migration ledger used by upgrades. Apply each file transactionally.
export async function upgrade(db, through) {
  const applied = new Set((await db.query('select name from fixture_migrations')).rows.map(row => row.name));
  const directory = new URL('../../supabase/migrations/', import.meta.url);
  const migrations = (await readdir(directory)).filter(name => name.endsWith('.sql')).sort();
  const added = [];
  for (const name of migrations) {
    if (through && name > through) break;
    if (applied.has(name)) continue;
    const sql = await readFile(new URL(name, directory), 'utf8');
    await db.transaction(async tx => {
      await tx.exec(sql);
      await tx.query('insert into fixture_migrations(name) values ($1)', [name]);
    });
    added.push(name);
  }
  return added;
}
export async function initialize(db, through) {
  await db.exec(bootstrap + 'create table fixture_migrations(name text primary key);');
  await upgrade(db, through);
  await db.query('insert into auth.users(id) values($1),($2)', [ownerId, strangerId]);
  await db.query('insert into public.library_owners(id) values($1)', [ownerId]);
}
