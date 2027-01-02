import {recapCard} from './memories.ts';
import { z } from 'zod';
import { types, type MediaType } from './media.ts';

// Only an installation without an owner document gets these defaults.
// Restored and older documents without preferences still expose every category.
export const starterCategories = ['movies', 'tv', 'anime', 'games'] as const satisfies readonly MediaType[];

export const sections = ['activity', 'continue', 'plans', 'shelves', 'diary'] as const;
export const layouts = ['bookshelf', 'spotlight', 'journal'] as const;
export const accents = ['monochrome', 'sky', 'sage', 'lilac', 'apricot', 'rose', 'gold', 'teal', 'red'] as const;
const accentSchema = z.union([z.enum([...accents, 'jade', 'iris', 'amber']), z.string().regex(/^#[0-9a-fA-F]{6}$/)]);
export type Accent = z.infer<typeof accentSchema>;
const appearance = {
  layout: z.enum(layouts).optional(),
  accent: accentSchema.optional(),
};
export const defaultAppearance = { layout: 'bookshelf', accent: 'monochrome' } as const;
export const avatars = ['initials', 'moon', 'sun', 'peaks'] as const;
export type Section = typeof sections[number];
export const sectionNames: Record<Section, string> = {
  continue: 'Continue', plans: 'Up next', diary: 'Recent diary', shelves: 'Category shelves', activity: 'Activity',
};
const unique = (values: string[]) => values.length === new Set(values).size;
const categories = z.array(z.enum(types)).max(types.length).refine(unique);
const order = z.array(z.enum(sections)).max(sections.length).refine(unique);
const picks = z.array(z.string().min(1).max(180).regex(/^[a-zA-Z0-9:_-]+$/)).max(5).refine(unique);
const featured = z.object({
  listId: z.string().min(1).max(180).regex(/^[a-zA-Z0-9:_-]+$/),
  caption: z.string().trim().max(280), workIds: picks.refine(items => items.length > 0),
}).strict();

const picture = (limit:number)=>z.string().max(limit).regex(/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]{32,}={0,2}$/);
const artwork = z.object({
  workId: z.string().max(180).regex(/^[a-zA-Z0-9:_-]+$/),
  cover: picture(160000).optional(), backdrop: picture(340000).optional(),
  variant:z.number().int().min(0).max(7).optional(),
}).strict();
export type Artwork = z.infer<typeof artwork>;
export const profileSchema = z.object({
  name: z.string().trim().min(1).max(60), bio: z.string().max(280),
  ...appearance, avatar: z.enum(avatars).optional(),
  // Only bounded, inline JPEG thumbnails. Never accept a remote profile URL.
  photo: picture(90000).optional(), banner:picture(340000).optional(),
  focus:z.number().int().min(0).max(100).optional(), tagline:z.string().trim().max(100).optional(),
  showStats:z.boolean().optional(), showMilestones:z.boolean().optional(),
  shelves:z.partialRecord(z.enum(types),z.object({name:z.string().trim().max(48),description:z.string().trim().max(120)}).strict()).optional(),
  showcase:z.string().trim().max(48).optional(),
  visibleTypes: categories.optional(),
}).strict();
export const publishedSchema = profileSchema.extend({ recap:recapCard.optional(),defining:picks.optional(), featured: featured.optional(), rightNow: picks.optional() });
const targets=z.array(z.object({type:z.enum(types),year:z.number().int().min(1800).max(2200),count:z.number().int().min(1).max(20000)}).strict()).max(7).refine(items=>new Set(items.map(t=>t.type)).size===items.length);
export const preferenceSchema = z.object({
  artwork:z.array(artwork).max(500).refine(a=>unique(a.map(i=>i.workId))&&JSON.stringify(a).length<=1600000,'Private artwork is full. Remove an image before adding another.').optional(),
  defining:picks.optional(),targets:targets.optional(),
  readingGoal:z.object({year:z.number().int().min(1800).max(2200),target:z.number().int().min(1).max(10000)}).strict().optional(),
  ...appearance, visibleTypes: categories, sections: order.optional(), draft: profileSchema.optional(), profileAccent: accentSchema.optional(),
}).strict();
export type Profile = z.infer<typeof profileSchema>;
export type Published = z.infer<typeof publishedSchema>;
export type Preferences = z.infer<typeof preferenceSchema>;
export const presentationCommands = [
  z.object({op:z.literal('artwork'),artwork}).strict(),
  z.object({ op:z.literal('accent'), scope:z.enum(['workspace','profile']), accent:accentSchema }).strict(),
  z.object({op:z.literal('share-recap'),card:recapCard.nullable()}).strict(),
  z.object({op:z.literal('identity'),defining:picks,targets}).strict(),
  z.object({op:z.literal('share-picks'),defining:picks}).strict(),
  z.object({ op: z.literal('workspace'), ...appearance, visibleTypes: categories, sections: order }).strict(),
  z.object({ op: z.literal('profile-draft'), profile: profileSchema }).strict(),
  z.object({ op: z.literal('profile-publish'), profile: profileSchema }).strict(),
  z.object({ op: z.literal('profile-unpublish') }).strict(),
  z.object({ op: z.literal('shelves'), featured: featured.optional(), rightNow: picks }).strict(),
] as const;

// Keep published keys explicit even if private profile fields are added later.
export function profileFields(profile: Profile): Profile {
  return {
    name: profile.name, bio: profile.bio,
    ...(profile.avatar && { avatar: profile.avatar }),
    ...(profile.tagline && {tagline:profile.tagline}),
    ...(profile.banner && {banner:profile.banner,focus:profile.focus??50}),
    ...(profile.showStats && {showStats:true}),
    ...(profile.showMilestones && {showMilestones:true}),
    ...(profile.shelves && {shelves:profile.shelves}),
    ...(profile.showcase && {showcase:profile.showcase}),
    ...(profile.photo && { photo: profile.photo }),
    ...(profile.layout && { layout: profile.layout }),
    ...(profile.accent && { accent: profile.accent }),
    ...(profile.visibleTypes && { visibleTypes: [...profile.visibleTypes] }),
  };
}
