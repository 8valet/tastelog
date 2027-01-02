'use client';

/* Known providers use responsive optimization; custom artwork keeps a native fallback. */
/* eslint-disable @next/next/no-img-element */
import { mediaByType } from '../../../lib/library/media';
import { createContext, useCallback, useContext, useId, useState } from 'react';
import Image from 'next/image';
import type { Work } from '../../../lib/library/model';
import { posterSources } from '../../../lib/library/artwork';
import { canOptimizePoster } from '../../../lib/image-policy';

// Local poster illustrations. Keep a stable palette for each title across views.
export function Landscape({ variant }: { variant: number }) {
  const gradient = useId();
  const [sky, light, far, near] = [
    ['#723439','#ffdc8f','#d76c50','#491f35'], ['#163e51','#d1edcd','#3b8385','#102739'],
    ['#372655','#ffceab','#995378','#191731'], ['#124863','#cffafa','#127891','#042239'],
    ['#285054','#fffdda','#648e86','#102d31'], ['#312e36','#fbede0','#9e6563','#18141f'],
    ['#39446a','#ffe6c8','#74638b','#202143'], ['#922f29','#ffe3a5','#d96638','#301727'],
  ][variant];
  const city = variant === 2 || variant === 6;
  const peaks = variant === 1 || variant === 4 || variant === 7;
  return <svg className="landscape" viewBox="0 0 200 300" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs><linearGradient id={gradient} x2="0" y2="1">
      <stop stopColor={sky} /><stop offset=".68" stopColor={light} /><stop offset="1" stopColor={far} />
    </linearGradient></defs>
    <path fill={'url(#' + gradient + ')'} d="M0 0h200v300H0z" />
    <circle cx={city ? 133 : 100} cy="149" r={city ? 36 : 44} fill={light} />
    {variant === 5 && <circle cx="117" cy="135" r="38" fill={sky} />}
    <path d="M28 107v16m-7-8h14m85-40v14m-7-7h14m38 34v12m-6-6h12" stroke={light} strokeWidth="1.6" />
    <path fill={far} d={peaks ? 'M0 165l35 35 21-22 12 7 39-42 42 42 23-30 28 27v118H0z' : 'M0 177Q48 217 109 182T200 161V300H0Z'} />
    {city && Array.from({length:14}, (_,i) => <g key={i} transform={'translate(' + i*15 + ' ' + (143 + (i*23+variant*7)%55) + ')'}>
      <path d="M0 0h14v96H0z" fill={near} />
      {[0,1,2,3].map(j => <path key={j} d="M3 5h3v3H3zM9 5h2v3H9z" transform={'translate(0 '+j*9+')'} fill={light} opacity={(i+j)%3 ? .8 : .25} />)}
    </g>)}
    {peaks && Array.from({length:20}, (_,i) => <path key={i}
      transform={'translate('+i*11+' '+(222 + i%3*5)+') scale('+(0.55 + ((i*7)%11)/12)+')'}
      fill={near} d="M0-55l-9 24h4l-8 15h6L-16 2h32L7-16h6L5-31h4Z" />)}
    <path fill={near} d="M0 233q49-43 105-21t95-13v101H0z" />
    {city ? <g fill={light}>
      <path d="M0 219h200v4H0zm0 31h200v2H0z" />
      {Array.from({length:11},(_,i) => <rect key={i} x={i*19} y="227" width="15" height="16" rx="1" opacity={i%3 ? 1 : .65} />)}
    </g> : Array.from({length: 9}, (_, i) => <path key={i} d="M-5 241q50-43 110-20t100-13" transform={'translate(0 ' + i*9 + ')'} stroke={light} strokeOpacity=".25" strokeWidth=".9" fill="none" />)}
    <path d="M10 284h180" stroke={light} strokeWidth=".7" />
  </svg>;
}

export const ArtworkContext=createContext(new Map<string,import('../../../lib/library/preferences').Artwork>());
export const IllustrationContext=createContext(new Map<string,number>());
export function Cover({ work, className = '', eager = false, onImageLoad }: { work: Work; className?: string; eager?: boolean; onImageLoad?: (image: HTMLImageElement) => void }) {
  const [failedSources, setFailedSources] = useState<string[]>([]);
  const custom=useContext(ArtworkContext).get(work.id);
  const illustration=useContext(IllustrationContext).get(work.id);
  const variant=custom?.variant??illustration;
  const override=custom?.cover;
  const source = override&&!failedSources.includes(override) ? override : variant!=null ? undefined : posterSources(work).find(url => !failedSources.includes(url));
  const fail = useCallback(() => {
    if (source) setFailedSources(previous => previous.includes(source) ? previous : [...previous, source]);
  }, [source]);
  // A native image can finish before React attaches its load and error handlers.
  const imageRef = useCallback((image: HTMLImageElement | null) => {
    if (!image?.complete) return;
    if (image.naturalWidth > 0) onImageLoad?.(image);
    else if (image.currentSrc) fail();
  }, [onImageLoad, fail]);
  if (!source) return <span aria-hidden="true" data-media-type={work.type} className={`missing-cover ${className}`}>
    <Landscape variant={variant??Array.from(work.music ? [work.title,...work.music.credits,work.music.edition].join(' ') : work.book ? work.title + work.format + (work.book.edition ?? '') : work.title).reduce((total, c) => (total * 31 + c.charCodeAt(0)) % 997, 0) % 8} />
    <span className="cover-lettering" dir="auto">{work.title}</span>
  </span>;

  const imageProps = { ref: imageRef, referrerPolicy: 'no-referrer' as const, className, 'data-media-type': work.type, src: source,
    width: mediaByType[work.type].cover.width, height: mediaByType[work.type].cover.height,
    loading: eager ? 'eager' as const : 'lazy' as const,
    fetchPriority: eager ? 'high' as const : 'auto' as const,
    onLoad: (event: React.SyntheticEvent<HTMLImageElement>) => onImageLoad?.(event.currentTarget),
    onError: fail,
  };
  if (!override && canOptimizePoster(source)) return <Image alt="" {...imageProps} sizes="(max-width: 760px) 38vw, (max-width: 1100px) 24vw, 260px" />;
  return <img alt="" {...imageProps} />;
}
