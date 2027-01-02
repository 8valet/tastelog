'use client';

import {useChoice} from './journal-tools';
import { useRef, useState } from 'react';
import { typeNames, statusFilterOptions, type MediaType } from '../../../lib/library/media';
import { MobileToolbar, type PhoneLibrary } from './mobile-library';
import { FieldSelect, Icon, Modal, RatingFilter, ratingFilterLabel, useRatingScale } from './controls';

const sortOptions: [string,string][] = [
  ['', 'Collection order'], ['highest', 'My rating: highest'], ['lowest', 'My rating: lowest'],
  ['newest', 'Release: newest'], ['oldest', 'Release: oldest'], ['title', 'Title A–Z'], ['updated', 'Recently updated'],
];

export function CollectionSearch({query, books, onSearch}: {
  query: string; books: boolean; onSearch: (query:string)=>void;
}) {
  return <form className="collection-search-form" role="search" onSubmit={event=>{
    event.preventDefault();
    onSearch(String(new FormData(event.currentTarget).get('q') ?? '').trim());
  }}>
    <label className="sr-only" htmlFor="collection-q">Search saved titles</label>
    <input className="collection-search" id="collection-q" name="q" type="search"
      placeholder={books ? 'Title or author' : 'Search your collection'} defaultValue={query} key={query} maxLength={200} />
    <button type="submit" aria-label="Search"><Icon name="search"/></button>
  </form>;
}

