'use client';
import Link from 'next/link';
import {panels,settingsSection,pageLabelFor} from '../../../lib/library/page-label';
import {ProgressMeter} from './progress-meter';
import {BulkEditor} from './bulk-editor';
import {Banner,Highlights} from './profile-extras';
import {ArtworkEditor} from './artwork';
import { FindTitle, TitleButton,type HistoryItems } from './library-navigation';
import { StarterSamples } from './starter-samples';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { startTransition, useEffect,useEffectEvent, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { applyCommand, encodeRestore, browse, Command, DiaryEvent, emptyState, LibraryList, LibraryRecord, LibraryState, typeNames, types, Work } from '../../../lib/library/model';
import { restoredLibrary, reviewBackup, sharingCounts } from '../../../lib/library/backup';
import { libraryConfig } from '../../../lib/config';
import { addActions, collectionStatus, mediaByType, mediaType, overviewTypes, statusesFor, statusFilterOptions } from '../../../lib/library/media';
import { FieldSelect, Icon, Modal, RatingInput, RatingScaleProvider, Stars, useRatingScale } from './controls';
import { matchesTitle } from '../../../lib/library/text';
import { browseDiary, overviewPicks } from '../../../lib/library/discovery';
import { CatalogRepair, ImportReview } from './catalog-repair';
import { TraktConnection } from './trakt-connection';
import { parseQuickLink, diaryLabel, stepFor, type QuickHint } from '../../../lib/library/quick-add';
import { PasteLink, QuickSource } from './quick-source';
import {Fragment} from 'react';
import {Calendar,DisplayPrefs,useChoice} from './journal-tools';
import { ListeningPanel } from './listening-panel';
import { Connections, HarborAction } from './connections';
import { Daily } from './daily';
import {Memories,SharedMemory} from './memories';
import {DiaryTools, PhoneDiaryEntry} from './phone-diary';
import {QuickEdit,TitlePage} from './title-page';
import {Community} from './community';
import { AddTitle } from './add-title';
import { SessionMinutes } from './phone-quick-add';
import { PhoneDisplay, usePhoneDisplay } from './phone-display';
import { ReleaseNotice } from './regional-calendar';
import { Insights } from './insights';
import { TransferReview } from './transfer-review';
import { SharingReview, WorkspaceSettings } from './library-settings';
import { ProfileEditor, Avatar, avatarInitials } from './profile-editor';
import { ShelfEditor } from './shelf-editor';
import { CategoryEditor, StarterPicker } from './category-picker';
import { OwnerHome, Welcome } from './owner-home';
import { PublicHome } from './public-home';
import { ReadingEditor, ReadingGoal } from './book-fields';
import { ReadingSheet } from './reading-sheet';
import { musicLabels } from '../../../lib/library/music';
import { ListeningReview } from './listening-review';
import { ListeningMonth, AlbumTracks, Ownership, formatPatch } from './music-fields';
import { editionText, positionText } from '../../../lib/library/books';
import { Journal, Spotlight } from './home-layouts';
import { PhoneContinue, PhoneJournal, PhoneSpotlight, ShelfFan } from './phone-overview';
import { ConnectionNotice, useOffline, type PendingProgress } from './connection';
import { InstallHelp } from './installation';
import {accentStyle,useAccents,type PickAccent} from './accent';
import {FavoriteShelves} from './favorite-shelves';
import { defaultAppearance, sections } from '../../../lib/library/preferences';
import { MobileCaption, MobileDisclosure, MobileRow, PhoneIcon, useMobileLayout } from './mobile-library';
import { CollectionSearch, CollectionToolbar } from './collection-toolbar';
import { plannedTitles } from '../../../lib/library/roulette';
import {IdentityPanel, IdentityShelf, ListNote} from './identity';
import { Cover, ArtworkContext, IllustrationContext } from './cover';
import { LibraryStats, type StatsPeriod } from './library-stats';
import { LibraryRoulette } from './library-roulette';

type Snapshot = { state: LibraryState; revision: number; owner: boolean };
type BrowsePage = ReturnType<typeof browse>;
type Props = { initial: Snapshot; initialPhone?:boolean; initialDay?:string; initialBrowse?: BrowsePage; visitorPreview?: boolean; preview?: boolean; configured: boolean; catalogs: Record<Work['type'], boolean>; initialError?: string; admin?: boolean };
type Save = (command: Command, message?: string, undoable?: boolean, onSaved?: () => void) => Promise<boolean>;
type LibraryViewLinkProps = Omit<React.AnchorHTMLAttributes<HTMLAnchorElement>, 'href'> & { href: string };
function dayChanges(notify:()=>void) {
  const timer=window.setInterval(notify,60_000);
  document.addEventListener('visibilitychange',notify);
  window.addEventListener('pageshow',notify);
  return ()=>{
    window.clearInterval(timer);
    document.removeEventListener('visibilitychange',notify);
    window.removeEventListener('pageshow',notify);
  };
}
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const statusText = (r?: LibraryRecord, type?: Work['type']) => statusesFor(type).find(([v]) => v === r?.status)?.[1] || 'Not in collection';
function pushLibraryUrl(url: string, scrollToTop = false) {
  window.history.pushState(null, '', url);
  if (scrollToTop) window.scrollTo(0, 0);
}
function LibraryViewLink({ href, onClick, ...props }: LibraryViewLinkProps) {
  return <a {...props} href={href} onClick={event => {
    onClick?.(event);
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    if (event.currentTarget.target && event.currentTarget.target !== '_self') return;
    const destination = new URL(href, window.location.href);
    if (destination.origin !== window.location.origin || destination.pathname !== window.location.pathname) return;
    event.preventDefault();
    pushLibraryUrl(destination.href, true);
  }} />;
}
function ErrorText({ value }: { value: string }) { return value ? <p className="error-message" role="alert">{value}</p> : null; }
function Empty({ title, text, action }: { title: string; text: string; action?: React.ReactNode }) { return <div className="empty"><h2>{title}</h2><p>{text}</p>{action}</div>; }
const Rating = Stars;
function markReady(node: HTMLDivElement | null) { if (node) node.dataset.libraryReady = 'true'; }
function DiaryDisclosure({ imported = false }: { imported?: boolean }) {
  return <p className="muted">Visitors can see title details, the activity and date, episode range, rating, review (including spoilers), and creation and update times.{imported && ' The entry ID identifies Trakt as the import service.'}</p>;
}



export default function LibraryApp(props: Props) {
  return <RatingScaleProvider><LibraryAppContent {...props} /></RatingScaleProvider>;
}

function LibraryAppContent({ initial, initialPhone, initialDay, initialBrowse, visitorPreview = false, preview = false, configured, catalogs, initialError = '', admin = false }: Props) {
  const [snapshot, setSnapshot] = useState(initial), [error, setError] = useState(initialError), [notice, setNotice] = useState('');
  const [fullSnapshot, setFullSnapshot] = useState(!preview);
  const [finding,find]=useState(false);
  const [detailMode,mode]=useState<'editor'|'actions'|'quick'>('editor');
  const [detailRecord, setDetailRecord] = useState<LibraryRecord | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState('');
  const [starterDraft, setStarterDraft] = useState<Work['type'][] | null>(null);
  const [busy, setBusy] = useState(false), [detail, setDetail] = useState<Work | null>(null), [log, setLog] = useState<Work | 'search' | null>(null);
  const [editingEvent, setEditingEvent] = useState<DiaryEvent | null>(null), [editingList, setEditingList] = useState<LibraryList | 'new' | null>(null);
  const [repair, setRepair] = useState<Work | null>(null);
  const [session,setSession]=useState(false);
  const [customizing, setCustomizing] = useState(false);
  const [roulette, setRoulette] = useState(false);
  const [showMenu, setShowMenu] = useState(false);
  const [readingWork,setReadingWork] = useState<Work|null>(null);
  const offline = useOffline();
  const [draftStep, setDraftStep] = useState<PendingProgress|null>(null);
  const [undo, setUndo] = useState<Command | null>(null);
  const pending = useRef<{ key: string; id: string } | null>(null);
  const noticeTimer = useRef<number | null>(null);
  const focusReturn = useRef<HTMLElement | null>(null);
  const detailRequest = useRef(0);
  useEffect(() => () => { if (noticeTimer.current !== null) window.clearTimeout(noticeTimer.current); }, []);
  const clearNotice = () => {
    if (noticeTimer.current !== null) window.clearTimeout(noticeTimer.current);
    noticeTimer.current = null;
    setNotice('');
  };
  const showNotice = (message: string) => {
    if (noticeTimer.current !== null) window.clearTimeout(noticeTimer.current);
    setNotice(message);
    noticeTimer.current = window.setTimeout(() => {
      setNotice(current => current === message ? '' : current);
      setUndo(null);
      noticeTimer.current = null;
    }, 5000);
  };
  const params = useSearchParams(), pathname = usePathname(), router = useRouter();
  const { state, owner } = snapshot;
  const incoming=admin && owner && params.has('quickAdd');
  const hint=incoming ? parseQuickLink(new URLSearchParams(params)) : null;
  const dismissLink=()=>window.history.replaceState(null,'',pathname);
  const { mobile, list, remember } = useMobileLayout(initialPhone);
  const phoneDisplay=usePhoneDisplay();
  const [landing]=useChoice('landing',['overview','diary','collection','lists']);
  const [density]=useChoice('density',['standard','compact','large']);
  const [scores]=useChoice('scores',['show','hide']);
  const [desktop,setDesktop]=useChoice('desktop',['grid','list']);
  const view = params.get('view') || (admin && owner && !params.size && state.records.some(r=>!r.deletedAt)?landing:'overview');
  const activeRecords = useMemo(() => state.records.filter(r => !r.deletedAt), [state.records]), activeEvents = useMemo(() => state.events.filter(e => !e.deletedAt), [state.events]), activeLists = useMemo(() => state.lists.filter(l => !l.deletedAt), [state.lists]);
  const profile = owner ? state.preferences?.draft ?? state.publishedProfile : state.publishedProfile;
  const appearance = owner ? state.preferences : state.publishedProfile;
  const layout = appearance?.layout ?? defaultAppearance.layout;
  const enabled = owner ? state.preferences?.sections ?? sections : sections;
  const categories = (owner ? state.preferences : state.publishedProfile)?.visibleTypes ?? types;
  const home = useMemo(() => {
    const works = state.works.filter(w => categories.includes(w.type));
    const ids = new Set(works.map(w => w.id));
    return { ...state, works, records: activeRecords.filter(r => ids.has(r.workId)), events: activeEvents.filter(e => ids.has(e.workId)) };
  }, [state, categories, activeRecords, activeEvents]);
  // Hydrate from the day used for server rendering, then follow the device's local calendar.
  const localDay=useSyncExternalStore(dayChanges,today,()=>initialDay??today());
  const currentYear = Number(localDay.slice(0, 4));
  const statsYears = useMemo(() => {
    const years = new Set([currentYear]);
    for (const event of home.events) if (event.date) years.add(Number(event.date.slice(0, 4)));
    for (const record of home.records) {
      years.add(Number(record.addedAt.slice(0, 4)));
      years.add(Number(record.updatedAt.slice(0, 4)));
    }
    return [...years].sort((a, b) => a - b);
  }, [home, currentYear]);
  const [chosenPeriod, setStatsPeriod] = useState<StatsPeriod>();
  const statsPeriod = chosenPeriod && (typeof chosenPeriod!=='number'||statsYears.includes(chosenPeriod)) ? chosenPeriod : currentYear;
  const artwork=useMemo(()=>new Map((owner?state.preferences?.artwork??[]:[]).map(item=>[item.workId,item])),[owner,state.preferences?.artwork]);
  const [searchHistory,rememberHistory]=useState<HistoryItems>({terms:[],ids:[]});
  const illustrations=useMemo(()=>new Map(state.records.flatMap(r=>owner&&!r.deletedAt&&r.illustration!=null?[[r.workId,r.illustration] as const]:[])),[state.records,owner]);
  const records = new Map(activeRecords.map(r => [r.workId, r]));
  const workMap = useMemo(() => new Map(state.works.map(w => [w.id, w])), [state.works]);
  const labels = useMemo(() => musicLabels(state), [state]);
  const getWork = (id: string) => workMap.get(id)!;
  // Keep a public tab public if a different tab signs in later.
  const publicReads = visitorPreview || !owner;
  const snapshotUrl = publicReads ? '/api/library?preview=visitor' : '/api/library';
  const href = (next: string, values: Record<string, string> = {}) => `${pathname}?${new URLSearchParams({ view: next, ...values, ...(visitorPreview ? { preview: 'visitor' } : {}) })}`;
  const open = (fn: () => void, trigger?: HTMLElement) => {
    focusReturn.current = trigger ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null);
    fn();
  };
  const close = (fn: () => void) => {
    const trigger = focusReturn.current;
    fn();
    requestAnimationFrame(() => {
      if (trigger?.isConnected && !document.querySelector('dialog[open]')) trigger.focus({preventScroll:true});
    });
  };
  const loadFull = async (): Promise<Snapshot> => {
    if (fullSnapshot) return snapshot;
    const response = await fetch(snapshotUrl, { cache: 'no-store' });
    const data = await response.json() as Snapshot & { error?: string };
    if (!response.ok) throw new Error(data.error || 'The owner workspace could not be loaded.');
    if (owner && !data.owner) throw new Error('Your owner session expired. Sign in again before editing.');
    setSnapshot(data);
    setFullSnapshot(true);
    return data;
  };
  useEffect(()=>{
    if(!configured||(admin&&!owner))return;
    function shortcut(e:KeyboardEvent){
      if(!(e.ctrlKey||e.metaKey)||e.altKey||e.key.toLowerCase()!=='k'||document.querySelector('dialog[open]'))return;
      e.preventDefault();
      focusReturn.current=document.activeElement as HTMLElement;
      find(true);
    }
    document.addEventListener('keydown',shortcut);
    return ()=>document.removeEventListener('keydown',shortcut);
  },[configured,admin,owner]);
  const findButton=configured&&(!admin||owner)&&<button type="button" className="find-trigger" aria-label="Search library" aria-keyshortcuts="Control+k Meta+k" title="Search library (Ctrl or ⌘ K)" onClick={()=>open(()=>find(true))}><Icon name="search"/><span>Search library</span></button>;
  const showWork = (work: Work, preserveReturnFocus = false, initialMode:'editor'|'actions'='editor') => {
    mode(initialMode);
    const requestId = ++detailRequest.current;
    // When opening a title from roulette, keep the original roulette trigger
    // as the focus return target; its View title button is about to unmount.
    if (preserveReturnFocus) setDetail(work);
    else open(() => setDetail(work));
    setDetailRecord(null);
    setDetailError('');
    if (offline) {
      setDetailLoading(false);
      setDetailError('Reconnect to edit this title. You can still open its title page.');
      return;
    }
    setDetailLoading(true);
    // Fetch one complete work and its private record on demand, without the
    // full 1.4 MB library. Owner editing waits until the record arrives.
    void fetch(`/api/library?work=${encodeURIComponent(work.id)}${publicReads ? '&preview=visitor' : ''}`, { cache: 'no-store' })
      .then(async response => {
        const data = await response.json() as { work?: Work; record?: LibraryRecord | null; error?: string };
        if (!response.ok) throw new Error(data.error || 'Title details could not be loaded.');
        return data;
      })
      .then(data => {
        if (requestId !== detailRequest.current) return;
        if (data.work) {
          setDetail(current => current?.id === work.id ? data.work! : current);
          setDetailRecord(data.record || null);
        }
      })
      .catch(e => { if (requestId === detailRequest.current) setDetailError(e instanceof Error ? e.message : 'Title details could not be loaded.'); })
      .finally(() => { if (requestId === detailRequest.current) setDetailLoading(false); });
  };
  const refresh = async () => {
    try {
      const response = await fetch(snapshotUrl, { cache: 'no-store' });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      if (owner && !data.owner) throw new Error('Your session expired. Sign in again in a new tab, then retry. Your draft is still here.');
      setSnapshot(data); setFullSnapshot(true); setBrowsePages({}); setError(''); return true;
    }
    catch (e) { setError(e instanceof Error ? e.message : 'The library could not be refreshed.'); return false; }
  };
  useEffect(() => {
    if (!owner || fullSnapshot || offline || !['settings','insights'].includes(view)) return;
    const controller = new AbortController();
    fetch('/api/library', { cache: 'no-store', signal: controller.signal })
      .then(async response => {
        const data = await response.json();
        if (!response.ok || !data.owner) throw new Error(data.error || 'Your session expired.');
        return data as Snapshot;
      })
      .then(data => { if (!controller.signal.aborted) { setSnapshot(data); setFullSnapshot(true); } })
      .catch(e => { if (!controller.signal.aborted) setError(e instanceof Error ? e.message : 'Unable to load owner settings.'); });
    return () => controller.abort();
  }, [owner, fullSnapshot, view, offline]);
  const save: Save = async (command, message = 'Saved to your library.', undoable=false, onSaved) => {
    if (busy) return false;
    if (!navigator.onLine) {
      setError('Unsaved. Reconnect and try once more before closing this tab.');
      return false;
    }
    // A lost response must retry the same tap, including its generated diary ID.
    const key = JSON.stringify(command.op==='log' && command.privateStep
      ? {...command,work:command.work.id,event:{...command.event,id:undefined}} : command);
    if (pending.current?.key !== key) pending.current = { key, id: crypto.randomUUID() };
    let previous = snapshot;
    const requestId = pending.current.id;
    if (command.op==='log' && command.privateStep) command={...command,event:{...command.event,id:requestId}};
    setBusy(true); setError(''); clearNotice();
    try {
      // Preview documents intentionally omit notes/descriptions and must NEVER
      // be used as the input of a canonical full-document mutation.
      previous = await loadFull();
      if (!fullSnapshot && previous.revision !== snapshot.revision) {
        throw new Error('Your library changed on another device. Review the latest data before saving.');
      }
      // Add/Log can select a work from the lightweight preview. Never let
      // empty preview-only fields overwrite canonical metadata on save.
      let writeCommand = command;
      if (command.op === 'save' || command.op === 'log') {
        const canonical = previous.state.works.find(work => work.id === command.work.id);
        if (canonical) {
          writeCommand = { ...command, work: {
            ...command.work,
            summary: command.work.summary || canonical.summary,
            sourceUrl: command.work.sourceUrl || canonical.sourceUrl,
            aliases: command.work.aliases?.length ? command.work.aliases : canonical.aliases,
          } };
        }
      }
      const nextState = applyCommand(previous.state, writeCommand, requestId);
      // Keep settings forms mounted with their unsaved input until the server
      // confirms publication. Other edits retain the optimistic collection UI.
      // Keep optimistic adds in Collection. Elsewhere, do not reveal a new
      // home layout beneath it before the write and destination are ready.
      const adding = log==='search' && (command.op==='save'||command.op==='log');
      const confirmFirst = (adding && view!=='collection') || ['transfer','undo-transfer','identity','share-picks','share-recap','import-listens','reading','reading-progress','reading-goal','artwork','batch-status','accent','workspace', 'profile-draft', 'profile-publish', 'profile-unpublish', 'shelves', 'restore'].includes(command.op);
      if (!confirmFirst) setSnapshot({ ...previous, state: nextState });
      const payload = JSON.stringify({ revision: previous.revision, requestId, command: writeCommand });
      const body = command.op === 'restore' ? await encodeRestore(payload) : new Blob([payload], { type: 'application/json' });
      const response = await fetch('/api/library', { method: 'POST', body });
      if (response.status === 413) throw new Error('The server rejected the upload size. Keep the backup for offline recovery.');
      const data = await response.json(); if (!response.ok) throw new Error(data.error);
      if (data.owner !== true || !Number.isInteger(data.revision)) throw new Error('The save could not be confirmed. Refresh the library before retrying.');
      if (data.revision !== previous.revision + 1) {
        if (!await refresh()) throw new Error('The save finished, but the latest library could not be refreshed.');
      }
      // Batch the updated snapshot, success feedback and URL change together.
      // No frame should show the newly populated overview behind Quick Add.
      const commit=()=>{
        if(data.revision===previous.revision+1){
          setSnapshot(current=>({...current,...(confirmFirst&&{state:nextState}),revision:data.revision}));
        }
        setBrowsePages({}); setDetailRecord(null);
        pending.current = null;
        const target = command.op==='save' || command.op==='log' ? command.work.id :
          command.op==='reading' || command.op==='reading-progress' || command.op==='advance-chapter' || command.op==='edit' ? command.workId : null;
        if(command.op==='transfer'&&data.revision===previous.revision+1)setUndo({op:'undo-transfer',request:requestId});
        else if(command.op==='batch-status'&&!command.previousRequest&&data.revision===previous.revision+1){
          const before=new Map(previous.state.records.map(r=>[r.workId,r.status]));
          setUndo({op:'batch-status',previousRequest:requestId,changes:command.changes.map(({workId})=>({workId,status:before.get(workId)!}))});
        }else setUndo(undoable && target && data.revision===previous.revision+1 ? {
          op:'undo-entry',request:requestId,workId:target,previous:previous.state.records.find(r=>r.workId===target)??null,
          ...(command.op==='log' && {eventId:command.event.id}),
        } : null);
        if(message)showNotice(message);
        setBusy(false);
        onSaved?.();
      };
      if(adding)startTransition(commit);
      else commit();
      return true;
    } catch (e) {
      setBusy(false); setSnapshot(previous);
      setError(e instanceof TypeError || !navigator.onLine
        ? 'Couldn’t confirm the save. Check your connection and retry.'
        : e instanceof Error ? e.message : 'Saving failed. Your input is still here.');
      return false;
    }
  };
  const {choose,live}=useAccents({busy,save},state.preferences,owner);
  const profileAccent=state.preferences?.draft?.accent??state.preferences?.profileAccent??state.publishedProfile?.accent;
  const tint=owner&&view==='settings' ? live?.accent??(settingsSection(params)==='profile'?profileAccent:appearance?.accent)
    : appearance?.accent;
  const [savedTitle, setSavedTitle] = useState<{ id: string; url: string; revision: number } | null>(null);
  const focusSavedTitle = useRef(false);
  const selectedWork = view==='title' ? workMap.get(params.get('work')??'') : undefined;
  const updateReading = (work:Work) => {
    setError('');
    open(()=>setReadingWork(work));
  };
  const readingRecord=readingWork && records.get(readingWork.id);
  const titleUrl = (work:Work) => href('title',{work:work.id});
  const openTitle = (work:Work) => {
    detailRequest.current++;
    setDetail(null);
    if(owner)rememberHistory(current=>({...current,ids:[work.id,...current.ids.filter(id=>id!==work.id)].slice(0,6)}));
    window.history.pushState({tasteTitle:true},'',titleUrl(work));
    window.scrollTo(0,0);
  };
  const advance = (work:Work,record:LibraryRecord) => {
    const date=today();
    const action=stepFor(work,record,date,crypto.randomUUID());
    if (!action || busy) return;
    if (draftStep) {
      showNotice('Save or discard your pending progress first.');
      document.querySelector('.connection-notice')?.scrollIntoView({block:'nearest'});
      return;
    }
    if (!navigator.onLine) {
      // Keep only the intent in this document. Rebuild from the same revision
      // after reconnecting. Never queue a snapshot, credentials or other edits.
      clearNotice();
      setDraftStep({workId:work.id,title:work.title,label:action.label,date,revision:snapshot.revision});
      window.scrollTo(0,0);
      return;
    }
    void save(action.command,'Private progress saved.',true);
  };
  const confirmStep = () => {
    if (!draftStep || draftStep.revision!==snapshot.revision || busy || !owner) return;
    const work=workMap.get(draftStep.workId), record=records.get(draftStep.workId);
    const step=work && record && stepFor(work,record,draftStep.date,crypto.randomUUID());
    if (!step || step.label!==draftStep.label) {
      setError('Check the latest progress before logging again.');
      return;
    }
    void save(step.command,'Private progress saved.',true,()=>setDraftStep(null));
  };
  const poster = (work: Work, index = 4, eager = view === 'collection' && index < 3) => <article className="poster-item" key={work.id}>
    <TitleButton className="poster-button" data-work-id={work.id} actions={owner?()=>showWork(work,false,'actions'):undefined} onClick={()=>openTitle(work)}><span className="poster-frame" data-media-type={work.type}><Cover work={work} eager={eager} onImageLoad={image => {
      if (view === 'overview' || !mediaByType[work.type].cover.natural || !image.naturalWidth || !image.naturalHeight) return;
      const frame = image.closest<HTMLElement>('.poster-frame');
      if (frame) frame.style.setProperty('--native-ratio', `${image.naturalWidth} / ${image.naturalHeight}`);
    }} /></span><span className="poster-title">{work.title}</span></TitleButton>
    {view==='collection'&&owner&&<button className="work-shortcut" aria-label={'Actions for '+work.title} onClick={()=>showWork(work,false,'actions')}><Icon name="more"/></button>}
    {view==='collection' && filters.list && <ListNote list={activeLists.find(l=>l.id===filters.list)} id={work.id}/>}
    {mobile && view === 'collection' ? <>
      {work.music && <span className="phone-edition">{labels.describe(work)}</span>}
      {work.book && <span className="phone-edition">{[work.format, work.book.edition].filter(Boolean).join(' · ')}</span>}
      <MobileCaption work={work} record={records.get(work.id)} />
    </> : <><p className="poster-meta">{work.music ? labels.describe(work) : work.book ? editionText(work) : view === 'overview' ? typeNames[work.type] + (work.year ? ' · ' + work.year : '') :
      <>{work.year ?? 'Year unknown'} · {statusText(records.get(work.id), work.type)}{work.format ? ` · ${work.format}` : ''}</>}</p><Rating rating={records.get(work.id)?.rating} /></>}
  </article>;
  const navigateFilter = (key: string, value: string) => {
    // History updates before useSearchParams rerenders, so read the current URL.
    const p = new URLSearchParams(window.location.search);
    p.set('view', p.get('view') === 'diary' ? 'diary' : 'collection');
    if (key !== 'page') p.delete('page');
    if (key === 'type') p.delete('musicKind');
    if (key === 'decade') p.delete('year');
    if (key === 'year') p.delete('decade');
    if (value) p.set(key, value);
    else p.delete(key);
    pushLibraryUrl(`${pathname}?${p}`);
  };
  const filters = Object.fromEntries(params);
  const selectedType = mediaType(filters.type);
  const customize = () => open(() => setCustomizing(true));
  // WebKit can leave the previously focused element active on a button click.
  const addTitle = (event?: React.MouseEvent<HTMLButtonElement>) =>
    open(() => categories.length ? setLog('search') : setCustomizing(true), event?.currentTarget);
  const saveCategories = (visibleTypes: Work['type'][], message='Categories saved.') =>
    save({ op: 'workspace', visibleTypes, sections: state.preferences?.sections ?? [...sections] }, message);
  const listView = filters.viewMode ? filters.viewMode === 'list' : mobile ? list : desktop==='list';
  const selectedStatus = collectionStatus(filters, owner);
  // Public collection pages request only the current 24 matching titles. Owner
  // pages retain the full local snapshot for optimistic edits and backups.
  const paramsString = params.toString();
  const query = new URLSearchParams(paramsString);
  if (publicReads) query.set('preview', 'visitor');
  query.set('browse', '1');
  query.set('status', selectedStatus);
  const browseQuery = query.toString();
  // Cache only requested pages, never the private full snapshot. Changing
  // filters or returning to a page does not re-download the entire library.
  const [browsePages, setBrowsePages] = useState<Record<string, BrowsePage>>(
    () => initialBrowse ? { [browseQuery]: initialBrowse } : {},
  );
  const keyboard=useEffectEvent((e:KeyboardEvent)=>{
    if(!owner||busy||e.repeat||!e.altKey||e.ctrlKey||e.metaKey||document.querySelector('dialog[open]')||
      (e.target instanceof Element&&e.target.closest('input,textarea,select,[contenteditable]')))return;
    if(e.code==='KeyN'){e.preventDefault();addTitle();}
    if(e.code==='KeyZ'&&undo&&notice){e.preventDefault();void save(undo,'Change undone.');}
  });
  useEffect(()=>{
    const listener=(e:KeyboardEvent)=>keyboard(e);
    document.addEventListener('keydown',listener);
    return ()=>document.removeEventListener('keydown',listener);
  },[]);
  // Keep rapid starter picks responsive, but serialize writes against the
  // latest confirmed revision. Only the newest draft needs another request.
  const saveStarter=useEffectEvent(async (draft:Work['type'][])=>{
    const ok=await saveCategories(draft,'');
    setStarterDraft(current=>ok&&current!==draft?current:null);
  });
  useEffect(()=>{
    if(!starterDraft||busy)return;
    const timer=window.setTimeout(()=>void saveStarter(starterDraft),75);
    return ()=>window.clearTimeout(timer);
  },[starterDraft,busy]);
  const cachedPage = browsePages[browseQuery];
  // The server decides page membership, including ties where browser and
  // database title collation differ. Keep the saved title reachable either way.
  const savedWork = owner && savedTitle?.url === `${pathname}?${paramsString}` && savedTitle.revision === snapshot.revision
    ? workMap.get(savedTitle.id) : undefined;
  useEffect(() => {
    if (!focusSavedTitle.current || !savedWork || !cachedPage || busy || log) return;
    const button = document.querySelector<HTMLButtonElement>(`[data-work-id="${CSS.escape(savedWork.id)}"]`);
    if (button) {
      focusSavedTitle.current = false;
      button.focus({preventScroll:true});
      const bounds=button.getBoundingClientRect();
      if(bounds.top>=window.innerHeight||bounds.bottom<0)button.scrollIntoView({block:'nearest'});
    }
  }, [savedWork, cachedPage, busy, log]);
  const savedLabel=savedWork&&<span className="saved-label">Saved · {savedWork.music?.kind==='artist' ? 'Artist' : statusText(records.get(savedWork.id), savedWork.type)} · {records.get(savedWork.id)?.visibility === 'public' ? 'Public' : 'Private'}</span>;
  const [browseFailedKey, setBrowseFailedKey] = useState<string | null>(null);

  useEffect(() => {
    if (!configured || view !== 'collection' || cachedPage || browseFailedKey === browseQuery || (offline && owner)) return;
    const controller = new AbortController();
    fetch(`/api/library?${browseQuery}`, { cache: 'no-store', signal: controller.signal })
      .then(async response => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || 'Collection request failed.');
        return data as BrowsePage;
      })
      .then(data => {
        if (!controller.signal.aborted) {
          setBrowsePages(current => Object.fromEntries([
            ...Object.entries(current).filter(([key]) => key !== browseQuery).slice(-11),
            [browseQuery, data],
          ]));
          setBrowseFailedKey(null);
          setError('');
        }
      })
      .catch(error => {
        if (!controller.signal.aborted) {
          setBrowseFailedKey(browseQuery);
          setError(error instanceof Error ? error.message : 'Collection request failed.');
        }
      });
    return () => controller.abort();
  }, [configured, view, browseQuery, cachedPage, browseFailedKey, snapshot.revision, offline, owner]);
  // Bridge an owner write or cache miss with the current filtered snapshot.
  // The indexed page remains authoritative once it arrives. Never fill a
  // visitor request with a page from the owner's cache.
  const optimisticPage: BrowsePage | undefined = !publicReads && view==='collection' && (!cachedPage || (busy && fullSnapshot))
    ? browse(state, { ...Object.fromEntries(params), status: selectedStatus }, 24)
    : undefined;
  // A custom all-category selection needs the whole visible set before pagination.
  // Use the lightweight preview already in memory. Explicit links and lists stay reachable.
  const scopedPage = !selectedType && !filters.list && categories.length < types.length && view === 'collection'
    ? browse(home, { ...filters, status: selectedStatus }, 24) : undefined;
  const browseBusy = configured && view === 'collection' && !scopedPage && !optimisticPage && !cachedPage && browseFailedKey !== browseQuery;
  const results: BrowsePage = scopedPage || optimisticPage || cachedPage || { works: [], total: 0, page: 1, pages: 1, genres: [], years: [] };
  const decadeStarts = [...new Set(results.years.map(year => Math.floor(year / 10) * 10))];
  const decadeOptions: [string, string][] = [['', 'Any decade'], ...decadeStarts.map(year => [String(year), `${year}s`] as [string, string]), ...(filters.decade && !decadeStarts.includes(Number(filters.decade)) ? [[filters.decade, `${filters.decade}s`] as [string, string]] : [])];
  const listName = filters.list ? activeLists.find(item => item.id === filters.list)?.name || 'List' : undefined;
  const resetCollection = () => pushLibraryUrl(href('collection', {
    status: 'all',
    ...(filters.type && {type:filters.type}),
    ...(filters.list && {list:filters.list}),
  }));
  const unavailable = browseFailedKey === browseQuery && !cachedPage && !scopedPage && !optimisticPage;
  const diary = useMemo(() => browseDiary(params.get('type') ? state : home, Object.fromEntries(params)), [state, home, params]);
  const continuing = home.records.filter(r => r.status === 'active');
  const planned = plannedTitles(state, categories);
  const firstRun = owner && !activeRecords.length && !activeEvents.length && !activeLists.length;
  const phoneHome = mobile && owner && !firstRun && view==='overview';
  const pageLabel = !configured?'Library setup':admin&&!owner?'Owner sign in':pageLabelFor(params,view);
  useEffect(()=>{
    if(!admin&&view==='overview')return;
    const prior=document.title;
    const frame=requestAnimationFrame(()=>{document.title=pageLabel+' · '+libraryConfig.name;});
    return ()=>{cancelAnimationFrame(frame);document.title=prior;};
  },[pageLabel,admin,view]);
  const stats = home.records.length || home.events.length
    ? <LibraryStats state={home} period={statsPeriod} years={statsYears} onPeriodChange={setStatsPeriod} /> : null;
  const recent = home.events.length > 0 && <section className="section recent-diary"><div className="section-heading"><h2>Recent diary</h2><LibraryViewLink href={href('diary')}>View all</LibraryViewLink></div>{home.events.slice().sort((a, b) => (b.date || '').localeCompare(a.date || '') || b.createdAt.localeCompare(a.createdAt)).slice(0, 4).map(e => <button key={e.id} className="diary-mini" onClick={() => openTitle(getWork(e.workId))}><Cover work={getWork(e.workId)} /><span><strong>{getWork(e.workId).title}</strong><span>{e.date || 'Date unknown'}</span><Rating rating={e.rating} /></span></button>)}</section>;
  const shelfOrder = (owner ? state.preferences : state.publishedProfile)?.visibleTypes ?? overviewTypes;
  const favorites = view === 'overview' && enabled.includes('shelves')
    ? home.records.filter(r => r.favorite != null).sort((a,b) => a.favorite! - b.favorite!).slice(0,5) : [];
  const defining = (owner ? state.preferences : state.publishedProfile)?.defining ?? [];
  const mixed = !defining.length && layout === 'bookshelf' && new Set(favorites.map(r => getWork(r.workId).type)).size > 1;
  // The phone fan already presents these favorites in exactly the same order.
  const favoriteShelf = mixed && !phoneHome && <section className="section" aria-label="All-time favorites">
    <div className="section-heading"><h2>All-time favorites</h2><LibraryViewLink href={href('collection', { status:'all' })}>View collection</LibraryViewLink></div>
    <div className="poster-grid">{favorites.map((r,i) => poster(getWork(r.workId), i, i < 3))}</div>
  </section>;
  const highlighted = new Set(mixed || (phoneHome && layout==='bookshelf' && !defining.length)
    ? favorites.map(r => r.workId) : defining);
  const onShelf = new Set(highlighted);
  const shelves = view !== 'overview' ? [] : shelfOrder.map(type => {
            const shelf=profile?.shelves?.[type];
            const heading=<div><h2 dir="auto">{shelf?.name||typeNames[type]}</h2>{shelf?.description&&<p className="muted" dir="auto">{shelf.description}</p>}</div>;
            const selection = overviewPicks(home, type);
            const picks = selection.records.filter(r => !highlighted.has(r.workId));
            if (!picks.length && selection.records.length) return null;
            if (!picks.length) {
              const count = home.records.filter(r => getWork(r.workId).type === type).length;
              if (!count) return null;
              return <section className="section" key={type}><div className="section-heading">
                {heading}
                <LibraryViewLink href={href('collection', { type, status: 'all' })}>
                  View {count}{owner ? ' ' : ' shared '}{count === 1 ? 'title' : 'titles'}
                </LibraryViewLink>
              </div></section>;
            }
            for (const record of picks) onShelf.add(record.workId);
            return <section className="section" key={type}><div className="section-heading"><div>{heading}<p className="muted">{selection.label === 'Favorites' ? 'Favorites' : 'Recently ' + mediaByType[type].diaryVerb.toLowerCase()}</p></div><LibraryViewLink href={href('collection', { type })}>View all</LibraryViewLink></div><div className="poster-grid">{picks.map((r, i) => poster(getWork(r.workId), i, type === 'movies' && i < 3))}</div></section>;
  }).filter(Boolean);
  const categoryShelves = <MobileDisclosure enabled={mobile && mixed && shelves.length > 0} title="Category shelves"><div className="home-shelves">{shelves}</div></MobileDisclosure>;
  const countText = home.records.length+(home.records.length===1?' title':' titles')+' · '+
    categories.length+(categories.length===1?' collection':' collections');
  const compactActivity = phoneHome && enabled[0]==='activity' && stats;
  const activity = stats && !compactActivity && <MobileDisclosure enabled={mobile} title="Library activity">{stats}</MobileDisclosure>;
  const upNext = state.preferences?.sections?.includes('shelves') === false ? planned : planned.filter(w => !onShelf.has(w.id));
  const shuffleByPlans = enabled.includes('plans') && upNext.length>0;
  const hiddenCategory = selectedType && !categories.includes(selectedType);
  const journal = layout === 'journal' && enabled.includes('diary') &&
    (home.events.length > 0 || (enabled.includes('shelves') && home.records.length > 0));
  const journalLink = home.events.length ? <LibraryViewLink href={href('diary')}>Full diary</LibraryViewLink> :
    <LibraryViewLink href={href('collection', { status:'all' })}>View collection</LibraryViewLink>;
  const fan = phoneHome && layout==='bookshelf' ? (defining.length
    ? home.records.filter(r=>defining.includes(r.workId)).sort((a,b)=>defining.indexOf(a.workId)-defining.indexOf(b.workId))
    : favorites.length ? favorites : enabled.includes('shelves') ? home.records.slice(0,5) : []) : [];
  let spotlight=null;
  let phoneFeatured:string[]=[];
  if (view==='overview' && !firstRun && layout==='spotlight') {
    const featured = owner ? undefined : state.publishedProfile?.featured;
    const pins = featured?.workIds.filter(id => home.records.some(r => r.workId === id)) ?? [];
    const ids = pins.length ? pins : [...new Set([
      ...(owner && enabled.includes('continue') ? continuing.map(r => r.workId) : []),
      ...favorites.map(r => r.workId),
      ...(enabled.includes('shelves') ? onShelf : []),
      ...(!owner ? state.publishedProfile?.rightNow?.filter(id => home.records.some(r => r.workId === id)) ?? [] : []),
      ...(owner && enabled.includes('plans') ? upNext.map(w => w.id) : []),
      ...(enabled.includes('shelves') ? home.records.filter(r => r.status === 'completed').map(r => r.workId) : []),
    ])].slice(0,5);
    const action=owner && enabled.includes('continue') ? (work:Work)=>{
        const r=records.get(work.id);
        if(r?.status!=='active'||work.music?.kind==='artist')return null;
        const step=stepFor(work,r,'','preview');
        const game=work.type==='games';
        if(phoneHome && work.book) return <button className="primary" disabled={busy} onClick={()=>updateReading(work)}>
          <Icon name="plus"/>Update reading progress
        </button>;
        return <button className="primary" disabled={busy} onClick={()=>{
          if(step)advance(work,r);
          else open(()=>{setSession(game);setLog(work);});
        }}>{phoneHome && <Icon name={step?'check':'plus'}/>}{step?.label??(game?'Log session':mediaByType[work.type].log)}</button>;
      }:undefined;
    if(phoneHome) phoneFeatured=ids;
    if(ids.length) spotlight=phoneHome ?
      <PhoneSpotlight home={home} picks={ids.map(getWork)} open={openTitle} action={action}/> :
      <Spotlight home={home} picks={ids.map(getWork)} showDiary={enabled.includes('diary')}
        caption={pins.length ? featured?.caption : undefined} open={openTitle} action={action}/>;
  };
  const resume = continuing.filter(r=>!phoneFeatured.includes(r.workId));
  const bookshelf = phoneHome && !spotlight && !journal;
  const phoneProfile = profile ?? {name:'My library',bio:''};

  const phoneSections=mobile && owner && ['diary','lists','settings'].includes(view);
  const phoneDiary=phoneSections && view==='diary';
  const diarySelection=[selectedType && typeNames[selectedType],filters.q && '“'+filters.q+'”',
    filters.from && filters.from===filters.to?filters.from:
      [filters.from && 'From '+filters.from,filters.to && 'Through '+filters.to].filter(Boolean).join(' ')].filter(Boolean).join(' · ');
  const diaryFilters=view==='diary' && (
  <form className="diary-filters" key={params.toString()} onSubmit={e => { e.preventDefault(); const f = new FormData(e.currentTarget), p = new URLSearchParams({ view: 'diary', ...(visitorPreview ? { preview: 'visitor' } : {}) }); for (const key of ['q', 'type', 'from', 'to']) { const v = String(f.get(key) || '').trim(); if (v) p.set(key, v); } pushLibraryUrl(`${pathname}?${p}`); }}>
    <label className="form-field">Search diary<input name="q" type="search" maxLength={200} defaultValue={filters.q || ''} placeholder="Title or review" /></label>
    <DiaryCategory categories={selectedType && hiddenCategory ? [...categories, selectedType] : categories} initial={selectedType ?? ''} />
    <DiaryRange first={filters.from} last={filters.to}/>
    <button className="secondary">Apply filters</button><LibraryViewLink className="text-button" href={href('diary')}>Reset</LibraryViewLink>
  </form>);
  // Keep all matching days available, including those outside the current page and date range.
  const calendarEvents=view!=='diary'?[]:phoneDiary && filters.q
    ? browseDiary(selectedType?state:home,{type:selectedType,q:filters.q},activeEvents.length||1).events
    : selectedType?activeEvents.filter(e=>getWork(e.workId).type===selectedType):home.events;
  const diaryCalendar=calendarEvents.some(e=>e.date) && <Calendar embedded={phoneDiary} events={calendarEvents} select={day=>pushLibraryUrl(href('diary',{
    from:day,to:day,...(selectedType&&{type:selectedType}),...(phoneDiary && filters.q && {q:filters.q}),
  }))}/>;
  if (!configured) return <div className="az-library" ref={markReady}>
    <main id="library-main" tabIndex={-1}>
      <Setup admin={admin} />
    </main>
  </div>;
  return <ArtworkContext.Provider value={artwork}><IllustrationContext.Provider value={illustrations}><div className="az-library" data-phone-display={mobile&&owner?phoneDisplay.flags.join(" "):undefined} data-phone-home={phoneHome||undefined} data-scores={scores} data-density={density} data-layout={layout} data-accent={tint ?? defaultAppearance.accent} style={accentStyle(tint)} data-view={view} ref={markReady}>
    <a className="skip" href="#library-main">Skip to library</a>
    {mobile && (!admin || owner) ? <>
      <nav className="phone-dock" aria-label="Library">
        {(['overview', 'collection', 'add', 'diary', 'lists'] as const).map(key => key === 'add'
          ? owner && !(firstRun && view === 'overview') && <button key={key} aria-label="Add title" onClick={addTitle}><Icon name="plus" /></button>
          : <LibraryViewLink key={key} href={href(key, key === 'collection' ? {status:'all'} : {})}
              aria-current={view === key ? 'page' : undefined}>
              <PhoneIcon name={key} /><span className={owner && phoneDisplay.flags.includes('icons')?'sr-only':undefined}>{{overview:'Home',collection:'Library',diary:'Diary',lists:'Lists'}[key]}</span>
            </LibraryViewLink>)}
      </nav>
      {!phoneSections&&(view!=='collection'||visitorPreview)&&!(owner&&view==='title'&&selectedWork)&&<header className={'phone-home'+(view==='overview'||visitorPreview?'':' phone-find')}>
        {!owner&&view!=='collection'&&findButton}
        {(view==='overview'||visitorPreview)&&<>
        {phoneHome ? <>
          <button className="phone-brand" type="button" aria-label="TasteLog library menu" aria-haspopup="dialog"
            onClick={()=>open(()=>setShowMenu(true))}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 4v16m7-13v13m6-17 5 16"/></svg>TasteLog
            <Icon name="chevron"/>
          </button>
          {findButton}
          <LibraryViewLink href={href('settings',{panel:'appearance'})} aria-label={['Settings',avatarInitials(phoneProfile)].filter(Boolean).join(' · ')}>
            <Avatar profile={phoneProfile}/>
          </LibraryViewLink>
        </> : owner ? <>
          {firstRun&&<strong className="first-brand">TasteLog</strong>}
          {planned.length > 0 && <button className="text-button" onClick={() => open(() => setRoulette(true))}>Pick for me</button>}
          {!firstRun&&findButton}
          <LibraryViewLink href={href('settings',{panel:'appearance'})} aria-label="Settings">Settings <Icon name="arrow" /></LibraryViewLink>
        </> : visitorPreview ? <Link prefetch={false} href="/admin/library">Exit preview</Link> : <Link href="/admin/library">Owner login</Link>}
      </>}{owner&&view!=='overview'&&findButton}</header>}
    </> : <header className="masthead"><div className="masthead-inner"><LibraryViewLink className="identity" href={href('overview')}><span className="monogram" aria-hidden="true">T</span><span>TasteLog</span></LibraryViewLink>
      <nav aria-label="Library">{['overview', 'collection', 'diary', 'lists', ...(owner ? ['settings'] : [])].map(v => <LibraryViewLink key={v} href={href(v,v==='settings'?{panel:'appearance'}:{})} aria-current={view === v ? 'page' : undefined}>{v === 'settings' ? 'Settings' : v[0].toUpperCase() + v.slice(1)}</LibraryViewLink>)}</nav>
      <div className="header-actions">{findButton} {owner ? <>
        {planned.length > 0 && <button type="button" className="secondary" onClick={() => open(() => setRoulette(true))}>Pick for me</button>}
        {(!firstRun || view !== 'overview') && <button className="primary" onClick={addTitle}><Icon name="plus" />Add title</button>}
      </> : visitorPreview ? <Link prefetch={false} className="secondary" href="/admin/library">Exit preview</Link> : <Link className="secondary" href="/admin/library">Owner login</Link>}</div>
    </div></header>}
    <main id="library-main" tabIndex={-1}>
      {owner && <ConnectionNotice offline={offline} draft={draftStep} busy={busy}
        stale={!!draftStep && draftStep.revision!==snapshot.revision} discard={()=>setDraftStep(null)} confirm={confirmStep}/>}
      {((admin&&!owner)||view==='insights'||view==='title'||(!owner&&view==='settings'))&&<h1 className="sr-only">{pageLabel}</h1>}
      {phoneHome && (bookshelf ? <div className="pocket-shelf">
        <ShelfFan works={fan.map(r=>getWork(r.workId))} label={defining.length?phoneProfile.showcase||'Defining favorites':favorites.length?'Favorites':'Library covers'} open={openTitle}/>
        <h1 dir="auto">{phoneProfile.name}</h1>
        {compactActivity ? <details className="shelf-activity">
          <summary aria-label={countText+' · Library activity'}><span>{countText}</span> <Icon name="chevron"/></summary>
          {stats}
        </details> : <p>{countText}</p>}
      </div> : <h1 className="sr-only">{phoneProfile.name}</h1>)}
      {view === 'overview' && !firstRun && !phoneHome && (!admin || owner) && <>{profile&&<Banner profile={profile}/>}<div className="home-intro"><section className="profile">
        <div className="profile-identity">
          <Avatar profile={profile ?? { name: owner ? 'My library' : libraryConfig.name, bio:'' }} />
          <div>
            <p className="folio-label">{owner ? 'Private owner workspace' : visitorPreview ? 'Visitor preview' : 'Published collection'}</p>
            <h1 dir="auto">{profile?.name ?? (owner ? 'My library' : libraryConfig.name)}</h1>
            {profile?.tagline&&<p className="tagline" dir="auto">{profile.tagline}</p>}
            <p dir="auto">{profile?.bio ?? (owner ? home.records.length + (home.records.length===1?' title · ':' titles · ') + home.events.length + (home.events.length===1?' diary entry':' diary entries') : libraryConfig.description)}</p>
          </div>
        </div>
        {profile&&<Highlights state={home} profile={profile}/>}
        <div className="profile-actions">{owner&&<LibraryViewLink href={href('insights')}>My insights</LibraryViewLink>}{owner ? <Link href="/library?preview=visitor">Preview as visitor <Icon name="arrow" /></Link> : <CopyPublicLink />}</div>
      </section>
        <IdentityShelf state={home} owner={owner} open={openTitle}/>
      </div></>}
      {error && <div className="save-error"><ErrorText value={error} />{configured && <button className="secondary" onClick={view === 'collection' ? () => setBrowseFailedKey(null) : refresh}>Refresh library</button>}</div>}
      {admin && !owner ? <Login /> : <>
        {view === 'overview' && owner && !firstRun && !phoneHome && categories.includes('books') && state.preferences?.readingGoal && <ReadingGoal state={state} save={save} busy={busy}/>}
        {view==='overview' && owner && !firstRun && <ReleaseNotice state={home} today={localDay} open={openTitle}/>}
        {view==='overview' && !owner && state.publishedProfile?.recap && <SharedMemory card={state.publishedProfile.recap}/>}
        {view==='overview' && owner && !firstRun && <Daily today={localDay} state={home} categories={categories} open={showWork}/>}
        {spotlight}
        {view === 'overview' && !firstRun && journal && (phoneHome && home.events.some(e=>e.date)
          ? <PhoneJournal home={home} open={openTitle} link={journalLink} today={localDay} />
          : <Journal home={home} open={openTitle} link={journalLink} />)}
        {view === 'overview' && (firstRun ?
          <Welcome add={addTitle} disabled={(busy && !log) || !!starterDraft || !categories.length} choosing={!!starterDraft}
            samples={state.works.length===0&&categories.length>0&&<StarterSamples categories={categories} busy={(busy&&!log)||!!starterDraft} save={save}/>}
            settings={<><LibraryViewLink className="secondary" href={href('settings',{panel:'data',import:'1'})}>Import a collection</LibraryViewLink>
              <LibraryViewLink className="text-button" href={href('settings',{panel:'integrations'})}>Catalog settings <Icon name="arrow" /></LibraryViewLink></>}>
            <StarterPicker selected={starterDraft??categories} busy={busy&&!log} choosing={!!starterDraft} choose={setStarterDraft} />
          </Welcome>
          : owner ? <OwnerHome hasLead={journal || !!spotlight || !!compactActivity} order={state.preferences?.sections} settings={<LibraryViewLink className="source-link" href={href('settings',{panel:'library'})}>Workspace settings</LibraryViewLink>} content={{
            continue: resume.length > 0 && <section className="section"><div className="section-heading"><h2>Continue</h2><LibraryViewLink href={href('collection', { status: 'active' })}>View all</LibraryViewLink></div>
            <div className="continue-grid">{resume.slice(0, 3).map(r => {
              const w = getWork(r.workId);
              if (phoneHome) return <PhoneContinue key={w.id} work={w} record={r} busy={busy} open={openTitle}
                advance={()=>advance(w,r)} edit={()=>w.book?updateReading(w):showWork(w)} log={()=>open(()=>{setSession(w.type==='games');setLog(w);})}/>;
              const step = stepFor(w,r,'','preview');
              const { group, labels, continueAction } = mediaByType[w.type];
              const activity = group === 'Play' ? (r.platform || labels.active) + (r.hours != null ? ' · ' + r.hours + ' hours' : '') : labels.active;
              return <div className="continue-row" key={w.id}>
                <button className="continue-art" aria-label={'View '+w.title} onClick={()=>openTitle(w)}><Cover work={w} className="continue-cover" /></button>
                <div className="continue-info"><h3>{w.title}</h3><p><span>{activity}</span>{mediaByType[w.type].episodic && r.episodes>0 && ' · S'+r.season+' E'+r.episodes}{w.book && ' · '+(positionText(w,r.reading) || w.format)}</p>
                <ProgressMeter work={w} record={r}/>
                {step && <button type="button" className="text-button quick-step" disabled={busy} onClick={()=>advance(w,r)}>{step.label}</button>}
                {(w.book || w.type==='comics') && <button type="button" className="text-button quick-step" onClick={()=>showWork(w)}>Update progress</button>}
                {mediaByType[w.type].episodic && <button type="button" className="text-button quick-step" onClick={()=>open(()=>setLog(w))}>Log episodes</button>}
                {w.type==='games' && <button type="button" className="text-button quick-step" onClick={()=>open(()=>{setSession(true);setLog(w);})}>Log session</button>}</div>
                <button className="secondary" disabled={busy} onClick={async () => {
                  if (continueAction.kind === 'log') return open(() => setLog(w));
                  if (await save({ op: 'edit', workId: w.id, patch: { status: 'completed' } }, 'Marked ' + labels.completed + '.')) {
                    setUndo({ op: 'edit', workId: w.id, patch: { status: r.status } });
                  }
                }}>{continueAction.label}</button>
              </div>;
            })}</div>
          </section>,
            plans: upNext.length > 0 && <section className="section"><div className="section-heading">
              {phoneHome ? <div className="phone-plans"><h2>Up next</h2>
                <button type="button" aria-label="Pick for me" title="Pick for me"
                  onClick={event=>open(()=>setRoulette(true),event.currentTarget)}>
                  <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M3 6h2c5 0 8 12 13 12h3m-3-3 3 3-3 3M3 18h2q2 0 5-4m4-5q2-3 4-3h3m-3-3 3 3-3 3"/></svg>
                </button>
              </div> : <h2>Up next</h2>}
              <LibraryViewLink href={href('collection', { status: 'backlog' })}>View all</LibraryViewLink></div>
              <div className="poster-grid">{upNext.slice(phoneHome?-4:-5).reverse().map((w, i) => poster(w, i, i < 3))}</div>
            </section>,
            diary: !journal && recent, shelves: (favoriteShelf || shelves.length > 0) && <>{favoriteShelf}{categoryShelves}</>, activity,
          }} /> : <PublicHome state={home} poster={(w, i) => poster(w, i, i < 3)}>
            {activity}{favoriteShelf}{categoryShelves}{!journal && recent}
            {!home.records.length && !home.events.length && <p className="section-empty">No shared titles on this overview yet.</p>}
          </PublicHome>)}


        {view==='insights' && owner && (fullSnapshot?<Insights busy={busy} save={save} state={home} today={localDay} open={openTitle} categories={categories}/>:<p role="status">{offline?'Reconnect to load insights.':error||'Loading insights…'}</p>)}
        {view==='title' && (selectedWork ?
          <TitlePage artwork={<ArtworkEditor key={selectedWork.id} work={selectedWork} save={save} busy={busy}/>} key={selectedWork.id} work={selectedWork} record={records.get(selectedWork.id)}
            owner={owner} full={fullSnapshot} enabled={categories.includes(selectedWork.type)} busy={busy}
            phone={mobile&&owner} updateReading={updateReading}
            events={activeEvents.filter(e=>e.workId===selectedWork.id)} lists={activeLists}
            error={error} saveEdit={patch=>save({op:'edit',workId:selectedWork.id,patch},'Title updated.',true)}
            edit={showWork} advance={advance} editEvent={event=>open(()=>setEditingEvent(event))}
            log={(work,session)=>open(()=>{setSession(session);setLog(work);})}
            back={<LibraryViewLink href={href('collection',{status:'all'})} aria-label={mobile&&owner?'Back to library':undefined}
              onClick={e=>{if(window.history.state?.tasteTitle && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey){e.preventDefault();window.history.back();}}}>
              {mobile&&owner?<Icon name="chevron"/>:'← Back to library'}
            </LibraryViewLink>}
            listLink={list=><LibraryViewLink href={href('collection',{list:list.id,status:'all'})}>{list.name}</LibraryViewLink>}/>
          : <Empty title="Title unavailable" text="This title is unavailable in this library." action={<LibraryViewLink href={href('overview')}>Go home</LibraryViewLink>}/>)}
        {view === 'collection' && <section className="collection-view">
          {(!mobile || hiddenCategory) && <div className="view-title collection-heading">
            <div>
              {!mobile && <h1>{listName || pageLabel}</h1>}
              {hiddenCategory && <p>{typeNames[selectedType]} is hidden from this overview. {owner && <LibraryViewLink href={href('settings')}>Manage categories</LibraryViewLink>}</p>}
            </div>
            {!mobile && <>{savedLabel}<CollectionSearch query={filters.q || ''} books={selectedType === 'books'} onSearch={value => navigateFilter('q', value)} /></>}
          </div>}

          {savedWork && cachedPage && !cachedPage.works.some(w => w.id === savedWork.id) &&
            <p>Just saved · <button className="text-button" data-work-id={savedWork.id} onClick={() => showWork(savedWork)}>{savedWork.title}</button></p>}
          {owner && selectedType==='music' && categories.includes('music') && <ListeningPanel state={state} openTitle={openTitle} pick={w=>open(()=>setLog(state.works.find(t=>t.id===w.id)??w))}/>}
          <CollectionToolbar phoneLibrary={owner && mobile ? {records:home.records,byId:workMap,open:openTitle} : undefined}
            globalSearch={()=>open(()=>find(true))} customize={owner ? customize : undefined} pick={owner && planned.length > 0 ? () => open(() => setRoulette(true)) : undefined}
            mobile={mobile} list={listView} setList={value => {
            if(mobile) remember(value);else setDesktop(value?'list':'grid');
            if (filters.viewMode) navigateFilter('viewMode', '');
          }} categories={categories} filters={filters} selectedStatus={selectedStatus} navigateFilter={navigateFilter}
            results={results} decadeOptions={decadeOptions} reset={resetCollection}
            listName={listName} loading={browseBusy} failed={unavailable}
            actions={owner && !mobile && <BulkEditor key={browseQuery} works={results.works} state={state} save={save} busy={busy} error={error}/>} />
          {owner && !categories.length && !selectedType && !filters.list
            ? <Empty title="All categories are hidden" text="Your library is safe. Enable a category to browse or add titles."
                action={<button className="primary" onClick={customize}>Choose categories</button>} />
            : browseBusy || unavailable ? null : results.works.length ? mobile && listView ?
            <div>{results.works.map(w => <div key={w.id}><MobileRow musicText={labels.describe(w)} work={w} record={records.get(w.id)} open={() => openTitle(w)} actions={owner?()=>showWork(w,false,'actions'):undefined} />{filters.list && <ListNote list={activeLists.find(l=>l.id===filters.list)} id={w.id}/>}</div>)}</div>
            : listView ? <div>{results.works.map(w => <div key={w.id}><TitleButton className="collection-row" actions={owner?()=>showWork(w,false,'actions'):undefined} onClick={() => openTitle(w)}><span className="row-title"><Cover work={w} /><span><strong>{w.title}</strong>{w.music && <span>{labels.describe(w)}</span>}{w.book && <span>{editionText(w)}</span>}<span>{w.year || 'Year unknown'}{!w.book && w.format ? ` · ${w.format}` : ''}{w.genres.length ? ` · ${w.genres.join(', ')}` : ''}</span></span></span><span className="row-status">{w.music?.kind==='artist' ? 'Saved' : statusText(records.get(w.id), w.type)}</span><Rating rating={records.get(w.id)?.rating} /></TitleButton>{filters.list && <ListNote list={activeLists.find(l=>l.id===filters.list)} id={w.id}/>}</div>)}</div> : <div className="poster-grid collection-grid" data-mixed={results.works.some(work=>work.type!==results.works[0]?.type)}>{results.works.map((work, index) => poster(work, index))}</div> : activeRecords.length ?
              <Empty title="No matching titles"
                text={selectedStatus !== 'all' ? 'Try the same search across all statuses.' : 'Remove a filter or try another title.'}
                action={selectedStatus !== 'all' && <button className="secondary" onClick={() => navigateFilter('status','all')}>Show all statuses</button>} /> :
              <Empty title="Your collection starts here"
                text={owner ? 'Find a title or add one manually. Ratings and dates are optional.' : 'No collection records have been published.'}
                action={owner && <button className="primary" onClick={addTitle}>Add your first title</button>} />}
          {owner&&mobile&&<BulkEditor key={browseQuery} works={results.works} state={state} save={save} busy={busy} error={error}/>}
          {results.pages > 1 && <nav className="pagination" aria-label="Collection pages"><button className="secondary" disabled={results.page === 1} onClick={() => navigateFilter('page', String(results.page - 1))}>Previous</button><span>Page {results.page} of {results.pages}</span><button className="secondary" disabled={results.page === results.pages} onClick={() => navigateFilter('page', String(results.page + 1))}>Next</button></nav>}
          {owner && categories.includes('music') && selectedType==='music' && !filters.list && <ListeningMonth describe={labels.describe} state={state} open={showWork} />}
          {selectedType && categories.includes(selectedType) && !filters.list && activeRecords.some(r => getWork(r.workId).type === selectedType) &&
            <details className="category-insights"><summary>{typeNames[selectedType]} activity</summary>
              <LibraryStats state={home} period={statsPeriod} years={statsYears} onPeriodChange={setStatsPeriod} type={selectedType} />
            </details>}
        </section>}

        {view === 'diary' && <section className={phoneDiary?'phone-diary':undefined}>
          {phoneDiary?<div className="phone-page-heading"><h1>Diary</h1>{findButton}</div>
            :<div className="view-title"><div><h1>Diary</h1><p>Your logged titles and reviews.</p><a className="source-link" href="#journal-filter">Search and filter diary</a>{hiddenCategory && <p>{typeNames[selectedType]} is hidden from the default diary.</p>}</div></div>}
          {phoneDiary && hiddenCategory && <p>{typeNames[selectedType]} is hidden from the default diary.</p>}
          {owner?<DiaryTools key={params.toString()} phone={phoneDiary} filters={diaryFilters}
            calendar={diaryCalendar} memories={<Memories embedded={phoneDiary} state={state} busy={busy} save={save}/>}
            summary={diarySelection}
            reset={diary.events.length>0 && <LibraryViewLink className="text-button" href={href('diary')}>Clear diary filters</LibraryViewLink>}/>
            :diaryCalendar && <details className="utility"><summary>Calendar</summary>{diaryCalendar}</details>}
          <p className="muted diary-count" role="status">{diary.total} {diary.total===1?'diary entry':'diary entries'}{(filters.from || filters.to) && ' · Undated entries are excluded from date ranges'}</p><div className="diary-list">
          {diary.events.map((e,i) => <Fragment key={e.id}>{(!i||e.date!==diary.events[i-1].date)&&<h2 className="journal-day">{e.date?new Date(e.date+'T12:00:00').toLocaleDateString('en-US',{weekday:phoneDiary?'short':'long',month:phoneDiary?'short':'long',day:'numeric',year:'numeric'}):'Undated'}</h2>}
            {phoneDiary?<PhoneDiaryEntry event={e} work={getWork(e.workId)}
              open={()=>openTitle(getWork(e.workId))} edit={()=>open(()=>setEditingEvent(e))}
              again={categories.includes(getWork(e.workId).type)?()=>open(()=>setLog(getWork(e.workId))):undefined}/>
              :<article className="diary-entry" key={e.id}><span className="diary-date"><span>{diaryLabel(getWork(e.workId),e)}</span></span><Cover work={getWork(e.workId)} /><div><button className="diary-title" onClick={() => openTitle(getWork(e.workId))}>{getWork(e.workId).title}</button>{getWork(e.workId).music && <p className="muted">{labels.describe(getWork(e.workId))}</p>}{getWork(e.workId).book && <p className="muted">{editionText(getWork(e.workId))}</p>}<Rating rating={e.rating} />{e.review && (e.spoiler ? <details><summary>Spoiler review</summary><p>{e.review}</p></details> : e.review.length>200?<details><summary>Read review</summary><p>{e.review}</p></details>:<p>{e.review}</p>)}{owner && <p className="muted">{e.visibility === 'public' ? 'Published' : 'Private'}</p>}{owner && <button className="text-button" onClick={() => open(() => setEditingEvent(e))}>Edit</button>}{owner && categories.includes(getWork(e.workId).type) && <button className="text-button again" onClick={()=>open(()=>setLog(getWork(e.workId)))}>Log again</button>}</div></article>}
          </Fragment>)}
          {!diary.events.length && <Empty title={activeEvents.length ? 'No matching diary entries' : 'No diary entries yet'} text={activeEvents.length ? 'Try another title, category or date range.' : owner ? 'Choose a title and log an activity to start your diary. You can keep the entry private.' : 'No diary entries have been published.'}
            action={activeEvents.length ? <LibraryViewLink className="text-button" href={href('diary')}>Clear diary filters</LibraryViewLink>
              : owner && categories.length ? <button className="secondary" onClick={addTitle}>Choose a title</button> : null} />}
          </div>{diary.pages > 1 && <nav className="pagination" aria-label="Diary pages"><button className="secondary" disabled={diary.page === 1} onClick={() => navigateFilter('page', String(diary.page - 1))}>Previous</button><span>Page {diary.page} of {diary.pages}</span><button className="secondary" disabled={diary.page === diary.pages} onClick={() => navigateFilter('page', String(diary.page + 1))}>Next</button></nav>}
          {!phoneDiary && <div id="journal-filter">
            <MobileDisclosure enabled={mobile} title={diarySelection?'Diary filters applied':'Search and filter'}>
              {diaryFilters}
            </MobileDisclosure>
          </div>}
        </section>}

        {view === 'lists' && <section className={mobile?'phone-lists':undefined}>
          {phoneSections?<div className="phone-page-heading">
            <h1>Lists</h1>{findButton}
            <button type="button" aria-label="Create list" onClick={()=>open(()=>setEditingList('new'))}><Icon name="plus"/></button>
          </div>:<div className="view-title"><div><h1>Lists</h1><p>Make room for a mood, a theme, or a recommendation.</p></div>{owner && <button className="secondary" onClick={() => open(() => setEditingList('new'))}>Create list</button>}</div>}
          {activeLists.map(l => <article className="list-row" key={l.id}><LibraryViewLink className="list-preview" href={href('collection', { list: l.id })}><span className="list-strip">{mobile && !l.workIds.length && <PhoneIcon name="lists"/>}{l.workIds.slice(0, 3).map(id => <Cover key={id} work={getWork(id)} />)}</span><span><h2>{l.name}</h2><p>{l.workIds.length} {l.workIds.length===1?'title':'titles'}{owner ? ` · ${l.visibility}` : ''}</p>{l.description && <p>{l.description}</p>}</span></LibraryViewLink>{owner && <button className="text-button" onClick={() => open(() => setEditingList(l))}>Edit</button>}</article>)}
          {!activeLists.length && <Empty title="No lists yet" text={owner ? 'Create a list to group titles. Lists start private, and you choose which ones to share.' : 'No lists have been published.'} />}
        </section>}
        {view === 'settings' && owner && (fullSnapshot ? <Settings phoneSearch={mobile && findButton} phoneDisplay={mobile?phoneDisplay:undefined} choose={choose} state={state} revision={snapshot.revision} refreshLibrary={refresh} imported={data => { setSnapshot(data); setFullSnapshot(true); setBrowsePages({}); showNotice('Watches imported.'); }} catalogs={catalogs} save={save} busy={busy} openWork={showWork} repair={w => open(() => setRepair(w))} editEvent={e => open(()=>setEditingEvent(e))} editList={l => open(() => setEditingList(l))} /> : <p className="muted" role="status">{offline?'Reconnect to load settings.':'Loading your owner workspace…'}</p>)}
      </>}
      <footer><span>A personal collection, in your own space.</span>{owner ? <Link href="/library?preview=visitor">Public library <Icon name="arrow" /></Link> : <CopyPublicLink />}{owner && <button className="text-button" onClick={async () => {
        const response = await fetch('/api/library/auth', { method:'DELETE',headers:{'Content-Type':'application/json'},body:'{}' }).catch(()=>null);
        if (!response?.ok) return setError('Sign out failed. Check your connection and try again.');
        setDraftStep(null);
        setSnapshot({state:emptyState(),revision:0,owner:false});
        setDetail(null); setLog(null); router.replace('/library'); router.refresh();
      }}>Sign out</button>}</footer>
    </main>
    {((busy && !starterDraft && !log) || (!busy && notice)) && <div className="toast" data-pending={busy} role="status" aria-live="polite"><span>{busy ? 'Saving…' : notice}{mobile&&!busy&&savedLabel}</span>{!busy && undo && <button onClick={async () => { if (await save(undo,undo.op==='undo-transfer'?'Import undone.':undo.op==='batch-status'?'Previous statuses restored.':'Progress restored.')) setUndo(null); }}>Undo</button>}{!busy && <button aria-label="Dismiss notification" onClick={() => { clearNotice(); setUndo(null); }}><Icon name="close" /></button>}</div>}
    {owner && readingWork && readingRecord && <ReadingSheet work={readingWork} record={readingRecord}
      log={mobile && categories.includes('books') ? ()=>{
        setReadingWork(null);setError('');setSession(false);setLog(readingWork);
      }:undefined}
      close={()=>close(()=>setReadingWork(null))} busy={busy} error={error}
      save={command=>save(command,'Private progress saved.',true)}/>}
    {phoneHome && showMenu && <Modal title={phoneProfile.name} close={()=>close(()=>setShowMenu(false))}>
      <div className="phone-profile">
        <Banner profile={phoneProfile}/>
        {phoneProfile.tagline && <strong dir="auto">{phoneProfile.tagline}</strong>}
        {phoneProfile.bio && <p dir="auto">{phoneProfile.bio}</p>}
        <div className="editor-actions">
          {!shuffleByPlans && planned.length>0 && <button className="secondary" onClick={()=>{setShowMenu(false);setRoulette(true);}}>Pick for me</button>}
          <LibraryViewLink className="secondary" href={href('insights')} onClick={()=>setShowMenu(false)}>My insights</LibraryViewLink>
          <Link className="text-button" href="/library?preview=visitor">Preview as visitor <Icon name="arrow"/></Link>
        </div>
        <Highlights state={home} profile={phoneProfile}/>
        <IdentityShelf state={home} owner open={work=>{setShowMenu(false);openTitle(work);}}/>
        {categories.includes('books') && state.preferences?.readingGoal && <ReadingGoal state={state} save={save} busy={busy}/>}
        {!bookshelf && compactActivity}
      </div>
    </Modal>}
    {owner && customizing && <Modal title="Customize library" close={() => close(() => setCustomizing(false))}>
      <ErrorText value={error} />
      {error && <button type="button" className="secondary" onClick={refresh}>Refresh library</button>}
      <CategoryEditor key={categories.join(',')} selected={categories} busy={busy} save={async next => {
        if (!await saveCategories(next)) return false;
        if (selectedType && !next.includes(selectedType) && !filters.list) navigateFilter('type', '');
        close(() => setCustomizing(false));
        return true;
      }} />
    </Modal>}
    {owner && roulette && <Modal title="Pick for me" close={() => close(() => setRoulette(false))}><LibraryRoulette state={state} initialCategory={view === 'collection' && planned.some(w => w.type === selectedType) ? selectedType : undefined} onViewTitle={work => { setRoulette(false); showWork(work, true); }} /></Modal>}
    {finding&&<FindTitle history={owner?searchHistory:undefined} remember={owner?rememberHistory:undefined} state={home} close={()=>close(()=>find(false))} open={w=>{find(false);openTitle(w);}}/>}
    {detail&&owner&&detailMode==='actions'&&<Modal title={detail.title} close={()=>{detailRequest.current++;close(()=>setDetail(null));}}>
      <div className="title-actions">
        <button className="secondary" onClick={()=>openTitle(detail)}>Open title page</button>
        <button className="primary" disabled={busy||detailLoading||!detailRecord} onClick={()=>mode('quick')}>Quick edit</button>
        <button className="secondary" onClick={()=>mode('editor')}>More options</button>
        <ErrorText value={detailError}/>
      </div>
    </Modal>}
    {detail&&owner&&detailMode==='quick'&&detailRecord&&<QuickEdit work={detail} record={detailRecord} busy={busy} error={error}
      close={()=>close(()=>setDetail(null))} saveEdit={patch=>save({op:'edit',workId:detail.id,patch},'Title updated.',true)}/>}
    {detail && detailMode==='editor' && <Modal title={detail.title} close={() => { detailRequest.current++; close(() => setDetail(null)); }}>{view!=='title' && <button className="source-link full-title" onClick={()=>openTitle(detail)}>Open title page <Icon name="arrow"/></button>}<ErrorText value={error} />{error && <button className="secondary" onClick={refresh}>Refresh library</button>}{detailLoading ? <p className="muted" role="status">Loading title details…</p> : detailError ? <ErrorText value={detailError} /> : <TitleDetails enabled={categories.includes(detail.type)} musicText={labels.describe(detail)} mobile={mobile} linked={detail.music && owner ? activeRecords.filter(r=>r.albumId===detail.id).map(r=>getWork(r.workId)) : []} work={detail} record={detailRecord || records.get(detail.id)} nextFavorite={Math.max(0, ...activeRecords.filter(r => getWork(r.workId).type === detail.type).map(r => r.favorite || 0)) + 1} events={activeEvents.filter(e => e.workId === detail.id)} lists={activeLists} owner={owner} save={save} busy={busy} log={() => { setDetail(null); setLog(detail); }} repair={() => { setDetail(null); void loadFull().then(latest => setRepair(latest.state.works.find(w => w.id === detail.id) || detail)).catch(e => setError(e instanceof Error ? e.message : 'Unable to load the owner workspace.')); }} browseGenre={g => { close(() => setDetail(null)); pushLibraryUrl(href('collection', { genre: g }), true); }} />}</Modal>}
    {repair && owner && <Modal title="Review title and catalog match" close={() => close(() => setRepair(null))}><ErrorText value={error} />{error && <button className="secondary" onClick={refresh}>Refresh library</button>}<CatalogRepair source={repair} state={state} revision={snapshot.revision} catalogs={catalogs} save={save} busy={busy} done={() => close(() => setRepair(null))} /></Modal>}
    {incoming && !hint && <Modal title="Quick Add" close={dismissLink}><p role="alert">Unsupported link. Check the provider, category and title ID.</p><button className="secondary" onClick={dismissLink}>Back to library</button></Modal>}
    {(log || hint) && owner && <Modal title={hint || session || (mobile && log==='search' && !firstRun) ? 'Quick Add' : !log || log === 'search' ? 'Add to your library' : mediaByType[log.type].log} close={() => close(() => {setLog(null);setSession(false);if(incoming) dismissLink();})}><ErrorText value={error} />{error && <button className="secondary" onClick={refresh}>Refresh library</button>}<AddForm full={fullSnapshot} refresh={refresh} phone={mobile} readBook={book=>{
      setLog(null); setSession(false); setError(''); setReadingWork(book);
      if(incoming)dismissLink();
    }} key={params.get('quickAdd') ? params.toString() : 'local'} initialHint={hint} session={session} startType={view==='collection' && (selectedType==='books' || selectedType==='music' || mobile) ? selectedType : undefined} selected={log === 'search' ? null : log} state={state} catalogs={catalogs} save={save} busy={busy} done={(w, status) => {
      setSession(false);
      if (incoming) dismissLink();
      else if (log !== 'search') return close(() => setLog(null));
      setLog(null);
      const url = href('collection', { type: w.type, status, sort: 'updated' });
      focusSavedTitle.current = true;
      setSavedTitle({ id: w.id, url, revision: snapshot.revision + 1 });
      pushLibraryUrl(url, true);
    }} /></Modal>}
    {editingEvent && owner && <Modal title="Edit diary entry" close={() => close(() => setEditingEvent(null))}><ErrorText value={error} />{error && <button className="secondary" onClick={refresh}>Refresh library</button>}<EventForm musicText={labels.describe(getWork(editingEvent.workId))} event={editingEvent} work={getWork(editingEvent.workId)} save={save} busy={busy} done={() => close(() => setEditingEvent(null))} /></Modal>}
    {editingList && owner && <Modal title={editingList === 'new' ? 'Create a list' : 'Edit list'} close={() => close(() => setEditingList(null))}><ErrorText value={error} />{error && <button className="secondary" onClick={refresh}>Refresh library</button>}<ListForm list={editingList === 'new' ? null : editingList} state={state} save={save} busy={busy} done={() => close(() => setEditingList(null))} /></Modal>}
  </div></IllustrationContext.Provider></ArtworkContext.Provider>;
}

