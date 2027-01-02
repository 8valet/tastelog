// Scan only tracked release files. Never print a matching secret.
import { execFileSync } from 'node:child_process';
import { excludedPath, sensitiveContent } from './release-policy.mjs';
import { readLocalText } from './local-file.mjs';
const files = execFileSync('git', ['ls-files', '-z'], { encoding: 'utf8' }).split('\0').filter(Boolean);
if (!files.length) throw new Error('No tracked release files to check. Stage the intended release first.');
let failed = false;
// A complete project can appear to pass when a new source directory is untracked.
// Don't open or print the names of files outside the reviewed index.
const extra = execFileSync('git', ['ls-files', '--others', '--exclude-standard', '-z'], {encoding:'utf8'}).split('\0').filter(Boolean);
if (extra.length) {
  console.error(`Review ${extra.length} untracked files before verifying the final candidate.`);
  failed = true;
}
for (const file of files) {
  if (excludedPath(file)) { console.error(`Excluded release path: ${file}`); failed = true; continue; }
  let contents;
  try {
    contents = readLocalText(file, {skipContents: /\.(?:png|jpe?g|webp|gif|ico)$/i.test(file)});
  } catch {
    console.error(`Unreadable or non-regular release file: ${file}`);
    failed = true;
    continue;
  }
  if (sensitiveContent(contents)) {
    console.error(`Review possible secret or personal content in: ${file}`); failed = true;
  }
}
if (failed) process.exit(1);
console.log(`Release scan passed for ${files.length} tracked files.`);
