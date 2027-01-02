import { useState } from 'react';
import { types, typeNames, type MediaType } from '../../../lib/library/media';
import { starterCategories } from '../../../lib/library/preferences';
import { Choices } from './library-settings';
import { Icon } from './controls';

type Props = {
  selected: MediaType[];
  busy: boolean;
  save: (next: MediaType[]) => Promise<boolean>;
};

const symbols: Record<MediaType, string> = {
  movies: 'M3 5h18v14H3z M7 5v14M17 5v14M3 10h4m10 0h4M3 14h4m10 0h4',
  tv: 'M3 5h18v13H3z M9 21h6',
  anime: 'M10 4Q10 12 2 13Q10 14 10 22Q11 14 18 13Q11 12 10 4Z M18 2v6M15 5h6',
  games: 'M7 6h10q3 0 4 6l1 6q-1 4-6-2H8q-5 6-6 2l1-6q1-6 4-6Z M6 11h4m-2-2v4m7-1h.4m2-2h.4',
  comics: 'M3 4h18v16H3z M10 4v16M10 12h11',
  books: 'M12 6Q7 3 2 5v14q5-2 10 1q5-3 10-1V5q-5-2-10 1v14',
  music: 'M22 12a10 10 0 1 1-20 0a10 10 0 1 1 20 0 M15 12a3 3 0 1 1-6 0a3 3 0 1 1 6 0',
};

export function StarterPicker({selected,busy,choosing,choose}:Omit<Props,'save'> & {
  choosing:boolean;choose:(next:MediaType[])=>void;
}) {
  const locked=busy&&!choosing;
  return <fieldset className="starter-picker" aria-busy={busy||choosing}>
    <legend>What do you want to track?</legend>
    <div>{types.map(type => {
      const active = selected.includes(type);
      return <button key={type} type="button" aria-pressed={active} aria-disabled={locked}
        onClick={() => {
          if (!locked) choose(active ? selected.filter(t => t !== type) : [...selected, type]);
        }}>
        <span><svg viewBox="0 0 24 24" aria-hidden="true"><path d={symbols[type]} /></svg>
          <Icon name={active ? 'check' : 'plus'} /></span>
        {typeNames[type]}
      </button>;
    })}
      <button type="button" className="starter-reset" disabled={locked || selected.join(',') === starterCategories.join(',')}
        onClick={() => choose([...starterCategories])}>Reset to defaults</button>
    </div>
    <p className="muted" role="status">{selected.length
      ? `${selected.length} selected. Change these anytime in Settings.`
      : 'Choose a category to add a title.'}</p>
  </fieldset>;
}

export function CategoryEditor({ selected, busy, save }: Props) {
  const [draft, setDraft] = useState(selected);
  return <>
    <p className="muted">Choose and reorder your categories across devices. Hiding a category keeps your history, imports and sharing settings unchanged.</p>
    <fieldset className="category-draft" disabled={busy}>
      <Choices legend="Your categories" options={types} selected={draft} label={t => typeNames[t]} update={setDraft} />
      {!draft.length && <p role="status">All categories are hidden. Enable one to add titles.</p>}
      <div className="editor-actions">
        <button type="button" className="primary" onClick={() => void save(draft)}>Save categories</button>
        <button type="button" className="text-button" onClick={() => setDraft([...starterCategories])}>Reset to defaults</button>
      </div>
    </fieldset>
  </>;
}
