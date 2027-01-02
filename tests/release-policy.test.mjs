import {test} from 'node:test';
import assert from 'node:assert/strict';
import {excludedPath,sensitiveContent} from '../scripts/release-policy.mjs';
import {mkdtempSync,rmSync,symlinkSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {readLocalText} from '../scripts/local-file.mjs';

test('Release and feedback readers enforce byte limits and refuse non-regular input',()=>{
  const dir=mkdtempSync(join(tmpdir(),'tastelog-reader-'));
  try{
    const file=join(dir,'sample.json');
    writeFileSync(file,'é');
    assert.equal(readLocalText(file,{limit:2}),'é');
    assert.throws(()=>readLocalText(file,{limit:1}),/size limit/);
    assert.throws(()=>readLocalText(dir));
    if(process.platform!=='win32'){
      const link=join(dir,'link.json');
      symlinkSync(file,link);
      assert.throws(()=>readLocalText(link));
    }
  }finally{rmSync(dir,{recursive:true,force:true});}
});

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
