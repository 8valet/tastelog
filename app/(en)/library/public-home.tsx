import type { LibraryState, Work } from '../../../lib/library/model';

export function PublicHome({ state, poster, children }: {
  state: LibraryState; poster: (work: Work, index: number) => React.ReactNode; children: React.ReactNode;
}) {
  const profile = state.publishedProfile;
  const featured = profile?.featured;
  const list = state.lists.find(l => l.id === featured?.listId);
  const works = new Map(state.works.map(w => [w.id, w]));
  const picks = (ids: string[] = []) => ids.flatMap(id => works.get(id) ?? []);
  const pinned = picks(featured?.workIds);
  const active = picks(profile?.rightNow);
  return <div className="home-flow">
    {list && pinned.length > 0 && <section className="curated section" data-items={pinned.length} aria-label="Featured shelf">
      <div className="curated-copy">
      <p className="folio-label">Featured shelf</p>
      <h2>{list.name}</h2>
      {featured?.caption && <p className="shelf-caption" dir="auto">{featured.caption}</p>}
      </div>
      <div className="poster-grid">{pinned.map(poster)}</div>
    </section>}
    {active.length > 0 && <section className="section" aria-label="Right now">
      <div className="section-heading"><h2>Right now</h2></div>
      <div className="poster-grid">{active.map(poster)}</div>
    </section>}
    {children}
  </div>;
}
