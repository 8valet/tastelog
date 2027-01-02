'use client';

import {Banner,ProfileExtras} from './profile-extras';
import type {LibraryState} from '../../../lib/library/model';
import {profilePhoto} from './profile-photo';
import {accentStyle,type PickAccent} from './accent';
import { useState } from 'react';
import { defaultAppearance, avatars, profileFields, type Profile, type Published } from '../../../lib/library/preferences';
import { typeNames, types, overviewTypes } from '../../../lib/library/media';
import { AppearancePicker, Choices, type EditorProps } from './library-settings';

export function avatarInitials(profile: Profile) {
  if (profile.photo || (profile.avatar && profile.avatar !== 'initials')) return '';
  return profile.name.trim().split(/\s+/).slice(0, 2).map(part => Array.from(part)[0]).join('').toLocaleUpperCase() || 'T';
}
export function Avatar({ profile }: { profile: Profile }) {
  return <span className="profile-avatar" aria-hidden="true">
    {profile.photo ? (
      // Only a local, size-limited data URI is accepted.
      // eslint-disable-next-line @next/next/no-img-element
      <img src={profile.photo} width={240} height={240} alt="" />
    ) : !profile.avatar || profile.avatar === 'initials' ? avatarInitials(profile) :
      <svg viewBox="0 0 64 64">
        <circle cx="32" cy="32" r="29" opacity=".35" />
        {profile.avatar === 'sun' ? <>
          <circle cx="32" cy="32" r="12" fill="currentColor" />
          {Array.from({length:12}, (_, i) => <path key={i} d="M32 11v6" transform={'rotate(' + i*30 + ' 32 32)'} />)}
        </> : profile.avatar === 'moon' ?
          <path fill="currentColor" d="M33 14a18 18 0 1 0 17 23 17 17 0 0 1-17-23M43 16l2 6 6 2-6 2-2 6-2-6-6-2 6-2Z" /> :
          <><circle cx="39" cy="22" r="7" fill="currentColor" /><path d="M10 43l16-21 14 21m-6-8 7-7 13 15zm-35 0h33" /></>}
      </svg>}
  </span>;
}

export function ProfileEditor({ state, draft, published, save, busy, choose, initialAccent }: EditorProps & { state:LibraryState; choose:PickAccent; initialAccent?:Profile['accent']; draft?: Profile; published?: Published }) {
  const [profile, set] = useState<Profile>(() => ({...profileFields(draft ?? published ?? { name: '', bio: '' }),...(initialAccent&&{accent:initialAccent})}));
  const [processing,processImage]=useState(false);
  const [problem,setProblem]=useState('');
  const valid = Boolean(profile.name.trim()) && !busy && !processing;
  return <section className="settings-section" id="profile" data-accent={profile.accent??'monochrome'} style={accentStyle(profile.accent)}>
    <h3>Profile</h3>
    <p className="muted">{published ? 'Your published profile stays as it is until you publish again.' : 'Save a private draft, then publish when you’re ready.'}</p>
    <Banner profile={profile}/>
    <div className="profile-sample" data-accent={profile.accent ?? defaultAppearance.accent} style={accentStyle(profile.accent)}>
      <Avatar profile={profile} /><div><strong dir="auto">{profile.name || 'Your name'}</strong>{profile.tagline&&<p className="tagline" dir="auto">{profile.tagline}</p>}<p dir="auto">{profile.bio || 'Your introduction'}</p></div>
    </div>
    <label className="form-field">Display name<input value={profile.name} maxLength={60} onChange={e => set({ ...profile, name: e.target.value })} /></label>
    <label className="form-field">Introduction<textarea maxLength={280} value={profile.bio} onChange={e => set({ ...profile, bio: e.target.value })} /></label>
    <ProfileExtras state={state} profile={profile} update={patch=>set(current=>({...current,...patch}))} disabled={processing||busy} processing={processImage} problem={setProblem}/>
    <div className="settings-columns">
      <fieldset className="visual-options"><legend>Avatar</legend>{avatars.map(avatar =>
        <button key={avatar} type="button" aria-label={avatar} disabled={processing} aria-pressed={!profile.photo&&(profile.avatar ?? 'initials') === avatar} onClick={() => {setProblem('');set({ ...profile, avatar, photo:undefined });}}>
          <Avatar profile={{ ...profile, avatar, photo:undefined }} />
        </button>)}
        <div className="photo-tools">
          {profile.photo&&<Avatar profile={profile}/>}
          <label className="secondary">{profile.photo?'Replace picture':'Upload picture'}
            <input type="file" className="sr-only" accept="image/jpeg,image/png,image/webp" disabled={processing||busy}
              onChange={async e=>{
                const file=e.target.files?.[0];e.target.value='';
                if(!file)return;
                processImage(true);setProblem('');
                try{
                  const photo=await profilePhoto(file);
                  set(current=>({...current,photo}));
                }catch{setProblem('Choose a readable JPG, PNG or WebP up to 8 MB.');}
                finally{processImage(false);}
              }} />
          </label>
          {profile.photo&&<button type="button" className="text-button" disabled={processing} onClick={()=>{setProblem('');set({...profile,photo:undefined});}}>Remove picture</button>}
        </div>
        <p className="muted">JPG, PNG or WebP up to 8 MB. Your picture is cropped on this device and stays private until you publish your profile.</p>
        {processing&&<p role="status">Preparing picture…</p>}
        {problem&&<p role="alert">{problem}</p>}
      </fieldset>
    </div>
    <AppearancePicker value={profile} change={patch => {
      set({ ...profile, ...patch });
      if(patch.accent)choose({scope:'profile',accent:patch.accent});
    }} />
    <details className="order-options"><summary>Visitor category order</summary>
      <p className="muted">Hidden categories stay out of the overview, collection and diary by default. Shared items remain public through direct links and public lists.</p>
      <Choices legend="Visitor categories" options={types} selected={profile.visibleTypes ?? overviewTypes} label={t => typeNames[t]} update={visibleTypes => set({ ...profile, visibleTypes })} />
    </details>
    <div className="editor-actions">
      <button className="primary" disabled={!valid} onClick={() => save({ op: 'profile-draft', profile }, 'Private draft saved.')}>Save privately</button>
      <button className="secondary" disabled={!valid} onClick={() => save({ op: 'profile-publish', profile }, 'Profile published.')}>Publish profile</button>
      {published && <button className="text-button" disabled={busy} onClick={() => save({ op: 'profile-unpublish' }, 'Profile and pinned shelves unpublished.')}>Unpublish profile</button>}
    </div>
    {published && <p className="muted">Unpublishing clears your profile and pins. Your public lists, records and diary entries stay shared.</p>}
  </section>;
}
