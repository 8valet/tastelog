const forbiddenPath = /(?:^|\/)(?:private|node_modules|work|test-results|playwright-report|\.vercel|\.next[^/]*)(?:\/|$)|(?:^|\/)\.env(?!\.example$)|\.log$/i;
const forbiddenContent = [
  /(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,})/,
  /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/,
  /eyJ[A-Za-z0-9_-]{15,}\.eyJ[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{15,}/,
];
const originalIdentity = ['aziz' + 'pixels.me', 'abdul' + 'aziz', 'vel' + 'dope', 'manual:' + 'confirmed:'];

export function excludedPath(file) {
  return forbiddenPath.test(file) ||
    /(?:^|\/)local\.properties$|\.(?:jks|keystore|apk|aab|idsig|perfetto-trace|pftrace|hprof|jfr)$/i.test(file) ||
    /(?:^|\/)(?:\.npmrc|\.pgpass|\.netrc|\.env\.example\..+|id_rsa|id_ed25519|\.ssh|backups?)(?:$|\/)|\.(?:dump|bak|pem|key|pfx|p12|sqlite3?|db|sql\.gz|har|trace)$/i.test(file);
}
export function sensitiveContent(text) {
  return forbiddenContent.some(pattern=>pattern.test(text))
    || /\bsb_secret_[\w-]{24,}/.test(text)
    || /postgres(?:ql)?:\/\/[^\/\s:'"]+:[^\s/'"]+@[^/\s'"]+/i.test(text)
    || /"format"\s*:\s*"media-library"/.test(text)
    || originalIdentity.some(value=>text.toLowerCase().includes(value));
}
