'use client';

import { useEffect, useSyncExternalStore } from 'react';

const subscribe = (notify:()=>void) => {
  window.addEventListener('online',notify);
  window.addEventListener('offline',notify);
  return () => {
    window.removeEventListener('online',notify);
    window.removeEventListener('offline',notify);
  };
};

// The network indicator is a hint. Only the server response confirms a write.
export function useOffline() {
  return useSyncExternalStore(subscribe,()=>!navigator.onLine,()=>false);
}

export type PendingProgress = {
  workId:string; title:string; label:string; date:string; revision:number;
};

export function ConnectionNotice({offline,draft,stale,busy,discard,confirm}:{
  offline:boolean; draft:PendingProgress|null; stale:boolean; busy:boolean;
  discard:()=>void; confirm:()=>void;
}) {
  useEffect(()=>{
    if (!draft) return;
    const warn = (event:BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue=true;
    };
    window.addEventListener('beforeunload',warn);
    return ()=>window.removeEventListener('beforeunload',warn);
  },[draft]);

  if (!offline && !draft) return null;
  return <div className="connection-notice">
    {offline && <p role="status"><strong>You’re offline</strong> · You can browse titles loaded in this tab.</p>}
    {draft && <section aria-label="Pending progress">
      <p aria-live="polite"><strong dir="auto">{draft.title}</strong> · {draft.label} · {draft.date}</p>
      <p>{stale ? 'Your library changed. Check the latest progress before logging again.'
        : 'Unsaved in this tab only. '+(offline?'Reconnect to confirm.':'Ready to confirm.')}</p>
      <div className="editor-actions">
        <button type="button" className="primary" disabled={busy||offline||stale} onClick={confirm}>Save progress</button>
        <button type="button" className="secondary" disabled={busy} onClick={discard}>Discard</button>
      </div>
    </section>}
  </div>;
}
