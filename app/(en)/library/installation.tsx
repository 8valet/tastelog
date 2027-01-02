'use client';

import { createContext, useContext, useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';

type InstallEvent = Event & {prompt:()=>Promise<{outcome:'accepted'|'dismissed'}>};
type InstallState = {installed:boolean; install?:()=>Promise<void>; unavailable:boolean};
const Installation = createContext<InstallState|null>(null);
const displayQuery='(display-mode: standalone)';
function subscribe(notify:()=>void) {
  const display=window.matchMedia(displayQuery);
  display.addEventListener('change',notify);
  return ()=>display.removeEventListener('change',notify);
}
function displayMode() {
  if (window.matchMedia(displayQuery).matches || (navigator as Navigator & {standalone?:boolean}).standalone) return 'app';
  return window.isSecureContext && 'serviceWorker' in navigator ? 'browser':'limited';
}

// Keep the browser's one-use prompt alive across client-side view changes.
export function InstallProvider({enabled,children}:{enabled:boolean; children:ReactNode}) {
  const [prompt,setPrompt]=useState<InstallEvent|null>(null);
  const [installed,setInstalled]=useState(false);
  const [unavailable,setUnavailable]=useState(false);
  const mode=useSyncExternalStore(subscribe,displayMode,()=>'browser');
  useEffect(()=>{
    if (!enabled || process.env.NODE_ENV!=='production') return;
    const onPrompt=(event:Event)=>{
      if (typeof (event as InstallEvent).prompt!=='function') return;
      event.preventDefault();
      setPrompt(event as InstallEvent);
    };
    const onInstalled=()=>{
      setInstalled(true);
      setPrompt(null);
    };
    window.addEventListener('beforeinstallprompt',onPrompt);
    window.addEventListener('appinstalled',onInstalled);
    let active=true;
    if ('serviceWorker' in navigator && window.isSecureContext) {
      void Promise.resolve().then(()=>navigator.serviceWorker.register('/admin/tastelog-sw.js',{
        scope:'/admin/library',updateViaCache:'none',
      })).catch(()=>{if (active) setUnavailable(true);});
    }
    return ()=>{
      active=false;
      window.removeEventListener('beforeinstallprompt',onPrompt);
      window.removeEventListener('appinstalled',onInstalled);
    };
  },[enabled]);

  const install=async()=>{
    if (!prompt) return;
    setPrompt(null);
    try {
      await prompt.prompt();
    } catch {
      // The browser can revoke a prompt. Manual steps remain available.
    }
  };
  const value=enabled && process.env.NODE_ENV==='production'
    ? {installed:installed||mode==='app',unavailable:unavailable||mode==='limited',install:prompt ? install:undefined} : null;
  return <Installation.Provider value={value}>{children}</Installation.Provider>;
}

export function InstallHelp() {
  const app=useContext(Installation);
  if (!app) return null;
  if (app.installed) return <p className="muted" role="status">TasteLog is installed on this device.</p>;
  return <details className="utility install-help">
    <summary>Install TasteLog</summary>
    {app.install && <button className="primary" type="button" onClick={app.install}>Install on this device</button>}
    <p>In Safari on iPhone, tap Share, then Add to Home Screen. Turn on Open as Web App and tap Add.</p>
    <p>On Android or desktop, look for Install app or Add to Home Screen in your browser menu.</p>
    <p>While offline, keep this tab open to browse loaded titles and hold one progress update. Reconnect to confirm it.</p>
    {app.unavailable && <p role="status">Offline launch is unavailable in this browser. Open TasteLog over HTTPS or on localhost and allow site storage.</p>}
  </details>;
}