function CopyPublicLink() {
  const [result, setResult] = useState('');
  const copy = async () => {
    const url = new URL('/library', window.location.origin).href;
    try {
      await navigator.clipboard.writeText(url);
      setResult('Link copied.');
    } catch {
      setResult(url);
    }
  };
  return <span><button type="button" className="text-button" onClick={copy}>Copy public link</button> <span role="status">{result}</span></span>;
}

function Setup({ admin }: { admin: boolean }) {
  return <section className="setup-panel">
    <div className="identity"><span className="monogram" aria-hidden="true">T</span>TasteLog</div>
    <h1>{admin ? 'Connect your private workspace' : 'The library is getting ready'}</h1>
    {admin ? <>
      <p>TasteLog uses Supabase to sign you in and save your library. Your titles start private. You can add them without catalog keys.</p>
      <ol>
        <li><strong>Create one owner account</strong>In a dedicated Supabase project, disable public signups and anonymous sign-in. Create a confirmed user and copy the user ID.</li>
        <li><strong>Connect your library</strong>Run <code>npm run setup</code> in the project folder. Review the database changes before applying them.</li>
        <li><strong>Check your settings</strong>Run <code>npm run doctor</code>, then restart the app and sign in here.</li>
      </ol>
      <details><summary>Just exploring?</summary>
        <p>Run <code>npm run try</code> in a fresh checkout with Node.js 24 or later. Use the sample sign-in it prints. This local demo discards your changes when you stop it.</p>
      </details>
      <details><summary>Already have a library?</summary>
        <p>Back up your existing project and follow the upgrade steps in <code>docs/guided-install.md</code>. Keep your original owner account.</p>
      </details>
    </> : <p>When the owner shares titles, they’ll appear here.</p>}
    <Link className="secondary" href={admin ? '/library' : '/admin/library'}>{admin ? 'View library' : 'Owner setup'} <Icon name="arrow" /></Link>
  </section>;
}
function Login() {
  const [error, setError] = useState(''), [busy, setBusy] = useState(false);
  const router = useRouter();
  return <section className="login-panel"><h2>Welcome back</h2><p>Sign in to your private library workspace.</p><form onSubmit={async e => {
    e.preventDefault(); const data = new FormData(e.currentTarget); setBusy(true); setError('');
    try { const r = await fetch('/api/library/auth', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: data.get('email'), password: data.get('password') }) }); const result = await r.json(); if (!r.ok) throw new Error(result.error); router.refresh(); }
    catch (e) { setError(e instanceof Error ? e.message : 'Login failed. Check your connection and try again.'); } finally { setBusy(false); }
  }}><label className="form-field">Email<input type="email" name="email" autoComplete="username" required maxLength={320} /></label><label className="form-field">Password<input type="password" name="password" autoComplete="current-password" required maxLength={1000} /></label><ErrorText value={error} /><button className="primary" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button></form><Link className="text-button" href="/admin/library/reset-password">Forgot your password?</Link><p className="muted">Owner access only. Visitors don’t need an account.</p></section>;
}

