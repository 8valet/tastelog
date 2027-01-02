// WebKit does not send Secure cookies over the disposable trial's loopback HTTP.
// Derive this solely from server configuration, never from a request host.
type Environment=Record<string,string|undefined>;
function trialPort(env:Environment) {
  if (env.TASTELOG_LOCAL_TRIAL !== '1' ||
      env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY !== 'isolated-test-anon-key') return;
  const port = /^http:\/\/localhost:(\d{4,5})$/.exec(env.SITE_URL ?? '')?.[1];
  if (!port || Number(port) < 1024 || Number(port) > 65533) return;
  if (env.NEXT_PUBLIC_SUPABASE_URL === 'http://localhost:' + (Number(port) + 1)) return Number(port);
}

export function secureLibraryCookie(env: Environment = process.env) {
  if (env.NODE_ENV === 'development' || env.NODE_ENV === 'test') return false;
  return trialPort(env) === undefined;
}

// Cookies on localhost share a host across ports. Keep a trial sign-in from
// replacing another preview's session. Ordinary installations retain the SDK default.
export function trialCookieOptions(env: Environment = process.env) {
  const port=trialPort(env);
  return port === undefined ? undefined : {name:'sb-tastelog-trial-'+port+'-auth-token'};
}
