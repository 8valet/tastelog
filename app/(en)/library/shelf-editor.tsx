'use client';

import { useState } from 'react';
import { eligibleTitles } from '../../../lib/library/shelves';
import type { LibraryState } from '../../../lib/library/model';
import { typeNames } from '../../../lib/library/media';
import { Choices, type EditorProps } from './library-settings';
import { FieldSelect } from './controls';

export function ShelfEditor({ state, save, busy }: EditorProps & { state: LibraryState }) {
  const published = state.publishedProfile;
  const [listId, setList] = useState(published?.featured?.listId ?? '');
  const [caption, setCaption] = useState(published?.featured?.caption ?? '');
  const [pins, setPins] = useState(published?.featured?.workIds ?? []);
  const [active, setActive] = useState(published?.rightNow ?? []);
  const lists = state.lists.filter(l => !l.deletedAt && l.visibility === 'public');
  const works = new Map(state.works.map(w => [w.id, w]));
  const title = (id: string) => {
    const w = works.get(id)!;
    return w.title + ' · ' + typeNames[w.type] + (w.year ? ' · ' + w.year : '');
  };
  const members = listId ? [...eligibleTitles(state, listId)] : [];
  const current = [...eligibleTitles(state)];
  return <section className="settings-section">
    <h3>Featured shelf</h3>
    {!published ? <p className="muted">Publish your profile to pin a public list and choose what’s on your Right now shelf.</p> : <>
      <p className="muted">Choose up to five public collection entries from a public list. Removing a pin keeps the list shared. Making the record private removes the pin, but a public list can still show its title.</p>
      <FieldSelect label="Public list" value={listId} options={[['', 'No featured list'], ...lists.map((l): [string,string] => [l.id, l.name])]} onChange={id => { setList(id); setPins([]); setCaption(''); }} />
      {listId && <>
        {members.length ? <Choices legend="Featured titles" options={members} selected={pins} label={title} update={setPins} limit={5} />
          : <p className="muted">There are no public collection entries in this list.</p>}
        <label className="form-field">Public caption<textarea value={caption} maxLength={280} onChange={e => setCaption(e.target.value)} /></label>
      </>}
      <h4>Right now</h4>
      <p className="muted">Only active, public titles you select here will appear. Choose up to five.</p>
      {current.length > 0 && <Choices legend="Active titles" options={current} selected={active} label={title} update={setActive} limit={5} />}
      <button className="secondary" disabled={busy || Boolean(listId && !pins.length)} onClick={() => save({
        op: 'shelves', rightNow: active, featured: listId ? { listId, caption, workIds: pins } : undefined,
      }, 'Public shelves updated.')}>Publish shelves</button>
    </>}
  </section>;
}