function quickFields(data:FormData, record?:LibraryRecord) {
  const tags=[...new Set(String(data.get('tags')??'').split(',').map(t=>t.trim()).filter(Boolean))];
  return {
    ...(data.has('illustration')&&{illustration:data.get('illustration')===''?null:Number(data.get('illustration')),liked:data.has('liked'),duration:data.get('duration')?Number(data.get('duration')):null}),
    ...(data.has('tags') && (tags.length || record?.tags?.length) && {tags}),
    ...(data.has('edition') && (data.get('edition') || record?.edition) && {edition:String(data.get('edition')).trim()}),
    ...(data.has('platform') && {platform:String(data.get('platform')).trim()}),
  };
}
function QuickFields({work,existing,entry=false}:{work:Work;existing?:LibraryRecord;entry?:boolean}) {
  return <details className="review-options"><summary>Private details</summary>
    {!entry && <>
      <label className="check-label"><input type="checkbox" name="liked" defaultChecked={existing?.liked}/>Like this title</label>
      <label className="form-field">Time needed in minutes<input type="number" name="duration" min="1" max="100000" defaultValue={existing?.duration??''}/></label>
      <label className="form-field">Personal cover<select name="illustration" defaultValue={existing?.illustration??''}><option value="">Original artwork</option>{['Harbor','Forest','Ridge','Horizon','Coast','Twilight','Valley','Dusk'].map((name,i)=><option key={i} value={i}>{name}</option>)}</select></label>
    </>}
    {entry && work.type==='games' && <label className="form-field">Platform<input name="platform" maxLength={100} defaultValue={existing?.platform} /></label>}
    <label className="form-field">Edition note<input name="edition" maxLength={120} defaultValue={existing?.edition} placeholder="Director’s cut, first pressing…" /></label>
    <label className="form-field">Tags<input name="tags" defaultValue={existing?.tags?.join(', ')} maxLength={1000} placeholder="Cozy, road trip, weekend" /></label>
    <p className="muted">Separate up to 20 tags with commas. Details stay private.</p>
  </details>;
}

