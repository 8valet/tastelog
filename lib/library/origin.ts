type OriginRequest = {
  headers: Pick<Headers, 'get'>;
  nextUrl: Pick<URL, 'origin' | 'protocol'>;
};

// In standalone builds Next can construct nextUrl from the container bind
// address. Trust only the configured public origin, never a forwarded hostname.
export function libraryOrigin(request: OriginRequest, configured: string | undefined) {
  if (configured === undefined) return request.nextUrl.origin;
  try {
    const site = new URL(configured);
    if (configured.replace(/\/$/, '') !== site.origin) return null;
    const loopback = ['localhost', '127.0.0.1', '[::1]'].includes(site.hostname);
    if (site.protocol !== 'https:' && !(site.protocol === 'http:' && loopback)) return null;
    if (request.nextUrl.protocol !== site.protocol || request.headers.get('host')?.toLowerCase() !== site.host) return null;
    return site.origin;
  } catch {
    return null;
  }
}

export function sameOriginWrite(request: OriginRequest, configured: string | undefined) {
  const expected = libraryOrigin(request, configured);
  return expected !== null && request.headers.get('origin') === expected;
}
