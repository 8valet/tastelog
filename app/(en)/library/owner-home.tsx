import { sections, type Section } from '../../../lib/library/preferences';
import { Icon } from './controls';
import { Landscape } from './cover';

export function Welcome({ add, settings, children, disabled, samples, choosing }: { choosing:boolean; samples?: React.ReactNode; children: React.ReactNode; disabled: boolean; add: React.MouseEventHandler<HTMLButtonElement>; settings: React.ReactNode }) {
  return <section className="first-shelf" data-choosing={choosing} aria-labelledby="welcome-heading">
    <div className="first-copy">
      <p className="folio-label">Private by default</p>
      <h1 id="welcome-heading">Start your library</h1>
      {children}
      <div className="editor-actions"><button className="primary" disabled={disabled} onClick={add}><Icon name="plus" />Add your first title</button>{settings}</div>
      {samples}
    </div>
    <div className="first-art" aria-hidden="true">{[1, 2, 0].map(i => <span key={i}><Landscape variant={i} /></span>)}</div>
  </section>;
}

export function OwnerHome({ order = sections, content, settings, hasLead }: {
  hasLead?: boolean;
  order?: readonly Section[]; content: Record<Section, React.ReactNode>; settings: React.ReactNode;
}) {
  return <div className="home-flow">
    {order.some(id => Boolean(content[id])) ? order.map(id => content[id] && <div key={id} data-section={id}>{content[id]}</div>)
      : !hasLead && <div className="empty"><h2>Shape your home</h2><p>Choose the categories and sections you want to see.</p>{settings}</div>}
  </div>;
}