// The previous control leaves the DOM when a phone search becomes an entry form.
function focusQuickTitle(heading:HTMLHeadingElement|null){
  if(!heading)return;
  const dialog=heading.closest('dialog');
  if(dialog?.open){
    dialog.scrollTop=0;
    heading.focus({preventScroll:true});
  }
}

function AddForm({ full, refresh, initialHint, session, selected, state, catalogs, save, busy, done, startType, phone, readBook }: {
  phone:boolean; readBook:(work:Work)=>void;
  full:boolean;refresh:()=>Promise<boolean>;
  initialHint:QuickHint|null;session:boolean; startType?:Work['type']; selected: Work | null; state: LibraryState; catalogs: Props['catalogs']; save: Save; busy: boolean; done: (work: Work, status: string) => void }) {
  const [work, setWork] = useState(selected);
  const [hint,setHint]=useState(initialHint);
  // The lightweight owner snapshot omits sourceUrl. An IMDb link may already
  // belong to a TMDB record, so check the full owner state before offering a save.
  const needsSource=hint?.provider==='imdb' && !full;
  const checkSource=useEffectEvent(refresh);
  useEffect(()=>{if(needsSource)void checkSource();},[needsSource]);
  const [favorite,setFavorite]=useState<boolean>();
  const [audience,setAudience]=useState<LibraryRecord['visibility']>();
  const [from,setFrom]=useState<string>();
  const [to,setTo]=useState<string>();
  const [error, setError] = useState('');
  const [intent, setIntent] = useState(session ? 'session' : selected && mediaByType[selected.type].episodic ? 'episodes' : selected && !/^manual:(sample|report):/.test(selected.id) ? 'log' : 'backlog'), [rating, setRating] = useState(''), [date, setDate] = useState(today()), [review, setReview] = useState(''), [spoiler, setSpoiler] = useState(false), [visibility, setVisibility] = useState('private');
  const [updateShared, setUpdateShared] = useState(false);
  const [eventId] = useState(() => crypto.randomUUID()), [updateRating, setUpdateRating] = useState(false);
  const pick=(w:Work)=>{
    const prior=state.records.find(r=>r.workId===w.id);
    const episodic=mediaByType[w.type].episodic;
    if (w.music?.kind==='artist') setIntent('backlog');
    else if (hint && episodic && (hint.episode || hint.season)) setIntent(hint.episode?'episodes':'season');
    else if (intent!=='log') setIntent(prior?.status??'backlog');
    setWork(w);setError('');
  };
  const category=work?.type??hint?.type;
  const visible=state.preferences?.visibleTypes??types;
  if (category && !visible.includes(category)) return <>
    <p>{typeNames[category]} is hidden. Enable this category to continue. No title will be added yet.</p>
    <button className="primary" disabled={busy} onClick={()=>save({op:'workspace',visibleTypes:[...visible,category],sections:state.preferences?.sections??[...sections]},'Category enabled.')}>Enable {typeNames[category]}</button>
  </>;
  if (needsSource) return <><p role="status">Checking your library for this title…</p>
    <button type="button" className="text-button" onClick={()=>setHint(null)}>Choose another title</button></>;
  if (!work) return hint ? <QuickSource key={hint.type} hint={hint} changeType={type=>setHint({...hint,type})} state={state} choose={pick} back={()=>setHint(null)} connected={catalogs[hint.type]} /> :
    <div style={{display:'contents'}} onPasteCapture={event=>{
      const input=event.target;
      if(!(input instanceof HTMLInputElement) || (input.type!=='search' && input.name!=='title'))return;
      const text=event.clipboardData.getData('text/plain').trim();
      if(!/^(?:https?:\/\/|harbor:|stremio:)/i.test(text))return;
      event.preventDefault();
      const parsed=parseQuickLink(new URLSearchParams({quickAdd:text}));
      if(!parsed){setError('Unsupported link. Copy a title page without tracking, account or playback details.');return;}
      if(input.value || (input.name==='title' && input.form && Array.from(input.form.querySelectorAll('input')).some(field=>field!==input && field.type!=='hidden' && field.value!==field.defaultValue))){
        setError('Finish or clear the current title before pasting a link.');return;
      }
      setError('');setHint(parsed);
    }}>
    {error && <p role="alert">{error}</p>}
    {!phone && <PasteLink choose={setHint} />}<AddTitle phone={phone} link={phone && <PasteLink compact choose={setHint} />}
      resume={item=>{
        if(item.book)return readBook(item);
        pick(item);
        if(mediaByType[item.type].episodic)setIntent('episodes');
        else if(item.type==='games')setIntent('session');
        else if(item.music?.kind!=='artist')setIntent('log');
      }}
      startType={startType} state={state} catalogs={catalogs} select={pick} busy={busy} saveLater={async item=>{
      await save({op:'save',work:item,patch:{visibility:'private',status:'backlog'}},'Saved for later. No diary entry was added.',true,()=>done(item,'backlog'));
    }}/></div>;
  const existing = state.records.find(r => r.workId === work.id);
  const shared = existing?.visibility === 'public';
  const logging=['log','session','episodes','season'].includes(intent);
  const diaryOnly = logging && shared && !updateShared;
  const partial= logging && intent!=='log';
  const episode=hint?.episode??((existing?.episodes??0)+1);
  const start=from??String(episode);
  const run=state.events.reduce((n,e)=>e.workId===work.id && !e.deletedAt ? Math.max(n,e.playthrough??1):n,1);
  const actions=addActions(work.type);
  if (existing && !actions.some(([key])=>key===existing.status)) actions.unshift([existing.status,mediaByType[work.type].labels[existing.status]]);
  if (mediaByType[work.type].episodic) actions.push(['episodes','Log episodes'],['season','Review a season']);
  if (work.type==='games') actions.push(['session','Log a game session']);
  const published=(audience??existing?.visibility)==='public';
  const chooseAnother = () => {
    setWork(null);setHint(null);setFavorite(undefined);setAudience(undefined);setFrom(undefined);setTo(undefined);setError('');
    setVisibility('private'); setReview(''); setSpoiler(false);
    setRating(''); setDate(today()); setUpdateShared(false); setUpdateRating(false);
  };
  if (existing?.deletedAt) return <>
    <p role="status">{work.title} was removed. Restore it privately in Settings → Recently removed before adding or logging it.</p>
    <button className="primary" disabled={busy} onClick={()=>save({op:'remove',workId:work.id,restore:true},'Restored privately.')}>Restore privately</button>
    <button className="secondary" onClick={chooseAnother}>Choose another title</button>
  </>;
  return <form onSubmit={async e => {
    e.preventDefault(); setError('');
    const r = rating ? Number(rating) : null;
    const data=new FormData(e.currentTarget);
    const ids=new Set(state.works.filter(w=>w.type===work.type).map(w=>w.id));
    const rank=existing?.favorite??1+Math.max(0,...state.records.filter(item=>ids.has(item.workId)&&!item.deletedAt).map(item=>item.favorite??0));
    const extras={...quickFields(data,existing),...(favorite!==undefined && {favorite:favorite?rank:null})};
    if ((extras.tags?.length??0)>20 || extras.tags?.some(t=>t.length>48)) return setError('Use up to 20 tags of 48 characters each.');
    let command: Command;
    if (work.music?.kind==='artist') {
      const musicIds = new Set(state.works.filter(w=>w.music).map(w=>w.id));
      const favorite = existing?.favorite ?? 1+Math.max(0,...state.records.filter(r=>!r.deletedAt && musicIds.has(r.workId)).map(r=>r.favorite ?? 0));
      command={op:'save',work,patch:{...extras,favorite,...(audience && {visibility:audience}),...(rating && {rating:r})}};
    } else if (logging) command = { op: 'log', work, ...(!diaryOnly && {extras}), collectionEffect: diaryOnly ? 'unchanged' : 'update', updateRating: !diaryOnly && updateRating && r != null, event: { id: eventId, workId: work.id, date: date || null, rating: r, review, spoiler, visibility: visibility as 'private' | 'public', kind: intent==='episodes'||intent==='session'||intent==='season'?intent:mediaByType[work.type].eventKind,
      episodeFrom:intent==='episodes'?Number(start):null,episodeTo:intent==='episodes'?Number(to||start):null,season:Number(data.get('season')||1),
      ...(data.get('pagesRead') && {pagesRead:Number(data.get('pagesRead'))}),
      ...(data.get('chaptersRead') && {chaptersRead:Number(data.get('chaptersRead'))}),
      ...(intent==='session' && {minutes:Number(data.get('minutes'))}),...(work.type==='games' && {playthrough:Number(data.get('run'))}) } };

    else command = { op: 'save', work, patch: { ...formatPatch(work,e.currentTarget), ...extras, ...(audience && {visibility:audience}), status: intent as LibraryRecord['status'], ...(rating ? { rating: r } : {}) } };
    const effective = work.music?.kind==='artist' ? 'all' : diaryOnly ? existing!.status : partial ? existing?.status==='completed'?'completed':'active' : intent === 'log' ? 'completed' : intent;
    const status = statusFilterOptions(work.type).some(([key]) => key === effective) ? effective : 'all';
    const success=await save(command, work.music?.kind==='artist' ? 'Favorite artist saved.' : intent === 'wishlist' ? 'Added to your wishlist. No diary entry was added.' : intent === 'backlog' ? 'Saved for later. No diary entry was added.' : intent === 'completed' ? 'Marked completed. No date was invented.' : intent === 'active' ? 'Added to Continue.' : logging ? 'Diary entry saved.' : 'Saved to your library.',true,()=>done(work,status));
    if(!success)setError('Your entry has not been confirmed saved. You can correct it and retry.');
  }} className="quick-entry"><div className="selected-title"><Cover work={work} /><div>
      <h3 ref={phone && !selected?focusQuickTitle:undefined} tabIndex={phone && !selected?-1:undefined}>{work.title}</h3>{work.music && <p>{musicLabels(state).describe(work)}</p>}{work.book && <p>{editionText(work)}</p>}<p>{work.year || 'Year unknown'} · {typeNames[work.type]}{!work.book && work.format ? ` · ${work.format}` : ''}</p></div></div>
    {!existing&&!hint&&!selected&&work.provider!=='manual'&&intent==='backlog'&&!rating&&!favorite&&!audience&&<button type="submit" disabled={busy} className="secondary fast-save">Save privately for later</button>}
    <button type="button" className="text-button quick-change" onClick={chooseAnother}>Choose another title</button>
    {work.music?.kind==='artist' ? <p>Save as a favorite artist</p> : <FieldSelect label="What would you like to do?" value={intent} options={actions} onChange={setIntent} />}
    {work.music?.kind==='album' && intent !== 'log' && <Ownership record={existing} />}
    <div className="quick-rating">{!diaryOnly && work.music?.kind!=='artist' && <label className="check-label"><input type="checkbox" checked={favorite??!!existing?.favorite} onChange={e=>setFavorite(e.target.checked)} />Favorite</label>}
    <RatingInput label={logging ? 'Rating for this diary entry (optional)' : 'My rating (optional)'} value={rating} onChange={setRating} /></div>
    {(intent==='episodes' || intent==='season') && <div className="tracking-fields quick-episodes">
      <label className="form-field">Season<input type="number" name="season" min={1} max={10000} defaultValue={hint?.season??existing?.season??1} required /></label>
      {intent==='episodes' && <><label className="form-field">From episode<input type="number" min={1} max={100000} value={start} onChange={e=>{setFrom(e.target.value);setTo(undefined);}} required /></label>
        <label className="form-field">Through episode<input type="number" min={start} max={100000} value={to??start} onChange={e=>setTo(e.target.value)} required /></label></>}
    </div>}
    {logging && (work.book || work.type==='comics') && <details className="review-options"><summary>Reading totals for this entry</summary>
      <label className="form-field">Pages read<input name="pagesRead" type="number" min={1} max={1000000}/></label>
      <label className="form-field">Chapters read<input name="chaptersRead" type="number" min={1} max={1000000}/></label>
      <p className="muted">Only count pages or chapters from this read. These totals remain private.</p>
    </details>}
    {work.type==='games' && logging && <div className="tracking-fields">
      {intent==='session' && <SessionMinutes phone={phone}/>}
      <label className="form-field">Playthrough<input type="number" name="run" min={1} max={10000} defaultValue={run} required /></label>
      <p className="muted">Increase the number for a new run. Sessions never change lifetime hours.</p>
    </div>}
    {!logging && <FieldSelect label="Collection visibility" value={audience??existing?.visibility??'private'} options={[['private','Private'],['public','Publish title, status, favorite and rating']]} onChange={v=>setAudience(v as LibraryRecord['visibility'])} />}
    {!diaryOnly && <QuickFields work={work} existing={existing} entry />}
    {logging && <><label className="form-field">Date · today by default<input type="date" required={!!work.book} max={today()} value={date} onChange={e => setDate(e.target.value)} /><span className="muted">{work.book ? 'For an unknown date, choose Mark Read instead.' : 'Clear this field if the date is unknown.'}</span></label>
      {shared && <>
        <label className="check-label"><input type="checkbox" checked={updateShared} onChange={e => { setUpdateShared(e.target.checked); setUpdateRating(false); }} />Also update my shared collection</label>
        <p className="muted" role="status">{updateShared
          ? `Visitors will see this title as ${(partial && existing?.status!=='completed'?mediaByType[work.type].labels.active:mediaByType[work.type].labels.completed).toLowerCase()}${rating && updateRating ? ' and see your new rating' : ''}, even if the diary entry is private.`
          : 'Diary only. Your shared status and current rating will stay the same.'}</p>
      </>}
      <label className="check-label"><input type="checkbox" disabled={!rating || diaryOnly} checked={!diaryOnly && !!rating && updateRating} onChange={e => setUpdateRating(e.target.checked)} />Also update my current rating</label><p className="muted">Leaving this entry unrated keeps your current rating.</p>
      <details className="review-options"><summary>Add a review (optional)</summary><label className="form-field">Review<textarea value={review} maxLength={20000} onChange={e => setReview(e.target.value)} /></label><label className="check-label"><input type="checkbox" checked={spoiler} onChange={e => setSpoiler(e.target.checked)} />Contains spoilers</label></details>
      <FieldSelect label="Diary visibility" value={visibility} options={[["private", 'Private'], ['public', 'Publish this diary entry']]} onChange={setVisibility} />
      {visibility === 'public' && <DiaryDisclosure />}</>}
    <ErrorText value={error} /><div className="form-bottom"><span className="muted">{logging ? (visibility==='public'?'Public diary entry':(date?'Private diary · '+date:'Private diary · Undated')) : published ? 'Visitors will see changes to the status and rating of this shared title.' : 'Private collection'}</span><button className="primary" disabled={busy}>{busy ? 'Saving…' : 'Save entry'}</button></div>
  </form>;
}