export function CollectionToolbar({ phoneLibrary, listName, actions, loading, failed, globalSearch, customize, categories, filters, selectedStatus, navigateFilter, results, decadeOptions, reset, mobile, list, setList, pick }: {
  phoneLibrary?: PhoneLibrary; listName?: string; actions?: React.ReactNode; loading: boolean; failed: boolean;
  globalSearch:()=>void; customize?: () => void; pick?: () => void; mobile: boolean; list: boolean; setList: (list: boolean) => void;
  categories: MediaType[]; filters: Record<string,string>; selectedStatus: string;
  navigateFilter: (key: string, value: string) => void; results: { genres: [string, number][]; years: number[]; total: number };
  decadeOptions: [string,string][]; reset: () => void;
}) {
  const [density,setDensity]=useChoice('density',['standard','compact','large']);
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const close = () => { setOpen(false); requestAnimationFrame(() => trigger.current?.focus()); };
  const {scale} = useRatingScale();
  const sort = sortOptions.find(([key]) => key === filters.sort)?.[1];
  const status = statusFilterOptions(filters.type).find(([key]) => key === selectedStatus)?.[1];
  const quickStatus = mobile && !!customize && !filters.list && ['all','active','backlog'].includes(selectedStatus);
  const chips: [string, string, string][] = [];
  if (filters.list) chips.push(['list','List',listName || 'List']);
  if (filters.q) chips.push(['q','Search',filters.q]);
  if (mobile && status && !quickStatus) chips.push(['status','Status',status]);
  if (filters.type === 'music' && filters.musicKind) chips.push(['musicKind','Music type',filters.musicKind]);
  if (filters.genre) chips.push(['genre','Genre',filters.genre]);
  if (filters.rating) chips.push(['rating','Rating',ratingFilterLabel(filters.rating,scale)]);
  if (filters.decade) chips.push(['decade','Decade',filters.decade + 's']);
  if (filters.year) chips.push(['year','Release year',filters.year]);
  if (filters.sort && sort) chips.push(['sort','Sort by',sort]);
  const count = chips.filter(([key]) => key !== 'q' && key !== 'list').length;
  const total = results.total;
  const pending = loading ? 'Loading titles…' : failed ? 'Results unavailable' : '';
  const years = [...new Set([...results.years.map(String), ...(filters.year ? [filters.year] : [])])];
  return <>
    {mobile ? <MobileToolbar library={phoneLibrary} globalSearch={globalSearch} customize={customize} pick={pick} categories={categories} filters={filters}
      quickStatus={quickStatus ? selectedStatus : undefined}
      navigate={navigateFilter} showFilters={() => setOpen(true)} trigger={trigger} /> : <div className="browse-toolbar">
      <div className="category-line" role="group" aria-label="Choose category">
        <button className="filter" aria-pressed={!filters.type || filters.type==='all'} onClick={() => navigateFilter('type', '')}>All</button>
        {categories.map(t => <button key={t} className="filter" aria-pressed={filters.type === t} onClick={() => navigateFilter('type', filters.type === t ? '' : t)}>{typeNames[t]}</button>)}
        {customize && <button type="button" className="customize-library" onClick={customize} aria-haspopup="dialog">Customize library</button>}
      </div>
      <div className="search-line">
        <button className="secondary filters-trigger" type="button" ref={trigger} aria-haspopup="dialog" onClick={() => setOpen(true)}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 7h6m4 0h10M2 17h11m4 0h5"/><circle cx="10" cy="7" r="2.5"/><circle cx="15" cy="17" r="2.5"/></svg>
          Filters{count > 0 && ' · ' + count}
        </button>
      </div>
            <div className="collection-statuses" role="group" aria-label="Filter by status">
              {statusFilterOptions(filters.type).map(([status, label]) => <button key={status} type="button" aria-pressed={selectedStatus === status} onClick={() => navigateFilter('status', selectedStatus === status ? 'all' : status)}>{label}</button>)}
              <button type="button" aria-pressed={selectedStatus === 'all'} onClick={() => navigateFilter('status', 'all')}>All statuses</button>
            </div>

    </div>}
    {open && <Modal title="Collection filters" close={close}>
      <div className="sheet-controls">
        {mobile && <>
          <div className="layout-switch" role="group" aria-label="Display">
            <button aria-pressed={!list} onClick={() => setList(false)}>Cover grid</button>
            <button aria-pressed={list} onClick={() => setList(true)}>Reading list</button>
          </div>
          <FieldSelect compact label="Status" value={selectedStatus} options={[[ 'all', 'All statuses' ], ...statusFilterOptions(filters.type)]} onChange={v => navigateFilter('status', v)} />
        </>}
        {filters.type==='music' && <FieldSelect compact label="Music type" value={filters.musicKind || ''} onChange={v=>navigateFilter('musicKind',v)}
          options={[['','All music'],['album','Albums'],['artist','Artists'],['track','Tracks']]} />}
              <FieldSelect compact label="Genre" value={filters.genre || ''} options={[['', 'All genres'], ...results.genres.map(([g, n]): [string, string] => [g, `${g} (${n})`]), ...(filters.genre && !results.genres.some(([g]) => g === filters.genre) ? [[filters.genre, `${filters.genre} (0)`] as [string, string]] : [])]} onChange={v => navigateFilter('genre', v)} />
              <RatingFilter value={filters.rating || ''} onChange={v => navigateFilter('rating', v)} />
              <FieldSelect compact label="Decade" value={filters.decade || ''} options={decadeOptions} onChange={v => navigateFilter('decade', v)} />

        <FieldSelect compact={mobile} label="Release year" value={filters.year || ''} options={[['', 'Any year'], ...years.map((y): [string,string] => [y,y])]} onChange={v => navigateFilter('year', v)} />
        <FieldSelect compact={mobile} label="Sort by" value={filters.sort || ''} options={sortOptions} onChange={v => navigateFilter('sort', v)} />{!mobile && <div className="layout-switch"><button aria-pressed={!list} onClick={() => setList(false)}>Posters</button><button aria-pressed={list} onClick={() => setList(true)}>List</button></div>}
        {!mobile && !list && <FieldSelect label="Cover size" value={density} options={[[ 'standard','Standard'],['compact','Compact'],['large','Large']]} onChange={setDensity}/>}
        <p className="muted">Genre counts are for this category before other filters.</p>
        <div className="editor-actions">
          <span className="matching-count" role="status">{pending || (total === 1 ? '1 matching title' : total + ' matching titles')}</span>
          <button className="primary" onClick={close}>Show results</button>
          <button className="secondary" onClick={reset}>Reset filters</button>
        </div>
      </div>
    </Modal>}
    <div className={mobile && !chips.length ? 'sr-only' : 'collection-summary'}>
      <p className="results-count" role="status">{pending || (total === 1 ? '1 title' : total + ' titles')}</p>
      {chips.length > 0 && <div className="active-filters" role="group" aria-label="Applied filters">
        {chips.map(([key, label, value]) =>
          <button className="chip" key={key} onClick={() => navigateFilter(key, key === 'status' ? 'all' : '')}>
            <span className="sr-only">{label}: </span><span className="chip-value">{value}</span><Icon name="close" />
          </button>)}
        {chips.some(([key]) => key !== 'list') && <button className="text-button" onClick={reset}>Reset filters</button>}
      </div>}
      {actions}
    </div>
  </>;
}
