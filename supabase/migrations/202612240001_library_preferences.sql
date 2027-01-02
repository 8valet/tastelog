-- Keep the existing document and ordered indexes. Only the owner row can
-- carry workspace settings and the private optimistic concurrency revision.
alter table public.library_public
 add constraint library_public_no_preferences check (not (document ? 'preferences'));

alter table public.library_read_meta
 add column preferences jsonb,
 add column published_profile jsonb,
 add column owner_revision bigint,
 add constraint library_read_meta_owner_only check (
   scope='owner' or (preferences is null and owner_revision is null)
 );

create or replace function public.library_sync_overview() returns trigger
language plpgsql security invoker set search_path='' as $sync$
declare is_owner boolean := TG_TABLE_NAME='library_state';
begin
 insert into public.library_read_meta(owner_id,scope,overview,preferences,published_profile,owner_revision)
 values(new.owner_id,case when is_owner then 'owner' else 'public' end,
   new.document->'overview',case when is_owner then new.document->'preferences' end,
   new.document->'publishedProfile',case when is_owner then new.revision end)
 on conflict(owner_id,scope) do update set
   overview=excluded.overview, preferences=excluded.preferences,
   published_profile=excluded.published_profile, owner_revision=excluded.owner_revision;
 return new;
end;
$sync$;

-- Keep legacy SELECT document,revision clients compatible while preventing
-- direct public reads from disclosing the private write counter.
create function public.library_zero_public_revision() returns trigger
language plpgsql security invoker set search_path='' as $zero$
begin
 new.revision := 0;
 return new;
end;
$zero$;
revoke all on function public.library_zero_public_revision() from public;
create trigger library_public_zero_revision before insert or update of revision on public.library_public
 for each row execute function public.library_zero_public_revision();

update public.library_public set revision=0 where revision<>0;
update public.library_read_meta m set owner_revision=s.revision,
 preferences=s.document->'preferences', published_profile=s.document->'publishedProfile'
 from public.library_state s where m.owner_id=s.owner_id and m.scope='owner';
update public.library_read_meta m set published_profile=s.document->'publishedProfile'
 from public.library_public s where m.owner_id=s.owner_id and m.scope='public';

create or replace function public.library_read_preview(p_owner uuid, p_scope text)
returns jsonb language sql stable security invoker set search_path='' as $preview$
 select jsonb_build_object(
  'state',jsonb_build_object(
   'works', coalesce((select jsonb_agg(w.work || jsonb_build_object('summary','','sourceUrl','') order by w.work_position,w.work_id)
     from public.library_read_works w where w.owner_id=p_owner and w.scope=p_scope), '[]'::jsonb),
   'records',coalesce((select jsonb_agg(w.record || jsonb_build_object('notes','') order by w.record_position nulls last,w.work_id)
     from public.library_read_works w where w.owner_id=p_owner and w.scope=p_scope and w.record is not null), '[]'::jsonb),
   'events',coalesce((select jsonb_agg(e.event order by e.position)
     from public.library_read_events e where e.owner_id=p_owner and e.scope=p_scope), '[]'::jsonb),
   'lists',coalesce((select jsonb_agg(l.list order by l.position)
     from public.library_read_lists l where l.owner_id=p_owner and l.scope=p_scope), '[]'::jsonb),
   'applied','[]'::jsonb
  ) || case when m.overview is null then '{}'::jsonb else jsonb_build_object('overview',m.overview) end
    || case when m.preferences is null then '{}'::jsonb else jsonb_build_object('preferences',m.preferences) end
    || case when m.published_profile is null then '{}'::jsonb else jsonb_build_object('publishedProfile',m.published_profile) end,
  'revision',coalesce(m.owner_revision,0),
  'owner',coalesce(p_scope='owner' and p_owner=auth.uid(),false)
 )
 from (select 1) seed
 left join public.library_read_meta m on m.owner_id=p_owner and m.scope=p_scope
 where p_scope in ('owner','public');
$preview$;