function TitleDetails({ enabled, musicText, linked, mobile, work, record, nextFavorite, events, lists, owner, save, busy, log, repair, browseGenre }: { enabled:boolean; musicText:string; linked: Work[]; mobile: boolean; work: Work; record?: LibraryRecord; nextFavorite: number; events: DiaryEvent[]; lists: LibraryList[]; owner: boolean; save: Save; busy: boolean; log: () => void; repair: () => void; browseGenre: (g: string) => void }) {
  const [expanded, setExpanded] = useState(false);
  const [status, setStatus] = useState(record?.status || 'backlog'), [rating, setRating] = useState(record?.rating != null ? String(record.rating) : ''), [visibility, setVisibility] = useState(record?.visibility || 'private');
  const [favorite, setFavorite] = useState(Boolean(record?.favorite)), [notes, setNotes] = useState(record?.notes || '');
  const [platform, setPlatform] = useState(record?.platform || ''), [hours, setHours] = useState(record?.hours != null ? String(record.hours) : ''), [removed, setRemoved] = useState(false), [listQuery, setListQuery] = useState('');
  return <><div className="detail-hero"><Cover work={work} className="detail-cover" eager /><div><p>{work.year || 'Year unknown'} · {typeNames[work.type]}{!work.book && work.format ? ` · ${work.format}` : ''}</p>{work.music && <p>{musicText}</p>}{work.music?.musicBrainz && <a className="source-link" target="_blank" rel="noreferrer" href={'https://musicbrainz.org/'+work.music.musicBrainz.entity+'/'+work.music.musicBrainz.id}>MusicBrainz · {work.music.musicBrainz.entity}</a>}{work.book && <><p>{editionText(work)}</p>
      {work.book.isbn && <p>ISBN {work.book.isbn}</p>}
      {work.book.pages && <p>{work.book.pages} pages</p>}
      {work.book.seconds && <p>{work.book.seconds} seconds</p>}
      {work.book.openLibrary && <a className="source-link" target="_blank" rel="noreferrer" href={'https://openlibrary.org/books/'+work.book.openLibrary.edition}>Open Library edition</a>}</>}
      <div className="genre-links">{work.genres.map(g => <button className="text-button" key={g} onClick={() => browseGenre(g)}>{g}</button>)}</div>{work.episodes && <p>{work.episodes} episodes{work.seasons ? ` · ${work.seasons} seasons` : ''}</p>}<Rating rating={record?.rating} />{work.sourceUrl && <a className="source-link" href={work.sourceUrl} target="_blank" rel="noreferrer">Catalog details <Icon name="arrow" /></a>}</div></div>{work.summary && <details className="review-options synopsis"><summary>About this title</summary><p className="detail-summary">{work.summary}</p></details>}
    {owner && enabled && <HarborAction work={work} />}
    {work.music && <AlbumTracks work={work} linked={linked} nextFavorite={nextFavorite} owner={owner && enabled && !removed} save={save} busy={busy} />}
    {owner && !removed && record && (work.book || work.type==='comics') && <form className="chapter-editor" onSubmit={ev=>{
      ev.preventDefault();
      void save({op:'advance-chapter',workId:work.id,chapter:Number(new FormData(ev.currentTarget).get('chapter'))},'Chapter saved privately.',true);
    }}><label className="form-field">Last chapter read<input name="chapter" type="number" required min={0} max={1000000} defaultValue={record.chapter??0} /></label>
      <button disabled={busy} className="secondary">Save chapter</button></form>}
    {owner && !removed && work.book && record && <ReadingEditor key={work.id} work={work} reading={record.reading} busy={busy} save={save} />}
    {owner && !removed && <form onSubmit={async e => { e.preventDefault(); await save({ op: 'save', work, patch: { ...formatPatch(work,e.currentTarget), ...quickFields(new FormData(e.currentTarget),record), status, rating: rating ? Number(rating) : null, visibility, favorite: favorite ? record?.favorite || nextFavorite : null, notes, platform, hours: hours ? Number(hours) : null } }); }}>
      <div className="tracking-fields">{work.music?.kind!=='artist' && <FieldSelect label="Status" value={status} options={statusesFor(work.type)} onChange={v => setStatus(v as LibraryRecord['status'])} />}<RatingInput label="My current rating" value={rating} onChange={setRating} /></div>
      <div className="detail-actions"><button className="primary" disabled={busy}>{busy ? 'Saving…' : 'Save changes'}</button>{enabled && work.music?.kind!=='artist' && <button type="button" className="secondary" onClick={log}>{work.book && events.length ? 'Reread' : mediaByType[work.type].log}</button>}</div><p className="muted">Changing your rating or status does not create a diary entry.</p>
      {work.music?.kind==='album' && <Ownership record={record} />}
      {mobile && <button type="button" className="phone-more" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
        More options <span>{visibility === 'public' ? 'Public' : 'Private'}</span><Icon name="chevron" />
      </button>}
      {work.type === 'games' && <div className="tracking-fields"><label className="form-field">Platform (optional)<input value={platform} maxLength={100} onChange={e => setPlatform(e.target.value)} placeholder="PC, PS5, Switch…" /></label><label className="form-field">Hours played (optional)<input type="number" min="0" max="100000" step=".1" value={hours} onChange={e => setHours(e.target.value)} /></label></div>}
      <label className="check-label"><input type="checkbox" checked={favorite} onChange={e => setFavorite(e.target.checked)} />Favorite · order can be edited in Settings</label>
      <FieldSelect label="Collection visibility" value={visibility} options={[["private", 'Private'], ['public', 'Publish title, status and current rating']]} onChange={v => setVisibility(v as LibraryRecord['visibility'])} />
      {visibility === 'public' && <p className="muted">Visitors also see title details, favorite rank, when you added the title and when you last updated it.</p>}
      {record && <QuickFields work={work} existing={record} />}
      <details className="review-options"><summary>Private notes</summary><label className="form-field">Notes<textarea value={notes} maxLength={20000} onChange={e => setNotes(e.target.value)} /></label><p className="muted">Notes, progress, platform and playtime always stay private.</p></details>

      {(record || (removed && busy)) && <button type="button" className="text-button danger-action" disabled={busy} onClick={async () => { setRemoved(true); if (!await save({ op: 'remove', workId: work.id, restore: false }, 'Moved to Recently removed. Diary and lists were kept.')) setRemoved(false); }}>{busy ? 'Removing…' : 'Remove from collection'}</button>}
      {lists.length > 0 && <details className="review-options list-memberships"><summary>Add to list · {lists.filter(l => l.workIds.includes(work.id)).length} selected</summary><label className="form-field">Find a list<input type="search" value={listQuery} onChange={e => setListQuery(e.target.value)} /></label>{lists.filter(l => l.name.toLowerCase().includes(listQuery.toLowerCase())).map(l => <label key={l.id} className="check-label"><input type="checkbox" disabled={busy} checked={l.workIds.includes(work.id)} onChange={e => { const selected = e.target.checked; if(selected && l.visibility==='public' && record?.visibility!=='public' && !window.confirm('Share this title’s metadata with everyone on this public list?'))return; save({ op: 'list', list: { id: l.id, name: l.name, description: l.description, visibility: l.visibility, workIds: selected ? [...l.workIds, work.id] : l.workIds.filter(id => id !== work.id) } }); }} />{l.name} · {l.workIds.length} titles · {l.visibility}</label>)}</details>}<button type="button" className="text-button" onClick={repair}>Edit metadata / match catalog</button>
    </form>}
    {removed && <p className="muted" role="status">{busy ? 'Removing from your collection…' : 'This title was removed from Collection. Restore it in Settings → Recently removed.'}</p>}
    <div className="detail-history"><h3 className="subheading">Diary history</h3>{events.length ? events.map(e => <div className="history-row" key={e.id}><span>{e.date || 'Date unknown'} · {diaryLabel(work,e)}</span><Rating rating={e.rating} /></div>) : <p className="muted">No {owner ? '' : 'published '}events for this title.</p>}</div>
  </>;
}

