import {test} from 'node:test';
import assert from 'node:assert/strict';
import {excludedPath,sensitiveContent} from '../scripts/release-policy.mjs';

test('Release checks catch renamed exports, credentials and sensitive file types',()=>{
  for(const file of ['android/local.properties','android/test.apk','keys/debug.keystore','bundle.aab','local.jks','app.apk.idsig',
    'phone.perfetto-trace','recording.pftrace','dump.hprof','profile.jfr']){
    assert.ok(excludedPath(file),file);
  }
  for(const file of ['.env.local','src/.env.example.bak','copy.dump','trace.har','some/owner.sqlite','copy.sql.gz','.pgpass','notes/backups/snapshot.json']){
    assert.ok(excludedPath(file),file);
  }
  for(const file of ['.env.example','supabase/migrations/001_install.sql','lib/library/backup.ts']){
    assert.equal(excludedPath(file),false,file);
  }
  assert.ok(sensitiveContent(JSON.stringify({format:'media-library',state:{}},null,2)));
  assert.ok(sensitiveContent('sb_secret_'+'x'.repeat(30)));
  assert.ok(sensitiveContent('postgresql://'+'tester:example'+'@db.invalid/postgres'));
  assert.equal(sensitiveContent('DATABASE_URL=\n'),false);
});
