// Inspect built packages locally. No device, signing material or account required.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {join} from 'node:path';

const sdk = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT;
assert.ok(sdk, 'Set ANDROID_HOME first.');
const tools = join(sdk, 'build-tools', '37.0.0');
const java = process.env.JAVA_HOME ? join(process.env.JAVA_HOME, 'bin', 'java') : 'java';
const options = {encoding: 'utf8', windowsHide: true};
const aapt = join(tools, process.platform === 'win32' ? 'aapt2.exe' : 'aapt2');

for (const [module, variant, id, activity] of [
  ['app', 'local', 'app.tastelog.client', 'app.tastelog.client.LibraryActivity'],
  ['native', 'local', 'app.tastelog.mobile', 'app.tastelog.mobile.MainActivity'],
  ['native', 'benchmark', 'app.tastelog.mobile.benchmark', 'app.tastelog.mobile.GridBenchmarkActivity'],
]) {
  const apk = join('android',module,'build','outputs','apk',variant,`${module}-${variant}.apk`);
  execFileSync(java, ['-jar',join(tools,'lib','apksigner.jar'),'verify',apk], options);
  const info = execFileSync(aapt, ['dump','badging',apk], options);
  assert.ok(info.includes(`package: name='${id}'`), 'Unexpected application ID');
  assert.ok(info.includes(`launchable-activity: name='${activity}'`), 'Unexpected launcher');
  assert.doesNotMatch(info, /application-debuggable/);
  if (variant === 'benchmark') {
    assert.doesNotMatch(info, /android\.permission\.(?:INTERNET|ACCESS_NETWORK_STATE|ACCESS_LOCAL_NETWORK|POST_NOTIFICATIONS|RECEIVE_BOOT_COMPLETED)/);
    assert.doesNotMatch(info, /android\.intent\.action\.SEND|app\.tastelog\.mobile\.MainActivity/);
  } else {
    assert.match(info, /android\.permission\.INTERNET/);
    assert.doesNotMatch(info, /GridBenchmarkActivity/);
  }
  console.log(`Verified ${id} (${variant}).`);
}