function EventForm({ musicText, event, work, save, busy, done }: { musicText:string; event: DiaryEvent; work: Work; save: Save; busy: boolean; done: () => void }) {
  const [date, setDate] = useState(event.date || ''), [rating, setRating] = useState(event.rating != null ? String(event.rating) : ''), [review, setReview] = useState(event.review), [spoiler, setSpoiler] = useState(event.spoiler), [visibility, setVisibility] = useState(event.visibility);
  const [from, setFrom] = useState(String(event.episodeFrom || 1)), [to, setTo] = useState(String(event.episodeTo || 1)), [season, setSeason] = useState(String(event.season));
  return <form onSubmit={async e => { e.preventDefault(); if (await save({ op: 'event', event: { id: event.id, workId: event.workId, kind: event.kind, date: date || null, rating: rating ? Number(rating) : null, review, spoiler, visibility, episodeFrom: event.kind === 'episodes' ? Number(from) : null, episodeTo: event.kind === 'episodes' ? Number(to) : null, season: Number(season) } }, 'Diary entry updated. Current rating and progress were kept.')) done(); }}>
    <div className="selected-title"><Cover work={work} /><div><h3>{work.title}</h3>{work.music && <p>{musicText}</p>}</div></div><label className="form-field">{work.book ? 'Date of read' : 'Date (optional)'}<input type="date" required={!!work.book} max={work.book ? today() : undefined} value={date} onChange={e => setDate(e.target.value)} /></label>{date > today() && <p className="error-message">This date is in the future. Check the original date before saving.</p>}<RatingInput label="Event rating" value={rating} onChange={setRating} />
    {event.kind === 'episodes' && <div className="tracking-fields"><label className="form-field">Season<input type="number" required min="1" max="10000" value={season} onChange={e => setSeason(e.target.value)} /></label><label className="form-field">From episode<input type="number" required min="1" max="100000" value={from} onChange={e => setFrom(e.target.value)} /></label><label className="form-field">Through episode<input type="number" required min={from} max="100000" value={to} onChange={e => setTo(e.target.value)} /></label></div>}
    <label className="form-field">Review (optional)<textarea value={review} onChange={e => setReview(e.target.value)} maxLength={20000} /></label><label className="check-label"><input type="checkbox" checked={spoiler} onChange={e => setSpoiler(e.target.checked)} />Contains spoilers</label><FieldSelect label="Visibility" value={visibility} options={[["private", 'Private'], ['public', 'Published']]} onChange={v => setVisibility(v as DiaryEvent['visibility'])} />{visibility === 'public' && <DiaryDisclosure imported={Boolean(event.source)} />}<p className="muted">Editing this history entry leaves your current rating and progress unchanged.</p>
    <div className="form-bottom"><button type="button" className="text-button danger-action" disabled={busy} onClick={async () => { if (await save({ op: 'event-delete', id: event.id, restore: false }, 'Diary entry moved to Recently removed.')) done(); }}>Remove entry</button><button className="primary" disabled={busy}>{busy ? 'Saving…' : 'Save changes'}</button></div>
  </form>;
}

