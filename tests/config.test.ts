import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyState, exportBackup, backupSchema } from '../lib/library/model.ts';
import { secureLibraryCookie, trialCookieOptions } from '../lib/library/session-cookie.ts';
import { libraryOrigin, sameOriginWrite } from '../lib/library/origin.ts';

test('Without a configured site only the existing Next origin is accepted', () => {
  const nextUrl = new URL('http://localhost:3211/admin/library');
  const headers = new Headers({ host: 'other.example', 'x-forwarded-host': 'other.example' });
  const request = { nextUrl, headers };
  assert.equal(sameOriginWrite(request, undefined), false);
  headers.set('origin', 'http://other.example');
  assert.equal(sameOriginWrite(request, undefined), false);
  headers.set('origin', nextUrl.origin);
  assert.equal(sameOriginWrite(request, undefined), true);
});

test('Docker uses the configured browser origin even when Next sees its internal bind address', () => {
  for (const site of ['http://localhost:46279', 'http://127.0.0.1:3311', 'http://[::1]:3100', 'https://shelf.example', 'https://shelf.example:8443']) {
    const { protocol, host } = new URL(site);
    const nextUrl = new URL(protocol + '//0.0.0.0:3000');
    const headers = new Headers({ host, origin: site });
    const request = { nextUrl, headers };
    assert.equal(libraryOrigin(request, site + '/'), site);
    assert.equal(sameOriginWrite(request, site), true);
    for (const other of ['null', site + '/', site + ', ' + site, nextUrl.origin, 'https://other.example']) {
      headers.set('origin', other);
      assert.equal(sameOriginWrite(request, site), false);
    }
    headers.delete('origin');
    assert.equal(sameOriginWrite(request, site), false);
  }
});

test('Only a matching request to a valid site can write, regardless of forwarded host headers', () => {
  const site = 'https://shelf.example';
  const nextUrl = new URL('https://0.0.0.0:3000');
  const headers = new Headers({ host: 'shelf.example', origin: site, 'x-forwarded-host': 'shelf.example' });
  const request = { nextUrl, headers };
  for (const invalid of ['', 'null', 'invalid', 'http://shelf.example', 'https://owner@shelf.example', site + '/library', site + '?x', site + '#x']) {
    assert.equal(libraryOrigin(request, invalid), null);
    assert.equal(sameOriginWrite(request, invalid), false);
  }
  headers.set('host', 'other.example');
  assert.equal(sameOriginWrite(request, site), false);
  headers.set('host', 'shelf.example:8443');
  assert.equal(sameOriginWrite(request, site), false);
  headers.set('host', 'shelf.example');
  headers.set('origin', 'http://shelf.example');
  assert.equal(sameOriginWrite(request, site), false);
  headers.set('origin', site);
  nextUrl.protocol = 'http:';
  assert.equal(libraryOrigin(request, site), null);
});

test('Only the isolated HTTP trial can use non-secure cookies in an optimized build', () => {
  const trial = {
    NODE_ENV: 'production', TASTELOG_LOCAL_TRIAL: '1',
    SITE_URL: 'http://localhost:46671',
    NEXT_PUBLIC_SUPABASE_URL: 'http://localhost:46672',
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'isolated-test-anon-key',
  };
  assert.equal(secureLibraryCookie(trial), false);
  assert.equal(secureLibraryCookie({NODE_ENV:'production'}), true);
  assert.equal(secureLibraryCookie({NODE_ENV:'development'}), false);
  for (const change of [
    {TASTELOG_LOCAL_TRIAL:undefined}, {SITE_URL:'https://localhost:46671'},
    {SITE_URL:'http://library.example:46671'}, {SITE_URL:'http://localhost.example:46671'},
    {NEXT_PUBLIC_SUPABASE_URL:'https://db.example'}, {NEXT_PUBLIC_SUPABASE_URL:'http://localhost:8080'},
    {NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:'other'},
  ]) {
    assert.equal(secureLibraryCookie({...trial,...change}), true);
    assert.equal(trialCookieOptions({...trial,...change}), undefined);
  }
});

test('Only disposable local trials name their session cookies by the configured app port', () => {
  const trial=(port:number)=>({
    NODE_ENV:'production',TASTELOG_LOCAL_TRIAL:'1',SITE_URL:'http://localhost:'+port,
    NEXT_PUBLIC_SUPABASE_URL:'http://localhost:'+(port+1),NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:'isolated-test-anon-key',
  });
  assert.deepEqual(trialCookieOptions(trial(46671)),{name:'sb-tastelog-trial-46671-auth-token'});
  assert.deepEqual(trialCookieOptions(trial(47891)),{name:'sb-tastelog-trial-47891-auth-token'});
  for (const other of [{NODE_ENV:'development'},{NODE_ENV:'production'},trial(1023),trial(65534)]) {
    assert.equal(trialCookieOptions(other),undefined);
  }
});

test('fresh state is empty and new backups round-trip with a neutral format', () => {
  const state = emptyState();
  for (const items of Object.values(state)) assert.deepEqual(items, []);
  const backup = exportBackup(state);
  assert.equal(backup.format, 'media-library');
  assert.equal(backup.version, 2);
  assert.deepEqual(backupSchema.parse(backup).state, state);
  assert.deepEqual(backupSchema.parse({ ...backup, version: 1, format: 'aziz-library' }).state, state);
  assert.equal(backupSchema.safeParse({ ...backup, format: 'unknown' }).success, false);
});
