// Network only. Keep library HTML, API responses, artwork, and queued writes
// out of Cache Storage. The fallback contains no account or request data.
const offlineDocument = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <meta name="theme-color" content="#070809">
  <title>Offline · TasteLog</title>
  <style>
    body{background:#070809;color:#f1f2ef;color-scheme:dark;margin:0;display:grid;
         place-items:center;min-height:100vh;min-height:100svh;font:16px/1.55 system-ui,sans-serif}
    main{max-width:22em;padding:32px;text-align:center}
    svg{vertical-align:middle;margin-right:8px}
    strong{font-size:21px;letter-spacing:-.04em}
    h1{font-size:30px;letter-spacing:-.035em;margin:40px 0 8px}
    p{margin:0 0 28px;color:#b7babe}
    a{display:inline-block;color:#070809;background:#f1f2ef;font-weight:650;
      text-decoration:none;padding:12px 26px;border-radius:13px;outline-offset:5px}
  </style>
</head>
<body>
  <main>
    <strong><svg viewBox="0 0 24 24" width="23" height="23" aria-hidden="true"><path d="M3 4v16m7-13v13m6-17 5 16" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round"/></svg>TasteLog</strong>
    <h1>You’re offline</h1>
    <p>Reconnect to open your library. Private titles and notes stay off this screen.</p>
    <a href="/admin/library">Try again</a>
  </main>
</body>
</html>`;

self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));
self.addEventListener('fetch',event=>{
  const request=event.request;
  if (request.method!=='GET' || request.mode!=='navigate') return;
  const url=new URL(request.url);
  if (url.origin!==self.location.origin || url.pathname!=='/admin/library') return;
  event.respondWith(fetch(request).catch(()=>new Response(offlineDocument,{
    status:503,
    headers:{
      'Content-Type':'text/html; charset=utf-8',
      'Cache-Control':'no-store',
      'Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'",
      'X-Content-Type-Options':'nosniff',
      'Referrer-Policy':'no-referrer',
    },
  })));
});