function ListForm({ list, state, save, busy, done }: { list: LibraryList | null; state: LibraryState; save: Save; busy: boolean; done: () => void }) {
  const labels = useMemo(()=>musicLabels(state),[state]);
  const [id] = useState(list?.id || crypto.randomUUID()), [name, setName] = useState(list?.name || ''), [description, setDescription] = useState(list?.description || ''), [visibility, setVisibility] = useState(list?.visibility || 'private'), [workIds, setWorkIds] = useState(list?.workIds || []), [search, setSearch] = useState('');
  const [ranked,rank]=useState(!!list?.ranked);
  const [captions,caption]=useState(()=>new Map(list?.captions?.map(c=>[c.workId,c.text])));
  const move = (index: number, delta: number) => { const next = [...workIds]; [next[index], next[index + delta]] = [next[index + delta], next[index]]; setWorkIds(next); };
  return <form onSubmit={async e => { e.preventDefault(); if (await save({ op: 'list', list: { id, name, description, visibility, workIds, ranked, captions:workIds.flatMap(workId=>{const text=captions.get(workId)?.trim();return text?[{workId,text}]:[];}) } })) done(); }}>
    <label className="form-field">List name<input required value={name} maxLength={150} onChange={e => setName(e.target.value)} /></label><label className="form-field">Description (optional)<textarea value={description} maxLength={5000} onChange={e => setDescription(e.target.value)} /></label><FieldSelect label="Visibility" value={visibility} options={[["private", 'Private'], ['public', 'Publish this list']]} onChange={v => setVisibility(v as LibraryList['visibility'])} /><p className="muted">Publishing a list shares its name, description, title details in list order and last update time. Private ratings, diary entries and notes stay private.</p>
    <label className="check-label"><input type="checkbox" checked={ranked} onChange={e=>rank(e.target.checked)}/>Number this ranking</label>
    {visibility==='public' && <p role="status">Public list preview · All titles below, even private collection titles, and their captions will be visible to everyone when you save.</p>}
    <h3 className="subheading">Titles · ordered</h3>{workIds.map((id, i) => <div className="ordered-row" key={id}><span>{labels.title(state.works.find(w => w.id === id))}<input className="caption-input" placeholder="Caption" aria-label={'Caption for '+labels.title(state.works.find(w=>w.id===id))} maxLength={280} value={captions.get(id)??''} onChange={e=>caption(new Map(captions).set(id,e.target.value))}/></span><button type="button" className="secondary" disabled={i === 0} aria-label={`Move ${labels.title(state.works.find(w => w.id === id))} up`} onClick={() => move(i, -1)}>Up</button><button type="button" className="secondary" disabled={i === workIds.length - 1} aria-label={`Move ${labels.title(state.works.find(w => w.id === id))} down`} onClick={() => move(i, 1)}>Down</button><button type="button" className="icon-button" aria-label={`Remove ${labels.title(state.works.find(w => w.id === id))} from list`} onClick={() => setWorkIds(workIds.filter(v => v !== id))}><Icon name="close" /></button></div>)}
    <label className="form-field">Add a saved title<input type="search" value={search} onChange={e => setSearch(e.target.value)} placeholder="Search collection" maxLength={200} /></label><div className="search-results">{state.works.filter(w => (!state.preferences || state.preferences.visibleTypes.includes(w.type)) && state.records.some(r => r.workId === w.id && !r.deletedAt) && !workIds.includes(w.id) && matchesTitle(w, search)).slice(0, 12).map(w => <button type="button" key={w.id} className="result" onClick={() => setWorkIds([...workIds, w.id])}><Cover work={w} /><strong>{labels.title(w)}</strong><Icon name="plus" /></button>)}</div>
    <div className="form-bottom">{list ? <button type="button" className="text-button danger-action" disabled={busy} onClick={async () => { if (await save({ op: 'list-delete', id, restore: false }, 'List moved to Recently removed.')) done(); }}>Remove list</button> : <span className="muted">Add titles now or later.</span>}<button className="primary" disabled={busy}>{busy ? 'Saving…' : 'Save list'}</button></div>
  </form>;
}

