-- Derive searchable credits only from each scope's existing public or owner metadata.
create or replace function public.library_work_search_key(item jsonb) returns text
language sql immutable set search_path = '' as $key$
 select public.library_search_key(concat_ws(' ',item->>'title',
   (select string_agg(value,' ') from jsonb_array_elements_text(item->'aliases')),
   (select string_agg(value,' ') from jsonb_array_elements_text(item#>'{book,authors}')),
   (select string_agg(value,' ') from jsonb_array_elements_text(item#>'{music,credits}')),
   item#>>'{music,edition}', item#>>'{music,release}'))
$key$;

update public.library_read_works set search_key=public.library_work_search_key(work)
where work->>'type'='music' and search_key is distinct from public.library_work_search_key(work);

create or replace function public.library_browse_index(p_owner uuid,p_scope text,p_filters jsonb)
returns jsonb language sql stable security invoker set search_path='' as $browse$
with args as (
 select
  nullif(p_filters->>'type','') as media_type,
  nullif(p_filters->>'musicKind','') as music_kind,
  nullif(p_filters->>'q','') as search,
  nullif(p_filters->>'genre','') as genre,
  nullif(p_filters->>'status','') as status,
  nullif(p_filters->>'rating','') as rating,
  nullif(p_filters->>'decade','') as decade,
  nullif(p_filters->>'year','') as year,
  nullif(p_filters->>'sort','') as sorting,
  nullif(p_filters->>'list','') as list_id,
  least(100000, greatest(1,
   case when coalesce(p_filters->>'page','') ~ '^[0-9]{1,6}$' then (p_filters->>'page')::integer else 1 end
  )) as requested_page
),
scoped as (
 select w.*,array_position(l.work_ids,w.work_id) as list_position
 from public.library_read_works w
 cross join args a
 left join public.library_read_lists l on l.owner_id=p_owner and l.scope=p_scope and l.list_id=a.list_id and l.list->'deletedAt'='null'::jsonb
 where w.owner_id=p_owner and w.scope=p_scope
  and (a.media_type is null or a.media_type='all' or w.type=a.media_type)
  and (a.media_type is distinct from 'music' or a.music_kind is null or w.work#>>'{music,kind}'=a.music_kind)
  and ((a.list_id is null and w.record is not null and w.record->'deletedAt'='null'::jsonb) or
       (a.list_id is not null and w.work_id=any(coalesce(l.work_ids,'{}'::text[]))))
),
genres as (
 select coalesce(jsonb_agg(jsonb_build_array(name,n) order by name),'[]'::jsonb) as data
 from (select genre as name,count(*) as n
       from scoped s cross join lateral unnest(s.genres) as genre group by genre) g
),
years as (
 select coalesce(jsonb_agg(year order by year desc),'[]'::jsonb) as data
 from (select distinct year from scoped where year is not null) y
),
filtered as (
 select s.* from scoped s cross join args a
 where (a.search is null or not exists (
   select 1 from unnest(string_to_array(public.library_search_key(a.search),' ')) as word(term)
   where strpos(s.search_key,word.term)=0
 ))
  and (a.genre is null or a.genre=any(s.genres))
  and (a.status is null or a.status='all' or s.status=a.status)
  and (a.decade is null or case when a.decade ~ '^[0-9]{4}$' then s.year / 10 * 10 = a.decade::integer else false end)
  and (a.year is null or case when a.year ~ '^[0-9]{4}$' then s.year=a.year::integer else false end)
  and (case
    when a.rating is null then true
    when a.rating='unrated' then s.rating is null
    when a.rating='rated' then s.rating is not null
    when a.rating ~ '^exact:[0-5](\.[05])?$' then s.rating=substring(a.rating from 7)::numeric
    when a.rating ~ '^min:[0-5](\.[05])?$' then s.rating>=substring(a.rating from 5)::numeric
    when a.rating ~ '^[0-5](\.[05])?$' then s.rating>=a.rating::numeric
    else false end)
),
numbered as (
 select f.work, row_number() over(order by
  case when a.sorting='highest' then f.rating end desc nulls last,
  case when a.sorting='lowest' then f.rating end asc nulls last,
  case when a.sorting='newest' then f.year end desc nulls last,
  case when a.sorting='oldest' then f.year end asc nulls last,
  case when a.sorting='updated' then f.updated_at end desc nulls last,
  case when a.sorting is null or a.sorting not in ('highest','lowest','newest','oldest','title','updated')
       then f.list_position end asc nulls last,
  case when a.sorting is null or a.sorting not in ('highest','lowest','newest','oldest','title','updated')
       then f.favorite end asc nulls last,
  f.title asc,f.work_id asc
 ) as position
 from filtered f cross join args a
),
counts as(select count(*)::integer as total from numbered),
page_bounds as(
 select c.total,greatest(1,ceil(c.total::numeric/24)::integer) as pages,
        least(greatest(1,ceil(c.total::numeric/24)::integer),a.requested_page) as page
 from counts c cross join args a
),
slice as(
 select coalesce(jsonb_agg(n.work order by n.position),'[]'::jsonb) as works
 from numbered n cross join page_bounds b where n.position>(b.page-1)*24 and n.position<=b.page*24
)
select jsonb_build_object(
 'works',slice.works,'total',page_bounds.total,
 'page',page_bounds.page,'pages',page_bounds.pages,
 'genres',genres.data,'years',years.data
)
from page_bounds cross join slice cross join genres cross join years
where p_scope in ('owner','public');
$browse$;