function Settings({ phoneSearch, phoneDisplay, choose, state, revision, refreshLibrary, imported, catalogs, save, busy, openWork, repair, editEvent, editList }: { phoneSearch:React.ReactNode; phoneDisplay?:ReturnType<typeof usePhoneDisplay>; choose:PickAccent; state: LibraryState; revision: number; refreshLibrary: () => Promise<boolean>; imported: (snapshot: Snapshot) => void; catalogs: Props['catalogs']; save: Save; busy: boolean; openWork: (w: Work) => void; repair: (w: Work) => void; editEvent: (e: DiaryEvent) => void; editList: (l: LibraryList) => void }) {
  const { scale: ratingScale, setScale: setRatingScale } = useRatingScale();
  const [restore, setRestore] = useState<LibraryState | null>(null), [error, setError] = useState(''), [acknowledged, setAcknowledged] = useState(false);
  const [restorePublic, setRestorePublic] = useState(false);
  const reviewId = useRef(0);
  const counts = restore && sharingCounts(restore);
  const [priorRestore, setPriorRestore] = useState<{ state: LibraryState; revision: number } | null>(null);
  const params=useSearchParams();
  const panel=settingsSection(params);
  const hide=(key:string)=>panel!=='all'&&panel!==key;
  return <section className="settings settings-layout">
    <div className={phoneDisplay?'phone-page-heading':'view-title'}><h1>Settings</h1>{phoneSearch}</div>
    <div className="settings-picker"><FieldSelect label="Settings section" compact value={panel} options={panels}
      onChange={id=>pushLibraryUrl('?view=settings&panel='+(id||'all'),true)}/></div>
    <nav className="settings-menu" aria-label="Settings sections">{panels.map(([id,label])=>
      <LibraryViewLink key={id} href={'?view=settings&panel='+id} aria-current={panel===id?'page':undefined}>{label}</LibraryViewLink>)}</nav>
    <div className="settings-content">
      <h2 className="sr-only">{pageLabelFor(params)}</h2>
    <div hidden={hide('appearance')}>
    {phoneDisplay && <PhoneDisplay state={state} display={phoneDisplay}/>}
    <DisplayPrefs />
    <InstallHelp/>
    <details className="utility"><summary>Shortcuts and gestures</summary><p>Ctrl or ⌘ + K searches all categories. Alt + N opens Quick Add. Alt + Z undoes the latest change while Undo is visible.</p><p>On your phone, tap TasteLog for your library menu. Swipe Spotlight to change picks or the Journal calendar to change weeks. Hold a cover in Collection for quick actions.</p></details>
    <section className="settings-section"><h3>Ratings</h3><p className="muted">Choose how ratings are shown and entered on this device. Existing ratings stay unchanged.</p><div className="layout-switch rating-scale-switch" role="group" aria-label="Rating scale"><button type="button" aria-pressed={ratingScale === 5} onClick={() => setRatingScale(5)}>5 stars</button><button type="button" aria-pressed={ratingScale === 10} onClick={() => setRatingScale(10)}>10-point</button></div></section>
    </div>
    <div hidden={hide('library')&&hide('appearance')}>
    <WorkspaceSettings state={state} choose={choose} panel={panel} key={'workspace-'+panel + JSON.stringify([state.preferences?.visibleTypes, state.preferences?.sections, state.preferences?.layout])} preferences={state.preferences} save={save} busy={busy} />
    </div>
    <div hidden={hide('library')}>
    <ReadingGoal edit key={'goal-'+JSON.stringify(state.preferences?.readingGoal)} state={state} save={save} busy={busy} />
    <IdentityPanel state={state} busy={busy} save={save}/>
    <FavoriteShelves state={state} openWork={openWork} busy={busy} save={save}/>
    </div>
    <div hidden={hide('profile')}>
    <ProfileEditor state={state} choose={choose} initialAccent={state.preferences?.profileAccent} key={'draft-' + JSON.stringify(state.preferences?.draft, (key,v)=>key==='accent'?undefined:v)} draft={state.preferences?.draft} published={state.publishedProfile} save={save} busy={busy} />
    <ShelfEditor key={'pins-' + JSON.stringify([state.publishedProfile?.featured, state.publishedProfile?.rightNow])} state={state} save={save} busy={busy} />
    </div>
    <div hidden={hide('privacy')}>
    <section id="sharing" className="settings-section"><h3>Sharing</h3><p className="muted">Everything begins private. Publish collection entries, diary events, and lists separately. Notes, progress and game hours stay private.</p><div className="detail-actions"><Link className="secondary" href="/library?preview=visitor">Preview as visitor</Link><CopyPublicLink /></div><p className="muted">Anyone with the public link can view published items.</p>
      <SharingReview state={state} openWork={openWork} editEvent={editEvent} editList={editList} />
    </section>
    <Community />
    </div>
    <div hidden={hide('integrations')}>
    <section id="connections" className="settings-section"><h3>Catalogs and connections</h3><Connections />
      <details className="utility catalog-summary">
        <summary>Catalog lookup · {types.filter(t => catalogs[t]).length} of {types.length} configured</summary>
        <p className="muted">You can add titles manually in every category.</p>
        {types.map(t => <div className="connection-row" key={t}>
          <span>{typeNames[t]} · {mediaByType[t].catalog}</span>
          <span>{catalogs[t] ? (t==='books'||t==='music') ? 'Lookup enabled' : 'Credentials configured' : 'Not configured'}</span>
        </div>)}
        <p className="muted">Catalog credentials are kept on the server.</p>
      </details>
      <div className="connection-row"><span>Steam achievements</span><span>Planned · manual game tracking available</span></div></section>
    <ListeningReview revision={revision} state={state} save={save} busy={busy} />
    <TraktConnection revision={revision} refreshLibrary={refreshLibrary} imported={imported} />
    <section className="settings-section"><h3>Credits</h3><p>This product uses the <a className="source-link" href="https://www.themoviedb.org/" target="_blank" rel="noreferrer">TMDB API</a> but is not endorsed or certified by TMDB. Anime metadata: <a className="source-link" href="https://myanimelist.net/" target="_blank" rel="noreferrer">MyAnimeList</a>. Game metadata: <a className="source-link" href="https://www.igdb.com/" target="_blank" rel="noreferrer">IGDB</a>.</p></section>
    </div>
    <div hidden={hide('data')}>
    <TransferReview key={params.get('import')} state={state} save={save} busy={busy} startOpen={params.get('import')==='1'} repair={repair}/>
    <section id="data" className="settings-section"><h3>Backups and restore</h3><p className="muted">The JSON backup includes your collection, diary, progress, ordered lists and removed records. CSV is a convenient collection summary.</p><div className="detail-actions"><a className="secondary" href="/api/library/export">Download complete backup</a><a className="secondary" href="/api/library/export?format=csv">Export collection CSV</a></div>

      <label className="form-field">Review a library backup<input type="file" accept=".json,application/json" disabled={busy} onChange={async e => {
        const current = ++reviewId.current;
        setRestore(null); setError(''); setAcknowledged(false); setRestorePublic(false);
        const file = e.target.files?.[0];
        if (!file) return;
        try {
          const reviewed = await reviewBackup(file);
          if (current === reviewId.current) setRestore(reviewed);
        } catch (error) {
          if (current === reviewId.current) setError(error instanceof Error && error.message.includes('offline recovery') ? error.message : 'This is not a supported library backup. Nothing has changed.');
        }
      }} /></label><ErrorText value={error} />
      {restore && counts && <div className="restore-review">
        <h4>Restore review</h4>
        <p>{restore.records.filter(r => !r.deletedAt).length} collection entries · {restore.events.filter(e => !e.deletedAt).length} diary entries · {restore.lists.filter(l => !l.deletedAt).length} lists</p>
        {restore.publishedProfile && <div style={{ overflowWrap: 'anywhere' }}>
          <p>Public profile · <strong dir="auto">{restore.publishedProfile.name}</strong></p>
          {restore.publishedProfile.bio && <p dir="auto" style={{ whiteSpace: 'pre-wrap' }}>{restore.publishedProfile.bio}</p>}
          {restore.publishedProfile.featured && <p>Featured caption · {restore.publishedProfile.featured.caption}</p>}
          <p className="muted">A private restore omits this profile and pins. Publishing shares the name, bio, caption and eligible pins.</p>
          {[...(restore.publishedProfile.featured?.workIds ?? []), ...(restore.publishedProfile.rightNow ?? [])].map((id, i) =>
            <p key={i}>Pinned · {restore.works.find(w => w.id === id)?.title}</p>)}
        </div>}
        <p>In the backup · {counts.published} public · {counts.privateCount} private</p>
        <p className="muted">This replaces the entire library and its published view. Download a backup first. Restored items start private unless you choose to publish them.</p>
        {restorePublic && <p className="muted">Public items include title details, favorite ranks, list order, and creation and update times where recorded.</p>}
        {counts.published > 0 && <label className="check-label"><input type="checkbox" disabled={busy} checked={restorePublic} onChange={e => { setRestorePublic(e.target.checked); setAcknowledged(false); }} />Publish the items marked public in this backup</label>}
        <label className="check-label"><input type="checkbox" disabled={busy} checked={acknowledged} onChange={e => setAcknowledged(e.target.checked)} />I want to replace this library with the reviewed backup.</label>
        <button className="primary" disabled={busy || !acknowledged} onClick={async () => {
          const previous = structuredClone(state);
          if (await save({ op: 'restore', state: restoredLibrary(restore, restorePublic) }, 'Backup restored.')) {
            setPriorRestore({ state: previous, revision: revision + 1 }); setRestore(null); setAcknowledged(false);
          }
        }}>Restore reviewed backup</button>
      </div>}
      {priorRestore?.revision === revision && <>
        <p className="muted">Undo replaces this library with the previous one and restores its sharing settings, including {sharingCounts(priorRestore.state).published} public items.</p>
        <button className="secondary" disabled={busy} onClick={async () => {
          if (await save({ op: 'restore', state: priorRestore.state }, 'The pre-restore library was recovered.')) setPriorRestore(null);
        }}>Undo this restore</button>
      </>}
    </section>
    <section className="settings-section"><h3>Recently removed</h3><p className="muted">Restored collection entries, diary entries and lists start private. Publish them again when you’re ready.</p>{state.records.filter(r => r.deletedAt).map(r => <div className="ordered-row" key={r.workId}><span>{state.works.find(w => w.id === r.workId)?.title} · Collection · previously {r.visibility}</span><button className="secondary" disabled={busy} onClick={() => save({ op: 'remove', workId: r.workId, restore: true }, 'Collection entry restored privately.')}>Restore privately</button></div>)}{state.events.filter(e => e.deletedAt).map(e => <div className="ordered-row" key={e.id}><span>{state.works.find(w => w.id === e.workId)?.title} · {e.date || 'Undated'} diary entry · previously {e.visibility}</span><button className="secondary" disabled={busy} onClick={() => save({ op: 'event-delete', id: e.id, restore: true }, 'Diary entry restored privately.')}>Restore privately</button></div>)}{state.lists.filter(l => l.deletedAt).map(l => <div className="ordered-row" key={l.id}><span>{l.name} · List · previously {l.visibility}</span><button className="secondary" disabled={busy} onClick={() => save({ op: 'list-delete', id: l.id, restore: true }, 'List restored privately.')}>Restore privately</button></div>)}{![...state.records, ...state.events, ...state.lists].some(v => v.deletedAt) && <p className="section-empty">Nothing has been removed.</p>}</section>
    <ImportReview state={state} repair={repair} editEvent={editEvent} editList={editList} />
    </div>
    </div>
  </section>;
}

function DiaryRange({first='',last=''}:{first?:string;last?:string}){
  const [from,start]=useState(first);
  const [to,end]=useState(last);
  return <>
    <label className="form-field">From date<input type="date" name="from" value={from} onChange={e=>start(e.target.value)} max={to || undefined}/></label>
    <label className="form-field">Through date<input type="date" name="to" value={to} onChange={e=>end(e.target.value)} min={from || undefined}/></label>
  </>;
}

function DiaryCategory({ initial, categories }: { initial: string; categories: Work['type'][] }) {
  const [value, setValue] = useState(initial);
  return <><input type="hidden" name="type" value={value} /><FieldSelect label="Diary category" value={value} options={[["", 'All categories'], ...categories.map(t => [t, typeNames[t]] as [string, string])]} onChange={setValue} /></>;
}
